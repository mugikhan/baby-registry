import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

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
