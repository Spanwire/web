// The person's way through Spanwire with a station: sign in (the kit's test route), make an agent, add a station and read its install
// command, have a fake station connect with that token, see its sessions on the Sessions page, start one and stop one from there, wake
// and remove a stopped one (removing anyway only after a second confirmation; removing the selected never discards), edit the station
// and show its install command again.
import { expect, test, type Page } from "./fixtures";
import { FakeStation, fixture, type Command, type WireResult } from "../tests/fake-station";
import { openStart, pickAction } from "./seed";

/** The fixture's stopped session: listed without a process. */
const STOPPED_ID = "5c0e9a2d-7b31-4f6a-a8c2-91d4e0b7f356";
const STATE = "data-state";

/** Signs Ana in and makes an agent, its token shown once. */
async function signInWithAgent(page: Page, email = "ana@example.com") {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=/agents`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "New agent" }).click();
  const dialog = page.getByRole("dialog", { name: "New agent" });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("helper");
  await dialog.getByRole("button", { name: "New agent" }).click();
  await expect(dialog.getByTestId("agent-token")).toContainText(/^sw_/);
  await page.keyboard.press("Escape");
}

/** Adds a station on the Stations page and answers with the token in its install command, which is shown once. */
async function addStation(page: Page): Promise<string> {
  await page.getByRole("navigation", { name: "Navigation" }).getByRole("link", { name: "Stations", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No stations yet" })).toBeVisible();
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("e2e-box");
  await page.getByLabel("Default folder").fill("/srv/work");
  await expect(page.getByLabel("Claude command")).toHaveAttribute("placeholder", "claude");
  await expect(page.getByLabel("Claude configuration folder")).toHaveAttribute("placeholder", "~/.claude");
  await page.getByLabel("Claude command").fill("apple-claude");
  await page.getByLabel("Claude configuration folder").fill("~/.claude-apple");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  expect(install).toMatch(
    /^STATION_TOKEN=sta_\S+ station install --url http:\/\/localhost:\d+ --name e2e-box --start-dir \/srv\/work --claude apple-claude --claude-config-dir ~\/\.claude-apple --allow-http$/,
  );
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  return install.match(/STATION_TOKEN=(\S+)/)![1]!;
}

/** Connects a fake station with the token and checks that the page shows its sessions live. */
async function connectStation(page: Page, baseURL: string, token: string): Promise<FakeStation> {
  const station = new FakeStation(req => fetch(req), baseURL, token);
  station.answer = (c: Command): WireResult => {
    if (c.action === "start") {
      return { ok: true, result: { shortId: "abcd1234", name: String(c.args.name ?? "e2e-box-new") } };
    }
    if (c.action === "wake") {
      return fixture<WireResult>("result-wake.json");
    }
    if (c.action === "remove") {
      return fixture<WireResult>(c.args.discardUnpushed ? "result-remove.json" : "result-remove-refused.json");
    }
    return { ok: true, result: {} };
  };
  expect((await station.connect()).status).toBe(200);
  expect((await station.sendSnapshot()).status).toBe(204);
  await expect(page.getByTestId("station")).toHaveAttribute("data-online", "true");
  // The sessions are on the station's own page.
  await page.getByRole("link", { name: "e2e-box", exact: true }).click();
  await expect(page).toHaveURL(/\/sessions\/[^/?#]+$/);
  const rows = page.getByTestId("session");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toHaveAttribute(STATE, "needs_you");
  await expect(rows.last()).toHaveAttribute(STATE, "stopped");
  return station;
}

/** Starts a session with a first request: the station gets it as the new session's first prompt, the text unchanged. */
async function startSession(page: Page, station: FakeStation) {
  const prompt = `Fix "it" with $(nothing)\nand a second line`;
  const dialog = await openStart(page, "e2e-box");
  await dialog.getByLabel(/first request/i).fill(prompt);
  await dialog.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: /Started .* on e2e-box/ })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect.poll(() => station.acp.find(m => m.method === "session/prompt")?.params?.prompt).toEqual([{ type: "text", text: prompt }]);
  await page.goto("/sessions/e2e-box");
}

/** Stops the first session: the confirmation names what is at stake, and the station gets the stop. */
async function stopFirst(page: Page, station: FakeStation) {
  await pickAction(page.getByTestId("session").first(), "Stop");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("waiting on your answer");
  await dialog.getByRole("button", { name: /^Stop / }).click();
  await expect(page.getByTestId("toast").filter({ hasText: /Stopped / })).toBeVisible();
  expect(station.commands.find(c => c.action === "stop")!.args.sessionId).toBe("73fa1024-c63a-4eed-9340-35723ddac6c1");
}

/** The stopped session offers Wake and Remove but no Stop; waking sends the message unchanged. */
async function wakeStopped(page: Page, station: FakeStation) {
  const row = page.getByTestId("session").last();
  await expect(row).toContainText("Stopped");
  await row.getByRole("button", { name: /^More for / }).click();
  await expect(page.getByRole("menuitem", { name: "Stop" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Wake" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Message").fill(`Push "it" $(now)`);
  await dialog.getByRole("button", { name: /^Wake / }).click();
  await expect(page.getByTestId("toast").filter({ hasText: /Woke devbox-9b07/ })).toBeVisible();
  expect(station.commands.find(c => c.action === "wake")!.args).toEqual({ sessionId: STOPPED_ID, message: `Push "it" $(now)` });
}

/** Removes the stopped session: refused for unpushed work, what would be lost shown, and discarded only after the second confirmation. */
async function removeStopped(page: Page, station: FakeStation) {
  const removes = () => station.commands.filter(c => c.action === "remove").map(c => c.args);
  const before = removes().length;
  await pickAction(page.getByTestId("session").last(), "Remove");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Remove devbox-9b07" }).click();
  await expect(dialog).toContainText("has work that isn't pushed");
  await expect(dialog).toContainText("2 commits not pushed");
  await expect(dialog).toContainText("1 file not committed");
  expect(removes().slice(before)).toEqual([{ sessionId: STOPPED_ID }]);
  await dialog.getByRole("button", { name: "Remove anyway…" }).click();
  await expect(dialog).toContainText("can't be undone");
  await dialog.getByRole("button", { name: "Discard and remove devbox-9b07" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Removed devbox-9b07." })).toBeVisible();
  expect(removes().slice(before)).toEqual([{ sessionId: STOPPED_ID }, { sessionId: STOPPED_ID, discardUnpushed: "9f3c2e1a7b4d@wt-5c0e9a2d" }]);
}

/**
 * Removes the selected stopped sessions (#277): the Stopped filter, select all, Remove selected. The confirmation names them; the station
 * refuses for unpushed work, so the session is kept and named, and nothing is discarded.
 */
async function removeSelected(page: Page, station: FakeStation) {
  const before = station.commands.filter(c => c.action === "remove").length;
  await page
    .getByRole("group", { name: /filter/i })
    .getByRole("button", { name: /^Stopped/ })
    .click();
  await page.getByRole("checkbox", { name: /select all/i }).check();
  const bar = page.getByRole("region", { name: /selected/i });
  await expect(bar.getByRole("button", { name: "Stop selected" })).toBeDisabled();
  await bar.getByRole("button", { name: "Remove selected" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("devbox-9b07");
  await dialog.getByRole("button", { name: "Remove devbox-9b07" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Kept, since their work isn't pushed: devbox-9b07." })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(bar).toBeHidden();
  expect(
    station.commands
      .filter(c => c.action === "remove")
      .slice(before)
      .map(c => c.args),
  ).toEqual([{ sessionId: STOPPED_ID }]);
  await page
    .getByRole("group", { name: /filter/i })
    .getByRole("button", { name: /^All/ })
    .click();
}

/** Refreshes the station from its card's ⋯ menu, where the clean-up card's Refresh went (#277): the station is asked again. */
async function refreshStation(page: Page, station: FakeStation) {
  await pickAction(page.getByTestId("station"), "Refresh");
  await expect.poll(() => station.commands.some(c => c.action === "refresh")).toBe(true);
}

/** Changes the station's station settings from its ⋯ menu on the Stations page (#301): a new name and default folder; its row shows the new name. */
async function editStation(page: Page) {
  await page.goto("/sessions");
  await pickAction(page.getByTestId("station"), "Settings");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("e2e-mac");
  await expect(dialog.getByRole("heading", { name: "Session settings" })).toBeVisible();
  await dialog.getByLabel("Default folder").fill("/srv/e2e");
  await dialog.getByRole("button", { name: "Save station settings" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Renamed e2e-box to e2e-mac." })).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByTestId("station")).toContainText("e2e-mac");
}

/** Shows the station's install command again (#273): only after the question, with a new token and the start folder it was given. */
async function reissueInstall(page: Page, oldToken: string) {
  await pickAction(page.getByTestId("station"), "Install command");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Make a new install command" }).click();
  const install = (await dialog.getByTestId("install-command").textContent())!;
  expect(install).toContain("--start-dir /srv/e2e");
  expect(install).not.toContain(oldToken);
  await dialog.getByRole("button", { name: "Close" }).click();
}

test("a station's sessions on the Sessions page, started and stopped from there", async ({ page, baseURL }) => {
  await signInWithAgent(page);
  const token = await addStation(page);
  const station = await connectStation(page, baseURL!, token);
  await startSession(page, station);
  await stopFirst(page, station);
  await wakeStopped(page, station);
  await removeSelected(page, station);
  await refreshStation(page, station);
  await removeStopped(page, station);
  await editStation(page);
  await station.disconnect();
  await expect(page.getByTestId("station")).toHaveAttribute("data-online", "false");
  await reissueInstall(page, token);
});

/** The fixture's snapshot with five pull requests on its first session's clone, their checks passing, failing and running. */
function snapshotWithPrs(): unknown {
  const snap = fixture<{ sessions: { clones: { prs: unknown[] }[] }[] }>("snapshot.json");
  const checks = ["passing", "failing", "pending", "passing", "none"];
  snap.sessions[0]!.clones[0]!.prs = checks.map((c, i) => ({
    url: `https://github.com/example/webapp/pull/${310 + i}`,
    number: 310 + i,
    state: "open",
    checks: c,
  }));
  return snap;
}

test("a session's pull requests are chips with their checks, past three behind +N more (#236)", async ({ page, baseURL }) => {
  await signInWithAgent(page, "pia@example.com");
  const station = await connectStation(page, baseURL!, await addStation(page));
  expect((await station.sendSnapshot(snapshotWithPrs() as typeof station.snapshot)).status).toBe(204);
  const prs = page.getByTestId("session-prs").first();
  await expect(prs.getByRole("link")).toHaveCount(3);
  await expect(prs.getByRole("link").nth(1)).toHaveAccessibleName("example/webapp#311 (checks failing)");
  await prs.getByRole("button", { name: "+2 more" }).click();
  await expect(prs.getByRole("link")).toHaveCount(5);
  await expect(prs.getByRole("link").last()).toHaveAccessibleName("example/webapp#314");
  await prs.getByRole("button", { name: "Show fewer" }).click();
  await expect(prs.getByRole("link")).toHaveCount(3);
  await station.disconnect();
});

test("a session waiting on you is dismissed from Needs you and brought back (#240)", async ({ page, baseURL }) => {
  await signInWithAgent(page, "dina@example.com");
  const station = await connectStation(page, baseURL!, await addStation(page));
  const row = page.locator("#session-73fa1024-c63a-4eed-9340-35723ddac6c1");
  // The side bar is drawn with the page: read it again now that the station reported.
  await page.reload();
  const needsYou = page
    .getByRole("complementary", { name: "Side bar" })
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Needs you" }) });
  await expect(needsYou.getByRole("link", { name: /Fix the login of the web app/ })).toBeVisible();
  await pickAction(row, "Dismiss");
  await expect(page.getByTestId("toast").filter({ hasText: "Dismissed devbox-5e" })).toBeVisible();
  await expect(row).toHaveAttribute(STATE, "done");
  await expect(row).toContainText("dismissed");
  await expect(needsYou).toHaveCount(0);
  await pickAction(row, "Bring back");
  await expect(row).toHaveAttribute(STATE, "needs_you");
  await expect(needsYou.getByRole("link", { name: /Fix the login of the web app/ })).toBeVisible();
  await station.disconnect();
});

test("a stopped session is archived out of the list, found under Archived and brought back (#337)", async ({ page, baseURL }) => {
  await signInWithAgent(page, "arno@example.com");
  const station = await connectStation(page, baseURL!, await addStation(page));
  const row = page.locator(`#session-${STOPPED_ID}`);
  const filter = page.getByRole("group", { name: /filter/i });
  await pickAction(row, "Archive");
  await expect(page.getByTestId("toast").filter({ hasText: "Archived devbox-9b07" })).toBeVisible();
  await expect(row).toBeHidden();
  await filter.getByRole("button", { name: /^Archived/ }).click();
  await expect(row).toContainText("archived");
  await pickAction(row, "Back to Stopped");
  await expect(page.getByTestId("toast").filter({ hasText: "devbox-9b07 is back among the stopped sessions." })).toBeVisible();
  await expect(filter.getByRole("button", { name: /^Archived/ })).toHaveCount(0);
  await filter.getByRole("button", { name: /^All/ }).click();
  await expect(row).toBeVisible();
  expect(station.commands.filter(c => c.action === "remove")).toEqual([]);
  await station.disconnect();
});

test("a running session's row says what it does now, a stopped one's doesn't (#218)", async ({ page, baseURL }) => {
  await signInWithAgent(page, "aida@example.com");
  const station = await connectStation(page, baseURL!, await addStation(page));
  const activity = page.getByTestId("session-activity");
  await expect(activity).toHaveText(["Which branch should the fix go to?", "Bash: certbot renew --dry-run"]);
  await expect(page.locator(`#session-${STOPPED_ID}`).getByTestId("session-activity")).toHaveCount(0);
  await station.disconnect();
});
