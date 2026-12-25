// The task board (#453, Spanwire ADR 0090 and 0091): someone who never opens a terminal writes what should be done; with no station taking
// tasks the board says so in plain words and leads to the setting; turned on there, Spanwire starts the task on the station and the board
// shows who has it and where; its page has the whole text and asks before cancelling it, saying that the agent stops.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "./fixtures";
import { FakeStation, fixture } from "../tests/fake-station";
import { signInWithWorkspace } from "./seed";

const FIRST = "fix the broken link";
const TEXT = `In the website repository, ${FIRST} on the pricing page.\nThen open a pull request.`;

/** Adds a station on the Stations page and connects a fake one with it, offering Claude Code; answers the station. */
async function connectStation(page: Page, baseURL: string): Promise<FakeStation> {
  await page.goto("/sessions");
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("task-box");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const st = new FakeStation(req => fetch(req), baseURL, install.match(/STATION_TOKEN=(\S+)/)![1]!);
  expect((await st.connect()).status).toBe(200);
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);
  return st;
}

/** No accessibility violations in the page's main part as it is (the shell is checked by its own specs), each named with where it is. */
async function accessible(page: Page) {
  const a11y = await new AxeBuilder({ page }).include("main").analyze();
  expect(a11y.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** Writes the task in the one field and adds it; with no station taking tasks, it waits and says why. */
async function addTask(page: Page) {
  await page.getByRole("navigation").getByRole("link", { name: "Tasks" }).click();
  await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible();
  // One field first; which station and which agent are folded away.
  await expect(page.getByLabel("Station", { exact: true })).toBeHidden();
  await page.getByRole("textbox", { name: "What should be done?" }).fill(TEXT);
  await page.getByRole("button", { name: "Add task" }).click();
  const card = page.getByTestId("group-waiting").getByTestId("task").filter({ hasText: FIRST });
  await expect(card).toContainText("None of your stations takes tasks yet.");
  await accessible(page);
  return card;
}

/** Turns tasks on in the station's settings, reached from the waiting task; Spanwire starts it there. */
async function turnOnTasks(page: Page, card: Locator, st: FakeStation) {
  await card.getByRole("link", { name: "Settings of task-box" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "On", exact: true }).check();
  await dialog.getByRole("button", { name: "Save tasks setting" }).click();
  await expect(page.getByTestId("toast").getByText("task-box takes tasks as set.")).toBeVisible();
  // Spanwire opens a session on the station (answered from the fixture), then prompts it with the task.
  const [opened, prompted] = await st.acpIn(2, 15_000);
  expect(opened).toMatchObject({ method: "session/new" });
  expect(prompted).toMatchObject({ method: "session/prompt" });
  expect(JSON.stringify(prompted)).toContain(FIRST);
}

/** The task's page: the whole text and its session; Cancel asks first, saying that the agent stops. */
async function cancelFromItsPage(page: Page) {
  await page.goto("/tasks");
  const working = page.getByTestId("group-working").getByTestId("task").filter({ hasText: FIRST });
  await expect(working).toContainText("on task-box");
  await working.getByRole("link", { name: new RegExp(FIRST) }).click();
  await expect(page.getByText("Then open a pull request.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the session" })).toBeVisible();
  await accessible(page);
  await page.getByRole("button", { name: "Cancel task" }).click();
  await expect(page.getByRole("dialog")).toContainText("the agent stops working on it");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel task" }).click();
  await expect(page.getByTestId("task-state")).toHaveText("Cancelled");
  await expect(page.getByText("posted it")).toBeVisible();
}

/** The workspace's own page has the same board as a view of its own (#459): the cancelled task is under Finished there. */
async function onItsWorkspacePage(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Tasks" }).click();
  const tasks = page.getByTestId("workspace-tasks");
  await expect(tasks.getByTestId("group-finished").getByTestId("task").filter({ hasText: FIRST })).toContainText("Cancelled");
  await expect(tasks.getByRole("textbox", { name: "What should be done?" })).toBeVisible();
  await expect(tasks.getByRole("link", { name: "All workspaces on the Tasks page" })).toHaveAttribute("href", /\/tasks\?workspace=/);
  await accessible(page);
}

test("a task is written in one field, waits for a station in plain words, starts once tasks are on, and is cancelled from its page", async ({
  page,
  baseURL,
}) => {
  await signInWithWorkspace(page, "tasks@example.com", "Home");
  const st = await connectStation(page, baseURL!);
  await turnOnTasks(page, await addTask(page), st);
  await cancelFromItsPage(page);
  await onItsWorkspacePage(page);
  await st.disconnect();
});

/** Whether the hub says who finished a task (#466, Spanwire ADR 0093): a hub before it has no finished_by on its tasks. */
async function hubFinishes(page: Page) {
  const r = await page.request.get("/api/v1/tasks", { headers: { "x-spanwire-page": "1" } });
  expect(r.status()).toBe(200);
  const { tasks } = (await r.json()) as { tasks: object[] };
  return tasks.length > 0 && "finished_by" in tasks[0]!;
}

/** On the task's page, Mark as done with where the result is; it stands under Finished, saying who marked it. */
async function markDone(page: Page) {
  await page.goto("/tasks");
  await page
    .getByTestId("group-working")
    .getByTestId("task")
    .filter({ hasText: FIRST })
    .getByRole("link", { name: new RegExp(FIRST) })
    .click();
  await page.getByTestId("task-actions").getByRole("button", { name: "Mark as done" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Its session never reported.");
  await dialog.getByRole("textbox", { name: /Where the result is/ }).fill("https://example.com/pr/7");
  await dialog.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByTestId("toast").getByText("Marked as done.")).toBeVisible();
  await expect(page.getByTestId("task-state")).toHaveText("Done");
  await expect(page.getByText("https://example.com/pr/7")).toBeVisible();
  await expect(page.getByText(/marked it as done/)).toBeVisible();
  await accessible(page);
  await page.goto("/tasks");
  await expect(page.getByTestId("group-finished").getByTestId("task").filter({ hasText: FIRST })).toContainText("marked as done by");
}

test("a person marks a task in progress as done from its page at a phone's width, with where the result is", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "tasks-done@example.com", "Home");
  const st = await connectStation(page, baseURL!);
  const card = await addTask(page);
  test.skip(!(await hubFinishes(page)), "the hub doesn't let a person finish a task yet");
  await turnOnTasks(page, card, st);
  // At a phone's width, where Marcel uses it.
  await page.setViewportSize({ width: 390, height: 844 });
  await markDone(page);
  await st.disconnect();
});
