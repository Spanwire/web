// Remote Control on a running session (#293): a driven session's ⋯ menu has "On claude.ai (Remote Control)" as an on/off item, ticked as
// the station reports it; picking it sends the station remote_control with the other state, and the toast says what happened.
import { expect, test } from "./fixtures";
import { fixture, type Command, type WireResult } from "../tests/fake-station";
import { connectDrivenStation, signInWithWorkspace } from "./seed";

const ITEM = "On claude.ai (Remote Control)";

/** The driven fixture's session that is done (idle): it can be switched, through the ACP adapter too. */
const DONE = { id: "c2f81e4a-9d63-4b07-a5e1-7f0b3c8d2e19", name: "devbox-77d0" };

test("Remote Control switches on for a running session from its ⋯ menu", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "remote@example.com", "Remotes");
  const st = await connectDrivenStation(page, baseURL!, "remote-box");
  st.answer = (c: Command): WireResult => {
    if (c.action === "remote_control") {
      return { ok: true, result: { remoteControl: (c.args as { remoteControl: boolean }).remoteControl } };
    }
    return c.action === "history" ? fixture<WireResult>("result-history.json") : { ok: true, result: null };
  };

  await page.goto("/sessions/remote-box");
  const row = page.getByTestId("session").filter({ hasText: DONE.name });
  await row.getByRole("button", { name: /^More for / }).click();
  const item = page.getByRole("menuitemcheckbox", { name: ITEM });
  await expect(item).not.toBeChecked();
  await item.click();

  await expect.poll(() => st.commands.find(c => c.action === "remote_control")?.args).toEqual({ sessionId: DONE.id, remoteControl: true });
  await expect(page.getByTestId("toast").filter({ hasText: `${DONE.name} is on claude.ai again (Remote Control on).` })).toBeVisible();
  await st.disconnect();
});
