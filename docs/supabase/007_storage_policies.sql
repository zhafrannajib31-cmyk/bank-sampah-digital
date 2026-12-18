-- Tahap C (draft SQL, BELUM diterapkan). Policy Storage untuk bucket deposit-photos.
-- Jalankan setelah bucket `deposit-photos` dibuat di Supabase Dashboard -> Storage.

begin;

-- Demo UAS: public read agar URL foto langsung tampil.
drop policy if exists deposit_photos_public_read on storage.objects;
create policy deposit_photos_public_read
on storage.objects for select
using (bucket_id = 'deposit-photos');

-- Upload hanya untuk user terautentikasi.
drop policy if exists deposit_photos_auth_upload on storage.objects;
create policy deposit_photos_auth_upload
on storage.objects for insert
to authenticated
with check (bucket_id = 'deposit-photos' and auth.uid() is not null);

-- Hapus hanya pemilik path / admin aplikasi (opsional; path draft FE: deposits/<uuid>.<ext>).
-- Untuk UAS bisa dilewati; admin bisa hapus manual dari Dashboard Storage.

commit;
