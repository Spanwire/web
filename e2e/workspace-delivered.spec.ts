// A message's three states on the workspace page (#409): a message to an agent bound to a driven session goes into it as a prompt; carried
// whole, it is delivered, not waiting; one cut to fit the prompt stays waiting until the agent reads it. The log, the figures and the agent's
// details say so.
import { expect, test } from "./fixtures";
import { bindSession, connectDrivenStation, makeAgent, signInWithWorkspace, writeAsYourself } from "./seed";
import { fixture } from "../tests/fake-station";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const SHORT = "Please rebase onto main.";
/** As long as a message may be: with the wake's words around it, it is cut to fit the prompt. */
const LONG = "z".repeat(20_000);

test("a message a wake carried whole shows as delivered, one cut to fit as waiting (#409)", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "dora@example.com", "dora-team");
  await page.goto("/agents");
  await makeAgent(page, "dora-team", "builder");
  const st = await connectDrivenStation(page, baseURL!, "dora-box");
  await bindSession(page, "builder", "dora-box", SESSION);
  // The hub wakes through a station only with a snapshot taken since the binding.
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);

  await writeAsYourself(page, "builder", SHORT);
  await writeAsYourself(page, "builder", LONG);
  const prompted = () => st.acp.filter(m => m.method === "session/prompt").length;
  await expect.poll(prompted).toBe(2);

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "dora-team" })).toBeVisible();
  const rows = page.getByTestId("log-row");
  await expect(rows.filter({ hasText: SHORT })).toContainText("delivered");
  await expect(rows.filter({ hasText: "zzzz" })).toContainText("waiting");

  const figure = (label: string) =>
    page
      .getByLabel("Key figures")
      .locator("div")
      .filter({ has: page.getByRole("term").filter({ hasText: new RegExp(`^${label}$`) }) });
  await expect(figure("waiting").getByRole("definition")).toHaveText("1");
  await expect(figure("delivered").getByRole("definition")).toHaveText("1");

  const node = page.getByRole("button", { name: /^builder, / });
  await node.focus();
  await page.keyboard.press("Enter");
  const inspector = page.getByRole("complementary", { name: "Details of the selected agent" });
  await expect(inspector).toContainText("1 waiting");
  await expect(inspector).toContainText("1 delivered");
  await st.disconnect();
});
