import { defineConfig, devices } from "@playwright/test";

const MUTATING = [
  "accessibility.spec.ts",
  "freshness.spec.ts",
  "reserve.spec.ts",
  "suggest.spec.ts",
  "email.spec.ts",
  "admin-items.spec.ts",
  "admin-guests.spec.ts",
  "admin-settings.spec.ts",
];
const ACCESSIBILITY = "accessibility.spec.ts";
const ADMIN_ITEMS = "admin-items.spec.ts";
const mobile360 = {
  ...devices["Desktop Chrome"],
  viewport: { width: 360, height: 640 },
  isMobile: true,
  hasTouch: true,
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry absorbs a runner hiccup; the list reporter still names the test as flaky.
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "mobile-360", use: mobile360, testIgnore: MUTATING },
    { name: "Pixel 5", use: { ...devices["Pixel 5"] }, testIgnore: MUTATING },
    { name: "iPhone SE", use: { ...devices["iPhone SE"] }, testIgnore: MUTATING },
    // Changes the shared local D1, so it runs alone after the read-only projects finish.
    {
      name: "mutating",
      use: mobile360,
      testMatch: "freshness.spec.ts",
      dependencies: ["mobile-360", "Pixel 5", "iPhone SE"],
      fullyParallel: false,
    },
    {
      name: "mutating-reserve",
      use: mobile360,
      testMatch: "reserve.spec.ts",
      dependencies: ["mutating"],
      fullyParallel: false,
    },
    {
      name: "mutating-suggest",
      use: mobile360,
      testMatch: "suggest.spec.ts",
      dependencies: ["mutating-reserve"],
      fullyParallel: false,
    },
    {
      name: "mutating-email",
      use: mobile360,
      testMatch: "email.spec.ts",
      dependencies: ["mutating-suggest"],
      fullyParallel: false,
    },
    {
      name: "mutating-admin",
      use: mobile360,
      testMatch: ADMIN_ITEMS,
      dependencies: ["mutating-email"],
      fullyParallel: false,
    },
    {
      name: "mutating-guests",
      use: mobile360,
      testMatch: "admin-guests.spec.ts",
      dependencies: ["mutating-admin"],
      fullyParallel: false,
    },
    {
      name: "mutating-settings",
      use: mobile360,
      testMatch: "admin-settings.spec.ts",
      dependencies: ["mutating-guests"],
      fullyParallel: false,
    },
    {
      name: "a11y-mobile",
      use: mobile360,
      testMatch: ACCESSIBILITY,
      dependencies: ["mutating-settings"],
      fullyParallel: false,
    },
    {
      name: "a11y-desktop",
      use: { ...devices["Desktop Chrome"] },
      testMatch: ACCESSIBILITY,
      dependencies: ["a11y-mobile"],
      fullyParallel: false,
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
  },
});
