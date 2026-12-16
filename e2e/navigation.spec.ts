// Where each place is (issues #206 and #235, ADRs 0052 and 0059): the side bar lists what one works in, the account menu what is about oneself; Tokens is a
// page of its own, an old link to the token cards on Account lands there, and Sign out is the menu's last item.
import { expect, test, type Locator, type Page } from "./fixtures";
import { signInWithWorkspace } from "./seed";

const TOKENS = "API tokens";
const ASSISTANTS = "Assistants";
const MENU = /^Account menu for/;
const WORKSPACES = "Workspaces";

/** Expects the area's link to be marked as the current page. */
const isCurrent = (nav: Locator, name: string) => expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");

/** Signs `email` in straight onto `path`, with nothing made yet. */
async function signIn(page: Page, email: string, path: string) {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=${path}`);
}

test("the side bar lists the places one works in; Workspaces holds the overview and the workspaces' page", async ({ page }) => {
  await signInWithWorkspace(page, "nina@example.com", "Night shift");
  await page.goto("/agents");
  const places = page.getByRole("complementary", { name: "Side bar" }).getByRole("navigation", { name: "Navigation" });
  await isCurrent(places, "Agents");
  await places.getByRole("link", { name: WORKSPACES, exact: true }).click();
  await expect(page).toHaveURL(/\/workspaces$/);
  await isCurrent(places, WORKSPACES);
  await page.goto("/");
  await isCurrent(places, WORKSPACES);
  await page.goto("/workspaces?new=workspace");
  await expect(page.getByRole("dialog", { name: "New workspace" })).toBeVisible();
  await page.keyboard.press("Escape");
  await isCurrent(places, WORKSPACES);
});

test("the account menu holds the pages about oneself, the language and Sign out, and opens Tokens", async ({ page }) => {
  await signIn(page, "ida@example.com", "/messages");
  await page.getByRole("button", { name: MENU }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText(["Account", "Tokens", "Organizations", "Sign out"]);
  await expect(menu.getByRole("menuitemradio")).toHaveText(["English", "Deutsch"]);
  await menu.getByRole("menuitem", { name: "Tokens" }).click();
  await expect(page).toHaveURL(/\/tokens$/);
  await expect(page.getByRole("heading", { level: 1, name: "Tokens" })).toBeVisible();
  await expect(page.getByRole("heading", { name: TOKENS })).toBeVisible();
  await expect(page.getByRole("heading", { name: ASSISTANTS })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Passkeys" })).toHaveCount(0);
});

test("Account keeps name, time zone, passkeys, sign-ins and deleting; an old token link goes on to Tokens", async ({ page }) => {
  await signIn(page, "ole@example.com", "/account");
  for (const card of ["About you", "Passkeys", "Sign-ins", "Delete account"]) {
    await expect(page.getByRole("heading", { name: card })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: TOKENS })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: ASSISTANTS })).toHaveCount(0);
  // An old link, followed from another page, goes on to the same card on Tokens.
  await page.goto("/messages");
  await page.goto("/account#account-assistants");
  await expect(page).toHaveURL(/\/tokens#account-assistants$/);
  await page.goto("/messages");
  await page.goto("/account#account-tokens");
  await expect(page).toHaveURL(/\/tokens#account-tokens$/);
  await expect(page.getByRole("heading", { name: TOKENS })).toBeVisible();
});

test("Tokens makes an API token and shows it once", async ({ page }) => {
  await signIn(page, "otto@example.com", "/tokens");
  const card = page.getByRole("region", { name: TOKENS });
  await card.getByRole("textbox", { name: "Name (what uses it)" }).fill("nightly script");
  await card.getByRole("button", { name: "Create token" }).click();
  await expect(card).toContainText("Copy it now; it is not shown again:");
  await expect(card).toContainText("nightly script");
});

test("Sign out in the account menu ends the session", async ({ page }) => {
  await signIn(page, "pia@example.com", "/tokens");
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto("/tokens");
  await expect(page).toHaveURL(/\/sign-in\?next=(%2F|\/)tokens/);
});
