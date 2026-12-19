// "This Mac" (#320, #364, ADR 0065): in Spanwire's app the Stations page has this machine's stations straight from their doors in its one
// table, each joined with its row on the hub by its token's prefix; in a browser there are none. Here a stand-in for the app's bridge gives the doors (wire/fixtures/local), and the hub's
// transport stays the browser's, so every request the page makes to the hub can be checked: none carries a local station's data.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addStation, connectDrivenStation, signInWithWorkspace } from "./seed";

const local = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, "..", "wire", "fixtures", "local", name), "utf8"));
const HELLO = local("hello.json");
const SESSIONS = local("sessions.json").snapshot.sessions as { sessionId: string; name: string }[];

const CQSE = "Mac - CQSE";
const STARTED = "response-start.json";
const START = "Start session";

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

test("the app joins this machine's stations into the one stations table, by their token's prefix, and nothing of them goes to the hub", async ({ page }) => {
  await signInWithWorkspace(page, "mac@example.com", "Mac");
  const token = await addStation(page, CQSE);
  await expect(page.getByTestId("on-this-mac")).toHaveCount(0);

  const doors = {
    personal: { hello: { ...HELLO, name: "personal", boundary: "connected", tokenPrefix: "Pp11Qq22" }, sessions: SESSIONS, error: null },
    cqse: {
      hello: { ...HELLO, name: "cqse", boundary: "presence", tokenPrefix: token.slice("sta_".length, "sta_".length + 8) },
      sessions: SESSIONS,
      error: null,
    },
    apple: { hello: { ...HELLO, name: "apple", boundary: "local", tokenPrefix: undefined }, sessions: SESSIONS, error: null },
    released: { hello: null, sessions: null, error: "the door didn't let this app in: is it signed as the station expects?" },
  };
  const sent = await asTheApp(page, doors);
  await page.reload();

  // Each station once: the hub's row joined with its door, under the hub's name; the doors the hub has no row for, after it.
  const rows = page.getByTestId("station");
  await expect(rows).toHaveCount(4);
  const cqse = rows.filter({ hasText: CQSE });
  await expect(cqse.getByTestId("on-this-mac")).toHaveText("On this Mac");
  await expect(cqse).toContainText(String(SESSIONS.length));
  await expect(rows.filter({ hasText: /cqse/ })).toHaveCount(0);
  await expect(rows.filter({ hasText: "apple" })).toContainText("This machine only");
  await expect(rows.filter({ hasText: "personal" })).toContainText("online");
  // A door that refused the app says so, why, and what to do; it isn't "opening" forever (#365).
  const released = rows.filter({ hasText: "released" });
  await expect(released).toContainText("Door shut");
  await expect(released).toContainText("is it signed as the station expects?");
  await expect(released).toContainText("This app can't open its door");
  await expect(released).not.toContainText("Opening its door");

  await expect(page.getByTestId("this-mac").getByRole("heading", { name: "This Mac" })).toBeVisible();
  expect(sent.length).toBeGreaterThan(0);
  for (const what of [...SESSIONS.flatMap(s => [s.sessionId, s.name]), "cqse", "apple", "released"]) {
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
    start: local(STARTED),
    history: local("response-history.json"),
    replay: local("response-replay.json"),
  });
  await page.goto("/sessions");
  // The one start dialog, from the station's row, with the station chosen.
  await page.getByTestId("station").filter({ hasText: "apple" }).getByRole("button", { name: START }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByRole("combobox", { name: "Station", exact: true })).toHaveValue("local:apple");
  await expect(form.getByRole("combobox", { name: /agent/i })).toHaveCount(0);
  await form.getByRole("textbox", { name: /First request/ }).fill("Tidy the release notes before Friday.");
  await form.getByRole("button", { name: START }).click();

  const started = local(STARTED).result as { sessionId: string };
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

test("Start session on a joined presence row starts over its door, with another hub station online, and stays there when its door closes", async ({
  page,
  baseURL,
}) => {
  await signInWithWorkspace(page, "joined@example.com", "Joined");
  await connectDrivenStation(page, baseURL!, "development");
  const token = await addStation(page, CQSE);
  const cqse = {
    hello: { ...HELLO, name: "cqse", boundary: "presence", tokenPrefix: token.slice("sta_".length, "sta_".length + 8) },
    sessions: [],
    error: null,
  };
  const sent = await asTheApp(page, { cqse }, { start: local(STARTED) });
  await page.reload();

  await page.getByTestId("station").filter({ hasText: CQSE }).getByRole("button", { name: START }).click();
  const form = page.getByRole("dialog");
  const station = form.getByRole("combobox", { name: "Station", exact: true });
  await expect(station).toHaveValue("local:cqse");
  await form.getByRole("textbox", { name: /First request/ }).fill("Only for this machine.");

  // The door closes for a moment: the form keeps the station, unavailable, and Start waits; it never turns to development.
  await page.evaluate(cqse => {
    const native = (window as unknown as { spanwireNative: { stations: Record<string, unknown> } }).spanwireNative;
    native.stations = { cqse: { ...cqse, hello: null, error: "cannot connect" } };
    window.dispatchEvent(new CustomEvent("spanwire:local"));
  }, cqse);
  await expect(station).toHaveValue("local:cqse");
  await expect(form.getByRole("button", { name: START })).toBeDisabled();
  await expect(form.getByRole("combobox", { name: /agent/i })).toHaveCount(0);

  await page.evaluate(cqse => {
    const native = (window as unknown as { spanwireNative: { stations: Record<string, unknown> } }).spanwireNative;
    native.stations = { cqse };
    window.dispatchEvent(new CustomEvent("spanwire:local"));
  }, cqse);
  await form.getByRole("button", { name: START }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { asked: { action: string }[] }).asked.map(a => a.action))).toContain("start");
  expect(sent.filter(r => r.includes("Only for this machine"))).toEqual([]);
});

test("this machine's sessions that need you are under Needs you, marked as local, and continue in Spanwire over their door, nothing of them to the hub", async ({
  page,
}) => {
  await signInWithWorkspace(page, "needs@example.com", "Needs");
  const terminal = { ...SESSIONS[0], sessionId: "7e1d2c3b-0000-4000-8000-00000000wr28", shortId: "7e1d2c3b", name: "wrike-28", kind: "terminal" };
  const apple = { hello: { ...HELLO, name: "apple", boundary: "local", tokenPrefix: undefined }, sessions: [terminal], error: null };
  const taken = local("response-take-over.json");
  const sent = await asTheApp(page, { apple }, { take_over: { ...taken, result: { ...taken.result, sessionId: terminal.sessionId } } });
  await page.goto("/");

  const side = page.getByRole("complementary", { name: "Side bar" });
  const row = side.getByRole("link", { name: /wrike-28/ });
  await expect(row.getByTestId("local-mark")).toHaveText("this Mac");
  await row.click();
  await expect(page).toHaveURL(/\/sessions#session-local-apple-/);

  const mine = page.getByTestId("local-session").filter({ hasText: "wrike-28" });
  await mine.getByRole("button", { name: "Continue in Spanwire" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Continue in Spanwire" }).click();
  const asked = await page.evaluate(() => (window as unknown as { asked: { action: string; args: Record<string, unknown> }[] }).asked);
  expect(asked.find(a => a.action === "take_over")?.args).toEqual({ sessionId: terminal.sessionId });

  // Once the door reports it driven, its local page opens.
  await page.evaluate(
    ({ apple, terminal }) => {
      const native = (window as unknown as { spanwireNative: { stations: Record<string, unknown> } }).spanwireNative;
      native.stations = { apple: { ...apple, sessions: [{ ...terminal, kind: "driven" }] } };
      window.dispatchEvent(new CustomEvent("spanwire:local"));
    },
    { apple, terminal },
  );
  await expect(page).toHaveURL(`/local/apple/${terminal.sessionId}`);
  for (const what of [terminal.sessionId, "wrike-28"]) {
    expect(sent.filter(r => r.includes(what))).toEqual([]);
  }
});
