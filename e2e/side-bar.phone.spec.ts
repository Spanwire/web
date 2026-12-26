// The side bar on a phone (issues #235, #236 and #62, ADR 0059), in WebKit as on an iPhone: a drawer from the left, as in the Claude and
// ChatGPT apps; only the page scrolls, and no page is wider than the screen, the Stations page with its sessions above all.
import { expect, test, type Page } from "./fixtures";
import { connectDrivenStation, signInWithWorkspace } from "./seed";

/** What aria-current says of the page one is on. */
const CURRENT = ["aria-current", "page"] as const;
const OPEN = "Open the side bar";
const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const PAGES = [
  "/",
  "/sessions",
  `/sessions/devbox/${SESSION}`,
  "/agents",
  "/messages",
  "/workspaces",
  "/notifications",
  "/account",
  "/tokens",
  "/organizations",
];

/** How far the widest element on the page reaches past the right edge of the window (0 or less: nothing sticks out). */
const overflow = (page: Page) =>
  page.evaluate(() => Math.max(...[...document.querySelectorAll("body *")].map(e => e.getBoundingClientRect().right - window.innerWidth)));

test("the side bar is a drawer: the menu button opens it, and going to a page closes it", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "bo@example.com", "Pocket");
  await connectDrivenStation(page, baseURL!, "devbox");
  await page.goto("/sessions");
  await expect(page.getByRole("complementary", { name: "Side bar" })).toBeHidden();
  await page.getByRole("button", { name: OPEN }).tap();
  const drawer = page.getByRole("dialog", { name: "Side bar" });
  const nav = drawer.getByRole("navigation", { name: "Navigation" });
  await expect(nav.getByRole("link", { name: "Stations", exact: true })).toHaveAttribute(...CURRENT);
  await expect(drawer.getByRole("button", { name: "New", exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: /^Account menu for / })).toBeVisible();
  // The session that waits on the person opens its page; the drawer closes, and marks it the next time.
  await nav.getByRole("link", { name: /Fix the flaky login test/ }).tap();
  await expect(page).toHaveURL(new RegExp(`/sessions/[^/]+/${SESSION}$`));
  await expect(drawer).toBeHidden();
  await page.getByRole("button", { name: OPEN }).tap();
  await expect(nav.getByRole("link", { name: /Fix the flaky login test/ })).toHaveAttribute(...CURRENT);
  await nav.getByRole("link", { name: "Agents", exact: true }).tap();
  await expect(page).toHaveURL(/\/agents$/);
  await expect(drawer).toBeHidden();
});

test("the drawer fills the screen's height: from below the status bar to the home bar, the account row at the bottom", async ({ page }) => {
  await signInWithWorkspace(page, "kim@example.com", "Reach");
  await page.goto("/");
  await page.getByRole("button", { name: OPEN }).tap();
  const drawer = page.getByRole("dialog", { name: "Side bar" });
  await expect(drawer).toBeVisible();
  // The drawer stands as tall as the page's visible height (globals.css: --app-height, kept by components/shell/visible-area.ts), so
  // with no keyboard up it reaches from the top of the screen to its bottom, and the account row at its foot is clear of the home
  // indicator, within a thumb's reach (#62).
  const height = await page.evaluate(() => window.innerHeight);
  await expect
    .poll(async () => {
      const box = (await drawer.boundingBox())!;
      return box.y + box.height;
    })
    .toBeGreaterThanOrEqual(height - 2);
  expect((await drawer.boundingBox())!.y).toBeLessThanOrEqual(1);
  const account = (await drawer.getByRole("button", { name: /^Account menu for / }).boundingBox())!;
  expect(height - (account.y + account.height)).toBeLessThanOrEqual(120);
});

test("no page is wider than the screen, and every action on the Stations page is within reach", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "dee@example.com", "Narrow");
  await connectDrivenStation(page, baseURL!, "devbox");
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: OPEN })).toBeVisible();
    expect(await overflow(page), path).toBeLessThanOrEqual(1);
  }
  // On both tabs, the station's Start session and every ⋯ menu sit inside the screen, not past its right edge.
  const width = page.viewportSize()!.width;
  for (const [path, least] of [
    ["/sessions", 2],
    ["/sessions/devbox", 4],
  ] as const) {
    await page.goto(path);
    // The page shows its stations once it has read them.
    await expect(page.getByRole("button", { name: /^More for / }).first()).toBeVisible();
    const buttons = [...(await page.getByRole("link", { name: "Start session" }).all()), ...(await page.getByRole("button", { name: /^More for / }).all())];
    expect(buttons.length, path).toBeGreaterThanOrEqual(least);
    for (const button of buttons) {
      await button.scrollIntoViewIfNeeded();
      const box = (await button.boundingBox())!;
      expect(box.x + box.width, path).toBeLessThanOrEqual(width);
    }
  }
});

test("only the page scrolls: its header stays where it is", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "eve@example.com", "Tall");
  await connectDrivenStation(page, baseURL!, "devbox");
  // A short screen, so the station and its three sessions are taller than it.
  await page.setViewportSize({ width: 390, height: 520 });
  await page.goto("/sessions/devbox");
  const menu = page.getByRole("button", { name: OPEN });
  const before = (await menu.boundingBox())!.y;
  await page
    .getByRole("button", { name: /^More for / })
    .last()
    .scrollIntoViewIfNeeded();
  await expect(page.getByTestId("station")).not.toBeInViewport();
  await expect(page.getByRole("button", { name: "Start session" })).toBeInViewport();
  expect((await menu.boundingBox())!.y).toEqual(before);
});
