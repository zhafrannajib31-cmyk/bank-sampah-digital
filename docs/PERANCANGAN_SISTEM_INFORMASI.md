# Perancangan Sistem Informasi Bank Sampah Digital

| Field | Nilai |
| --- | --- |
| Dokumen | Perancangan Sistem Informasi (PSI) |
| Versi | 1.0 — 29 November 2026 |
| Ruang lingkup | MVP + revisi BMC (pickup on-demand, pencairan saldo, monetisasi, MIS, pilot) |
| Sumber | `PRD_Bank_Sampah_Digital_v1.1.md`, `BACKLOG..md`, `ERD_KAMUS_DATA.md`, `BPMN_USE_CASE_RBAC.md`, `PERFORMANCE_TARGET.md`, kode `be-bsd/` dan `fe-bsd/` |
| Status | Rancangan yang sudah diimplementasikan sebagian; bagian simulasi ditandai jelas |

> **Catatan simulasi:** lokasi/peta, pergerakan kurir, Payment Gateway e-wallet/bank, data pilot Cikutra/Universitas Widyatama, dan pengingat mingguan memakai data simulasi. Tidak ada API key, dependency, atau environment variable baru yang diperlukan untuk mode ini.

---

## 1. Ringkasan Studi Kasus dan DFD

### 1.1 Ringkasan studi kasus

Bank Sampah Digital (BSD) adalah platform untuk mengelola setoran sampah dari nasabah ke Bank Sampah Unit (BSDU). Nasabah mengajukan setoran melalui PWA dengan dua metode: **antar sendiri (dropoff)** atau **jemput di lokasi (pickup on-demand)**. Petugas/kurir memeriksa, menimbang, dan mengonfirmasi transaksi; nilai final dihitung server dari berat aktual dikali harga per kg yang disnapshot. Saldo insentif dapat dicairkan ke GoPay/OVO/ShopeePay atau rekening bank dalam mode simulasi. Admin mengelola data master, stok sorting hub, penjualan ke off-taker, dan laporan MIS.

Masalah yang diatasi:

1. Nasabah harus datang ke unit tanpa opsi penjemputan dan tanpa informasi kurir.
2. Nilai setoran hanya berupa catatan, tidak dapat dicairkan.
3. Harga, stok, dan laba-rugi dikelola manual sehingga sulit diawasi.
4. Data harga/lokasi belum terverifikasi dan sering disajikan tanpa penanda simulasi.

Pilot terbatas: **Cikutra** dan **Universitas Widyatama**, Bandung (data simulasi dari `be-bsd/prisma/seed.ts`).

### 1.2 Aktor

| Aktor | Peran utama | Kanal |
| --- | --- | --- |
| Nasabah | Mendaftar, melihat katalog harga, mengajukan setoran/pickup, melihat saldo, mencairkan saldo, mengklaim promo | PWA `/nasabah` |
| Petugas / Kurir | Melihat antrean unit, menugaskan diri ke pickup, memeriksa, menimbang, mengonfirmasi, memperbarui pelacakan | PWA `/petugas` |
| Admin | Mengelola unit, kategori, harga, akun, publikasi, artikel; melihat laporan MIS | `/admin` |
| Pengunjung | Membaca beranda, cara kerja, artikel, kontak | Website publik |
| Off-taker (simulasi) | Penerima penjualan sampah dari sorting hub | Dicatat admin via API |
| Payment Gateway (simulasi) | Tujuan pencairan e-wallet/bank | Tidak dipanggil secara eksternal |
| Penyedia peta (simulasi) | Koordinat dan estimasi jarak unit–lokasi | Haversine di server |

### 1.3 DFD Konteks (Level 0)

```mermaid
flowchart LR
    NAS[ Nasabah ] -->|"pengajuan setoran, alamat, jadwal, klaim promo, penarikan"| SYS[ "Bank Sampah Digital" ]
    SYS -->|"katalog harga, status setoran, pelacakan kurir, saldo, notifikasi"| NAS
    PET[ "Petugas / Kurir" ] -->|"berat aktual, hasil periksa, status jemput, konfirmasi"| SYS
    SYS -->|"antrean unit, tugas pickup, ringkasan harian"| PET
    ADM[ Admin ] -->|"data master, harga, akun, penjualan off-taker"| SYS
    SYS -->|"laporan stok, tren, laba-rugi"| ADM
    PUB[ Pengunjung ] -->|"permintaan halaman publik"| SYS
    SYS -->|"artikel dan informasi pemilahan"| PUB
    SYS <-->|"simulasi pencairan"| PG[ "Payment Gateway - SIMULASI" ]
    SYS <-->|"simulasi koordinat dan jarak"| MAP[ "Peta - SIMULASI" ]
    SYS -->|"simulasi penjualan"| OFF[ "Off-taker - SIMULASI" ]
```

### 1.4 DFD Level 1

```mermaid
flowchart TB
    NAS[ Nasabah ] --> P1
    PET[ Petugas ] --> P1
    ADM[ Admin ] --> P1
    P1[ "1.0 Autentikasi dan RBAC" ] --> D1[ "D1 users, unit_staff, token" ]

    NAS --> P2[ "2.0 Katalog dan estimasi" ]
    P2 --> D2[ "D2 waste_categories, waste_prices" ]

    NAS --> P3[ "3.0 Pengajuan setoran dan pickup" ]
    P3 --> D3[ "D3 deposits, deposit_items" ]
    P3 --> MAP[ "Peta - SIMULASI" ]

    PET --> P4[ "4.0 Penjemputan dan pelacakan" ]
    P4 --> D4[ "D4 pickup_trackings" ]

    PET --> P5[ "5.0 Periksa, timbang, konfirmasi" ]
    P5 --> D3
    P5 --> D2
    P5 --> D5[ "D5 transactions, transaction_events" ]

    NAS --> P6[ "6.0 Saldo, promo, pencairan" ]
    P6 --> D6[ "D6 withdrawals, promo_claims" ]
    P6 --> D5
    P6 --> PG[ "Payment Gateway - SIMULASI" ]

    ADM --> P7[ "7.0 Stok hub dan off-taker" ]
    P7 --> D7[ "D7 sorting_hub_stocks, offtaker_sales" ]

    ADM --> P8[ "8.0 Laporan dan notifikasi" ]
    P8 --> D5
    P8 --> D7
    P8 --> D8[ "D8 notifications, content_articles" ]
    P8 --> ADM
    P8 --> NAS
```

### 1.5 Alur data utama

1. Nasabah memilih unit, kategori, estimasi berat, metode, alamat/jadwal (pickup) → `deposits` + `deposit_items` dengan status `menunggu`.
2. Server menghitung `pickup_fee` berdasarkan jarak unit–lokasi (Rp5.000–Rp10.000; Rp0 untuk dropoff) menggunakan Haversine.
3. Petugas memeriksa, menimbang, dan mengisi `actual_weight`; server menyimpan `unit_price_snapshot` harga yang berlaku saat transaksi.
4. Konfirmasi petugas berjalan dalam satu transaksi database dan idempoten → `transactions` + `transaction_events`, status setoran `selesai`.
5. Trigger PostgreSQL menghitung ulang `users.saldo` = maks(0, total `net_value` transaksi + promo − penarikan yang pending/processing/success).
6. Nasabah mencairkan saldo minimal Rp10.000 → `withdrawals` dengan `idempotency_key` dan `is_simulated = true`.
7. Scheduler mingguan (Senin 08.00 WIB) menulis notifikasi pengingat pemilahan untuk nasabah pilot; idempoten per minggu lewat judul.

---

## 2. Kebutuhan Fungsional

FR-01–FR-23 mengikuti PRD v1.1; FR-24–FR-31 adalah penambahan/penyesuaian revisi BMC. Aturan PRD v1.1 nomor 1 (tanpa penjemputan) dan 11 (saldo bukan dana cair) **diganti** oleh FR-24–FR-27.

| ID | Kebutuhan | Aktor | Prioritas |
| --- | --- | --- | --- |
| FR-01 | Registrasi, login, logout, refresh token, reset kata sandi | Nasabah, Petugas, Admin | High |
| FR-02 | Akun petugas/admin hanya dibuat dan diaktifkan admin; registrasi publik hanya nasabah | Admin | High |
| FR-03 | Melihat dan mengubah profil yang diizinkan | Nasabah, Petugas | Medium |
| FR-04 | Daftar unit beserta alamat, jam operasional, status layanan, kontak | Nasabah, Pengunjung | High |
| FR-05 | Pencarian dan filter unit | Nasabah, Pengunjung | Medium |
| FR-06 | Katalog kategori dan harga/kg aktif per unit/global (real-time) | Nasabah | High |
| FR-07 | Pengajuan setoran: unit, kategori, estimasi berat | Nasabah | High |
| FR-08 | Ringkasan estimasi dengan penanda "bukan nilai final" | Nasabah | High |
| FR-09 | Antrean pengajuan untuk unit yang ditugaskan | Petugas | High |
| FR-10 | Pembaruan status setoran (`menunggu` → `diproses` → `selesai`/`dibatalkan`) | Petugas | High |
| FR-11 | Input berat aktual per kategori | Petugas | High |
| FR-12 | Hitung nilai per kategori dan total di server: berat aktual × `unit_price_snapshot` | Sistem | High |
| FR-13 | Konfirmasi transaksi atomik dan idempoten; saldo ikut terbarui | Petugas | High |
| FR-14 | Riwayat dan detail transaksi milik sendiri | Nasabah | High |
| FR-15 | Menampilkan saldo insentif yang dapat dicairkan | Nasabah | High |
| FR-16 | Kelola data master (unit, kategori, harga, akun, status publikasi) | Admin | High |
| FR-17 | Dashboard ringkas sesuai kewenangan | Petugas, Admin | Medium |
| FR-18 | Konten edukasi dan artikel | Pengunjung, Admin | Medium |
| FR-19 | Scan identifikasi sampah sebagai bantuan, dengan koreksi manual petugas | Petugas | Low |
| FR-20 | Notifikasi status dalam aplikasi | Sistem | Medium |
| FR-21 | Bukti transaksi setelah selesai | Nasabah | High |
| FR-22 | Pemeriksaan dan penolakan sampah dengan alasan wajib | Petugas | High |
| FR-23 | Pembatalan/koreksi transaksi dengan alasan, tercatat di `transaction_events` | Petugas, Admin | High |
| FR-24 | Pengajuan pickup on-demand: alamat, koordinat, catatan, jadwal; fee dihitung server | Nasabah | High |
| FR-25 | Penugasan kurir dan pelacakan status (`menunggu_kurir` → `menuju_lokasi` → `tiba_di_lokasi` → `selesai_jemput`) | Petugas, Nasabah | High |
| FR-26 | Pencairan saldo ke GoPay/OVO/ShopeePay/bank_transfer (simulasi), cek saldo server, atomik, idempoten | Nasabah | High |
| FR-27 | Klaim Bonus Saldo Awal Rp5.000 (kuota 100) dan bonus referral Rp5.000 | Nasabah | Medium |
| FR-28 | Stok sorting hub dan pencatatan penjualan off-taker dengan margin estimasi Rp2.000/kg | Admin | High |
| FR-29 | Laporan MIS: stok per unit/jenis, tren berat kategori, laba-rugi pengelola | Admin | High |
| FR-30 | Pengingat pemilahan mingguan pilot (Senin 08.00 WIB) dengan jadwal dan status baru/dibaca | Sistem, Nasabah | Medium |
| FR-31 | Kalkulator estimasi nilai di FE sebagai bantuan; nilai final tetap dari server | Nasabah | Medium |

---

## 3. Kebutuhan Non-Fungsional

| ID | Kategori | Kebutuhan |
| --- | --- | --- |
| NFR-01 | Keamanan | JWT + role guard; nasabah hanya data miliknya, petugas hanya unitnya, divalidasi di server |
| NFR-02 | Privasi | Data pribadi minimal dan tidak ditampilkan ke pihak tanpa kewenangan |
| NFR-03 | Integritas | Berat aktual, snapshot harga, actor, dan waktu tersimpan; uang memakai `Decimal`, bukan float |
| NFR-04 | Auditability | Perubahan harga, status, pembatalan, koreksi, dan penarikan tercatat dengan alasan/waktu/actor |
| NFR-05 | Usability | Bahasa Indonesia, label jelas, status mudah dipahami, penanda data simulasi |
| NFR-06 | Responsiveness | Layout mobile-first dan desktop |
| NFR-07 | Reliability | Error konsisten `{statusCode, message, code}`; retry tidak menggandakan transaksi/penarikan |
| NFR-08 | Performance | Lighthouse mobile ≥ 90; LCP ≤ 2,5 s; TBT ≤ 200 ms; CLS ≤ 0,1; JS awal ≤ 200 KB per halaman |
| NFR-09 | Maintainability | Pemisahan controller → service → Prisma; komponen FE yang dapat dipakai ulang |
| NFR-10 | Backup/recovery | Strategi backup ditetapkan sebelum pilot operasional |
| NFR-11 | Accessibility | Kontras memadai, label kontrol, navigate keyboard |
| NFR-12 | Compatibility | Android sasaran; iOS mengikuti prioritas |
| NFR-13 | Simulasi | Peta, tracking, gateway, dan pengingat berjalan tanpa API key/env/dependency baru |
| NFR-14 | Atomicitas | Konfirmasi transaksi dan pencairan saldo memakai satu DB transaction + `idempotency_key` |
| NFR-15 | Offline | PWA dengan halaman `/offline` dan service worker |
| NFR-16 | Observabilitas | Logging error terpusat dan health check sebelum pilot produksi |

Target angka NFR-08 mengikuti `PERFORMANCE_TARGET.md`; pengukuran Lighthouse penuh belum dilakukan.

---

## 4. ERD

```mermaid
erDiagram
    USERS ||--o{ UNIT_STAFF : "anggota"
    BANK_SAMPAH_UNITS ||--o{ UNIT_STAFF : "memiliki"
    USERS ||--o{ WASTE_PRICES : "membuat"
    BANK_SAMPAH_UNITS ||--o{ WASTE_PRICES : "harga unit"
    WASTE_CATEGORIES ||--o{ WASTE_PRICES : "dihargai"
    USERS ||--o{ USERS : "mereferensikan"
    USERS ||--o{ DEPOSITS : "nasabah"
    USERS ||--o{ DEPOSITS : "kurir"
    BANK_SAMPAH_UNITS ||--o{ DEPOSITS : "ditujukan"
    DEPOSITS ||--o{ DEPOSIT_ITEMS : "berisi"
    WASTE_CATEGORIES ||--o{ DEPOSIT_ITEMS : "kategori"
    DEPOSITS ||--o| TRANSACTIONS : "dikonfirmasi"
    USERS ||--o{ TRANSACTIONS : "customer"
    USERS ||--o{ TRANSACTIONS : "confirmed_by"
    BANK_SAMPAH_UNITS ||--o{ TRANSACTIONS : "milik unit"
    DEPOSITS ||--o{ PICKUP_TRACKINGS : "riwayat jemput"
    USERS ||--o{ PICKUP_TRACKINGS : "kurir"
    USERS ||--o{ WITHDRAWALS : "pencairan"
    USERS ||--o{ PROMO_CLAIMS : "promo"
    BANK_SAMPAH_UNITS ||--o{ SORTING_HUB_STOCKS : "stok"
    WASTE_CATEGORIES ||--o{ SORTING_HUB_STOCKS : "jenis"
    BANK_SAMPAH_UNITS ||--o{ OFFTAKER_SALES : "penjualan"
    WASTE_CATEGORIES ||--o{ OFFTAKER_SALES : "jenis"
    USERS ||--o{ OFFTAKER_SALES : "pencatat"
    DEPOSITS ||--o{ TRANSACTION_EVENTS : "event"
    TRANSACTIONS ||--o{ TRANSACTION_EVENTS : "event"
    USERS ||--o{ TRANSACTION_EVENTS : "actor"
    USERS ||--o{ CONTENT_ARTICLES : "penulis"
    USERS ||--o{ NOTIFICATIONS : "penerima"
    USERS ||--o{ REFRESH_TOKENS : "token"
    USERS ||--o{ PASSWORD_RESET_TOKENS : "token"

    USERS {
        uuid id PK
        string role
        decimal saldo
    }
    BANK_SAMPAH_UNITS {
        uuid id PK
        string publication_status
    }
    UNIT_STAFF {
        uuid id PK
        uuid user_id FK
        uuid unit_id FK
    }
    WASTE_CATEGORIES {
        uuid id PK
        string name UK
    }
    WASTE_PRICES {
        uuid id PK
        uuid category_id FK
        date effective_from
    }
    DEPOSITS {
        uuid id PK
        uuid customer_id FK
        uuid unit_id FK
        string deposit_method
    }
    DEPOSIT_ITEMS {
        uuid id PK
        uuid deposit_id FK
        decimal actual_weight
    }
    TRANSACTIONS {
        uuid id PK
        uuid deposit_id FK
        decimal net_value
    }
    PICKUP_TRACKINGS {
        uuid id PK
        uuid deposit_id FK
        string status
    }
    WITHDRAWALS {
        uuid id PK
        uuid user_id FK
        string idempotency_key UK
    }
    PROMO_CLAIMS {
        uuid id PK
        uuid user_id FK
        string promo_type
    }
    SORTING_HUB_STOCKS {
        uuid id PK
        uuid unit_id FK
        uuid category_id FK
    }
    OFFTAKER_SALES {
        uuid id PK
        uuid unit_id FK
        decimal estimated_margin
    }
    TRANSACTION_EVENTS {
        uuid id PK
        string event_type
    }
    CONTENT_ARTICLES {
        uuid id PK
        string slug UK
    }
    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        datetime read_at
    }
    REFRESH_TOKENS {
        uuid id PK
        string token_hash UK
    }
    PASSWORD_RESET_TOKENS {
        uuid id PK
        string token_hash UK
    }
```

---

## 5. Skema Relasi Tabel

| No | Tabel A | Kardinalitas | Tabel B | Foreign Key | ON DELETE | Keterangan |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `users` | 1:N | `unit_staff` | `unit_staff.user_id` | Restrict | Petugas bisa ditugaskan ke beberapa unit |
| 2 | `bank_sampah_units` | 1:N | `unit_staff` | `unit_staff.unit_id` | Restrict | Cek keanggotaan petugas di service |
| 3 | `users` | 1:N | `waste_prices` | `waste_prices.created_by` | SetNull | Audit pembuat harga |
| 4 | `bank_sampah_units` | 1:N | `waste_prices` | `waste_prices.unit_id` | Restrict | `NULL` = harga global |
| 5 | `waste_categories` | 1:N | `waste_prices` | `waste_prices.category_id` | Restrict | Histori harga per kategori |
| 6 | `users` | 1:N | `users` | `users.referred_by_id` | SetNull | Self-relation referral |
| 7 | `users` | 1:N | `deposits` | `deposits.customer_id` | Restrict | Setoran milik nasabah |
| 8 | `users` | 1:N | `deposits` | `deposits.courier_id` | SetNull | Kurir penjemput |
| 9 | `bank_sampah_units` | 1:N | `deposits` | `deposits.unit_id` | Restrict | Unit tujuan |
| 10 | `deposits` | 1:N | `deposit_items` | `deposit_items.deposit_id` | Cascade | Unique `(deposit_id, category_id)` |
| 11 | `waste_categories` | 1:N | `deposit_items` | `deposit_items.category_id` | Restrict | Kategori tiap item |
| 12 | `deposits` | 1:1 | `transactions` | `transactions.deposit_id` | Restrict | Unique + idempotency key |
| 13 | `users` | 1:N | `transactions` | `transactions.customer_id` | Restrict | Pemilik transaksi |
| 14 | `users` | 1:N | `transactions` | `transactions.confirmed_by` | Restrict | Petugas pengonfirmasi |
| 15 | `bank_sampah_units` | 1:N | `transactions` | `transactions.unit_id` | Restrict | Unit transaksi |
| 16 | `deposits` | 1:N | `pickup_trackings` | `pickup_trackings.deposit_id` | Cascade | Riwayat posisi kurir |
| 17 | `users` | 1:N | `pickup_trackings` | `pickup_trackings.courier_id` | SetNull | Kurir pelapor posisi |
| 18 | `users` | 1:N | `withdrawals` | `withdrawals.user_id` | Restrict | Riwayat pencairan |
| 19 | `users` | 1:N | `promo_claims` | `promo_claims.user_id` | Cascade | Unique `(user_id, promo_type, reference_code)` |
| 20 | `bank_sampah_units` | 1:N | `sorting_hub_stocks` | `sorting_hub_stocks.unit_id` | Restrict | Unique `(unit_id, category_id)` |
| 21 | `waste_categories` | 1:N | `sorting_hub_stocks` | `sorting_hub_stocks.category_id` | Restrict | Jenis stok |
| 22 | `bank_sampah_units` | 1:N | `offtaker_sales` | `offtaker_sales.unit_id` | Restrict | Penjualan per unit |
| 23 | `waste_categories` | 1:N | `offtaker_sales` | `offtaker_sales.category_id` | Restrict | Jenis terjual |
| 24 | `users` | 1:N | `offtaker_sales` | `offtaker_sales.recorded_by` | Restrict | Pencatat penjualan |
| 25 | `deposits` | 1:N | `transaction_events` | `transaction_events.deposit_id` | Cascade | Audit trail setoran |
| 26 | `transactions` | 1:N | `transaction_events` | `transaction_events.transaction_id` | Cascade | Audit trail transaksi |
| 27 | `users` | 1:N | `transaction_events` | `transaction_events.actor_id` | Restrict | Pelaku perubahan |
| 28 | `users` | 1:N | `content_articles` | `content_articles.author_id` | Restrict | Penulis artikel |
| 29 | `users` | 1:N | `notifications` | `notifications.user_id` | Cascade | Notifikasi/pengingat |
| 30 | `users` | 1:N | `refresh_tokens` | `refresh_tokens.user_id` | Cascade | Sesi login |
| 31 | `users` | 1:N | `password_reset_tokens` | `password_reset_tokens.user_id` | Cascade | Reset sekali pakai |

---

## 6. Struktur Tabel

Singkatan: PK = primary key, FK = foreign key, UK = unique, NN = not null, N = nullable. Semua `id` bertipe `uuid` dengan default `gen_random_uuid()`. Kolom `created_at`/`updated_at` bertipe `timestamptz(6)` kecuali dinyatakan lain. Enum memakai tipe PostgreSQL terpisah.

### 6.1 `users`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `name` | varchar(120) | NN | |
| `email` | varchar(255) | UK, N | |
| `phone` | varchar(20) | UK, N | |
| `password_hash` | varchar(255) | NN | Format `scrypt$<salt>$<key>` pada seed |
| `role` | enum `user_role` | NN | `nasabah`/`petugas`/`admin` |
| `status` | enum `user_status` | NN, default `active` | `active`/`inactive`/`pending` |
| `saldo` | decimal(14,2) | N | Disinkronkan trigger dari transaksi + promo − penarikan |
| `referral_code` | varchar(20) | UK, N | Kode referral |
| `referred_by_id` | uuid | FK → `users`, N | Perujuk |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.2 `bank_sampah_units`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `name` | varchar(150) | NN | |
| `address` | text | NN | |
| `latitude`, `longitude` | decimal(9,6) | N | Dipakai Haversine untuk fee |
| `operating_hours` | json | N | Jam operasional |
| `contact_phone` | varchar(20) | N | |
| `contact_email` | varchar(255) | N | |
| `service_status` | enum `service_status` | NN, default `open` | `open`/`closed`/`temporarily_closed` |
| `publication_status` | enum `publication_status` | NN, default `draft` | `draft`/`published`/`unpublished` |
| `is_simulated` | boolean | NN, default false | Penanda data simulasi |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.3 `unit_staff`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `user_id` | uuid | FK → `users`, NN | |
| `unit_id` | uuid | FK → `bank_sampah_units`, NN | |
| `status` | enum `unit_staff_status` | NN, default `active` | |
| `created_at`, `updated_at` | timestamptz | NN | |
| — | — | UK `(user_id, unit_id)` | |

### 6.4 `waste_categories`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `name` | varchar(100) | NN, UK | |
| `description` | text | N | |
| `status` | enum `active_status` | NN, default `active` | |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.5 `waste_prices`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `unit_id` | uuid | FK → `bank_sampah_units`, N | `NULL` = harga global |
| `category_id` | uuid | FK → `waste_categories`, NN | |
| `price_per_kg` | decimal(12,2) | NN | |
| `effective_from` | date | NN | Awal berlaku |
| `effective_to` | date | N | Akhir berlaku |
| `status` | enum `active_status` | NN, default `active` | |
| `is_simulated` | boolean | NN, default false | |
| `created_by` | uuid | FK → `users`, N | Audit |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.6 `deposits`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `customer_id` | uuid | FK → `users`, NN | |
| `unit_id` | uuid | FK → `bank_sampah_units`, NN | |
| `deposit_method` | enum `deposit_method` | NN, default `dropoff` | `dropoff`/`pickup` |
| `status` | enum `deposit_status` | NN, default `menunggu` | `menunggu`/`diproses`/`selesai`/`dibatalkan` |
| `pickup_status` | enum `pickup_status` | N | Status kurir untuk pickup |
| `courier_id` | uuid | FK → `users`, N | |
| `pickup_address` | text | N | Alamat jemput |
| `pickup_latitude`, `pickup_longitude` | decimal(9,6) | N | Koordinat jemput |
| `pickup_notes` | text | N | |
| `scheduled_pickup_at` | timestamptz | N | Jadwal jemput |
| `pickup_fee` | decimal(12,2) | NN, default 0 | Dihitung server |
| `qr_token` | varchar(100) | UK, N | Token verifikasi |
| `qr_expires_at` | timestamptz | N | |
| `submitted_at` | timestamptz | NN, default now | |
| `processed_at`, `completed_at`, `cancelled_at` | timestamptz | N | |
| `cancellation_reason` | text | N | Wajib saat dibatalkan |
| `notes` | text | N | |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.7 `deposit_items`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `deposit_id` | uuid | FK → `deposits`, NN, cascade | |
| `category_id` | uuid | FK → `waste_categories`, NN | |
| `estimated_weight` | decimal(10,3) | NN | Estimasi nasabah, bukan nilai final |
| `actual_weight` | decimal(10,3) | N | Diinput petugas |
| `unit_price_snapshot` | decimal(12,2) | N | Harga saat konfirmasi |
| `line_total` | decimal(14,2) | N | `actual_weight × unit_price_snapshot` |
| `inspection_status` | enum `inspection_status` | NN, default `pending` | `pending`/`accepted`/`rejected` |
| `rejection_reason` | text | N | Wajib saat rejected |
| `created_at`, `updated_at` | timestamptz | NN | |
| — | — | UK `(deposit_id, category_id)` | |

### 6.8 `transactions`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `deposit_id` | uuid | FK → `deposits`, NN, UK | Satu setoran → satu transaksi |
| `customer_id` | uuid | FK → `users`, NN | |
| `unit_id` | uuid | FK → `bank_sampah_units`, NN | |
| `total_weight` | decimal(12,3) | NN | |
| `total_value` | decimal(14,2) | NN | Sebelum fee |
| `pickup_fee` | decimal(12,2) | NN, default 0 | |
| `net_value` | decimal(14,2) | NN, default 0 | Masuk saldo |
| `confirmed_by` | uuid | FK → `users`, NN | |
| `confirmed_at` | timestamptz | NN, default now | |
| `idempotency_key` | varchar(100) | UK, N | Retry aman |
| `status` | enum `transaction_status` | NN, default `active` | `active`/`cancelled`/`corrected` |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.9 `pickup_trackings`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `deposit_id` | uuid | FK → `deposits`, NN, cascade | |
| `courier_id` | uuid | FK → `users`, N | |
| `status` | enum `pickup_status` | NN | Status kurir |
| `latitude`, `longitude` | decimal(9,6) | N | Posisi simulasi |
| `eta_minutes` | int | N | Estimasi tiba |
| `note` | text | N | |
| `is_simulated` | boolean | NN, default true | |
| `created_at` | timestamptz | NN | |

### 6.10 `withdrawals`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `user_id` | uuid | FK → `users`, NN | |
| `amount` | decimal(14,2) | NN | Minimal Rp10.000 |
| `channel` | enum `withdrawal_channel` | NN | `gopay`/`ovo`/`shopeepay`/`bank_transfer` |
| `account_number` | varchar(60) | NN | Tujuan |
| `account_name` | varchar(120) | NN | Pemilik akun |
| `status` | enum `withdrawal_status` | NN, default `pending` | `pending`/`processing`/`success`/`failed` |
| `idempotency_key` | varchar(100) | UK, N | Retry aman |
| `provider_ref` | varchar(100) | N | Referensi gateway simulasi |
| `is_simulated` | boolean | NN, default true | |
| `failure_reason` | text | N | |
| `processed_at` | timestamptz | N | |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.11 `promo_claims`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `user_id` | uuid | FK → `users`, NN, cascade | |
| `promo_type` | enum `promo_type` | NN | `welcome_bonus`/`referral_bonus` |
| `amount` | decimal(14,2) | NN | Rp5.000 per klaim |
| `reference_code` | varchar(40) | NN, default `DEFAULT` | Kode referral |
| `is_simulated` | boolean | NN, default true | |
| `created_at` | timestamptz | NN | |
| — | — | UK `(user_id, promo_type, reference_code)` | Satu klaim per tipe |

### 6.12 `sorting_hub_stocks`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `unit_id` | uuid | FK → `bank_sampah_units`, NN | |
| `category_id` | uuid | FK → `waste_categories`, NN | |
| `available_weight` | decimal(12,3) | NN, default 0 | Stok tersedia |
| `updated_at` | timestamptz | NN | |
| — | — | UK `(unit_id, category_id)` | |

### 6.13 `offtaker_sales`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `unit_id` | uuid | FK → `bank_sampah_units`, NN | |
| `category_id` | uuid | FK → `waste_categories`, NN | |
| `offtaker_name` | varchar(150) | NN | Nama pembeli (simulasi) |
| `weight_kg` | decimal(12,3) | NN | |
| `sell_price_per_kg` | decimal(12,2) | NN | |
| `total_revenue` | decimal(14,2) | NN | `weight_kg × sell_price_per_kg` |
| `avg_buy_price_per_kg` | decimal(12,2) | N | Rata-rata harga beli |
| `estimated_margin` | decimal(14,2) | N | `weight_kg × Rp2.000` |
| `sold_at` | timestamptz | NN, default now | |
| `recorded_by` | uuid | FK → `users`, NN | |
| `idempotency_key` | varchar(100) | UK, N | |
| `is_simulated` | boolean | NN, default true | |
| `notes` | text | N | |
| `created_at` | timestamptz | NN | |

### 6.14 `transaction_events`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `deposit_id` | uuid | FK → `deposits`, N, cascade | |
| `transaction_id` | uuid | FK → `transactions`, N, cascade | |
| `event_type` | varchar(40) | NN | |
| `old_status`, `new_status` | varchar(30) | N | Transisi status |
| `actor_id` | uuid | FK → `users`, NN | |
| `reason` | text | N | Wajib untuk batal/koreksi |
| `metadata` | json | N | |
| `created_at` | timestamptz | NN | |

### 6.15 `content_articles`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `title` | varchar(200) | NN | |
| `slug` | varchar(200) | NN, UK | URL artikel |
| `body` | text | NN | |
| `author_id` | uuid | FK → `users`, NN | |
| `status` | enum `article_status` | NN, default `draft` | `draft`/`published`/`archived` |
| `published_at` | timestamptz | N | |
| `created_at`, `updated_at` | timestamptz | NN | |

### 6.16 `notifications`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `user_id` | uuid | FK → `users`, NN, cascade | |
| `title` | varchar(150) | NN | Diawali `Pengingat pemilahan mingguan` untuk reminder |
| `message` | text | NN | |
| `read_at` | timestamptz | N | `NULL` = belum dibaca |
| `created_at` | timestamptz | NN | |

### 6.17 `refresh_tokens`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `user_id` | uuid | FK → `users`, NN, cascade | |
| `token_hash` | varchar(64) | NN, UK | Hash, bukan token mentah |
| `expires_at` | timestamptz | NN | |
| `created_at` | timestamptz | NN | |

### 6.18 `password_reset_tokens`

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | uuid | PK | |
| `user_id` | uuid | FK → `users`, NN, cascade | |
| `token_hash` | varchar(64) | NN, UK | Sekali pakai |
| `expires_at` | timestamptz | NN | |
| `created_at` | timestamptz | NN | |

---

## 7. Perancangan Arsitektur

### 7.1 Diagram arsitektur

```mermaid
flowchart TB
    subgraph KLIEN["Klien"]
        PWA[ "PWA Nasabah / Petugas - Next.js App Router, Tailwind" ]
        WEB[ "Website publik + Admin" ]
        SW[ "Service Worker / offline" ]
    end

    subgraph SERVER["be-bsd - NestJS"]
        CTRL[ "Controller - HTTP dan DTO validation" ]
        GUARD[ "JwtAuthGuard + RoleGuard + UnitAccess" ]
        SVC[ "Service - aturan bisnis, Decimal, transaksi DB" ]
        PRISMA[ "Prisma Client + adapter PostgreSQL" ]
        SCHED[ "ReminderService - setTimeout Minggu 08.00 WIB" ]
        CTRL --> GUARD --> SVC --> PRISMA
        SCHED --> PRISMA
    end

    DB[ ("PostgreSQL 16") ]
    TRG[ "Trigger saldo: recalculate_user_saldo" ]

    PWA -->|"REST / JSON"| CTRL
    WEB -->|"REST / JSON"| CTRL
    SW --> PWA
    PRISMA --> DB
    DB --> TRG

    SVC -.->|"simulasi"| GW[ "Payment Gateway - tanpa API call eksternal" ]
    SVC -.->|"simulasi"| MAP[ "Haversine + koordinat seed" ]
```

### 7.2 Komponen utama

| Lapisan | Teknologi | Tanggung jawab |
| --- | --- | --- |
| Presentasi | Next.js 16 (App Router), TypeScript, Tailwind, PWA | Halaman per role, state loading/error/empty, mock route saat `NEXT_PUBLIC_API_URL` kosong |
| API | NestJS 12, TypeScript | Controller → service → Prisma; DTO + class-validator; JWT access/refresh |
| Otorisasi | `JwtAuthGuard`, `RoleGuard`, `UnitAccessService` | Cek role, kepemilikan nasabah, keanggotaan unit petugas di server |
| Data | PostgreSQL + Prisma | Skema di `prisma/schema.prisma`, migrasi inkremental, `Decimal` untuk uang/berat |
| Integrasi simulasi | Haversine, gateway simulasi, scheduler `setTimeout` | Tanpa API key/env/dependency baru |
| Pengujian | Jest unit test, `tsc --noEmit`, ESLint/Oxlint, `next build` | Verifikasi kalkulasi, snapshot harga, RBAC, idempotensi, jadwal reminder |

### 7.3 API ringkas

| Modul | Endpoint | Role |
| --- | --- | --- |
| `auth` | `POST /auth/register`, `login`, `logout`, `refresh`, `forgot-password`, `reset-password`; `GET/PATCH /auth/me` | Publik + terautentikasi |
| `users` | `GET /users`, `POST /users`, `PATCH /users/:id/aktifasi` | Admin |
| `units` | `GET /units`, `GET /units/:id`, `GET /units/:id/distance`, `POST/PATCH/DELETE /units` | Publik + Admin |
| `waste-categories` | `GET/POST/PATCH/DELETE /waste-categories` | Publik + Admin |
| `waste-prices` | `GET/POST/PATCH/DELETE /waste-prices` | Publik + Admin |
| `deposits` | `POST /deposits`, `GET /deposits`, `GET /deposits/petugas`, `GET /deposits/:id`, `PATCH /deposits/:id/{batal,status,weight,tolak,assign-courier,tracking}`, `POST /deposits/:id/{value,confirm,qr,verify-qr}`, `GET /deposits/:id/tracking` | Nasabah, Petugas |
| `transactions` | `GET /transactions`, `/transactions/petugas`, `/transactions/saldo`, `/transactions/:id`, `POST /transactions/:id/{cancel,correct}` | Nasabah, Petugas, Admin |
| `withdrawals` | `GET /withdrawals`, `POST /withdrawals`, `POST /withdrawals/promo/welcome`, `POST /withdrawals/promo/referral` | Nasabah |
| `offtaker` | `POST /offtaker/sales`, `GET /offtaker/sales` | Admin |
| `reports` | `GET /reports/petugas/:unitId`, `GET /reports/admin/{stock,trends,profit}` | Petugas, Admin |
| `reminders` | `GET /notifications/reminders` | Nasabah |
| `articles`, `admin` | `GET /articles`, `GET /admin` | Publik, Admin |

### 7.4 Aturan lintas lapisan

1. Semua perhitungan uang/berat memakai `Decimal` di server; FE hanya menampilkan.
2. Harga disimpan sebagai snapshot di `deposit_items.unit_price_snapshot`; perubahan harga tidak mengubah transaksi lama.
3. Konfirmasi dan pencairan: satu DB transaction + `idempotency_key` + cek status/saldo.
4. Penolakan, pembatalan, dan koreksi wajib bermakna alasan dan ditulis ke `transaction_events`.
5. Setiap respons data simulasi diberi label "Simulasi" di UI.

---

## 8. Structure Chart dan Menu

### 8.1 Structure chart (dekomposisi fungsi)

```mermaid
flowchart TB
    ROOT[ "Bank Sampah Digital" ] --> AUTH[ "Autentikasi & RBAC" ]
    ROOT --> NAS[ "Sub sistem Nasabah" ]
    ROOT --> PET[ "Sub sistem Petugas / Kurir" ]
    ROOT --> ADM[ "Sub sistem Admin" ]
    ROOT --> PUB[ "Website Publik" ]
    ROOT --> INF[ "Infrastruktur" ]

    AUTH --> A1[ "Registrasi nasabah" ]
    AUTH --> A2[ "Login / refresh / logout" ]
    AUTH --> A3[ "Reset password" ]
    AUTH --> A4[ "Cek role & kepemilikan" ]

    NAS --> N1[ "Katalog unit & harga" ]
    NAS --> N2[ "Kalkulator estimasi" ]
    NAS --> N3[ "Pengajuan setoran" ]
    NAS --> N4[ "Pickup: alamat, koordinat, jadwal" ]
    NAS --> N5[ "Pelacakan kurir" ]
    NAS --> N6[ "Riwayat & bukti transaksi" ]
    NAS --> N7[ "Saldo, promo, pencairan" ]
    NAS --> N8[ "Notifikasi & pengingat" ]

    PET --> T1[ "Antrean unit" ]
    PET --> T2[ "Pengajuan: detail & periksa" ]
    PET --> T3[ "Scan QR / identifikasi" ]
    PET --> T4[ "Penimbangan & snapshot harga" ]
    PET --> T5[ "Konfirmasi transaksi" ]
    PET --> T6[ "Penugasan & update tracking" ]
    PET --> T7[ "Ringkasan harian" ]

    ADM --> D1[ "CRUD unit & publikasi" ]
    ADM --> D2[ "CRUD kategori & harga" ]
    ADM --> D3[ "Kelola akun & penugasan" ]
    ADM --> D4[ "Artikel / CMS" ]
    ADM --> D5[ "Stok sorting hub" ]
    ADM --> D6[ "Penjualan off-taker" ]
    ADM --> D7[ "Laporan MIS" ]

    INF --> I1[ "Prisma & migrasi" ]
    INF --> I2[ "Trigger saldo" ]
    INF --> I3[ "Scheduler pengingat" ]
    INF --> I4[ "PWA offline" ]
```

### 8.2 Menu aplikasi

| Role | Menu utama | Submenu / halaman |
| --- | --- | --- |
| Nasabah | Beranda | `/nasabah` |
| | Setor | `/nasabah/setor` → pilih unit → jenis → berat → **metode** (antar/jemput) → ringkasan |
| | Riwayat | `/nasabah/riwayat`, detail `/nasabah/riwayat/[id]` |
| | Saldo | `/nasabah/saldo` — saldo, klaim promo, form pencairan |
| | Notifikasi | `/nasabah/notifikasi` — status setoran + pengingat mingguan |
| | Profil | `/nasabah/profil`, ubah data, kata sandi, bantuan |
| Petugas | Beranda | `/petugas` — ringkasan harian unit |
| | Antrean | `/petugas/antrean` → detail `/petugas/pengajuan/[id]` → periksa / tolak / scan / timbang / konfirmasi / berhasil |
| | Scan | `/petugas/scan` |
| | Riwayat | `/petugas/riwayat`, detail transaksi `/petugas/transaksi/[id]` |
| | Profil | `/petugas/profil`, kata sandi, bantuan |
| Admin | Dashboard MIS | `/admin` — laba-rugi, stok hub, tren kategori (data simulasi) |
| Publik | Beranda, Tentang, Cara Kerja, Kontak, Artikel | `/`, `/tentang`, `/cara-kerja`, `/kontak`, `/artikel` |
| Auth | Masuk, Daftar, Onboarding, Lupa sandi | `/login`, `/register`, `/onboarding`, `/lupa-password` |
| Sistem | Offline | `/offline` |

> Halaman pengolahan data master (unit, kategori, harga, pengguna, artikel) tersedia sebagai endpoint API admin; UI admin saat ini difokuskan pada dashboard MIS.

---

## 9. Perancangan Prosedur

### 9.1 Prosedur setoran antar sendiri (dropoff)

| Langkah | Aktor | Aksi | Validasi sistem |
| --- | --- | --- | --- |
| 1 | Nasabah | Pilih unit dan kategori, isi estimasi berat | Unit `published` dan `open`; kategori `active` |
| 2 | Sistem | Tampilkan estimasi nilai dengan label "bukan nilai final" | Harga aktif diambil dari server |
| 3 | Nasabah | Kirim pengajuan | `deposit_method = dropoff`, `pickup_fee = 0` |
| 4 | Sistem | Simpan `deposits` + `deposit_items`, status `menunggu` | `estimated_weight > 0` |
| 5 | Petugas | Periksa sampah; tolak atau terima | Alasan wajib jika ditolak → `dibatalkan` |
| 6 | Petugas | Input berat aktual, simpan snapshot harga | `actual_weight > 0`, harga berlaku pada tanggal konfirmasi |
| 7 | Petugas | Konfirmasi transaksi | Atomik + idempoten; `net_value = total_value − 0` |
| 8 | Sistem | Update saldo dan notifikasi selesai | Trigger `recalculate_user_saldo` |

**Prasyarat:** nasabah login, unit aktif. **Hasil:** `transactions.status = active`, setoran `selesai`, saldo bertambah.

### 9.2 Prosedur setoran pickup on-demand

```mermaid
sequenceDiagram
    participant N as Nasabah
    participant A as API be-bsd
    participant K as Kurir
    participant D as PostgreSQL

    N->>A: POST /deposits (method=pickup, alamat, koordinat, jadwal)
    A->>A: Haversine(unit, lokasi) → pickup_fee Rp5.000–Rp10.000
    A->>D: INSERT deposits + deposit_items (menunggu, menunggu_kurir)
    K->>A: PATCH /deposits/:id/assign-courier
    A->>D: UPDATE courier_id, pickup_status=menuju_lokasi
    K->>A: PATCH /deposits/:id/tracking (posisi simulasi)
    A->>D: INSERT pickup_trackings
    N->>A: GET /deposits/:id/tracking
    A-->>N: Posisi + ETA (is_simulated=true)
    K->>A: PATCH status=tiba_di_lokasi → selesai_jemput
    K->>A: Input berat aktual + POST /deposits/:id/confirm
    A->>D: Transaksi atomik: transaksi + event + snapshot harga + saldo
    A-->>N: Notifikasi selesai
```

**Aturan khusus:** alamat dan koordinat wajib untuk pickup; jadwal tidak boleh di masa lalu; fee dihitung server dan tidak bisa diubah klien; untuk jarak > 3,5 km tarif Rp10.000, ≤ 1,5 km Rp5.000, selainnya Rp7.500; tanpa koordinat memakai Rp7.500.

### 9.3 Prosedur konfirmasi transaksi (atomik & idempoten)

1. Petugas membuka pengajuan, memastikan semua item berstatus `accepted`.
2. Sistem mengambil harga aktif per kategori (prioritas: harga unit > harga global) dan menyimpannya sebagai `unit_price_snapshot`.
3. Sistem menghitung `line_total = actual_weight × unit_price_snapshot`, `total_value`, `net_value = max(0, total_value − pickup_fee)` dengan `Decimal`.
4. Satu DB transaction: `UPDATE deposit_items`, `INSERT transactions` (dengan `idempotency_key`), `INSERT transaction_events`, `UPDATE deposits.status = selesai`.
5. Trigger saldo menghitung ulang `users.saldo` secara absolut.
6. Retry dengan kunci idempotensi yang sama tidak membuat transaksi kedua.

**Pengecualian:** item ditolak → setoran `dibatalkan` + alasan; transaksi sudah dikonfirmasi → pembatalan/koreksi wajib alasan dan entri event.

### 9.4 Prosedur klaim promo

1. Sistem mengecek klaim existing berdasarkan `(user_id, promo_type, reference_code)`.
2. Bonus Saldo Awal: kuota nasional 100, nominal Rp5.000, sekali per nasabah.
3. Bonus Referral: kode tidak boleh milik sendiri, belum pernah dipakai nasabah, nominal Rp5.000.
4. Sistem menulis `promo_claims` dengan `is_simulated = true`; trigger saldo memperbarui saldo.

### 9.5 Prosedur pencairan saldo (simulasi)

```mermaid
sequenceDiagram
    participant N as Nasabah
    participant A as API be-bsd
    participant D as PostgreSQL
    participant G as Gateway SIMULASI

    N->>A: POST /withdrawals (amount, channel, rekening, idempotency-key)
    A->>D: Cek saldo tersedia (transaksi + promo − penarikan aktif)
    alt Saldo < Rp10.000 atau tidak cukup
        A-->>N: Error 400 "Saldo tidak mencukupi"
    else Cukup
        A->>D: BEGIN; INSERT withdrawals(status=pending); UPDATE saldo; COMMIT
        A->>G: Simulasi transfer (provider_ref, tanpa API eksternal)
        A->>D: UPDATE status=success
        A-->>N: Riwayat penarikan + saldo terbaru
    end
```

**Aturan:** minimal penarikan Rp10.000; penarikan pending/processing/success ikut mengurangi saldo tersedia; channel GoPay/OVO/ShopeePay/bank_transfer; `idempotency_key` unik; seluruh perubahan dalam satu DB transaction.

### 9.6 Prosedur stok hub dan penjualan off-taker

1. Admin mencatat stok sorting hub per `(unit_id, category_id)` → `sorting_hub_stocks.available_weight`.
2. Admin mencatat penjualan: berat, harga jual/kg, nama off-taker.
3. Sistem menghitung `total_revenue = weight × sell_price`, `avg_buy_price_per_kg`, dan `estimated_margin = weight × Rp2.000`.
4. Sistem menyimpan `offtaker_sales` dengan `idempotency_key` dan `is_simulated = true`.
5. Laporan MIS menggabungkan data penjualan dan transaksi untuk laba-rugi.

### 9.7 Prosedur pengingat pemilahan mingguan

1. `ReminderService` dijalankan saat modul aktif dan menjadwalkan ulang lewat `setTimeout`.
2. Jadwal dihitung untuk Senin 08.00 WIB (Asia/Jakarta) tanpa library timezone.
3. Penerima: nasabah aktif yang merupakan akun seed pilot atau memiliki setoran di unit pilot Cikutra/Widyatama.
4. Judul unik per minggu (`Pengingat pemilahan mingguan · <YYYY-MM-DD>`) mencegah duplikasi saat retry.
5. Endpoint `GET /notifications/reminders` menampilkan jadwal dan status `baru`/`dibaca` kepada nasabah.

---

## 10. UI Utama

| Halaman | Role | Tampilan utama | State yang ditangani |
| --- | --- | --- | --- |
| `/login`, `/register`, `/onboarding` | Semua | Form masuk/daftar, pilihan role nasabah, panduan awal | Validasi, error, loading |
| `/nasabah` | Nasabah | Ringkasan setoran terakhir, saldo, akses cepat setor | Loading/empty/error |
| `/nasabah/setor/[unitId]/metode` | Nasabah | Pilih antar sendiri (gratis) atau jemput (berbayar, simulasi) | Ringkasan fee dari server |
| `/nasabah/(flow)/setor/ringkasan` | Nasabah | Estimasi berat/nilai + penanda "bukan nilai final" | Kalkulator estimasi |
| `/nasabah/setoran/[id]` | Nasabah | Detail setoran, status, bukti transaksi | Status dan tracking pickup |
| `/nasabah/saldo` | Nasabah | Saldo dari API, kartu promo, form pencairan, riwayat tarik | Loading error retry, saldo kurang |
| `/nasabah/notifikasi` | Nasabah | Status setoran + jadwal/status pengingat pemilahan | Loading/empty/error + retry |
| `/petugas` | Petugas | Ringkasan harian: jumlah pengajuan dan transaksi unit | Loading/error |
| `/petugas/antrean` | Petugas | Daftar pengajuan unit, filter status | Empty/error |
| `/petugas/pengajuan/[id]` | Petugas | Detail, periksa, tolak, scan QR, timbang, konfirmasi | Validasi berat, alasan penolakan |
| `/petugas/scan` | Petugas | Scan QR identifikasi/setoran (bantuan) | Error scan |
| `/admin` | Admin | Kartu laba-rugi, tabel stok hub, tren kategori | Loading/error + retry, label simulasi |
| `/`, `/tentang`, `/cara-kerja`, `/artikel`, `/kontak` | Publik | Informasi program, edukasi, artikel | Empty/error |

Prinsip UI: mobile-first, bahasa Indonesia, kontras memadai, tombol/status mudah dikenali, label "Simulasi" pada data contoh.

---

## 11. UI Pengolahan Data

| Pengolahan | Aktor | Halaman / endpoint | Operasi | Kontrol validasi |
| --- | --- | --- | --- | --- |
| Unit BSD | Admin | `GET/POST/PATCH/DELETE /units` | Tambah, ubah, hapus, ubah status publikasi | Nama, alamat, koordinat, jam operasional, status layanan |
| Kategori sampah | Admin | `GET/POST/PATCH/DELETE /waste-categories` | Tambah, ubah, nonaktifkan, hapus | Nama unik, deskripsi, status |
| Harga per kg | Admin | `GET/POST/PATCH/DELETE /waste-prices` | Tambah harga global/unit, periode berlaku, nonaktifkan | `price_per_kg > 0`, `effective_from ≤ effective_to`, audit `created_by` |
| Akun & penugasan | Admin | `GET /users`, `POST /users`, `PATCH /users/:id/aktifasi` | Buat petugas/admin, aktifkan/nonaktifkan, tugaskan unit | Role hanya oleh admin; email/phone unik |
| Artikel edukasi | Admin | `/articles` (CMS sederhana) | Buat, sunting, publish arsipkan | Slug unik, penulis tercatat |
| Antrean setoran | Petugas | `/petugas/antrean`, `/petugas/pengajuan/[id]` | Terima/tolak, periksa, timbang, konfirmasi | Alasan wajib saat tolak; berat aktual positif |
| Penugasan kurir & tracking | Petugas | `PATCH /deposits/:id/assign-courier`, `/tracking` | Ambil tugas, update posisi/ETA/status | Status mengikuti `pickup_status`; posisi simulasi |
| Pembatalan/koreksi | Petugas/Admin | `POST /transactions/:id/cancel`, `/correct` | Batalkan/koreksi transaksi | Alasan wajib, event tercatat |
| Pencairan & promo | Nasabah | `/nasabah/saldo` | Ajukan tarik, klaim welcome/referral | Saldo cukup, minimal Rp10.000, idempoten |
| Stok & penjualan off-taker | Admin | `POST /offtaker/sales`, `GET /reports/admin/stock` | Catat stok/penjualan, lihat laporan | Berat/harga positif, idempoten, label simulasi |

> Belum tersedia UI khusus admin untuk input stok hub dan penjualan off-taker; operasi tersebut saat ini melalui API dan tampil sebagai ringkasan di dashboard MIS.

---

## 12. Catatan Implementasi dan Keterbatasan

1. Konfirmasi transaksi dan pencairan sudah dirancang atomik/idempoten di kode; pengujian end-to-end terhadap DB lokal masih perlu dilakukan.
2. Scheduler pengingat diuji lewat unit test (jadwal, filter pilot, idempotensi), belum dijalankan terhadap DB produksi.
3. Mode mock FE aktif bila `NEXT_PUBLIC_API_URL` kosong; angka pada dashboard dan pengingat saat itu adalah data simulasi.
4. Migrasi `20261129010000_offtaker_idempotency` perlu diterapkan (`npx prisma migrate dev`) sebelum endpoint offtaker dipakai dengan DB lokal.
5. Lighthouse penuh, UAT pilot, dan integrasi gateway produksi tidak termasuk dalam dokumen ini.
