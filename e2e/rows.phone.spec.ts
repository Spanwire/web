// A click on any cell of a table row opens that row's item, in WebKit, where the stretched link escaped its row (#236).
import { test } from "./fixtures";
import { clickEachAgentRow } from "./rows";

test("a click on any cell of an agent's row opens that agent, in WebKit", async ({ page }) => {
  await clickEachAgentRow(page, "rows-phone@example.com");
});
