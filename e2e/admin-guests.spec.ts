import { execFileSync } from "node:child_process";
import {
  expect,
  request as playwrightRequest,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { signIn, useOwnClient } from "./helpers";

// These tests change the one local D1 that every project shares.
// playwright.config.ts runs this file in its own project, after the others finish.
test.describe.configure({ mode: "serial" });

test.use({ extraHTTPHeaders: { [ACCESS_HEADER]: signAccessToken() } });

const BASE = "http://localhost:3000";

function runSql(args: string[]) {
  execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", "--local", ...args], {
    stdio: "ignore",
  });
}

test.afterEach(() => runSql(["--file", "db/seed.sql"]));

const row = (page: Page, name: string): Locator => page.getByRole("row", { name });

async function addGuestData(browser: Browser) {
  const context = await browser.newContext({ baseURL: BASE });
  const guest = await context.newPage();
  await signIn(guest);
  const claim = await guest.request.post("/api/claims", {
    data: { itemId: 5, name: "Auntie Joy" },
  });
  expect(claim.status()).toBe(201);
  const fund = await guest.request.post("/api/funds", {
    data: { itemId: 2, email: "joy@example.com", message: "Congratulations, you two" },
  });
  expect(fund.status()).toBe(201);
  return { context, guest };
}

async function copyLinkByField(page: Page, name: string): Promise<string> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("blocked")) },
    });
  });
  await page.goto("/admin/guests");
  await row(page, name)
    .getByRole("button", { name: `Copy manage link for ${name}` })
    .click();
  const field = row(page, name).getByRole("textbox");
  await expect(field).toBeVisible();
  return field.inputValue();
}

test("the page lists a guest's gift, fund, email and message", async ({ page, browser }) => {
  const { context } = await addGuestData(browser);
  await page.goto("/admin");
  await page.getByRole("link", { name: "Guests" }).click();
  await expect(page).toHaveURL(/\/admin\/guests$/);

  const joy = row(page, "Auntie Joy");
  await expect(joy).toContainText("joy@example.com");
  await expect(joy).toContainText("Bottle steriliser");
  await expect(joy).toContainText("Pram fund");
  await expect(joy).toContainText("Congratulations, you two");
  await expect(row(page, "Aunty Naledi")).toContainText("Hooded towels");
  await context.close();
});

test("the search filters by name", async ({ page }) => {
  await page.goto("/admin/guests");
  await expect(row(page, "Gran")).toBeVisible();
  await page.getByLabel("Search by name").fill("nale");
  await expect(row(page, "Aunty Naledi")).toBeVisible();
  await expect(row(page, "Gran")).toHaveCount(0);
  await page.getByLabel("Search by name").fill("nobody");
  await expect(page.getByText("No guest matches that name.")).toBeVisible();
});

test("a reservation on an archived item shows an Archived badge", async ({ page }) => {
  runSql([
    "--command",
    "INSERT INTO claims (item_id, guest_id, note, created_at) VALUES (11, 4, NULL, 1795000000000)",
  ]);
  await page.goto("/admin/guests");
  const zinhle = row(page, "Aunty Zinhle");
  await expect(zinhle).toContainText("High chair");
  await expect(zinhle.getByText("Archived")).toBeVisible();
});

test("release asks first, then frees the gift on the guest list", async ({ page, browser }) => {
  const { context, guest } = await addGuestData(browser);
  await guest.goto("/");
  const steriliser = guest.locator("main ul > li", {
    has: guest.getByRole("heading", { name: "Bottle steriliser" }),
  });
  await expect(steriliser).toContainText("Taken by Auntie Joy");

  await page.goto("/admin/guests");
  await row(page, "Auntie Joy")
    .getByRole("button", { name: "Release Bottle steriliser for Auntie Joy" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Release Bottle steriliser for Auntie Joy?" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Keep" }).click();
  await expect(dialog).toBeHidden();
  await expect(row(page, "Auntie Joy")).toContainText("Bottle steriliser");

  await row(page, "Auntie Joy")
    .getByRole("button", { name: "Release Bottle steriliser for Auntie Joy" })
    .click();
  await dialog.getByRole("button", { name: "Yes, release" }).click();
  await expect(dialog).toBeHidden();
  await expect(row(page, "Auntie Joy")).not.toContainText("Bottle steriliser");
  await expect(row(page, "Auntie Joy")).toContainText("Pram fund");

  await guest.reload();
  await expect(steriliser).toContainText("Still needed");
  await context.close();
});

test("release takes a guest off a fund", async ({ page, browser }) => {
  const { context } = await addGuestData(browser);
  await page.goto("/admin/guests");
  await row(page, "Auntie Joy")
    .getByRole("button", { name: "Release Pram fund for Auntie Joy" })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, release" }).click();
  await expect(row(page, "Auntie Joy")).not.toContainText("Pram fund");
  await context.close();
});

test("a copied link logs a fresh browser in", async ({ page, browser }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/admin/guests");
  await row(page, "Aunty Naledi")
    .getByRole("button", { name: "Copy manage link for Aunty Naledi" })
    .click();
  await expect(page.getByRole("status")).toHaveText("Link copied, valid for 7 days");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/^http:\/\/localhost:3000\/m\/[A-Za-z0-9_-]{43}$/);

  const fresh = await browser.newContext({ baseURL: BASE });
  const freshPage = await fresh.newPage();
  await useOwnClient(freshPage);
  await freshPage.goto(link);
  await expect(freshPage).toHaveURL(/\/your-gifts$/);
  await expect(freshPage.getByText("Hooded towels")).toBeVisible();
  await fresh.close();
});

test("a blocked clipboard shows the link in a read-only field", async ({ page, browser }) => {
  const link = await copyLinkByField(page, "Aunty Naledi");
  await expect(page.getByRole("textbox", { name: /valid for 7 days/ })).toHaveAttribute(
    "readonly",
    "",
  );
  const fresh = await browser.newContext({ baseURL: BASE });
  const freshPage = await fresh.newPage();
  await useOwnClient(freshPage);
  await freshPage.goto(link);
  await expect(freshPage).toHaveURL(/\/your-gifts$/);
  await fresh.close();
});

test("an expired organiser link shows the friendly page", async ({ page, browser }) => {
  const link = await copyLinkByField(page, "Aunty Naledi");
  runSql(["--command", "UPDATE magic_links SET expires_at = 1 WHERE source = 'organiser'"]);

  const fresh = await browser.newContext({ baseURL: BASE });
  const freshPage = await fresh.newPage();
  await useOwnClient(freshPage);
  const response = await freshPage.goto(link);
  expect(response?.status()).toBe(404);
  await expect(
    freshPage.getByRole("heading", { name: "This link has expired or is wrong" }),
  ).toBeVisible();
  await fresh.close();
});

test("the CSV download has the right rows", async ({ page, browser }) => {
  const { context } = await addGuestData(browser);
  await page.goto("/admin/guests");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^guests-\d{4}-\d{2}-\d{2}\.csv$/);

  const response = await page.request.get("/api/admin/guests.csv");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/csv");
  expect(response.headers()["content-disposition"]).toMatch(
    /^attachment; filename="guests-\d{4}-\d{2}-\d{2}\.csv"$/,
  );
  const lines = (await response.text()).split("\r\n");
  expect(lines[0]).toBe("guest,email,type,item,item status,message,date");
  expect(lines).toContain(
    "Aunty Naledi,naledi@example.com,gift,Hooded towels,published,,2026-11-12",
  );
  expect(
    lines.some((line) => line.startsWith("Auntie Joy,joy@example.com,gift,Bottle steriliser")),
  ).toBe(true);
  expect(
    lines.some((line) => line.includes('cash,Pram fund,published,"Congratulations, you two"')),
  ).toBe(true);
  expect(lines).toContain("Aunty Zinhle,,gift,Travel cot,published,,2026-11-20");
  await context.close();
});

test("the page works at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/guests");
  const naledi = row(page, "Aunty Naledi");
  await expect(naledi).toBeVisible();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(fits).toBe(true);
  for (const button of [
    naledi.getByRole("button", { name: /^Release/ }),
    naledi.getByRole("button", { name: /^Copy manage link/ }),
  ]) {
    const box = await button.first().boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
  }
});

test("the table shows on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/admin/guests");
  await expect(page.getByRole("columnheader", { name: "Guest" })).toBeVisible();
});

test("the guest endpoints answer 403 without a token", async ({ baseURL }) => {
  // The project's default headers apply to new contexts too, so blank the token here.
  const anonymous = await playwrightRequest.newContext({
    baseURL: baseURL ?? "",
    extraHTTPHeaders: { [ACCESS_HEADER]: "" },
  });
  const calls = [
    ["GET", "/api/admin/guests"],
    ["GET", "/api/admin/guests.csv"],
    ["DELETE", "/api/admin/claims/1"],
    ["DELETE", "/api/admin/cash-gifts/1"],
    ["POST", "/api/admin/guests/1/link"],
    ["GET", "/admin/guests"],
  ] as const;
  for (const [method, path] of calls) {
    const response = await anonymous.fetch(path, { method });
    expect(response.status(), `${method} ${path}`).toBe(403);
  }
  await anonymous.dispose();
});

test("release answers 204 then 404", async ({ page }) => {
  expect((await page.request.delete("/api/admin/claims/1")).status()).toBe(204);
  expect((await page.request.delete("/api/admin/claims/1")).status()).toBe(404);
  expect((await page.request.delete("/api/admin/cash-gifts/1")).status()).toBe(204);
  expect((await page.request.delete("/api/admin/cash-gifts/abc")).status()).toBe(404);
});
