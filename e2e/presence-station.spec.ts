// A presence-only station on the pages (#310, ADR 0065): its badge, whether it is online and how many sessions need the person, and
// nothing of its sessions; its menu has no action that would send it a command.
import { FakeStation } from "../tests/fake-station";
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

/** The wire protocol the fixtures are written for (wire/fixtures/README.md). */
const PROTOCOL = "9";

test("a presence-only station shows its badge and its needs-you count, and no sessions", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "presence@example.com", "Presence");
  await page.goto("/sessions");
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("apple-box");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const st = new FakeStation(req => fetch(req), baseURL!, install.match(/STATION_TOKEN=(\S+)/)![1]!, PROTOCOL);
  st.boundary = "presence";
  expect((await st.connect()).status).toBe(200);
  expect((await st.presence({ online: true, needsYou: 2 })).status).toBe(204);

  await page.reload();
  const row = page.getByTestId("station");
  await expect(row).toHaveAttribute("data-online", "true");
  await expect(row.getByTestId("presence-only")).toHaveText("On its machine only");
  await expect(row.getByRole("cell").nth(3)).toHaveText("2");
  await page.getByRole("button", { name: "Needs you" }).click();
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("link", { name: "Start session" })).toHaveCount(0);
  await row.getByRole("button", { name: /More for apple-box/ }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Edit", "Install command", "Revoke"]);
  await page.keyboard.press("Escape");

  await row.getByRole("link", { name: "apple-box" }).click();
  const card = page.getByTestId("station");
  await expect(card.getByTestId("presence-only")).toBeVisible();
  await expect(card).toContainText("2 sessions need you");
  await expect(card).toContainText("keeps its sessions on its machine");
  await expect(page.getByRole("button", { name: "Start session" })).toHaveCount(0);
  await expect(page.getByTestId("session")).toHaveCount(0);
  await st.disconnect();
});
