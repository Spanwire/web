// The side bar on a desktop (issue #235, ADR 0059), as in the Claude and ChatGPT apps: New and Search, the places, what is pinned, the
// sessions by state and the chats, and the account at its foot, in the Conversation colours. The phone's drawer is side-bar.phone.spec.ts.
import { expect, test, type Locator, type Page } from "./fixtures";
import { fixture } from "../tests/fake-station";
import { connectDrivenStation, signInWithWorkspace } from "./seed";

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const CURRENT = ["aria-current", "page"] as const;
const NEW_WORKSPACE = "New workspace";

/** The side bar, by the name it carries for assistive technology. */
const sideBar = (page: Page) => page.getByRole("complementary", { name: "Side bar" });

test("the side bar: New, Search, the places, the sessions by state with Stopped folded, and the account", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "wanda@example.com", "Night shift");
  await connectDrivenStation(page, baseURL!, "devbox");
  await page.goto("/");
  const side = sideBar(page);
  await expect(side.getByRole("link", { name: "Spanwire, overview" })).toBeVisible();
  await expect(side.getByRole("button", { name: "New", exact: true })).toBeVisible();
  await expect(side.getByRole("search")).toBeVisible();
  const nav = side.getByRole("navigation", { name: "Navigation" });
  for (const place of ["Stations", "Agents", "Workspaces"]) {
    await expect(nav.getByRole("link", { name: place, exact: true })).toBeVisible();
  }
  // The session that waits on the person heads the list, tagged; the working one is next; the stopped one is folded away.
  const group = (name: string | RegExp) => nav.locator("section").filter({ has: page.getByRole("heading", { name }) });
  await expect(group("Needs you").getByRole("link", { name: /Fix the flaky login test/ })).toContainText("waits");
  await expect(group("Working").getByRole("link", { name: /Renew the certificates/ })).toBeVisible();
  const stopped = group(/^Stopped/).getByRole("button", { name: /^Stopped/ });
  await expect(stopped).toHaveAttribute("aria-expanded", "false");
  await expect(nav.getByRole("link", { name: /Update the changelog/ })).toHaveCount(0);
  await stopped.click();
  await expect(group(/^Stopped/).getByRole("link", { name: /Update the changelog/ })).toBeVisible();
  await expect(side.getByRole("button", { name: /^Account menu for / })).toBeVisible();
});

test("the side bar marks where one is: the place, or the session whose page is open", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "xena@example.com", "Day shift");
  await connectDrivenStation(page, baseURL!, "devbox");
  const nav = sideBar(page).getByRole("navigation", { name: "Navigation" });
  const where: [string, string][] = [
    ["/", "Workspaces"],
    ["/workspaces", "Workspaces"],
    ["/sessions", "Stations"],
    ["/agents", "Agents"],
  ];
  for (const [path, place] of where) {
    await page.goto(path);
    await expect(nav.getByRole("link", { name: place, exact: true }), path).toHaveAttribute(...CURRENT);
  }
  // A session's page marks the session in the list, not a place.
  await page.goto(`/sessions/devbox/${SESSION}`);
  await expect(nav.getByRole("link", { name: /Fix the flaky login test/ })).toHaveAttribute(...CURRENT);
  await expect(nav.getByRole("link", { name: "Stations", exact: true })).not.toHaveAttribute(...CURRENT);
  // Pages about oneself are in the account menu and mark nothing.
  await page.goto("/account");
  await expect(nav.locator('a[aria-current="page"]')).toHaveCount(0);
});

test("New offers a message, a session and an agent; a session opens the start form on an online station", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "yara@example.com", "Alpha");
  await connectDrivenStation(page, baseURL!, "devbox");
  await page.goto("/agents");
  await sideBar(page).getByRole("button", { name: "New", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New" });
  for (const choice of ["Message", "Session", "New agent"]) {
    await expect(dialog.getByRole("link", { name: new RegExp(`^${choice}`) })).toBeVisible();
  }
  await dialog.getByRole("link", { name: /^Session/ }).click();
  await expect(page).toHaveURL(/\/sessions\/[^/?]+\?start=session$/);
  await expect(page.getByRole("dialog").getByRole("button", { name: "Start session" })).toBeVisible();
});

test("a pinned session stays pinned, above the groups, until unpinned", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "pia@example.com", "Pins");
  await connectDrivenStation(page, baseURL!, "devbox");
  await page.goto("/agents");
  const nav = sideBar(page).getByRole("navigation", { name: "Navigation" });
  const pinned = nav.locator("section").filter({ has: page.getByRole("heading", { name: "Pinned" }) });
  await expect(pinned).toHaveCount(0);
  await nav.getByRole("link", { name: /Renew the certificates/ }).hover();
  await nav.getByRole("button", { name: "Pin Renew the certificates on the business server" }).click();
  await expect(pinned.getByRole("link", { name: /Renew the certificates/ })).toBeVisible();
  await page.reload();
  await expect(pinned.getByRole("link", { name: /Renew the certificates/ })).toBeVisible();
  await pinned.getByRole("link", { name: /Renew the certificates/ }).hover();
  await nav.getByRole("button", { name: "Unpin Renew the certificates on the business server" }).click();
  await expect(pinned).toHaveCount(0);
});

test("the side bar's search: / puts the cursor in it, it finds sessions as one types, Enter searches the messages", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "zoe@example.com", "Search room");
  await connectDrivenStation(page, baseURL!, "devbox");
  await page.goto("/agents");
  await page.locator("body").click();
  await page.keyboard.press("/");
  const search = sideBar(page).getByRole("searchbox", { name: "Search sessions and messages" });
  await expect(search).toBeFocused();
  // While there are words in it, what it found takes the lists' place: the session whose request has them.
  await search.pressSequentially("flaky login");
  const results = sideBar(page).getByRole("region", { name: "Search results" });
  await expect(results.getByRole("link", { name: /Fix the flaky login test/ })).toBeVisible();
  await expect(sideBar(page).getByRole("navigation", { name: "Navigation" })).toHaveCount(0);
  await search.press("Escape");
  await expect(results).toHaveCount(0);
  await search.fill("deploy");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/messages\?q=deploy$/);
});

test("the Conversation colours: near-black and near-white, with a calm grey side bar", async ({ page }) => {
  await signInWithWorkspace(page, "ada@example.com", "Colour room");
  await page.goto("/agents");
  const look = () =>
    page.evaluate(() => ({
      page: getComputedStyle(document.body).backgroundColor,
      side: getComputedStyle(document.querySelector("aside")!.firstElementChild!).backgroundColor,
    }));
  for (const [choice, bg, side] of [
    ["Dark", "rgb(33, 33, 33)", "rgb(24, 24, 24)"],
    ["Light", "rgb(255, 255, 255)", "rgb(247, 247, 245)"],
  ]) {
    await page.getByRole("button", { name: /^Theme:/ }).click();
    await page.getByRole("menuitemradio", { name: choice }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", choice.toLowerCase());
    expect(await look()).toEqual({ page: bg, side });
  }
});

test("with no workspace yet, Workspaces opens with the way to make one", async ({ page }) => {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("nowork@example.com")}&next=/`);
  await expect(page.getByRole("heading", { level: 1, name: "Workspaces" })).toBeVisible();
  await expect(page.getByText("No workspace yet")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Make a workspace" }).click();
  // The one empty state (#64): the same card on the Workspaces page, no filter over nothing, and the dialog above it. The open dialog
  // hides the page behind it from assistive technology (aria-hidden on everything but the dialog), so these two look at the DOM.
  await expect(page).toHaveURL(/\/workspaces\?new=workspace/);
  await expect(page.getByRole("dialog", { name: NEW_WORKSPACE })).toBeVisible();
  await expect(page.locator("main").getByText("No workspace yet")).toBeVisible();
  await expect(page.locator('main [role="search"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: NEW_WORKSPACE })).toBeHidden();
  // The address took ?new=workspace back out, so the way to make one works again.
  await expect(page).toHaveURL(/\/workspaces$/);
  await page.getByRole("main").getByRole("link", { name: "Make a workspace" }).click();
  await expect(page.getByRole("dialog", { name: NEW_WORKSPACE })).toBeVisible();
});

/** Signs in with a station whose sessions all have names far too long for the side bar, and opens the overview. */
async function withLongNames(page: Page, baseURL: string, email: string) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInWithWorkspace(page, email, "Long");
  const st = await connectDrivenStation(page, baseURL, "devbox");
  const snapshot = fixture<{ sessions: { name: string; title: string | null }[] }>("snapshot-driven.json");
  for (const x of snapshot.sessions) {
    x.title = `${x.name} with a title far too long for the side bar to show whole`;
  }
  expect((await st.sendSnapshot(snapshot)).status).toBe(204);
  await page.goto("/");
  return sideBar(page);
}

/** Whether a name is cut short: its text is wider than the box that shows it. */
const isCut = (name: Locator) => name.evaluate(el => el.scrollWidth > el.clientWidth);

/** Every one of these rows ends inside the side bar, and its long name is cut short. */
async function insideAndCut(side: Locator, rows: Locator) {
  const edge = (await side.boundingBox())!;
  for (const row of await rows.all()) {
    const box = (await row.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(edge.x + edge.width);
    expect(await isCut(row.getByText(/far too long/))).toBe(true);
  }
}

test("a long session name is cut short with an ellipsis, and the needs-you tag stays inside the side bar", async ({ page, baseURL }) => {
  const side = await withLongNames(page, baseURL!, "long@example.com");
  const rows = side.getByRole("link", { name: /far too long/ });
  await expect(rows).toHaveCount(2);
  await insideAndCut(side, rows);
  await expect(side.getByText("waits")).toBeInViewport({ ratio: 1 });
  // The tag ends inside its row, before the space the row keeps for the pin button: the name is what gives way (#300).
  const waiting = rows.filter({ hasText: "waits" });
  const row = (await waiting.boundingBox())!;
  const pinSpace = await waiting.evaluate(el => parseFloat(getComputedStyle(el).paddingRight));
  expect(pinSpace).toBeGreaterThan(0);
  const tag = (await waiting.getByText("waits", { exact: true }).boundingBox())!;
  expect(tag.x + tag.width).toBeLessThanOrEqual(row.x + row.width - pinSpace + 0.5);
});

test("the search's results cut a long session name short too, inside the side bar", async ({ page, baseURL }) => {
  const side = await withLongNames(page, baseURL!, "long-search@example.com");
  await side.getByRole("searchbox", { name: "Search sessions and messages" }).fill("far too long");
  const found = side
    .getByRole("region", { name: "Search results" })
    .getByRole("list")
    .getByRole("link", { name: /far too long/ });
  await expect(found).toHaveCount(3);
  await insideAndCut(side, found);
});
