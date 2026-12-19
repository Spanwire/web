// The stations table in WebKit, the engine of Spanwire's app on macOS (Spanwire/native's WKWebView): a row with both of its badges keeps its
// name readable. In WebKit a cut-short name beside badges that don't shrink once took no room at all, and the name was gone, while Chromium
// showed it; a text check passes either way, so this one measures the name.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FakeStation } from "../tests/fake-station";
import { asTheApp } from "./app-bridge";
import { expect, test } from "./fixtures";
import { addStation, connectDrivenStation, signInWithWorkspace } from "./seed";

const HELLO = JSON.parse(readFileSync(join(import.meta.dirname, "..", "wire", "fixtures", "local", "hello.json"), "utf8"));
/** Wide enough for a short name like "laptop" whole. */
const READABLE = 40;

for (const width of [1000, 1280]) {
  test(`in a ${width} px window a row with both badges keeps its name readable, with Start session and its menu in view`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 800 });
    await signInWithWorkspace(page, `webkit${width}@example.com`, "WebKit");
    await connectDrivenStation(page, baseURL!, "studio");
    const token = await addStation(page, "laptop");
    const laptop = new FakeStation(req => fetch(req), baseURL!, token, "9");
    laptop.boundary = "presence";
    await laptop.connect();
    expect((await laptop.presence({ online: true, needsYou: 2 })).status).toBe(204);
    const prefix = token.slice("sta_".length, "sta_".length + 8);
    await asTheApp(page, { laptop: { hello: { ...HELLO, name: "laptop", boundary: "presence", tokenPrefix: prefix }, sessions: [], error: null } });
    await page.reload();

    const row = page.getByTestId("station").filter({ has: page.getByTestId("on-this-mac") });
    await expect(row.getByTestId("presence-only")).toBeVisible();
    const name = row.getByRole("link", { name: "laptop", exact: true });
    await expect(name).toBeVisible();
    expect((await name.boundingBox())!.width).toBeGreaterThanOrEqual(READABLE);
    for (const r of await page.getByTestId("station").all()) {
      await expect(r.getByRole("button", { name: /^More for / })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByTestId("station").getByRole("link", { name: "Start session" }).first()).toBeInViewport({ ratio: 1 });
  });
}
