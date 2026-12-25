// A person finishes a task its session never reported (#466): the call with its claim and outcome, the line only when given; a refusal in
// plain words (403 who may not, 409 ended meanwhile); on a stalled task Mark as done first, Mark as failed, Hand back and Cancel next to
// it; the finished card and the task's history say who finished it.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { eventText, finishFor, finishTask } from "@/app/tasks/actions";
import type { Event, TaskWhole } from "@/client/types";
import { copyFor } from "@/components/copy";
import { mayFinish, readWho } from "@/app/tasks/who";
import { hub } from "./fake-hub";
import { EIGHT, task } from "./task-fixture";

vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/tasks", useSearchParams: () => new URLSearchParams() };
});

const { TaskCard, whoOf } = await import("@/app/tasks/TaskCard");
const { Actions } = await import("@/app/tasks/TaskView");
const { finishWords } = await import("@/app/tasks/FinishTask");

const T = copyFor("en").tasks;
const HOLDER_NAME = "mac-claude-1";
const PATH = "/api/v1/tasks/t1/finish";
const HOLDER = { name: HOLDER_NAME, person: "marcel", station: { id: "st1", name: "Mac" }, session: "s1" };
const STALLED = task({ state: "claimed", holder: HOLDER, claim: 3, claimed_at: EIGHT, stalled_at: EIGHT });
const ANA = { name: "ana", person: "ana" };
const DONE = "Mark as done";
const FAILED = "Mark as failed";

afterEach(() => vi.unstubAllGlobals());

describe("finishing a task at the hub", () => {
  it("sends its claim and outcome, and the line only when there is one", async () => {
    const asked = hub([200, {}], [200, {}]);
    expect((await finishTask({ id: "t1", claim: 3, outcome: "done", result: "  https://example.com/pr/1 " }, T)).ok).toBe(true);
    await finishTask({ id: "t1", claim: 3, outcome: "failed", result: "  " }, T);
    expect(asked[0]).toEqual(["POST", PATH, { claim: 3, outcome: "done", result: "https://example.com/pr/1" }]);
    expect(asked[1]).toEqual(["POST", PATH, { claim: 3, outcome: "failed" }]);
  });

  it("says in plain words who may not, and that the task ended meanwhile", async () => {
    hub([403, { error: "forbidden" }], [409, { error: "not claimed" }], [500, { error: "boom" }]);
    const ask = () => finishTask({ id: "t1", claim: 3, outcome: "done", result: "" }, T);
    expect(await ask()).toEqual({ ok: false, error: T.finish.notYours });
    expect(await ask()).toEqual({ ok: false, error: T.finish.tooLate });
    const other = await ask();
    expect(!other.ok && other.error).toContain("boom");
  });

  it("finishes a card's task with the claim the board has", async () => {
    const asked = hub([200, {}]);
    await finishFor(T)({ id: "t1", claim: 7 })("done", "");
    expect(asked[0]![2]).toEqual({ claim: 7, outcome: "done" });
  });
});

describe("finishing a task on the page and the board", () => {
  const actions = (stalled: boolean) =>
    renderToStaticMarkup(createElement(Actions, { task: STALLED as TaskWhole, stalled, cancel: vi.fn(), handBack: vi.fn(), finish: vi.fn(), t: T }));

  it("offers Mark as done first on a stalled task, Mark as failed, Hand back and Cancel next to it", () => {
    const html = actions(true);
    const at = [DONE, FAILED, T.handBack, T.cancel].map(w => html.indexOf(w));
    expect(at.every(i => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("puts them last while the session works", () => {
    const html = actions(false);
    expect(html.indexOf(T.cancel)).toBeLessThan(html.indexOf(DONE));
  });

  it("offers them on a stalled card, and not on a card whose session works", () => {
    const card = (sessions: Parameters<typeof TaskCard>[0]["sessions"]) =>
      renderToStaticMarkup(createElement(TaskCard, { task: STALLED, sessions, finish: finishFor(T), t: T, when: at => at }));
    expect(card([])).toContain(DONE);
    expect(card([{ sessionId: "s1", stationId: "st1", station: "Mac", state: "working" } as never])).not.toContain(DONE);
  });

  it("says each outcome's question in its own words", () => {
    expect(finishWords("done", T).title).toBe(T.finish.doneTitle);
    expect(finishWords("failed", T).confirm).toBe(T.finish.failed);
  });
});

describe("who finished it", () => {
  it("is on the finished card: marked as done or as failed by the person", () => {
    expect(whoOf(task({ state: "done", holder: HOLDER, finished_by: ANA }), T)).toBe("marked as done by ana");
    expect(whoOf(task({ state: "failed", holder: HOLDER, finished_by: ANA }), T)).toBe("marked as failed by ana");
    expect(whoOf(task({ state: "done", holder: HOLDER }), T)).toBe(`by ${HOLDER_NAME}`);
  });

  it("is in the history: a person's mark, or the holder's own report", () => {
    const event = (type: string, by: string) => ({ type, data: { by, holder: HOLDER_NAME } }) as Pick<Event, "type" | "data">;
    expect(eventText(event("task.done", "ana"), T)).toBe("ana marked it as done");
    expect(eventText(event("task.failed", "ana"), T)).toBe("ana marked it as failed");
    expect(eventText(event("task.done", HOLDER_NAME), T)).toBe(`${HOLDER_NAME} finished it`);
  });
});

describe("who may finish a task", () => {
  const who = { handle: "ana", adminOf: ["w2"] };

  it("is the poster's person or an admin of its workspace, and nobody while it isn't known", () => {
    expect(mayFinish(task({ poster: ANA }), who)).toBe(true);
    expect(mayFinish(task({ poster: { name: "bo", person: "bo" }, workspace: { id: "w2", name: "Shop" } }), who)).toBe(true);
    expect(mayFinish(task({ poster: { name: "bo", person: "bo" } }), who)).toBe(false);
    expect(mayFinish(task({ poster: ANA }), null)).toBe(false);
  });

  it("is read from the hub: the handle, and the workspaces one is an admin of", async () => {
    const admin = { id: "w2", name: "Shop", orgId: "o1", org: "Acme", restricted: false, role: "admin", agents: 1, unread: 0 };
    hub(
      [200, { id: "u1", email: "a@example.com", handle: "ana", personAgentId: "a1" }],
      [200, { workspaces: [admin, { ...admin, id: "w3", role: "member" }] }],
    );
    expect(await readWho()).toEqual({ handle: "ana", adminOf: ["w2"] });
    hub([401, { error: "signed out" }], [401, { error: "signed out" }]);
    expect(await readWho()).toBeNull();
  });

  it("hides the buttons on the page from whoever may not", () => {
    const html = renderToStaticMarkup(createElement(Actions, { task: STALLED as TaskWhole, stalled: true, cancel: vi.fn(), handBack: vi.fn(), t: T }));
    expect(html).not.toContain(DONE);
    expect(html).toContain(T.cancel);
  });
});
