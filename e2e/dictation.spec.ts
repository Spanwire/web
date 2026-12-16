// Dictation in a driven session's composer (#284): with speech recognition in the browser the microphone shows, it keeps listening while
// the field fills, so a second phrase still arrives, and an error says why it stopped. The recognition is a fake the test speaks into.
import { expect, test, type Page } from "./fixtures";
import { connectDrivenStation } from "./seed";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";

/** Signs in, connects a station whose session is waiting, and opens its page. */
async function openSession(page: Page, baseURL: string, email: string) {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=/sessions`);
  const st = await connectDrivenStation(page, baseURL, "mic-box");
  await page.goto(`/sessions/mic-box/${SESSION}`);
  await expect(page.locator("[data-live]").first()).toHaveAttribute("data-live", "live");
  return st;
}

/** A speech recognition the test speaks into: `window.dictation` is the one listening, and `say` hands it a finished phrase. */
async function fakeDictation(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.SpeechRecognition = class {
      onend: (() => void) | null = null;
      start() {
        w.dictation = this;
      }
      stop() {
        w.dictation = null;
        this.onend?.();
      }
    };
  });
}

/** The fake recognition as the test reaches it in the page. */
type Listening = {
  dictation: {
    onresult: (e: unknown) => void;
    onerror: (e: unknown) => void;
    stop: () => void;
  };
};

/** Hands the listening recognition a finished phrase, or an error and its end. */
const say = (page: Page, phrase: string) =>
  page.evaluate(text => {
    const r = (window as unknown as Listening).dictation;
    r.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: text } }] });
  }, phrase);
const fail = (page: Page, error: string) =>
  page.evaluate(code => {
    const r = (window as unknown as Listening).dictation;
    r.onerror({ error: code });
    r.stop();
  }, error);

test("dictation keeps listening while the field fills, and says why it stopped", async ({ page, baseURL }) => {
  await fakeDictation(page);
  const st = await openSession(page, baseURL!, "mic@example.com");
  const field = page.getByRole("textbox", { name: "Prompt" });
  await expect(page.getByRole("button", { name: "Dictate" })).toBeVisible();
  await page.getByRole("button", { name: "Dictate" }).click();
  await say(page, "Run the linter");
  await expect(field).toHaveValue("Run the linter");
  await expect(page.getByRole("button", { name: "Stop dictating" })).toHaveAttribute("aria-pressed", "true");
  await say(page, "and the tests.");
  await expect(field).toHaveValue("Run the linter and the tests.");
  await page.getByRole("button", { name: "Stop dictating" }).click();
  await expect(page.getByRole("button", { name: /dictat/i })).toHaveCount(0);

  await field.fill("");
  await page.getByRole("button", { name: "Dictate" }).click();
  await fail(page, "not-allowed");
  await expect(page.getByText("Dictation stopped: not-allowed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Dictate" })).toHaveAttribute("aria-pressed", "false");
  await st.disconnect();
});
