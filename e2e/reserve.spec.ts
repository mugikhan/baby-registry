import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { signIn, useOwnClient } from "./helpers";

// These tests change the one local D1 that every project shares.
// playwright.config.ts runs this file in one project only, after the others finish.
test.describe.configure({ mode: "serial" });

test.afterEach(() => {
  execFileSync(
    "pnpm",
    ["exec", "wrangler", "d1", "execute", "DB", "--local", "--file", "db/seed.sql"],
    { stdio: "ignore" },
  );
});

const card = (page: Page, title: string) =>
  page.locator("main ul > li", { has: page.getByRole("heading", { name: title }) });
const pill = (page: Page) => page.getByText(/^Your gifts · /);

test("a first reserve asks for a name and the card shows Taken by that name", async ({ page }) => {
  await signIn(page);
  const steriliser = card(page, "Bottle steriliser");
  await steriliser.getByRole("button", { name: "I'll bring this" }).click();

  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  const input = sheet.getByLabel("Your name");
  await expect(input).toBeFocused();
  await expect(sheet.getByText("We only use your name to show who's bringing what.")).toBeVisible();
  const box = await sheet.getByRole("button", { name: "Reserve this gift" }).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(48);
  await input.fill("Auntie Joy");
  await sheet.getByRole("button", { name: "Reserve this gift" }).click();

  await expect(sheet.getByRole("heading", { name: "It's reserved for you" })).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();
  await expect(steriliser).toContainText("Taken by Auntie Joy");
  await expect(steriliser).toContainText("You're bringing this");
  await expect(steriliser.getByRole("button", { name: "Reserved for you" })).toBeDisabled();
  await expect(pill(page)).toHaveText("Your gifts · 1");
});

test("a second reserve is one tap with no sheet and the pill counts both", async ({ page }) => {
  await signIn(page);
  await card(page, "Bottle steriliser").getByRole("button", { name: "I'll bring this" }).click();
  await page.getByLabel("Your name").fill("Auntie Joy");
  await page.getByRole("button", { name: "Reserve this gift" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  const shades = card(page, "Car window shades");
  await shades.getByRole("button", { name: "I'll bring this" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "It's reserved for you" })).toBeVisible();
  await expect(shades).toContainText("Taken by Auntie Joy");
  await expect(pill(page)).toHaveText("Your gifts · 2");
});

test("Escape closes the sheet without reserving", async ({ page }) => {
  await signIn(page);
  const steriliser = card(page, "Bottle steriliser");
  await steriliser.getByRole("button", { name: "I'll bring this" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(steriliser).toContainText("Still needed");
  await expect(pill(page)).toHaveText("Your gifts · 0");
});

test("a gift taken by someone else after the page loaded shows Someone just took this", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.waitForLoadState("networkidle");
  const steriliser = card(page, "Bottle steriliser");
  await expect(steriliser).toContainText("Still needed");

  const other = await browser.newContext({ baseURL: "http://localhost:3000" });
  const otherPage = await other.newPage();
  await signIn(otherPage);
  const response = await otherPage.request.post("/api/claims", {
    data: { itemId: 5, name: "Gran Two" },
  });
  expect(response.status()).toBe(201);
  await other.close();

  await steriliser.getByRole("button", { name: "I'll bring this" }).click();
  await page.getByLabel("Your name").fill("Auntie Joy");
  await page.getByRole("button", { name: "Reserve this gift" }).click();

  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Someone just took this" })).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(steriliser).toContainText("Taken by Gran Two");
  await expect(pill(page)).toHaveText("Your gifts · 0");
});

async function reserveFirstGift(page: Page, title: string, name: string) {
  await card(page, title).getByRole("button", { name: "I'll bring this" }).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Reserve this gift" }).click();
  await page.getByRole("button", { name: "Done" }).click();
}

const yourGift = (page: Page, title: string) =>
  page.locator("main ul > li", { has: page.getByRole("heading", { name: title }) });

test("Your gifts lists a reserved gift and the pill opens the page", async ({ page }) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await pill(page).click();
  await expect(page).toHaveURL(/\/your-gifts$/);
  const row = yourGift(page, "Bottle steriliser");
  await expect(row).toBeVisible();
  const button = row.getByRole("button", { name: "I can't bring this anymore" });
  const box = await button.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(48);
  await expect(page.getByLabel("Your name")).toHaveValue("Auntie Joy");
  await expect(page.getByRole("link", { name: "Back to the full list" })).toBeVisible();
  await expect(pill(page)).toHaveText("Your gifts · 1");
});

test("cancelling asks first, then frees the gift on the list", async ({ page }) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await pill(page).click();
  await yourGift(page, "Bottle steriliser")
    .getByRole("button", { name: "I can't bring this anymore" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(yourGift(page, "Bottle steriliser")).toBeVisible();

  await yourGift(page, "Bottle steriliser")
    .getByRole("button", { name: "I can't bring this anymore" })
    .click();
  await dialog.getByRole("button", { name: "Yes, free it up" }).click();
  await expect(page.getByRole("heading", { name: "You haven't picked a gift yet" })).toBeVisible();
  await expect(pill(page)).toHaveText("Your gifts · 0");

  await page.getByRole("link", { name: "See the list" }).click();
  await expect(card(page, "Bottle steriliser")).toContainText("Still needed");
});

test("another guest cannot cancel a claim and it stays", async ({ page, browser }) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");

  const other = await browser.newContext({ baseURL: "http://localhost:3000" });
  const otherPage = await other.newPage();
  await signIn(otherPage);
  const created = await otherPage.request.post("/api/claims", {
    data: { itemId: 9, name: "Gran Two" },
  });
  expect(created.status()).toBe(201);
  const refused = await otherPage.request.delete("/api/claims/5");
  expect(refused.status()).toBe(404);
  await other.close();

  await page.reload();
  await expect(card(page, "Bottle steriliser")).toContainText("Taken by Auntie Joy");
});

test("a rename shows on the card", async ({ page }) => {
  await signIn(page);
  expect((await page.request.patch("/api/me", { data: { name: "Nobody" } })).status()).toBe(404);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await pill(page).click();
  const input = page.getByLabel("Your name");
  await input.fill("   ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Enter your name" })).toBeVisible();
  await input.fill("Joy Smith");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Name saved")).toBeVisible();

  await page.getByRole("link", { name: "Back to the full list" }).click();
  await expect(card(page, "Bottle steriliser")).toContainText("Taken by Joy Smith");
});

const LINK_BUTTON = "Send yourself a link to change your gifts later";

// Stops the real WhatsApp page loading and returns the manage link from the share URL.
async function captureShareLink(page: Page, press: () => Promise<void>): Promise<string> {
  await page.route("https://wa.me/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>wa.me</title>" }),
  );
  const [request] = await Promise.all([
    page.waitForRequest((candidate) => candidate.url().startsWith("https://wa.me/")),
    press(),
  ]);
  const text = new URL(request.url()).searchParams.get("text") ?? "";
  const match = /^My baby shower gifts: (http\S+\/m\/[\w-]{43})$/.exec(text);
  if (!match?.[1]) throw new Error(`Unexpected share text: ${text}`);
  return match[1];
}

test("a manage link opens in a fresh browser, skips the PIN and shows the same gifts", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await card(page, "Bottle steriliser").getByRole("button", { name: "I'll bring this" }).click();
  await page.getByLabel("Your name").fill("Auntie Joy");
  await page.getByRole("button", { name: "Reserve this gift" }).click();

  const sheet = page.getByRole("dialog");
  const button = sheet.getByRole("button", { name: LINK_BUTTON });
  await expect(button).toBeVisible();
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(48);
  const link = await captureShareLink(page, () => button.click());
  expect(new URL(link).pathname).toMatch(/^\/m\//);

  const fresh = await browser.newContext({ baseURL: "http://localhost:3000" });
  const freshPage = await fresh.newPage();
  await useOwnClient(freshPage);
  await freshPage.goto(link);
  await expect(freshPage).toHaveURL(/\/your-gifts$/);
  await expect(yourGift(freshPage, "Bottle steriliser")).toBeVisible();
  await expect(freshPage.getByLabel("Your name")).toHaveValue("Auntie Joy");
  await expect(pill(freshPage)).toHaveText("Your gifts · 1");
  await fresh.close();

  await page.goto("/");
  await expect(card(page, "Bottle steriliser")).toContainText("You're bringing this");
  await expect(pill(page)).toHaveText("Your gifts · 1");
});

test("Your gifts offers the link button and a second link stops the first", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await pill(page).click();
  const button = page.getByRole("button", { name: LINK_BUTTON });
  await expect(button).toBeVisible();
  const first = await captureShareLink(page, () => button.click());
  await page.goto("/your-gifts");
  const second = await captureShareLink(page, () =>
    page.getByRole("button", { name: LINK_BUTTON }).click(),
  );
  expect(second).not.toBe(first);

  const fresh = await browser.newContext({ baseURL: "http://localhost:3000" });
  const freshPage = await fresh.newPage();
  await useOwnClient(freshPage);
  const old = await freshPage.goto(first);
  expect(old?.status()).toBe(404);
  await expect(
    freshPage.getByRole("heading", { name: "This link has expired or is wrong" }),
  ).toBeVisible();
  expect(
    await freshPage.getByRole("link", { name: "Enter the family PIN" }).getAttribute("href"),
  ).toBe("/pin");
  await freshPage.goto(second);
  await expect(freshPage).toHaveURL(/\/your-gifts$/);
  await fresh.close();
});

test("an expired manage link shows the friendly page", async ({ page, browser }) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await pill(page).click();
  const link = await captureShareLink(page, () =>
    page.getByRole("button", { name: LINK_BUTTON }).click(),
  );
  execFileSync(
    "pnpm",
    [
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--command",
      "UPDATE magic_links SET expires_at = 1",
    ],
    { stdio: "ignore" },
  );

  const fresh = await browser.newContext({ baseURL: "http://localhost:3000" });
  const freshPage = await fresh.newPage();
  await useOwnClient(freshPage);
  const response = await freshPage.goto(link);
  expect(response?.status()).toBe(404);
  expect(response?.headers()["cache-control"]).toBe("no-store");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await freshPage.getByRole("link", { name: "Enter the family PIN" }).click();
  await expect(freshPage).toHaveURL(/\/pin/);
  await fresh.close();
});

test("the link endpoint answers 404 without a guest", async ({ page }) => {
  await signIn(page);
  expect((await page.request.post("/api/me/link")).status()).toBe(404);
});
