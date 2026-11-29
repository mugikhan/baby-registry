import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { signIn } from "./helpers";

// These tests change the settings row in the one local D1 that every project shares.
// playwright.config.ts runs this file in its own project, after the others finish.
test.describe.configure({ mode: "serial" });

test.use({ extraHTTPHeaders: { [ACCESS_HEADER]: signAccessToken() } });

test.afterEach(() => {
  execFileSync(
    "pnpm",
    ["exec", "wrangler", "d1", "execute", "DB", "--local", "--file", "db/seed.sql"],
    { stdio: "ignore" },
  );
});

test("an edited heading and welcome message show to guests", async ({ page, browser, baseURL }) => {
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await page.getByLabel("Page heading").fill("Naledi & Sipho");
  await page.getByLabel("Welcome message").fill("Welcome, family.\nSee you on the 30th.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  const guest = await browser.newContext({ baseURL: baseURL ?? "" });
  const guestPage = await guest.newPage();
  await signIn(guestPage);
  await expect(guestPage.getByRole("heading", { level: 1, name: "Naledi & Sipho" })).toBeVisible();
  const welcome = guestPage.getByText("Welcome, family.");
  await expect(welcome).toBeVisible();
  await expect(welcome).toContainText("See you on the 30th.");
  await guest.close();
});

test("the form shows a message for an empty heading", async ({ page }) => {
  await page.goto("/admin/settings");
  await page.getByLabel("Page heading").fill("   ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a heading")).toBeVisible();
});
