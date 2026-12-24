// Remote Control on a driven session (#293): its ⋯ menu has "On claude.ai (Remote Control)" as an on/off item, ticked as the station
// reports it; picking it sends the station `_spanwire.app/remote_control` over ACP with the other state, and the toast says what happened.
// While a turn runs through the ACP adapter (the switch would be a prompt) the item is off.
import { expect, test } from "./fixtures";
import { acpDefault, type Acp } from "../tests/fake-station";
import { connectDrivenStation, signInWithWorkspace } from "./seed";

const ITEM = "On claude.ai (Remote Control)";
const METHOD = "_spanwire.app/remote_control";

/** The driven fixture's sessions: one waiting on a request with Remote Control on, one stopped with it off. */
const WAITING = "devbox-4b19";
const STOPPED = { id: "c2f81e4a-9d63-4b07-a5e1-7f0b3c8d2e19", name: "devbox-77d0" };

/** The station's answer: the state it switched to for Remote Control, its default for everything else. */
function respond(m: Acp) {
  return m.method === METHOD ? [{ jsonrpc: "2.0", id: m.id, result: { remoteControl: m.params?.remoteControl } }] : acpDefault(m);
}

test("Remote Control switches from a driven session's ⋯ menu, not while its turn runs", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "remote@example.com", "Remotes");
  const st = await connectDrivenStation(page, baseURL!, "remote-box");
  st.respond = respond;

  await page.goto("/sessions/remote-box");
  const menuOf = (name: string) =>
    page
      .getByTestId("session")
      .filter({ hasText: name })
      .getByRole("button", { name: /^More for / });
  await menuOf(WAITING).click();
  const waiting = page.getByRole("menuitemcheckbox", { name: ITEM });
  await expect(waiting).toBeChecked();
  await expect(waiting).toBeDisabled();
  await page.keyboard.press("Escape");

  await menuOf(STOPPED.name).click();
  const stopped = page.getByRole("menuitemcheckbox", { name: ITEM });
  await expect(stopped).not.toBeChecked();
  await stopped.click();

  await expect.poll(() => st.acp.find(m => m.method === METHOD)?.params).toEqual({ sessionId: STOPPED.id, remoteControl: true });
  await expect(page.getByTestId("toast").filter({ hasText: `${STOPPED.name} is on claude.ai again (Remote Control on).` })).toBeVisible();
  await st.disconnect();
});
