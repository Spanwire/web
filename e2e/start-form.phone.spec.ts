// The Start-a-session form on a phone: the first request's example fits its field, Start comes last (start-form.spec.ts on a desktop).
import { expect, test } from "./fixtures";
import { connectDrivenStation, signInWithWorkspace } from "./seed";

test("on a phone the first request's example fits and Start comes last", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "starter-phone@example.com", "Starts");
  const st = await connectDrivenStation(page, baseURL!, "start-box");
  // Start session is the station tab's action: it opens the form in a dialog.
  await page.goto("/sessions/start-box");
  await page.getByRole("button", { name: "Start session" }).click();
  const form = page.getByRole("dialog").getByRole("form", { name: "Start a session" });
  const request = form.getByLabel(/first request/i);
  expect(await request.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(form.locator("input, select, textarea, button").last()).toHaveText("Start session");
  // Remote Control starts from the station's default, off in the fixture (#293).
  await expect(form.getByRole("checkbox", { name: /Remote Control/ })).not.toBeChecked();
  await st.disconnect();
});
