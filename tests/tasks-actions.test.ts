// The task pages' calls (#453): adding a task with only what was chosen, cancelling, handing back with the claim the page saw, a task's
// page and what happened to it, a station's setting for tasks, and whether the hub has tasks at all (a hub without them answers 404).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancelTask, eventText, handBack, historyOf, postTask, readTask, saveTaskSetting } from "@/app/tasks/actions";
import { ASK_AGAIN_MS, askUntilKnown, forgetTasks, hasTasks } from "@/components/shell/has-tasks";
import { readWorkspaces } from "@/app/tasks/tasks";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const EN = copyFor("en").tasks;
const DE = copyFor("de").tasks;

beforeEach(() => forgetTasks());
afterEach(() => vi.unstubAllGlobals());

describe("the task pages' calls", () => {
  it("add a task with its text, and the station and agent only when chosen", async () => {
    const asked = hub([200, { id: "t1" }], [200, { id: "t2" }]);
    await postTask({ text: "Fix the link", workspace: "w1", station: "", agent: "" });
    await postTask({ text: "Fix it", workspace: "w1", station: "st1", agent: "qwen-code" });
    expect(asked).toEqual([
      ["POST", "/api/v1/tasks", { text: "Fix the link", workspace: "w1" }],
      ["POST", "/api/v1/tasks", { text: "Fix it", workspace: "w1", station: "st1", coding_agent: "qwen-code" }],
    ]);
  });

  it("cancel a task, and hand it back with the claim the page showed", async () => {
    const asked = hub();
    await cancelTask("t1");
    await handBack("t1", 3);
    expect(asked).toEqual([
      ["POST", "/api/v1/tasks/t1/cancel", undefined],
      ["POST", "/api/v1/tasks/t1/release", { claim: 3 }],
    ]);
  });

  it("say a refusal in the page's language", async () => {
    hub([409, { error: "the task is done", code: "conflict" }]);
    expect(await handBack("t1", 1)).toEqual({ ok: false, error: expect.stringContaining("the task is done") });
  });
});

describe("reading a task", () => {
  it("reads it whole, and nothing for one that doesn't exist", async () => {
    hub([200, { id: "t1", text: "whole" }], [404, { error: "no such task", code: "not_found" }]);
    expect(await readTask("t1")).toEqual({ id: "t1", text: "whole" });
    expect(await readTask("t2")).toBeNull();
  });

  it("read what happened to a task from its workspace's activity, oldest first", async () => {
    const asked = hub([
      200,
      {
        events: [
          { id: 3, type: "task.done", category: "tasks", data: { task: "t1", holder: "mac-1" }, created_at: "c" },
          { id: 2, type: "task.claimed", category: "tasks", data: { task: "t2", holder: "x" }, created_at: "b" },
          { id: 1, type: "task.posted", category: "tasks", data: { task: "t1", by: "marcel" }, created_at: "a" },
        ],
      },
    ]);
    expect((await historyOf("w 1", "t1")).map(e => e.id)).toEqual([1, 3]);
    expect(asked[0]![1]).toBe("/api/v1/workspaces/w%201/events?category=tasks&limit=200");
  });
});

describe("a task's activity and a station's setting", () => {
  it("word each kind of task activity, with who did it", () => {
    expect(eventText({ type: "task.posted", data: { by: "marcel" } }, EN)).toBe("marcel posted it");
    expect(eventText({ type: "task.lost", data: { holder: "mac-1", why: "station offline" } }, EN)).toBe("mac-1 lost it: station offline");
    expect(eventText({ type: "task.done", data: { holder: "mac-1" } }, DE)).toBe("mac-1 hat sie erledigt");
    expect(eventText({ type: "task.cancelled", data: {} }, EN)).toBe("Someone cancelled it");
    expect(eventText({ type: "task.renamed", data: {} }, EN)).toBe("task.renamed");
  });

  it("save a station's setting for tasks", async () => {
    const asked = hub(
      [200, { name: "Mac", tasks: "last", tasksAtOnce: 2, wakeForTasks: false }],
      [200, { name: "Mac", tasks: "on", tasksAtOnce: null, wakeForTasks: true }],
    );
    expect(await saveTaskSetting("st 1", "last", 2, false)).toEqual({
      ok: true,
      value: { name: "Mac", tasks: "last", tasksAtOnce: 2, wakeForTasks: false },
    });
    expect(await saveTaskSetting("st 2", "on", null, true)).toEqual({
      ok: true,
      value: { name: "Mac", tasks: "on", tasksAtOnce: null, wakeForTasks: true },
    });
    expect(asked).toEqual([
      ["PATCH", "/api/v1/stations/st%201/install", { tasks: "last", tasksAtOnce: 2, wakeForTasks: false }],
      ["PATCH", "/api/v1/stations/st%202/install", { tasks: "on", tasksAtOnce: null, wakeForTasks: true }],
    ]);
  });
});

describe("whether the hub has tasks", () => {
  it("is asked once, and a hub without them answers 404", async () => {
    const asked = hub([404, { error: "not found" }]);
    expect(await hasTasks()).toBe(false);
    expect(await hasTasks()).toBe(false);
    expect(asked).toEqual([["GET", "/api/v1/tasks?limit=1", undefined]]);
  });

  it("is unknown after any other failure, asked again, and yes once the hub lists them", async () => {
    const asked = hub([500, {}], [503, {}], [200, { tasks: [], counts: {}, more: false }]);
    expect(await hasTasks()).toBeNull();
    expect(await hasTasks()).toBeNull();
    expect(await hasTasks()).toBe(true);
    expect(await hasTasks()).toBe(true);
    expect(asked).toHaveLength(3);
  });
});

describe("asking again after an answer that said nothing", () => {
  afterEach(() => vi.useRealTimers());

  it("asks for the workspaces again every ASK_AGAIN_MS until the hub answers, then stops", async () => {
    vi.useFakeTimers();
    const asked = hub([500, {}], [200, { workspaces: [{ id: "w1", name: "Home" }] }]);
    const got: unknown[] = [];
    const stop = askUntilKnown(readWorkspaces, x => got.push(x));
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual([null]);
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
    expect(got).toEqual([null, [{ id: "w1", name: "Home" }]]);
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS * 3);
    expect(asked).toHaveLength(2);
    stop();
  });

  it("stops asking once stopped", async () => {
    vi.useFakeTimers();
    const asked = hub([500, {}], [500, {}]);
    const stop = askUntilKnown(readWorkspaces, () => {});
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS * 3);
    expect(asked).toHaveLength(1);
  });
});
