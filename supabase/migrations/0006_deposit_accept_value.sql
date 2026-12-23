-- Tambahan: accept (menunggu->diproses) dan hitung nilai preview.
begin;

create or replace function public.accept_deposit(p_deposit_id uuid)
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
  if v_deposit.status <> 'menunggu' then raise exception 'Hanya pengajuan Menunggu yang bisa diterima.'; end if;

  update public.deposits set status = 'diproses', processed_at = coalesce(processed_at, now()), updated_at = now()
  where id = p_deposit_id and status = 'menunggu';

  insert into public.transaction_events (deposit_id, event_type, old_status, new_status, actor_id, created_at)
  values (p_deposit_id, 'STATUS_UPDATE', 'menunggu', 'diproses', v_actor.id, now());

  return jsonb_build_object('id', p_deposit_id, 'status', 'diproses');
end;
$$;
revoke all on function public.accept_deposit(uuid) from public;
grant execute on function public.accept_deposit(uuid) to authenticated;

create or replace function public.calculate_deposit_value(p_deposit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users%rowtype;
  v_deposit public.deposits%rowtype;
  v_total_weight numeric(12,3);
  v_total_value numeric(14,2);
begin
  select * into v_actor from public.users where auth_user_id = auth.uid();
  if not found then raise exception 'Sesi pengguna tidak valid.'; end if;
  select * into v_deposit from public.deposits where id = p_deposit_id;
  if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
  perform public.assert_unit_staff(v_actor.id, v_deposit.unit_id);
  if v_deposit.status <> 'diproses' then raise exception 'Hanya pengajuan Diproses yang bisa kalkulasi nilai.'; end if;
  if exists (select 1 from public.deposit_items where deposit_id=p_deposit_id and (actual_weight is null or unit_price_snapshot is null)) then
    raise exception 'Berat aktual semua item wajib diisi sebelum kalkulasi nilai.';
  end if;

  select coalesce(sum(actual_weight),0), coalesce(sum(round((actual_weight * unit_price_snapshot)::numeric,2)),0)
  into v_total_weight, v_total_value
  from public.deposit_items where deposit_id = p_deposit_id;

  return jsonb_build_object(
    'totalWeight', v_total_weight,
    'totalValue', v_total_value,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'categoryId', category_id, 'actualWeight', actual_weight,
        'unitPriceSnapshot', unit_price_snapshot, 'lineTotal', line_total
      )), '[]'::jsonb)
      from public.deposit_items where deposit_id = p_deposit_id
    )
  );
end;
$$;
revoke all on function public.calculate_deposit_value(uuid) from public;
grant execute on function public.calculate_deposit_value(uuid) to authenticated;

commit;
