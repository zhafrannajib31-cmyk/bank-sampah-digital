-- Laporan admin (RPC) untuk mode Supabase. Jalankan setelah 0006.
begin;

create or replace function public.admin_stock_report()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb;
  v_total numeric(12,3);
begin
  if not public.is_admin() then raise exception 'Akses admin diperlukan.'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'unitId', s.unit_id,
    'unitName', u.name,
    'categoryId', s.category_id,
    'categoryName', c.name,
    'availableWeight', s.available_weight,
    'updatedAt', s.updated_at
  ) order by u.name, c.name), '[]'::jsonb),
  coalesce(sum(s.available_weight),0)
  into v_items, v_total
  from public.sorting_hub_stocks s
  join public.bank_sampah_units u on u.id = s.unit_id
  join public.waste_categories c on c.id = s.category_id;

  return jsonb_build_object('isSimulated', false, 'totalWeight', v_total, 'items', v_items);
end;
$$;
revoke all on function public.admin_stock_report() from public;
grant execute on function public.admin_stock_report() to authenticated;

create or replace function public.admin_trends_report(p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start date := (current_date - greatest(coalesce(p_days,30),1));
  v_end date := current_date;
  v_items jsonb;
begin
  if not public.is_admin() then raise exception 'Akses admin diperlukan.'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'categoryId', category_id,
    'name', name,
    'totalKg', total_kg,
    'count', cnt,
    'months', months
  ) order by total_kg desc), '[]'::jsonb)
  into v_items
  from (
    select
      c.id as category_id,
      c.name,
      coalesce(sum(di.actual_weight),0)::numeric(12,3) as total_kg,
      count(distinct d.id)::int as cnt,
      coalesce(jsonb_object_agg(m.month, m.kg) filter (where m.month is not null), '{}'::jsonb) as months
    from public.waste_categories c
    left join public.deposit_items di on di.category_id = c.id
    left join public.deposits d on d.id = di.deposit_id and d.status = 'selesai' and d.completed_at::date >= v_start and d.completed_at::date <= v_end
    left join lateral (
      select to_char(date_trunc('month', d.completed_at), 'YYYY-MM') as month,
             sum(di2.actual_weight)::numeric(12,3) as kg
      from public.deposit_items di2
      join public.deposits d2 on d2.id = di2.deposit_id
      where di2.category_id = c.id and d2.status='selesai' and d2.completed_at::date >= v_start and d2.completed_at::date <= v_end
      group by 1
    ) m on true
    group by c.id, c.name
  ) t;

  return jsonb_build_object('isSimulated', false, 'period', jsonb_build_object('start', v_start, 'end', v_end), 'items', v_items);
end;
$$;
revoke all on function public.admin_trends_report(int) from public;
grant execute on function public.admin_trends_report(int) to authenticated;

create or replace function public.admin_profit_report()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revenue numeric(14,2);
  v_margin numeric(14,2);
  v_pickup_fee numeric(14,2);
  v_promo numeric(14,2);
  v_net numeric(14,2);
begin
  if not public.is_admin() then raise exception 'Akses admin diperlukan.'; end if;

  select coalesce(sum(total_revenue),0), coalesce(sum(estimated_margin),0) into v_revenue, v_margin from public.offtaker_sales;
  select coalesce(sum(pickup_fee),0) into v_pickup_fee from public.transactions where status in ('active','corrected');
  select coalesce(sum(amount),0) into v_promo from public.promo_claims;
  v_net := v_margin + v_pickup_fee - v_promo;

  return jsonb_build_object(
    'isSimulated', false,
    'formula', 'pickup fee + margin off-taker - promo',
    'revenue', v_revenue,
    'margin', v_margin,
    'pickupFeeIncome', v_pickup_fee,
    'promoCost', v_promo,
    'net', v_net
  );
end;
$$;
revoke all on function public.admin_profit_report() from public;
grant execute on function public.admin_profit_report() to authenticated;

commit;
