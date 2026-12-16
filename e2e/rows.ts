// A click anywhere in a table row opens that row's own item (#236), an agent on a page of its own: the rows used a stretched link, which older WebKit let escape the
// row, so in Safari one row's overlay covered the table. rows.spec.ts runs it in Chrome, rows.phone.spec.ts in WebKit.
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { makeAgent, signInWithWorkspace } from "./seed";

/** Makes two agents, then clicks a cell other than the name in each row: the row's own agent opens. */
export async function clickEachAgentRow(page: Page, email: string) {
  await signInWithWorkspace(page, email, "Rows");
  await page.goto("/agents");
  for (const name of ["alpha", "beta"]) {
    await makeAgent(page, "Rows", name);
  }
  await page.reload();
  const rows = page.getByTestId("agent-row");
  await expect(rows).toHaveCount(2);
  for (const name of ["beta", "alpha"]) {
    const row = rows.filter({ hasText: name });
    await row.locator("td").nth(1).click();
    await expect(page).toHaveURL(/[?&]id=/);
    await expect(page.getByRole("main").getByRole("heading", { level: 2, name })).toBeVisible();
    await page.goBack();
  }
}
