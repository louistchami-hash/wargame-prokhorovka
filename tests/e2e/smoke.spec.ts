import { expect, test } from "@playwright/test";

test("la page ouvre une scène Pixi sans erreur", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/");
  await page.waitForFunction(() => !!(window as unknown as { __pixiApp?: unknown }).__pixiApp);
  await expect(page.locator("#app canvas")).toHaveCount(1);
  expect(errors).toEqual([]);
});
