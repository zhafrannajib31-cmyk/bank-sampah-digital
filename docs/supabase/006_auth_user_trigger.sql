-- Tahap C (draft SQL, BELUM diterapkan).
-- Auto link/buat profil public.users saat akun Supabase Auth dibuat.
-- Jalankan SETELAH 001_linking_helpers_views.sql (kolom auth_user_id harus ada).

begin;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  -- Akun lama/seed: email sudah ada di public.users -> cukup di-link.
  update public.users
     set auth_user_id = new.id,
         updated_at = now()
   where lower(email) = lower(coalesce(new.email, ''));
  if found then
    return new;
  end if;

  -- Akun baru (register nasabah via Supabase): buat profil bisnis.
  insert into public.users (name, email, phone, password_hash, role, status, auth_user_id, created_at, updated_at)
  values (
    coalesce(
      nullif(new.raw_user_meta_data->>'name', ''),
      nullif(new.raw_user_meta_data->>'full_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    lower(coalesce(new.email, '')),
    nullif(new.raw_user_meta_data->>'phone', ''),
    'SUPABASE_AUTH',
    'nasabah',
    'active',
    new.id,
    now(),
    now()
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

comment on function public.handle_new_auth_user() is
  'Draft UAS: link akun seed by email atau buat profil nasabah baru saat signup Supabase Auth.';

commit;
