// What the task pages draw (#453): a card's "Needs you" leads to the holder's session in one click and says so to a screen reader; an open
// task says why it waits and links to the setting; a station's setting for tasks offers its three choices, off by default; the side bar
// shows Tasks only where the hub has them; the notifications about tasks are sentences in either language.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SessionView, StationView } from "@/client/types";
import { copyFor } from "@/components/copy";
import { headline } from "@/components/notifications/text";
import { sideLists } from "@/components/shell/side-lists";
import { EIGHT, task } from "./task-fixture";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/tasks",
    useSearchParams: () => new URLSearchParams(),
  };
});

const { TaskCard } = await import("@/app/tasks/TaskCard");
const { TasksPart } = await import("@/app/sessions/TasksPart");
const { Sidebar } = await import("@/components/shell/Sidebar");

const EN = copyFor("en");
const HOLDER = { name: "mac-claude-1", person: "marcel", station: { id: "st1", name: "Mac" }, session: "s1" };
const when = (at: string) => at.slice(11, 16);
const card = (t: ReturnType<typeof task>, sessions: SessionView[] = []) =>
  renderToStaticMarkup(createElement(TaskCard, { task: t, sessions, t: EN.tasks, when }));
const live = (state: SessionView["state"]) => [{ sessionId: "s1", stationId: "st1", station: "Mac", state } as SessionView];

describe("a task on the board", () => {
  it("leads to its page, and says who has it, on which station, since when", () => {
    const html = card(task({ state: "claimed", holder: HOLDER, claimed_at: EIGHT }), live("working"));
    expect(html).toContain('href="/tasks/t1"');
    expect(html).toContain("mac-claude-1 has it");
    expect(html).toContain("on Mac");
    expect(html).toContain("since 08:00");
    expect(html).toContain("Working");
  });

  it("says Needs you from the holder's live session, and leads there in one click", () => {
    const html = card(task({ state: "claimed", holder: HOLDER }), live("needs_you"));
    expect(html).toContain('href="/sessions/st1/s1"');
    expect(html).toContain('aria-label="mac-claude-1 needs you: open its session"');
  });

  it("says why an open task waits, and links to the setting when no station takes tasks", () => {
    const waiting = { reason: "tasks_off" as const, stations: [{ id: "st1", name: "Mac", running: 0, atOnce: 1 }], detail: null };
    const html = card(task({ waiting }));
    expect(html).toContain("None of your stations takes tasks yet.");
    expect(html).toContain('href="/sessions/st1?settings=tasks"');
    expect(html).toContain("Posted by marcel");
  });

  it("shows a finished task's state as a word, and who did it", () => {
    const html = card(task({ state: "failed", holder: HOLDER, finished_at: EIGHT }));
    expect(html).toContain(">Failed<");
    expect(html).toContain("by mac-claude-1");
    expect(html).not.toContain("has it");
  });
});

describe("how a held task's session is doing", () => {
  it("says Working only while the holder's session works", () => {
    expect(card(task({ state: "claimed", holder: HOLDER }), live("needs_you"))).not.toContain("Working");
    expect(card(task({ state: "claimed", holder: HOLDER }), [])).not.toContain("Working");
  });

  it("says a task stopped without a result, and leads to its session", () => {
    const html = card(task({ state: "claimed", holder: HOLDER, stalled_at: EIGHT }), []);
    expect(html).toContain('aria-label="mac-claude-1 stopped without a result: open its session"');
    expect(html).toContain('href="/sessions/st1/s1"');
    expect(card(task({ state: "claimed", holder: HOLDER, stalled_at: EIGHT }), live("working"))).not.toContain("Stopped without a result");
  });
});

/** The input tag in `html` that has `attribute`. */
const input = (html: string, attribute: string) => html.match(/<input[^>]*>/g)?.find(x => x.includes(attribute)) ?? "";

describe("a station's setting for tasks", () => {
  const station = (more: Partial<StationView> = {}) => ({ id: "st1", name: "Mac", tasks: "off", tasksAtOnce: 1, ...more }) as StationView;
  const part = (s: StationView) => renderToStaticMarkup(createElement(TasksPart, { station: s, setData: () => {}, say: () => {}, t: EN.sessions }));

  it("offers On, Only when no other station is available, and Off, off with the number at once off too", () => {
    const html = part(station());
    expect(html).toContain("Only when no other station is available");
    expect(input(html, 'value="off"')).toContain('checked=""');
    expect(input(html, 'name="tasksAtOnce"')).toContain('disabled=""');
  });

  it("shows what the station has", () => {
    const html = part(station({ tasks: "last", tasksAtOnce: 3 }));
    expect(input(html, 'value="last"')).toContain('checked=""');
    expect(html).toContain('value="3"');
  });
});

describe("the side bar", () => {
  const side = (tasks: boolean) =>
    renderToStaticMarkup(
      createElement(Sidebar, {
        t: EN,
        here: { nav: "tasks" },
        lists: sideLists([], [], [], EN, null),
        top: null,
        foot: null,
        search: async () => ({}) as never,
        tasks,
      }),
    );

  it("shows Tasks only where the hub has them, marked on the board", () => {
    expect(side(true)).toMatch(/href="\/tasks" aria-current="page"/);
    expect(side(false)).not.toContain('href="/tasks"');
  });
});

describe("the notifications about tasks", () => {
  const n = (kind: "task.done" | "task.failed" | "task.stuck" | "task.stalled", tone: "done" | "failed" | "attention") => ({
    kind,
    tone,
    station: null,
    session: null,
    agent: { id: "a", name: "mac-claude-1" },
    detail: "Fix the link",
  });

  it("say what happened to the task, in English and German", () => {
    expect(headline(EN.notifications, n("task.done", "done"))).toBe("mac-claude-1 did the task “Fix the link”");
    expect(headline(copyFor("de").notifications, n("task.failed", "failed"))).toBe("mac-claude-1 konnte die Aufgabe „Fix the link“ nicht erledigen");
    expect(headline(EN.notifications, n("task.stuck", "attention"))).toBe(
      "Spanwire stopped starting the task “Fix the link”: three starts ended without a result",
    );
    expect(headline(copyFor("de").notifications, n("task.stalled", "attention"))).toBe(
      "mac-claude-1 hat an der Aufgabe „Fix the link“ aufgehört, ohne sie zu erledigen; sie braucht einen Blick",
    );
  });
});
