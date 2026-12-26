// What an agent may do for its person on sessions, and what it did (#72, Spanwire #289): the switches and what they send, saving one
// change after the other, the log with its pages, "Started by" on the session's page, and the notification about a change.
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentCall, AgentGrants as Grants, MyAgent, SessionView } from "@/client/types";
import { copyFor } from "@/components/copy";
import { detailBelow, headline } from "@/components/notifications/text";
import { hub } from "./fake-hub";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/agents", useSearchParams: () => new URLSearchParams() };
});

const { agentForms } = await import("@/app/agents/agents");
const { AgentGrants } = await import("@/app/agents/AgentGrants");
const { AgentInspector } = await import("@/app/agents/AgentInspector");
const { CallList } = await import("@/app/agents/AgentCalls");
const { callHref, grantSaver, isOn, readCalls, turned } = await import("@/app/agents/grants");
const { AllSessions } = await import("@/app/sessions/SessionsTable");
const { Intro } = await import("@/app/sessions/[station]/[session]/SessionPage");

const EN = copyFor("en");
const DE = copyFor("de");
const OFF: Grants = { start: false, read: "off", answer: "off", stop: "off" };
const CALL: AgentCall = {
  id: 7,
  agent: { id: "a1", name: "lead" },
  tool: "answer_session",
  station: { id: "st1", name: "studio" },
  session: { id: "s1", name: "fix the build" },
  outcome: "done",
  detail: "npm test: allow",
  createdAt: "2026-12-26T08:00:00Z",
};
const noop = () => {};
const stamp = (at: string | number | Date) => String(at).slice(11, 16);

afterEach(() => vi.unstubAllGlobals());

describe("an agent's switches", () => {
  const html = (first: Grants, t = EN) => renderToStaticMarkup(createElement(AgentGrants, { agentId: "a1", first, after: noop, t }));

  it("are four, off, each with what it allows, and ask for no sessions until one is on", () => {
    const out = html(OFF);
    expect(out.match(/type="checkbox"/g)).toHaveLength(4);
    expect(out).not.toContain("checked");
    expect(out).not.toContain("<select");
    for (const g of ["start", "read", "answer", "stop"] as const) {
      expect(out).toContain(EN.agentGrants[g].label.replace("'", "&#x27;"));
      expect(html(OFF, DE)).toContain(DE.agentGrants[g].hint);
    }
    expect(EN.agentGrants.answer.hint).toContain("approves commands that run on your machines");
  });

  it("choose between the agent's own sessions and all, except for starting", () => {
    const out = html({ start: true, read: "own", answer: "off", stop: "all" });
    expect(out.match(/checked=""/g)).toHaveLength(3);
    expect(out.match(/<select/g)).toHaveLength(2);
    expect(out).toMatch(/<option[^>]*value="own" selected=""/);
    expect(out).toMatch(/<option[^>]*value="all" selected=""/);
  });

  it("turn on with the narrower choice", () => {
    expect(turned("start", true)).toEqual({ start: true });
    expect(turned("start", false)).toEqual({ start: false });
    expect(turned("answer", true)).toEqual({ answer: "own" });
    expect(turned("stop", false)).toEqual({ stop: "off" });
    expect(isOn({ ...OFF, read: "all" }, "read")).toBe(true);
    expect(isOn(OFF, "start")).toBe(false);
  });

  it("show with the log in the agent's settings, but not where the hub has no grants yet", () => {
    const agent = { id: "a1", name: "lead", kind: "agent", label: null, lastSeenAt: null, token: null, workspaces: [], session: null };
    const inspector = (a: object) =>
      renderToStaticMarkup(
        createElement(AgentInspector, {
          a: a as MyAgent,
          status: "offline",
          t: EN,
          stamp,
          workspaces: [],
          forms: agentForms(EN, noop),
          again: noop,
        } as unknown as ComponentProps<typeof AgentInspector>),
      );
    const out = inspector({ ...agent, grants: OFF });
    expect(out.indexOf(EN.agentGrants.title)).toBeGreaterThan(0);
    expect(out.indexOf(EN.agentGrants.logTitle)).toBeGreaterThan(out.indexOf(EN.agentGrants.title));
    expect(inspector(agent)).not.toContain(EN.agentGrants.title);
  });
});

describe("saving an agent's switches", () => {
  it("shows a change at once, sends the changes in order, and ends with what the hub has", async () => {
    const asked = hub([200, { agentId: "a1", grants: { ...OFF, read: "own" } }], [200, { agentId: "a1", grants: { ...OFF, read: "all" } }]);
    const shown: Grants[] = [];
    const save = grantSaver("a1", OFF, g => shown.push(g));
    const both = [save({ read: "own" }), save({ read: "all" })];
    expect(shown).toEqual([
      { ...OFF, read: "own" },
      { ...OFF, read: "all" },
    ]);
    expect(await Promise.all(both)).toEqual([null, null]);
    expect(asked).toEqual([
      ["PATCH", "/api/v1/agents/a1/grants", { read: "own" }],
      ["PATCH", "/api/v1/agents/a1/grants", { read: "all" }],
    ]);
    expect(shown.slice(2)).toEqual([{ ...OFF, read: "all" }]);
  });

  it("goes back to what the hub has when it refuses, and says why; the next change still goes out", async () => {
    hub([403, { error: "not here", code: "forbidden" }], [200, { agentId: "a1", grants: { ...OFF, start: true } }]);
    const shown: Grants[] = [];
    const save = grantSaver("a1", OFF, g => shown.push(g));
    expect(await save({ answer: "own" })).toMatchObject({ status: 403, error: "not here" });
    expect(shown.at(-1)).toEqual(OFF);
    expect(await save({ start: true })).toBeNull();
    expect(shown.at(-1)).toEqual({ ...OFF, start: true });
  });
});

describe("the log of what an agent did", () => {
  const list = (log: ComponentProps<typeof CallList>["log"], paged = false, t = EN) =>
    renderToStaticMarkup(createElement(CallList, { log, paged, older: noop, newest: noop, t, stamp }));

  it("is read for the one agent, a page at a time", async () => {
    const asked = hub([200, { calls: [CALL], more: true }], [200, { calls: [], more: false }]);
    expect(await readCalls("a1")).toEqual({ ok: true, value: { calls: [CALL], more: true } });
    await readCalls("a1", 7);
    expect(asked.map(([method, url]) => [method, Object.fromEntries(new URL(url, "http://hub").searchParams)])).toEqual([
      ["GET", { agent: "a1", limit: "20" }],
      ["GET", { agent: "a1", limit: "20", before: "7" }],
    ]);
  });

  it("says what a call was, linking to its session, how it ended and what was answered or why it was refused", () => {
    const refused = { ...CALL, id: 6, tool: "stop_session", outcome: "refused" as const, detail: "not allowed" };
    const out = list({ calls: [CALL, refused], more: false });
    expect(out).toContain("Answer a session&#x27;s question");
    expect(out).toContain('href="/sessions/st1/s1"');
    expect(out).toContain("on studio");
    expect(out).toContain("Its answer: npm test: allow");
    expect(out).toContain("Spanwire told the agent: not allowed");
    expect(out).toContain("08:00");
    expect(out).not.toContain("<button");
    expect(list({ calls: [refused], more: false }, false, DE)).toContain("Abgelehnt");
  });

  it("names a tool it doesn't know, and links to no session of a station that is gone", () => {
    const gone = { ...CALL, tool: "new_tool", station: { id: null, name: "studio" }, detail: null };
    const out = list({ calls: [gone, { ...gone, id: 3, session: null }], more: false });
    expect(out).toContain("new_tool");
    expect(out).toContain("fix the build");
    expect(out).not.toContain("<a ");
    expect(callHref({ station: null, session: null })).toBeNull();
  });

  it("has ways to older calls and back, and says when there is nothing or it couldn't be read", () => {
    const paged = list({ calls: [CALL], more: true }, true);
    expect(paged).toContain("Older");
    expect(paged).toContain("Newest");
    expect(list({ calls: [], more: false })).toContain("Nothing yet.");
    expect(list({ error: "no access" })).toContain("no access");
    expect(list(null)).toBe("");
  });
});

describe("a session an agent started", () => {
  it("names the agent on the session's page, in either language", () => {
    const intro = (t: typeof EN, startedBy: { name: string } | null) =>
      renderToStaticMarkup(createElement(Intro, { intro: "On studio", startedBy, task: null, t: t.session }));
    expect(intro(EN, { name: "lead" })).toContain("On studio · Started by lead<");
    expect(intro(DE, { name: "lead" })).toContain("Gestartet von lead");
    expect(intro(EN, null)).not.toContain("Started by");
  });

  it("names the agent in the session list, and only for such a session", () => {
    const x = { stationId: "st1", sessionId: "s1", name: "box-1", label: "box-1", station: "box", kind: "driven", state: "working", status: "working" };
    const row = (startedBy: { name: string; person: string } | null) => {
      const session = { ...x, stationOnline: true, codingAgent: { id: "c", name: "C" }, agentWorkspaces: [], clones: [], startedBy } as unknown as SessionView;
      const props = {
        shown: [session],
        sessions: [session],
        counts: { all: 1, archived: 0 },
        live: true,
        now: 0,
        t: EN.sessions,
        view: { filter: "all", query: "", descending: false },
        choices: [],
        stations: [],
        selected: new Set<string>(),
      } as unknown as ComponentProps<typeof AllSessions>;
      return renderToStaticMarkup(createElement(AllSessions, props));
    };
    expect(row({ name: "lead", person: "sam" })).toMatch(/data-testid="session-starter">Started by lead<\/small>/);
    expect(row(null)).not.toContain("session-starter");
  });
});

describe("the notification about an agent's switches", () => {
  const n = (detail: string) => ({
    kind: "agent.grants" as const,
    tone: "done" as const,
    station: null,
    session: null,
    agent: { id: "a1", name: "lead" },
    detail,
  });

  it("is a sentence with what the agent may do now, in either language", () => {
    const x = n("start: true, read: all, answer: off, stop: own");
    expect(headline(EN.notifications, x)).toBe("Changed what lead may do for you");
    expect(headline(DE.notifications, x)).toBe("Geändert, was lead für dich tun darf");
    expect(detailBelow(EN.notifications, x)).toBe(
      "Start sessions · Read and write to sessions (all of yours) · Stop, reload and archive sessions (only its own)",
    );
    expect(detailBelow(DE.notifications, n("start: false, read: off, answer: off, stop: off"))).toBe("Er darf jetzt nichts für dich tun.");
  });

  it("shows the hub's own text when it reads otherwise", () => {
    expect(detailBelow(EN.notifications, n("start on two stations"))).toBe("start on two stations");
  });
});
