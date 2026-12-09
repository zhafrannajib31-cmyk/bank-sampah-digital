import { expect, test } from "@playwright/test";

/** BSD-119: tombol Google mengarah ke be-bsd, dan halaman callback menyimpan sesi lalu masuk. */
test("tombol Google mengarah ke backend", async ({ page }) => {
  await page.goto("/login");
  const google = page.getByRole("link", { name: "Masuk dengan Google" });
  await expect(google).toHaveAttribute("href", /\/auth\/google/);
});

test("halaman callback Google menyimpan sesi dan masuk ke halaman peran", async ({ page, context }) => {
  const user = { id: "google-1", name: "Nasabah Google", email: "google@contoh.test", role: "nasabah", status: "active" };
  const hash = new URLSearchParams({
    accessToken: "access-google",
    refreshToken: "refresh-google",
    user: JSON.stringify(user),
    next: "",
  });
  await page.goto(`/auth/google/callback#${hash.toString()}`);

  await expect(page).toHaveURL(/\/nasabah$/);
  await expect(page).not.toHaveURL(/accessToken/);
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === "bsd_session")?.value).toBe("nasabah");
  expect(await page.evaluate(() => localStorage.getItem("bsd.user"))).toContain("google@contoh.test");
});
