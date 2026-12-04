import { expect, test, type Page } from "@playwright/test";
import { FAMILY_PIN, signIn, submitPin, useOwnClient } from "./helpers";

test.beforeEach(async ({ page }) => {
  await useOwnClient(page);
});

test("a visitor with no cookie is sent to the PIN page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/pin\?next=%2F$/);
  await expect(page.getByRole("heading", { level: 1, name: "Enter the family PIN" })).toBeVisible();
  await expect(page.getByLabel("Family PIN")).toHaveAttribute("inputmode", "numeric");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("the stork delivers on the first visit only", async ({ page }) => {
  await page.goto("/pin");
  await expect(page.locator(".stork")).toHaveAttribute("data-stork", "deliver");
  await expect(page.locator(".stork")).toHaveAttribute("aria-hidden", "true");
  await page.reload();
  await expect(page.locator(".stork")).toHaveAttribute("data-stork", "rest");
});

test("a wrong PIN shows a message and stays on the PIN page", async ({ page }) => {
  await page.goto("/pin");
  await submitPin(page, "0000");
  await expect(page).toHaveURL(/\/pin/);
  await expect(page.getByRole("alert")).toHaveText(
    "That PIN didn't work. Check the invite message and try again.",
  );
  await expect(page.getByLabel("Family PIN")).toBeFocused();
  await expect(page.getByLabel("Family PIN")).toHaveValue("");
});

test("the right PIN opens the list and a reload stays on it", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { level: 1, name: "Ayesha & Mughees" })).toBeVisible();
  await page.reload();
  await expect(page).not.toHaveURL(/\/pin/);
  await expect(page.getByRole("heading", { level: 1, name: "Ayesha & Mughees" })).toBeVisible();
});

test("a deep link returns to its path after the PIN", async ({ page }) => {
  await page.goto("/?q=cot");
  await expect(page).toHaveURL(/\/pin\?next=/);
  await submitPin(page, FAMILY_PIN);
  await expect(page).toHaveURL("/?q=cot");
});

test("the next parameter cannot leave the site", async ({ page }) => {
  await page.goto("/pin?next=https%3A%2F%2Fexample.com%2F");
  await submitPin(page, FAMILY_PIN);
  await expect(page).toHaveURL("/");
});

test("the session cookie is HttpOnly, Lax and lasts about 90 days", async ({ page }) => {
  await signIn(page);
  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name === "registry_session");
  expect(session).toBeDefined();
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  const days = ((session?.expires ?? 0) - Date.now() / 1000) / 86400;
  expect(days).toBeGreaterThan(89);
  expect(days).toBeLessThan(91);
});

test("a server function call with no cookie gets 401", async ({ request }) => {
  const response = await request.get("/_serverFn/anything");
  expect(response.status()).toBe(401);
});

test("a failed Turnstile check shows its message", async ({ page }) => {
  await useOwnClient(page, { "x-test-turnstile-fail": "1" });
  await page.goto("/pin");
  await submitPin(page, FAMILY_PIN);
  await expect(page.getByRole("alert")).toHaveText(
    "We couldn't check you're human. Please try again.",
  );
  await expect(page).toHaveURL(/\/pin/);
});

async function pasteInto(page: Page, text: string) {
  await page.getByLabel("Family PIN").evaluate((input, value) => {
    const data = new DataTransfer();
    data.setData("text", value);
    input.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, text);
}

async function openPinField(page: Page) {
  await page.goto("/pin");
  await expect(page.locator('[aria-hidden="true"] > div').first()).toBeVisible();
  const field = page.getByLabel("Family PIN");
  await field.focus();
  return field;
}

const boxDigits = (page: Page) => page.locator('[aria-hidden="true"] > div').allTextContents();

test("a pasted PIN with extra text fills all four boxes", async ({ page }) => {
  await openPinField(page);
  await pasteInto(page, "PIN 2027");
  await expect(page.getByLabel("Family PIN")).toHaveValue("2027");
  await expect.poll(() => boxDigits(page)).toEqual(["2", "0", "2", "7"]);
});

test("typing ignores non-digits and Backspace removes the last digit", async ({ page }) => {
  const field = await openPinField(page);
  await page.keyboard.type("2a0b2");
  await expect(field).toHaveValue("202");
  await expect.poll(() => boxDigits(page)).toEqual(["2", "0", "2", ""]);
  await page.keyboard.press("Backspace");
  await expect(field).toHaveValue("20");
});

test("focus moves to Continue after the fourth digit", async ({ page }) => {
  await openPinField(page);
  await page.keyboard.type("2027");
  await expect(page.getByRole("button", { name: "Continue" })).toBeFocused();
  await expect(page).toHaveURL(/\/pin/);
});
