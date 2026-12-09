# Panduan staging di home server (Windows)

**Status:** konfigurasi siap, belum diverifikasi di laptop home server. BSD-88 baru boleh dicentang setelah langkah 1–4 berhasil dijalankan di sana dan hasilnya dicatat.

## Prasyarat

- Node.js 22 + npm (samakan dengan workflow CI).
- PostgreSQL 16 portable di `_runtime\pg-bsd` (sudah ada di repo ini; tidak di-commit).
- `cloudflared` bila aplikasi perlu diakses dari luar rumah.
- Laptop home server **tidak** boleh membuka port Hermes agent ke internet; hanya port layanan BSD yang ditunnel.

## 1. Siapkan environment (rahasia tidak masuk repo)

```powershell
Copy-Item deploy/.env.staging.example deploy/.env.staging
```

Isi `deploy/.env.staging` dengan nilai asli: kata sandi Postgres, `JWT_SECRET`, domain publik FE/BE, dan (opsional) kredensial Observe. `deploy/.env.staging` sudah diabaikan Git; jangan pernah commit atau tempel nilainya di dokumen.

Login Google (BSD-119) hanya aktif bila `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, dan `GOOGLE_REDIRECT_URI` diisi. Daftarkan `GOOGLE_REDIRECT_URI` (mis. `https://bsd-api.NAMA_DOMAIN.example/auth/google/callback`) sebagai **Authorized redirect URI** di Google Cloud Console.

`NEXT_PUBLIC_API_URL` tertanam di bundle FE saat build — ubah nilainya **sebelum** menjalankan skrip, lalu biarkan skrip membangun ulang FE.

## 2. Nyalakan PostgreSQL

```powershell
& 'C:\Projects\Bank-Sampah-Digital\_runtime\pg-bsd\pgsql\bin\pg_ctl.exe' -D 'C:\Projects\Bank-Sampah-Digital\_runtime\pg-bsd\data' -l 'C:\Projects\Bank-Sampah-Digital\_runtime\pg-bsd\data\server.log' start
```

## 3. Validasi lalu jalankan staging

```powershell
cd C:\Projects\Bank-Sampah-Digital
powershell -ExecutionPolicy Bypass -File deploy/start-staging.ps1 -ValidateOnly
powershell -ExecutionPolicy Bypass -File deploy/start-staging.ps1
```

Skrip membaca `deploy/.env.staging`, menjalankan `prisma generate` + `prisma migrate deploy`, membangun BE dan FE, lalu menyalakan BE di port 3001 dan FE di port 3000.

## 4. Verifikasi

```powershell
Invoke-RestMethod http://localhost:3001/health
Invoke-WebRequest http://localhost:3000
```

Keduanya harus sukses. Catat outputnya ke `docs/CATATAN PENGERJAAN – Bank Sampah Digital.md` sebelum mencentang BSD-88.

## 5. Akses publik lewat Cloudflare Tunnel

Buat dua public hostname, misalnya:

| Hostname publik | Layanan lokal |
| --- | --- |
| `bsd-fe.NAMA_DOMAIN.example` | `http://localhost:3000` |
| `bsd-api.NAMA_DOMAIN.example` | `http://localhost:3001` |

Nilai keduanya harus sama dengan `NEXT_PUBLIC_API_URL` dan `CORS_ORIGINS` di `deploy/.env.staging`. FE memanggil API langsung dari browser, jadi BE wajib ikut terekspos — bukan hanya FE.

## Batasan yang belum terselesaikan

- Belum ada auto-start saat laptop reboot, auto-restart bila proses mati, atau healthcheck berkelanjutan.
- TLS berakhir di tunnel; localhost masih HTTP.
- Backup/restore terjadwal masih menjadi BSD-89.
- Data harga/lokasi dan pencairan e-wallet tetap berlabel **simulasi**.
- Kredensial Observe masih kosong di contoh; tanpa itu log tidak terkumpul di dashboard (lihat BSD-90).
