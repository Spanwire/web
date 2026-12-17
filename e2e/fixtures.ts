// The specs' `test`: Playwright's, plus the browser's JS coverage of every test's page when E2E_COVERAGE_DIR is set (CI). Each test
// writes its own file to <E2E_COVERAGE_DIR>/browser/; the scripts carry their source and source map, fetched while the UI server still
// serves them, so e2e/coverage.mjs maps them back to the sources after the server is gone.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { test as base, type Page } from "@playwright/test";

export { expect } from "@playwright/test";
export type { BrowserContext, Locator, Page } from "@playwright/test";

const DIR = process.env.E2E_COVERAGE_DIR ? resolve(process.env.E2E_COVERAGE_DIR, "browser") : undefined;

type Entry = Awaited<ReturnType<Page["coverage"]["stopJSCoverage"]>>[number] & { sourceMap?: unknown };

/** The UI's bundle, served under /assets/. A chunk's name says little about what it holds, so e2e/coverage.mjs keeps the app's own files. */
function isAppScript(url: string) {
  return /^https?:\/\/[^/]+\/assets\/.+\.js$/.test(url);
}

/** The script's source map, from its sourceMappingURL (inline or served next to it). */
async function sourceMapOf(page: Page, entry: Entry) {
  const ref = /\/\/[#@] sourceMappingURL=(\S+)\s*$/.exec(entry.source ?? "")?.[1];
  if (!ref) {
    return undefined;
  }
  if (ref.startsWith("data:")) {
    return JSON.parse(Buffer.from(ref.slice(ref.indexOf(",") + 1), "base64").toString("utf8"));
  }
  const response = await page.request.get(new URL(ref, entry.url).href).catch(() => undefined);
  return response?.ok() ? response.json().catch(() => undefined) : undefined;
}

/** Playwright's `test`, whose `page` records its JS coverage when E2E_COVERAGE_DIR is set. */
const COVERED = base.extend({
  page: async ({ page, browserName }, provide, testInfo) => {
    // Only Chromium records JS coverage; the phone project runs WebKit.
    if (!DIR || browserName !== "chromium") {
      await provide(page);
      return;
    }
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await provide(page);
    const entries: Entry[] = (await page.coverage.stopJSCoverage()).filter(e => isAppScript(e.url));
    for (const entry of entries) {
      entry.sourceMap = await sourceMapOf(page, entry);
    }
    mkdirSync(DIR, { recursive: true });
    const name = createHash("sha1").update(testInfo.testId).digest("hex");
    writeFileSync(join(DIR, `${basename(testInfo.file, ".spec.ts")}-${name.slice(0, 8)}.json`), JSON.stringify(entries));
  },
});

export { COVERED as test };
