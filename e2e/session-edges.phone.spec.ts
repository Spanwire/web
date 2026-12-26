// The session page at a phone's edges (Spanwire/web #56), in WebKit as in the iPhone app: the composer at the foot of a short conversation,
// controls clear of the clock and the home indicator while the colours reach every edge, and the header and the newest turn in view over
// an open keyboard. A headless browser has neither safe areas nor a keyboard: the test gives the page an iPhone's (globals.css: --safe-*)
// and a visual viewport as WKWebView's keyboard leaves it.
import { expect, test, type Page } from "./fixtures";
import { connectDrivenStation } from "./seed";
import { type FakeStation, fixture } from "../tests/fake-station";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const CLOCK = 59;
const HOME = 34;
const KEYBOARD = 300;

/** Signs in and opens the page of a session waiting on a permission, on a screen with a clock and a home indicator; `before` runs before the page opens. */
async function openAtTheEdges(page: Page, baseURL: string, email: string, before?: (st: FakeStation) => Promise<void>) {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=/sessions`);
  const st = await connectDrivenStation(page, baseURL, "edge-box");
  await before?.(st);
  await page.goto(`/sessions/edge-box/${SESSION}`);
  await expect(page.getByTestId("driven-session")).toHaveAttribute("data-live", "live");
  await page.addStyleTag({ content: `html { --safe-top: ${CLOCK}px !important; } html:not([data-keyboard]) { --safe-bottom: ${HOME}px !important; }` });
  return st;
}

/** The visual viewport as a keyboard of `covers` px leaves it, the page panned up by `pan`; no keyboard with 0. */
const keyboard = (page: Page, covers: number, pan = 0) =>
  page.evaluate(
    ([covers, pan]) => {
      const v = window.visualViewport!;
      Object.defineProperty(v, "height", { configurable: true, value: document.documentElement.clientHeight - covers! });
      Object.defineProperty(v, "pageTop", { configurable: true, value: pan });
      v.dispatchEvent(new Event("resize"));
    },
    [covers, pan],
  );

const edges = async (page: Page) => {
  const header = (await page.getByRole("main").locator("header").boundingBox())!;
  const bar = (await page.getByRole("form", { name: "Prompt" }).boundingBox())!;
  return { top: header.y, foot: bar.y + bar.height };
};

test("the composer is at the foot, clear of the home indicator, and stays over the keyboard with the header in view", async ({ page, baseURL }) => {
  const st = await openAtTheEdges(page, baseURL!, "edges@example.com");
  const screen = page.viewportSize()!.height;
  await expect.poll(async () => (await edges(page)).top).toBe(CLOCK);
  const { foot } = await edges(page);
  expect(foot).toBeLessThanOrEqual(screen - HOME);
  expect(foot).toBeGreaterThan(screen - HOME - 24);

  await page.getByRole("textbox", { name: "Prompt" }).focus();
  await keyboard(page, KEYBOARD, 80);
  // The page was panned up by 80: what is visible starts there, and the header stands under the clock in it.
  await expect.poll(async () => (await edges(page)).top).toBe(80 + CLOCK);
  const typing = await edges(page);
  expect(typing.foot).toBeLessThanOrEqual(80 + screen - KEYBOARD);
  expect(typing.foot).toBeGreaterThan(80 + screen - KEYBOARD - 24);
  // The newest turn stays in view: assistant-ui followed the shorter page to its end.
  const left = () => page.getByTestId("session-thread").evaluate(e => e.scrollHeight - e.scrollTop - e.clientHeight);
  await expect.poll(left).toBeLessThanOrEqual(1);

  await keyboard(page, 0);
  await expect.poll(async () => edges(page)).toEqual({ top: CLOCK, foot });
  await st.disconnect();
});

test("the side bar and its shade fill the screen, their controls clear of the clock and the home indicator", async ({ page, baseURL }) => {
  const st = await openAtTheEdges(page, baseURL!, "edge-side@example.com");
  const { height, width } = page.viewportSize()!;
  await page.getByRole("button", { name: "Open the side bar" }).tap();
  const drawer = page.getByRole("dialog", { name: "Side bar" });
  await expect.poll(() => drawer.boundingBox()).toMatchObject({ x: 0, y: 0, height });
  expect(await page.locator('[data-slot="sheet-overlay"]').boundingBox()).toEqual({ x: 0, y: 0, width, height });
  expect((await drawer.getByRole("button", { name: "Close the side bar" }).boundingBox())!.y).toBeGreaterThanOrEqual(CLOCK);
  const account = (await drawer.getByRole("button", { name: /^Account menu for / }).boundingBox())!;
  expect(account.y + account.height).toBeLessThanOrEqual(height - HOME);
  await st.disconnect();
});

/** The permission with its options, before the page opens: the hub asks a page once per request, with what it knows then. */
async function asksPermission(st: FakeStation) {
  expect((await st.postACP(fixture("acp-batch.json"))).status).toBeLessThan(300);
  // The batch also asks a question; the snapshot, which leaves it out, settles it.
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);
}

test("an answer and a sent message show in the conversation, not as toasts, and a screen reader hears them", async ({ page, baseURL }) => {
  const st = await openAtTheEdges(page, baseURL!, "quiet@example.com", asksPermission);
  await page.getByTestId("needs-you").getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByTestId("answered")).toContainText(/Answered by \S+\./);
  await expect(page.getByTestId("needs-you")).toHaveCount(0);
  await expect(page.getByTestId("heard")).toHaveText("Answered.");

  await page.getByRole("textbox", { name: "Prompt" }).fill("Also run the linter.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByTestId("timeline-user").filter({ hasText: "Also run the linter." })).toBeVisible();
  await expect(page.getByTestId("heard")).toHaveText("Sent.");
  await expect(page.getByTestId("toast")).toHaveCount(0);
  await st.disconnect();
});
