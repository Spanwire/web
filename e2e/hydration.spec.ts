// Every page renders in a browser whose Intl writes dates its own way. Safari's ICU joins a date and a time with "at" ("Dec 3, 2026 at
// 23:23") and puts U+202F before PM: when the server rendered the pages, the inspector's dates didn't match its HTML on an iPhone and React
// rebuilt the page. The pages render in the browser now (#316); this keeps them working there. They render dates in every length.
import { expect, test } from "./fixtures";
import { makeAgent, newWorkspace, writeAsYourself } from "./seed";

test.use({ timezoneId: "Europe/Berlin" });

// Chromium made to write like Safari: the same Intl, with Safari's joining word and narrow space.
const likeSafari = () => {
  const nativeFormat = Intl.DateTimeFormat;
  class LikeSafari extends nativeFormat {
    private both: boolean;
    constructor(lang?: string | string[], options: Intl.DateTimeFormatOptions = {}) {
      super(lang, options);
      const o = this.resolvedOptions();
      this.both = (o.year ?? o.month ?? o.day ?? options.dateStyle) !== undefined && (o.hour ?? options.timeStyle) !== undefined;
    }
    override format(at?: number | Date) {
      const out = super.format(at).replace(/ (AM|PM)/, " $1");
      return this.both ? out.replace(/, (?=\d{1,2}:)/, " at ") : out;
    }
  }
  Object.defineProperty(Intl, "DateTimeFormat", { value: LikeSafari });
};

test("every page renders when the browser writes dates like Safari", async ({ page }) => {
  await page.addInitScript(likeSafari);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(`${page.url()}: ${e.message.slice(0, 300)}`));

  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("sam@example.com")}&next=/workspaces`);
  expect(await page.evaluate(() => new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(0))).toContain(" at ");
  await newWorkspace(page, "Safari");
  await page.goto("/agents");
  const token = (await makeAgent(page, "Safari", "webkit")).getByTestId("agent-token");
  // The agent checks its inbox once, so it has a last-seen date: the inspector writes it in the browser, in the long length.
  const seen = await page.request.post("/agent/v1/inbox", { headers: { authorization: `Bearer ${(await token.textContent())!.trim()}` }, data: {} });
  expect(seen.ok()).toBe(true);
  await writeAsYourself(page, "webkit", "which engine is this");

  // Each page loaded fresh: the overview with its inspector, the tables, the account cards.
  for (const path of ["/", "/agents", "/messages", "/account", "/tokens", "/notifications"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
