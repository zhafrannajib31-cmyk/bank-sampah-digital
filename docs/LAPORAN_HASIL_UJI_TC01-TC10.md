# Laporan Hasil Uji TC-01 sampai TC-10 (BSD-85)

**Tanggal eksekusi:** 29 November 2026  
**Rujukan skenario:** `docs/PRD_Bank_Sampah_Digital_v1.1.md` §16.1  
**Lingkungan:** lokal Windows — repo `C:\Projects\Bank-Sampah-Digital`, PostgreSQL `_runtime\pg-bsd` di `localhost:5432`, BE `http://localhost:3001`, FE `http://localhost:3000`.  
**Data uji:** simulasi dari `be-bsd/prisma/seed.ts` (unit `BSDU Simulasi Cibeunying`, `nasabah@contoh.test`, `petugas.cibeunying@contoh.test`, kata sandi `Simulasi123!`). Harga aktif dibaca dari API, bukan hardcode seed.

## Ringkasan

| Item | Hasil |
| --- | ---: |
| Skenario dieksekusi | 10 |
| Lulus | 10 |
| Cakupan otomatis penuh | 6 (TC-01, TC-03, TC-04, TC-06, TC-07, TC-08) |
| Otomatis + verifikasi manual | 4 (TC-02, TC-05, TC-09, TC-10) |
| Temuan kritis | 0 |
| Catatan tindak lanjut | 3 (R-1, R-2, R-3) |

## Hasil per skenario

| ID | Skenario | Status | Bukti | Catatan |
| --- | --- | --- | --- | --- |
| TC-01 | Nasabah membuat akun dan login. | **Lulus** | `be-bsd/test/auth.e2e-spec.ts`: register sukses, email/telepon duplikat 409, password lemah 400, login benar 200, email/password salah 401 dengan pesan umum, akun nonaktif 401. Login UI juga lewat `fe-bsd/e2e/transaction-flow.spec.ts`. | Registrasi publik hanya membuat role nasabah; pesan error bahasa Indonesia. |
| TC-02 | Nasabah mencari dan membuka detail unit. | **Lulus** | `be-bsd/src/modules/units/units.filter.spec.ts` (3 kasus: nama/alamat, area + status layanan, enum invalid). FE e2e membuka unit dari `/nasabah/setor` berdasarkan nama yang berasal dari API. Log BSD-47 di CATATAN PENGERJAAN memverifikasi tampilan alamat, jam, status, dan petunjuk setoran. | Detail unit diverifikasi manual di UI; belum ada assertion e2e untuk field detailnya (R-3). |
| TC-03 | Nasabah mengirim pengajuan setoran. | **Lulus** | FE e2e: setelah "Konfirmasi Setoran" muncul `/nasabah/setoran/{id}`; akun petugas melihat tautan `/petugas/pengajuan/{id}` di `/petugas/antrean` unit yang sama. | Status awal Menunggu; pengajuan benar-benar terbaca petugas unit terkait. |
| TC-04 | Petugas memasukkan berat aktual per kategori. | **Lulus** | `be-bsd/src/modules/deposits/deposit-totals.spec.ts` (perkalian Decimal berat aktual × snapshot, penjumlahan tiap item, fee jemput, `netValue`). FE e2e: berat aktual 4,5 kg menghasilkan nilai final `4,5 × harga aktif`, nilai estimasi 5 kg tidak ditampilkan. Log BSD-60: `POST /value` 2,25 kg × 4.000 = 9.000,00. | Nilai dihitung server; FE hanya menampilkan respons API. |
| TC-05 | Harga berubah setelah transaksi lama selesai. | **Lulus (manual)** | Log BSD-60 di CATATAN PENGERJAAN: harga PET diubah 4.000 → 4.500, transaksi lama tetap 4.000, lalu harga dikembalikan. `be-bsd/test/transaction-history.e2e-spec.ts` memastikan detail memuat snapshot dan `lineTotal`. | Belum ada test otomatis yang mengubah harga setelah konfirmasi lalu membandingkan nilai lama (R-1). |
| TC-06 | Petugas menyelesaikan transaksi. | **Lulus** | `be-bsd/test/deposit-confirm.e2e-spec.ts`: status Selesai, transaksi, dan event ditulis dalam satu DB transaction; replay idempotency key tidak menulis ulang. `be-bsd/test/transaction-saldo.e2e-spec.ts`: saldo = transaksi aktif/terkoreksi + promo − penarikan. FE e2e: riwayat dan detail menampilkan nilai final. | Saldo bertambah satu kali per transaksi. |
| TC-07 | Nasabah membuka transaksi milik orang lain. | **Lulus** | `be-bsd/test/security.e2e-spec.ts`: pengajuan/transaksi milik pengguna lain ditolak. `be-bsd/test/transaction-history.e2e-spec.ts`: detail nasabah lain ditolak tanpa membaca saldo. Log BSD-65: curl detail orang lain 403. | Pemeriksaan kepemilikan di server, bukan hanya menyembunyikan menu. |
| TC-08 | Petugas mengakses unit lain tanpa kewenangan. | **Lulus** | `be-bsd/test/security.e2e-spec.ts`: petugas hanya boleh mengakses unit tempatnya ditugaskan aktif (staff nonaktif ditolak). `be-bsd/test/deposit-confirm.e2e-spec.ts`: user di luar unit ditolak sebelum DB transaction. `be-bsd/test/auth.e2e-spec.ts`: nasabah ditolak di route petugas, petugas ditolak di route admin. | Pemeriksaan keanggotaan unit di service. |
| TC-09 | Jaringan terputus saat pengiriman, lalu dicoba kembali. | **Lulus (campuran)** | `be-bsd/test/deposit-confirm.e2e-spec.ts`: replay key sama tanpa tulisan, key berbeda ditolak 409, key milik deposit lain ditolak, konfirmasi ulang dilaporkan duplikat. Log BSD-64: tombol dinonaktifkan saat proses/offline, pesan bahasa Indonesia, tombol Coba Lagi memakai key yang sama. | Idempotensi server teruji; putusnya jaringan saat klik belum disimulasikan di e2e FE (R-2). |
| TC-10 | Data wajib belum diisi. | **Lulus (campuran)** | `be-bsd/test/api-architecture.e2e-spec.ts`: `nama: ''` → 400 `VALIDATION_ERROR` + pesan "nama wajib diisi." `auth.e2e-spec.ts`: password lemah dan duplikat ditolak. `transaction-actions.e2e-spec.ts`: alasan pembatalan/koreksi wajib. `security.e2e-spec.ts`: nominal injeksi/negatif, kanal liar, UUID palsu, berat negatif ditolak. | Validasi zod ada di form FE, belum di-e2e; server tetap penentu. |

## Bukti eksekusi suite

Hasil berikut dicatat pada 29 November 2026 saat BSD-84, BSD-86, dan BSD-87. BSD-85 hanya menulis laporan, sehingga suite tidak dijalankan ulang.

| Perintah | Hasil |
| --- | --- |
| `cd be-bsd && npm run test` | 22/22 dari 6 suite |
| `cd be-bsd && npm run test:e2e -- --forceExit` | 69/69 dari 10 suite |
| `cd fe-bsd && $env:PLAYWRIGHT_BROWSERS_PATH='C:\Projects\Bank-Sampah-Digital\_runtime\playwright-browsers'; npm run test:e2e` | 1/1 |
| lint BE / FE | 0 error (3 warning lama) / 0 error (16 warning lama) |
| build BE / FE | lulus / 50 route lulus |

## Tindak lanjut

- **R-1 (TC-05, prioritas tinggi):** tambahkan test regresi yang mengubah `waste_prices` setelah konfirmasi, lalu memastikan `deposit_items.unit_price_snapshot` dan `transactions.totalValue` tidak berubah. Ini juga tercantum sebagai test wajib di `be-bsd/AGENTS.md`.
- **R-2 (TC-09):** tambahkan e2e FE yang menggagalkan request konfirmasi sekali (offline/abort), lalu retry dengan idempotency key yang sama, dan pastikan hanya satu transaksi dibuat.
- **R-3 (TC-02):** ubah verifikasi manual detail unit menjadi assertion Playwright bila halaman detail disentuh.
