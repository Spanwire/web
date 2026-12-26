// Images in a prompt on a phone (Spanwire #299): the button, the thumbnails and the sent image fit its width.
import { expect, test } from "./fixtures";
import { openSession, pick, png, prompts } from "./images";

test("on a phone an image is added, removed and sent within the screen's width", async ({ page, baseURL }) => {
  const st = await openSession(page, baseURL!, "phone-images@example.com", "phone-image-box");
  const files = await Promise.all([1, 2, 3, 4, 5, 6].map(n => png(page, `photo-${n}.png`, 1200, 900)));
  await pick(page, files);
  const thumbnails = page.getByTestId("composer-image");
  await expect(thumbnails.getByRole("img")).toHaveCount(6);
  await page.getByRole("button", { name: "Remove photo-1.png" }).tap();
  await expect(thumbnails).toHaveCount(5);
  await page.getByRole("button", { name: "Send" }).tap();
  await expect.poll(() => prompts(st).map(p => p.length)).toEqual([5]);
  await expect(page.getByRole("img", { name: "Image you sent" })).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await st.disconnect();
});
