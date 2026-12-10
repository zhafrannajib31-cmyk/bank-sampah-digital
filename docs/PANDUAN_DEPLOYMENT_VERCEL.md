# Deploy: FE di Vercel, BE + PostgreSQL di Railway

**Status:** konfigurasi repo siap; belum diverifikasi karena butuh akun Vercel/Railway. BSD-88 baru dicentang setelah langkah 1–4 berhasil dan hasilnya dicatat.

## Arsitektur

```
HP/browser → FE (Vercel, Next.js) --/api/*--> BE (Railway, NestJS) → PostgreSQL (Railway)
```

FE memanggil API lewat origin sendiri (`NEXT_PUBLIC_API_URL=/api`), lalu Next.js meneruskan ke BE
(`API_PROXY_URL`). Satu domain publik untuk pengguna, tanpa CORS di browser.

BE NestJS **tidak** dijalankan di Vercel: aplikasi memakai `app.listen` + koneksi PostgreSQL persisten,
sedangkan Vercel menjalankan function per request (cold start, batas durasi).

## 1. PostgreSQL (Railway)

1. Railway → **New Project** → **Database** → **PostgreSQL**.
2. Catat `DATABASE_URL`. Untuk BE di Railway, pakai host internal (`postgres.railway.internal`).
3. Migrasi butuh extension `btree_gist`; image PostgreSQL standar sudah menyediakannya.

## 2. BE (Railway)

1. **New Service** → **Deploy from GitHub repo**, Root Directory `be-bsd`.
2. Build Command: `npm ci && npx prisma generate && npm run build`
   (`generated/prisma` diabaikan Git, jadi `prisma generate` wajib jalan sebelum build).
3. Start Command: `node dist/main`
4. Pre-deploy Command: `npx prisma migrate deploy`
5. Healthcheck Path: `/health`
6. Variables:

| Variabel | Nilai |
| --- | --- |
| `DATABASE_URL` | dari langkah 1 |
| `JWT_SECRET` | acak ≥32 karakter, jangan pakai nilai contoh |
| `CORS_ORIGINS` | `https://<fe-vercel>` (boleh lebih dari satu, pisah koma) |
| `FRONTEND_URL` | `https://<fe-vercel>` |
| `NODE_ENV` | `production` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | opsional (BSD-119) |

Catat URL publik BE, mis. `https://bsd-api-production.up.railway.app`.

Data awal (opsional, data simulasi): jalankan `npx ts-node prisma/seed.ts` sekali dari lokal dengan
`DATABASE_URL` mengarah ke database Railway.

## 3. FE (Vercel)

1. **Add New Project** → import repo ini.
2. **Root Directory**: `fe-bsd` (repo ini monorepo; preset Next.js terdeteksi otomatis).
3. Environment Variables (Production):

| Variabel | Nilai |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `/api` |
| `API_PROXY_URL` | `https://bsd-api-production.up.railway.app` |

`NEXT_PUBLIC_API_URL` tertanam saat build — ubah nilainya berarti **redeploy**, bukan sekadar restart.

## 4. Verifikasi

```powershell
Invoke-RestMethod https://<fe-vercel>/api/health          # {"status":"ok"}
Invoke-WebRequest https://<fe-vercel>/login               # 200
```

Lalu login `nasabah@contoh.test` / `Simulasi123!` → harus masuk ke `/nasabah`. Catat outputnya di
`docs/CATATAN PENGERJAAN` sebelum mencentang BSD-88.

Kalau memakai login Google: daftarkan `https://<be-railway>/auth/google/callback` (domain **BE**) sebagai
Authorized redirect URI, dan isi `FRONTEND_URL` dengan domain Vercel.

## Catatan

- **Preview deployment** Vercel punya domain sendiri. Request API tetap jalan (lewat rewrite), tetapi login
  Google pada preview akan kembali ke `FRONTEND_URL` (domain produksi). Untuk menguji OAuth di preview,
  isi `FRONTEND_URL`/`CORS_ORIGINS` dengan domain preview tersebut.
- Akun Vercel **Hobby** hanya untuk penggunaan non-komersial; untuk pilot komersial pakai Pro.
- Home server tetap bisa dipakai sebagai alternatif: lihat `docs/PANDUAN_DEPLOYMENT_HOME_SERVER.md`.
- Belum termasuk: backup terjadwal (BSD-89), auto-start/healthcheck berkelanjutan, dan data non-simulasi.
