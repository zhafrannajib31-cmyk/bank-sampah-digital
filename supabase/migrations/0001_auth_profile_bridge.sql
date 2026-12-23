-- Fase 1 (aman, non-destruktif): jembatan Supabase Auth -> public.users (profil BSD).
-- Jalankan di Supabase SQL Editor. Jangan jalankan migrate reset / drop schema.
-- Asumsi: tabel public.users & tabel bisnis sudah ada (Prisma). DB = project Supabase yang sama.

begin;

alter table public.users
  add column if not exists auth_user_id uuid unique;

create index if not exists users_auth_user_id_idx on public.users(auth_user_id);

-- Resolve user aplikasi dari JWT Supabase (auth.uid()).
create or replace function public.current_app_user_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.id
  from public.users u
  where u.auth_user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.current_app_user_id() from public;
grant execute on function public.current_app_user_id() to anon, authenticated;

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.role::text
  from public.users u
  where u.auth_user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.current_app_role() from public;
grant execute on function public.current_app_role() to anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users u
    where u.auth_user_id = auth.uid() and u.role = 'admin' and u.status = 'active'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.is_unit_staff(p_unit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.unit_staff us
    join public.users u on u.id = us.user_id
    where us.unit_id = p_unit_id
      and u.auth_user_id = auth.uid()
      and us.status = 'active'
      and u.status = 'active'
  );
$$;

revoke all on function public.is_unit_staff(uuid) from public;
grant execute on function public.is_unit_staff(uuid) to anon, authenticated;

-- Saat user baru dibuat di Supabase Auth:
-- 1) jika email sudah ada di public.users -> tautkan (tanpa ubah role/status).
-- 2) jika belum ada -> buat profil nasabah aktif (registrasi publik = nasabah).
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1), 'Pengguna BSD');

  update public.users
  set auth_user_id = new.id,
      email = coalesce(email, new.email),
      updated_at = now()
  where email = new.email and auth_user_id is null;

  if not found then
    insert into public.users (name, email, password_hash, role, status, auth_user_id, created_at, updated_at)
    values (
      v_name,
      new.email,
      'supabase-auth',
      'nasabah',
      'active',
      new.id,
      now(),
      now()
    )
    on conflict (email) do update
      set auth_user_id = excluded.auth_user_id,
          updated_at = now();
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Tautkan akun auth yang sudah ada (jika email sama). Aman dijalankan ulang.
update public.users u
set auth_user_id = a.id,
    updated_at = now()
from auth.users a
where u.auth_user_id is null
  and lower(u.email) = lower(a.email);

commit;
