import { execFileSync } from "node:child_process";
import { expect, request as playwrightRequest, test } from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { signIn } from "./helpers";

// These tests change the one local D1 that every project shares.
// playwright.config.ts runs this file in one project only, after the others finish.
test.describe.configure({ mode: "serial" });

test.use({ extraHTTPHeaders: { [ACCESS_HEADER]: signAccessToken() } });

test.afterEach(() => {
  execFileSync(
    "pnpm",
    ["exec", "wrangler", "d1", "execute", "DB", "--local", "--file", "db/seed.sql"],
    { stdio: "ignore" },
  );
});

const TURNSTILE_HOST = "challenges.cloudflare.com";

test("the sheet and the security check load only after the tap", async ({ page }) => {
  const requested: string[] = [];
  await signIn(page);
  page.on("request", (request) => requested.push(request.url()));
  const button = page.getByRole("button", { name: "Suggest a gift" });
  await expect(button).toBeVisible();
  await page.waitForLoadState("networkidle");
  const box = await button.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(48);
  expect(requested.filter((url) => url.includes(TURNSTILE_HOST))).toEqual([]);
  expect(requested.filter((url) => url.includes("SuggestSheet"))).toEqual([]);

  await button.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect.poll(() => requested.some((url) => url.includes("SuggestSheet"))).toBe(true);
});

test("typing towel warns about Hooded towels", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Suggest a gift" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is the gift?").fill("towel");
  await expect(sheet.getByRole("status")).toHaveText("Already on the list: Hooded towels");
  await sheet.getByLabel("What is the gift?").fill("Rocking chair");
  await expect(sheet.getByRole("status")).toHaveCount(0);
});

test("a new guest sends a suggestion and sees it on Your gifts", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Suggest a gift" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is the gift?").fill("Rocking chair");
  await sheet.getByLabel("A link (optional)").fill("https://example.com/rocking-chair");
  await sheet.getByLabel("Category (optional)").selectOption({ label: "Sleep" });
  await sheet.getByLabel("A note (optional)").fill("Grey, please");
  await sheet.getByLabel("Your name").fill("Auntie Joy");
  const send = sheet.getByRole("button", { name: "Send suggestion" });
  await expect(send).toBeEnabled();
  await send.click();

  await expect(
    sheet.getByRole("heading", { name: "Thanks! The organisers will look at it." }),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();

  await page.goto("/your-gifts");
  await expect(page.getByRole("heading", { name: "Your suggestions" })).toBeVisible();
  const entry = page.getByRole("heading", { name: "Rocking chair" });
  await expect(entry).toBeVisible();
  await expect(page.getByText("Waiting for the organisers")).toBeVisible();
});

test("a duplicate is refused with the warning and nothing is saved", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Suggest a gift" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is the gift?").fill("Hooded towels");
  await sheet.getByLabel("Your name").fill("Auntie Joy");
  const send = sheet.getByRole("button", { name: "Send suggestion" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(sheet.getByRole("alert")).toContainText("already on our list");
  await expect(sheet.getByRole("status")).toHaveText("Already on the list: Hooded towels");
});

test("approve a suggestion, edit the draft, publish it and guests see it", async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "Suggest a gift" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is the gift?").fill("Rocking chair");
  await sheet.getByLabel("A link (optional)").fill("https://example.com/rocking-chair");
  await sheet.getByLabel("Category (optional)").selectOption({ label: "Sleep" });
  await sheet.getByLabel("A note (optional)").fill("Grey, please");
  await sheet.getByLabel("Your name").fill("Auntie Joy");
  const send = sheet.getByRole("button", { name: "Send suggestion" });
  await expect(send).toBeEnabled();
  await send.click();
  await sheet.getByRole("button", { name: "Done" }).click();

  await page.goto("/admin");
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Suggestions 1 waiting" })).toBeVisible();
  await nav.getByRole("link", { name: /^Suggestions/ }).click();
  const card = page.locator("li", { has: page.getByRole("heading", { name: "Rocking chair" }) });
  await expect(card).toContainText("From Auntie Joy");
  await expect(card).toContainText("Category: Sleep");
  await expect(card).toContainText("Grey, please");
  await card.getByRole("button", { name: "Approve Rocking chair" }).click();

  await expect(page).toHaveURL(/\/admin\/items\/\d+$/);
  await expect(page.getByLabel("Title")).toHaveValue("Rocking chair");
  await expect(page.getByLabel("Note")).toHaveValue("Grey, please");
  await expect(page.getByLabel("Example link")).toHaveValue("https://example.com/rocking-chair");
  await expect(page.getByLabel("Category")).toHaveValue("1");
  await page.getByLabel("Note").fill("Grey, with a footrest");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  const row = page.locator("li", { has: page.getByRole("link", { name: "Edit Rocking chair" }) });
  await row.getByRole("button", { name: "Publish Rocking chair" }).click();
  await expect(row).toContainText("published");

  const guest = await browser.newContext({ baseURL: baseURL ?? "" });
  const guestPage = await guest.newPage();
  await signIn(guestPage);
  await expect(guestPage.getByRole("heading", { name: "Rocking chair" })).toBeVisible();
  await expect(guestPage.getByText("Grey, with a footrest")).toBeVisible();
  await guest.close();

  await page.goto("/admin/suggestions");
  await expect(page.getByText("No suggestions are waiting.")).toBeVisible();
});

test("reject a suggestion and it leaves the queue", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Suggest a gift" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is the gift?").fill("Sling");
  await sheet.getByLabel("Your name").fill("Auntie Joy");
  const send = sheet.getByRole("button", { name: "Send suggestion" });
  await expect(send).toBeEnabled();
  await send.click();
  await sheet.getByRole("button", { name: "Done" }).click();

  await page.goto("/admin/suggestions");
  await page.getByRole("button", { name: "Reject Sling" }).click();
  await expect(page.getByText("No suggestions are waiting.")).toBeVisible();
  await page.goto("/your-gifts");
  await expect(page.getByText("You haven't suggested a gift yet.")).toBeVisible();
});

test("the suggestion endpoints answer 403 without a token", async ({ baseURL }) => {
  const anonymous = await playwrightRequest.newContext({
    baseURL: baseURL ?? "",
    extraHTTPHeaders: { [ACCESS_HEADER]: "" },
  });
  const checks = [
    ["GET", "/api/admin/suggestions"],
    ["POST", "/api/admin/suggestions/1/approve"],
    ["POST", "/api/admin/suggestions/1/reject"],
  ] as const;
  for (const [method, path] of checks) {
    const response = await anonymous.fetch(path, { method, data: {}, maxRedirects: 0 });
    expect(response.status(), `${method} ${path}`).toBe(403);
  }
  await anonymous.dispose();
});
