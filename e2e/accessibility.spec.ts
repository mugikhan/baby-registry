import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { signIn, useOwnClient } from "./helpers";
import { reseed } from "./db";

// These tests reserve a gift in the one local D1 that every project shares.
// playwright.config.ts runs this file in its own projects, after the others finish.

test.use({ extraHTTPHeaders: { [ACCESS_HEADER]: signAccessToken() } });

test.afterEach(() => {
  reseed();
});

const TURNSTILE_IFRAME = 'iframe[src*="challenges.cloudflare.com"]';
const BLOCKING = ["serious", "critical"];

async function expectNoBlockingViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // Turnstile is third-party code we cannot fix, so axe skips its iframe only.
    .exclude(TURNSTILE_IFRAME)
    .analyze();
  const blocking = results.violations.filter((v) => v.impact && BLOCKING.includes(v.impact));
  const report = blocking
    .map(
      (v) =>
        `${v.impact} ${v.id}: ${v.help}\n` +
        v.nodes.map((n) => `  ${n.target.join(" ")}\n  ${n.failureSummary ?? ""}`).join("\n"),
    )
    .join("\n\n");
  expect(blocking, `${page.url()}\n${report}`).toEqual([]);
}

const card = (page: Page, title: string) =>
  page.locator("main ul > li", { has: page.getByRole("heading", { name: title }) });

test("the PIN page has no serious violations", async ({ page }) => {
  await useOwnClient(page);
  await page.goto("/pin");
  await expect(page.getByLabel("Family PIN")).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("the list has no serious violations", async ({ page }) => {
  await signIn(page);
  await expect(card(page, "Bottle steriliser")).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("the reserve sheet has no serious violations", async ({ page }) => {
  await signIn(page);
  await card(page, "Bottle steriliser").getByRole("button", { name: "I'll bring this" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("the reserve and fund sheets with the confirmation tick have no serious violations", async ({
  page,
}) => {
  await signIn(page);
  await card(page, "Bottle steriliser").getByRole("button", { name: "I'll bring this" }).click();
  await page.getByLabel("Your email (optional)").fill("joy@example.com");
  await expect(page.getByLabel("Send me a confirmation")).toBeVisible();
  await expectNoBlockingViolations(page);
  await page.keyboard.press("Escape");
  await card(page, "Pram fund").getByRole("button", { name: "Give cash" }).click();
  await page.getByLabel("Your email (optional)").fill("joy@example.com");
  await expect(page.getByLabel("Send me a confirmation")).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("the fund sheet has no serious violations", async ({ page }) => {
  await signIn(page);
  await card(page, "Pram fund").getByRole("button", { name: "Give cash" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("the suggest sheet has no serious violations", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Suggest a gift" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.getByLabel("What is the gift?").fill("towel");
  await expect(sheet.getByRole("status")).toHaveText("Already on the list: Hooded towels");
  await expectNoBlockingViolations(page);
});

test("a photo carousel on the list has no serious violations", async ({ page }) => {
  const created = await page.request.post("/api/admin/items", {
    data: {
      type: "gift",
      title: "Carousel gift",
      categoryId: 1,
      qty: 1,
      imageUrls: [1, 2, 3].map((n) => `https://example.com/a11y/${n}.jpg`),
    },
  });
  const { item } = await created.json();
  await page.request.post(`/api/admin/items/${item.id}/status`, { data: { status: "published" } });
  await page.route(
    (url) => url.pathname === "/img/r",
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
          "base64",
        ),
      }),
  );
  await signIn(page);
  await expect(page.getByRole("region", { name: "Photos of Carousel gift" })).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("Your gifts has no serious violations", async ({ page }) => {
  await signIn(page);
  const claim = await page.request.post("/api/claims", {
    data: { itemId: 5, name: "Auntie Joy" },
  });
  expect(claim.status()).toBe(201);
  await page.goto("/your-gifts");
  await expect(page.getByRole("heading", { name: "Bottle steriliser" })).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("the email link form has no serious violations", async ({ page }) => {
  await signIn(page);
  await page.goto("/your-gifts");
  await page.getByRole("button", { name: "Get your link by email" }).click();
  await expect(page.getByLabel("Your email")).toBeVisible();
  await expectNoBlockingViolations(page);
});

const adminPages = {
  "/admin": "Items",
  "/admin/share": "Share invite",
  "/admin/items/5": "Bottle steriliser",
  "/admin/categories": "Categories",
  "/admin/guests": "Guests",
  "/admin/suggestions": "Suggestions",
  "/admin/page": "Front page",
  "/admin/settings": "Settings",
  "/admin/activity": "Activity",
} as const;

test("the PIN change dialog has no serious violations", async ({ page }) => {
  await page.goto("/admin/settings");
  await page.getByText("Change family PIN").click();
  await page.getByLabel("New PIN", { exact: true }).fill("4821");
  await expectNoBlockingViolations(page);
  await page.getByRole("button", { name: "Change PIN…" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectNoBlockingViolations(page);
});

for (const [path, name] of Object.entries(adminPages)) {
  test(`${path} has no serious violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("main")).toContainText(name);
    await expectNoBlockingViolations(page);
  });
}
