-- Storage policy untuk bucket deposit-photos.
-- Buat bucket "deposit-photos" dulu di Supabase Dashboard > Storage (public).
-- Lalu jalankan SQL ini.

begin;

drop policy if exists "deposit_photos_public_read" on storage.objects;
create policy "deposit_photos_public_read"
on storage.objects for select
to public
using (bucket_id = 'deposit-photos');

drop policy if exists "deposit_photos_auth_insert" on storage.objects;
create policy "deposit_photos_auth_insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'deposit-photos');

drop policy if exists "deposit_photos_auth_update_own" on storage.objects;
create policy "deposit_photos_auth_update_own"
on storage.objects for update
to authenticated
using (bucket_id = 'deposit-photos' and owner = auth.uid())
with check (bucket_id = 'deposit-photos' and owner = auth.uid());

commit;
