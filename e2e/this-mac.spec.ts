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

/**
 * Makes the page Spanwire's app as far as This Mac goes, with `doors` as its stations, each door answering an action with `answers[action]`
 * (window.asked records what they were asked); returns every request to /api/ from then on.
 */
async function asTheApp(page: Page, doors: unknown, answers: Record<string, unknown> = {}): Promise<string[]> {
  await page.addInitScript(
    ({ stations, answers }) => {
      const asked: { action: string; args: unknown }[] = [];
      const request = async (_station: string, action: string, args: unknown) => {
        asked.push({ action, args });
        return answers[action] ?? { ok: true, result: null };
      };
      Object.assign(window, { asked, spanwireNative: { platform: "macos", stations, request } });
    },
    { stations: doors, answers },
  );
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
    released: { hello: null, sessions: null, error: "the door didn't let this app in: is it signed as the station expects?" },
  };
  const sent = await asTheApp(page, doors);
  await page.reload();

  const mac = page.getByTestId("this-mac");
  await expect(mac.getByRole("heading", { name: "This Mac" })).toBeVisible();
  const rows = mac.getByTestId("local-station");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("apple");
  await expect(rows.nth(0)).toContainText("This machine only");
  await expect(rows.nth(1)).toContainText("On its machine only");
  await expect(rows.nth(2)).toContainText("Connected to Spanwire");
  // A door that refused the app says so, why, and what to do; it isn't "opening" forever (#365).
  await expect(rows.nth(3)).toContainText("Door shut");
  await expect(rows.nth(3)).toContainText("is it signed as the station expects?");
  await expect(rows.nth(3)).toContainText("This app can't open its door");
  await expect(rows.nth(3)).toContainText("update it");
  await expect(rows.nth(3)).not.toContainText("Opening its door");

  expect(sent.length).toBeGreaterThan(0);
  for (const what of [...SESSIONS.flatMap(s => [s.sessionId, s.name]), "cqse", "apple"]) {
    expect(sent.filter(r => r.includes(what))).toEqual([]);
  }
});

test("a driven session of this machine opens on its local page, read and steered over its door, and nothing of it goes to the hub", async ({ page }) => {
  await signInWithWorkspace(page, "door@example.com", "Door");
  const doors = { apple: { hello: { ...HELLO, name: "apple", boundary: "local" }, sessions: SESSIONS, error: null } };
  const sent = await asTheApp(page, doors, { history: local("response-history.json"), replay: local("response-replay.json") });
  await page.goto("/sessions");
  const driven = SESSIONS[0];
  await page.getByTestId("local-session").getByRole("link", { name: driven.name }).click();
  await expect(page).toHaveURL(`/local/apple/${driven.sessionId}`);
  await expect(page.getByText("I'll start by running the test a few times")).toBeVisible();

  await page.getByRole("textbox", { name: "Prompt" }).fill("Also run the linter before you push.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { asked: { action: string; args: { message?: { method?: string } } }[] }).asked.map(a => a.args.message?.method ?? a.action),
      ),
    )
    .toContain("session/prompt");
  for (const what of [driven.sessionId, driven.name, "Also run the linter"]) {
    expect(sent.filter(r => r.includes(what))).toEqual([]);
  }
});

test("a session starts on one of this machine's stations over its door, opens on its local page, and nothing of it goes to the hub", async ({ page }) => {
  await signInWithWorkspace(page, "start@example.com", "Start");
  const doors = { apple: { hello: { ...HELLO, name: "apple", boundary: "local" }, sessions: SESSIONS, error: null } };
  const sent = await asTheApp(page, doors, {
    start: local("response-start.json"),
    history: local("response-history.json"),
    replay: local("response-replay.json"),
  });
  await page.goto("/sessions");
  const form = page.getByTestId("local-start");
  await form.getByRole("textbox", { name: /First request/ }).fill("Tidy the release notes before Friday.");
  await form.getByRole("button", { name: "Start session" }).click();

  const started = local("response-start.json").result as { sessionId: string };
  await expect(page).toHaveURL(`/local/apple/${started.sessionId}`);
  const asked = await page.evaluate(() => (window as unknown as { asked: { action: string; args: Record<string, unknown> }[] }).asked);
  expect(asked.find(a => a.action === "start")?.args).toEqual({
    prompt: "Tidy the release notes before Friday.",
    driven: true,
    mode: "",
    model: null,
    folder: null,
    remoteControl: false,
  });
  expect(sent.filter(r => r.includes("Tidy the release notes"))).toEqual([]);
});
