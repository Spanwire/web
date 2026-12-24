// A message's three states on the workspace page (#409): a message to an agent bound to a driven session goes into it as a prompt; carried
// whole, it is delivered, not waiting; one cut to fit the prompt stays waiting until the agent reads it. The log, the figures and the agent's
// details say so.
import { expect, test, type Page } from "./fixtures";
import { bindSession, connectDrivenStation, makeAgent, signInWithWorkspace } from "./seed";
import { fixture } from "../tests/fake-station";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const SHORT = "Please rebase onto main.";
/** As long as a message may be: with the wake's words around it, it is cut to fit the prompt. */
const LONG = "z".repeat(20_000);
const DETAILS = "Details of the selected agent";

/** Writes `text` to the agent selected in the overview's details, as oneself (the Messages chat with a session's agent is its session). */
async function writeFromDetails(page: Page, text: string) {
  await page.getByRole("complementary", { name: DETAILS }).getByRole("button", { name: "Message as you" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Message" }).fill(text);
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog.getByText(/Sent/)).toBeVisible();
  await page.keyboard.press("Escape");
}

test("a message a wake carried whole shows as delivered, one cut to fit as waiting (#409)", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "dora@example.com", "dora-team");
  await page.goto("/agents");
  await makeAgent(page, "dora-team", "builder");
  const st = await connectDrivenStation(page, baseURL!, "dora-box");
  await bindSession(page, "builder", "dora-box", SESSION);
  // The hub wakes through a station only with a snapshot taken since the binding.
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "dora-team" })).toBeVisible();
  const node = page.getByRole("button", { name: /^builder, / });
  await node.focus();
  await page.keyboard.press("Enter");
  await writeFromDetails(page, SHORT);
  await writeFromDetails(page, LONG);
  const prompted = () => st.acp.filter(m => m.method === "session/prompt").length;
  await expect.poll(prompted).toBe(2);

  // The page reads the workspace again every 10 seconds, and at once on a message: no reload needed.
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

  const inspector = page.getByRole("complementary", { name: DETAILS });
  await expect(inspector).toContainText("1 waiting");
  await expect(inspector).toContainText("1 delivered");
  await st.disconnect();
});
