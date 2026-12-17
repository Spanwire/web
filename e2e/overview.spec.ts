// The overview (ADR 0048): a workspace with one agent drawn as a node, its inspector, and a message written as oneself arriving live in
// the log and on the graph's wire, without reloading the page.
import { expect, test } from "./fixtures";
import { makeAgent, newWorkspace } from "./seed";

test("the overview draws a workspace's agents and shows a message live", async ({ page }) => {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("eve@example.com")}&next=/workspaces`);
  await newWorkspace(page, "Grid room");

  await page.goto("/agents");
  await makeAgent(page, "Grid room", "scout");
  await page.keyboard.press("Escape");

  // The overview: the workspace's title, its agent as a node, the inspector on it.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Grid room" })).toBeVisible();
  const node = page.getByRole("button", { name: /^scout, / });
  await expect(node).toBeVisible();
  await node.focus();
  await page.keyboard.press("Enter");
  await expect(node).toHaveAttribute("aria-pressed", "true");
  const inspector = page.getByRole("complementary", { name: "Details of the selected agent" });
  await expect(inspector.getByRole("heading", { name: "scout" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "live" }).first()).toBeVisible();

  // Writing to it as oneself: the message shows in the log through the live stream.
  await expect(page.getByTestId("log-row")).toHaveCount(0);
  await inspector.getByRole("button", { name: "Message as you" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Message" }).fill("hello from the grid");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog.getByText(/Sent/)).toBeVisible();
  await page.keyboard.press("Escape");
  const row = page.getByTestId("log-row").first();
  await expect(row).toContainText("scout");
  await expect(row).toContainText("hello from the grid");
  await expect(row).toContainText("waiting");
});
