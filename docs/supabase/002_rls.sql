-- Tahap C (draft SQL, BELUM diterapkan). RLS untuk tabel bisnis.
-- Prinsip: deny by default; write uang/status kritis hanya via RPC (service/definer).

begin;

alter table public.users enable row level security;
alter table public.bank_sampah_units enable row level security;
alter table public.unit_staff enable row level security;
alter table public.waste_categories enable row level security;
alter table public.waste_prices enable row level security;
alter table public.deposits enable row level security;
alter table public.deposit_items enable row level security;
alter table public.pickup_trackings enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_events enable row level security;
alter table public.withdrawals enable row level security;
alter table public.promo_claims enable row level security;
alter table public.sorting_hub_stocks enable row level security;
alter table public.offtaker_sales enable row level security;
alter table public.notifications enable row level security;
alter table public.content_articles enable row level security;

-- USERS
drop policy if exists users_select_self_or_admin on public.users;
create policy users_select_self_or_admin on public.users for select
  using (auth_user_id = auth.uid() or public.is_admin());
drop policy if exists users_update_self_profile on public.users;
create policy users_update_self_profile on public.users for update
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

-- UNITS (read login; write admin)
drop policy if exists units_select_auth on public.bank_sampah_units;
create policy units_select_auth on public.bank_sampah_units for select using (public.is_active_user());
drop policy if exists units_admin_write on public.bank_sampah_units;
create policy units_admin_write on public.bank_sampah_units for all using (public.is_admin()) with check (public.is_admin());

-- UNIT STAFF
drop policy if exists unit_staff_select on public.unit_staff;
create policy unit_staff_select on public.unit_staff for select
  using (public.is_admin() or user_id = public.current_app_user_id());
drop policy if exists unit_staff_admin_write on public.unit_staff;
create policy unit_staff_admin_write on public.unit_staff for all using (public.is_admin()) with check (public.is_admin());

-- MASTER WASTE
drop policy if exists waste_categories_select on public.waste_categories;
create policy waste_categories_select on public.waste_categories for select using (public.is_active_user());
drop policy if exists waste_categories_admin_write on public.waste_categories;
create policy waste_categories_admin_write on public.waste_categories for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists waste_prices_select on public.waste_prices;
create policy waste_prices_select on public.waste_prices for select using (public.is_active_user());
drop policy if exists waste_prices_admin_write on public.waste_prices;
create policy waste_prices_admin_write on public.waste_prices for all using (public.is_admin()) with check (public.is_admin());

-- DEPOSITS (read only; mutations via RPC)
drop policy if exists deposits_select on public.deposits;
create policy deposits_select on public.deposits for select using (
  public.is_admin()
  or customer_id = public.current_app_user_id()
  or public.is_petugas_of_unit(unit_id)
);

-- DEPOSIT ITEMS
drop policy if exists deposit_items_select on public.deposit_items;
create policy deposit_items_select on public.deposit_items for select using (
  exists (
    select 1 from public.deposits d
    where d.id = deposit_id
      and (public.is_admin() or d.customer_id = public.current_app_user_id() or public.is_petugas_of_unit(d.unit_id))
  )
);

-- PICKUP TRACKINGS
drop policy if exists pickup_trackings_select on public.pickup_trackings;
create policy pickup_trackings_select on public.pickup_trackings for select using (
  exists (
    select 1 from public.deposits d
    where d.id = deposit_id
      and (public.is_admin() or d.customer_id = public.current_app_user_id() or public.is_petugas_of_unit(d.unit_id))
  )
);

-- TRANSACTIONS (read only; mutations via RPC)
drop policy if exists transactions_select on public.transactions;
create policy transactions_select on public.transactions for select using (
  public.is_admin()
  or customer_id = public.current_app_user_id()
  or public.is_petugas_of_unit(unit_id)
);

-- TRANSACTION EVENTS
drop policy if exists transaction_events_select on public.transaction_events;
create policy transaction_events_select on public.transaction_events for select using (
  public.is_admin()
  or exists (
    select 1 from public.transactions t
    where t.id = transaction_id
      and (t.customer_id = public.current_app_user_id() or public.is_petugas_of_unit(t.unit_id))
  )
);

-- WITHDRAWALS / PROMO (read own; write RPC)
drop policy if exists withdrawals_select on public.withdrawals;
create policy withdrawals_select on public.withdrawals for select
  using (public.is_admin() or user_id = public.current_app_user_id());
drop policy if exists promo_claims_select on public.promo_claims;
create policy promo_claims_select on public.promo_claims for select
  using (public.is_admin() or user_id = public.current_app_user_id());

-- STOCK / OFFTAKER (admin; petugas read stock optional)
drop policy if exists sorting_hub_stocks_select on public.sorting_hub_stocks;
create policy sorting_hub_stocks_select on public.sorting_hub_stocks for select
  using (public.is_admin() or public.is_petugas_of_unit(unit_id));
drop policy if exists sorting_hub_stocks_admin_write on public.sorting_hub_stocks;
create policy sorting_hub_stocks_admin_write on public.sorting_hub_stocks for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists offtaker_sales_admin on public.offtaker_sales;
create policy offtaker_sales_admin on public.offtaker_sales for all using (public.is_admin()) with check (public.is_admin());

-- NOTIFICATIONS
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select using (user_id = public.current_app_user_id() or public.is_admin());
drop policy if exists notifications_update_self on public.notifications;
create policy notifications_update_self on public.notifications for update using (user_id = public.current_app_user_id()) with check (user_id = public.current_app_user_id());

-- CONTENT
drop policy if exists content_articles_select on public.content_articles;
create policy content_articles_select on public.content_articles for select using (status = 'published' or public.is_admin());
drop policy if exists content_articles_admin_write on public.content_articles;
create policy content_articles_admin_write on public.content_articles for all using (public.is_admin()) with check (public.is_admin());

commit;
