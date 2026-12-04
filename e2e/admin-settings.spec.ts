import { expect, test, type Browser } from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { signIn, submitPin } from "./helpers";
import { reseed } from "./db";

// These tests change the settings row in the one local D1 that every project shares.
// playwright.config.ts runs this file in its own project, after the others finish.
test.describe.configure({ mode: "serial" });

test.use({ extraHTTPHeaders: { [ACCESS_HEADER]: signAccessToken() } });

test.afterEach(() => {
  reseed();
});

test("an edited heading and welcome message show to guests", async ({ page, browser, baseURL }) => {
  await page.goto("/admin/page");
  await expect(page.getByRole("heading", { level: 1, name: "Front page" })).toBeVisible();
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
  await page.goto("/admin/page");
  await page.getByLabel("Page heading").fill("   ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a heading")).toBeVisible();
});

async function openGuest(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL: baseURL ?? "" });
  const guestPage = await context.newPage();
  await signIn(guestPage);
  return { context, guestPage };
}

test("a due date shows to guests with the weeks to go", async ({ page, browser, baseURL }) => {
  await page.goto("/admin/page");
  const due = page.getByRole("region", { name: "Due section" });
  await due.getByLabel("Show on page").check();
  await due.getByLabel("Due date").fill("2027-03-14");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  const { context, guestPage } = await openGuest(browser, baseURL);
  await expect(guestPage.getByRole("heading", { name: "Due on" })).toBeVisible();
  await expect(guestPage.getByText("14 March 2027")).toBeVisible();
  await expect(guestPage.getByText(/\d+ weeks to go|Any day now/)).toBeVisible();
  await context.close();
});

test("a visible due section without a date stays off the guest page", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/admin/page");
  await page.getByRole("region", { name: "Due section" }).getByLabel("Show on page").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  const { context, guestPage } = await openGuest(browser, baseURL);
  await expect(guestPage.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(guestPage.getByRole("heading", { name: "Due on" })).toHaveCount(0);
  await context.close();
});

test("a reordered, hidden and added section shows on the guest page", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/admin/page");
  await page.getByLabel("Welcome message").fill("Welcome, family.");
  await page.getByRole("button", { name: "Move down Welcome section" }).click();
  await page.getByRole("button", { name: "Move down Welcome section" }).click();
  await page.getByRole("button", { name: "Add a text block" }).click();
  await page.getByLabel("Text block 1 heading").fill("Parking");
  await page.getByLabel("Text block 1 body").fill("Use the side gate.");
  await page.getByRole("region", { name: "Heading section" }).getByLabel("Show on page").uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  const { context, guestPage } = await openGuest(browser, baseURL);
  const welcome = guestPage.getByText("Welcome, family.");
  await expect(welcome).toBeVisible();
  await expect(guestPage.getByRole("heading", { level: 1 })).toHaveCount(0);
  await expect(guestPage.getByRole("heading", { name: "Parking" })).toBeVisible();
  await expect(guestPage.getByText("Use the side gate.")).toBeVisible();
  await expect(guestPage.getByRole("link", { name: /Your gifts/ })).toBeVisible();
  const card = guestPage.locator("main ul > li").first();
  const cardBox = await card.boundingBox();
  const welcomeBox = await welcome.boundingBox();
  expect(cardBox && welcomeBox && cardBox.y < welcomeBox.y).toBe(true);
  await context.close();
});

test("the preview is inert and shows placeholders for empty fields", async ({ page }) => {
  await page.goto("/admin/page");
  const preview = page.getByTestId("front-page-preview");
  await expect(page.getByRole("heading", { name: "Preview" })).toBeVisible();
  await expect(preview).toHaveAttribute("inert", "");
  await expect(preview.getByText("Welcome message")).toBeVisible();
  await expect(preview.getByText("Item name")).toHaveCount(3);
  await expect(preview.getByText("Due date")).toHaveCount(0);

  await page.getByLabel("Page heading").fill("");
  await expect(preview.getByText("Page heading")).toBeVisible();
  await page.getByLabel("Description").fill("");
  await expect(preview.getByText("Description")).toBeVisible();
  await page.getByRole("region", { name: "Due section" }).getByLabel("Show on page").check();
  await expect(preview.getByText("Due date")).toBeVisible();
  await page.getByRole("button", { name: "Add a text block" }).click();
  await expect(preview.getByText("Text block heading")).toBeVisible();

  await page.getByLabel("Page heading").fill("Naledi & Sipho");
  await expect(preview.getByText("Naledi & Sipho")).toBeVisible();
  await page.getByRole("region", { name: "Welcome section" }).getByLabel("Show on page").uncheck();
  await expect(preview.getByText("Welcome message")).toHaveCount(0);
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
  await page.getByText("Change family PIN").click();
  await page.getByLabel("New PIN", { exact: true }).fill("48");
  await page.getByRole("button", { name: "Change PIN…" }).click();
  await expect(page.getByText("Use exactly 4 digits")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByLabel("New PIN", { exact: true }).fill(NEW_PIN);
  await page.getByRole("button", { name: "Change PIN…" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(NEW_PIN);
  await expect(dialog.getByRole("button", { name: "Keep the current PIN" })).toBeFocused();
  await dialog.getByRole("button", { name: "Change PIN", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("PIN changed");
  await expect(page.locator("details")).not.toHaveAttribute("open", "");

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

test("the PIN section starts closed and Keep leaves the PIN alone", async ({ page }) => {
  await page.goto("/admin/settings");
  const details = page.locator("details");
  await expect(details).not.toHaveAttribute("open", "");
  await expect(page.getByLabel("New PIN", { exact: true })).toBeHidden();
  await page.getByText("Change family PIN").click();
  await page.getByLabel("New PIN", { exact: true }).fill(NEW_PIN);
  let changed = false;
  await page.route("**/api/admin/settings/pin", (route) => {
    changed = true;
    return route.continue();
  });
  await page.getByRole("button", { name: "Change PIN…" }).click();
  await page.getByRole("button", { name: "Keep the current PIN" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(changed).toBe(false);
  const invite = await page.request.get("/api/admin/invite");
  expect((await invite.json()).text).toContain("The family PIN is 2027.");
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
