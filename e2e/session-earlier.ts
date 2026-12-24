// Reading back through a long session (#268, Spanwire/web #15): scrolling up to the top of the conversation loads the page before, and the
// turn the person was reading stays where it was on the screen, with the older turns above it. Chromium and WebKit anchor a scroll
// differently, so both run it (session-earlier.spec.ts, session-earlier.webkit.spec.ts).
import { expect, type Page } from "./fixtures";
import { connectDrivenStation, signInWithWorkspace } from "./seed";
import { acpDefault, type Acp } from "../tests/fake-station";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const LONG = Array.from({ length: 12 }, (_line, i) => `- line ${i + 1} of the answer`).join("\n");

/** One turn: the person's prompt and the session's long answer, each with its words. */
const turn = (name: string) => [
  { at: "2026-12-05T09:14:02.117Z", update: { sessionUpdate: "user_message_chunk", content: { type: "text", text: `Prompt of ${name}` } } },
  { at: "2026-12-05T09:14:09.530Z", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `Answer of ${name}\n\n${LONG}` } } },
];
const turns = (from: string, n: number) => Array.from({ length: n }, (_turn, i) => `${from} turn ${i + 1}`);
/** How many turns the hub's newest page holds: it pages a load by 50 entries (HISTORY_LIMIT), two a turn. */
const NEWEST = 25;
/** The station's replay of the whole session for a load: four older turns, then a newest page's worth. */
const replay = (m: Acp) => [
  ...[...turns("older", 4), ...turns("newer", NEWEST)].flatMap(turn).map(({ at, update }) => ({
    jsonrpc: "2.0",
    method: "session/update",
    params: { sessionId: SESSION, update, _meta: { "spanwire.app/load": m.id, "spanwire.app/at": at } },
  })),
  { jsonrpc: "2.0", id: m.id, result: {} },
];

/** The person's prompts on the page. */
const prompts = (p: Page) => p.getByTestId("timeline-user");
/** The first turn of the newest page: the one the person reads when the page before loads. */
const FIRST_READ = "newer turn 1";

/** How far the prompt of `name` is from the top of the conversation's viewport, in pixels. */
const offsetOf = (p: Page, name: string) =>
  p.getByTestId("session-thread").evaluate((box, text) => {
    const row = [...box.querySelectorAll('[data-testid="timeline-user"]')].find(r => r.textContent?.includes(text))!;
    return row.getBoundingClientRect().top - box.getBoundingClientRect().top;
  }, `Prompt of ${name}`);

/** The newest page, then the person scrolls up: the page before comes in above, and the turn they read stays in place. */
export async function earlierKeepsPlace(p: Page, baseURL: string, email: string) {
  await signInWithWorkspace(p, email, `${email.split("@")[0]}-team`);
  const st = await connectDrivenStation(p, baseURL, "long-box");
  st.respond = m => (m.method === "session/load" ? replay(m) : acpDefault(m));
  await p.goto(`/sessions/long-box/${SESSION}`);
  await expect(p.getByTestId("driven-session")).toHaveAttribute("data-live", "live");
  await expect(prompts(p)).toHaveCount(NEWEST);
  await expect(p.getByTestId("load-earlier")).toBeVisible();

  // The first turn of the newest page at the top, the button just above it; then the person scrolls up, a little at a time, to the button.
  const thread = p.getByTestId("session-thread");
  await thread.evaluate((el, at) => el.scrollBy(0, at), (await offsetOf(p, FIRST_READ)) - 10);
  await thread.hover();
  let before = 0;
  for (let i = 0; i < 20 && (await prompts(p).count()) === NEWEST; i += 1) {
    before = await offsetOf(p, FIRST_READ);
    await p.mouse.wheel(0, -30);
    await p.waitForTimeout(100);
  }
  await expect(prompts(p)).toHaveCount(NEWEST + 4);
  await expect(prompts(p).first()).toContainText("Prompt of older turn 1");
  // What was on the screen stays there: the older turns came in above it, out of view.
  await expect.poll(async () => Math.abs((await offsetOf(p, FIRST_READ)) - before)).toBeLessThan(60);
  await expect(prompts(p).filter({ hasText: "Prompt of older turn 1" })).not.toBeInViewport();
}
