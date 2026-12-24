// What several end-to-end tests start from: a person signed in, with a workspace, an agent in it, and a message they wrote to that agent.
import { expect, type Locator, type Page } from "@playwright/test";
import { FakeStation, fixture } from "../tests/fake-station";

/** Who signs in, and the names of what they make. */
export type Seed = { email: string; workspace: string; agent: string; text: string };

const NEW_WORKSPACE = "New workspace";

/** Makes a workspace in the New workspace dialog of the Workspaces page (which must be open); the dialog closes once it is made. */
export async function newWorkspace(page: Page, workspace: string) {
  await page.getByRole("button", { name: NEW_WORKSPACE }).click();
  const dialog = page.getByRole("dialog", { name: NEW_WORKSPACE });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(workspace);
  await dialog.getByRole("button", { name: NEW_WORKSPACE }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("workspaces").getByRole("link", { name: workspace })).toBeVisible();
}

/** Signs `email` in and makes a workspace named `workspace`. */
export async function signInWithWorkspace(page: Page, email: string, workspace: string) {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=/workspaces`);
  await newWorkspace(page, workspace);
}

/**
 * Makes an agent in the workspace in the New agent dialog of the Agents page (which must be open); its token is shown once, under its
 * name, and the dialog stays open on it.
 */
export async function makeAgent(page: Page, workspace: string, agent: string) {
  const dialog = page.getByRole("dialog", { name: "New agent" });
  if (!(await dialog.isVisible())) {
    await page.getByRole("button", { name: "New agent" }).click();
  }
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(agent);
  await dialog.getByRole("combobox", { name: "Workspace" }).selectOption({ label: workspace });
  await dialog.getByRole("button", { name: "New agent" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: agent }).getByTestId("agent-token")).toContainText(/^sw_/);
  return dialog;
}

/** Writes `text` to `agent` as oneself: a new message on the Messages chat, the agent picked from the suggestions; returns the thread. */
export async function writeAsYourself(page: Page, agent: string, text: string) {
  await page.goto("/messages?with=new");
  await page.getByRole("textbox", { name: "To" }).fill(agent);
  await page
    .getByRole("button", { name: new RegExp(`^${agent}`) })
    .first()
    .click();
  await page.getByRole("textbox", { name: "New message" }).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  const thread = page.getByRole("region", { name: agent });
  await expect(thread.getByTestId("chat-line").filter({ hasText: text })).toBeVisible();
  return thread;
}

/** Signs `email` in, makes the workspace and the agent in it, and writes the message to the agent from the Messages page. */
export async function seedMessage(page: Page, { email, workspace, agent, text }: Seed) {
  await signInWithWorkspace(page, email, workspace);
  await page.goto("/agents");
  await makeAgent(page, workspace, agent);
  await writeAsYourself(page, agent, text);
}

/** Adds a station named `name` on the Sessions page and returns its token from the install command. */
export async function addStation(page: Page, name: string): Promise<string> {
  await page.goto("/sessions");
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  return install.match(/STATION_TOKEN=(\S+)/)![1]!;
}

/**
 * Adds a station named `name` on the Stations page and connects a fake station for it with the driven snapshot: three sessions,
 * one waiting on the person, one working, one stopped. Returns the station, which keeps its command stream open until the test ends.
 */
export async function connectDrivenStation(page: Page, baseURL: string, name: string): Promise<FakeStation> {
  const st = new FakeStation(req => fetch(req), baseURL, await addStation(page, name));
  expect((await st.connect()).status).toBe(200);
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);
  return st;
}

/** Binds `agent` to the station's session over /api/v1 (bind_agent), with an API token made on the Tokens page. */
export async function bindSession(page: Page, agent: string, station: string, session: string) {
  await page.goto("/tokens");
  const card = page.getByRole("region", { name: "API tokens" });
  await card.getByRole("textbox", { name: "Name (what uses it)" }).fill("e2e");
  await card.getByRole("combobox", { name: "May" }).selectOption({ label: "read and write" });
  await card.getByRole("button", { name: "Create token" }).click();
  await expect(card).toContainText("Copy it now");
  const token = (await card.textContent())!.match(/swp_[\w-]+/)![0];
  const r = await page.request.put(`/api/v1/agents/${agent}/session`, { headers: { authorization: `Bearer ${token}` }, data: { session, station } });
  expect(r.status(), await r.text()).toBe(200);
}

/** Opens Start session on the station's tab (its action opens the form in a dialog) and answers with the dialog. */
export async function openStart(page: Page, station: string) {
  await page.goto(`/sessions/${encodeURIComponent(station)}`);
  // A click before the page is interactive does nothing: click until the dialog is open.
  await expect(async () => {
    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass();
  return page.getByRole("dialog");
}

/** Picks `item` in the ⋯ menu of `scope` (a station's card or a session's row): its actions live there (ADR 0059). */
export async function pickAction(scope: Locator, item: string | RegExp) {
  await scope.getByRole("button", { name: /^More for / }).click();
  await scope.page().getByRole("menuitem", { name: item }).click();
}
