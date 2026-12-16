// "This Mac" (#320, ADR 0065): in Spanwire's app the Stations page shows this machine's stations straight from their doors, with each
// one's boundary; in a browser it doesn't show. Here a stand-in for the app's bridge gives the doors (wire/fixtures/local), and the hub's
// transport stays the browser's, so every request the page makes to the hub can be checked: none carries a local station's data.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

const local = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, "..", "wire", "fixtures", "local", name), "utf8"));
const HELLO = local("hello.json");
const SESSIONS = local("sessions.json").snapshot.sessions as { sessionId: string; name: string }[];

/** Makes the page Spanwire's app as far as This Mac goes, with `doors` as its stations; returns every request to /api/ from then on. */
async function asTheApp(page: Page, doors: unknown): Promise<string[]> {
  await page.addInitScript(stations => {
    (window as unknown as { spanwireNative: unknown }).spanwireNative = { platform: "macos", stations };
  }, doors);
  const sent: string[] = [];
  page.on("request", r => {
    if (new URL(r.url()).pathname.startsWith("/api/")) {
      sent.push(`${r.url()} ${r.postData() ?? ""}`);
    }
  });
  return sent;
}

test("the app shows this machine's stations with their boundaries, and nothing of them goes to the hub", async ({ page }) => {
  await signInWithWorkspace(page, "mac@example.com", "Mac");
  await page.goto("/sessions");
  await expect(page.getByRole("heading", { name: "Stations" }).first()).toBeVisible();
  await expect(page.getByTestId("this-mac")).toHaveCount(0);

  const doors = {
    personal: { hello: { ...HELLO, name: "personal", boundary: "connected" }, sessions: SESSIONS, error: null },
    cqse: { hello: { ...HELLO, name: "cqse", boundary: "presence" }, sessions: SESSIONS, error: null },
    apple: { hello: { ...HELLO, name: "apple", boundary: "local" }, sessions: SESSIONS, error: null },
  };
  const sent = await asTheApp(page, doors);
  await page.reload();

  const mac = page.getByTestId("this-mac");
  await expect(mac.getByRole("heading", { name: "This Mac" })).toBeVisible();
  const rows = mac.getByTestId("local-station");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("apple");
  await expect(rows.nth(0)).toContainText("This machine only");
  await expect(rows.nth(1)).toContainText("On its machine only");
  await expect(rows.nth(2)).toContainText("Connected to Spanwire");

  expect(sent.length).toBeGreaterThan(0);
  for (const what of [...SESSIONS.flatMap(s => [s.sessionId, s.name]), "cqse", "apple"]) {
    expect(sent.filter(r => r.includes(what))).toEqual([]);
  }
});
