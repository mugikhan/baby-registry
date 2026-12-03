import { expect, request as playwrightRequest, test } from "@playwright/test";
import { ACCESS_HEADER, signAccessToken } from "./access-token";
import { FAMILY_PIN, signIn } from "./helpers";

test.use({ extraHTTPHeaders: { [ACCESS_HEADER]: signAccessToken() } });

const INVITE =
  "You're invited to Ayesha & Mughees' baby shower on 30 Jan 2027. See the gift list and pick something: http://localhost:3000/ The family PIN is " +
  `${FAMILY_PIN}.`;

test("the invite endpoint returns the text with no-store", async ({ request }) => {
  const response = await request.get("/api/admin/invite");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(await response.json()).toEqual({ text: INVITE });
});

test("the invite endpoint answers 403 without a token", async ({ baseURL }) => {
  const anonymous = await playwrightRequest.newContext({
    baseURL: baseURL ?? "",
    extraHTTPHeaders: { [ACCESS_HEADER]: "" },
  });
  expect((await anonymous.get("/api/admin/invite")).status()).toBe(403);
  await anonymous.dispose();
});

test("the share card shows the message and a pre-filled WhatsApp link", async ({ page }) => {
  await page.goto("/admin/share");
  await expect(page.getByRole("heading", { name: "Share invite" })).toBeVisible();
  await expect(page.getByLabel("Invite message")).toHaveValue(INVITE);
  const link = page.getByRole("link", { name: "Share on WhatsApp" });
  await expect(link).toHaveAttribute("href", `https://wa.me/?text=${encodeURIComponent(INVITE)}`);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const box = await link.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(48);
});

test("the items page has no share control", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Items", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Share on WhatsApp" })).toHaveCount(0);
});

test("Copy message puts the text on the clipboard", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (text: string) => {
          Object.defineProperty(window, "copiedText", { value: text, configurable: true });
          return Promise.resolve();
        },
      },
    });
  });
  await page.goto("/admin/share");
  await page.getByRole("button", { name: "Copy message" }).click();
  await expect(page.getByText("Message copied")).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, "copiedText"))).toBe(INVITE);
});

test("guest pages have no share control", async ({ page }) => {
  await signIn(page);
  for (const path of ["/", "/your-gifts"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByText("Share on WhatsApp")).toHaveCount(0);
  }
});
