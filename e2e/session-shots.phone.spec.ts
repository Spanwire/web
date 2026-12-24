// Screenshots of a driven session's page at a phone's size (390×844), light and dark, for reviewing its look against the Claude app's
// (#284): a finished conversation, its steps opened, a turn in progress, the + menu, the ⋯ menu, the page with the keyboard open (the
// viewport shrunk as `interactive-widget=resizes-content` does), and a permission prompt, a question and a notice waiting. Runs only with E2E_SHOTS set to the folder they go into; it checks
// nothing, so it also runs on an older page for a before-and-after, skipping what that page lacks.
import { expect, test, type Page } from "./fixtures";
import { connectDrivenStation } from "./seed";
import { fixture } from "../tests/fake-station";

const DIR = process.env.E2E_SHOTS;
const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const TABLE = "| Test | Result |\n| --- | --- |\n| `login.spec.ts` | passes, 20 runs |\n| `logout.spec.ts` | passes, 20 runs |";

const relayed = (seq: number, update: Record<string, unknown>) => ({
  sessionId: SESSION,
  seq,
  message: { jsonrpc: "2.0", method: "session/update", params: { sessionId: SESSION, update } },
});
const run = (id: string, title: string, status: string) => ({ sessionUpdate: "tool_call", toolCallId: id, title, kind: "execute", status });

type Snapshot = { sessions: { sessionId: string; status: string; requests: unknown[] | null }[] };

/** The driven snapshot with the session in `status` and nothing waiting on the person. */
function snapshot(status: string) {
  const snap = fixture<Snapshot>("snapshot-driven.json");
  Object.assign(
    snap.sessions.find(x => x.sessionId === SESSION)!,
    { status, requests: [] },
  );
  return snap;
}

/** The page with what waits on the person: the batch's permission prompt (request 7, with its options) and question (8), and a notice. */
async function needsYouShot(page: Page, baseURL: string, theme: string) {
  await page.goto(`/api/test/sign-in?email=asks-${theme}%40example.com&next=/sessions`);
  const st = await connectDrivenStation(page, baseURL, "devbox");
  const asking = fixture<Snapshot>("snapshot-driven.json");
  asking.sessions
    .find(x => x.sessionId === SESSION)!
    .requests!.push({ id: 8, kind: "question", title: "Which branch should the pull request go to?", at: "2026-12-05T09:21:14.000Z" });
  expect((await st.postACP(fixture("acp-batch.json"))).status).toBeLessThan(300);
  const notice = relayed(15, { sessionUpdate: "notice", title: "Context compacted", description: "older turns were summarized" });
  expect((await st.postACP({ messages: [notice] })).status).toBeLessThan(300);
  expect((await st.sendSnapshot(asking)).status).toBe(204);
  await page.goto(`/sessions/devbox/${SESSION}`);
  await expect(page.getByTestId("needs-you").getByRole("button").first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/${theme}-7-needs-you.png` });
  await st.disconnect();
}

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme, viewport: { width: 390, height: 844 } });
    test.skip(!DIR, "only with E2E_SHOTS");

    test(`session page screenshots, ${theme}`, async ({ page, baseURL }) => {
      const shot = (name: string) => page.screenshot({ path: `${DIR}/${theme}-${name}.png` });
      // A browser with speech recognition, so the microphone shows as on a phone.
      await page.addInitScript(() => {
        (window as unknown as Record<string, unknown>).SpeechRecognition = class {
          start() {}
          stop() {}
        };
      });
      await page.goto(`/api/test/sign-in?email=shots-${theme}%40example.com&next=/sessions`);
      const st = await connectDrivenStation(page, baseURL!, "devbox");
      expect((await st.sendSnapshot(snapshot("idle"))).status).toBe(204);
      await page.goto(`/sessions/devbox/${SESSION}`);
      await expect(page.locator("[data-live]").first()).toHaveAttribute("data-live", "live");
      const answer = { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `Both pass now, **20 runs each**:\n\n${TABLE}` } };
      const messages = [
        relayed(40, run("t40", "npx playwright test login.spec.ts --repeat-each 20", "completed")),
        relayed(41, run("t41", "npx playwright test logout.spec.ts --repeat-each 20", "completed")),
        relayed(42, { sessionUpdate: "usage_update", used: 53000, size: 200000 }),
        relayed(43, answer),
      ];
      expect((await st.postACP({ messages })).status).toBeLessThan(300);
      await expect(page.locator("main table")).toBeVisible();
      // Next's dev badge is not part of the page.
      await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
      await page.waitForTimeout(500);
      await shot("1-finished");

      const steps = page.getByTestId("tool-steps").last().locator("summary").first();
      if ((await steps.count()) > 0) {
        await steps.click();
        await page.waitForTimeout(300);
      }
      await shot("2-steps-open");
      if ((await steps.count()) > 0) {
        await steps.click();
      }

      expect((await st.sendSnapshot(snapshot("busy"))).status).toBe(204);
      const prompt = { sessionUpdate: "user_message_chunk", content: { type: "text", text: "Also run the linter." } };
      expect((await st.postACP({ messages: [relayed(44, prompt), relayed(45, run("t45", "npm run lint", "in_progress"))] })).status).toBeLessThan(300);
      await expect(page.getByRole("button", { name: "Cancel turn" })).toBeVisible();
      await page.waitForTimeout(500);
      await shot("3-working");

      const plus = page.getByRole("button", { name: "Mode and model" });
      if ((await plus.count()) > 0) {
        await plus.click();
        await page.waitForTimeout(300);
        await shot("4-plus-menu");
        await page.keyboard.press("Escape");
      }

      await page.getByRole("button", { name: "More for this session" }).first().click();
      await page.waitForTimeout(300);
      await shot("5-more-menu");
      await page.keyboard.press("Escape");

      await page.getByRole("textbox", { name: "Prompt" }).focus();
      await page.setViewportSize({ width: 390, height: 844 - 336 });
      await page.waitForTimeout(500);
      await shot("6-keyboard");

      await st.disconnect();
    });

    test(`session page screenshot with what waits on the person, ${theme}`, async ({ page, baseURL }) => {
      await needsYouShot(page, baseURL!, theme);
    });
  });
}
