-- Pembatalan setoran oleh nasabah (atomik). Menunggu: batal biasa. Selesai: batal setelah konfirmasi + batalkan transaksi + refresh saldo.
begin;

create or replace function public.cancel_deposit(p_deposit_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users%rowtype;
  v_deposit public.deposits%rowtype;
  v_tx public.transactions%rowtype;
begin
  select * into v_user from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'Alasan pembatalan wajib diisi.'; end if;

  select * into v_deposit from public.deposits where id = p_deposit_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  if v_deposit.customer_id <> v_user.id then raise exception 'Anda tidak boleh membatalkan data ini.'; end if;

  if v_deposit.status = 'menunggu' then
    update public.deposits set status='dibatalkan', cancelled_at=now(), cancellation_reason=trim(p_reason), updated_at=now()
    where id=p_deposit_id and status='menunggu';
    if not found then raise exception 'Hanya pengajuan dengan status Menunggu yang bisa dibatalkan.'; end if;
    insert into public.transaction_events (deposit_id,event_type,old_status,new_status,actor_id,reason,created_at)
    values (p_deposit_id,'CANCELLED','menunggu','dibatalkan',v_user.id,trim(p_reason),now());
    return jsonb_build_object('id', p_deposit_id, 'status', 'dibatalkan');

  elsif v_deposit.status = 'selesai' then
    update public.deposits set status='dibatalkan', cancelled_at=now(), cancellation_reason=trim(p_reason), updated_at=now()
    where id=p_deposit_id and status='selesai';
    if not found then raise exception 'Hanya pengajuan Selesai yang bisa dibatalkan setelah konfirmasi.'; end if;

    select * into v_tx from public.transactions where deposit_id = p_deposit_id for update;
    if found and v_tx.status <> 'cancelled' then
      update public.transactions set status='cancelled', updated_at=now() where id=v_tx.id;
      insert into public.transaction_events (deposit_id,transaction_id,event_type,old_status,new_status,actor_id,reason,created_at)
      values (p_deposit_id,v_tx.id,'CANCELLED_AFTER_CONFIRMATION','selesai','dibatalkan',v_user.id,trim(p_reason),now());
      perform public.refresh_user_saldo(v_deposit.customer_id);
    else
      insert into public.transaction_events (deposit_id,event_type,old_status,new_status,actor_id,reason,created_at)
      values (p_deposit_id,'CANCELLED_AFTER_CONFIRMATION','selesai','dibatalkan',v_user.id,trim(p_reason),now());
    end if;
    return jsonb_build_object('id', p_deposit_id, 'status', 'dibatalkan');
  else
    raise exception 'Pengajuan dengan status ini tidak bisa dibatalkan.';
  end if;
end;
$$;

revoke all on function public.cancel_deposit(uuid, text) from public;
grant execute on function public.cancel_deposit(uuid, text) to authenticated;

commit;
