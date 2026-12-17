// The time zone a person chooses on the Profile card (next-app-kit display settings, ADR 0048): every date follows it after saving, and
// "Device" goes back to the browser's zone.
import { expect, test, type Page } from "./fixtures";
import { seedMessage } from "./seed";

const BERLIN = "Europe/Berlin";

test.use({ timezoneId: BERLIN });

/** The first line's time in the Messages chat's first conversation, and what it should read in `zone`. */
async function firstTime(page: Page, zone: string) {
  await page.goto("/messages");
  await page.getByTestId("conversation").first().click();
  const time = page.getByTestId("chat-line").first().locator("time");
  const at = (await time.getAttribute("datetime"))!;
  const want = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone });
  return { shown: (await time.textContent())!.trim(), want: want.format(new Date(at)) };
}

/** Saves the time zone labelled `label` on the Profile card. */
async function chooseZone(page: Page, label: string) {
  await page.goto("/account");
  await page.getByRole("combobox", { name: "Time zone" }).selectOption({ label });
  await page.getByRole("button", { name: "Save time zone" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

test("a chosen time zone changes the dates in the tables, and Device goes back", async ({ page }) => {
  await seedMessage(page, { email: "zoe@example.com", workspace: "Zones", agent: "clock", text: "what time is it" });

  // The browser's zone first, then the one chosen, then the browser's again.
  const before = await firstTime(page, BERLIN);
  expect(before.shown).toBe(before.want);
  await chooseZone(page, "Asia/Tokyo");
  const tokyo = await firstTime(page, "Asia/Tokyo");
  expect(tokyo.shown).toBe(tokyo.want);
  expect(tokyo.shown).not.toBe(before.shown);
  await chooseZone(page, "Device (Europe/Berlin)");
  expect((await firstTime(page, BERLIN)).shown).toBe(before.shown);
});
