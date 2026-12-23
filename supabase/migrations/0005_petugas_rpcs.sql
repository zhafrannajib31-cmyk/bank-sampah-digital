-- Fase 2b: RPC aksi petugas (atomik/idempotent) untuk confirm/reject/verify/assign/tracking/weight.
-- Jalankan setelah 0001-0004. Review sebelum produksi.

begin;

-- helper: pastikan petugas aktif anggota unit
create or replace function public.assert_unit_staff(p_user_id uuid, p_unit_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.unit_staff us
    join public.users u on u.id = us.user_id
    where us.user_id = p_user_id and us.unit_id = p_unit_id and us.status = 'active' and u.status = 'active'
  ) then
    raise exception 'Anda tidak memiliki akses ke unit ini.';
  end if;
end;
$$;

revoke all on function public.assert_unit_staff(uuid, uuid) from public;
grant execute on function public.assert_unit_staff(uuid, uuid) to authenticated;

-- helper: saldo = net transaksi aktif/corrected + promo - penarikan pending/processing/success
create or replace function public.refresh_user_saldo(p_user_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx numeric(14,2);
  v_promo numeric(14,2);
  v_wd numeric(14,2);
  v_saldo numeric(14,2);
begin
  select coalesce(sum(net_value),0) into v_tx
  from public.transactions where customer_id = p_user_id and status in ('active','corrected');
  select coalesce(sum(amount),0) into v_promo from public.promo_claims where user_id = p_user_id;
  select coalesce(sum(amount),0) into v_wd from public.withdrawals where user_id = p_user_id and status in ('pending','processing','success');
  v_saldo := v_tx + v_promo - v_wd;
  if v_saldo < 0 then v_saldo := 0; end if;
  update public.users set saldo = v_saldo, updated_at = now() where id = p_user_id;
  return v_saldo;
end;
$$;

revoke all on function public.refresh_user_saldo(uuid) from public;
grant execute on function public.refresh_user_saldo(uuid) to authenticated;

-- =========================
-- SET WEIGHTS (petugas) + snapshot harga server-side
-- =========================
create or replace function public.set_deposit_weights(
  p_deposit_id uuid,
  p_items jsonb -- [{itemId, actualWeight, categoryId?}]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users%rowtype;
  v_deposit public.deposits%rowtype;
  v_item jsonb;
  v_item_id uuid;
  v_category_id uuid;
  v_final_category_id uuid;
  v_weight numeric(10,3);
  v_price numeric(12,2);
begin
  select * into v_actor from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  perform public.assert_unit_staff(v_actor.id, (select unit_id from public.deposits where id = p_deposit_id));

  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  if v_deposit.status <> 'diproses' then raise exception 'Hanya pengajuan Diproses yang bisa input berat.'; end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb))
  loop
    v_item_id := (v_item ->> 'itemId')::uuid;
    v_weight := (v_item ->> 'actualWeight')::numeric;
    if v_item_id is null or v_weight is null or v_weight <= 0 then raise exception 'Berat aktual tidak valid.'; end if;

    select category_id into v_category_id from public.deposit_items where id = v_item_id and deposit_id = p_deposit_id;
    if not found then raise exception 'Item tidak ditemukan di pengajuan ini.'; end if;
    v_final_category_id := coalesce(nullif(v_item ->> 'categoryId','')::uuid, v_category_id);

    if v_final_category_id <> v_category_id then
      if not exists (select 1 from public.waste_categories where id = v_final_category_id and status = 'active') then
        raise exception 'Kategori pengganti tidak tersedia.';
      end if;
    end if;

    -- resolve harga aktif: prioritas unit, lalu global
    select wp.price_per_kg into v_price
    from public.waste_prices wp
    where wp.category_id = v_final_category_id
      and wp.status = 'active'
      and wp.effective_from <= now()
      and (wp.effective_to is null or wp.effective_to >= now())
      and (wp.unit_id = v_deposit.unit_id or wp.unit_id is null)
    order by (case when wp.unit_id = v_deposit.unit_id then 0 else 1 end), wp.effective_from desc
    limit 1;

    if v_price is null then
      raise exception 'Harga aktif untuk salah satu jenis sampah belum tersedia. Hubungi admin sebelum menimbang.';
    end if;

    update public.deposit_items
    set actual_weight = v_weight,
        category_id = v_final_category_id,
        unit_price_snapshot = v_price,
        line_total = round((v_weight * v_price)::numeric, 2),
        updated_at = now()
    where id = v_item_id and deposit_id = p_deposit_id;
  end loop;

  insert into public.transaction_events (deposit_id, event_type, old_status, new_status, actor_id, metadata, created_at)
  values (p_deposit_id, 'WEIGHT_UPDATE', 'diproses', 'diproses', v_actor.id, jsonb_build_object('items', p_items), now());

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.set_deposit_weights(uuid, jsonb) from public;
grant execute on function public.set_deposit_weights(uuid, jsonb) to authenticated;

-- =========================
-- CONFIRM DEPOSIT (atomik + idempotent + update saldo)
-- =========================
create or replace function public.confirm_deposit(p_deposit_id uuid, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users%rowtype;
  v_deposit public.deposits%rowtype;
  v_existing public.transactions%rowtype;
  v_tx public.transactions%rowtype;
  v_total_weight numeric(12,3);
  v_total_value numeric(14,2);
  v_pickup_fee numeric(12,2);
  v_net numeric(14,2);
  v_item record;
begin
  if coalesce(trim(p_idempotency_key),'') = '' then raise exception 'Kunci idempotency wajib diisi.'; end if;

  select * into v_actor from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;

  select * into v_existing from public.transactions where idempotency_key = p_idempotency_key;
  if found then
    if v_existing.deposit_id <> p_deposit_id then
      raise exception 'Kunci idempotensi sudah dipakai pengajuan lain.';
    end if;
    return jsonb_build_object('id', v_existing.id, 'depositId', v_existing.deposit_id, 'status', v_existing.status, 'totalValue', v_existing.total_value, 'netValue', v_existing.net_value, 'idempotent', true);
  end if;

  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  perform public.assert_unit_staff(v_actor.id, v_deposit.unit_id);

  if v_deposit.status <> 'diproses' then
    if exists (select 1 from public.transactions where deposit_id = p_deposit_id) then
      raise exception 'Pengajuan sudah dikonfirmasi.';
    end if;
    raise exception 'Hanya pengajuan Diproses yang bisa dikonfirmasi.';
  end if;

  if exists (
    select 1 from public.deposit_items di
    where di.deposit_id = p_deposit_id
      and (di.actual_weight is null or di.unit_price_snapshot is null or di.actual_weight <= 0)
  ) then
    raise exception 'Berat aktual dan snapshot harga semua item wajib diisi sebelum konfirmasi.';
  end if;

  select coalesce(sum(actual_weight),0), coalesce(sum(round((actual_weight * unit_price_snapshot)::numeric,2)),0)
  into v_total_weight, v_total_value
  from public.deposit_items where deposit_id = p_deposit_id;

  v_pickup_fee := coalesce(v_deposit.pickup_fee, 0);
  v_net := v_total_value - v_pickup_fee;
  if v_net < 0 then v_net := 0; end if;

  update public.deposits
  set status = 'selesai',
      completed_at = now(),
      pickup_status = case when deposit_method = 'pickup' then 'selesai_jemput' else pickup_status end,
      updated_at = now()
  where id = p_deposit_id and status = 'diproses';
  if not found then raise exception 'Pengajuan sudah dikonfirmasi.'; end if;

  if v_deposit.deposit_method = 'pickup' then
    insert into public.pickup_trackings (deposit_id, courier_id, status, latitude, longitude, eta_minutes, note, is_simulated, created_at)
    values (p_deposit_id, coalesce(v_deposit.courier_id, v_actor.id), 'selesai_jemput', v_deposit.pickup_latitude, v_deposit.pickup_longitude, 0,
      'Penimbangan dan konfirmasi transaksi selesai di lokasi (simulasi).', true, now());
  end if;

  insert into public.transactions (
    deposit_id, customer_id, unit_id, total_weight, total_value, pickup_fee, net_value,
    confirmed_by, confirmed_at, idempotency_key, status, created_at, updated_at
  ) values (
    p_deposit_id, v_deposit.customer_id, v_deposit.unit_id, v_total_weight, v_total_value, v_pickup_fee, v_net,
    v_actor.id, now(), p_idempotency_key, 'active', now(), now()
  ) returning * into v_tx;

  for v_item in
    select category_id, actual_weight from public.deposit_items where deposit_id = p_deposit_id and actual_weight > 0
  loop
    insert into public.sorting_hub_stocks (unit_id, category_id, available_weight, updated_at)
    values (v_deposit.unit_id, v_item.category_id, v_item.actual_weight, now())
    on conflict (unit_id, category_id)
    do update set available_weight = public.sorting_hub_stocks.available_weight + excluded.available_weight,
                  updated_at = now();
  end loop;

  insert into public.transaction_events (deposit_id, transaction_id, event_type, old_status, new_status, actor_id, created_at)
  values
    (p_deposit_id, v_tx.id, 'STATUS_UPDATE', 'diproses', 'diproses', v_actor.id, now()),
    (p_deposit_id, v_tx.id, 'STATUS_UPDATE', 'diproses', 'selesai', v_actor.id, now());

  perform public.refresh_user_saldo(v_deposit.customer_id);

  return jsonb_build_object('id', v_tx.id, 'depositId', v_tx.deposit_id, 'status', v_tx.status, 'totalWeight', v_tx.total_weight, 'totalValue', v_tx.total_value, 'netValue', v_tx.net_value, 'pickupFee', v_tx.pickup_fee);
end;
$$;

revoke all on function public.confirm_deposit(uuid, text) from public;
grant execute on function public.confirm_deposit(uuid, text) to authenticated;

-- =========================
-- REJECT DEPOSIT
-- =========================
create or replace function public.reject_deposit(p_deposit_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users%rowtype;
  v_deposit public.deposits%rowtype;
begin
  select * into v_actor from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  perform public.assert_unit_staff(v_actor.id, v_deposit.unit_id);
  if v_deposit.status not in ('menunggu','diproses') then
    raise exception 'Hanya pengajuan Menunggu atau Diproses yang dapat ditolak.';
  end if;
  if coalesce(trim(p_reason),'') = '' or length(trim(p_reason)) < 5 then
    raise exception 'Alasan penolakan minimal 5 karakter.';
  end if;

  update public.deposits
  set status = 'dibatalkan', cancelled_at = now(), cancellation_reason = trim(p_reason), updated_at = now()
  where id = p_deposit_id and status in ('menunggu','diproses');

  insert into public.transaction_events (deposit_id, event_type, old_status, new_status, actor_id, reason, created_at)
  values (p_deposit_id, 'REJECTED_BY_STAFF', v_deposit.status, 'dibatalkan', v_actor.id, trim(p_reason), now());

  return jsonb_build_object('id', p_deposit_id, 'status', 'dibatalkan');
end;
$$;

revoke all on function public.reject_deposit(uuid, text) from public;
grant execute on function public.reject_deposit(uuid, text) to authenticated;

-- =========================
-- ASSIGN COURIER (self-assign petugas)
-- =========================
create or replace function public.assign_courier(p_deposit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users%rowtype;
  v_deposit public.deposits%rowtype;
begin
  select * into v_actor from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  perform public.assert_unit_staff(v_actor.id, v_deposit.unit_id);
  if v_deposit.deposit_method <> 'pickup' then raise exception 'Hanya setoran jemput yang dapat ditugaskan kurir.'; end if;
  if v_deposit.status = 'dibatalkan' or v_deposit.status = 'selesai' then raise exception 'Setoran sudah tidak aktif.'; end if;

  update public.deposits
  set courier_id = v_actor.id,
      pickup_status = coalesce(pickup_status, 'menunggu_kurir'),
      updated_at = now()
  where id = p_deposit_id;

  insert into public.pickup_trackings (deposit_id, courier_id, status, latitude, longitude, eta_minutes, note, is_simulated, created_at)
  values (p_deposit_id, v_actor.id, coalesce(v_deposit.pickup_status, 'menunggu_kurir'), v_deposit.pickup_latitude, v_deposit.pickup_longitude, 15,
    'Kurir ditugaskan oleh petugas (simulasi).', true, now());

  return jsonb_build_object('id', p_deposit_id, 'courierId', v_actor.id, 'pickupStatus', coalesce(v_deposit.pickup_status, 'menunggu_kurir'));
end;
$$;

revoke all on function public.assign_courier(uuid) from public;
grant execute on function public.assign_courier(uuid) to authenticated;

-- =========================
-- UPDATE PICKUP TRACKING
-- =========================
create or replace function public.update_pickup_tracking(
  p_deposit_id uuid,
  p_status text,
  p_eta_minutes int default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users%rowtype;
  v_deposit public.deposits%rowtype;
  v_status public.pickup_status;
begin
  select * into v_actor from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  perform public.assert_unit_staff(v_actor.id, v_deposit.unit_id);
  if v_deposit.deposit_method <> 'pickup' then raise exception 'Tracking hanya untuk setoran jemput.'; end if;

  begin v_status := p_status::public.pickup_status; exception when others then raise exception 'Status pickup tidak valid.'; end;

  update public.deposits set pickup_status = v_status, courier_id = coalesce(courier_id, v_actor.id), updated_at = now()
  where id = p_deposit_id;

  insert into public.pickup_trackings (deposit_id, courier_id, status, latitude, longitude, eta_minutes, note, is_simulated, created_at)
  values (p_deposit_id, coalesce(v_deposit.courier_id, v_actor.id), v_status, v_deposit.pickup_latitude, v_deposit.pickup_longitude, p_eta_minutes, nullif(trim(p_note),''), true, now());

  return jsonb_build_object('id', p_deposit_id, 'pickupStatus', v_status);
end;
$$;

revoke all on function public.update_pickup_tracking(uuid, text, int, text) from public;
grant execute on function public.update_pickup_tracking(uuid, text, int, text) to authenticated;

-- =========================
-- VERIFY DEPOSIT QR (petugas, server-side)
-- =========================
create or replace function public.verify_deposit_qr(p_deposit_id uuid, p_qr_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users%rowtype;
  v_deposit public.deposits%rowtype;
begin
  select * into v_actor from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  perform public.assert_unit_staff(v_actor.id, v_deposit.unit_id);

  if v_deposit.qr_token is null or v_deposit.qr_expires_at is null then
    raise exception 'QR setoran belum dibuat.';
  end if;
  if v_deposit.qr_expires_at < now() then
    raise exception 'QR setoran sudah kedaluwarsa.';
  end if;
  if v_deposit.qr_token <> p_qr_token then
    raise exception 'QR setoran tidak valid.';
  end if;
  if v_deposit.status not in ('menunggu','diproses') then
    raise exception 'Setoran ini sudah tidak dapat diverifikasi.';
  end if;

  update public.deposits
  set status = 'diproses', processed_at = coalesce(processed_at, now()), qr_token = null, qr_expires_at = null, updated_at = now()
  where id = p_deposit_id;

  insert into public.transaction_events (deposit_id, event_type, old_status, new_status, actor_id, created_at)
  values (p_deposit_id, 'STATUS_UPDATE', v_deposit.status, 'diproses', v_actor.id, now());

  return jsonb_build_object('id', p_deposit_id, 'status', 'diproses', 'verified', true);
end;
$$;

revoke all on function public.verify_deposit_qr(uuid, text) from public;
grant execute on function public.verify_deposit_qr(uuid, text) to authenticated;

commit;
