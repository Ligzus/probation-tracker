import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 95000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://localhost:5173",
    channel: process.platform === "darwin" ? "chrome" : undefined,
  },
  webServer: {
    command: "npm run dev -- --mode emulator --port 5173 --strictPort",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
  },
});
