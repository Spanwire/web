// iOS's "Add to Home Screen" follows the page's apple-touch-icon link (#262): it must give a 180 px PNG.
import { expect, test } from "./fixtures";

test("the apple-touch-icon link gives a 180 px PNG", async ({ page, request }) => {
  await page.goto("/sign-in");
  const href = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect(href).toBeTruthy();
  const response = await request.get(href ?? "");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
  const png = await response.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
});
