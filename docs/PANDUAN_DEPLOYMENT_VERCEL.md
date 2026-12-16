# Deploy: FE di Vercel, BE + PostgreSQL di Railway/Render

**Target:** siap untuk testing calon customer (besok). FE di Vercel, BE di Railway/Render, DB PostgreSQL terkelola (Neon/Supabase/Railway).

## Arsitektur

```
HP/browser -> FE (Vercel, Next.js) --/api/*--> BE (Railway/Render, NestJS) -> PostgreSQL
                                          \-> /uploads/* (atau Supabase Storage untuk foto)
```

FE memanggil API lewat origin sendiri (`NEXT_PUBLIC_API_URL=/api`), lalu Next.js meneruskan ke BE (`API_PROXY_URL`).
BE NestJS **tidak** dijalankan di Vercel (butuh proses persisten + PostgreSQL).

## 1. PostgreSQL

1. Buat database PostgreSQL (Neon/Supabase/Railway).
2. Catat `DATABASE_URL`.
3. Migrasi butuh extension `btree_gist` (image PostgreSQL standar sudah ada).

## 2. Storage foto (wajib untuk deploy publik)

Upload foto sampah dipakai di PRD (FR-08). Folder lokal `uploads/` **tidak aman** untuk hosting ephemeral.

1. Buat project Supabase -> Storage -> bucket **public** bernama `deposit-photos`.
2. Isi env BE: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=deposit-photos`.
3. Jika env ini kosong, BE fallback ke folder lokal `uploads/` (hanya untuk dev/server persisten).

## 3. BE (Railway/Render)

1. Deploy dari repo, Root Directory `be-bsd`.
2. Build Command: `npm ci && npx prisma generate && npm run build`
3. Start/Pre-deploy: jalankan `npx prisma migrate deploy` lalu `npm run start:prod` (atau Pre-deploy Command terpisah).
4. Healthcheck: `/health`
5. Variables:

| Variabel | Nilai |
| --- | --- |
| `DATABASE_URL` | dari langkah 1 |
| `JWT_SECRET` | acak >=32 karakter |
| `CORS_ORIGINS` | `https://<fe-vercel>` |
| `FRONTEND_URL` | `https://<fe-vercel>` |
| `NODE_ENV` | `production` |
| `SUPABASE_URL` | URL project Supabase (opsional tapi disarankan) |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key Supabase |
| `SUPABASE_STORAGE_BUCKET` | `deposit-photos` |
| `GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI` | opsional |

Catat URL publik BE, mis. `https://bsd-api.up.railway.app`.

Data awal simulasi (opsional, sekali): jalankan `npx ts-node prisma/seed.ts` dari lokal dengan `DATABASE_URL` mengarah ke DB produksi.

## 4. FE (Vercel)

1. Import repo, Root Directory `fe-bsd`.
2. Environment Variables (Production):

| Variabel | Nilai |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `/api` |
| `API_PROXY_URL` | `https://<url-be-publik>` |

`NEXT_PUBLIC_API_URL` tertanam saat build: ubah nilai = redeploy.

## 5. Verifikasi

```powershell
Invoke-RestMethod https://<fe-vercel>/api/health
Invoke-WebRequest https://<fe-vercel>/login
```

Lalu login `nasabah@contoh.test` / `Simulasi123!` -> harus masuk `/nasabah`.
Uji alur setor: upload foto + checklist + konfirmasi.

Sebelum testing customer: pastikan migrasi sudah terpasang (`prisma migrate deploy`) dan bucket Supabase public.

## Catatan

- Login Google: daftarkan `https://<be>/auth/google/callback` sebagai Authorized redirect URI, isi `FRONTEND_URL` domain Vercel.
- Preview deployment Vercel butuh `FRONTEND_URL`/`CORS_ORIGINS` sesuai domain preview untuk OAuth.
- Akun Vercel Hobby non-komersial; pilot komersial pakai Pro.
- Home server alternatif: `docs/PANDUAN_DEPLOYMENT_HOME_SERVER.md`.
