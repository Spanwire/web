// Connector groups on a phone (#461): the ticks saved as a group (Escape gives up naming, Enter saves and starts nothing), which after a
// reload of the page is a button that ticks them with one tap and is pressed; the start sends its names as the selection. Skipped while
// the hub doesn't answer the list.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "./fixtures";
import { connectDrivenStation, openStart, signInWithWorkspace } from "./seed";
import type { FakeStation } from "../tests/fake-station";

const START = "Start a session";

/** Only Gmail ticked, then named "Mail" with Enter, after an Escape that gave up the first naming; no session starts. */
async function saveMail(page: Page, ticks: Locator, st: FakeStation) {
  await ticks.getByRole("button", { name: "None", exact: true }).click();
  await ticks.locator("summary").click();
  await ticks.getByRole("checkbox", { name: "Gmail", exact: true }).check();
  await expect(ticks.locator("summary")).toContainText("1 of 5 on");
  const saveAs = ticks.getByRole("button", { name: "Save as group" });
  const name = ticks.getByRole("textbox", { name: "Name of the group" });
  await saveAs.click();
  await name.press("Escape");
  await expect(name).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
  await saveAs.click();
  await name.fill("Mail");
  await name.press("Enter");
  await expect(page.getByTestId("toast")).toContainText("Saved the group Mail.");
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(st.acp.filter(m => m.method === "session/new")).toEqual([]);
}

test("a group saved from the ticks is picked with one tap and starts with its connectors", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "groups-phone@example.com", "Groups");
  // The page's calls carry its header (client/hub.ts); without it the hub refuses.
  const groups = await page.request.get("/api/v1/connector-groups", { headers: { "x-spanwire-page": "1" } });
  test.skip(groups.status() === 404, "the hub keeps no connector groups yet");
  expect(groups.status()).toBe(200);
  const st = await connectDrivenStation(page, baseURL!, "group-box");
  const ticks = (await openStart(page, "group-box")).getByRole("form", { name: START }).getByTestId("connector-ticks");
  await saveMail(page, ticks, st);

  // Another start begins with everything ticked; the group is one tap.
  await page.reload();
  const form = (await openStart(page, "group-box")).getByRole("form", { name: START });
  const mail = form.getByRole("button", { name: "Mail", exact: true });
  await expect(form.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  await mail.click();
  await expect(mail).toHaveAttribute("aria-pressed", "true");
  await expect(form.getByRole("button", { name: "Mail: more" })).toBeVisible();
  // Axe measures the colours as they are now: a button still fading to its pressed colour would fail.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map(x => (x instanceof CSSTransition ? x.finished : null))));
  const a11y = await new AxeBuilder({ page }).include("[role=dialog]").analyze();
  expect(a11y.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target.join(" ")) }))).toEqual([]);

  await form.getByRole("button", { name: "Start session" }).click();
  await expect
    .poll(() => st.acp.find(m => m.method === "session/new")?.params?._meta)
    .toMatchObject({ "spanwire.app/selection": { connectors: ["claude.ai Gmail"], plugins: [] } });
  await st.disconnect();
});
