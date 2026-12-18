-- Tahap C (draft SQL, BELUM diterapkan). RPC aksi kritis.
-- PENTING: DB saat ini punya trigger saldo (transactions/withdrawals/promo_claims -> recalculate_user_saldo).
-- Karena itu RPC TIDAK meng-update users.saldo langsung; RPC hanya memutasi ledger rows secara atomik.

begin;

create table if not exists public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  action text not null,
  key text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, action, key)
);

-- Helper: ambil user app aktif
create or replace function public.require_active_user()
returns public.users
language plpgsql security definer set search_path = public
as $$
declare v_user public.users;
begin
  select * into v_user from public.users where auth_user_id = auth.uid() limit 1;
  if not found then raise exception 'UNAUTHORIZED'; end if;
  if v_user.status <> 'active' then raise exception 'ACCOUNT_INACTIVE'; end if;
  return v_user;
end;
$$;

-- CREATE DEPOSIT (nasabah)
create or replace function public.create_deposit(payload jsonb, idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user public.users := public.require_active_user();
  v_unit public.bank_sampah_units;
  v_deposit public.deposits;
  v_method deposit_method;
  v_pickup_fee numeric(12,2) := 0;
  v_total_est numeric(14,2) := 0;
  v_item jsonb;
  v_category_id uuid;
  v_weight numeric(12,3);
  v_price numeric(12,2);
  v_existing jsonb;
  v_qr_token text := encode(gen_random_bytes(24), 'hex');
begin
  if v_user.role <> 'nasabah' then raise exception 'FORBIDDEN'; end if;

  select response into v_existing from public.idempotency_keys
    where user_id = v_user.id and action = 'create_deposit' and key = idempotency_key;
  if found then return v_existing; end if;

  select * into v_unit from public.bank_sampah_units where id = (payload->>'unitId')::uuid;
  if not found then raise exception 'UNIT_NOT_FOUND'; end if;
  if v_unit.publication_status <> 'published' then raise exception 'UNIT_NOT_PUBLISHED'; end if;

  v_method := coalesce((payload->>'depositMethod')::deposit_method, 'dropoff');
  if coalesce((payload->>'dryWasteConfirmed')::boolean, false) is not true then
    raise exception 'DRY_WASTE_REQUIRED';
  end if;
  if coalesce(trim(payload->>'wastePhotoUrl'), '') = '' then
    raise exception 'PHOTO_REQUIRED';
  end if;

  if v_method = 'pickup' then
    if nullif(trim(payload->>'pickupAddress'), '') is null then raise exception 'PICKUP_ADDRESS_REQUIRED'; end if;
    if payload->>'pickupLatitude' is null or payload->>'pickupLongitude' is null then raise exception 'PICKUP_COORD_REQUIRED'; end if;
    if payload->>'scheduledPickupAt' is null then raise exception 'PICKUP_SCHEDULE_REQUIRED'; end if;
    -- radius check: gunakan Haversine; unit harus punya koordinat
    if v_unit.latitude is null or v_unit.longitude is null then raise exception 'UNIT_COORD_MISSING'; end if;
    if (
      6371 * acos(least(1, greatest(-1,
        cos(radians((payload->>'pickupLatitude')::double precision)) * cos(radians(v_unit.latitude::double precision)) *
        cos(radians(v_unit.longitude::double precision) - radians((payload->>'pickupLongitude')::double precision)) +
        sin(radians((payload->>'pickupLatitude')::double precision)) * sin(radians(v_unit.latitude::double precision))
      )))
    ) > 3 then raise exception 'OUT_OF_RADIUS'; end if;
    v_pickup_fee := 5000; -- default; bisa diganti input tervalidasi 5000-10000
  else
    v_pickup_fee := 0;
  end if;

  for v_item in select * from jsonb_array_elements(payload->'items')
  loop
    v_category_id := (v_item->>'categoryId')::uuid;
    v_weight := (v_item->>'estimatedWeight')::numeric;
    if v_weight is null or v_weight <= 0 then raise exception 'INVALID_WEIGHT'; end if;
    select coalesce(
      (select price_per_kg from public.waste_prices where category_id=v_category_id and unit_id=v_unit.id and status='active' and effective_from <= current_date and (effective_to is null or effective_to >= current_date) order by effective_from desc limit 1),
      (select price_per_kg from public.waste_prices where category_id=v_category_id and unit_id is null and status='active' and effective_from <= current_date and (effective_to is null or effective_to >= current_date) order by effective_from desc limit 1)
    ) into v_price;
    if v_price is null then raise exception 'PRICE_NOT_FOUND'; end if;
    v_total_est := v_total_est + (v_weight * v_price);
  end loop;

  if v_method = 'pickup' and (select sum((i->>'estimatedWeight')::numeric) from jsonb_array_elements(payload->'items') i) < 5 then
    raise exception 'MIN_PICKUP_WEIGHT_5KG';
  end if;

  insert into public.deposits (
    customer_id, unit_id, deposit_method, status, pickup_status, pickup_address, pickup_latitude, pickup_longitude,
    pickup_notes, scheduled_pickup_at, pickup_fee, dry_waste_confirmed, waste_photo_url, qr_token, qr_expires_at
  ) values (
    v_user.id, v_unit.id, v_method, 'menunggu', case when v_method='pickup' then 'menunggu_kurir'::pickup_status else null end,
    payload->>'pickupAddress', (payload->>'pickupLatitude')::decimal, (payload->>'pickupLongitude')::decimal,
    payload->>'pickupNotes', (payload->>'scheduledPickupAt')::timestamptz, v_pickup_fee,
    true, payload->>'wastePhotoUrl', v_qr_token, now() + interval '30 minutes'
  ) returning * into v_deposit;

  insert into public.deposit_items (deposit_id, category_id, estimated_weight)
  select v_deposit.id, (i->>'categoryId')::uuid, (i->>'estimatedWeight')::numeric
  from jsonb_array_elements(payload->'items') i;

  insert into public.transaction_events (transaction_id, deposit_id, actor_user_id, event_type, reason, payload)
  values (null, v_deposit.id, v_user.id, 'DEPOSIT_CREATED', null, jsonb_build_object('method', v_method, 'estimatedTotal', v_total_est));

  v_existing := jsonb_build_object('id', v_deposit.id, 'status', v_deposit.status, 'pickupFee', v_pickup_fee, 'estimatedTotal', v_total_est);
  insert into public.idempotency_keys(user_id, action, key, response) values (v_user.id, 'create_deposit', idempotency_key, v_existing);
  return v_existing;
end;
$$;

-- CONFIRM DEPOSIT (petugas, atomik + idempotent) - KRITIS
create or replace function public.confirm_deposit(p_deposit_id uuid, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user public.users := public.require_active_user();
  v_deposit public.deposits;
  v_tx public.transactions;
  v_total numeric(14,2) := 0;
  v_net numeric(14,2) := 0;
  v_item record;
  v_price numeric(12,2);
  v_existing jsonb;
begin
  if v_user.role <> 'petugas' then raise exception 'FORBIDDEN'; end if;

  select response into v_existing from public.idempotency_keys
    where user_id = v_user.id and action = 'confirm_deposit' and key = p_idempotency_key;
  if found then return v_existing; end if;

  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'DEPOSIT_NOT_FOUND'; end if;
  if not public.is_petugas_of_unit(v_deposit.unit_id) then raise exception 'FORBIDDEN_UNIT'; end if;

  -- idempotent by deposit state
  select * into v_tx from public.transactions where deposit_id = v_deposit.id limit 1;
  if found then
    v_existing := jsonb_build_object('id', v_tx.id, 'depositId', v_deposit.id, 'totalValue', v_tx.total_value, 'netValue', v_tx.net_value, 'status', 'already_confirmed');
    insert into public.idempotency_keys(user_id, action, key, response) values (v_user.id, 'confirm_deposit', p_idempotency_key, v_existing)
    on conflict (user_id, action, key) do nothing;
    return v_existing;
  end if;

  if v_deposit.status not in ('diproses','menunggu') then raise exception 'INVALID_STATUS'; end if;

  for v_item in
    select di.id, di.category_id, di.actual_weight
    from public.deposit_items di where di.deposit_id = v_deposit.id
  loop
    if v_item.actual_weight is null or v_item.actual_weight <= 0 then raise exception 'ACTUAL_WEIGHT_REQUIRED'; end if;
    select coalesce(
      (select price_per_kg from public.waste_prices where category_id=v_item.category_id and unit_id=v_deposit.unit_id and status='active' and effective_from <= current_date and (effective_to is null or effective_to >= current_date) order by effective_from desc limit 1),
      (select price_per_kg from public.waste_prices where category_id=v_item.category_id and unit_id is null and status='active' and effective_from <= current_date and (effective_to is null or effective_to >= current_date) order by effective_from desc limit 1)
    ) into v_price;
    if v_price is null then raise exception 'PRICE_NOT_FOUND'; end if;

    update public.deposit_items
      set unit_price_snapshot = v_price,
          price_per_kg = v_price
    where id = v_item.id;
    v_total := v_total + (v_item.actual_weight * v_price);
  end loop;

  v_net := greatest(0, v_total - coalesce(v_deposit.pickup_fee, 0));

  insert into public.transactions (deposit_id, customer_id, unit_id, total_value, pickup_fee, net_value, status, confirmed_by)
  values (v_deposit.id, v_deposit.customer_id, v_deposit.unit_id, v_total, coalesce(v_deposit.pickup_fee,0), v_net, 'active', v_user.id)
  returning * into v_tx;

  update public.deposits set status='selesai', updated_at=now() where id=v_deposit.id;

  -- upsert stok sorting hub
  insert into public.sorting_hub_stocks (unit_id, category_id, available_weight, updated_at)
  select v_deposit.unit_id, di.category_id, di.actual_weight, now()
  from public.deposit_items di where di.deposit_id = v_deposit.id
  on conflict (unit_id, category_id) do update
    set available_weight = public.sorting_hub_stocks.available_weight + excluded.available_weight,
        updated_at = now();

  insert into public.transaction_events (transaction_id, deposit_id, actor_user_id, event_type, reason, payload)
  values (v_tx.id, v_deposit.id, v_user.id, 'DEPOSIT_CONFIRMED', null, jsonb_build_object('totalValue', v_total, 'netValue', v_net));

  -- saldo TIDAK diupdate manual; trigger transactions_sync_saldo_trg akan menghitung ulang.

  v_existing := jsonb_build_object('id', v_tx.id, 'depositId', v_deposit.id, 'totalValue', v_total, 'pickupFee', coalesce(v_deposit.pickup_fee,0), 'netValue', v_net, 'status', 'active');
  insert into public.idempotency_keys(user_id, action, key, response) values (v_user.id, 'confirm_deposit', p_idempotency_key, v_existing);
  return v_existing;
end;
$$;

-- CREATE WITHDRAWAL (nasabah, atomik + idempotent)
create or replace function public.create_withdrawal(p_amount numeric, p_channel withdrawal_channel, p_account_number text, p_account_name text, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user public.users := public.require_active_user();
  v_current_saldo numeric(14,2);
  v_w public.withdrawals;
  v_existing jsonb;
begin
  if v_user.role <> 'nasabah' then raise exception 'FORBIDDEN'; end if;
  if p_amount is null or p_amount < 10000 then raise exception 'MIN_WITHDRAWAL_10000'; end if;

  select response into v_existing from public.idempotency_keys
    where user_id = v_user.id and action = 'create_withdrawal' and key = p_idempotency_key;
  if found then return v_existing; end if;

  -- lock user row to serialize saldo check
  select * into v_user from public.users where id = v_user.id for update;
  v_current_saldo := coalesce(v_user.saldo, 0);
  if v_current_saldo < p_amount then raise exception 'INSUFFICIENT_BALANCE'; end if;

  insert into public.withdrawals (user_id, amount, channel, account_number, account_name, status, idempotency_key, is_simulated, provider_ref)
  values (v_user.id, p_amount, p_channel, p_account_number, p_account_name, 'success', p_idempotency_key, true, 'SIM-' || substr(md5(random()::text),1,12))
  returning * into v_w;

  -- saldo dihitung ulang oleh trigger withdrawals_sync_saldo_trg.

  v_existing := jsonb_build_object('id', v_w.id, 'amount', v_w.amount, 'status', v_w.status, 'saldo', (select saldo from public.users where id=v_user.id));
  insert into public.idempotency_keys(user_id, action, key, response) values (v_user.id, 'create_withdrawal', p_idempotency_key, v_existing);
  return v_existing;
end;
$$;

commit;
