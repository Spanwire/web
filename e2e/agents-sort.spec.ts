// Your agents' sort (#287): recent activity first by default, another sort picked from the list, carried in the address and remembered
// for the person, so the page opens in it again.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { makeAgent, signInWithWorkspace, writeAsYourself } from "./seed";

const order = (page: Page) => page.getByTestId("agent-row").getByRole("link").allTextContents();

test("the agents open by recent activity, and a sort picked stays picked", async ({ page }) => {
  await signInWithWorkspace(page, "sorter@example.com", "Sorting");
  await page.goto("/agents");
  await makeAgent(page, "Sorting", "alpha");
  await makeAgent(page, "Sorting", "zulu");
  // A message to zulu is activity; alpha has none.
  await writeAsYourself(page, "zulu", "hello");

  await page.goto("/agents");
  const sort = page.getByRole("combobox", { name: "Sort by" });
  await expect(sort).toHaveValue("recent");
  await expect.poll(() => order(page)).toEqual(["zulu", "alpha"]);

  await sort.selectOption("name");
  await expect(page).toHaveURL(/sort=name/);
  await expect.poll(() => order(page)).toEqual(["alpha", "zulu"]);

  await page.goto("/agents");
  await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("name");
  await expect.poll(() => order(page)).toEqual(["alpha", "zulu"]);

  const unplaced = page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: /In no workspace/ });
  await expect(unplaced).toContainText("0");
});
