// The top of Spanwire's app window on macOS (#363), in WebKit as in the app: Spanwire/native puts the window's buttons from 20 px to
// 80 px, centered in the 52 px top row. The side bar's mark keeps a 16 px gap after them and sits on their center line; in full screen
// the buttons are gone and so is their room.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

const BUTTONS_END = 80;
const GAP = 16;
const ROW_CENTER = 26;

/** The page as the app's bridge marks it on macOS (Spanwire/native's bridge.js), optionally in full screen. */
async function asTheMacApp(page: Page, fullscreen = false) {
  // Once the page's own <html> is parsed, as the bridge does.
  await page.addInitScript(full => {
    document.addEventListener("DOMContentLoaded", () => document.documentElement.classList.add("spanwire-native", "macos", ...(full ? ["fullscreen"] : [])));
  }, fullscreen);
}

async function markBox(page: Page) {
  await page.goto("/sessions");
  const mark = page.getByRole("link", { name: "Spanwire, overview" }).locator("svg");
  await expect(mark).toBeVisible();
  return (await mark.boundingBox())!;
}

test("in the Mac app the side bar's mark keeps a gap after the window's buttons and sits on their center line", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await signInWithWorkspace(page, "titlebar@example.com", "Titlebar");
  await asTheMacApp(page);
  const box = await markBox(page);
  expect(box.x).toBeGreaterThanOrEqual(BUTTONS_END + GAP);
  expect(Math.abs(box.y + box.height / 2 - ROW_CENTER)).toBeLessThanOrEqual(1);
});

test("in full screen the side bar's mark takes back the buttons' room", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await signInWithWorkspace(page, "fullscreen@example.com", "Fullscreen");
  await asTheMacApp(page, true);
  expect((await markBox(page)).x).toBeLessThan(BUTTONS_END);
});
