# Product Requirements Document (PRD)

## Eco Trade — Platform Pengelolaan Sampah Anorganik Berbasis On-Demand Pickup & Saldo Digital

> **Versi 2.0 (Final Alignment)** — disesuaikan penuh dengan Laporan Final Project Tugas 13 (*From Idea to Business*), hasil survei 37 responden (Tugas 3), validasi prototype 5 tester (Tugas 5), perancangan MVP MoSCoW (Tugas 6), serta evaluasi uji pasar 4 minggu di klaster Universitas Widyatama–Cikutra (Tugas 8–12).
> Dokumen ini merupakan acuan resmi pengembangan sistem **Eco Trade** (PWA Next.js + REST API NestJS + PostgreSQL).

---

## Informasi Dokumen

| Item | Keterangan |
| --- | --- |
| **Nama Produk** | **Eco Trade** (sebelumnya dikonsepkan sebagai *Bank Sampah Digital*) |
| **Versi & Status** | **Versi 2.0 — Final Disetujui Tim & Product Owner** |
| **Metode Pengembangan** | SDLC Agile dengan Scrum & Pendekatan *Lean Startup* |
| **Platform & Arsitektur** | Progressive Web App (PWA) & Website **Next.js** + REST API **NestJS** + **PostgreSQL (+ Trigger & Prisma)** |
| **Institusi & Wilayah Pilot** | Program Studi Sistem Informasi, Fakultas Teknik, Universitas Widyatama — Klaster Cikutra, Kota Bandung (Radius ≤ 3 km) |
| **Tim Pengembang** | **Kelompok Eco Trade** (5 Anggota — pembagian peran rinci pada Bagian 15.1) |
| **Tanggal Pembaruan** | Desember 2026 |
| **Dokumen Acuan** | Laporan Final Project Tugas 13 (*Eco Trade*), Pembaruan BMC, Laporan Validasi Tugas 3, 5, 6, 8, 9, 10, 11, dan 12 |

### Riwayat Revisi

| Versi | Tanggal | Ringkasan Perubahan |
| --- | --- | --- |
| 1.0 | 11 November 2026 | Draf awal ruang lingkup, FR/NFR, aturan bisnis, ERD awal, dan rencana Scrum. |
| 1.1 | 12 November 2026 | Penetapan D-01 s.d. D-05 (MVP antar mandiri), migrasi ke PostgreSQL + NestJS, satu aplikasi berbasis role, serta FR pemeriksaan/pembatalan. |
| **2.0** | **Desember 2026** | **Penyelarasan total dengan Proyek Eco Trade (Tugas 13):** memperbarui nama proyek dan susunan tim 5 orang; mengubah keputusan D-01 menjadi **On-Demand Pickup mikro-kos (mulai 5 kg) + opsi Drop-Off** masuk ke dalam MVP; menambahkan **verifikasi timbangan via QR Code**, **PostgreSQL Trigger**, **pencairan saldo e-wallet (min. Rp10.000)**, **Live Location API (Google Maps)**, **checklist foto sampah kering**, **Dual-Revenue Model**, serta menyinkronkan data validasi empiris (37 responden, 5 tester, dan uji pasar 100 transaksi / 500 kg). |

---

## Daftar Isi

- 1. Ringkasan Produk
- 2. Latar Belakang dan Permasalahan Tervalidasi
- 3. Visi, Tujuan, dan Indikator Keberhasilan
- 4. Ruang Lingkup Produk (Prioritas MoSCoW)
- 5. Pengguna dan Hak Akses (RBAC)
- 6. Alur Bisnis Utama
- 7. Kebutuhan Fungsional (Functional Requirements)
- 8. Kebutuhan Non-Fungsional (Non-Functional Requirements)
- 9. Aturan Bisnis (Business Rules)
- 10. Data dan Struktur Database (ERD & Trigger)
- 11. Integrasi dan Arsitektur Teknologi
- 12. Model Bisnis (Dual-Revenue & Unit Economics)
- 13. UI/UX dan Prinsip Desain
- 14. Prioritas Product Backlog (MoSCoW)
- 15. Rencana Implementasi Scrum & Tim
- 16. Pengujian dan Acceptance Criteria
- 17. Risiko Operasional, Mitigasi, dan BCP
- 18. Asumsi, Batasan, dan Ketergantungan
- 19. Peta Jalan Pengembangan (Product & Business Roadmap 1–3 Tahun)
- 20. Glosarium dan Referensi
- Lampiran A. Log Keputusan Proyek (Updated v2.0)

---

## 1. Ringkasan Produk

**Eco Trade** adalah platform layanan pengelolaan sampah anorganik kering berbasis *Progressive Web App* (PWA) dan Website (Next.js) yang menghubungkan penghuni kos, mahasiswa, dan rumah tangga dengan jaringan kurir penjemput serta mitra pengepul/pabrik daur ulang (*off-taker*). 

Sistem ini memungkinkan nasabah mengecek katalog harga sampah secara *real-time*, menghitung estimasi pendapatan melalui kalkulator otomatis, memesan penjemputan sampah terpilah langsung ke depan pintu kamar kos atau rumah (*on-demand pickup* mulai berat mikro 5 kg), memantau status kedatangan kurir, memverifikasi hasil timbangan digital menggunakan pemindaian **QR Code**, serta mencairkan saldo tabungan sampah langsung ke dompet digital (*e-wallet*) atau rekening bank.

| Elemen | Penjelasan Tervalidasi |
| --- | --- |
| **Masalah Utama** | Lebih dari 80% (**82,1%**) responden belum rutin menyetor sampah karena tidak tahu lokasi bank sampah/pengepul, tidak ada kepastian harga per kilogram, pencatatan manual rawan selisih, serta enggan mengeluarkan waktu dan ongkos untuk mengantar tumpukan sampah volume kecil (±5 kg) secara mandiri. |
| **Solusi** | Aplikasi PWA berbasis *role* (Nasabah, Kurir/Petugas, Admin) yang ringan tanpa perlu instalasi berat (biaya aplikasi **Rp0**), dilengkapi layanan *on-demand pickup* mulai 5 kg, katalog harga *real-time*, verifikasi timbangan via QR Code, dan pencairan saldo *e-wallet*. |
| **Nilai Utama (Value Proposition)** | *"Ubah Sampah Kos Jadi Saldo E-Wallet Tanpa Keluar Kamar"* — praktis, transparan, akurat, dan terintegrasi pembayaran nontunai (*cashless*). |
| **Model Operasional** | *Hybrid* berbasis klaster mikro hiper-lokal (radius ≤ 3 km per *sorting hub*): mendukung **On-Demand Pickup** (tarif Rp5.000–Rp10.000/trx) maupun **Drop-Off** mandiri ke *sorting hub* (bebas biaya jemput). |
| **Model Bisnis** | **Dual-Revenue Model** (B2C Logistik + B2B Komoditas): selisih margin jual-beli sampah Rp2.000/kg + *Pickup Service Fee* rata-rata Rp7.500/transaksi. |

---

## 2. Latar Belakang dan Permasalahan Tervalidasi

Pertumbuhan kawasan pendidikan dan hunian kos mahasiswa di Kota Bandung menghasilkan akumulasi sampah anorganik kering bernilai ekonomi—seperti botol plastik Polyethylene Terephthalate (PET), kardus paket belanja daring, kertas, dan kaleng aluminium—yang menumpuk setiap minggu di kamar kos. Meskipun masyarakat memiliki kesadaran lingkungan, mekanisme penyetoran ke bank sampah konvensional maupun tukang rongsok keliling masih memiliki friksi operasional yang tinggi.

### 2.1 Temuan Validasi Empiris (Tugas 3 & Tugas 5)

Berdasarkan hasil kuesioner kuantitatif kepada **37 responden** di Kota Bandung (75% pelajar/mahasiswa usia 17–25 tahun dan 25% pekerja/rumah tangga) serta wawancara mendalam dan uji *prototype* (`Design-EcoTrade`) kepada **5 tester mahasiswa** di Bandung, ditemukan fakta tervalidasi sebagai berikut:

- **Tingkat Pemanfaatan Rendah (82,1%):** Mayoritas responden belum pernah atau tidak rutin menyetor sampah ke bank sampah bukan karena tidak peduli lingkungan, melainkan karena hambatan akses operasional.
- **Keterbatasan Informasi Lokasi & Jam Operasional:** Calon nasabah tidak mengetahui titik bank sampah terdekat maupun jadwal bukanya yang sering kali sangat terbatas.
- **Volume Kecil & Enggan Antar Mandiri:** Penghuni kos rata-rata mengumpulkan ±5 kg sampah dalam 1–2 minggu dan merasa tidak sepadan jika harus mengantarnya sendiri ke pengepul yang jauh.
- **Ketidakjelasan Harga & Transparansi Penimbangan:** Ketiadaan katalog harga terbuka sebelum transaksi membuat nasabah khawatir harga ditentukan sepihak atau terjadi selisih timbangan.
- **Pencatatan Manual & Pencairan Tidak Praktis:** Penggunaan buku tabungan kertas dan uang tunai tidak sesuai dengan kebiasaan generasi digital.
- **Kesiapan Adopsi Digital 100%:** Seluruh responden (**100%**) aktif menggunakan *smartphone* dan dompet digital (GoPay, OVO, DANA, ShopeePay), menolak biaya langganan aplikasi (wajib gratis **Rp0**), namun bersedia membayar **Pickup Service Fee Rp5.000–Rp10.000** per penjemputan.

### 2.2 Pernyataan Masalah (Problem Statement)

> *"Mahasiswa penghuni kos dan warga urban di Kota Bandung enggan memilah serta menyetorkan sampah anorganik bernilai ekonomi karena tidak mengetahui lokasi dan jadwal bank sampah terdekat, tidak adanya kepastian standar harga per kilogram di muka, pencatatan manual yang tidak praktis, serta keengganan mengeluarkan waktu dan ongkos transportasi untuk mengantar tumpukan sampah bervolume kecil (sekitar 5 kg) secara mandiri."*

---

## 3. Visi, Tujuan, dan Indikator Keberhasilan

### 3.1 Visi Produk

Menjadi platform agregator dan pengelolaan sampah anorganik mikro berbasis teknologi terdepan di kawasan kampus dan permukiman urban Bandung Raya yang transparan, menguntungkan masyarakat, dan mendukung ekonomi sirkular.

### 3.2 Tujuan Produk

1. Menghilangkan friksi jarak dan waktu bagi penghuni kos/rumah tangga melalui layanan penjemputan sampah anorganik kering terpilah (*on-demand pickup* mulai 5 kg).
2. Menyediakan transparansi harga *real-time* dan kalkulator estimasi pendapatan sebelum pengguna memesan layanan.
3. Menjamin akurasi dan kepercayaan transaksi melalui timbangan digital, pemindaian **QR Code**, dan otomatisasi pencatatan saldo berbasis **PostgreSQL Trigger**.
4. Menyediakan pencairan saldo digital yang praktis dan aman ke dompet digital (*e-wallet*) maupun rekening bank.
5. Mendukung konsolidasi pasokan sampah kering berkualitas di *sorting hub* mikro untuk disalurkan secara rutin ke industri/pengepul daur ulang (*off-taker*).

### 3.3 Indikator Keberhasilan (KPI Terukur)

Indikator berikut telah divalidasi melalui simulasi *market testing* 4 minggu di klaster Universitas Widyatama–Cikutra dan menjadi acuan standar operasional:

| Indikator Kinerja (KPI) | Target Standar | Hasil Uji Pasar 4 Minggu (Klaster Pilot) |
| --- | --- | --- |
| **Akuisisi Pengguna Baru** | ≥ 100 pengguna terdaftar/bulan | **104 pengguna baru** (104% tercapai) |
| **Volume Transaksi & Berat** | ≥ 100 transaksi & ≥ 500 kg/bulan | **100 transaksi sukses** & **500 kg** terkelola (rata-rata 5,0 kg/trx) |
| **Tingkat Keberhasilan Order** | ≥ 90% order sukses (penolakan limbah basah < 3% pasca-iterasi) | **92,6% sukses** (8 order / 7,4% ditolak karena tercampur limbah basah) |
| **Akurasi Perhitungan & QR** | 100% perhitungan sesuai `berat_aktual × harga_snapshot` & 0 bug fatal QR | **100% akurat** & **0 bug fatal** |
| **Rasio Cakupan Logistik** | ≥ 100% biaya kurir tertutup oleh *Pickup Fee* | **150%** (*Pickup Fee* Rp750.000 vs Biaya Kurir Rp500.000) |
| **Kepuasan & Retensi User** | Skor kepuasan ≥ 4,2/5,0 & *Repeat Rate* ≥ 40% | Skor **4,55 / 5,0** & **Repeat Rate 44%** (44 user menyetor ulang) |

---

## 4. Ruang Lingkup Produk

### 4.1 Dalam Ruang Lingkup MVP (Fase 1 — Bulan 1–6)

- **Satu Aplikasi Web PWA (Next.js) Berbasis Role:** Dapat diakses langsung via peramban *mobile/desktop* maupun dipasang di layar utama tanpa unduhan berat, melayani Nasabah, Kurir/Petugas, dan Admin.
- **Autentikasi & Otorisasi Server-Side:** Registrasi, login, dan lupa kata sandi bagi Nasabah; aktivasi akun berbasis *Role-Based Access Control* (RBAC) dan JWT untuk Kurir/Petugas serta Admin.
- **Katalog Harga Real-Time & Kalkulator Estimasi:** Menampilkan harga beli per kilogram untuk kategori sampah anorganik kering (Botol Plastik PET, Kardus & Kertas Kering, Kaleng Logam/Aluminium) disertai kalkulator simulasi nilai sebelum konfirmasi.
- **Pengajuan Setoran (On-Demand Pickup & Drop-Off):**
  - *On-Demand Pickup:* Pemesanan jemput langsung ke titik GPS kos/rumah (Live Location / Google Maps API) dengan berat minimum mikro **5 kg** dalam radius layanan klaster (**≤ 3 km**) dan tarif **Rp5.000–Rp10.000/transaksi**.
  - *Drop-Off Mandiri:* Penyetoran langsung oleh nasabah ke titik *sorting hub* mikro terdekat tanpa biaya penjemputan (**Rp0**).
- **Checklist Pemilahan & Bukti Foto Sampah Kering:** Wajib dicentang dan dilengkapi unggahan foto kondisi sampah kering sebelum *checkout* untuk mencegah kontaminasi limbah basah/sisa makanan.
- **Pelacakan Status & Live Tracking:** Pemantauan progres pengajuan (`Menunggu` → `Dijemput/Diproses` → `Selesai` atau `Dibatalkan`).
- **Pemeriksaan, Penimbangan Digital, & Scan QR Transaksi:** Petugas memeriksa kebersihan sampah di lokasi (berhak menolak dengan alasan tercatat jika kotor/basah), menimbang berat aktual, dan memindai **QR Code** unik transaksi nasabah.
- **Otomatisasi Saldo Atomik (PostgreSQL Trigger):** Perhitungan otomatis nilai akhir (`berat_aktual × harga_snapshot − biaya_jemput_jika_dipotong_saldo`) dan pengkreditan saldo ke akun nasabah secara atomik dan *idempotent*.
- **Pencairan Saldo (Withdraw ke E-Wallet / Bank):** Pengajuan penarikan saldo minimal **Rp10.000** ke GoPay, OVO, DANA, ShopeePay, atau rekening bank (diproses *same-day* semi-manual pada tahap awal pilot dan otomatis < 5 menit pada tahap integrasi *Payment Gateway*).
- **Pembatalan, Koreksi, & Jejak Audit:** Pembatalan atau koreksi transaksi wajib disertai alasan dan tersimpan pada log audit (`transaction_events` / `log_audit`).
- **Manajemen Data Master Admin:** Pengelolaan klaster/*sorting hub*, akun & *role*, kategori sampah, katalog harga dinamis, pemantauan transaksi, serta konten edukasi pada Website publik.

### 4.2 Di Luar Ruang Lingkup MVP (Ditunda ke Fase 2 & Fase 3)

- **AI Waste Classifier (Computer Vision):** Deteksi otomatis jenis dan kebersihan sampah melalui kamera (ditunda ke Fase 3 / Tahun ke-2–3).
- **Auto-Dispatch & Multi-Stop Route Optimization:** Penugasan kurir otomatis berbasis algoritma optimasi rute multi-titik (ditunda ke Fase 2 / Bulan 7–18).
- **Ekosistem EcoMart & Gamifikasi Penuh:** Penukaran poin loyalitas (*Eco-Points*) dengan pulsa, token listrik, atau produk ramah lingkungan (ditunda ke Fase 2).
- **Scheduled Bulk Pickup B2B & Dasbor ESG Korporasi:** Penjadwalan rutin volume besar untuk kafe, acara kampus, dan pelaporan karbon/DLH (ditunda ke Fase 2–3).
- **Ekspansi Lintas Kota Jawa Barat:** Perluasan operasional di luar 5 klaster utama Bandung Raya.

---

## 5. Pengguna dan Hak Akses (RBAC)

| Peran Pengguna | Kebutuhan Utama | Hak Akses & Batasan Server-Side |
| --- | --- | --- |
| **Nasabah** *(Mahasiswa Kos / Warga)* | Mengecek harga, menghitung estimasi, memesan penjemputan/setoran, memantau kurir, melihat riwayat, dan mencairkan saldo ke *e-wallet*. | Mengelola profil sendiri; membuat pengajuan setor; hanya dapat melihat transaksi, QR Code, dan saldo miliknya sendiri. |
| **Kurir / Petugas Lapangan** | Menerima daftar tugas penjemputan/setoran di klaster tugasnya, memverifikasi kondisi sampah, menimbang, dan memindai QR Code nasabah. | Melihat dan memproses order pada klaster/*sorting hub* yang ditugaskan; memperbarui status jemput; menginput berat aktual; menolak sampah kotor dengan alasan; memindai QR transaksi. |
| **Admin / Pengelola Klaster** | Mengelola katalog harga, data klaster/*sorting hub*, akun pengguna/kurir, memverifikasi pencairan dana (fase pilot), dan memantau laporan & stok *off-taker*. | Akses penuh manajemen master data, otorisasi akun petugas, koreksi transaksi beralasan, pemantauan audit log, dan ekspor laporan keuangan/tonase. |
| **Pengunjung Website Publik** | Mempelajari cara kerja Eco Trade, panduan pemilahan sampah kering, cakupan area klaster, dan artikel edukasi lingkungan. | Akses baca (*read-only*) terhadap halaman informasi publik, katalog harga indikatif, dan artikel edukasi. |

---

## 6. Alur Bisnis Utama

### 6.1 Alur Setoran On-Demand Pickup & Drop-Off (End-to-End)

1. **Login & Cek Katalog:** Nasabah masuk ke PWA Eco Trade, melihat katalog harga per kg yang berlaku di klasternya, dan dapat menggunakan *Kalkulator Estimasi Pendapatan*.
2. **Pemilahan & Pengajuan Order:** Nasabah memilih metode setor (**Jemput Sampah / On-Demand Pickup** mulai 5 kg atau **Antar Sendiri / Drop-Off** ke *sorting hub*), memilih kategori sampah anorganik kering, mengisi estimasi berat, mencentang *Checklist Pemilahan Kering*, serta mengunggah foto bukti sampah terpilah.
3. **Penentuan Lokasi & Tarif:** Untuk *On-Demand Pickup*, nasabah menentukan titik GPS kamar kos/rumah (*geofencing* radius ≤ 3 km dari *sorting hub*). Sistem menampilkan estimasi nilai sampah serta rincian **Pickup Service Fee** (Rp5.000–Rp10.000/trx; Rp0 untuk *Drop-Off*).
4. **Penugasan & Kedatangan Kurir:** Order masuk ke antrean petugas klaster terkait (`Menunggu` → `Dijemput`). Nasabah memantau status kedatangan petugas di aplikasi.
5. **Pemeriksaan Kualitas Sampah:** Petugas memeriksa langsung kondisi sampah di lokasi:
   - Jika sampah tercampur limbah basah/sisa makanan/tidak sesuai ketentuan, petugas berhak **menolak setoran**, memilih alasan penolakan di aplikasi, dan status berubah menjadi `Dibatalkan` (tercatat di `transaction_events`).
   - Jika sampah kering dan bersih sesuai kategori, petugas melanjutkan ke penimbangan.
6. **Penimbangan Digital & Scan QR Code:** Petugas menimbang masing-masing kategori menggunakan timbangan digital, menginput berat aktual ke aplikasi petugas, lalu memindai **QR Code transaksi** yang ditampilkan di layar aplikasi nasabah.
7. **Komputasi Saldo Otomatis (PostgreSQL Trigger):** Server NestJS memvalidasi token QR dan `kunci_idempotensi`. Database mengeksekusi transaksi atomik, menyimpan `harga_snapshot`, menghitung nilai bersih transaksi, mengkreditkan saldo ke akun nasabah, serta mengirimkan bukti transaksi digital ke kedua pihak.

### 6.2 Alur Pencairan Saldo Nasabah (Withdraw)

1. Nasabah membuka menu **Dompet / Tarik Saldo** (syarat saldo mencukupi dan minimal penarikan **Rp10.000**).
2. Nasabah memilih metode pencairan (**GoPay, OVO, DANA, ShopeePay**, atau **Transfer Bank**), memasukkan nomor tujuan, dan mengonfirmasi nominal penarikan.
3. Server memvalidasi kepemilikan akun, status aktif, saldo tersedia, serta `kunci_idempotensi` untuk mencegah pemotongan ganda, lalu membuat entri penarikan berstatus `Diproses` dan mencatat jejaknya di `log_audit`.
4. **Eksekusi Transfer:**
   - *Fase 1 (Pilot Awal):* Admin memproses transfer dana dari rekening likuiditas operasional (*same-day* maks. 1×24 jam) dan memperbarui status menjadi `Berhasil`.
   - *Fase 2 (Produksi API):* *Payment Gateway / Disbursement API* mengeksekusi transfer otomatis dalam **< 5 menit** dan menyimpan `referensi_gateway`.

### 6.3 Status Transaksi & Alur Pembatalan/Koreksi

| Status | Makna Operasional |
| --- | --- |
| **Menunggu** | Pengajuan setoran berhasil dibuat dan menunggu konfirmasi penjemputan/kedatangan di *sorting hub*. |
| **Dijemput / Diproses** | Petugas sedang menuju lokasi nasabah atau sedang melakukan pemeriksaan serta penimbangan sampah. |
| **Selesai** | Penimbangan terverifikasi via QR Code, transaksi terkunci atomik, dan saldo digital nasabah telah bertambah. |
| **Dibatalkan** | Order dibatalkan oleh nasabah sebelum penjemputan atau ditolak petugas saat pemeriksaan dengan alasan tercatat. |

Setiap pembatalan maupun koreksi transaksi yang sudah berstatus `Selesai` hanya dapat dilakukan oleh Admin berwenang, **wajib disertai alasan tertulis**, tidak menghapus riwayat transaksi lama, dan terekam pada `transaction_events` serta `log_audit`.

---

## 7. Kebutuhan Fungsional (Functional Requirements)

| ID | Fitur | Deskripsi Kebutuhan Fungsional | Prioritas |
| --- | --- | --- | --- |
| **FR-01** | Autentikasi Nasabah | Nasabah dapat mendaftar, login, logout, dan mengatur ulang kata sandi dengan validasi token JWT. | Must Have |
| **FR-02** | Autentikasi & RBAC Petugas/Admin | Petugas dan Admin login menggunakan akun yang diaktivasi Admin; server memverifikasi *role* dan wilayah klaster pada setiap *endpoint*. | Must Have |
| **FR-03** | Profil & Alamat GPS Nasabah | Nasabah dapat mengelola data diri, nomor *e-wallet* favorit, dan titik koordinat GPS kos/rumah (*Live Location API*). | Should Have |
| **FR-04** | Informasi Klaster & Sorting Hub | Sistem menampilkan daftar *sorting hub* mikro beserta alamat, radius layanan (≤ 3 km), jam operasional, dan status aktif. | Must Have |
| **FR-05** | Katalog Jenis & Harga Real-Time | Sistem menampilkan kategori sampah anorganik kering (Plastik PET, Kardus/Kertas, Kaleng Logam) beserta harga beli per kg terbaru. | Must Have |
| **FR-06** | Kalkulator Estimasi Pendapatan | Nasabah dapat memasukkan perkiraan berat tiap jenis sampah untuk melihat simulasi nilai kotor, potongan *Pickup Fee*, dan estimasi saldo bersih. | Should Have |
| **FR-07** | Pengajuan Setoran (Pickup & Drop-Off) | Nasabah mengajukan setoran dengan memilih metode (*On-Demand Pickup* min. 5 kg atau *Drop-Off*), kategori sampah, jadwal jemput, dan titik GPS. | Must Have |
| **FR-08** | Checklist & Foto Pemilahan Kering | Sistem mewajibkan nasabah mencentang pernyataan sampah kering bebas limbah basah dan mengunggah foto sampah sebelum tombol pesan aktif. | Should Have |
| **FR-09** | Antrean Order & Geofencing Klaster | Sistem memvalidasi jarak jemput (≤ 3 km) dan menampilkan daftar pengajuan masuk hanya kepada petugas di klaster terkait. | Must Have |
| **FR-10** | Pelacakan Status & Live Tracking | Nasabah dapat melihat perubahan status order secara *real-time* dan posisi kurir saat status `Dijemput`. | Should Have |
| **FR-11** | Pemeriksaan & Penolakan Sampah | Petugas mencatat hasil verifikasi fisik di lokasi; jika sampah basah/kotor, petugas wajib memilih alasan penolakan dan mengubah status menjadi `Dibatalkan`. | Must Have |
| **FR-12** | Penimbangan Aktual & Scan QR | Petugas menginput berat aktual per kategori dan memindai **QR Code transaksi** nasabah untuk mengonfirmasi transaksi. | Must Have |
| **FR-13** | Kalkulasi & Kredit Saldo Otomatis | Server & **PostgreSQL Trigger** menghitung nilai final (`berat_aktual × harga_snapshot − pickup_fee_jika_potong_saldo`) dan mengkreditkan saldo secara atomik serta *idempotent*. | Must Have |
| **FR-14** | Pencairan Saldo ke E-Wallet/Bank | Nasabah mengajukan penarikan saldo (min. Rp10.000) ke GoPay, OVO, DANA, ShopeePay, atau bank; sistem memvalidasi saldo dan mencatat transaksi penarikan. | Must Have |
| **FR-15** | Riwayat Transaksi & Bukti Digital | Nasabah dan petugas dapat meninjau riwayat setoran, detail berat aktual, *snapshot* harga, bukti digital transaksi, dan riwayat pencairan dana. | Must Have |
| **FR-16** | Eco-Impact Tracker | Sistem menampilkan akumulasi total sampah terkelola (kg) dan total pendapatan rupiah nasabah. | Could Have |
| **FR-17** | Pembatalan & Koreksi Beralasan | Admin berwenang dapat membatalkan atau mengoreksi transaksi dengan alasan wajib; sistem mencatat perubahan di `transaction_events` dan `log_audit`. | Must Have |
| **FR-18** | Manajemen Master Data & Off-Taker | Admin mengelola klaster/*hub*, kurir, kategori sampah, katalog harga dinamis, rekap pengiriman stok ke *off-taker*, dan artikel edukasi Website. | Must Have |
| **FR-19** | Notifikasi Status & Pengingat | Sistem memberikan notifikasi perubahan status order/pencairan di aplikasi serta pengingat jadwal setor mingguan. | Should Have |

---

## 8. Kebutuhan Non-Fungsional (Non-Functional Requirements)

| ID | Kategori | Spesifikasi Kebutuhan Non-Fungsional |
| --- | --- | --- |
| **NFR-01** | **Keamanan & Otorisasi** | Komunikasi terenkripsi HTTPS/TLS; autentikasi JWT; validasi *RBAC* dan kepemilikan data di sisi server (*server-side guard*); token QR transaksi bersifat *single-use* dan berbatas waktu. |
| **NFR-02** | **Integritas & Presisi Keuangan** | Seluruh kolom nominal rupiah dan saldo menggunakan tipe `DECIMAL(12,2)` (bebas galat pembulatan); pembaruan saldo dijalankan secara atomik (**ACID**) via *PostgreSQL Trigger* dan dilindungi `kunci_idempotensi`. |
| **NFR-03** | **Auditability** | Setiap perubahan harga master, perubahan status setoran, penolakan sampah, koreksi transaksi, dan penarikan saldo menyimpan waktu, aktor, nilai sebelum/sesudah, dan alasan pada tabel audit. |
| **NFR-04** | **Usability & Aksesibilitas** | Antarmuka *mobile-first* berbahasa Indonesia dengan alur ringkas (*one-page checkout*), panduan visual pemilahan, serta pemisahan jelas antara **estimasi** dan **nilai final timbangan**. |
| **NFR-05** | **Compatibility (PWA)** | Dapat dijalankan langsung melalui peramban seluler (Chrome/Safari) dan diinstal sebagai PWA pada perangkat Android maupun iOS tanpa membebani ruang penyimpanan (< 5 MB). |
| **NFR-06** | **Reliability & Offline Fallback** | Sistem mencegah transaksi ganda saat koneksi terputus (*idempotent*), menyediakan input kode transaksi manual jika kamera QR terkendala, serta memiliki prosedur darurat pemesanan via WhatsApp Business jika server mengalami gangguan. |
| **NFR-07** | **Performance** | Waktu muat halaman utama PWA < 2,5 detik pada jaringan 4G standar; pemrosesan konfirmasi QR dan pembaruan saldo < 1 detik. |
| **NFR-08** | **Backup & Recovery** | *Automated daily backup* database PostgreSQL dengan target pemulihan layanan (**RTO ≤ 24 jam**) dan batas kehilangan data maksimal (**RPO ≤ 1 jam**). |

---

## 9. Aturan Bisnis (Business Rules)

1. **Kebijakan Akses Gratis (Freemium):** Penggunaan aplikasi PWA dasar dan fitur katalog/pencatatan adalah **100% gratis (Rp0)** bagi seluruh nasabah tanpa biaya langganan.
2. **Minimum Berat & Radius Pickup:** Layanan *On-Demand Pickup* berlaku untuk setoran anorganik kering dengan berat minimum **5 kg** dan titik penjemputan dalam radius **≤ 3 km** dari *sorting hub* klaster aktif. Setoran di bawah 5 kg diarahkan melalui opsi *Drop-Off* mandiri atau program kolektif *'Jumat Bersih Kos'* (minimal 3 kamar dalam 1 gedung kos).
3. **Tarif Pickup Service Fee:** Penjemputan *on-demand* dikenakan biaya layanan **Rp5.000–Rp10.000 per transaksi** (rata-rata Rp7.500/trx) yang ditampilkan transparan sebelum *checkout*. Penyetoran mandiri (*Drop-Off*) ke *sorting hub* dikenakan biaya **Rp0**.
4. **Kualitas Material Diterima:** Eco Trade hanya menerima **sampah anorganik kering dan bersih** (botol plastik PET, kardus/kertas kering, kaleng logam/aluminium). Petugas berhak menolak setoran di tempat apabila sampah tercampur limbah basah, sisa makanan, atau bahan berbahaya.
5. **Estimasi vs. Nilai Final:** Berat yang diinput nasabah saat pemesanan bersifat **estimasi**. Nilai transaksi final mutlak ditentukan dari **berat aktual** hasil timbangan digital petugas di lokasi.
6. **Prioritas & Snapshot Harga:** Harga klaster/*unit* menimpa harga global apabila keduanya tersedia. Harga yang berlaku pada saat konfirmasi disimpan sebagai **snapshot** (`harga_snapshot`) pada item transaksi sehingga perubahan harga pasar di kemudian hari tidak mengubah riwayat transaksi lama.
7. **Konfirmasi Atomik via QR Code:** Transaksi hanya berstatus `Selesai` setelah petugas memindai QR Code nasabah (atau memvalidasi kode unik transaksi) dan sistem berhasil mengeksekusi pengkreditan saldo secara atomik dan *idempotent*.
8. **Ketentuan Pencairan Saldo:** Saldo digital nasabah merupakan nilai rupiah yang dapat dicairkan ke *e-wallet* (GoPay, OVO, DANA, ShopeePay) atau rekening bank dengan batas minimal penarikan **Rp10.000 per transaksi**.
9. **Kewajiban Alasan & Jejak Audit:** Setiap penolakan sampah, pembatalan order, maupun koreksi transaksi selesai wajib disertai alasan tertulis dan tercatat permanen dalam log audit.

---

## 10. Data dan Struktur Database (ERD & Trigger)

Skema database relasional dibangun di atas **PostgreSQL** menggunakan **Prisma ORM** dengan pembagian entitas utama berikut:

| Entitas / Tabel | Atribut Utama | Catatan Relasi & Aturan Teknis |
| --- | --- | --- |
| `users` | `id`, `nama`, `email`, `no_hp`, `password_hash`, `role`, `saldo`, `status_akun`, `created_at` | `role`: `nasabah`, `kurir`, `admin`. Kolom `saldo` bertipe `DECIMAL(12,2)` diperbarui otomatis oleh *PostgreSQL Trigger*. |
| `clusters` *(Sorting Hubs)* | `id`, `nama_klaster`, `alamat`, `latitude`, `longitude`, `radius_km`, `jam_operasional`, `status` | Mengelola wilayah operasional mikro (misal: Klaster Widyatama–Cikutra, radius 3 km). |
| `cluster_staff` | `id`, `user_id`, `cluster_id`, `status_aktif` | Menghubungkan petugas/kurir dengan klaster wilayah kerjanya. |
| `waste_categories` | `id`, `nama_kategori`, `satuan`, `deskripsi_panduan`, `status_aktif` | Kategori sampah kering: Plastik PET, Kardus & Kertas, Kaleng Logam. |
| `waste_prices` | `id`, `cluster_id` (opsional), `category_id`, `harga_beli_nasabah`, `harga_jual_offtaker`, `berlaku_mulai`, `status` | Menyimpan riwayat harga; harga klaster menimpa harga global. |
| `deposits` *(Pengajuan Setor)* | `id`, `kode_transaksi`, `kode_qr`, `customer_id`, `cluster_id`, `metode_setor`, `alamat_jemput`, `lat_jemput`, `lng_jemput`, `foto_sampah_url`, `pickup_fee`, `status`, `alasan_batal`, `created_at` | `metode_setor`: `pickup` atau `dropoff`. Menyimpan token QR unik untuk verifikasi timbangan. |
| `deposit_items` | `id`, `deposit_id`, `category_id`, `berat_estimasi`, `berat_aktual`, `harga_snapshot`, `subtotal_nilai` | Menyimpan berat estimasi awal, berat aktual hasil timbang digital, dan *snapshot* harga. |
| `transactions` | `id`, `deposit_id`, `customer_id`, `kurir_id`, `cluster_id`, `total_berat`, `nilai_kotor`, `potongan_pickup_fee`, `nilai_bersih_saldo`, `kunci_idempotensi`, `confirmed_at` | Dibuat saat QR dipindai & dikonfirmasi. Memicu **PostgreSQL Trigger** untuk menambah `users.saldo` secara atomik. |
| `transaction_events` | `id`, `deposit_id`, `status_lama`, `status_baru`, `actor_id`, `alasan`, `created_at` | Jejak audit perubahan status, penolakan limbah basah, pembatalan, dan koreksi. |
| `withdrawals` *(Pencairan Saldo)* | `id`, `customer_id`, `metode_tujuan`, `nomor_tujuan`, `nominal`, `status`, `referensi_gateway`, `kunci_idempotensi`, `processed_by`, `created_at`, `completed_at` | Mencatat pengajuan tarik saldo minimal Rp10.000 ke *e-wallet*/bank dan referensi transfer. |
| `log_audit` | `id`, `user_id`, `aksi`, `entitas`, `entitas_id`, `nilai_sebelum`, `nilai_sesudah`, `created_at` | Rekaman audit tidak dapat diubah (*immutable*) untuk seluruh mutasi saldo dan perubahan harga. |
| `content_articles` | `id`, `judul`, `slug`, `konten`, `kategori_edukasi`, `author_id`, `published_at` | Artikel panduan pemilahan dan edukasi lingkungan pada Website publik. |

---

## 11. Integrasi dan Arsitektur Teknologi

```
[ Nasabah / Kurir / Admin ]
           │ (HTTPS / TLS — Mobile & Desktop Browser)
           ▼
┌──────────────────────────────────────────────────────────┐
│  Front-End: Next.js (App Router, TypeScript, Tailwind)   │
│  • Progressive Web App (PWA) & Website Edukasi Publik    │
│  • Role-Based UI (Nasabah | Kurir | Admin) + QR Scanner  │
└──────────────────────────┬───────────────────────────────┘
                           │ REST API (JSON + JWT Auth)
                           ▼
┌──────────────────────────────────────────────────────────┐
│  Back-End: NestJS (Modular TypeScript Architecture)      │
│  • Auth & RBAC Guard   • Deposit & Pricing Service       │
│  • QR Verification     • Wallet & Withdrawal Service     │
└──────┬───────────────────┼───────────────────────┬───────┘
       │                   │                       │
       ▼                   ▼                       ▼
┌─────────────┐   ┌──────────────────┐   ┌─────────────────┐
│ PostgreSQL  │   │ Google Maps /    │   │ Payment Gateway │
│ + Prisma    │   │ Live Location    │   │ Disbursement    │
│ + Trigger   │   │ API (GPS & Rute) │   │ API (E-Wallet)  │
└─────────────┘   └──────────────────┘   └─────────────────┘
```

| Komponen Teknologi | Spesifikasi & Tanggung Jawab |
| --- | --- |
| **Front-End (PWA & Web)** | **Next.js (TypeScript + Tailwind CSS)** — Antarmuka *mobile-first* yang dapat diinstal sebagai PWA lintas Android/iOS tanpa Google Play/App Store, sekaligus menyajikan laman edukasi publik. |
| **Back-End API** | **NestJS (Node.js / TypeScript)** — Menangani autentikasi JWT, *RBAC Guard*, validasi jarak *geofencing*, verifikasi token QR Code, perhitungan harga *snapshot*, dan orkestrasi transaksi. |
| **Database & Trigger** | **PostgreSQL + Prisma ORM** — Penyimpanan relasional transaksional (**ACID**) dengan **PostgreSQL Trigger** otomatis untuk mengkreditkan saldo nasabah segera setelah transaksi terkonfirmasi. |
| **Live Location API** | **Google Maps API** — Penentuan pin lokasi GPS akurat di gang-gang kos Cikutra, perhitungan radius klaster ≤ 3 km, dan pemantauan kurir. |
| **Disbursement API** | **Payment Gateway (Midtrans / Xendit Disbursement)** — Simulasi semi-manual (*same-day*) pada fase MVP pilot dan integrasi otomatis (< 5 menit) ke GoPay, OVO, DANA, dan ShopeePay pada Fase 2. |

---

## 12. Model Bisnis (Dual-Revenue & Unit Economics)

Eco Trade beroperasi sebagai **perusahaan pengelola daur ulang berbasis teknologi (*tech-enabled waste management*)** dengan aplikasi PWA gratis (Rp0) untuk menarik pasokan sampah terpilah dan memperoleh pendapatan dari dua aliran utama:

### 12.1 Dual-Revenue Model (Simulasi 1 Transaksi Rata-Rata = 5 Kg)

1. **Aliran Pendapatan 1 — Margin Jual-Beli Komoditas (B2B Off-Taker):**
   - Harga beli sampah kering terpilah dari nasabah: rata-rata **Rp3.000 / kg** (5 kg = **Rp15.000** masuk saldo nasabah).
   - Harga jual konsolidasi dari *sorting hub* ke pengepul besar/pabrik daur ulang (*off-taker*): rata-rata **Rp5.000 / kg** (5 kg = **Rp25.000**).
   - **Margin Kotor Komoditas:** **Rp2.000 / kg** atau **Rp10.000 / transaksi**.
2. **Aliran Pendapatan 2 — Pickup Service Fee (B2C Logistik):**
   - Biaya layanan penjemputan dikenakan kepada nasabah sebesar **Rp5.000–Rp10.000 / transaksi** (rata-rata **Rp7.500 / transaksi**).
   - Biaya insentif kurir lokal & BBM dalam radius ≤ 3 km: **Rp5.000 / transaksi**.
   - **Surplus Bersih Logistik:** **+Rp2.500 / transaksi** (rasio cakupan biaya kurir **150%**).

### 12.2 Ringkasan Unit Economics & Proyeksi Keuangan

- **Kontribusi Margin Kotor per Transaksi (5 kg):** **Rp12.500 / transaksi** (`Rp10.000 margin komoditas + Rp2.500 surplus logistik`) dengan **Gross Profit Margin 53,8%**.
- **Biaya Tetap Operasional Klaster Pilot:** **Rp650.000 / bulan** (sewa *sorting hub* mikro Rp400.000/bln, pemeliharaan server/IT Rp150.000/bln, dan retensi/pemasaran Rp100.000/bln).
- **Titik Impas Operasional (BEP):** **52 transaksi / bulan** atau **260 kg sampah / bulan** — terbukti terlampaui sejak **Bulan ke-2** operasional.
- **Efisiensi Akuisisi (CAC):** **Rp6.250 / user baru** pada uji pasar awal (tertutup **200%** oleh kontribusi margin kotor Rp12.500 pada transaksi pertama) dan ditargetkan turun ke **≤ Rp5.000 / user** melalui program *referral* dua sisi Rp2.500.

---

## 13. UI/UX dan Prinsip Desain

- **Mobile-First & One-Page Checkout:** Dirancang ergonomis untuk layar *smartphone* mahasiswa kos sehingga proses cek harga hingga pesan penjemputan selesai dalam < 60 detik.
- **Pemisahan Jelas Estimasi vs. Nilai Final:** Layar konfirmasi pemesanan secara eksplisit memberi label *"Estimasi Awal"* pada perhitungan nasabah dan *"Nilai Final Terverifikasi QR"* setelah penimbangan digital petugas.
- **Pencegahan Error Kualitas Sampah:** Menampilkan panduan visual pemilahan sampah kering dan *checklist* wajib sebelum tombol pemesanan aktif.
- **Palet Warna & Identitas Visual:** Menggunakan nuansa hijau lingkungan (`#14532D` / `#15803D`) yang dipadukan aksen emas/oranye (`#D97706`) dan latar terang bersih untuk menonjolkan kesegaran, transparansi finansial, dan kemudahan baca.

### 13.1 Daftar Halaman Utama Aplikasi

| Modul / Peran | Daftar Halaman Utama (`Design-EcoTrade`) |
| --- | --- |
| **PWA — Nasabah** | Splash/Onboarding, Login, Register, Lupa Password, Dashboard Saldo & Eco-Impact, Katalog Harga & Kalkulator Estimasi, Form Setor (Pickup/Drop-Off + Checklist Foto), Live Tracking Kurir, Layar QR Code Transaksi, Dompet & Tarik Saldo E-Wallet, Riwayat & Bukti Digital, Profil. |
| **PWA — Kurir/Petugas** | Login Petugas, Dashboard Tugas Klaster, Daftar Order Masuk, Detail Order & Navigasi GPS, Form Pemeriksaan Sampah (Terima / Tolak Beralasan), Input Timbangan Digital & Scanner QR Code, Riwayat Penjemputan. |
| **PWA — Admin** | Login Admin, Dashboard Ringkasan Klaster & Keuangan, Manajemen Klaster/*Sorting Hub*, Manajemen Akun & Kurir, Manajemen Kategori & Katalog Harga, Antrean Verifikasi Pencairan Saldo, Koreksi Transaksi & Audit Log, Rekap Stok *Off-Taker*, Manajemen Artikel Edukasi. |
| **Website Publik** | Beranda (Landing Page), Cara Kerja Eco Trade, Katalog Harga & Area Layanan, Edukasi Pemilahan Sampah, Tentang Kami & Kontak. |

---

## 14. Prioritas Product Backlog (Metode MoSCoW)

Selaras dengan perancangan MVP pada Tugas 6 dan evaluasi uji pasar Tugas 8:

| Kategori MoSCoW | Daftar Fitur Backlog | Justifikasi Bisnis & Teknis |
| --- | --- | --- |
| **Must Have** *(Wajib di MVP)* | Autentikasi & RBAC; Katalog Jenis & Harga Real-Time; Form Pengajuan Setor (*On-Demand Pickup* & *Drop-Off*); Pemeriksaan & Penolakan Sampah Beralasan; Input Timbangan Digital & Scan QR Code; Kalkulasi & Kredit Saldo Atomik (*PostgreSQL Trigger*); Pencairan Saldo E-Wallet (min. Rp10.000); Riwayat & Bukti Transaksi; Pembatalan/Koreksi Beralasan; Manajemen Master Data Admin. | Menjamin seluruh siklus transaksi inti berjalan aman, akurat, anti-curang, dan menghasilkan arus kas dari hari pertama peluncuran. |
| **Should Have** *(Inti Pengalaman User)* | Kalkulator Estimasi Pendapatan; Checklist & Unggah Foto Pemilahan Kering; Pelacakan Status & *Live Location* GPS; Notifikasi Perubahan Status Order; Kode Transaksi Manual (cadangan saat kamera QR terkendala). | Menjawab kekhawatiran pengguna terkait kepastian harga di muka, jadwal kurir, serta menekan penolakan limbah basah dari 7,4% menjadi < 3%. |
| **Could Have** *(Pengembangan Lanjutan)* | Personal *Eco-Impact Tracker*; Program Kolektif *'Jumat Bersih Kos'*; Sistem Loyalitas *Eco-Points* & Katalog *EcoMart*; Pengingat Jadwal Mingguan Otomatis. | Meningkatkan *repeat order* dari 44% menjadi ≥ 55–60% dan memperkuat retensi komunitas kos. |
| **Won't Have Yet** *(Fase Scale-Up)* | *AI Waste Classifier* berbasis *Computer Vision*; *Auto-Dispatch* & Optimasi Rute Multi-Titik Otomatis; *Scheduled Bulk Pickup* B2B & Dasbor ESG Korporasi; Ekspansi Lintas Kota Jawa Barat. | Menghindari kompleksitas teknis dan pembengkakan biaya server pada tahap validasi klaster awal. |

---

## 15. Rencana Implementasi Scrum & Tim

Pengembangan dijalankan menggunakan kerangka kerja **Agile Scrum** dalam siklus sprint terukur dari tahap analisis kebutuhan, perancangan UI/UX Figma (`Design-EcoTrade`), pengembangan *full-stack* (Next.js + NestJS + PostgreSQL), hingga pengujian *end-to-end* dan uji coba lapangan di klaster Universitas Widyatama–Cikutra.

### 15.1 Susunan Tim & Pembagian Peran (Kelompok Eco Trade)

| No | Nama Lengkap Anggota | NIM | Peran dalam Proyek & Pengembangan Sistem |
| --- | --- | --- | --- |
| 1 | **Aden Arya Dimas Fauzan** | `251111016` | **Developer / CTO** — Arsitektur Next.js PWA, REST API NestJS, skema database PostgreSQL + Trigger, integrasi QR & API eksternal, serta *deployment*. |
| 2 | **Gadiza Ratu Rhamadhany** | `251111021` | **System Analyst / Finance Lead** — Analisis kebutuhan bisnis, aturan pencairan saldo & *unit economics*, perancangan ERD/data, serta pengujian akurasi finansial. |
| 3 | **Muhammad Rifandi** | `251111002` | **System Analyst / Marketing Lead** — Pemetaan proses bisnis (BPMN/Use Case), validasi pengguna, spesifikasi kanal O2O, dan pengujian *acceptance criteria*. |
| 4 | **Satria Alifa Adrias** | `251111007` | **Project Manager / Ops Lead** — Koordinasi Scrum & backlog, manajemen *sorting hub* mikro, SOP pemeriksaan/penimbangan kurir, serta mitigasi risiko operasional. |
| 5 | **Zhafrannajib Dzahabi Sya'ban** | `251111005` | **UI/UX Designer / Product Lead** — Perancangan *user flow*, *wireframe*, *design system*, *prototype* interaktif Figma (`Design-EcoTrade`), serta evaluasi *usability*. |

### 15.2 Definition of Done (DoD)

1. Seluruh *Acceptance Criteria* pada fitur terpenuhi dan telah diverifikasi.
2. Validasi keamanan (*RBAC*, kepemilikan data, dan *idempotensi*) lulus uji di sisi *server* NestJS.
3. Perhitungan saldo dan pencatatan audit terbukti akurat pada database PostgreSQL.
4. Antarmuka responsif dan telah diuji pada peramban *mobile* Android/iOS tanpa *bug* kritis.

---

## 16. Pengujian dan Acceptance Criteria

| ID Uji | Skenario Pengujian Inti | Kriteria Penerimaan (Acceptance Criteria) |
| --- | --- | --- |
| **TC-01** | Nasabah mendaftar, login, dan mengatur titik GPS kos. | Akun aktif dapat masuk; titik koordinat tersimpan dan divalidasi berada dalam radius ≤ 3 km klaster. |
| **TC-02** | Nasabah mengajukan *On-Demand Pickup* < 5 kg. | Sistem menolak pengajuan *pickup* di bawah 5 kg dan menyarankan opsi *Drop-Off* atau setor kolektif kos. |
| **TC-03** | Nasabah tidak mencentang *checklist* sampah kering. | Tombol konfirmasi pesanan tetap nonaktif hingga *checklist* dan foto bukti sampah kering dilengkapi. |
| **TC-04** | Petugas menolak sampah karena tercampur limbah basah. | Status order berubah menjadi `Dibatalkan`; alasan penolakan, ID petugas, dan waktu tercatat di `transaction_events`. |
| **TC-05** | Petugas menginput berat aktual & memindai QR Code nasabah. | **PostgreSQL Trigger** menghitung nilai bersih sesuai `harga_snapshot`, menambah saldo nasabah 1 kali, dan menyimpan bukti digital. |
| **TC-06** | Pemindaian QR diulang saat jaringan tidak stabil (*retry*). | Sistem mengenali `kunci_idempotensi` sehingga saldo nasabah tidak bertambah dua kali. |
| **TC-07** | Admin memperbarui harga per kg setelah transaksi lama selesai. | Nilai transaksi lama tetap terkunci sesuai `harga_snapshot` saat transaksi dikonfirmasi. |
| **TC-08** | Nasabah mengajukan pencairan saldo Rp15.000 ke DANA/GoPay. | Validasi minimal Rp10.000 lulus; saldo berkurang Rp15.000 secara atomik; status penarikan tercatat di `withdrawals` dan `log_audit`. |
| **TC-09** | Nasabah mencoba mengakses transaksi milik nasabah lain. | API NestJS menolak permintaan dengan status `403 Forbidden`. |
| **TC-10** | Petugas klaster A mencoba memproses order milik klaster B. | API NestJS menolak akses berdasarkan validasi `cluster_staff`. |

---

## 17. Risiko Operasional, Mitigasi, dan BCP

Selaras dengan analisis risiko 5×5 pada Tugas 11 (8 kategori risiko) dan posisi strategis **Kuadran I SWOT: Growth (`X = +1,50 ; Y = +1,13`)**:

| Kode & Risiko | Tingkat | Strategi Mitigasi Sistem & Operasional |
| --- | --- | --- |
| **R-04: Kontaminasi Sampah Basah** *(7,4% di uji pasar)* | Critical (16) | Kewajiban *checklist* pemilahan kering + unggah foto di PWA sebelum *checkout*, serta hak tolak transparan oleh petugas di lokasi. |
| **R-01: Penurunan Repeat Order Pasca-Promo** | Critical (16) | Menghentikan promo tunai tanpa syarat; menerapkan *referral* dua sisi Rp2.500 berbasis transaksi selesai (min. 3 kg) & promo *'Jumat Bersih Kos'*. |
| **R-02: Fluktuasi Harga Off-Taker & Likuiditas** | High (15) | Katalog harga dinamis mingguan di dashboard Admin, kontrak minimal 2 *off-taker* cadangan, dan cadangan kas likuid 20% dari modal kerja. |
| **R-03: Gangguan Server PWA / Error QR** | High (15) | Transaksi atomik + *PostgreSQL Trigger*, opsi input kode transaksi manual saat sinyal lemah, serta *automated daily backup*. |
| **R-07: Keamanan Data & Manipulasi QR** | High (10) | Enkripsi HTTPS/TLS, *RBAC* ketat, *single-use signed QR token* berbatas waktu, dan `log_audit` untuk seluruh penarikan saldo. |
| **R-05: Kekosongan Kurir Saat Pekan Ujian** | Medium (9) | Rekrutmen *pool* kurir paruh waktu non-mahasiswa di sekitar klaster dan penjadwalan *batch pickup* akhir pekan. |

**Protokol Business Continuity Plan (BCP — RTO ≤ 24 Jam):**
- Jika terjadi *downtime* server PWA > 30 menit, pemesanan dialihkan sementara ke formulir darurat **WhatsApp Business** dengan pencatatan *offline* ber-ID unik, dan data disinkronkan kembali maksimal 12 jam setelah pemulihan database.
- Jika kas likuid pencairan turun di bawah Rp500.000, stok sampah kering di *sorting hub* langsung dijual ke *off-taker* utama hari itu juga dan pencairan dijadwalkan **H+1 hari kerja**.

---

## 18. Asumsi, Batasan, dan Ketergantungan

### 18.1 Asumsi Operasional

- Operasional awal difokuskan pada klaster mikro hiper-lokal dengan radius layanan **≤ 3 km** dari *sorting hub* agar biaya kurir terjaga pada Rp5.000/transaksi.
- Setiap klaster memiliki minimal **2 mitra pengepul/industri daur ulang (*off-taker*)** yang siap menyerap stok sampah anorganik kering secara mingguan.
- Nasabah memiliki akses ke peramban *smartphone* dan akun *e-wallet* atau rekening bank aktif untuk pencairan dana.

### 18.2 Batasan Sistem (Tahap Awal)

- Pada tahap peluncuran klaster pilot, pencairan dana ke *e-wallet* diproses secara *same-day* semi-manual oleh Admin sebelum beralih ke otomasi penuh *Payment Gateway API* pada Bulan ke-7.
- Jenis material yang diterima dibatasi pada sampah anorganik kering bernilai ekonomi tinggi (Plastik PET, Kardus/Kertas, Kaleng Logam) untuk menjaga kebersihan *sorting hub* di lingkungan permukiman.

### 18.3 Ketergantungan

- Ketersediaan dan akurasi API eksternal (**Google Maps / Live Location API** untuk titik jemput dan **Payment Gateway Disbursement API** untuk transfer otomatis).
- Ketersediaan ruang *sorting hub* mikro yang memenuhi ketentuan kebersihan dan izin lingkungan RT/RW setempat.

---

## 19. Peta Jalan Pengembangan (Product & Business Roadmap 1–3 Tahun)

| Periode & Horizon | Fokus Pengembangan Produk & Teknologi | Target Operasional & Bisnis |
| --- | --- | --- |
| **Tahun 1 (Bulan 1–6 & 7–12)** *Short-Term: Validasi & BEP* | Peluncuran penuh PWA Next.js + NestJS + PostgreSQL Trigger; stabilisasi katalog harga, *checklist* foto pemilahan kering, dan verifikasi timbangan QR Code. | **1 Klaster Pilot** (Widyatama–Cikutra); **100 nasabah aktif**; **1.200 transaksi** (**6.000 kg/thn**); **BEP di Bulan ke-2**; Revenue Rp39,0 jt; Net Profit +Rp6,45 jt. |
| **Tahun 2 (Bulan 13–24)** *Medium-Term: Otomasi & Replikasi* | Integrasi penuh *Payment Gateway API* (pencairan < 5 menit), *Smart Route Optimization*, serta peluncuran **Eco-Points & Katalog EcoMart**. | **3 Klaster Kampus Bandung** (Cikutra, Dipatiukur, Tamansari); **250 nasabah aktif**; **3.000 transaksi** (**15.000 kg/thn**); Revenue Rp97,5 jt; Net Profit +Rp15,0 jt. |
| **Tahun 3 (Bulan 25–36)** *Long-Term: AI & Ekosistem ESG* | Implementasi **AI Waste Classifier** (*Computer Vision*), fitur *B2B Scheduled Bulk Pickup*, serta dasbor laporan dampak ESG/DLH. | **5 Klaster Bandung Raya** (+ Sekeloa & Bojongsoang); **500 nasabah aktif**; **6.000 transaksi** (**30.000 kg/thn**); Revenue Rp195,0 jt; Net Profit +Rp37,5 jt (**ROI 3 Thn: 293,0%**). |

---

## 20. Glosarium dan Referensi

| Istilah | Definisi |
| --- | --- |
| **On-Demand Pickup** | Layanan penjemputan sampah anorganik kering terpilah langsung ke depan kamar kos atau rumah sesuai jadwal yang dipesan nasabah melalui aplikasi. |
| **Sorting Hub Mikro** | Titik pengumpulan dan penyortiran lanjutan berskala kecil di pusat klaster (radius ≤ 3 km) sebelum sampah dijual terkonsolidasi ke *off-taker*. |
| **Off-Taker** | Mitra pengepul besar atau pabrik pengolahan daur ulang yang membeli stok sampah anorganik kering dari Eco Trade secara rutin. |
| **Snapshot Harga** | Salinan harga beli per kg yang terkunci pada saat transaksi dikonfirmasi sehingga perubahan harga di masa depan tidak memengaruhi transaksi lama. |
| **Idempotent** | Sifat pemrosesan transaksi yang menjamin pemindaian QR atau pengiriman ulang permintaan akibat gangguan jaringan tidak akan menggandakan saldo nasabah. |
| **PWA (Progressive Web App)** | Aplikasi web modern yang dapat diakses melalui browser seluler maupun dipasang di layar utama ponsel tanpa unduhan file berukuran besar. |

### Referensi

- Damanhuri, E., & Padmi, T. (2010). *Diktat Kuliah TL-3104: Pengelolaan Sampah*. Program Studi Teknik Lingkungan, Institut Teknologi Bandung.
- Kementerian Lingkungan Hidup Republik Indonesia. (2012). *Peraturan Menteri Negara Lingkungan Hidup Nomor 13 Tahun 2012 tentang Pedoman Pelaksanaan Reduce, Reuse, dan Recycle Melalui Bank Sampah*.
- Republik Indonesia. (2008). *Undang-Undang Nomor 18 Tahun 2008 tentang Pengelolaan Sampah*.
- Kelompok Eco Trade. (2026). *Laporan Final Technopreneurship Business Project (Tugas 13): Proyek Eco Trade*. Program Studi Sistem Informasi, Fakultas Teknik, Universitas Widyatama.

---

## Lampiran A. Log Keputusan Proyek (Updated v2.0)

| ID | Keputusan / Isu | Keputusan Final (Selaras Tugas 13) | Status |
| --- | --- | --- | --- |
| **D-01** | Metode penyetoran pada MVP | **Hybrid masuk MVP:** *On-Demand Pickup* mikro-kos (mulai 5 kg, tarif Rp5.000–Rp10.000) + opsi *Drop-Off* mandiri (Rp0). | **Diperbarui v2.0** |
| **D-02** | Arsitektur Backend & Database | **PostgreSQL + REST API NestJS + Prisma + PostgreSQL Trigger** untuk kalkulasi dan pengkreditan saldo otomatis. | **Disetujui** |
| **D-03** | Struktur Aplikasi & Hak Akses | **Satu aplikasi web PWA (Next.js) berbasis role** (Nasabah, Kurir/Petugas, Admin) dengan validasi *RBAC* di server. | **Disetujui** |
| **D-04** | Prioritas & Snapshot Harga | **Harga klaster menimpa harga global**; setiap item transaksi menyimpan `harga_snapshot`. | **Disetujui** |
| **D-05** | Penolakan Sampah & Pembatalan | **Masuk MVP:** petugas berhak menolak sampah basah/kotor; pembatalan/koreksi wajib disertai alasan dan tercatat di `transaction_events` & `log_audit`. | **Disetujui** |
| **D-06** | Tim Pengembang & Pembagian Peran | Dikerjakan oleh **5 anggota Kelompok Eco Trade** (Aden, Gadiza, Muhammad Rifandi, Satria, dan Zhafrannajib) sesuai keahlian masing-masing. | **Diperbarui v2.0** |
| **D-07** | Saldo Digital & Pencairan Dana | Saldo nasabah merupakan **nilai rupiah yang dapat dicairkan** ke *e-wallet* (GoPay, OVO, DANA, ShopeePay) atau bank dengan minimal penarikan **Rp10.000**. | **Diperbarui v2.0** |