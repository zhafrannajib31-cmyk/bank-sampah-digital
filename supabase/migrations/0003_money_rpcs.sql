-- Fase 2 (inti uang): RPC atomik/idempotent untuk flow yang sudah dipanggil FE (sbRpc).
-- Jalankan setelah 0001 & 0002. Review sebelum produksi.
-- Catatan: nominal pakai numeric; identitas dari auth.uid() (bukan dari client).

begin;

-- =========================
-- WITHDRAWAL (atomik + idempotent)
-- =========================
create or replace function public.create_withdrawal(
  p_amount numeric,
  p_method text,
  p_account_number text,
  p_account_name text,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users%rowtype;
  v_channel public.withdrawal_channel;
  v_existing public.withdrawals%rowtype;
  v_withdrawal public.withdrawals%rowtype;
  v_saldo numeric(14,2);
begin
  select * into v_user from public.users where auth_user_id = auth.uid() for update;
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  if v_user.role <> 'nasabah' then raise exception 'Hanya nasabah yang dapat melakukan penarikan.'; end if;
  if v_user.status <> 'active' then raise exception 'Akun tidak aktif.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Nominal penarikan tidak valid.'; end if;
  if coalesce(trim(p_account_number), '') = '' or coalesce(trim(p_account_name), '') = '' then
    raise exception 'Nomor dan nama rekening/akun wajib diisi.';
  end if;

  begin
    v_channel := p_method::public.withdrawal_channel;
  exception when others then
    raise exception 'Metode pencairan tidak valid.';
  end;

  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    select * into v_existing from public.withdrawals where idempotency_key = p_idempotency_key;
    if found then
      if v_existing.user_id <> v_user.id then
        raise exception 'Kunci idempotency tidak valid.';
      end if;
      return jsonb_build_object(
        'id', v_existing.id,
        'amount', v_existing.amount,
        'method', v_existing.channel,
        'status', v_existing.status,
        'isSimulated', v_existing.is_simulated,
        'createdAt', v_existing.created_at,
        'saldo', coalesce(v_user.saldo, 0)
      );
    end if;
  end if;

  v_saldo := coalesce(v_user.saldo, 0);
  if v_saldo < p_amount then raise exception 'Saldo tidak mencukupi.'; end if;

  update public.users
  set saldo = v_saldo - p_amount, updated_at = now()
  where id = v_user.id;

  insert into public.withdrawals (
    user_id, amount, channel, account_number, account_name, status, idempotency_key, is_simulated, created_at, updated_at
  ) values (
    v_user.id, p_amount, v_channel, trim(p_account_number), trim(p_account_name), 'pending', nullif(trim(p_idempotency_key), ''), true, now(), now()
  )
  returning * into v_withdrawal;

  return jsonb_build_object(
    'id', v_withdrawal.id,
    'amount', v_withdrawal.amount,
    'method', v_withdrawal.channel,
    'status', v_withdrawal.status,
    'isSimulated', v_withdrawal.is_simulated,
    'createdAt', v_withdrawal.created_at,
    'saldo', (v_saldo - p_amount)
  );
end;
$$;

revoke all on function public.create_withdrawal(numeric, text, text, text, text) from public;
grant execute on function public.create_withdrawal(numeric, text, text, text, text) to authenticated;

-- =========================
-- PROMO WELCOME (idempotent)
-- =========================
create or replace function public.claim_welcome_bonus(p_idempotency_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users%rowtype;
  v_amount numeric(14,2) := 10000;
  v_claim public.promo_claims%rowtype;
  v_ref text;
begin
  select * into v_user from public.users where auth_user_id = auth.uid() for update;
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  if v_user.role <> 'nasabah' then raise exception 'Hanya nasabah yang dapat mengklaim promo.'; end if;

  v_ref := coalesce(nullif(trim(p_idempotency_key), ''), 'WELCOME');

  select * into v_claim
  from public.promo_claims
  where user_id = v_user.id and promo_type = 'welcome_bonus' and reference_code = v_ref;
  if found then
    return jsonb_build_object('bonusGranted', 0, 'saldo', coalesce(v_user.saldo,0), 'message', 'Promo selamat datang sudah diklaim.');
  end if;

  -- Satu welcome bonus per user (reference_code DEFAULT juga dicegah oleh unique user+type+ref).
  if exists (select 1 from public.promo_claims where user_id = v_user.id and promo_type = 'welcome_bonus') then
    return jsonb_build_object('bonusGranted', 0, 'saldo', coalesce(v_user.saldo,0), 'message', 'Promo selamat datang sudah diklaim.');
  end if;

  insert into public.promo_claims (user_id, promo_type, amount, reference_code, is_simulated, created_at)
  values (v_user.id, 'welcome_bonus', v_amount, 'WELCOME', true, now())
  returning * into v_claim;

  update public.users set saldo = coalesce(saldo,0) + v_amount, updated_at = now() where id = v_user.id;

  return jsonb_build_object('bonusGranted', v_amount, 'saldo', coalesce(v_user.saldo,0) + v_amount, 'message', 'Promo selamat datang berhasil diklaim.');
end;
$$;

revoke all on function public.claim_welcome_bonus(text) from public;
grant execute on function public.claim_welcome_bonus(text) to authenticated;

-- =========================
-- PROMO REFERRAL (idempotent)
-- =========================
create or replace function public.claim_referral_bonus(p_referral_code text, p_idempotency_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users%rowtype;
  v_referrer public.users%rowtype;
  v_amount numeric(14,2) := 5000;
  v_code text;
begin
  select * into v_user from public.users where auth_user_id = auth.uid() for update;
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  if v_user.role <> 'nasabah' then raise exception 'Hanya nasabah yang dapat mengklaim promo.'; end if;

  v_code := upper(trim(coalesce(p_referral_code, '')));
  if v_code = '' then raise exception 'Kode referral wajib diisi.'; end if;

  select * into v_referrer from public.users where upper(referral_code) = v_code for update;
  if not found then raise exception 'Kode referral tidak ditemukan.'; end if;
  if v_referrer.id = v_user.id then raise exception 'Kode referral tidak valid.'; end if;

  if exists (
    select 1 from public.promo_claims
    where user_id = v_user.id and promo_type = 'referral_bonus' and reference_code = v_code
  ) then
    return jsonb_build_object('bonusGranted', 0, 'saldo', coalesce(v_user.saldo,0), 'message', 'Referral sudah diklaim.');
  end if;

  insert into public.promo_claims (user_id, promo_type, amount, reference_code, is_simulated, created_at)
  values (v_user.id, 'referral_bonus', v_amount, v_code, true, now());

  update public.users set saldo = coalesce(saldo,0) + v_amount, updated_at = now() where id = v_user.id;
  update public.users set saldo = coalesce(saldo,0) + v_amount, updated_at = now() where id = v_referrer.id;

  return jsonb_build_object('bonusGranted', v_amount, 'saldo', (select coalesce(saldo,0) from public.users where id = v_user.id), 'message', 'Bonus referral berhasil diklaim.');
end;
$$;

revoke all on function public.claim_referral_bonus(text, text) from public;
grant execute on function public.claim_referral_bonus(text, text) to authenticated;

-- =========================
-- CREATE DEPOSIT (nasabah)
-- =========================
create or replace function public.create_deposit(
  p_unit_id uuid,
  p_deposit_method text,
  p_scheduled_pickup_at timestamptz default null,
  p_pickup_address text default null,
  p_pickup_notes text default null,
  p_dry_waste_confirmed boolean default false,
  p_waste_photo_url text default null,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users%rowtype;
  v_method public.deposit_method;
  v_pickup_fee numeric(12,2) := 0;
  v_pickup_status public.pickup_status := null;
  v_deposit public.deposits%rowtype;
  v_item jsonb;
  v_category_id uuid;
  v_weight numeric(10,3);
begin
  select * into v_user from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  if v_user.role <> 'nasabah' or v_user.status <> 'active' then raise exception 'Hanya nasabah aktif yang dapat membuat setoran.'; end if;

  begin
    v_method := p_deposit_method::public.deposit_method;
  exception when others then
    raise exception 'Metode setoran tidak valid.';
  end;

  if not exists (select 1 from public.bank_sampah_units where id = p_unit_id) then
    raise exception 'Unit tidak ditemukan.';
  end if;

  if v_method = 'pickup' then
    v_pickup_fee := 5000; -- Rp5.000-10.000 (aturan bisnis); default aman minimal.
    v_pickup_status := 'menunggu_kurir';
    if coalesce(trim(p_pickup_address), '') = '' then raise exception 'Alamat pickup wajib diisi.'; end if;
  end if;

  insert into public.deposits (
    customer_id, unit_id, deposit_method, status, pickup_status, pickup_address, pickup_notes,
    scheduled_pickup_at, pickup_fee, dry_waste_confirmed, waste_photo_url, submitted_at, created_at, updated_at
  ) values (
    v_user.id, p_unit_id, v_method, 'menunggu', v_pickup_status, nullif(trim(p_pickup_address), ''), nullif(trim(p_pickup_notes), ''),
    p_scheduled_pickup_at, v_pickup_fee, coalesce(p_dry_waste_confirmed,false), nullif(trim(p_waste_photo_url), ''), now(), now(), now()
  ) returning * into v_deposit;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    v_category_id := (v_item ->> 'categoryId')::uuid;
    v_weight := (v_item ->> 'estimatedWeight')::numeric;
    if v_category_id is null or v_weight is null or v_weight <= 0 then
      raise exception 'Item setoran tidak valid.';
    end if;
    insert into public.deposit_items (deposit_id, category_id, estimated_weight, inspection_status, created_at, updated_at)
    values (v_deposit.id, v_category_id, v_weight, 'pending', now(), now());
  end loop;

  return jsonb_build_object('id', v_deposit.id, 'status', v_deposit.status, 'pickupStatus', v_deposit.pickup_status, 'pickupFee', v_deposit.pickup_fee);
end;
$$;

revoke all on function public.create_deposit(uuid, text, timestamptz, text, text, boolean, text, jsonb) from public;
grant execute on function public.create_deposit(uuid, text, timestamptz, text, text, boolean, text, jsonb) to authenticated;

-- =========================
-- GENERATE QR DEPOSIT
-- =========================
create or replace function public.generate_deposit_qr(p_deposit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users%rowtype;
  v_deposit public.deposits%rowtype;
  v_token text;
  v_expires timestamptz;
  v_code text;
begin
  select * into v_user from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;

  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Setoran tidak ditemukan.'; end if;
  if v_deposit.customer_id <> v_user.id and not public.is_admin() then
    raise exception 'Anda tidak berhak mengakses QR setoran ini.';
  end if;
  if v_deposit.status not in ('menunggu','diproses') then
    raise exception 'QR hanya tersedia untuk setoran aktif.';
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  v_expires := now() + interval '30 minutes';
  v_code := 'BSD-' || upper(substr(replace(v_deposit.id::text, '-', ''), 1, 8));

  update public.deposits
  set qr_token = v_token, qr_expires_at = v_expires, updated_at = now()
  where id = p_deposit_id;

  return jsonb_build_object('depositId', v_deposit.id, 'code', v_code, 'qrToken', v_token, 'qrExpiresAt', v_expires);
end;
$$;

revoke all on function public.generate_deposit_qr(uuid) from public;
grant execute on function public.generate_deposit_qr(uuid) to authenticated;

commit;
