// A station's settings (#222, #301): from the Stations list, whoever directs a station opens its settings, sees what the machine turned off
// as off and disabled, and saves the rest; the station gets one `settings` command with the whole set, and a root outside the machine's
// roots is refused with the reason.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "./fixtures";
import { FakeStation, fixture, type Command, type WireResult } from "../tests/fake-station";
import { pickAction } from "./seed";

/** Signs Cleo in and adds a station, answering with its token. */
async function addStation(page: Page): Promise<string> {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("cleo@example.com")}&next=/sessions`);
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("settings-box");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  return install.match(/STATION_TOKEN=(\S+)/)![1]!;
}

/** A protocol-4 station that refuses a root outside its own and applies everything else as sent. */
function answer(c: Command): WireResult {
  if (c.action !== "settings") {
    return { ok: true, result: null };
  }
  const roots = (c.args as { roots: string[] }).roots;
  return roots.every(r => r.startsWith("/home/you/projects")) ? { ok: true, result: c.args } : fixture<WireResult>("result-settings-refused.json");
}

/** A root outside the machine's roots is refused with the reason, and nothing reaches the station. */
async function refusesOutsideRoot(dialog: Locator) {
  await dialog.getByLabel(/Allowed folders/).fill("/srv/other");
  await dialog.getByRole("button", { name: "Save session settings" }).click();
  await expect(dialog.getByRole("alert")).toContainText("/srv/other is not under");
}

/** What the station gets once changeAndSave saved: the whole set, the Remote Control default for new sessions (#293) included. */
const SAVED = {
  allowSlashCommands: false,
  allowBypass: false,
  defaultMode: "plan",
  defaultRemoteControl: true,
  roots: ["/home/you/projects/spanwire"],
  stopIdleAfterMinutes: 30,
  // Not on the page: the hub sends what the station reported along, so that saving the rest does not change it.
  workingCopies: "keep",
};

/** Changes every session setting the machine allows, then saves them. */
async function changeAndSave(dialog: Locator) {
  await dialog.getByRole("checkbox", { name: /Send slash commands/ }).uncheck();
  await dialog.getByLabel("Mode new sessions start in").selectOption("plan");
  await dialog.getByRole("checkbox", { name: /Start new sessions on claude.ai too/ }).check();
  await dialog.getByLabel(/Allowed folders/).fill("/home/you/projects/spanwire");
  await dialog.getByLabel(/Stop a driven session after this many idle minutes/).fill("30");
  await dialog.getByRole("button", { name: "Save session settings" }).click();
}

test("a station's settings: what the machine turned off stays off, the rest is saved", async ({ page, baseURL }) => {
  const st = new FakeStation(req => fetch(req), baseURL!, await addStation(page));
  st.answer = answer;
  expect((await st.connect()).status).toBe(200);
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);

  await pickAction(page.getByTestId("station"), "Settings");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox", { name: /Allow bypassPermissions/ })).toBeDisabled();
  await expect(dialog.getByText("Turned off on the machine.")).toBeVisible();
  // The dialog fades in; axe measures contrast through its opacity, so it waits until the dialog is fully there.
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  const a11y = await new AxeBuilder({ page }).include("[role=dialog]").analyze();
  expect(a11y.violations.map(v => v.id)).toEqual([]);

  await refusesOutsideRoot(dialog);
  await changeAndSave(dialog);
  await expect(page.getByTestId("toast").filter({ hasText: "settings-box applied the settings." })).toBeVisible();
  expect(st.commands.filter(c => c.action === "settings").map(c => c.args)).toEqual([SAVED]);
  await st.disconnect();
});
