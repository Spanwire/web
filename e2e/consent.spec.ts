// The OAuth consent page (#316): the kit's consent from /api/view/consent for the signed-in person, the sign-in first for anyone else.
import { expect, test } from "./fixtures";

test("the consent page asks the signed-in person, and sends anyone else to sign in first", async ({ page }) => {
  await page.goto("/consent?client_id=unknown");
  await expect(page).toHaveURL(/\/sign-in\?/);
  await expect(page.getByRole("textbox").first()).toBeVisible();

  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("cora@example.com")}&next=/account`);
  await page.goto("/consent?client_id=unknown");
  await expect(page.getByText(/cora@example\.com/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Allow" })).toBeVisible();
});
