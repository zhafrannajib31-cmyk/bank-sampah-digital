# Supabase migration (BSD)

Status: **fondasi fase 1-2 (parsial, aman dijalankan bertahap)**. Tidak menggantikan semua endpoint NestJS.

## Jalankan (Supabase SQL Editor, urut)
1. `migrations/0001_auth_profile_bridge.sql` - tambah `users.auth_user_id`, helper `current_app_*`, trigger tautkan/create profil nasabah dari `auth.users`.
2. `migrations/0002_rls_core.sql` - RLS inti (users/units/categories/prices/deposits/items/transactions/withdrawals/promo/notifications/pickup_trackings).
3. `migrations/0003_money_rpcs.sql` - RPC atomik/idempotent nasabah (`create_withdrawal`, `claim_welcome_bonus`, `claim_referral_bonus`, `create_deposit`, `generate_deposit_qr`).
4. `migrations/0004_link_my_account.sql` - RPC fallback penautan akun (dipanggil FE).
5. `migrations/0005_petugas_rpcs.sql` - RPC aksi petugas atomik (`set_deposit_weights`, `confirm_deposit`, `reject_deposit`, `assign_courier`, `update_pickup_tracking`, `verify_deposit_qr`) + refresh saldo.
6. `migrations/0006_deposit_accept_value.sql` - RPC `accept_deposit`, `calculate_deposit_value`.
7. `migrations/0007_reports_rpcs.sql` - RPC laporan admin (stock/trends/profit).
8. `migrations/0008_withdrawal_rpc_compat.sql` - perbaiki signature `create_withdrawal` ke `p_channel` (sesuai FE).
9. `migrations/0009_storage_deposit_photos.sql` - policy Storage bucket `deposit-photos` (buat bucket publik dulu).
10. `migrations/0010_cancel_deposit.sql` - RPC pembatalan setoran nasabah (atomik, alasan wajib).
11. `migrations/0011_service_role_grants.sql` - pulihkan grant `service_role` pada tabel/sequence `public` (diperlukan Edge Function `admin-create-user`).

> Jangan jalankan reset/drop schema. DB target = project Supabase produksi yang sama (sesuai konfirmasi).

## Setelah SQL
- Supabase Auth: aktifkan Email + Google provider; set Redirect URL/Site URL ke domain FE (`https://<domain>/login`, `http://localhost:3000/login`).
- Password akun scrypt lama (Nest) **tidak bisa dipindah** ke Supabase Auth. Jalur aman: user pakai reset-password / aktivasi ulang; akun Google bisa login dan ditautkan otomatis by email (trigger).
- Storage: buat bucket publik `deposit-photos`, lalu jalankan `0009` (policy read publik + insert/update untuk uploader).
- FE env (Vercel/local): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_AUTH_PROVIDER=supabase`. `NEXT_PUBLIC_API_URL` + `API_PROXY_URL` tetap dipertahankan sampai fallback Nest habis.
- Edge Function `admin-create-user`: deploy via Dashboard > Deploy a new function > via editor (nama persis `admin-create-user`), paste isi `functions/admin-create-user/index.ts`. Function memakai `withSupabase({ auth: "user" })` + client admin dari `SUPABASE_SECRET_KEYS.default`; biarkan `verify_jwt` aktif. Jalankan `0011` dulu agar `service_role` punya grant tabel.

## Sudah dicakup (mode Supabase)
- Auth FE (`fe-bsd/src/features/auth/api.ts`).
- RPC nasabah: withdraw, welcome/referral bonus, create deposit, generate QR, cancel deposit (`fe-bsd/src/features/nasabah/api.ts`).
- Aksi + list deposit petugas via RPC/PostgREST (`fe-bsd/src/features/petugas/api.ts`).
- Laporan admin via RPC (`fe-bsd/src/features/admin/mis-api.ts`).
- Master-data admin CRUD kategori/harga/unit via PostgREST (`fe-bsd/src/features/admin/master-data-api.ts`).
- List + aktif/nonaktif akun via PostgREST (`fe-bsd/src/features/admin/accounts-api.ts`).

## Masih butuh verifikasi / deploy
- Buat akun petugas/admin: FE memanggil Edge Function `admin-create-user` (perlu di-deploy).
- Upload foto Storage + detail transaksi/saldo nasabah + reminders: perlu tes runtime.
- Offtaker B2B (BSD-89) - sengaja ditahan sesuai keputusan.

## Risiko
- RLS mengunci akses anon/authenticated; `service_role` melewati RLS tetapi tetap membutuhkan grant tabel (`0011`).
- RPC `create_deposit` memakai pickup fee default Rp5.000 (dalam aturan Rp5.000-10.000) - sesuaikan bila kebijakan final beda.
- Sebelum cutover penuh, jangan matikan NestJS untuk endpoint yang belum punya RPC/policy.