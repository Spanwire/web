// An agent the hub made for a session retires with it (#406, Spanwire ADR 0087): once the station reports the session stopped, its agent
// is no longer on the Agents page or on the workspace's graph.
import { expect, test } from "./fixtures";
import { fixture, type Command, type WireResult } from "../tests/fake-station";
import { connectDrivenStation, openStart, signInWithWorkspace } from "./seed";

type Snapshot = { sessions: { shortId: string | null; pid?: number | null }[] };
const SHORT_ID = "d1228030";

test("a session that stops takes its agent off the Agents page and the graph", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "retiree@example.com", "Retirees");
  const st = await connectDrivenStation(page, baseURL!, "retire-box");
  // A background start: it answers with the fixture's background session, which the snapshot reports.
  st.answer = (c: Command): WireResult => (c.action === "start" ? fixture<WireResult>("result-ok.json") : { ok: true, result: null });

  const dialog = await openStart(page, "retire-box");
  await expect(dialog.getByRole("group", { name: "Workspaces" }).getByRole("checkbox", { name: "Retirees" })).toBeChecked();
  await dialog.getByLabel("Runs").selectOption("background");
  await dialog.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: /joined Retirees/ })).toBeVisible();
  const running = fixture<Snapshot>("snapshot-driven.json");
  expect((await st.sendSnapshot(running)).status).toBe(204);
  const row = page.locator(`[data-testid="session"][data-short="${SHORT_ID}"]`);
  await expect(row).toContainText(/agent retire-box-[0-9a-f]{4} · in Retirees/);
  const agent = /agent (retire-box-[0-9a-f]{4})/.exec((await row.textContent()) ?? "")![1]!;

  await page.goto("/agents");
  await expect(page.getByTestId("agent-row").getByRole("link", { name: agent })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("button", { name: new RegExp(`^${agent}, `) })).toBeVisible();

  const stopped = { ...running, sessions: running.sessions.map(x => (x.shortId === SHORT_ID ? { ...x, pid: 0 } : x)) };
  expect((await st.sendSnapshot(stopped)).status).toBe(204);

  await page.goto("/agents");
  await expect(page.getByRole("combobox", { name: "Sort by" })).toBeVisible();
  await expect(page.getByTestId("agent-row").getByRole("link", { name: agent })).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Retirees" })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`^${agent}, `) })).toHaveCount(0);
  await st.disconnect();
});
