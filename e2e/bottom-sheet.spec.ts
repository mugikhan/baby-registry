import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const KEYBOARD_HEIGHT = 300;

// Headless browsers show no keyboard, so fake the visual viewport the way iOS Safari reports it.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const fake = Object.assign(new EventTarget(), { height: 0, width: 0, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
    Object.assign(window, {
      showKeyboard: (height: number) => {
        fake.height = window.innerHeight - height;
        fake.dispatchEvent(new Event("resize"));
      },
      hideKeyboard: () => {
        fake.height = window.innerHeight;
        fake.dispatchEvent(new Event("resize"));
      },
    });
    fake.height = window.innerHeight;
  });
});

test("the reserve sheet sits above the keyboard and returns to the bottom when it closes", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "I'll bring this" }).first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Your name")).toBeFocused();

  await page.evaluate((height) => {
    Reflect.get(window, "showKeyboard")(height);
  }, KEYBOARD_HEIGHT);
  const viewportHeight = page.viewportSize()?.height ?? 0;
  const sheetBottom = async () => {
    const box = await sheet.boundingBox();
    return Math.round((box?.y ?? 0) + (box?.height ?? 0));
  };
  await expect.poll(sheetBottom).toBe(viewportHeight - KEYBOARD_HEIGHT);

  const email = sheet.getByLabel("Your email (optional)");
  await email.focus();
  await expect
    .poll(async () => {
      const box = await email.boundingBox();
      return (box?.y ?? 0) + (box?.height ?? 0);
    })
    .toBeLessThanOrEqual(viewportHeight - KEYBOARD_HEIGHT);

  await page.evaluate(() => {
    Reflect.get(window, "hideKeyboard")();
  });
  await expect.poll(sheetBottom).toBe(viewportHeight);
});
