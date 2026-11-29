import { defineConfig, devices } from "@playwright/test";

const webPort = 3000;
const apiPort = 3001;
const baseURL = `http://localhost:${webPort}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npm run start",
      cwd: "../be-bsd",
      url: `http://localhost:${apiPort}/docs-json`,
      env: { PORT: String(apiPort), CORS_ORIGINS: baseURL },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `npm run dev -- --port ${webPort}`,
      url: `${baseURL}/login`,
      env: { NEXT_PUBLIC_API_URL: `http://localhost:${apiPort}` },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
