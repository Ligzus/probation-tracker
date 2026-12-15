import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 95000,
  retries: process.env.CI ? 1 : 0,
  expect: { timeout: 10000 },
  use: {
    actionTimeout: 14000,
    baseURL: "http://localhost:5183",
    channel: process.platform === "darwin" ? "chrome" : undefined,
  },
  webServer: {
    command: "npm run dev -- --mode emulator --port 5183 --strictPort",
    url: "http://localhost:5183",
    reuseExistingServer: false,
  },
});
