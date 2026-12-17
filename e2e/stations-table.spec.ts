// The Stations page (issue #235, ADR 0059): every station in one table, those that need you first, searched and filtered.
import { expect, test } from "./fixtures";
import { connectDrivenStation, signInWithWorkspace } from "./seed";

test("the Stations page is one table of every station, searched and filtered", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "tab@example.com", "Tabs");
  await connectDrivenStation(page, baseURL!, "devbox");
  // A second station that never connected: offline, and after devbox, whose session needs the person.
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("bench");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const stations = page.getByTestId("station");
  await expect(stations).toHaveCount(2);
  await expect(stations.first()).toContainText("devbox");

  await page.getByRole("searchbox", { name: "Search stations" }).fill("ben");
  await expect(stations).toHaveCount(1);
  await expect(stations).toContainText("bench");
  await page.getByRole("searchbox", { name: "Search stations" }).fill("");
  await page.getByRole("button", { name: "Offline" }).click();
  await expect(stations).toHaveCount(1);
  await expect(stations).toHaveAttribute("data-online", "false");
  await page.getByRole("button", { name: "Needs you" }).click();
  await expect(stations).toHaveCount(1);
  await expect(stations).toContainText("devbox");
});
