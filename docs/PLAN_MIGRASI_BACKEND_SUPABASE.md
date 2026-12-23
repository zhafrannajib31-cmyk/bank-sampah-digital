# Rencana Migrasi Backend BSD ke Supabase

Dokumen ini adalah instruksi kerja untuk OpenCode. Tujuannya mengganti backend NestJS dengan layanan Supabase, sambil mempertahankan frontend Next.js, data bisnis, kontrol akses, dan aturan transaksi BSD.

## 1. Hasil akhir yang dituju

- Frontend tetap berjalan di Vercel.
- Backend HTTP tidak lagi dijalankan di NestJS atau Railway.
- Supabase menyediakan PostgreSQL, Auth, Row Level Security (RLS), Storage bila dibutuhkan, dan Edge Functions untuk endpoint yang perlu logika server.
- Data bisnis lama tetap dipakai. Jangan menghapus, reset, atau mengosongkan database produksi.
- Semua aksi bernilai uang atau mengubah status penting dilindungi oleh constraint/database function dan diuji untuk konkurensi serta retry.

## 2. Konteks repository yang perlu dipertahankan

Backend NestJS saat ini ada di `be-bsd/`, dengan skema Prisma di `be-bsd/prisma/schema.prisma` dan migrasi SQL di `be-bsd/prisma/migrations/`. Entitas utama mencakup `users`, `bank_sampah_units`, `unit_staff`, `waste_categories`, `waste_prices`, `deposits`, `deposit_items`, `transactions`, `pickup_trackings`, `withdrawals`, `promo_claims`, `sorting_hub_stocks`, `offtaker_sales`, `transaction_events`, `content_articles`, dan `notifications`.

Frontend memusatkan pemanggilan HTTP di `fe-bsd/src/lib/api/client.ts`, tetapi fitur masih memanggil endpoint NestJS melalui API modules. Inventaris penting yang harus dicocokkan dengan route dan layar aktual:

| Area | Route NestJS sekarang | Tujuan migrasi |
|---|---|---|
| Auth | `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/me`, forgot/reset password, Google OAuth | Supabase Auth untuk sesi/password; `profiles` untuk profil, role, dan status. Ganti auth UI/session storage dan route guard FE. Evaluasi Google OAuth serta callback. Cocokkan juga `change-password`: FE memanggilnya, pastikan perilaku sumber saat ini sebelum migrasi. |
| Unit & master | `/units`, `/waste-categories`, `/waste-prices` | Query Supabase dengan RLS untuk pembacaan; perubahan data admin melalui RLS yang ketat dan/atau Edge Function. Pertahankan histori harga. |
| Nasabah | `/deposits`, `/transactions`, `/withdrawals`, `/notifications/reminders`, foto setoran | Baca data melalui RLS; buat setoran, pembatalan, klaim promo, dan penarikan melalui RPC/Edge Function sesuai invariants di bawah. Pindahkan upload ke Supabase Storage dengan policy bucket. |
| Petugas | `/deposits/petugas`, weight/value/confirm/reject, assign courier, tracking, QR, transaksi unit | Validasi keanggotaan unit di database, bukan hanya UI. Timbang dan konfirmasi hanya oleh petugas unit yang berhak. |
| Admin/MIS | `/users`, `/admin`, `/reports/admin/*`, pengelolaan unit/kategori/harga, offtaker sales | Terapkan role admin di database. Semua laporan harus menggunakan data transaksi aktual, dengan status simulasi yang tetap jelas. |

Sebelum mengubah kode, OpenCode wajib memeriksa seluruh controller/service NestJS, pemanggilan di `fe-bsd/src/features/**`, mock routes, proxy `fe-bsd/next.config.ts`, guard di `fe-bsd/src/lib/auth/`, dan test yang sudah ada. Daftar di atas bukan pengganti pemeriksaan kode lengkap.

## 3. Arsitektur target

### 3.1 Identitas dan sesi

- Gunakan Supabase Auth untuk pendaftaran/login/email, reset password, refresh session, logout, dan OAuth yang memang didukung produk.
- Simpan profil BSD terpisah dari credential Auth. Relasikan `profiles.id` ke `auth.users.id` dan simpan nama, telepon, status akun, role, referral fields yang diperlukan.
- Role yang didukung tetap `nasabah`, `petugas`, dan `admin`. Pengguna tidak boleh mengubah role/status/keanggotaan unit miliknya sendiri.
- Gunakan sesi Supabase yang sesuai untuk Next.js; jangan menaruh `service_role`/secret key di browser. Ganti cookie role buatan sendiri dengan pemeriksaan sesi/role yang dapat diverifikasi server-side.
- Audit format password saat ini: NestJS menyimpan hash `scrypt`. Jangan menganggap hash itu dapat dipindahkan langsung ke Supabase Auth. Buat rencana reset password/migrasi akun yang aman dan komunikasikan dampaknya sebelum mengaktifkan sistem baru.

### 3.2 Akses data dan operasi server

- Frontend boleh memakai Supabase client dengan publishable/anon key untuk query yang aman oleh RLS.
- Operasi sensitif harus berada pada Postgres function/RPC atau Supabase Edge Function; gunakan database function untuk perubahan data yang perlu satu transaksi atomik.
- Edge Functions memakai TypeScript/Deno. Validasi input, identitas JWT, role, unit staff, rate limit yang sesuai, error bahasa Indonesia, dan idempotency harus eksplisit.
- Jika Edge Function memakai secret/service role, simpan hanya di Supabase Secrets dan validasi identitas serta hak akses sendiri. Secret/service role melewati RLS dan tidak boleh dikirim ke frontend.
- Untuk database function `SECURITY DEFINER`, set `search_path` secara aman, batasi `EXECUTE` ke role yang sesuai, dan jangan menerima `user_id`, saldo, role, harga final, atau actor sebagai klaim tepercaya dari klien. Ambil identitas dari `auth.uid()`/JWT terverifikasi.

### 3.3 Tabel identitas dan foreign key

- Petakan relasi semua tabel pemilik ke `profiles.id`/`auth.users.id` dengan konsistensi UUID. Audit semua foreign key ke `users` sebelum mengganti atau mempertahankan nama tabel.
- Pertahankan ID pengguna lama bila pemetaan Auth dapat dilakukan dengan aman. Karena hash password lama tidak kompatibel secara langsung, sediakan proses aktivasi/reset password; jangan membuat akun baru tanpa menyambungkan data historis ke pemilik yang benar.
- Jangan mengubah atau membuang tabel lama sebelum backup, pemetaan, jumlah record, dan foreign key diverifikasi.

## 4. Invariants bisnis yang tidak boleh berubah

Implementasi baru harus mempertahankan aturan berikut secara server/database-side:

1. Nilai final = berat aktual petugas × snapshot harga/kg. Estimasi dari nasabah tidak pernah menjadi berat final.
2. `deposit_items.unit_price_snapshot` mencatat harga saat transaksi diproses; perubahan harga tidak mengubah transaksi lama.
3. Pickup fee dihitung/ditentukan server sesuai aturan produk: pickup Rp5.000–Rp10.000; dropoff Rp0. Validasi kebijakan fee yang sedang berlaku sebelum implementasi.
4. Deposit baru berstatus selesai setelah petugas berwenang mengonfirmasi. Dalam satu transaksi database: cek status, cek unit staff, hitung nilai, simpan transaction/ledger dan event, ubah status, perbarui saldo. Retry dengan idempotency key sama tidak boleh menggandakan transaksi atau saldo.
5. Penarikan saldo memeriksa saldo cukup dan membuat reservasi/pengurangan serta withdrawal/ledger secara atomik. Wajib idempotent. Nilai promo/referral juga harus punya constraint agar klaim ganda tertolak.
6. Nasabah hanya mengakses data miliknya. Petugas hanya mengakses unit yang menjadi anggotanya. Admin-only mutations hanya untuk admin. Terapkan di RLS/database, bukan UI saja.
7. Pembatalan/koreksi setelah konfirmasi wajib menyimpan alasan dan `transaction_events`/audit event; koreksi harus menghasilkan ledger yang dapat direkonsiliasi, bukan mengedit sejarah tanpa jejak.
8. QR bersifat unik, kedaluwarsa, dan diverifikasi server-side. Tracking kurir, harga, lokasi, pembayaran/pencairan contoh tetap diberi tanda simulasi.
9. Semua nominal memakai `numeric/decimal`, bukan floating point JS sebagai sumber kebenaran.
10. Registrasi publik hanya membuat nasabah. Petugas/admin dibuat atau diaktifkan oleh admin melalui jalur terlindungi.

## 5. Tahapan implementasi

### Tahap A — inventaris dan keputusan migrasi

1. Buat tabel pemetaan lengkap NestJS controller/service/DTO → layar FE → tabel/RPC/Edge Function target.
2. Catat semua perbedaan kontrak respons, termasuk API yang belum digunakan, route yang dipanggil FE tetapi tidak ditemukan di controller, mode mock, uploads, Google login, dan reminders.
3. Tentukan strategi memakai project Supabase yang sudah ada. Buat backup/export sebelum perubahan skema. Identifikasi apakah database Supabase tersebut berisi data produksi.
4. Sampaikan risiko autentikasi/password dan rencana kompatibilitas terlebih dahulu. Jangan melakukan cutover atau mutasi data destruktif di tahap ini.

### Tahap B — skema dan migrasi database

1. Buat migrasi SQL Supabase yang dapat diulang/ditinjau dan mempertahankan skema bisnis, enum/check constraints, indexes, foreign keys, unique idempotency keys, dan event/audit tables.
2. Pindahkan atau sesuaikan histori Prisma secara terkontrol. Jangan menjalankan `migrate reset`, `DROP SCHEMA`, atau seed yang menimpa data produksi.
3. Buat profil Auth, relasi staff-unit, role, helper policies, serta trigger/function saldo bila dipilih. Dokumentasikan sumber saldo tunggal dan mekanisme rekonsiliasi.
4. Terapkan RLS untuk setiap tabel yang memuat data privat. Default harus deny; tambahkan policy per role/use case. Uji akses lintas nasabah dan lintas unit.
5. Jalankan migrasi pada project staging terlebih dahulu, lalu verifikasi schema diff dan jumlah data.

### Tahap C — endpoint/operasi Supabase

1. Implementasikan autentikasi, profil, unit dan master kategori/harga.
2. Implementasikan lifecycle setoran: create, list/detail, estimasi display, timbang, snapshot harga, nilai, confirm atomik/idempotent, reject, cancel/correction with reason/events.
3. Implementasikan pickup assignment/status/tracking dan QR verification dengan ownership/unit checks.
4. Implementasikan withdrawal, promo/referral, saldo, transaction history, sorting stock, offtaker sales, notifications/reminders, serta laporan MIS.
5. Setiap fungsi harus punya DTO/schema validasi, error contract Indonesia, authorization, dan test positif/negatif/konkurensi.
6. Untuk setiap aksi mutasi, dokumentasikan tabel yang disentuh dan jaminan rollback atomik.

### Tahap D — migrasi frontend

1. Ganti transport `fe-bsd/src/lib/api/client.ts` dan pemanggilan API feature agar memakai Supabase client/Edge Function sesuai rancangan.
2. Migrasikan login/register/reset/logout/profile, refresh session, Google callback bila dipakai, dan middleware/proxy role checks.
3. Ganti semua pemanggilan auth, nasabah, petugas, admin, MIS, units, notifications, photos. Pertahankan UI, loading/error state, dan label simulasi.
4. Hapus mode Nest proxy dan env API lama hanya setelah seluruh penggunaan `NEXT_PUBLIC_API_URL`, `API_PROXY_URL`, dan request routes sudah tidak diperlukan.
5. Environment Vercel hanya berisi URL Supabase dan publishable/anon key. Jangan masukkan service role key atau secret.

### Tahap E — verifikasi dan cutover

1. Jalankan lint/test/build untuk FE dan fungsi Supabase. Tambahkan test RLS dan SQL/RPC untuk transaksi atomik/idempotent.
2. Uji alur lengkap: daftar/login, hak akses per role/unit, pengajuan, timbang, harga snapshot, confirm dua kali/retry, saldo, withdrawal bersamaan, cancel/correction, QR, pickup, MIS, dan upload foto.
3. Uji isolasi data dengan dua nasabah dan dua unit berbeda. Uji input invalid, token expired, status race, dan double-click/retry.
4. Bandingkan hasil data/nominal dengan perilaku NestJS saat ini. Jangan menghapus atau menonaktifkan backend lama sampai acceptance checks lulus.
5. Lakukan cutover FE melalui Vercel environment/deploy. Sediakan rollback ke deployment lama dan simpan database backup.
6. Setelah pemilik mengonfirmasi sistem baru sehat dan data konsisten, baru pertimbangkan menonaktifkan Railway. Jangan menghapus service/database tanpa persetujuan eksplisit.

## 6. Acceptance criteria

- Tidak ada request bisnis frontend yang masih bergantung pada NestJS/Railway setelah cutover.
- Supabase Auth menghasilkan sesi yang dapat diverifikasi; role tidak dapat dinaikkan oleh pengguna biasa.
- Semua tabel privat memiliki RLS aktif dan tes akses silang gagal.
- Harga snapshot, berat aktual, pickup fee, saldo, ledger/event, dan status transaksi sesuai aturan BSD.
- Konfirmasi transaksi dan withdrawal atomik serta idempotent pada retry dan request paralel.
- Setiap koreksi/pembatalan sesudah konfirmasi memiliki alasan dan audit event.
- Tidak ada secret/service-role key dalam bundle FE, git, log, atau dokumen publik.
- Lint/test/build area berubah lulus; dokumentasi deployment dan rollback diperbarui.
- Data lama terpetakan/terverifikasi; tidak ada reset atau kehilangan histori tanpa persetujuan.

## 7. Batasan kerja untuk OpenCode

- Kerjakan bertahap; jangan mencoba mengganti semua sistem dalam satu perubahan besar tanpa checkpoint yang bisa direview.
- Jangan menambah dependency npm tanpa persetujuan pengguna, sesuai instruksi repository. Sebelum butuh `@supabase/supabase-js`, paket SSR, atau CLI, cek dependency yang sudah ada dan minta persetujuan untuk paket baru.
- Jangan membaca seluruh folder `docs/`; gunakan hanya file ini dan file kode yang relevan. Jangan mengubah dokumen lain kecuali diminta.
- Jangan commit, push, mengubah secrets hosting, memindahkan data produksi, atau menonaktifkan Railway tanpa instruksi eksplisit.
- Sebelum implementasi, tulis checklist perubahan dan risiko auth/data yang akan berdampak pada pengguna; jika migrasi password memerlukan reset, tampilkan rencana pengalaman pengguna sebelum cutover.
- Setelah implementasi yang disetujui, jalankan lint/test area yang diubah dan laporkan file, migrasi, env yang perlu disetel, hasil verifikasi, batasan, dan langkah cutover/rollback.
