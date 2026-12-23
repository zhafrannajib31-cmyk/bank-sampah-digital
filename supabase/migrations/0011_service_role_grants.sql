-- Pulihkan grant service_role pada schema public (non-destruktif).
-- Diperlukan Edge Function (SUPABASE_SECRET_KEYS.default) untuk membaca/menulis public.users & unit_staff.
-- Jalankan di Supabase SQL Editor setelah 0001-0010.

begin;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

commit;
