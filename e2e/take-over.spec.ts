// Continue in Spanwire (#253): a session in a terminal is marked so on its station's page, its ⋯ menu offers Continue in Spanwire, which
// asks first; the station gets take_over, and once it reports the session driven its page opens. A busy session doesn't offer it.
import { expect, test } from "./fixtures";
import { FakeStation, fixture, type Command, type WireResult } from "../tests/fake-station";
import { pickAction } from "./seed";

/** The action's name, in the menu and on the dialog's button. */
const CONTINUE = "Continue in Spanwire";

const TERMINAL = { id: "73fa1024-c63a-4eed-9340-35723ddac6c1", name: "devbox-5e" };

type Snap = { sessions: Record<string, unknown>[] };

/** The fixture snapshot with the terminal session now driven, as the station reports it after the take-over. */
function takenOver(): Snap {
  const snap = fixture<Snap>("snapshot.json");
  const driven = fixture<Snap>("snapshot-driven.json").sessions[0]!;
  snap.sessions = snap.sessions.map(x =>
    x.sessionId === TERMINAL.id
      ? { ...driven, sessionId: TERMINAL.id, shortId: TERMINAL.id.slice(0, 8), name: TERMINAL.name, status: "idle", requests: [] }
      : x,
  );
  return snap;
}

test("a terminal session continues in Spanwire", async ({ page, baseURL }) => {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("tara@example.com")}&next=/sessions`);
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("terminal-box");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const st = new FakeStation(req => fetch(req), baseURL!, install.match(/STATION_TOKEN=(\S+)/)![1]!, "5");
  st.answer = async (c: Command): Promise<WireResult> => {
    if (c.action === "take_over") {
      expect((await st.sendSnapshot(takenOver())).status).toBe(204);
      return { ok: true, result: { shortId: TERMINAL.id.slice(0, 8), name: TERMINAL.name, sessionId: TERMINAL.id } };
    }
    return c.action === "history" ? fixture<WireResult>("result-history.json") : { ok: true, result: null };
  };
  expect((await st.connect()).status).toBe(200);
  expect((await st.sendSnapshot(fixture("snapshot.json"))).status).toBe(204);

  await page.goto("/sessions/terminal-box");
  const row = page.getByTestId("session").filter({ hasText: TERMINAL.name });
  await expect(row.getByText("Runs in a terminal", { exact: false }).first()).toBeAttached();
  const busy = page.getByTestId("session").filter({ hasText: "devbox-a1f3" });
  await busy.getByRole("button", { name: /^More for / }).click();
  await expect(page.getByRole("menuitem", { name: CONTINUE })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await pickAction(row, CONTINUE);
  const dialog = page.getByRole("dialog", { name: `Continue ${TERMINAL.name} in Spanwire?` });
  await expect(dialog).toContainText("The claude in its terminal ends");
  await dialog.getByRole("button", { name: CONTINUE }).click();
  await expect(page).toHaveURL(new RegExp(`/sessions/[^/]+/${TERMINAL.id}$`));
  const sent = st.commands.find(c => c.action === "take_over");
  expect(sent?.args).toMatchObject({ sessionId: TERMINAL.id, mode: "auto", remoteControl: false });
  await st.disconnect();
});
