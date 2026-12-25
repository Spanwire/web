// Connector groups on a phone (#461): the ticks saved as a group, which after a reload of the page is a button that ticks them with one
// tap and is pressed; the start sends its names as the selection. Skipped while the hub doesn't answer
// the list (Spanwire/spanwire#463 not yet in :main).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { connectDrivenStation, openStart, signInWithWorkspace } from "./seed";

const START = "Start a session";

test("a group saved from the ticks is picked with one tap and starts with its connectors", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "groups-phone@example.com", "Groups");
  test.skip(!(await page.request.get("/api/v1/connector-groups")).ok(), "the hub keeps no connector groups yet");
  const st = await connectDrivenStation(page, baseURL!, "group-box");

  let form = (await openStart(page, "group-box")).getByRole("form", { name: START });
  const ticks = form.getByTestId("connector-ticks");
  await ticks.getByRole("button", { name: "None", exact: true }).click();
  await ticks.locator("summary").click();
  await ticks.getByRole("checkbox", { name: "Gmail", exact: true }).check();
  await expect(ticks.locator("summary")).toContainText("1 of 5 on");
  await ticks.getByRole("button", { name: "Save as group" }).click();
  await ticks.getByRole("textbox", { name: "Name of the group" }).fill("Mail");
  await ticks.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("toast")).toContainText("Saved the group Mail.");

  // Another start begins with everything ticked; the group is one tap.
  await page.reload();
  form = (await openStart(page, "group-box")).getByRole("form", { name: START });
  const mail = form.getByRole("button", { name: "Mail", exact: true });
  await expect(form.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  await mail.click();
  await expect(mail).toHaveAttribute("aria-pressed", "true");
  await expect(form.getByRole("button", { name: "Mail: more" })).toBeVisible();
  const a11y = await new AxeBuilder({ page }).include("[role=dialog]").analyze();
  expect(a11y.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target.join(" ")) }))).toEqual([]);

  await form.getByRole("button", { name: "Start session" }).click();
  await expect
    .poll(() => st.acp.find(m => m.method === "session/new")?.params?._meta)
    .toMatchObject({ "spanwire.app/selection": { connectors: ["claude.ai Gmail"], plugins: [] } });
  await st.disconnect();
});
