import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

const layoutViewports = [
  { name: "layout-1920", width: 1920, height: 1080 },
  { name: "layout-1366", width: 1366, height: 768 },
  { name: "layout-1024", width: 1024, height: 768 },
  { name: "layout-tablet", width: 768, height: 1024 },
  { name: "layout-mobile", width: 390, height: 844, hasTouch: true, isMobile: true },
  { name: "layout-mobile-sm", width: 360, height: 740, hasTouch: true, isMobile: true },
  { name: "layout-mobile-landscape", width: 844, height: 390, hasTouch: true, isMobile: true },
] as const;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"]],
  timeout: 120_000,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /layout\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    ...layoutViewports.map((viewport) => ({
      name: viewport.name,
      testMatch: /layout\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: viewport.width, height: viewport.height },
        hasTouch: "hasTouch" in viewport ? viewport.hasTouch : false,
        isMobile: "isMobile" in viewport ? viewport.isMobile : false,
      },
    })),
  ],
  webServer: {
    command: "pnpm dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
