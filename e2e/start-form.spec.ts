// The Start-a-session form on a station that drives sessions: the first request has room for its example, Remote Control starts from the
// station's default (off in the fixture) and goes to the station only once ticked (#293), and Start comes last, after every choice.
import { expect, test } from "./fixtures";
import { connectDrivenStation, signInWithWorkspace } from "./seed";

const START = "Start session";

test("starting a driven session: Remote Control from the station's default, Start after every field", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "starter@example.com", "Starts");
  const st = await connectDrivenStation(page, baseURL!, "start-box");
  // Start session is the station tab's action: it opens the form in a dialog.
  await page.goto("/sessions/start-box");
  await page.getByRole("button", { name: START }).click();
  const form = page.getByRole("dialog").getByRole("form", { name: "Start a session" });
  const remote = form.getByRole("checkbox", { name: /Remote Control/ });
  await expect(remote).not.toBeChecked();
  const request = form.getByLabel(/first request/i);
  expect(await request.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  const last = await form.locator("input, select, textarea, button").last();
  await expect(last).toHaveText(START);

  await request.fill("tidy the changelog");
  await remote.check();
  await form.getByRole("button", { name: START }).click();
  // A driven start is session/new with the choices in its _meta, then the first request as session/prompt (Spanwire ADR 0082).
  await expect.poll(() => st.acp.find(m => m.method === "session/new")?.params?._meta).toMatchObject({ "spanwire.app/remoteControl": true });
  await expect.poll(() => st.acp.find(m => m.method === "session/prompt")?.params?.prompt).toEqual([{ type: "text", text: "tidy the changelog" }]);
  await st.disconnect();
});
