import { expect, test } from "./fixtures";

const LANGUAGE = "Language: English";

// The bar of the sign-in page: the mark, then the theme and the language as icon buttons on one line, as in the signed-in app.

test("the sign-in bar holds the theme and the language as icon buttons centred on one line", async ({ page }) => {
  await page.goto("/sign-in");
  const bar = page.getByRole("banner");
  const theme = bar.getByRole("button", { name: /^Theme/ });
  const language = bar.getByRole("button", { name: LANGUAGE });
  const home = bar.getByRole("link", { name: "Spanwire, overview" });
  const middle = async (box: Promise<{ y: number; height: number } | null>) => {
    const b = (await box)!;
    return b.y + b.height / 2;
  };
  const line = await middle(home.boundingBox());
  expect(Math.abs((await middle(theme.boundingBox())) - line)).toBeLessThanOrEqual(1);
  expect(Math.abs((await middle(language.boundingBox())) - line)).toBeLessThanOrEqual(1);
});

test("the sign-in bar's language menu switches the page to German", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("banner").getByRole("button", { name: LANGUAGE }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["English", "Deutsch"]);
  await expect(page.getByRole("menuitemradio", { name: "English" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "Deutsch" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(page.getByRole("banner").getByRole("button", { name: "Sprache: Deutsch" })).toBeVisible();
});
