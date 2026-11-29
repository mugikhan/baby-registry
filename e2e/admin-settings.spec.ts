import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { signIn, submitPin } from "./helpers";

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

const NEW_PIN = "4821";
const SESSION_REFRESH_MS = 65_000;

test("a PIN change signs guests out, keeps their gifts and updates the invite", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const guest = await browser.newContext({ baseURL: baseURL ?? "" });
  const guestPage = await guest.newPage();
  await signIn(guestPage);
  const claim = await guestPage.request.post("/api/claims", {
    data: { itemId: 5, name: "Auntie Joy" },
  });
  expect(claim.status()).toBe(201);

  await page.goto("/admin/settings");
  await page.getByLabel("New PIN", { exact: true }).fill(NEW_PIN);
  await page.getByLabel("Enter the new PIN again").fill("1111");
  await page.getByRole("button", { name: "Change PIN" }).click();
  await expect(page.getByText("The two PINs do not match")).toBeVisible();
  await page.getByLabel("Enter the new PIN again").fill(NEW_PIN);
  await page.getByRole("button", { name: "Change PIN" }).click();
  await expect(page.getByRole("status")).toContainText("PIN changed");

  const invite = await page.request.get("/api/admin/invite");
  expect((await invite.json()).text).toContain(`The family PIN is ${NEW_PIN}.`);

  // The server caches the PIN version for 60 seconds, so wait for the old session to lapse.
  await expect
    .poll(
      async () => {
        await guestPage.goto("/");
        return new URL(guestPage.url()).pathname;
      },
      { timeout: SESSION_REFRESH_MS + 10_000, intervals: [3_000] },
    )
    .toBe("/pin");

  await submitPin(guestPage, "2027");
  await expect(guestPage.getByRole("alert")).toContainText("That PIN didn't work");
  await submitPin(guestPage, NEW_PIN);
  await expect(guestPage).not.toHaveURL(/\/pin/);
  const steriliser = guestPage.locator("main ul > li", {
    has: guestPage.getByRole("heading", { name: "Bottle steriliser" }),
  });
  await expect(steriliser).toContainText("You're bringing this");
  await guest.close();
});

test("the activity page lists a fresh change and filters by kind", async ({ page }) => {
  const item = await page.request.patch("/api/admin/items/5", {
    data: { note: "Electric, fits six bottles." },
  });
  expect(item.status()).toBe(200);
  const settings = await page.request.patch("/api/admin/settings", {
    data: { welcome: "Hello all" },
  });
  expect(settings.status()).toBe(200);

  await page.goto("/admin/activity");
  const list = page.getByRole("main").getByRole("list");
  await expect(list.getByRole("listitem").first()).toContainText("changed the page text");
  await expect(list).toContainText("changed Bottle steriliser: note");
  await expect(list).toContainText("organiser@example.com");

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(list).toContainText("changed the page text");
  await expect(list).not.toContainText("Bottle steriliser");
  await expect(page.getByRole("button", { name: "Show older" })).toHaveCount(0);
});

test("the delete section is disabled and shows the date", async ({ page }) => {
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Delete guest details" })).toBeVisible();
  await expect(page.getByText("Available from 30 Apr 2027")).toBeVisible();
  await expect(page.getByLabel("Type DELETE to confirm")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete guest details" })).toBeDisabled();
});

test("the anonymise endpoint refuses before the date and on a wrong confirmation", async ({
  request,
}) => {
  const early = await request.post("/api/admin/guests/anonymise", { data: { confirm: "DELETE" } });
  expect(early.status()).toBe(409);
  expect(early.headers()["cache-control"]).toBe("no-store");
  expect(JSON.stringify(await early.json())).toContain("30 Apr 2027");
  const wrong = await request.post("/api/admin/guests/anonymise", { data: { confirm: "delete" } });
  expect(wrong.status()).toBe(400);
  const extra = await request.post("/api/admin/guests/anonymise", {
    data: { confirm: "DELETE", other: 1 },
  });
  expect(extra.status()).toBe(400);
});
