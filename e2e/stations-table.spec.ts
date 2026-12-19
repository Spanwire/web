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

test("the stations table fits its card in a 1280 px window: Start session and every row's menu in view, a long name cut short", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInWithWorkspace(page, "wide@example.com", "Wide");
  const long = "a station with a name long enough to push the table past its card's right edge";
  await connectDrivenStation(page, baseURL!, long);
  const row = page.getByTestId("station");
  await expect(row.getByRole("link", { name: "Start session" })).toBeInViewport({ ratio: 1 });
  await expect(row.getByRole("button", { name: /^More for / })).toBeInViewport({ ratio: 1 });
  const scrolls = await page
    .locator("[data-slot=table-container]")
    .first()
    .evaluate(el => el.scrollWidth > el.clientWidth);
  expect(scrolls).toBe(false);
});
