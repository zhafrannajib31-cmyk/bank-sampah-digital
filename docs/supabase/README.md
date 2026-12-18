# Draft SQL Supabase (Tahap C)

Status: **draft untuk review/manual apply**, belum diterapkan ke DB. Tidak ada secrets.

## Isi (urutan jalankan)
1. `001_linking_helpers_views.sql` — kolom `users.auth_user_id`, helper RLS, fungsi `link_my_account()`, view harga aktif.
2. `006_auth_user_trigger.sql` — auto link akun seed / auto buat profil nasabah baru saat Supabase Auth user dibuat. **Jalankan setelah 001.**
3. `002_rls.sql` — enable RLS + policy per tabel.
4. `003_rpcs.sql` — tabel `idempotency_keys` + RPC kritis: `create_deposit`, `confirm_deposit`, `create_withdrawal`.
5. `004_rpcs_admin_promo.sql` — RPC promo (`claim_welcome_bonus`, `claim_referral_bonus`) dan admin (`admin_cancel_transaction`, `admin_correct_transaction`).
6. `005_rpcs_remaining.sql` — draft RPC sisa: accept/weight/value/reject/assign-courier/tracking/refresh-qr/verify-qr/offtaker sale.
7. `007_storage_policies.sql` — policy bucket `deposit-photos` (public read untuk demo, upload authenticated). Jalankan setelah bucket dibuat di Dashboard.

## Catatan penting sebelum apply
1. **Jangan update `users.saldo` manual** di RPC baru selama trigger saldo existing aktif (`transactions_sync_saldo_trg`, `withdrawals_sync_saldo_trg`, `promo_claims_sync_saldo_trg`). Trigger sudah menghitung saldo dari ledger.
2. Review kesesuaian nama kolom dengan schema aktual (`pickup_fee`/`net_value`/`qr_token`/`dry_waste_confirmed`/`waste_photo_url` dll) — schema Prisma adalah sumber kebenaran.
3. Draft SQL belum di-test ke DB live; jalankan satu file per query, stop jika error, lalu perbaiki.
4. FE sudah punya mode Supabase parsial dengan `@supabase/supabase-js`; beberapa list/detail/petugas/admin masih perlu mapping response.
5. Jangan jalankan di DB produksi tanpa backup/snapshot dan test.

## Bloker untuk lanjut implementasi penuh
- Apply SQL manual di Supabase SQL Editor (saya tidak bisa apply DB dari sini).
- Isi env FE: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (service role **jangan** di FE).
- Buat bucket `deposit-photos` di Supabase Storage lalu jalankan `007_storage_policies.sql`.
- Buat/cek akun Auth untuk seed (email sama dengan `public.users`) agar trigger `006` me-link, bukan menduplikat profil.
