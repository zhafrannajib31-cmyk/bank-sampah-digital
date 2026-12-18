-- Tahap C (draft SQL, BELUM diterapkan). Untuk dijalankan manual di Supabase SQL Editor saat cutover.
-- Jangan jalankan di production tanpa review. Tidak berisi secrets.
-- Asumsi: tabel bisnis existing (Prisma) sudah ada di schema public.

begin;

-- 1) Linking auth.users -> public.users (menjaga FK bisnis lama)
alter table public.users
  add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;

create index if not exists users_auth_user_id_idx on public.users(auth_user_id);

-- 2) Helper functions (RLS/RPC)
create or replace function public.current_app_user_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from public.users where auth_user_id = auth.uid() limit 1;
$$;

create or replace function public.current_role()
returns text
language sql stable security definer set search_path = public
as $$
  select role::text from public.users where auth_user_id = auth.uid() limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.users u
    where u.auth_user_id = auth.uid() and u.role = 'admin' and u.status = 'active'
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.users u
    where u.auth_user_id = auth.uid() and u.status = 'active'
  );
$$;

create or replace function public.is_petugas_of_unit(p_unit_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    join public.unit_staff us on us.user_id = u.id
    where u.auth_user_id = auth.uid()
      and u.role = 'petugas'
      and u.status = 'active'
      and us.status = 'active'
      and us.unit_id = p_unit_id
  );
$$;

-- 3) Link account (dipanggil setelah login/reset Supabase)
create or replace function public.link_my_account()
returns public.users
language plpgsql security definer set search_path = public
as $$
declare
  v_auth_id uuid := auth.uid();
  v_email text;
  v_user public.users;
begin
  if v_auth_id is null then
    raise exception 'UNAUTHORIZED';
  end if;
  select lower(email) into v_email from auth.users where id = v_auth_id;
  if v_email is null then
    raise exception 'EMAIL_REQUIRED';
  end if;

  select * into v_user from public.users where lower(email) = v_email limit 1;
  if not found then
    raise exception 'ACCOUNT_NOT_FOUND';
  end if;
  if v_user.status <> 'active' then
    raise exception 'ACCOUNT_INACTIVE';
  end if;
  if v_user.auth_user_id is not null and v_user.auth_user_id <> v_auth_id then
    raise exception 'ACCOUNT_ALREADY_LINKED';
  end if;

  update public.users
    set auth_user_id = v_auth_id, updated_at = now()
  where id = v_user.id
  returning * into v_user;
  return v_user;
end;
$$;

-- 4) View harga aktif (unit override global)
create or replace view public.v_active_prices as
select distinct on (p.category_id, coalesce(p.unit_id::text, 'global'))
  p.*
from public.waste_prices p
where p.status = 'active'
  and p.effective_from <= current_date
  and (p.effective_to is null or p.effective_to >= current_date)
order by p.category_id, coalesce(p.unit_id::text, 'global'), p.effective_from desc, p.created_at desc;

commit;
