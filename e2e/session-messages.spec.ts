// What a driven session's page makes of messages in a row (Spanwire #298): two prompts are two bubbles, and nothing in the conversation, a
// long word or a running step with a long command, is wider than the page.
import { expect, test } from "./fixtures";
import { connectDrivenStation } from "./seed";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const LONG = "oil".repeat(300);

/** A `session/update` of the session, as its station relays it. */
const relayed = (update: Record<string, unknown>) => ({ jsonrpc: "2.0", method: "session/update", params: { sessionId: SESSION, update } });
const said = (sessionUpdate: string, messageId: string, text: string) => relayed({ sessionUpdate, messageId, content: { type: "text", text } });

test("two prompts sent in a row are two bubbles, and nothing long is wider than the page", async ({ page, baseURL }) => {
  await page.goto("/api/test/sign-in?email=inarow%40example.com&next=/sessions");
  const st = await connectDrivenStation(page, baseURL!, "row-box");
  await page.goto(`/sessions/row-box/${SESSION}`);
  await expect(page.getByTestId("driven-session")).toHaveAttribute("data-live", "live");
  const batch = [
    said("user_message_chunk", "p1", "Paint the door green"),
    said("user_message_chunk", "p2", LONG),
    said("agent_message_chunk", "m1", `Green it is: ${LONG}`),
    relayed({ sessionUpdate: "tool_call", toolCallId: "t-long", title: `paint ${LONG}`, kind: "execute", status: "in_progress" }),
  ];
  expect((await st.postACP(batch)).status).toBeLessThan(300);
  await expect(page.getByTestId("tool-steps").last()).toContainText("paint oil");
  const bubbles = page.getByTestId("timeline-user").locator("p");
  await expect(bubbles.filter({ hasText: /^Paint the door green$/ })).toBeVisible();
  await expect(bubbles.last()).toHaveText(LONG);
  expect(await page.getByTestId("session-thread").evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
  await st.disconnect();
});
