import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { linkIn, readOutbox } from "./email-outbox";
import { signIn, useOwnClient } from "./helpers";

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

async function requestLink(page: Page, email: string) {
  await page.goto("/your-gifts");
  await page.getByRole("button", { name: "Get your link by email" }).click();
  await page.getByLabel("Your email").fill(email);
  const send = page.getByRole("button", { name: "Email me a link" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByText("If that email is on our list, we've sent a link.")).toBeVisible();
}

test("a fresh browser asks for a link, reads it from the outbox and sees the gifts", async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page);
  const give = await page.request.post("/api/funds", {
    data: { itemId: 2, name: "Auntie Joy", email: "Joy@Example.com" },
  });
  expect(give.status()).toBe(201);
  expect(readOutbox()).toEqual([]);

  const fresh = await browser.newContext({ baseURL: baseURL ?? "" });
  const freshPage = await fresh.newPage();
  await signIn(freshPage);
  await freshPage.goto("/your-gifts");
  await expect(freshPage.getByText("You haven't picked a gift yet")).toBeVisible();
  await requestLink(freshPage, "joy@example.com");
  await fresh.close();

  await expect.poll(() => readOutbox().length).toBe(1);
  const [row] = readOutbox();
  expect(row?.to_address).toBe("joy@example.com");
  expect(row?.subject).toBe("Your baby shower gifts");
  expect(row?.text).toContain("7 days");

  const third = await browser.newContext({ baseURL: baseURL ?? "" });
  const thirdPage = await third.newPage();
  await useOwnClient(thirdPage);
  await thirdPage.goto(row ? linkIn(row) : "/");
  await expect(thirdPage).toHaveURL(/\/your-gifts$/);
  await expect(thirdPage.getByRole("heading", { name: "Pram fund" })).toBeVisible();
  await third.close();
});

test("an unknown email gets the same message and no email", async ({ page }) => {
  await signIn(page);
  await requestLink(page, "nobody@example.com");
  await page.waitForTimeout(1000);
  expect(readOutbox()).toEqual([]);
});

test("the request form is hidden once the guest has a gift", async ({ page }) => {
  await signIn(page);
  const claim = await page.request.post("/api/claims", { data: { itemId: 5, name: "Auntie Joy" } });
  expect(claim.status()).toBe(201);
  await page.goto("/your-gifts");
  await expect(page.getByRole("heading", { name: "Bottle steriliser" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Get your link by email" })).toHaveCount(0);
});

test("the email endpoint answers 429 after 3 requests for one address", async ({ page }) => {
  await signIn(page);
  await page.goto("/your-gifts");
  const post = () =>
    page.request.post("/api/me/email-link", {
      data: { email: "limit@example.com", turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" },
    });
  for (let i = 0; i < 3; i++) expect((await post()).status()).toBe(202);
  const blocked = await post();
  expect(blocked.status()).toBe(429);
});
