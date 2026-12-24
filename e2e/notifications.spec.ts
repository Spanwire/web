// The notification center (ADR 0053): a station's events and an action's result reach the bell live, the result shows as a toast, opening
// the bell marks what it shows read, the full page lists everything with its filters and search, and a notification links to its row.
import { expect, test, type Page } from "./fixtures";
import { FakeStation, type Command } from "../tests/fake-station";
import { openStart } from "./seed";

const NEEDS_YOU = "73fa1024-c63a-4eed-9340-35723ddac6c1";
const START = "Start session";
const NOT_TRUSTED = "Workspace not trusted";

/** Signs Bea in and adds a station on the Stations page; answers with its token. */
async function stationOf(page: Page): Promise<string> {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("bea@example.com")}&next=/sessions`);
  await expect(page.getByRole("heading", { name: "No stations yet" })).toBeVisible();
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("bell-box");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  return install.match(/STATION_TOKEN=(\S+)/)![1]!;
}

/** Connects a fake station: online, and a session that needs Bea, reach the bell live, without a reload. */
async function connect(page: Page, baseURL: string, token: string): Promise<FakeStation> {
  const bell = page.getByTestId("bell");
  await expect(bell).toHaveAccessibleName("Notifications, 1 unread");
  const station = new FakeStation(req => fetch(req), baseURL, token);
  station.answer = (c: Command) => (c.action === "start" ? { ok: true, result: { shortId: "abcd1234", name: "bell-new" } } : { ok: true, result: {} });
  expect((await station.connect()).status).toBe(200);
  expect((await station.sendSnapshot()).status).toBe(204);
  await expect(bell).toHaveAccessibleName("Notifications, 3 unread");
  return station;
}

/** Starts a session: the result is a toast and a fourth notification; opening the bell lists them and marks them read. */
async function startAndOpenBell(page: Page) {
  const bell = page.getByTestId("bell");
  const dialog = await openStart(page, "bell-box");
  await dialog.getByLabel("Runs").selectOption("background");
  await dialog.getByRole("button", { name: START }).click();
  await expect(page.getByTestId("toast")).toContainText("Started bell-new on bell-box");
  await expect(bell).toHaveAccessibleName("Notifications, 4 unread");
  await bell.click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  const lines = panel.getByTestId("notification");
  await expect(lines).toHaveCount(4);
  await expect(lines.first()).toContainText("Started bell-new on bell-box");
  await expect(lines.first()).toHaveAttribute("data-unread", "true");
  await expect(panel.getByText("devbox-5e on bell-box needs you")).toBeVisible();
  await expect(bell).toHaveAccessibleName("Notifications");
  await panel.getByRole("link", { name: "All notifications" }).click();
}

/** The full page: all four, narrowed by kind, cleared, then searched; the match links to its session's row on Stations. */
async function filterAndFollow(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
  const all = page.getByRole("list", { name: "Notifications" }).getByTestId("notification");
  await expect(all).toHaveCount(4);
  await page.getByLabel("Kind").selectOption({ label: "Session started" });
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(all).toHaveCount(1);
  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByLabel("Kind")).toHaveValue("");
  await page.getByRole("searchbox", { name: "Search", exact: true }).fill("devbox-5e");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(all).toHaveCount(1);
  await expect(all.first()).toHaveAttribute("data-kind", "session.needs_you");
  await all.first().click();
  await expect(page).toHaveURL(new RegExp(`/sessions/[^/#]+#session-${NEEDS_YOU}$`));
  await expect(page.locator(`#session-${NEEDS_YOU}`)).toHaveAttribute("data-linked", "true");
}

/** A failure: the toast says why, and it stays in the notification center. */
async function failToStart(page: Page, station: FakeStation) {
  station.answer = () => ({ ok: false, error: NOT_TRUSTED });
  const dialog = await openStart(page, "bell-box");
  await dialog.getByLabel("Runs").selectOption("background");
  await dialog.getByRole("button", { name: START }).click();
  await expect(page.locator('[data-testid="toast"][data-ok="false"]')).toContainText(NOT_TRUSTED);
  await page.goto("/notifications?kind=session.start");
  const starts = page.getByRole("list", { name: "Notifications" }).getByTestId("notification");
  await expect(starts.first()).toContainText("Starting a session on bell-box failed");
  await expect(starts.first()).toContainText(NOT_TRUSTED);
}

test("a station's events and an action's result in the bell, a toast, the full page and its filters", async ({ page, baseURL }) => {
  const station = await connect(page, baseURL!, await stationOf(page));
  await startAndOpenBell(page);
  await filterAndFollow(page);
  await failToStart(page, station);
  await station.disconnect();
});
