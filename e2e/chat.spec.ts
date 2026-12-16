// The Messages chat (#239): a new message to agents picked from suggestions (#237), Ctrl+Enter to send, and an agent's answer appearing
// live in the open conversation and as an unread count on another one (#238), without a reload.
import { expect, test, type Page } from "./fixtures";
import { makeAgent, signInWithWorkspace } from "./seed";

/** Makes an agent in the workspace and answers with its token. */
async function agentWithToken(page: Page, workspace: string, name: string): Promise<string> {
  await page.goto("/agents");
  const token = (await makeAgent(page, workspace, name)).getByTestId("agent-token");
  return (await token.textContent())!.trim();
}

/** The agent with `token` writes `text` to the person `to` over the agent REST API. */
async function agentWrites(page: Page, token: string, to: string, text: string) {
  const r = await page.request.post("/agent/v1/messages", { headers: { authorization: `Bearer ${token}` }, data: { to, text } });
  expect(r.status()).toBe(201);
}

test("the chat: suggestions and chips, Ctrl+Enter, and answers arriving live", async ({ page }) => {
  await signInWithWorkspace(page, "chatty@example.com", "Chatroom");
  const helper = await agentWithToken(page, "Chatroom", "helper");
  const scout = await agentWithToken(page, "Chatroom", "scout");

  // A new message: the empty field lists every agent one can write to, under its workspace, and one is picked with the keys.
  await page.goto("/messages?with=new");
  const to = page.getByRole("textbox", { name: "To" });
  await expect(to).toBeEnabled();
  await to.click();
  const listed = page.getByRole("list", { name: "To" }).last();
  await expect(listed).toContainText("Chatroom");
  await expect(listed.getByRole("button")).toHaveText([/^helper/, /^scout/]);
  await to.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("button", { name: /^scout/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("recipient")).toHaveText("scout");
  await to.press("Backspace");
  await expect(page.getByTestId("recipient")).toHaveCount(0);

  // A name nobody has can't be picked; a picked agent is a chip, Backspace takes it off again.
  await to.fill("nobody");
  await expect(page.getByText("No agent you can write to is called “nobody”.")).toBeVisible();
  await to.fill("hel");
  await expect(page.getByRole("button", { name: /^helper/ })).toContainText("Chatroom");
  await to.press("Enter");
  await expect(page.getByTestId("recipient")).toHaveText("helper");
  await to.press("Backspace");
  await expect(page.getByTestId("recipient")).toHaveCount(0);
  // ↓ moves into the suggestions, Enter on one picks it.
  await to.fill("help");
  await to.press("ArrowDown");
  await expect(page.getByRole("button", { name: /^helper/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("recipient")).toHaveText("helper");

  // Ctrl+Enter sends; the conversation opens with the line as sent.
  const text = page.getByRole("textbox", { name: "New message" });
  await text.fill("can you check the build?");
  await text.press("Control+Enter");
  const thread = page.getByRole("region", { name: "helper" });
  await expect(thread.getByTestId("chat-line").filter({ hasText: "can you check the build?" })).toContainText("sent");

  // The agents answer: helper's line appears in the open thread, scout's conversation shows up with one unread, no reload.
  await agentWrites(page, helper, "chatty", "green on main");
  await expect(thread.getByTestId("chat-line").filter({ hasText: "green on main" })).toHaveAttribute("data-mine", "false");
  await agentWrites(page, scout, "chatty", "found two flaky tests");
  const scoutRow = page.getByTestId("conversation").filter({ hasText: "scout" });
  await expect(scoutRow.getByLabel("1 unread")).toBeVisible();

  // The page lists the conversations beside the open one; opening scout's reads it and its composer writes to scout.
  await expect(page.getByRole("main").getByRole("navigation", { name: "Conversations" })).toContainText("scout");
  // The side bar lists the chat among the recent ones, once the page is drawn again.
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Side bar" }).getByRole("link", { name: /^scout/ })).toBeVisible();
  await scoutRow.click();
  await expect(page).toHaveURL(/\?with=scout/);
  await expect(page.getByRole("region", { name: "scout" }).getByTestId("chat-line")).toHaveText(/found two flaky tests/);
  await expect(scoutRow.getByLabel("1 unread")).toHaveCount(0);
  const reply = page.getByRole("textbox", { name: "Message to scout" });
  await reply.fill("which ones?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("region", { name: "scout" }).getByTestId("chat-line").last()).toContainText("which ones?");
});
