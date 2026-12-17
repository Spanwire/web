// The Messages chat on a phone (#239): the list and the open conversation take turns, and the back link returns to the list.
import { expect, test } from "./fixtures";
import { makeAgent, signInWithWorkspace, writeAsYourself } from "./seed";

test("on a phone the conversation opens over the list and goes back to it", async ({ page }) => {
  await signInWithWorkspace(page, "pocket@example.com", "Pocket");
  await page.goto("/agents");
  await makeAgent(page, "Pocket", "courier");
  await writeAsYourself(page, "courier", "on my way");
  await expect(page.getByRole("navigation", { name: "Conversations" })).toBeHidden();
  await page.getByRole("region", { name: "courier" }).getByRole("link", { name: "Conversations" }).click();
  await expect(page.getByRole("navigation", { name: "Conversations" })).toBeVisible();
  await expect(page.getByRole("region", { name: "courier" })).toHaveCount(0);
  await page.getByTestId("conversation").first().click();
  await expect(page.getByRole("textbox", { name: "Message to courier" })).toBeInViewport();
});
