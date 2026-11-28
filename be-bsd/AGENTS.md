# be-bsd (NestJS + PostgreSQL + Prisma)

## Struktur modul (src/modules/)
auth, users, units, waste-categories, waste-prices, deposits, transactions, withdrawals, articles, reports, admin.
Tiap modul: controller (HTTP) -> service (logika bisnis) -> repository/Prisma. Logika bisnis TIDAK boleh di controller.

## Database
- Skema di prisma/schema.prisma; migrasi: npx prisma migrate dev --name <nama>
- Tabel inti: users, bank_sampah_units, unit_staff, waste_categories, waste_prices, deposits, deposit_items, pickup_trackings, transactions, transaction_events, withdrawals, promo_claims, sorting_hub_stocks, offtaker_sales, content_articles, notifications.
- PostgreSQL trigger menyinkronkan users.saldo secara otomatis dari transaksi, promo_claims, dan withdrawals.
- waste_prices menyimpan histori (effective_from/effective_to). Prioritas harga: harga per unit menimpa harga global (konfirmasi dengan PO bila berubah).
- Jangan ubah migrasi yang sudah ter-commit; buat migrasi baru.

## Aturan
- Validasi semua input (class-validator/DTO). Berat, harga, dan nominal penarikan/fee: angka positif, presisi desimal (gunakan Decimal, bukan float).
- Biaya penjemputan (pickup_fee: Rp5.000–Rp10.000 untuk pickup, Rp0 untuk dropoff) dihitung di server, bukan di klien.
- Penyelesaian transaksi & pencairan saldo (withdrawals): dalam satu DB transaction + idempotency key; cek status & kecukupan saldo sebelum update; tulis transaction_events / ledger.
- Guard: JwtAuthGuard + RolesGuard + pengecekan kepemilikan (nasabah) dan keanggotaan unit (petugas) di service.
- Password di-hash (argon2/bcrypt). Token reset sekali pakai dan kedaluwarsa. Jangan log data sensitif.
- Format error konsisten: { statusCode, message, code }. Pesan untuk pengguna bahasa Indonesia.
- Setiap perubahan harga dan transaksi mencatat user dan waktu.
- Test wajib untuk: kalkulasi nilai, snapshot harga (TC-05), RBAC (TC-07, TC-08), idempotensi (TC-09).
- Seed data = data simulasi, tandai jelas.
