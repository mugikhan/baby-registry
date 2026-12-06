import { expect, test, type Page } from "@playwright/test";
import { signIn, useOwnClient } from "./helpers";
import { reseed, runSql } from "./db";

// These tests change the one local D1 that every project shares.
// playwright.config.ts runs this file in one project only, after the others finish.
test.describe.configure({ mode: "serial" });

test.afterEach(() => {
  reseed();
});

const card = (page: Page, title: string) =>
  page.locator("main ul > li", {
    has: page.getByRole("heading", { name: title }),
  });
const pill = (page: Page) => page.getByText(/^Your gifts · /);

test("a first reserve asks for a name and the card shows Taken by that name", async ({ page }) => {
  await signIn(page);
  const steriliser = card(page, "Bottle steriliser");
  await steriliser.getByRole("button", { name: "I'll bring this" }).click();

  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  const input = sheet.getByLabel("Your name");
  await expect(input).toBeFocused();
  await expect(
    sheet.getByText(
      "We use your name to show who's bringing what, and your email only for what you ask us to send.",
    ),
  ).toBeVisible();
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

test("the Close button closes the reserve sheet and leaves the gift unreserved", async ({
  page,
}) => {
  await signIn(page);
  const steriliser = card(page, "Bottle steriliser");
  await steriliser.getByRole("button", { name: "I'll bring this" }).click();

  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Your name")).toBeFocused();
  const close = sheet.getByRole("button", { name: "Close" });
  const box = await close.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(48);
  expect(box?.height).toBeGreaterThanOrEqual(48);
  await close.click();

  await expect(sheet).toBeHidden();
  await expect(steriliser.getByRole("button", { name: "I'll bring this" })).toBeEnabled();
  await expect(pill(page)).toHaveText("Your gifts · 0");
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`reserving through the sheet shows the seal and the yours pill (${reducedMotion} motion)`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await signIn(page);
    const steriliser = card(page, "Bottle steriliser");
    await steriliser.getByRole("button", { name: "I'll bring this" }).click();

    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Your name").fill("Auntie Joy");
    await sheet.getByRole("button", { name: "Reserve this gift" }).click();

    await expect(sheet.getByRole("heading", { name: "It's reserved for you" })).toBeVisible();
    await expect(sheet.locator("[data-seal]")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Close" })).toBeVisible();
    await expect(steriliser).toContainText("You're bringing this");
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
    await expect(pill(page)).toHaveText("Your gifts · 1");
  });
}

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
  page.locator("main ul > li", {
    has: page.getByRole("heading", { name: title }),
  });

test("Your gifts lists a reserved gift and the pill opens the page", async ({ page }) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await pill(page).click();
  await expect(page).toHaveURL(/\/your-gifts$/);
  const row = yourGift(page, "Bottle steriliser");
  await expect(row).toBeVisible();
  const button = row.getByRole("button", {
    name: "I can't bring this anymore",
  });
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
  const reloaded = ["/api/me", "/api/list"].map((path) =>
    page.waitForResponse(
      (response) => response.request().method() === "GET" && response.url().endsWith(path),
    ),
  );
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Name saved")).toBeVisible();
  // The page reloads its data after a save; the message must survive that render.
  await Promise.all(reloaded);
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  await expect(page.getByText("Name saved")).toBeVisible({ timeout: 0 });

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
    freshPage.getByRole("heading", {
      name: "This link has expired or is wrong",
    }),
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
  runSql("UPDATE magic_links SET expires_at = 1");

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

const CASH_NOTE =
  "Thank you! Please bring cash in a card to the shower, or ask us for our bank details.";

// The seed already has three givers on the Pram fund.
const SEEDED_GIVERS = 3;

async function giveCash(page: Page, name: string) {
  await card(page, "Pram fund").getByRole("button", { name: "Give cash" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Your name").fill(name);
  await sheet.getByLabel("Your email (optional)").fill("fran@example.com");
  await sheet.getByLabel("A message (optional)").fill("Secret fran message");
  await sheet.getByRole("button", { name: "I'm giving cash" }).click();
  return sheet;
}

test("giving cash shows the note, the count and no amount or giver name", async ({ page }) => {
  await signIn(page);
  const pram = card(page, "Pram fund");
  await pram.getByRole("button", { name: "Give cash" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Your email (optional)")).toHaveAttribute("type", "email");
  await expect(sheet.getByLabel("Your email (optional)")).toHaveAttribute("autocomplete", "email");
  await expect(sheet.locator('input[type="number"], input[name*="amount" i]')).toHaveCount(0);
  const box = await sheet.getByRole("button", { name: "I'm giving cash" }).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(48);
  await page.keyboard.press("Escape");

  await giveCash(page, "Fund Fran");
  await expect(sheet.getByText(CASH_NOTE)).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();

  await expect(pram).toContainText(`${SEEDED_GIVERS + 1} people are giving`);
  await expect(pram).toContainText("You're giving");
  await expect(pram.getByRole("button", { name: "You're giving cash" })).toBeDisabled();
  await expect(pill(page)).toHaveText("Your gifts · 1");

  const list = await page.request.get("/api/list");
  expect(await list.text()).not.toMatch(/Fund Fran|fran@example|Secret fran/);
  await page.reload();
  await expect(page.getByText("Fund Fran")).toHaveCount(0);
  await expect(page.locator("input[type=number]")).toHaveCount(0);

  const repeat = await page.request.post("/api/funds", {
    data: { itemId: 2, name: "Other" },
  });
  expect(repeat.status()).toBe(200);
  await page.reload();
  await expect(card(page, "Pram fund")).toContainText(`${SEEDED_GIVERS + 1} people are giving`);
});

test("a guest with a name sees it prefilled when giving cash, and a bad email is refused", async ({
  page,
}) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await card(page, "Pram fund").getByRole("button", { name: "Give cash" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Your name")).toHaveValue("Auntie Joy");
  const refused = await page.request.post("/api/funds", {
    data: { itemId: 2, email: "not-an-email" },
  });
  expect(refused.status()).toBe(400);
  await sheet.getByRole("button", { name: "I'm giving cash" }).click();
  await expect(sheet.getByText(CASH_NOTE)).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(pill(page)).toHaveText("Your gifts · 2");
});

test("Your gifts lists the fund with the note and withdraw drops the count", async ({ page }) => {
  await signIn(page);
  await reserveFirstGift(page, "Bottle steriliser", "Auntie Joy");
  await card(page, "Pram fund").getByRole("button", { name: "Give cash" }).click();
  await page.getByRole("button", { name: "I'm giving cash" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await pill(page).click();
  const row = yourGift(page, "Pram fund");
  await expect(row).toBeVisible();
  await expect(row.getByText(CASH_NOTE)).toBeVisible();
  const gifts = page.getByRole("heading", { level: 3 });
  await expect(gifts).toHaveText(["Bottle steriliser", "Pram fund"]);

  const button = row.getByRole("button", {
    name: "I'm not giving cash anymore",
  });
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(48);
  await button.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Keep giving" }).click();
  await expect(row).toBeVisible();
  await button.click();
  await dialog.getByRole("button", { name: "Yes, remove me" }).click();
  await expect(row).toHaveCount(0);
  await expect(pill(page)).toHaveText("Your gifts · 1");

  await page.getByRole("link", { name: "Back to the full list" }).click();
  await expect(card(page, "Pram fund")).toContainText(`${SEEDED_GIVERS} people are giving`);
});

test("another guest cannot withdraw a fund choice", async ({ page, browser }) => {
  await signIn(page);
  const created = await page.request.post("/api/funds", {
    data: { itemId: 2, name: "Fund Fran" },
  });
  expect(created.status()).toBe(201);

  const other = await browser.newContext({ baseURL: "http://localhost:3000" });
  const otherPage = await other.newPage();
  await signIn(otherPage);
  expect((await otherPage.request.delete("/api/funds/2")).status()).toBe(404);
  expect(
    (
      await otherPage.request.post("/api/funds", {
        data: { itemId: 5, name: "X" },
      })
    ).status(),
  ).toBe(404);
  await other.close();
});
