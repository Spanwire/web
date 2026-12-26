// A driven session's page on a phone, next to the Claude app (#284): the header has back (to the side bar), the title, the context ring and ⋯; a run of
// tool steps is one line that opens; the composer is one rounded bar (+, the field, the microphone, a round send, and while the session
// works "Queue message" and a round stop); tables draw only horizontal rules; the person's bubble is brand-design's light blue. The
// microphone is e2e/dictation.spec.ts (in Chromium, whose coverage counts). Screenshots: session-shots.phone.spec.ts.
import { expect, test, type Page } from "./fixtures";
import { connectDrivenStation } from "./seed";
import type { FakeStation } from "../tests/fake-station";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const TABLE = "| Test | Result |\n| --- | --- |\n| `login.spec.ts` | passes |\n| `logout.spec.ts` | passes |";

/** An update of the session as the station relays it. */
const relayed = (update: Record<string, unknown>) => ({ jsonrpc: "2.0", method: "session/update", params: { sessionId: SESSION, update } });

/** Signs in, connects a station whose session is waiting, opens its page and relays the context used and an answer with a table. */
async function openSession(page: Page, baseURL: string, email: string): Promise<FakeStation> {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=/sessions`);
  const st = await connectDrivenStation(page, baseURL, "phone-box");
  await page.goto(`/sessions/phone-box/${SESSION}`);
  await expect(page.locator("[data-live]").first()).toHaveAttribute("data-live", "live");
  // Next's dev badge sits over the composer's + at the bottom left; a production build has none.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const answer = { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `Both pass now:\n\n${TABLE}` } };
  const messages = [relayed({ sessionUpdate: "usage_update", used: 53000, size: 200000 }), relayed(answer)];
  expect((await st.postACP(messages)).status).toBeLessThan(300);
  await expect(page.locator("main table")).toBeVisible();
  return st;
}

test("the session page on a phone looks like the Claude app's", async ({ page, baseURL }) => {
  const st = await openSession(page, baseURL!, "phone-look@example.com");
  const main = page.getByRole("main");

  // The header: back to the side bar, the context as a ring with its share, the ⋯ menu saying where the conversation comes from.
  // The back chevron opens the side bar, as the Claude app's goes back to the conversations.
  await page.getByRole("button", { name: "Open the side bar" }).tap();
  await expect(page.getByRole("dialog", { name: "Side bar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("context-ring")).toContainText("27%");
  await main.locator("header").getByRole("button", { name: "More for this session" }).click();
  await expect(page.getByTestId("conversation-source")).toHaveText("From station phone-box · live");
  await page.keyboard.press("Escape");

  // The history's two tool calls are one line, which opens to the steps.
  const steps = page.getByTestId("tool-steps");
  await expect(steps).toHaveCount(1);
  await expect(steps.locator("summary").first()).toHaveText("1 command, 1 tool");
  await expect(page.getByTestId("tool-call").first()).toBeHidden();
  await steps.locator("summary").first().click();
  await expect(page.getByTestId("tool-call").first()).toContainText("npm test -- login.spec.ts");

  // A table has rules between its rows only; the person's bubble is light blue.
  const cell = main.locator("td").first();
  await expect(cell).toHaveCSS("border-left-width", "0px");
  await expect(cell).toHaveCSS("border-bottom-width", "1px");
  await expect(page.getByTestId("timeline-user").first()).toHaveCSS("background-color", "rgb(220, 235, 252)");

  // The plan and subagents come before the conversation: the composer is the last thing on the page.
  const panels = await page.getByTestId("session-panels").boundingBox();
  const bar = await page.getByRole("form", { name: "Prompt" }).boundingBox();
  expect(panels!.y).toBeLessThan(bar!.y);
  // Without speech recognition in the browser there is no microphone (the dictation test gives it one).
  await expect(page.getByRole("button", { name: "Dictate" })).toHaveCount(0);

  // The composer: one bar; the session waits, so the field queues and a round stop cancels the turn; the + holds the mode and model.
  const field = page.getByRole("textbox", { name: "Prompt" });
  await expect(field).toHaveAttribute("placeholder", "Queue message");
  await expect(page.getByRole("button", { name: "Cancel turn" })).toBeVisible();
  await field.fill("Also run the linter.");
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
  await page.getByRole("button", { name: "Mode and model" }).click();
  await expect(page.getByLabel("Permission mode")).toBeVisible();
  // The panel opens with the focus on the panel itself, not on the select (#63): on a phone a
  // focused select opens its picker over the panel.
  await expect(page.locator('[data-slot="popover-content"]')).toBeFocused();
  await page.keyboard.press("Escape");
  // With the keyboard open the page shrinks instead of being covered, and the composer stays in view.
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /interactive-widget=resizes-content/);
  await field.focus();
  await expect(page.getByRole("form", { name: "Prompt" })).toBeInViewport();
  // A field's text is 16px on a touch screen, so iOS doesn't zoom the page into it on focus (Spanwire/spanwire#465).
  await expect(field).toHaveCSS("font-size", "16px");
  await st.disconnect();
});
