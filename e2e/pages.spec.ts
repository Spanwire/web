// The management pages (ADRs 0048 and 0059): the agents table lists the person's agents and a row opens the agent on its page; the
// Messages chat shows a message written as oneself.
import { expect, test } from "./fixtures";
import { makeAgent, signInWithWorkspace, writeAsYourself } from "./seed";

test("the agents table and an agent's page, and a message on the Messages page", async ({ page }) => {
  await signInWithWorkspace(page, "tom@example.com", "Ops floor");
  await page.goto("/agents");
  for (const name of ["relay", "watcher"]) {
    await makeAgent(page, "Ops floor", name);
  }
  await page.reload();
  const rows = page.getByTestId("agent-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("relay");
  await expect(rows.first()).toContainText("Ops floor");

  // A row opens the agent on a page of its own; the filter narrows the table.
  await rows.filter({ hasText: "watcher" }).getByRole("link", { name: "watcher" }).click();
  const agent = page.getByRole("main");
  await expect(agent.getByRole("heading", { level: 2, name: "watcher" })).toBeVisible();
  await agent.getByRole("button", { name: "Delete" }).click();
  await agent.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/agents\?id=/);
  await page.goto("/agents");
  await expect(page.getByRole("main").getByRole("link", { name: "watcher", exact: true }).first()).toBeVisible();
  await page.getByRole("searchbox", { name: "Filter" }).fill("rel");
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(1);

  // Writing as oneself: the message is the conversation's line on the Messages chat, also after a reload.
  await writeAsYourself(page, "relay", "hello from the table");
  await page.reload();
  await expect(page.getByTestId("conversation").first()).toContainText("hello from the table");
});
