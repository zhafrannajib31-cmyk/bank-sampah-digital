# Desain Tahap B — Migrasi Backend BSD ke Supabase

Status: desain saja (belum implementasi). Tidak ada perubahan kode aplikasi, database, konfigurasi deployment, atau secrets.

Acuan: `docs/PLAN_MIGRASI_BACKEND_SUPABASE.md`, `AGENTS.md`, `be-bsd/prisma/schema.prisma`, endpoint NestJS/FE hasil Tahap A.

## Keputusan (konteks UAS)

- Migrasi akun/password: **reset massal**. User set password baru lewat alur reset Supabase saat cutover. Hash `scrypt` NestJS tidak dimigrasikan.
- Cakupan: **semua endpoint BE yang ada** (termasuk admin CRUD, off-taker, reports petugas, cancel/correct transaksi, reset-password; mismatch FE `changePassword` dibenahi saat implementasi).
- Aksi uang/status kritis: **RPC SQL atomik + idempotent** (bukan direct table write dari FE).

## 1. Pemetaan identitas (auth.users <-> users bisnis)

Masalah: `public.users.id` (UUID) saat ini dipakai sebagai FK oleh hampir semua tabel bisnis. Supabase Auth punya `auth.users.id` terpisah.

Desain yang dipilih (minim risiko data):

- Pertahankan `public.users.id` (UUID bisnis lama) sebagai PK/FK bisnis.
- Tambah kolom `public.users.auth_user_id uuid unique references auth.users(id)` (nullable saat transisi, wajib setelah cutover).
- Saat user Supabase login pertama kali / reset password selesai, link dilakukan oleh RPC/Edge Function admin-safe:
  - cari `public.users` by email (lowercase) yang belum ter-link;
  - set `auth_user_id = auth.uid()`;
  - tolak jika email tidak ditemukan / akun `inactive` / sudah ter-link ke auth user lain.
- Policy RLS memakai `auth.uid() = users.auth_user_id` (bukan mencocokkan `users.id` langsung ke `auth.uid()`), kecuali saat nanti diputuskan menyamakan ID (butuh migrasi data besar; tidak dipilih).

Dampak:
- Tidak perlu menulis ulang seluruh FK bisnis.
- Butuh satu langkah "link account" yang aman dan idempotent.
- Akun admin/petugas dibuat oleh admin (Edge Function service role) lalu dikirim undangan/reset password.

Kolom profil yang tetap di `public.users`: `name`, `email`, `phone`, `role`, `status`, `saldo`, `referral_code`, `referred_by_id`, timestamps. `password_hash` tidak dipakai lagi setelah cutover (boleh dipertahankan sementara read-only lalu di-drop di tahap cleanup).

## 2. Pemetaan tabel

Tabel bisnis dipertahankan (nama/kolom mengikuti schema Prisma saat ini, penyesuaian nama snake_case DB tetap):

| Tabel | Sumber kebenaran | Akses FE (target) | Catatan |
|---|---|---|---|
| `users` | profil + role + saldo + referral | select/update sendiri; admin read/manage via RPC/Edge Function | `saldo` hanya berubah lewat RPC/trigger terkontrol. |
| `bank_sampah_units` | master unit | read publik-auth; CRUD admin | RLS read untuk role login; write admin. |
| `unit_staff` | penugasan petugas-unit | read terbatas; admin manage | Kunci otorisasi petugas. |
| `waste_categories` | master kategori | read auth; CRUD admin |  |
| `waste_prices` | histori harga | read auth; CRUD admin | Harga unit override global; query/view untuk harga berlaku. |
| `deposits` | pengajuan setoran | read owner/staff/admin; create/cancel via RPC | `waste_photo_url`, `dry_waste_confirmed`, pickup fields wajib divalidasi server-side. |
| `deposit_items` | item setoran | read ikut deposit; write via RPC | `unit_price_snapshot` immutable setelah konfirmasi. |
| `pickup_trackings` | tracking pickup | read owner/staff/admin; insert/update via RPC petugas | Simulasi ditandai jelas. |
| `transactions` | transaksi bernilai uang | read owner/staff/admin; create/cancel/correct via RPC | Status `active/cancelled/corrected`. |
| `transaction_events` | audit | read admin/terkait; insert hanya RPC | Alasan wajib untuk batal/koreksi/tolak. |
| `withdrawals` | pencairan | read owner; create via RPC | Idempotency key unik. |
| `promo_claims` | klaim promo/referral | read owner; create via RPC | Unique/constraint anti double-claim. |
| `sorting_hub_stocks` | stok hub | read admin; mutate via RPC | Dipotong atomik saat offtaker sale. |
| `offtaker_sales` | penjualan off-taker | read admin; create via RPC | Catat margin/laba. |
| `content_articles` | konten | read sesuai publikasi; admin manage | Bisa dipetakan belakangan (non-kritis). |
| `notifications` | reminder/notifikasi | read owner; create via RPC/cron | Simulasi. |
| `refresh_tokens`, `password_reset_tokens` | legacy NestJS | tidak dipakai | Jangan dipakai sumber sesi baru; cleanup setelah cutover. |

View/helper yang disarankan (read-only):
- `v_active_prices`: harga aktif per kategori+unit dengan prioritas harga unit.
- `v_nasabah_deposits`: deposit + item ringkas milik nasabah.
- `v_petugas_deposits`: deposit + nasabah + unit untuk petugas bertugas.
- `v_admin_profit_summary`, `v_admin_stock_summary`, `v_admin_trends`: untuk report.

## 3. RLS (Row Level Security)

Asumsi helper function:

```sql
create function public.current_app_user()
returns public.users
language sql stable security definer
as $$
  select u.* from public.users u where u.auth_user_id = auth.uid() limit 1;
$$;

create function public.is_admin() returns boolean ...;
create function public.is_petugas_of_unit(p_unit_id uuid) returns boolean ...;
```

Semua function helper `security definer` harus dibatasi `search_path` dan hanya expose boolean/id minimum.

| Tabel | Select | Insert | Update | Delete |
|---|---|---|---|---|
| `users` | user sendiri; admin semua | admin/service role saja | user sendiri untuk field profil aman (`name`,`email`,`phone`); admin untuk `role/status/unit assignment` via RPC | tidak |
| `bank_sampah_units` | semua user login (atau publik untuk published) | admin | admin | admin (soft-delete disarankan) |
| `unit_staff` | petugas sendiri; admin | admin | admin | admin |
| `waste_categories` | user login | admin | admin | admin |
| `waste_prices` | user login | admin | admin | admin |
| `deposits` | nasabah pemilik; petugas unit terkait; admin | nasabah sendiri via RPC saja | tidak langsung (RPC) | tidak |
| `deposit_items` | ikut deposit | RPC saja | RPC saja | tidak |
| `pickup_trackings` | ikut deposit | RPC petugas/admin | RPC petugas/admin | tidak |
| `transactions` | nasabah pemilik; petugas unit terkait; admin | RPC saja | RPC admin saja | tidak |
| `transaction_events` | admin; nasabah/petugas terkait sesuai kebutuhan audit | RPC saja | tidak | tidak |
| `withdrawals` | nasabah pemilik; admin | RPC saja | RPC/service saja | tidak |
| `promo_claims` | nasabah pemilik; admin | RPC saja | tidak | tidak |
| `sorting_hub_stocks` | admin; petugas unit terkait (opsional) | RPC/admin | RPC saja | tidak |
| `offtaker_sales` | admin | RPC saja | tidak | tidak |
| `notifications` | user pemilik | RPC/system | user pemilik (mark read) opsional | tidak |
| `content_articles` | published publik; admin semua | admin | admin | admin |

Kebijakan penting:
- FE tidak boleh `insert/update/delete` langsung ke tabel uang/status (`transactions`, `withdrawals`, `promo_claims`, `transaction_events`, `sorting_hub_stocks`, saldo user).
- `deposits` insert/update dibatasi RPC agar validasi min 5kg/radius/foto/checklist/pickup fee tidak bisa dibypass.
- Petugas di-scope oleh `unit_staff.status='active'` dan `unit_staff.unit_id = deposit.unit_id`.

## 4. RPC / Edge Function (aksi kritis)

Konvensi umum RPC:
- `security definer` + `set search_path = public`.
- Cek auth (`auth.uid()`), role, kepemilikan, assignment unit, status state-machine.
- `select ... for update` pada row deposit/transaction/user saldo terkait.
- Idempotency key unik (tabel `idempotency_keys` atau unique constraint per aksi+key).
- Tulis `transaction_events` untuk aksi audit.
- Return shape JSON yang stabil untuk FE.

### 4.1 Auth/profil

| RPC/Function | Pengganti endpoint | Catatan |
|---|---|---|
| `link_my_account()` | pasca-login/reset | Link `auth.uid()` ke `public.users` by email; idempotent. |
| `admin_create_user(...)` (Edge Function, service role) | `POST /users` | Buat auth user + profil + role; petugas wajib assignment unit; kirim undangan/reset. |
| `admin_set_user_status(user_id, status)` | `PATCH /users/:id/aktifasi` | Admin only. |

Login/register/logout/refresh Google/reset password memakai Supabase Auth langsung (tanpa RPC bisnis), kecuali linking profil.

### 4.2 Deposit/pickup

| RPC | Pengganti | Aturan |
|---|---|---|
| `create_deposit(payload jsonb, idempotency_key text)` | `POST /deposits` | Validasi: role nasabah aktif; unit published/open sesuai aturan; item >=1; berat estimasi >0; pickup => address+lat+lng+schedule, radius <=3km, total estimasi >=5kg, fee 5000-10000 dihitung server; dropoff => fee 0; `dry_waste_confirmed=true`; `waste_photo_url` wajib; buat QR token/expiry; insert deposit+items+event. |
| `cancel_my_deposit(deposit_id, reason)` | `PATCH /deposits/:id/batal` | Milik sendiri, status `menunggu`, alasan wajib, tulis event. |
| `petugas_accept_deposit(deposit_id)` | `PATCH /deposits/:id/status` | Petugas unit assigned, `menunggu -> diproses`, event. |
| `petugas_update_weights(deposit_id, items jsonb)` | `PATCH /deposits/:id/weight` | Petugas unit, status diproses, berat aktual >0. |
| `petugas_calculate_value(deposit_id)` | `POST /deposits/:id/value` | Hitung dari berat aktual + harga aktif/snapshot candidate; return breakdown; tidak finalisasi transaksi. |
| `confirm_deposit(deposit_id, idempotency_key text)` | `POST /deposits/:id/confirm` | **Kritis**. Lock deposit; cek assignment+status; idempotent return transaksi existing; hitung total server-side; set snapshot harga; insert transaction active; update deposit selesai; update saldo/stok sesuai desain saldo final; insert event. |
| `petugas_reject_deposit(deposit_id, reason)` | `PATCH /deposits/:id/tolak` | Petugas unit, alasan wajib, status dibatalkan, event. |
| `assign_courier(deposit_id)` | `PATCH /deposits/:id/assign-courier` | Petugas unit, pickup only, set courier + pickup_status. |
| `update_pickup_tracking(deposit_id, status, lat, lng, eta_minutes, note)` | `PATCH /deposits/:id/tracking` | Petugas/courier assigned, state machine pickup valid. |
| `refresh_deposit_qr(deposit_id)` | `POST /deposits/:id/qr` | Nasabah pemilik. |
| `verify_deposit_qr(deposit_id, qr_token)` | `POST /deposits/:id/verify-qr` | Petugas unit, token match + belum expired. |

### 4.3 Transaksi/uang

| RPC | Pengganti | Aturan |
|---|---|---|
| `get_my_saldo()` / view | `GET /transactions/saldo` | Ambil dari DB; tidak hitung di FE. |
| `admin_cancel_transaction(transaction_id, reason, idempotency_key)` | `POST /transactions/:id/cancel` | Admin only; transaksi active; alasan wajib; lock transaction+user saldo; rollback efek saldo/stok; status cancelled; event audit. |
| `admin_correct_transaction(transaction_id, items, reason, idempotency_key)` | `POST /transactions/:id/correct` | Admin only; active; alasan wajib; hitung delta berat/nilai server-side; update saldo/stok atomik; status corrected/atau catat koreksi sesuai model; event audit. |
| `create_withdrawal(amount, channel, account_number, account_name, idempotency_key)` | `POST /withdrawals` | Nasabah only; amount >0; min Rp10.000; saldo cukup; lock user saldo row; idempotent; insert withdrawal pending/processing/success simulasi; debit saldo atomik; event/audit. |
| `claim_welcome_bonus(idempotency_key)` | `POST /withdrawals/promo/welcome` | Cek kuota 100, belum klaim, atomik. |
| `claim_referral_bonus(referral_code, idempotency_key)` | `POST /withdrawals/promo/referral` | Validasi kode, anti self-referral, belum klaim, atomik. |

### 4.4 Offtaker/report/admin

| RPC/View | Pengganti | Aturan |
|---|---|---|
| `record_offtaker_sale(...)` | `POST /offtaker/sales` | Admin; lock stok kategori/unit; tolak jika stok kurang; insert sale; kurangi stok atomik. |
| `admin_stock_summary()` view/RPC | `GET /reports/admin/stock` | Admin only. |
| `admin_trends(days)` | `GET /reports/admin/trends` | Admin only. |
| `admin_profit_summary()` | `GET /reports/admin/profit` | Admin only; formula `pickup fee + margin - promo`. |
| `petugas_daily_summary(unit_id)` | `GET /reports/petugas/:unitId` | Petugas assigned ke unit. |

## 5. Storage

- Bucket: `deposit-photos` (private atau public sesuai keputusan tampil; default public read untuk demo UAS agar sederhana, write terbatas).
- Path: `deposits/{auth_user_id}/{uuid}.{ext}`.
- Policy:
  - insert: nasabah terautentikasi, path prefix milik sendiri.
  - read: public (demo) atau signed URL (lebih aman). Untuk UAS: public read bucket + nama file acak.
  - delete: admin/pemilik terbatas (opsional).
- Batasan: image only, max 5 MB (tetap divalidasi di FE; server-side lewat Edge Function jika perlu).

## 6. Risiko data & mitigasi

1. **Double confirm / double withdraw / double claim**: unique idempotency key + `select for update` + transaksi DB.
2. **Saldo dobel-akibat trigger lama + RPC baru**: saat Tahap C, audit semua trigger saldo dari migrasi SQL; pilih satu sumber mutasi saldo (RPC saja atau trigger saja), lalu nonaktifkan yang lain secara eksplisit.
3. **RLS bocor data**: uji tabel sensitif dengan token nasabah/petugas/admin; deny by default.
4. **Petugas lintas unit**: semua RPC petugas wajib cek `unit_staff` aktif.
5. **Harga berubah setelah submit**: konfirmasi memakai harga aktif saat konfirmasi dan menyimpan `unit_price_snapshot`; transaksi lama tidak dihitung ulang.
6. **Migrasi akun gagal link**: sediakan RPC `link_my_account` idempotent + laporan user yang belum ter-link; admin bisa relink via service role.
7. **Reset massal UX**: kirim instruksi reset password; akun lama tetap ada, hanya credential login yang di-set ulang.
8. **Perbedaan bentuk response Supabase vs NestJS**: bungkus operasi kompleks lewat RPC dengan JSON shape mendekati kontrak FE saat ini untuk meminimalkan ubahan FE.
9. **Storage URL lama lokal**: data lama `/uploads/...` hanya valid di host lama; untuk demo UAS gunakan data baru / seed ulang / mapping manual jika perlu.

## 7. Checklist verifikasi Tahap C/D (nanti)

- Auth: register nasabah, login, refresh session, reset password, Google login, logout, `/auth/me`, update profil.
- RBAC: nasabah tidak bisa baca data nasabah lain; petugas hanya unitnya; admin-only endpoint tertolak untuk non-admin.
- Deposit: dropoff, pickup <5kg ditolak, pickup >3km ditolak, tanpa foto/checklist ditolak, fee server-side benar.
- Konfirmasi: atomik, retry idempotent, saldo/stok tidak ganda.
- QR: token valid/expired/invalid.
- Withdrawal: min Rp10.000, saldo kurang ditolak, idempotent, saldo tidak negatif saat paralel.
- Promo: welcome kuota, referral anti self/anti double.
- Admin: cancel/correct transaksi butuh alasan, audit event tercatat, saldo/stok konsisten.
- Reports/offtaker: angka sesuai transaksi aktif.
- Storage: upload image only, URL bisa dibuka sesuai policy.

## 8. Urutan implementasi yang direkomendasikan (Tahap C)

1. Siapkan SQL desain final (helper auth/RLS, view harga aktif, RPC idempotency).
2. Auth + profil + linking + admin create user.
3. Master data read-only (units/categories/prices) + RLS.
4. Deposit create/upload/list/detail/cancel.
5. Petugas flow (accept/weight/value/confirm/reject/QR/tracking).
6. Withdrawals + promo.
7. Reports + offtaker + admin cancel/correct.
8. Cutover FE (`API_BASE_URL`/adapter) dan uji end-to-end.

Batasan: dokumen ini adalah desain Tahap B. Implementasi membutuhkan persetujuan eksplisit “lanjut Tahap C”. Tidak ada secrets yang ditulis di dokumen ini.