// What the task pages draw (#453): a card's "Needs you" leads to the holder's session in one click and says so to a screen reader; an open
// task says why it waits and links to the setting; a task from a GitHub issue shows its issue's title and links the issue (#491); a station's
// setting for tasks offers its three choices, off by default, and lists its agents' room for another task (#490); the side bar shows Tasks
// only where the hub has them; the notifications about tasks are sentences in either language.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SessionView, StationView, TaskWhole } from "@/client/types";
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
const { Stalled, cancelAsk, handBackAsk, Facts } = await import("@/app/tasks/TaskView");
const { NoBoard } = await import("@/app/tasks/TasksView");

const EN = copyFor("en");
const AGENT = "mac-claude-1";
const SESSION_LINK = 'href="/sessions/st1/s1"';
const HOLDER = { name: AGENT, person: "marcel", station: { id: "st1", name: "Mac" }, session: "s1" };
/** A task's GitHub issue (#491): the hub gives its link, repository, number, title and who labelled it. */
const ISSUE = {
  url: "https://github.com/Spanwire/web/issues/12",
  repository: "Spanwire/web",
  number: 12,
  title: "Tasks from labelled issues",
  labelled_by: "ana",
};
/** The station's agents with their room for another task (#490): one with room, one busy by its why, one without a room. */
const HOST = {
  agents: [
    {
      id: "claude-code",
      name: "Claude Code",
      model: null,
      modes: [],
      defaultMode: "auto",
      remoteControl: true,
      connectors: true,
      wait: null,
      room: { free: true, at: EIGHT },
    },
    {
      id: "qwen-code",
      name: "Qwen Code",
      model: null,
      modes: [],
      defaultMode: "default",
      remoteControl: false,
      connectors: false,
      wait: null,
      room: { free: false, why: "cpu", at: EIGHT },
    },
    { id: "opencode", name: "OpenCode", model: null, modes: [], defaultMode: null, remoteControl: false, connectors: false, wait: null, room: null },
  ],
} as unknown as StationView["host"];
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
    expect(html).toContain(SESSION_LINK);
    expect(html).toContain('aria-label="mac-claude-1 needs you: open its session"');
  });

  it("says why an open task waits, and links to the setting when no station takes tasks", () => {
    const waiting = { reason: "tasks_off" as const, stations: [{ id: "st1", name: "Mac", running: 0, atOnce: 1, why: null }], detail: null };
    const html = card(task({ waiting }));
    expect(html).toContain("None of your stations takes tasks yet.");
    expect(html).toContain('href="/sessions/st1?settings=tasks"');
    expect(html).toContain("Posted by marcel");
  });

  it("names an agent's poster with the person behind it, and a person's own task once (Spanwire #477)", () => {
    expect(card(task({ poster: { name: "mac-claude-1", person: "marcel" } }))).toContain("Posted by mac-claude-1 (marcel)");
    expect(card(task({ poster: { name: "marcel", person: "marcel" } }))).toContain("Posted by marcel");
  });

  it("links a task waiting on the agent's task setting to the account (Spanwire #477)", () => {
    const html = card(task({ waiting: { reason: "agent_limit" as const, stations: [], detail: null } }));
    expect(html).toContain("As many sessions started by your agents&#x27; tasks are running as you allow.");
    expect(html).toContain('href="/account"');
    expect(html).toContain("Account settings");
  });

  it("shows a finished task's state as a word, and who did it", () => {
    const html = card(task({ state: "failed", holder: HOLDER, finished_at: EIGHT }));
    expect(html).toContain(">Failed<");
    expect(html).toContain("by mac-claude-1");
    expect(html).not.toContain("has it");
  });
});

describe("a task from a GitHub issue", () => {
  it("shows its issue's title on the card, not Spanwire's guide in its text, and links the issue", () => {
    const html = card(
      task({ text: `GitHub issue Spanwire/web#12: ${ISSUE.url}\n\nDo the work this issue describes, in the repository Spanwire/web.`, issue: ISSUE }),
    );
    expect(html).toContain("Tasks from labelled issues");
    expect(html).not.toContain("Do the work");
    expect(html).toContain('href="/tasks/t1"');
    expect(html).toContain('href="https://github.com/Spanwire/web/issues/12"');
    expect(html).toContain("Spanwire/web#12");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noreferrer"');
    expect(html).toContain("opens the issue on GitHub in a new tab");
  });

  it("shows a task without an issue its text's first lines, and links nothing off the hub", () => {
    const html = card(task());
    expect(html).toContain("Fix the link");
    expect(html).not.toContain("target=");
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
    expect(html).toContain(SESSION_LINK);
    expect(card(task({ state: "claimed", holder: HOLDER, stalled_at: EIGHT }), live("working"))).not.toContain("Stopped without a result");
  });
});

describe("a task's details", () => {
  const facts = (t: ReturnType<typeof task>) => renderToStaticMarkup(createElement(Facts, { task: t as TaskWhole, session: null, t: EN.tasks, when }));

  it("names the GitHub issue a task came from after the posting, and links it in a new tab", () => {
    const html = facts(task({ issue: ISSUE }));
    expect(html.indexOf("GitHub issue")).toBeGreaterThan(html.indexOf("Posted"));
    expect(html).toContain("Spanwire/web#12: Tasks from labelled issues");
    expect(html).toContain('href="https://github.com/Spanwire/web/issues/12"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noreferrer"');
    expect(html).toContain("opens the issue on GitHub in a new tab");
  });

  it("says nothing of an issue for a task without one", () => {
    const html = facts(task());
    expect(html).not.toContain("GitHub issue");
    expect(html).not.toContain("target=");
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

  it("leaves the number empty with the Automatic placeholder when the station runs automatic", () => {
    const html = part(station({ tasks: "on", tasksAtOnce: null }));
    const field = input(html, 'name="tasksAtOnce"');
    expect(field).toContain('value=""');
    expect(field).toContain('placeholder="Automatic"');
    expect(field).not.toContain("required");
  });

  it("lists the station's agents and whether each takes another task, and nothing where tasks are off or an agent has no room", () => {
    const html = part(station({ tasks: "on", host: HOST }));
    expect(html).toContain("Claude Code takes another task");
    expect(html).toContain("Qwen Code&#x27;s processor is busy");
    expect(html).not.toContain("OpenCode");
    expect(part(station({ tasks: "off", host: HOST }))).not.toContain("takes another task");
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
    agent: { id: "a", name: AGENT },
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

describe("a task's page and the board's notes", () => {
  const run = async () => ({ ok: true as const, value: undefined });

  it("asks before cancelling, saying the agent stops and its session stays, in either language", () => {
    const en = cancelAsk(EN.tasks, run);
    expect(en).toMatchObject({ title: EN.tasks.cancelTitle, confirm: "Cancel task", keep: EN.tasks.cancelKeep, done: EN.tasks.cancelled });
    expect(en.body).toContain("the agent stops working on it; its session stays");
    expect(cancelAsk(copyFor("de").tasks, run).confirm).toBe(copyFor("de").tasks.cancel);
    expect(handBackAsk(AGENT, EN.tasks, run).keep).toBe(`Leave it with ${AGENT}`);
  });

  it("says a stalled task stopped without a result, and leads to its session", () => {
    const html = renderToStaticMarkup(createElement(Stalled, { session: { href: "/sessions/st1/s1", state: null, station: "Mac" }, t: EN.tasks }));
    expect(html).toContain("Stopped without a result");
    expect(html).toContain(EN.tasks.stalledHelp.replace("'", "&#x27;"));
    expect(html).toContain(SESSION_LINK);
    expect(renderToStaticMarkup(createElement(Stalled, { session: null, t: EN.tasks }))).not.toContain("href=");
  });

  const note = (available: boolean | null | undefined, workspaces: { id: string; name: string }[] | null | undefined) =>
    renderToStaticMarkup(createElement(NoBoard, { s: { available, workspaces } as Parameters<typeof NoBoard>[0]["s"], t: EN.tasks }));

  it("says why there is no board: no tasks on this hub, the hub unreachable, or no workspace yet", () => {
    expect(note(false, [])).toContain("doesn&#x27;t have tasks yet");
    expect(note(null, undefined)).toContain('role="alert"');
    expect(note(true, null)).toContain("can&#x27;t be reached");
    expect(note(true, [])).toContain('href="/workspaces"');
    expect(note(true, [{ id: "w1", name: "Home" }])).toBe("");
  });
});
