// BSD-25 & Penyelarasan BMC — seed data simulasi pilot Cikutra / Universitas Widyatama.
// Semua data unit, harga, stok, penjualan, dan akun uji di file ini FIKTIF (simulasi).
// Jalankan: npx prisma db seed (butuh DATABASE_URL yang hidup dan migrasi sudah diterapkan).
import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env["DATABASE_URL"] });
const prisma = new PrismaClient({ adapter });

// Password simulasi hanya untuk admin. Akun nasabah/petugas simulasi tidak diberi password publik.
const ADMIN_PASSWORD = "Simulasi123!";

function hashPassword(password: string, salt: string): string {
  return `scrypt${salt}${scryptSync(password, salt, 64).toString("hex")}`;
}

function randomPasswordHash(): string {
  return hashPassword(randomBytes(24).toString("hex"), randomBytes(8).toString("hex"));
}

const UNITS = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "BSDU Simulasi Cikutra – Widyatama",
    address: "Jl. Cikutra No. 204A, Area Kampus Universitas Widyatama, Bandung (data simulasi)",
    latitude: "-6.898120",
    longitude: "107.643520",
    operatingHours: { mon: "08:00-17:00", wed: "08:00-17:00", fri: "08:00-17:00", sat: "08:00-14:00" },
  },
  {
    id: "11111111-1111-4111-8111-111111111112",
    name: "BSDU Simulasi Kosan Cikutra Barat",
    address: "Jl. Cikutra Barat No. 12, Sekitar Kosan Mahasiswa, Bandung (data simulasi)",
    latitude: "-6.895400",
    longitude: "107.638900",
    operatingHours: { tue: "09:00-17:00", thu: "09:00-17:00", sat: "09:00-13:00" },
  },
];

const CATEGORIES = [
  { id: "22222222-2222-4222-8222-222222222221", name: "Plastik PET", description: "Botol plastik bening & kemasan minuman (simulasi)" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Kertas & Kardus", description: "Kardus paket belanja daring & kertas HVS (simulasi)" },
  { id: "22222222-2222-4222-8222-222222222223", name: "Kaleng & Logam", description: "Kaleng minuman aluminium & logam bersih (simulasi)" },
  { id: "22222222-2222-4222-8222-222222222224", name: "Botol Kaca", description: "Botol kaca utuh & bersih (simulasi)" },
];

// Harga global (unit_id NULL) rata-rata Rp3.000/kg sesuai asumsi BMC + override per unit. Nilai fiktif.
const PRICES = [
  { id: "33333333-3333-4333-8333-333333333331", categoryId: CATEGORIES[0].id, pricePerKg: "3000.00" },
  { id: "33333333-3333-4333-8333-333333333332", categoryId: CATEGORIES[1].id, pricePerKg: "2500.00" },
  { id: "33333333-3333-4333-8333-333333333333", categoryId: CATEGORIES[2].id, pricePerKg: "5500.00" },
  { id: "33333333-3333-4333-8333-333333333334", categoryId: CATEGORIES[3].id, pricePerKg: "1000.00" },
  { id: "33333333-3333-4333-8333-333333333335", categoryId: CATEGORIES[0].id, pricePerKg: "3500.00", unitId: UNITS[0].id },
];

const ACCOUNTS = [
  {
    id: "44444444-4444-4444-8444-444444444441",
    name: "Admin Simulasi BSD",
    email: "admin@contoh.test",
    role: "admin" as const,
    salt: "seed-admin",
    referralCode: "BSDADMIN",
    units: [],
  },
  {
    id: "44444444-4444-4444-8444-444444444442",
    name: "Petugas & Kurir Simulasi Cikutra",
    email: "petugas.cibeunying@contoh.test",
    role: "petugas" as const,
    salt: "seed-petugas-1",
    referralCode: "BSDKURIR1",
    units: [UNITS[0].id],
  },
  {
    id: "44444444-4444-4444-8444-444444444443",
    name: "Petugas & Kurir Simulasi Cikutra Barat",
    email: "petugas.sukajadi@contoh.test",
    role: "petugas" as const,
    salt: "seed-petugas-2",
    referralCode: "BSDKURIR2",
    units: [UNITS[1].id],
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    name: "Nasabah Simulasi Mahasiswa",
    email: "nasabah@contoh.test",
    role: "nasabah" as const,
    salt: "seed-nasabah",
    referralCode: "WIDYATAMA1",
    units: [],
  },
];

const ARTICLES = [
  {
    id: "55555555-5555-4555-8555-555555555551",
    title: "Panduan Pilah Botol Plastik & Kardus dari Kosan",
    slug: "panduan-pilah-botol-plastik-dan-kardus-dari-kosan",
    body: "Kosongkan sisa cairan pada botol PET, lepas tutup dan label bila memungkinkan, lalu pipihkan agar menghemat ruang penyimpanan di kosan. Untuk kardus paket belanja daring, lipat rata dan hindari terkena air sebelum jadwal penjemputan kurir.",
  },
  {
    id: "55555555-5555-4555-8555-555555555552",
    title: "Cara Kerja On-Demand Pickup & Verifikasi QR Bank Sampah Digital",
    slug: "cara-kerja-on-demand-pickup-dan-verifikasi-qr",
    body: "Pilih jenis sampah dan perkiraan berat di aplikasi untuk melihat estimasi pendapatan, tentukan lokasi jemput kos/rumah serta jadwal kurir, pantau status kurir secara langsung, lalu verifikasi hasil timbang digital melalui QR Code transaksi sebelum saldo masuk ke dompet aplikasi.",
  },
  {
    id: "55555555-5555-4555-8555-555555555553",
    title: "Tips Mengoptimalkan Ongkos Jemput agar Setoran Lebih Untung",
    slug: "tips-mengoptimalkan-ongkos-jemput",
    body: "Kumpulkan sampah terpilah minimal 5 kg atau gabungkan bersama penghuni kos lain dalam satu titik penjemputan agar ongkos layanan jemput (Rp5.000–Rp10.000) terasa ringan dan nilai bersih setoran maksimal.",
  },
];

async function main() {
  for (const unit of UNITS) {
    await prisma.bankSampahUnit.upsert({
      where: { id: unit.id },
      create: {
        ...unit,
        contactPhone: "0800000000",
        serviceStatus: "open",
        publicationStatus: "published",
        isSimulated: true,
      },
      update: { ...unit, isSimulated: true },
    });
  }

  for (const category of CATEGORIES) {
    await prisma.wasteCategory.upsert({
      where: { id: category.id },
      create: category,
      update: { name: category.name, description: category.description },
    });
  }

  for (const price of PRICES) {
    const data = {
      categoryId: price.categoryId,
      unitId: price.unitId ?? null,
      pricePerKg: price.pricePerKg,
      effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
      isSimulated: true,
    };
    await prisma.wastePrice.upsert({ where: { id: price.id }, create: { id: price.id, ...data }, update: data });
  }

  for (const account of ACCOUNTS) {
    const data = {
      name: account.name,
      email: account.email,
      role: account.role,
      referralCode: account.referralCode,
      passwordHash:
        account.role === "admin"
          ? hashPassword(ADMIN_PASSWORD, account.salt)
          : randomPasswordHash(),
    };
    await prisma.user.upsert({ where: { id: account.id }, create: { id: account.id, ...data }, update: data });

    for (const unitId of account.units) {
      await prisma.unitStaff.upsert({
        where: { userId_unitId: { userId: account.id, unitId } },
        create: { userId: account.id, unitId },
        update: { status: "active" },
      });
    }
  }

  for (const article of ARTICLES) {
    await prisma.contentArticle.upsert({
      where: { id: article.id },
      create: {
        ...article,
        authorId: ACCOUNTS[0].id,
        status: "published",
        publishedAt: new Date("2026-11-01T00:00:00.000Z"),
      },
      update: {
        title: article.title,
        body: article.body,
        status: "published",
      },
    });
  }

  // Stok awal simulasi sorting hub & contoh penjualan ke off-taker (data simulasi).
  for (const [index, category] of CATEGORIES.entries()) {
    await prisma.sortingHubStock.upsert({
      where: { unitId_categoryId: { unitId: UNITS[0].id, categoryId: category.id } },
      create: {
        unitId: UNITS[0].id,
        categoryId: category.id,
        availableWeight: String((index + 1) * 45),
      },
      update: {},
    });
  }

  await prisma.offtakerSale.upsert({
    where: { id: "66666666-6666-4666-8666-666666666661" },
    create: {
      id: "66666666-6666-4666-8666-666666666661",
      unitId: UNITS[0].id,
      categoryId: CATEGORIES[0].id,
      offtakerName: "Pabrik Daur Ulang Bandung (Simulasi)",
      weightKg: "250.000",
      sellPricePerKg: "5000.00",
      totalRevenue: "1250000.00",
      avgBuyPricePerKg: "3000.00",
      estimatedMargin: "500000.00",
      recordedBy: ACCOUNTS[0].id,
      isSimulated: true,
      notes: "Penjualan batch simulasi bulan pertama",
    },
    update: {},
  });

  console.log(
    `Seed simulasi selesai: ${UNITS.length} unit, ${CATEGORIES.length} kategori, ${PRICES.length} harga, ${ACCOUNTS.length} akun uji, ${ARTICLES.length} artikel (password admin simulasi: ${ADMIN_PASSWORD}).`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
