-- Tahap C (draft SQL, BELUM diterapkan). RPC promo + admin cancel/correct + offtaker.
-- Wajib review ulang terhadap schema aktual sebelum apply.

begin;

-- WELCOME BONUS (idempotent, kuota 100)
create or replace function public.claim_welcome_bonus(p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user public.users := public.require_active_user();
  v_count int;
  v_existing jsonb;
  v_claim public.promo_claims;
begin
  if v_user.role <> 'nasabah' then raise exception 'FORBIDDEN'; end if;
  select response into v_existing from public.idempotency_keys
    where user_id=v_user.id and action='claim_welcome_bonus' and key=p_idempotency_key;
  if found then return v_existing; end if;

  perform 1 from public.promo_claims where user_id=v_user.id and promo_type='welcome_bonus' for update;
  if found then raise exception 'WELCOME_ALREADY_CLAIMED'; end if;

  select count(*) into v_count from public.promo_claims where promo_type='welcome_bonus';
  if v_count >= 100 then raise exception 'WELCOME_QUOTA_EXHAUSTED'; end if;

  insert into public.promo_claims(user_id, promo_type, amount, reference_code, is_simulated)
  values (v_user.id, 'welcome_bonus', 5000, 'WELCOME', true)
  returning * into v_claim;

  v_existing := jsonb_build_object('id', v_claim.id, 'amount', v_claim.amount, 'promoType', v_claim.promo_type);
  insert into public.idempotency_keys(user_id, action, key, response) values (v_user.id,'claim_welcome_bonus',p_idempotency_key,v_existing);
  return v_existing;
end;
$$;

-- REFERRAL BONUS (idempotent, anti self-referral)
create or replace function public.claim_referral_bonus(p_referral_code text, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user public.users := public.require_active_user();
  v_ref public.users;
  v_existing jsonb;
  v_claim public.promo_claims;
begin
  if v_user.role <> 'nasabah' then raise exception 'FORBIDDEN'; end if;
  select response into v_existing from public.idempotency_keys
    where user_id=v_user.id and action='claim_referral_bonus' and key=p_idempotency_key;
  if found then return v_existing; end if;

  perform 1 from public.promo_claims where user_id=v_user.id and promo_type='referral_bonus' for update;
  if found then raise exception 'REFERRAL_ALREADY_CLAIMED'; end if;

  select * into v_ref from public.users where referral_code = upper(trim(p_referral_code)) limit 1;
  if not found then raise exception 'REFERRAL_NOT_FOUND'; end if;
  if v_ref.id = v_user.id then raise exception 'SELF_REFERRAL_NOT_ALLOWED'; end if;

  insert into public.promo_claims(user_id, promo_type, amount, reference_code, is_simulated)
  values (v_user.id, 'referral_bonus', 5000, upper(trim(p_referral_code)), true)
  returning * into v_claim;

  -- optional: reward referrer also (sesuaikan kebijakan; saat ini cukup catat klaim user)
  v_existing := jsonb_build_object('id', v_claim.id, 'amount', v_claim.amount, 'promoType', v_claim.promo_type);
  insert into public.idempotency_keys(user_id, action, key, response) values (v_user.id,'claim_referral_bonus',p_idempotency_key,v_existing);
  return v_existing;
end;
$$;

-- ADMIN CANCEL TRANSACTION (atomik + audit)
create or replace function public.admin_cancel_transaction(p_transaction_id uuid, p_reason text, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_admin public.users := public.require_active_user();
  v_tx public.transactions;
  v_existing jsonb;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'REASON_REQUIRED'; end if;
  select response into v_existing from public.idempotency_keys where user_id=v_admin.id and action='admin_cancel_transaction' and key=p_idempotency_key;
  if found then return v_existing; end if;

  select * into v_tx from public.transactions where id=p_transaction_id for update;
  if not found then raise exception 'TX_NOT_FOUND'; end if;
  if v_tx.status <> 'active' then raise exception 'INVALID_STATUS'; end if;

  update public.transactions set status='cancelled', updated_at=now() where id=v_tx.id;
  insert into public.transaction_events(transaction_id, deposit_id, actor_user_id, event_type, reason, payload)
  values (v_tx.id, v_tx.deposit_id, v_admin.id, 'TRANSACTION_CANCELLED', p_reason, jsonb_build_object('before', v_tx.status));

  -- rollback stok sorting hub dari item deposit (jika dipakai)
  update public.sorting_hub_stocks s
    set available_weight = greatest(0, s.available_weight - di.actual_weight), updated_at=now()
  from public.deposit_items di
  where di.deposit_id = v_tx.deposit_id and s.unit_id = v_tx.unit_id and s.category_id = di.category_id;

  -- saldo recalculated by trigger on transactions.
  v_existing := jsonb_build_object('id', v_tx.id, 'status', 'cancelled');
  insert into public.idempotency_keys(user_id,action,key,response) values (v_admin.id,'admin_cancel_transaction',p_idempotency_key,v_existing);
  return v_existing;
end;
$$;

-- ADMIN CORRECT TRANSACTION (draft ringkas; review wajib sebelum apply)
create or replace function public.admin_correct_transaction(p_transaction_id uuid, p_items jsonb, p_reason text, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_admin public.users := public.require_active_user();
  v_tx public.transactions;
  v_dep public.deposits;
  v_existing jsonb;
  v_total numeric(14,2) := 0;
  v_net numeric(14,2) := 0;
  v_item jsonb;
  v_di public.deposit_items;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'REASON_REQUIRED'; end if;
  select response into v_existing from public.idempotency_keys where user_id=v_admin.id and action='admin_correct_transaction' and key=p_idempotency_key;
  if found then return v_existing; end if;

  select * into v_tx from public.transactions where id=p_transaction_id for update;
  if not found then raise exception 'TX_NOT_FOUND'; end if;
  if v_tx.status <> 'active' then raise exception 'INVALID_STATUS'; end if;
  select * into v_dep from public.deposits where id=v_tx.deposit_id for update;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_di from public.deposit_items where id=(v_item->>'itemId')::uuid and deposit_id=v_dep.id for update;
    if not found then raise exception 'ITEM_NOT_FOUND'; end if;
    if (v_item->>'actualWeight')::numeric <= 0 then raise exception 'INVALID_WEIGHT'; end if;
    -- adjust stock delta
    update public.sorting_hub_stocks
      set available_weight = greatest(0, available_weight - coalesce(v_di.actual_weight,0) + (v_item->>'actualWeight')::numeric), updated_at=now()
      where unit_id=v_dep.unit_id and category_id=v_di.category_id;
    update public.deposit_items set actual_weight=(v_item->>'actualWeight')::numeric where id=v_di.id;
  end loop;

  select coalesce(sum(actual_weight * coalesce(unit_price_snapshot, price_per_kg)),0) into v_total
  from public.deposit_items where deposit_id=v_dep.id;
  v_net := greatest(0, v_total - coalesce(v_dep.pickup_fee,0));

  update public.transactions set total_value=v_total, net_value=v_net, status='corrected', updated_at=now() where id=v_tx.id;
  insert into public.transaction_events(transaction_id, deposit_id, actor_user_id, event_type, reason, payload)
  values (v_tx.id, v_dep.id, v_admin.id, 'TRANSACTION_CORRECTED', p_reason, jsonb_build_object('totalValue', v_total, 'netValue', v_net));

  -- saldo recalculated by trigger.
  v_existing := jsonb_build_object('id', v_tx.id, 'status', 'corrected', 'totalValue', v_total, 'netValue', v_net);
  insert into public.idempotency_keys(user_id,action,key,response) values (v_admin.id,'admin_correct_transaction',p_idempotency_key,v_existing);
  return v_existing;
end;
$$;

commit;
