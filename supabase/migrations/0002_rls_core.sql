-- Fase 1/2: RLS inti (non-destruktif). Jalankan setelah 0001.
-- Catatan: koneksi postgres/service_role umumnya bypass RLS; klien anon/authenticated tunduk RLS.
-- Review sebelum run di produksi. Default deny setelah RLS aktif.

begin;

-- USERS / PROFIL
alter table public.users enable row level security;

drop policy if exists users_select_self on public.users;
create policy users_select_self on public.users
for select to authenticated
using (auth_user_id = auth.uid() or public.is_admin());

drop policy if exists users_update_self on public.users;
create policy users_update_self on public.users
for update to authenticated
using (auth_user_id = auth.uid())
with check (
  auth_user_id = auth.uid()
  and role = (select u.role from public.users u where u.auth_user_id = auth.uid())
  and status = (select u.status from public.users u where u.auth_user_id = auth.uid())
);

drop policy if exists users_admin_all on public.users;
create policy users_admin_all on public.users
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- UNIT STAFF (read own/admin; mutate admin)
alter table public.unit_staff enable row level security;
drop policy if exists unit_staff_select on public.unit_staff;
create policy unit_staff_select on public.unit_staff
for select to authenticated
using (public.is_admin() or user_id = public.current_app_user_id());
drop policy if exists unit_staff_admin_write on public.unit_staff;
create policy unit_staff_admin_write on public.unit_staff
for all to authenticated
using (public.is_admin()) with check (public.is_admin());

-- MASTER DATA (read authenticated; write admin)
alter table public.bank_sampah_units enable row level security;
drop policy if exists units_read on public.bank_sampah_units;
create policy units_read on public.bank_sampah_units for select to anon, authenticated using (true);
drop policy if exists units_admin_write on public.bank_sampah_units;
create policy units_admin_write on public.bank_sampah_units for all to authenticated
using (public.is_admin()) with check (public.is_admin());

alter table public.waste_categories enable row level security;
drop policy if exists categories_read on public.waste_categories;
create policy categories_read on public.waste_categories for select to anon, authenticated using (true);
drop policy if exists categories_admin_write on public.waste_categories;
create policy categories_admin_write on public.waste_categories for all to authenticated
using (public.is_admin()) with check (public.is_admin());

alter table public.waste_prices enable row level security;
drop policy if exists prices_read on public.waste_prices;
create policy prices_read on public.waste_prices for select to anon, authenticated using (true);
drop policy if exists prices_admin_write on public.waste_prices;
create policy prices_admin_write on public.waste_prices for all to authenticated
using (public.is_admin()) with check (public.is_admin());

-- DEPOSITS
alter table public.deposits enable row level security;
drop policy if exists deposits_select on public.deposits;
create policy deposits_select on public.deposits
for select to authenticated
using (
  public.is_admin()
  or customer_id = public.current_app_user_id()
  or courier_id = public.current_app_user_id()
  or public.is_unit_staff(unit_id)
);
drop policy if exists deposits_insert_nasabah on public.deposits;
create policy deposits_insert_nasabah on public.deposits
for insert to authenticated
with check (customer_id = public.current_app_user_id() and public.current_app_role() = 'nasabah');

-- DEPOSIT ITEMS (akses mengikuti deposit)
alter table public.deposit_items enable row level security;
drop policy if exists deposit_items_select on public.deposit_items;
create policy deposit_items_select on public.deposit_items
for select to authenticated
using (
  exists (
    select 1 from public.deposits d
    where d.id = deposit_id
      and (public.is_admin() or d.customer_id = public.current_app_user_id() or d.courier_id = public.current_app_user_id() or public.is_unit_staff(d.unit_id))
  )
);
drop policy if exists deposit_items_insert_own on public.deposit_items;
create policy deposit_items_insert_own on public.deposit_items
for insert to authenticated
with check (
  exists (select 1 from public.deposits d where d.id = deposit_id and d.customer_id = public.current_app_user_id())
);

-- TRANSACTIONS (read only; mutasi lewat RPC/service role)
alter table public.transactions enable row level security;
drop policy if exists transactions_select on public.transactions;
create policy transactions_select on public.transactions
for select to authenticated
using (
  public.is_admin()
  or customer_id = public.current_app_user_id()
  or public.is_unit_staff(unit_id)
);

-- WITHDRAWALS
alter table public.withdrawals enable row level security;
drop policy if exists withdrawals_select on public.withdrawals;
create policy withdrawals_select on public.withdrawals
for select to authenticated
using (public.is_admin() or user_id = public.current_app_user_id());
drop policy if exists withdrawals_insert_own on public.withdrawals;
create policy withdrawals_insert_own on public.withdrawals
for insert to authenticated
with check (user_id = public.current_app_user_id());

-- PROMO CLAIMS
alter table public.promo_claims enable row level security;
drop policy if exists promo_claims_select on public.promo_claims;
create policy promo_claims_select on public.promo_claims
for select to authenticated
using (public.is_admin() or user_id = public.current_app_user_id());
drop policy if exists promo_claims_insert_own on public.promo_claims;
create policy promo_claims_insert_own on public.promo_claims
for insert to authenticated
with check (user_id = public.current_app_user_id());

-- NOTIFICATIONS
alter table public.notifications enable row level security;
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
for select to authenticated
using (public.is_admin() or user_id = public.current_app_user_id());

-- PICKUP TRACKINGS
alter table public.pickup_trackings enable row level security;
drop policy if exists pickup_trackings_select on public.pickup_trackings;
create policy pickup_trackings_select on public.pickup_trackings
for select to authenticated
using (
  exists (
    select 1 from public.deposits d
    where d.id = deposit_id
      and (public.is_admin() or d.customer_id = public.current_app_user_id() or d.courier_id = public.current_app_user_id() or public.is_unit_staff(d.unit_id))
  )
);

commit;
