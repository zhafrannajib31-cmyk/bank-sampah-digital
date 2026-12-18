-- Tahap C (draft SQL, BELUM diterapkan). RPC sisa endpoint.
-- Wajib review nama kolom terhadap schema aktual sebelum apply.

begin;

-- PETUGAS: accept deposit
create or replace function public.petugas_accept_deposit(p_deposit_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits;
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;
  select * into v_dep from public.deposits where id=p_deposit_id for update;
  if not found then raise exception 'DEPOSIT_NOT_FOUND'; end if;
  if not public.is_petugas_of_unit(v_dep.unit_id) then raise exception 'FORBIDDEN_UNIT'; end if;
  if v_dep.status <> 'menunggu' then raise exception 'INVALID_STATUS'; end if;
  update public.deposits set status='diproses', updated_at=now() where id=v_dep.id;
  insert into public.transaction_events(deposit_id,actor_user_id,event_type,reason,payload)
  values (v_dep.id,v_user.id,'DEPOSIT_ACCEPTED',null,'{}'::jsonb);
  return jsonb_build_object('id', v_dep.id, 'status', 'diproses');
end; $$;

-- PETUGAS: update weight
create or replace function public.petugas_update_weights(p_deposit_id uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits; v_item jsonb;
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;
  select * into v_dep from public.deposits where id=p_deposit_id for update;
  if not found then raise exception 'DEPOSIT_NOT_FOUND'; end if;
  if not public.is_petugas_of_unit(v_dep.unit_id) then raise exception 'FORBIDDEN_UNIT'; end if;
  if v_dep.status <> 'diproses' then raise exception 'INVALID_STATUS'; end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if (v_item->>'actualWeight')::numeric <= 0 then raise exception 'INVALID_WEIGHT'; end if;
    update public.deposit_items set actual_weight=(v_item->>'actualWeight')::numeric
      where id=(v_item->>'itemId')::uuid and deposit_id=v_dep.id;
  end loop;
  return jsonb_build_object('id', v_dep.id, 'status', 'weights_updated');
end; $$;

-- PETUGAS: calculate value (read/calc, tidak final)
create or replace function public.petugas_calculate_value(p_deposit_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits; v_total numeric(14,2):=0; v_row record; v_price numeric(12,2);
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;
  select * into v_dep from public.deposits where id=p_deposit_id;
  if not found then raise exception 'DEPOSIT_NOT_FOUND'; end if;
  if not public.is_petugas_of_unit(v_dep.unit_id) then raise exception 'FORBIDDEN_UNIT'; end if;
  for v_row in select * from public.deposit_items where deposit_id=v_dep.id loop
    if v_row.actual_weight is null then raise exception 'ACTUAL_WEIGHT_REQUIRED'; end if;
    select coalesce(
      (select price_per_kg from public.waste_prices where category_id=v_row.category_id and unit_id=v_dep.unit_id and status='active' and effective_from <= current_date and (effective_to is null or effective_to >= current_date) order by effective_from desc limit 1),
      (select price_per_kg from public.waste_prices where category_id=v_row.category_id and unit_id is null and status='active' and effective_from <= current_date and (effective_to is null or effective_to >= current_date) order by effective_from desc limit 1)
    ) into v_price;
    v_total := v_total + (v_row.actual_weight * coalesce(v_price,0));
  end loop;
  return jsonb_build_object('depositId', v_dep.id, 'totalValue', v_total, 'pickupFee', coalesce(v_dep.pickup_fee,0), 'netValue', greatest(0,v_total-coalesce(v_dep.pickup_fee,0)));
end; $$;

-- PETUGAS: reject
create or replace function public.petugas_reject_deposit(p_deposit_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits;
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(p_reason),'')='' then raise exception 'REASON_REQUIRED'; end if;
  select * into v_dep from public.deposits where id=p_deposit_id for update;
  if not found then raise exception 'DEPOSIT_NOT_FOUND'; end if;
  if not public.is_petugas_of_unit(v_dep.unit_id) then raise exception 'FORBIDDEN_UNIT'; end if;
  if v_dep.status in ('selesai','dibatalkan') then raise exception 'INVALID_STATUS'; end if;
  update public.deposits set status='dibatalkan', cancelled_at=now(), cancellation_reason=p_reason, updated_at=now() where id=v_dep.id;
  insert into public.transaction_events(deposit_id,actor_user_id,event_type,reason,payload)
  values (v_dep.id,v_user.id,'DEPOSIT_REJECTED',p_reason,'{}'::jsonb);
  return jsonb_build_object('id', v_dep.id, 'status', 'dibatalkan');
end; $$;

-- PETUGAS: assign courier / tracking / verify QR / refresh QR (draft ringkas)
create or replace function public.assign_courier(p_deposit_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits;
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;
  select * into v_dep from public.deposits where id=p_deposit_id for update;
  if not found or not public.is_petugas_of_unit(v_dep.unit_id) then raise exception 'FORBIDDEN'; end if;
  update public.deposits set courier_id=v_user.id, pickup_status='menuju_lokasi', updated_at=now() where id=v_dep.id;
  insert into public.pickup_trackings(deposit_id,courier_id,status,note,is_simulated) values (v_dep.id,v_user.id,'menuju_lokasi','Kurir ditugaskan',true);
  return jsonb_build_object('depositId', v_dep.id, 'pickupStatus', 'menuju_lokasi');
end; $$;

create or replace function public.update_pickup_tracking(p_deposit_id uuid, p_status pickup_status, p_eta_minutes int default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits;
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;
  select * into v_dep from public.deposits where id=p_deposit_id for update;
  if not found or not public.is_petugas_of_unit(v_dep.unit_id) then raise exception 'FORBIDDEN'; end if;
  update public.deposits set pickup_status=p_status, updated_at=now() where id=v_dep.id;
  insert into public.pickup_trackings(deposit_id,courier_id,status,eta_minutes,note,is_simulated) values (v_dep.id,v_user.id,p_status,p_eta_minutes,p_note,true);
  return jsonb_build_object('depositId', v_dep.id, 'pickupStatus', p_status);
end; $$;

create or replace function public.refresh_deposit_qr(p_deposit_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits; v_token text := encode(gen_random_bytes(24),'hex'); v_exp timestamptz := now()+interval '30 minutes';
begin
  select * into v_dep from public.deposits where id=p_deposit_id for update;
  if not found or v_dep.customer_id <> v_user.id then raise exception 'FORBIDDEN'; end if;
  update public.deposits set qr_token=v_token, qr_expires_at=v_exp, updated_at=now() where id=v_dep.id;
  return jsonb_build_object('depositId', v_dep.id, 'code', v_dep.id, 'qrToken', v_token, 'qrExpiresAt', v_exp);
end; $$;

create or replace function public.verify_deposit_qr(p_deposit_id uuid, p_qr_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user public.users := public.require_active_user(); v_dep public.deposits;
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;
  select * into v_dep from public.deposits where id=p_deposit_id;
  if not found or not public.is_petugas_of_unit(v_dep.unit_id) then raise exception 'FORBIDDEN'; end if;
  if v_dep.qr_token is null or v_dep.qr_token <> p_qr_token then raise exception 'QR_INVALID'; end if;
  if v_dep.qr_expires_at is not null and v_dep.qr_expires_at < now() then raise exception 'QR_EXPIRED'; end if;
  return jsonb_build_object('valid', true, 'depositId', v_dep.id, 'code', v_dep.id, 'verifiedAt', now());
end; $$;

-- OFFTAKER SALE (admin, atomik potong stok)
create or replace function public.record_offtaker_sale(p_payload jsonb, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_admin public.users := public.require_active_user(); v_stock public.sorting_hub_stocks; v_sale public.offtaker_sales; v_existing jsonb;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select response into v_existing from public.idempotency_keys where user_id=v_admin.id and action='record_offtaker_sale' and key=p_idempotency_key;
  if found then return v_existing; end if;
  select * into v_stock from public.sorting_hub_stocks
    where unit_id=(p_payload->>'unitId')::uuid and category_id=(p_payload->>'categoryId')::uuid for update;
  if not found or v_stock.available_weight < (p_payload->>'weightKg')::numeric then raise exception 'INSUFFICIENT_STOCK'; end if;
  update public.sorting_hub_stocks set available_weight = available_weight - (p_payload->>'weightKg')::numeric, updated_at=now() where id=v_stock.id;
  insert into public.offtaker_sales(unit_id,category_id,offtaker_name,weight_kg,sell_price_per_kg,total_revenue,avg_buy_price_per_kg,estimated_margin,recorded_by,is_simulated,notes,idempotency_key)
  values ((p_payload->>'unitId')::uuid,(p_payload->>'categoryId')::uuid,p_payload->>'offtakerName',(p_payload->>'weightKg')::numeric,(p_payload->>'sellPricePerKg')::numeric,(p_payload->>'totalRevenue')::numeric,(p_payload->>'avgBuyPricePerKg')::numeric,(p_payload->>'estimatedMargin')::numeric,v_admin.id,coalesce((p_payload->>'isSimulated')::boolean,true),p_payload->>'notes',p_idempotency_key)
  returning * into v_sale;
  v_existing := jsonb_build_object('id', v_sale.id, 'status', 'recorded');
  insert into public.idempotency_keys(user_id,action,key,response) values (v_admin.id,'record_offtaker_sale',p_idempotency_key,v_existing);
  return v_existing;
end; $$;

commit;
