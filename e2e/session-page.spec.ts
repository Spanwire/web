// A driven session's page (#222): from the Stations page a driven session opens its page, which shows its history and what it does live;
// an update relayed while it reads history shows exactly once; a permission prompt and a question are answered there, a prompt is sent, the mode is switched, a turn is cancelled, a stop is shown, the stopped session is reloaded, and each reaches the fake station as the ACP message the fixtures write.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "./fixtures";
import { acpDefault, FakeStation, fixture, QUESTION_ID, type Command } from "../tests/fake-station";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
/** The ⋯ menu in the session page's header (#284). */
const moreMenu = (page: Page) => page.getByRole("main").locator("header").getByRole("button", { name: "More for this session" });

/** Signs Bea (or another person) in and adds a station, answering with its token. */
async function addStation(page: Page, email = "bea@example.com"): Promise<string> {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=/sessions`);
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("driven-box");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  return install.match(/STATION_TOKEN=(\S+)/)![1]!;
}

const SNAPSHOT_DRIVEN = "snapshot-driven.json";

type DrivenSnapshot = {
  station: { allowSlashCommands: boolean; limits: { allowSlashCommands: boolean } };
  sessions: { sessionId: string; status: string; stoppedReason: string; requests: { id: string | number; kind: string; title: string; at: string }[] | null }[];
};

/** The driven snapshot, which also lists the batch's question as open: a request a snapshot leaves out was settled at the station. */
function snapshotAsking(): DrivenSnapshot {
  const snap = fixture<DrivenSnapshot>(SNAPSHOT_DRIVEN);
  snap.sessions
    .find(x => x.sessionId === SESSION)!
    .requests!.push({ id: QUESTION_ID, kind: "question", title: "Which branch should the pull request go to?", at: "2026-12-05T09:21:14.000Z" });
  return snap;
}

/** Once the station's owner turned slash commands off, the composer says why it doesn't send one, and can't. */
async function slashRefused(page: Page, st: FakeStation) {
  const snap = snapshotAsking();
  snap.station.allowSlashCommands = false;
  expect((await st.sendSnapshot(snap)).status).toBe(204);
  await page.getByRole("textbox", { name: "Prompt" }).fill("/plugin install something");
  await expect(page.getByText(/turned off in its settings/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  const machine = snapshotAsking();
  machine.station.allowSlashCommands = false;
  machine.station.limits.allowSlashCommands = false;
  expect((await st.sendSnapshot(machine)).status).toBe(204);
  await page.reload();
  await page.getByRole("textbox", { name: "Prompt" }).fill("/plugin install something");
  await expect(page.getByText(/turned off on the machine, and only its owner/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
}

/** A connected station with the driven snapshot, which relays the batch while the page loads the session (session/load). */
const DRIVEN_BOX = "/sessions/driven-box";

async function drivingStation(page: Page, baseURL: string, email?: string) {
  const st = new FakeStation(req => fetch(req), baseURL, await addStation(page, email));
  // The batch must show exactly once (Review Focus 3).
  st.respond = async m => {
    if (m.method === "session/load") {
      await st.postACP(fixture("acp-batch.json"));
    }
    return acpDefault(m);
  };
  expect((await st.connect()).status).toBe(200);
  expect((await st.sendSnapshot(fixture(SNAPSHOT_DRIVEN))).status).toBe(204);
  return st;
}

const acps = (st: FakeStation): Record<string, unknown>[] => st.acp;

/** The question in the batch is a form: its choice and checkbox are filled in and answered, and the station gets the values as typed. */
async function answerQuestion(page: Page, st: FakeStation) {
  const needsYou = page.getByTestId("needs-you");
  await expect(needsYou).toContainText("Which branch should the pull request go to?");
  await needsYou.getByLabel("Target branch").selectOption("fix-login");
  await needsYou.getByLabel("Open as draft").check();
  await needsYou.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Answered." }).last()).toBeVisible();
  const elicitation = fixture<{ id: string }>("acp-answer-elicitation.json");
  await expect
    .poll(() => acps(st).find(m => m.id === elicitation.id))
    .toMatchObject({ result: { action: "accept", content: { branch: "fix-login", draft: true } } });
}

const SUBAGENT = "3e9a5d71-0c2b-4f8e-a6d4-b19c7e2f5a03";

/** A subagent's tool call arrives live and shows as its activity; the mode is switched in the bar, the turn cancelled and the session stopped from the bar; its snapshot then says why it stopped. */
async function cancelAndStop(page: Page, st: FakeStation) {
  const toolCall = { sessionUpdate: "tool_call", toolCallId: "toolu_01GrepExample", title: "grep -rn page.url() e2e", kind: "search", status: "pending" };
  const update = { jsonrpc: "2.0", method: "session/update", params: { sessionId: SUBAGENT, update: toolCall, _meta: { "spanwire.app/parent": SESSION } } };
  expect((await st.postACP([update])).status).toBeLessThan(300);
  await expect(page.getByTestId("subagents")).toContainText("grep -rn page.url() e2e");

  await page.getByRole("button", { name: "Mode and model" }).click();
  await page.getByLabel("Permission mode").selectOption("plan");
  await expect(page.getByTestId("toast").filter({ hasText: "It works in plan mode now." })).toBeVisible();
  expect(acps(st).at(-1)).toMatchObject({ method: "session/set_mode", params: { sessionId: SESSION, modeId: "plan" } });
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Cancel turn" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Cancelled the turn." })).toBeVisible();
  expect(acps(st)).toContainEqual(fixture("acp-session-cancel.json"));

  await moreMenu(page).click();
  await page.getByRole("menuitem", { name: "Stop" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("The conversation is kept");
  await dialog.getByRole("button", { name: /^Stop / }).click();
  await expect(page.getByTestId("toast").filter({ hasText: /^Stopped / })).toBeVisible();
  // Radix hides the rest of the page (aria-hidden) until the dialog has gone, after its closing animation: the axe check that follows waits for it.
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => acps(st).find(m => m.method === "session/close")?.params).toEqual({ sessionId: SESSION });

  const stopped = snapshotAsking();
  Object.assign(
    stopped.sessions.find(x => x.sessionId === SESSION)!,
    { status: "stopped", stoppedReason: "crashed" },
  );
  expect((await st.sendSnapshot(stopped)).status).toBe(204);
  await expect(page.getByText("Stopped (crashed) — sending a prompt resumes it.")).toBeVisible();

  await reloadTwice(page, st);
}

/**
 * Reload (#245): a stopped session is started again, reading its plugins, skills and MCP servers anew. Its station offers connectors and
 * plugins, so Reload asks which (#338): unchanged, it reloads as it is; with only Gmail ticked, it sends that selection. The single ticks
 * are folded under how many are on (#461).
 */
async function reloadTwice(page: Page, st: FakeStation) {
  await reloadWith(page, async () => {});
  await reloadWith(page, async dialog => {
    await dialog.getByRole("button", { name: "None", exact: true }).click();
    await dialog.getByText("0 of 5 on").click();
    await dialog.getByRole("checkbox", { name: "Gmail", exact: true }).check();
  });
  await expect
    .poll(() => st.commands.filter(c => c.action === "reload").map(c => c.args))
    .toEqual([fixture<Command>("command-reload.json").args, fixture<Command>("command-reload-selection.json").args]);
}

/** Reloads the session from its ⋯ menu, with the connectors and plugins `tick` leaves ticked in the dialog. */
async function reloadWith(page: Page, tick: (dialog: Locator) => Promise<void>) {
  await moreMenu(page).click();
  await page.getByRole("menuitem", { name: "Reload…" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Reload with these connectors and plugins");
  await tick(dialog);
  await dialog.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Reloaded: it runs with its current plugins, skills and MCP servers." }).last()).toBeVisible();
  // Like the menu and the dialogs, it hides the rest of the page (aria-hidden) until it has gone: the axe check that follows waits for it (#324).
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Answers the permission prompt: the first answer wins (ADR 0055), and the prompt stays, saying who answered it, until the station drops it. */
async function answerPermission(page: Page, st: FakeStation) {
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Answered." })).toBeVisible();
  expect(acps(st)).toContainEqual(fixture("acp-answer-permission.json"));
  const permission = page.getByTestId("request").filter({ hasText: "git push -u origin fix-login" });
  await expect(permission).toContainText(/Answered by \S+\./);
  await expect(permission.getByRole("button")).toHaveCount(0);
}

test("a driven session's page: history, live updates, an answer and a prompt", async ({ page, baseURL }) => {
  const st = await drivingStation(page, baseURL!);

  await page.goto(DRIVEN_BOX);
  await page.getByRole("link", { name: "Open Fix the flaky login test in webapp and open a pull request" }).click();
  await expect(page).toHaveURL(new RegExp(`/sessions/[^/]+/${SESSION}$`));
  // The history's turn and the batch's, each once: the batch is relayed while the page reads the history.
  await expect(page.getByTestId("timeline-user")).toHaveCount(2);
  await expect(page.getByTestId("timeline-user").first()).toContainText("Fix the flaky login test");
  await expect(page.getByTestId("needs-you")).toContainText("git push -u origin fix-login");
  await expect(page.getByTestId("driven-session")).toHaveAttribute("data-live", "live");

  await expect(page.getByTestId("plan")).toBeVisible();
  await expect(page.getByTestId("timeline-thought")).toHaveCount(1);
  await expect(page.getByTestId("timeline-thought")).toContainText(/^Thinking\s*The test waits for a redirect; it probably races the session cookie\.$/);
  await st.postACP(fixture("acp-batch.json"));
  await expect(page.getByTestId("subagents")).toContainText("Explore");

  // Before the answers: it reloads the page, and Chromium keeps the JS coverage of the page's last document only (e2e/fixtures.ts).
  await slashRefused(page, st);

  await answerPermission(page, st);

  await answerQuestion(page, st);

  await page.getByRole("textbox", { name: "Prompt" }).fill("Also run the linter.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Sent." })).toBeVisible();
  expect(acps(st).at(-1)).toMatchObject({ method: "session/prompt", params: { sessionId: SESSION, prompt: [{ type: "text", text: "Also run the linter." }] } });

  await cancelAndStop(page, st);

  const a11y = await new AxeBuilder({ page }).include("main").analyze();
  expect(a11y.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target.join(" ")) }))).toEqual([]);
  await st.disconnect();
});

/** A live batch of Claude's answers in Markdown, long enough that the page scrolls. */
function markdownBatch() {
  const answer = (text: string) => ({
    jsonrpc: "2.0",
    method: "session/update",
    params: { sessionId: SESSION, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } },
  });
  const long = Array.from({ length: 40 }, (_step, i) => `- step ${i + 1} of the fix`).join("\n");
  return [
    answer(`The race:\n\n${long}\n\n`),
    answer("Run `npm test` again:\n\n```sh\nnpx vitest run tests/login.test.ts\n```\n\nSee [the docs](https://docs.spanwire.app).\n\n## Done"),
  ];
}

test("a driven session's page reads as a chat: Markdown, the composer at the foot, the context in the header, the newest turn in view", async ({
  page,
  baseURL,
}) => {
  const st = await drivingStation(page, baseURL!, "chatlook@example.com");
  await page.goto(DRIVEN_BOX);
  await page.getByRole("link", { name: "Open Fix the flaky login test in webapp and open a pull request" }).click();
  await expect(page.getByTestId("driven-session")).toHaveAttribute("data-live", "live");
  // Markdown in the history: the bold word is bold, not asterisks.
  await expect(page.getByTestId("timeline-agent").locator("strong", { hasText: "how" }).first()).toBeVisible();

  expect((await st.postACP(markdownBatch())).status).toBeLessThan(300);
  const last = page.getByTestId("timeline-agent").last();
  await expect(last.locator("li")).toHaveCount(40);
  await expect(last.locator("pre code")).toHaveText("npx vitest run tests/login.test.ts");
  await expect(last.getByRole("link", { name: "the docs" })).toHaveAttribute("target", "_blank");
  await expect(last.getByRole("heading", { name: "Done" })).toBeVisible();
  // The page followed the new turn to its end; the composer is in reach, and the context used is in the header (#284).
  await expect(last.getByRole("heading", { name: "Done" })).toBeInViewport();
  await expect(page.getByRole("form", { name: "Prompt" })).toBeInViewport();
  await expect(page.getByTestId("context-ring")).toBeInViewport();
  // Only the conversation scrolls, never the window past the app: hidden labels deep in it stay inside it (#268).
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: process.env.E2E_SHOT ?? "test-results/session-chat.png" });
});

// The sessions page writes timers ("waiting on you 149 h 17 min") from the time now. The server and the browser each took their own, so a
// minute turning between the two made the browser's text differ, React threw the server's HTML away and rebuilt the page, and a click in
// that moment was lost (#281). The browser here runs two minutes ahead, so the two always fall in different minutes.
test("the sessions page hydrates when the browser's clock is ahead of the server's", async ({ page, baseURL }) => {
  const errors: string[] = [];
  const keep = (text: string) => /hydrat|didn't match/i.test(text) && errors.push(text.slice(0, 300));
  page.on("console", m => m.type() === "error" && keep(m.text()));
  page.on("pageerror", e => keep(e.message));
  await drivingStation(page, baseURL!, "clock@example.com");
  await page.clock.setFixedTime(Date.now() + 120_000);
  await page.goto(DRIVEN_BOX);
  // The list goes live once React runs the page, after hydrating it: a mismatch has been reported by then.
  await expect(page.getByTestId("sessions")).toHaveAttribute("data-live", "live");
  expect(errors).toEqual([]);
});
