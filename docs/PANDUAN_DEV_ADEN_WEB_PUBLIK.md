# Panduan Developer Aden — Web Publik

Dokumen acuan singkat untuk Aden (developer web publik). Fokus: halaman publik di `fe-bsd`, tanpa mengubah alur transaksi nasabah/petugas/admin kecuali diminta.

## 1. Ruang lingkup

- **Fokus utama:** `fe-bsd/src/app/(public)/` — website publik BSD.
- **Boleh sentuh bila perlu:** komponen publik/shared yang dipakai halaman publik, aset publik, copy/SEO halaman publik, dan docs terkait.
- **Jangan sentuh tanpa task jelas:** `be-bsd/`, route `(auth)`, `nasabah/`, `petugas/`, `admin/`, logika transaksi/saldo/harga, atau aturan bisnis kritis di `AGENTS.md`.
- **Aturan bisnis tetap berlaku:** nilai transaksi dihitung di server; data harga/lokasi simulasi harus diberi label jelas; UI/pesan pengguna Bahasa Indonesia; kode/commit Inggris.

## 2. Status halaman publik saat ini

Route yang sudah ada di `fe-bsd/src/app/(public)/`:

| Route | File | Status |
|---|---|---|
| `/` | `page.tsx` | Ada, perlu dicek kesesuaian PRD/UX |
| `/tentang` | `tentang/page.tsx` | Ada |
| `/cara-kerja` | `cara-kerja/page.tsx` | Ada |
| `/artikel` | `artikel/page.tsx` | Ada |
| `/kontak` | `kontak/page.tsx` | Ada |
| `/design-system` | `design-system/page.tsx` | Ada (referensi internal, bukan target publik utama) |

## 3. Task backlog yang relevan

Cek detail di `docs/BACKLOG..md` sebelum mulai:

| Task | Isi | Prasyarat | Catatan |
|---|---|---|---|
| BSD-19 | Wireframe website publik | BSD-13 | Semua halaman publik PRD 13.1 tergambar |
| BSD-20 | Usability test prototype | BSD-18, BSD-19 | Temuan prioritas dicatat |
| BSD-74 | API dan CMS sederhana artikel | BSD-21, BSD-39 | Butuh koordinasi BE; jangan mulai sendiri tanpa alignment |
| BSD-75 | Halaman publik: Beranda, Tentang, Cara Kerja, Kontak | BSD-19 | Scope FE publik |
| BSD-76 | Halaman informasi Bank Sampah dan edukasi | BSD-74, BSD-44 | Konten artikel/edukasi |
| BSD-77 | SEO dasar | BSD-75 | Metadata, sitemap, robots, struktur heading |

Konfirmasi ke PM/Zhafran task mana yang jadi prioritas Aden dan ID task yang dipakai di branch/commit.

## 4. Setup cepat

```bash
git clone https://github.com/zhafrannajib31-cmyk/bank-sampah-digital.git
cd bank-sampah-digital
git fetch origin
git checkout dev   # atau branch dasar yang disepakati tim
git pull origin dev

cd fe-bsd
npm install
cp .env.example .env.local
# isi NEXT_PUBLIC_API_URL kalau perlu konek API; untuk kerja UI publik statis bisa kosong dulu
npm run dev
```

FE jalan di `http://localhost:3000`.

## 5. Alur kerja Git

```bash
git checkout dev
git pull origin dev
git checkout -b feature/BSD-xx-web-publik-singkat

# kerja, lalu cek
cd fe-bsd
npm run lint
npm run build

# commit
git add <file-yang-relevan>
git commit -m "feat(fe): short description [BSD-xx]"
git push -u origin feature/BSD-xx-web-publik-singkat
```

Aturan:
- Satu sesi/PR idealnya satu task BSD-xx.
- Jangan `git push --force` ke branch bersama.
- Jangan commit `.env`, rahasia, atau file build/runtime.
- Jangan tambah dependency baru tanpa konfirmasi.

## 6. Dokumen yang wajib dibaca

Baca hanya yang relevan dengan task:

1. `AGENTS.md` — aturan repo.
2. `fe-bsd/AGENTS.md` — aturan frontend.
3. `docs/PRD_Bank_Sampah_Digital_v1.1.md` — kebutuhan produk, terutama bagian website publik.
4. `docs/FE_IMPLEMENTATION_SPEC.md` — spesifikasi implementasi FE.
5. `docs/DESIGN_SYSTEM.md` — token/komponen/gaya.
6. `docs/USER_FLOW.md` — alur pengguna.
7. `docs/BACKLOG..md` — status dan kriteria selesai task.

## 7. Checklist sebelum PR

- [ ] Perubahan hanya mencakup scope task.
- [ ] UI/pesan pengguna Bahasa Indonesia; kode/commit Inggris.
- [ ] Responsif mobile + desktop.
- [ ] Tidak ada rahasia/env di commit.
- [ ] `npm run lint` lulus.
- [ ] `npm run build` lulus.
- [ ] Screenshot sebelum/sesudah untuk perubahan UI.
- [ ] Catat batasan/hal yang belum diuji di deskripsi PR.

## 8. Koordinasi

- Butuh data/API artikel, form kontak, atau konten dinamis: koordinasi dengan Zhafran sebelum asumsi kontrak API.
- Menemukan bug di luar scope web publik: catat sebagai issue/task, jangan refactor diam-diam.
- Jika ada perubahan desain: rujuk Figma/design system, jangan improvisasi gaya baru tanpa alasan.
