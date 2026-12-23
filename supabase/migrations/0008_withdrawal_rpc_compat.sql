-- Patch kompatibilitas: FE mengirim p_channel (bukan p_method).
begin;

drop function if exists public.create_withdrawal(numeric, text, text, text, text);
create function public.create_withdrawal(
  p_amount numeric,
  p_channel text,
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
    v_channel := p_channel::public.withdrawal_channel;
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
        'channel', v_existing.channel,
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
    'channel', v_withdrawal.channel,
    'status', v_withdrawal.status,
    'isSimulated', v_withdrawal.is_simulated,
    'createdAt', v_withdrawal.created_at,
    'saldo', (v_saldo - p_amount)
  );
end;
$$;

revoke all on function public.create_withdrawal(numeric, text, text, text, text) from public;
grant execute on function public.create_withdrawal(numeric, text, text, text, text) to authenticated;

commit;
