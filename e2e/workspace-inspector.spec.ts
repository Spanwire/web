// The Workspaces page's inspector (#316): an admin invites someone to the selected workspace, and deletes it once its name is typed.
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

test("an admin invites someone to the workspace and deletes it by its name", async ({ page }) => {
  await signInWithWorkspace(page, "ines@example.com", "Ops");
  await page.getByTestId("workspaces").getByRole("link", { name: "Ops" }).click();
  const inspector = page.getByTestId("inspector");

  await inspector.getByRole("textbox", { name: "Email address" }).fill("kai@example.com");
  await inspector.getByRole("button", { name: "Invite" }).click();
  await expect(inspector.getByText("Invited. It is accepted when they sign in with that address.")).toBeVisible();

  await inspector.getByRole("textbox", { name: "Type its name to confirm" }).fill("Ops");
  await inspector.getByRole("button", { name: "Delete workspace" }).click();
  await expect(inspector.getByText("Deletes its messages and memberships for good.")).toBeVisible();
  await inspector.getByRole("button", { name: "Delete workspace" }).click();
  await expect(page.getByTestId("workspaces").getByRole("link", { name: "Ops" })).toBeHidden();
});
