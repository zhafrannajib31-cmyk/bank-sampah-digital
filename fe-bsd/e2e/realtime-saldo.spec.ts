import { expect, test } from "@playwright/test";

const apiURL = "http://localhost:3001";
const nasabahAccount = { email: "nasabah@contoh.test", password: "Simulasi123!" };
const petugasAccount = { email: "petugas.cibeunying@contoh.test", password: "Simulasi123!" };
const unitId = "11111111-1111-4111-8111-111111111111";

test("saldo nasabah bertambah otomatis tanpa reload setelah petugas konfirmasi", async ({
  browser,
  request,
}) => {
  const token = async (account: typeof nasabahAccount) =>
    (await (await request.post(`${apiURL}/auth/login`, { data: account })).json())
      .accessToken as string;
  const asNasabah = { Authorization: `Bearer ${await token(nasabahAccount)}` };
  const asPetugas = { Authorization: `Bearer ${await token(petugasAccount)}` };

  const prices = await (await request.get(`${apiURL}/waste-prices`, { headers: asNasabah })).json();
  const price = prices.find(
    (p: { status: string; unitId: string | null }) => p.status === "active" && p.unitId === unitId,
  );
  expect(price, "Harga per unit tidak ditemukan").toBeTruthy();

  const created = await request.post(`${apiURL}/deposits`, {
    headers: asNasabah,
    data: {
      unitId,
      depositMethod: "dropoff",
      dryWasteConfirmed: true,
      wastePhotoUrl: "/uploads/deposits/test.jpg",
      items: [{ categoryId: price.categoryId, estimatedWeight: "5" }],
    },
  });
  expect(created.ok()).toBeTruthy();
  const deposit = await created.json();

  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(nasabahAccount.email);
  await page.getByLabel("Kata Sandi", { exact: true }).fill(nasabahAccount.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/nasabah/);
  await page.goto("/nasabah/saldo");
  const saldo = page.getByLabel("Saldo tersedia");
  await expect(saldo).toContainText("Rp");
  const before = Number((await saldo.innerText()).replace(/[^\d]/g, ""));

  // Petugas: terima → timbang 4,5 kg → nilai → scan QR → konfirmasi.
  expect(
    (await request.patch(`${apiURL}/deposits/${deposit.id}/status`, { headers: asPetugas })).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.patch(`${apiURL}/deposits/${deposit.id}/weight`, {
        headers: asPetugas,
        data: { items: [{ itemId: deposit.items[0].id, actualWeight: "4.5" }] },
      })
    ).ok(),
  ).toBeTruthy();
  const value = await (
    await request.post(`${apiURL}/deposits/${deposit.id}/value`, { headers: asPetugas })
  ).json();
  const qr = await (
    await request.post(`${apiURL}/deposits/${deposit.id}/qr`, { headers: asNasabah })
  ).json();
  expect(
    (
      await request.post(`${apiURL}/deposits/${deposit.id}/verify-qr`, {
        headers: asPetugas,
        data: { qrToken: qr.qrToken },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post(`${apiURL}/deposits/${deposit.id}/confirm`, {
        headers: asPetugas,
        data: { idempotencyKey: `realtime-${deposit.id}` },
      })
    ).ok(),
  ).toBeTruthy();

  const expected = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    before + Number(value.totalValue),
  );
  // Tanpa reload/refresh: polling 5 detik harus memperbarui angka saldo.
  await expect(saldo).toContainText(expected, { timeout: 8000 });
});
