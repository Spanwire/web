// Every page's text meets WCAG AA contrast (4.5:1, 3:1 for large text), in the light and the dark theme (conventions: accessibility),
// measured by axe on the rendered page with a row selected where a page has an inspector, and by `measure` where axe can't tell.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { CONTRAST_SCRIPT } from "./contrast-measure";
import { seedMessage } from "./seed";

const PAGES = ["/sign-in", "/", "/agents", "/messages", "/sessions", "/workspaces", "/organizations", "/account", "/tokens", "/notifications", "/pair"];

/**
 * What falls under AA on the page as it is now, one line per element with its ratio and the ratio it needs: what axe finds, and what axe
 * can't judge (text over the graph's drawing, placeholders), measured here against the colour behind it.
 */
async function lowContrast(page: Page): Promise<string[]> {
  const { violations, incomplete } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  const found = violations.flatMap(v =>
    v.nodes.map(n => {
      const d = (n.any[0]?.data ?? {}) as { contrastRatio?: number; expectedContrastRatio?: string; fgColor?: string; bgColor?: string };
      return `${n.target.join(" ")}: ${d.contrastRatio} < ${d.expectedContrastRatio} (${d.fgColor} on ${d.bgColor})`;
    }),
  );
  const unsure = incomplete.flatMap(v => v.nodes.map(n => n.target.join(" ")));
  await page.addScriptTag({ content: CONTRAST_SCRIPT });
  const measured = await page.evaluate(sel => (window as unknown as { contrastMeasure: (s: string[]) => string[] }).contrastMeasure(sel), unsure);
  return [...found, ...measured];
}

/** Opens a page and, where it has a table with an inspector, selects the first row. */
async function open(page: Page, path: string) {
  await page.goto(path);
  const row = page.locator("[data-testid$='-row'] a, [data-testid='workspaces'] tbody a, [data-testid='organizations'] tbody a").first();
  if (["/agents", "/workspaces", "/organizations"].includes(path) && (await row.count())) {
    await row.click();
    await expect(page).toHaveURL(/[?&]id=/);
  }
  // The rain and the live lists settle before measuring.
  await page.waitForLoadState("networkidle").catch(() => {});
}

/** A station that never connected, added on the Sessions page; it is listed at once, without a reload. */
async function addStation(page: Page) {
  await page.goto("/sessions");
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("bench");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("station")).toHaveCount(1);
}

/** The sign-in page's contrast in `theme`, signed out in a browser context of its own. */
async function signedOutContrast(context: BrowserContext, baseURL: string, theme: string): Promise<string[]> {
  const out = await context.browser()!.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await out.addCookies([{ name: "theme", value: theme, url: baseURL }]);
  const p = await out.newPage();
  await p.goto("/sign-in");
  const found = await lowContrast(p);
  await out.close();
  return found;
}

/** One page's contrast in `theme`, each line headed by the theme and the page. */
async function pageContrast(page: Page, context: BrowserContext, baseURL: string, theme: string, path: string): Promise<string[]> {
  const found = path === "/sign-in" ? await signedOutContrast(context, baseURL, theme) : await open(page, path).then(() => lowContrast(page));
  return found.map(line => `${theme} ${path} ${line}`);
}

test("every page meets AA contrast in light and dark", async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedMessage(page, { email: "cora@example.com", workspace: "Contrast", agent: "lumen", text: "contrast check" });
  await addStation(page);
  const found: string[] = [];
  for (const theme of ["light", "dark"]) {
    await context.addCookies([{ name: "theme", value: theme, url: baseURL! }]);
    for (const path of PAGES) {
      found.push(...(await pageContrast(page, context, baseURL!, theme, path)));
    }
  }
  expect(found, found.join("\n")).toEqual([]);
});
