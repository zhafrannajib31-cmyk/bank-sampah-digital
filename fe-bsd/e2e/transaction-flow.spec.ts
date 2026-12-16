import {
  expect,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from "@playwright/test";

/** Akun dari be-bsd/prisma/seed.ts (data simulasi). */
const nasabahAccount = { email: "nasabah@contoh.test", password: "Simulasi123!" };
const petugasAccount = { email: "petugas.cibeunying@contoh.test", password: "Simulasi123!" };
const apiURL = "http://localhost:3001";
const unitId = "11111111-1111-4111-8111-111111111111";
const estimatedWeight = "5";
const actualWeight = "4,5";

type Account = typeof nasabahAccount;

interface Unit {
  id: string;
  name: string;
  publicationStatus: string;
}

interface Category {
  id: string;
  name: string;
  status: string;
}

interface Price {
  categoryId: string;
  unitId: string | null;
  pricePerKg: string;
  status: string;
}

function rupiah(value: number): string {
  return `Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value)}`;
}

/** Data DB lokal bisa berbeda dari seed; ambil unit/kategori/harga aktif dari API. */
async function discover(request: APIRequestContext) {
  const auth = await request.post(`${apiURL}/auth/login`, { data: nasabahAccount });
  expect(auth.ok()).toBeTruthy();
  const { accessToken } = await auth.json();
  const headers = { Authorization: `Bearer ${accessToken}` };

  const [rawUnits, rawCategories, rawPrices] = await Promise.all([
    request.get(`${apiURL}/units`, { headers }),
    request.get(`${apiURL}/waste-categories`, { headers }),
    request.get(`${apiURL}/waste-prices`, { headers }),
  ]);
  expect(rawUnits.ok() && rawCategories.ok() && rawPrices.ok()).toBeTruthy();

  const units: Unit[] = await rawUnits.json();
  const categories: Category[] = await rawCategories.json();
  const rawPriceList: Price[] = await rawPrices.json();
  const prices = rawPriceList.filter((price) => price.status === "active");
  const unit = units.find((candidate) => candidate.id === unitId);
  expect(unit, "Unit simulasi tidak ditemukan").toBeTruthy();

  const resolvePrice = (categoryId: string) =>
    prices.find((price) => price.categoryId === categoryId && price.unitId === unitId) ??
    prices.find((price) => price.categoryId === categoryId && price.unitId === null);
  const category = categories.find(
    (candidate) => candidate.status === "active" && resolvePrice(candidate.id),
  );
  expect(category, "Kategori dengan harga aktif tidak ditemukan").toBeTruthy();

  return {
    unitName: unit!.name,
    categoryName: category!.name,
    pricePerKg: Number(resolvePrice(category!.id)!.pricePerKg),
    accessToken,
  };
}

async function login(context: BrowserContext, account: Account): Promise<Page> {
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Kata Sandi", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  return page;
}

test("alur setoran sampai riwayat transaksi selesai", async ({ browser, request }) => {
  const { unitName, categoryName, pricePerKg, accessToken } = await discover(request);
  const finalValue = rupiah(Number(actualWeight.replace(",", ".")) * pricePerKg);
  const estimatedValue = rupiah(Number(estimatedWeight) * pricePerKg);

  const nasabahContext = await browser.newContext();
  const nasabah = await login(nasabahContext, nasabahAccount);
  await expect(nasabah).toHaveURL(/\/nasabah/);

  await nasabah.goto("/nasabah/setor");
  await nasabah.getByRole("button", { name: new RegExp(unitName) }).click();
  await nasabah.getByRole("link", { name: "Lanjut" }).click();
  await expect(nasabah).toHaveURL(/\/nasabah\/setor\/[^/]+$/);
  await nasabah.getByRole("link", { name: "Setor ke Unit Ini" }).click();
  await expect(nasabah).toHaveURL(/\/jenis$/);

  await nasabah.getByRole("button", { name: new RegExp(categoryName) }).click();
  await nasabah.getByRole("button", { name: "Lanjut", exact: true }).click();
  await expect(nasabah).toHaveURL(/\/berat$/);
  await nasabah.getByLabel(`Berat ${categoryName} dalam kilogram`).fill(estimatedWeight);
  await nasabah.getByRole("button", { name: "Lanjut", exact: true }).click();
  await expect(nasabah).toHaveURL(/\/metode$/);

  // Antar sendiri: fee Rp0. Nilai final tetap dihitung server setelah timbang.
  await nasabah.getByRole("button", { name: /Antar Sendiri \(Drop-Off\)/ }).click();
  await nasabah.getByRole("button", { name: "Lanjut Konfirmasi" }).click();
  await expect(nasabah).toHaveURL(/\/ringkasan$/);
  const konfirmasi = nasabah.getByRole("button", { name: "Konfirmasi Setoran" });
  await expect(konfirmasi).toBeDisabled();
  await nasabah.locator('input[type="file"]').setInputFiles({
    name: "sampah.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from([255, 216, 255, 217]),
  });
  await expect(nasabah.getByText("Foto terunggah.")).toBeVisible();
  await nasabah.getByRole("checkbox", { name: /Saya konfirmasi sampah sudah dipilah/ }).check();
  await expect(konfirmasi).toBeEnabled();
  await konfirmasi.click();
  await expect(nasabah).toHaveURL(/\/nasabah\/setoran\/[^/]+$/);

  const depositId = nasabah.url().split("/").pop() ?? "";
  expect(depositId).toMatch(/^[0-9a-f-]{36}$/);

  // Token QR = kode cadangan yang tampil di layar nasabah; jalur kamera tidak bisa diuji headless.
  const detail = await request.get(`${apiURL}/deposits/${depositId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(detail.ok()).toBeTruthy();
  const { qrToken } = await detail.json();
  expect(qrToken).toBeTruthy();

  const petugasContext = await browser.newContext();
  const petugas = await login(petugasContext, petugasAccount);
  await expect(petugas).toHaveURL(/\/petugas/);
  await petugas.goto("/petugas/antrean");

  const queueEntry = petugas.locator(`a[href="/petugas/pengajuan/${depositId}"]`);
  await expect(queueEntry).toBeVisible();
  await queueEntry.click();
  await petugas.getByRole("button", { name: "Terima & Periksa" }).click();
  await expect(petugas).toHaveURL(/\/periksa$/);
  await petugas.getByRole("button", { name: "Lanjut", exact: true }).click();
  await expect(petugas).toHaveURL(/\/timbang$/);

  // Berat aktual berbeda dari estimasi nasabah; server yang menentukan nilai.
  await petugas.getByLabel(`Berat Berat ${categoryName} dalam kilogram`).fill(actualWeight);
  await petugas.getByRole("button", { name: "Simpan Berat Aktual" }).click();
  await expect(petugas).toHaveURL(/\/hasil$/);
  await petugas.getByRole("link", { name: "Lanjut Scan QR" }).click();
  await expect(petugas).toHaveURL(/\/scan$/);
  await petugas.getByLabel("Kode cadangan QR").fill(qrToken);
  await petugas.getByRole("button", { name: "Verifikasi", exact: true }).click();
  await expect(petugas).toHaveURL(/\/konfirmasi$/);

  const confirmButton = petugas.getByRole("button", { name: "Konfirmasi Transaksi" });
  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();
  await expect(petugas).toHaveURL(/\/berhasil$/);
  await expect(petugas.getByRole("heading", { name: "Transaksi Berhasil!" })).toBeVisible();
  await expect(petugas.locator("body")).toContainText(finalValue);

  await nasabah.goto("/nasabah/riwayat");
  await nasabah.getByRole("button", { name: "Selesai", exact: true }).click();
  const historyEntry = nasabah.locator(`a[href="/nasabah/setoran/${depositId}"]`);
  await expect(historyEntry).toBeVisible();
  await historyEntry.click();
  await expect(nasabah).toHaveURL(new RegExp(`/nasabah/setoran/${depositId}$`));
  await expect(nasabah.getByRole("heading", { name: "Setoran Berhasil!" })).toBeVisible();
  await expect(nasabah.locator("body")).toContainText(finalValue);
  await expect(nasabah.locator("body")).not.toContainText(estimatedValue);

  await nasabahContext.close();
  await petugasContext.close();
});
