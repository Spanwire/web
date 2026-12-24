// A session's agent and its workspaces (#286): the Start session dialog ticks the person's only workspace for a new agent, the session's row
// names the workspaces its agent is in, and the row's ⋯ menu adds more through Workspaces….
import { expect, test } from "./fixtures";
import { fixture, type Command, type WireResult } from "../tests/fake-station";
import { connectDrivenStation, newWorkspace, openStart, pickAction, signInWithWorkspace } from "./seed";

test("a new agent joins the ticked workspace at the start, and more from the row's ⋯ menu", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "crew@example.com", "Crew");
  const st = await connectDrivenStation(page, baseURL!, "crew-box");
  // A background start: it answers with the fixture's background session, which the snapshot reports.
  st.answer = (c: Command): WireResult => (c.action === "start" ? fixture<WireResult>("result-ok.json") : { ok: true, result: null });

  const dialog = await openStart(page, "crew-box");
  const ticks = dialog.getByRole("group", { name: "Workspaces" });
  await expect(ticks.getByRole("checkbox", { name: "Crew" })).toBeChecked();
  await dialog.getByLabel("Runs").selectOption("background");
  await dialog.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByTestId("toast").filter({ hasText: /joined Crew/ })).toBeVisible();
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);

  const row = page.locator('[data-testid="session"][data-short="d1228030"]');
  await expect(row).toContainText(/agent crew-box-[0-9a-f]{4} · in Crew/);

  await page.goto("/workspaces");
  await newWorkspace(page, "Side");
  await page.goto("/sessions/crew-box");
  await pickAction(row, "Workspaces…");
  const picker = page.getByRole("dialog", { name: /^Workspaces of crew-box-/ });
  await expect(picker.getByRole("checkbox", { name: "Crew" })).toBeDisabled();
  await picker.getByRole("checkbox", { name: "Side" }).check();
  await picker.getByRole("button", { name: "Join" }).click();
  await expect(picker).toBeHidden();
  await expect(row).toContainText("in Crew, Side");
  await st.disconnect();
});
