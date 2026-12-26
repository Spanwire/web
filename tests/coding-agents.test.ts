// The agent a driven session runs (#443): the start form offers the station's agents only where it has more than one, and its modes, model,
// Remote Control and connectors follow the agent's entry; Qwen Code's Auto says what it does without asking; every session says its agent
// and model.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CodingAgent, DrivenView, SessionView, StationView } from "@/client/types";
import { AgentChoice } from "@/app/sessions/AgentChoice";
import { agentsOf, agentText, chosenOf, codingAgentArg, driveFor, entryOf, freshDrive, modeName, modeOf, runsUnasked } from "@/app/sessions/coding-agents";
import { DrivenFields, type Drive } from "@/app/sessions/DrivenFields";
import { SESSION_SOURCE, type SessionSource } from "@/app/sessions/[station]/[session]/session-source";
import { copyFor } from "@/components/copy";

// The sessions table's links and menus move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  function useRouter() {
    return router;
  }
  function usePathname() {
    return "/stations";
  }
  function useSearchParams() {
    return new URLSearchParams();
  }
  return { useRouter, usePathname, useSearchParams };
});

const { AllSessions } = await import("@/app/sessions/SessionsTable");
const { SessionSettings } = await import("@/app/sessions/[station]/[session]/SessionControls");
const { StartForm } = await import("@/app/sessions/StartForm");

const EN = copyFor("en");
const DE = copyFor("de");
const T = EN.sessions;
const QWEN_ID = "qwen-code";
const MODEL = "qwen4-35b-a3b";
const WARNING = 'data-testid="unasked-warning"';
const CLAUDE_NAME = "Claude Code";

const CLAUDE: CodingAgent = {
  id: "claude-code",
  name: CLAUDE_NAME,
  model: null,
  modes: [
    { id: "default", name: "Default" },
    { id: "auto", name: "Auto" },
  ],
  defaultMode: "auto",
  remoteControl: true,
  connectors: true,
  wait: null,
  room: null,
};
const QWEN: CodingAgent = {
  id: QWEN_ID,
  name: "Qwen Code",
  model: MODEL,
  modes: [
    { id: "default", name: "Default" },
    { id: "plan", name: "Plan" },
    { id: "auto-edit", name: "Auto edit" },
    { id: "auto", name: "Auto" },
  ],
  defaultMode: "default",
  remoteControl: false,
  connectors: false,
  wait: null,
  room: null,
};
/** What a station of protocol 12 offers, as the hub fills it in: Claude Code, its modes not reported. */
const OLD: CodingAgent = { ...CLAUDE, modes: [] };
const DRIVE: Drive = { driven: true, mode: "", folder: "", remoteControl: null };
const HOST = { allowBypass: false, defaultMode: "auto", defaultRemoteControl: true };
const station = (agents: CodingAgent[]) => ({ id: "st1", name: "box", host: { agents } }) as unknown as StationView;

const fields = (agent: CodingAgent | null, drive: Drive = DRIVE) =>
  renderToStaticMarkup(createElement(DrivenFields, { drive, setDrive: () => {}, host: HOST, t: T, agent }));

describe("the agents a station offers", () => {
  it("are its entries, none for a station without a host, and the one a start runs is the one picked, else Claude Code, else the first", () => {
    expect(agentsOf(station([CLAUDE, QWEN]))).toEqual([CLAUDE, QWEN]);
    expect(agentsOf(null)).toEqual([]);
    expect(agentsOf({ host: null } as StationView)).toEqual([]);
    expect(chosenOf([CLAUDE, QWEN], QWEN_ID)).toBe(QWEN);
    expect(chosenOf([QWEN, CLAUDE], null)).toBe(CLAUDE);
    expect(chosenOf([QWEN, CLAUDE], "gone")).toBe(CLAUDE);
    expect(chosenOf([QWEN], null)).toBe(QWEN);
    expect(chosenOf([], null)).toBeNull();
  });

  it("give a session its station's entry for its agent", () => {
    const stations = [station([CLAUDE, QWEN])];
    expect(entryOf(stations, "st1", QWEN_ID)).toBe(QWEN);
    expect(entryOf(stations, "other", QWEN_ID)).toBeUndefined();
    expect(entryOf(stations, "st1", undefined)).toBeUndefined();
  });
});

describe("what a start sends for its agent", () => {
  it("names the agent only for a driven start of another agent than Claude Code", () => {
    expect(codingAgentArg(DRIVE, QWEN)).toEqual({ codingAgent: QWEN_ID });
    expect(codingAgentArg(DRIVE, CLAUDE)).toEqual({});
    expect(codingAgentArg({ ...DRIVE, driven: false }, QWEN)).toEqual({});
    expect(codingAgentArg(null, QWEN)).toEqual({});
    expect(codingAgentArg(DRIVE, null)).toEqual({});
  });

  it("leaves out what the agent's entry doesn't take: a mode it lacks, Remote Control, a connector choice; and runs it driven", () => {
    const chosen: Drive = { driven: false, mode: "acceptEdits", folder: "/srv", remoteControl: true, selection: "none" };
    expect(driveFor(chosen, QWEN)).toEqual({ driven: true, mode: "", folder: "/srv", remoteControl: null, selection: undefined });
    expect(driveFor({ ...chosen, mode: "plan" }, QWEN).mode).toBe("plan");
    // Claude Code takes all of it; with its modes not reported, any mode goes to the hub as before.
    expect(driveFor({ ...chosen, mode: "auto" }, CLAUDE)).toEqual({ ...chosen, mode: "auto" });
    expect(driveFor(chosen, OLD)).toEqual(chosen);
    expect(driveFor(chosen, null)).toBe(chosen);
  });

  it("starts the drive over for a newly picked agent: driven, its default mode, Remote Control as the station sets it", () => {
    expect(freshDrive({ driven: false, mode: "plan", folder: "/srv", remoteControl: true })).toEqual({
      driven: true,
      mode: "",
      folder: "/srv",
      remoteControl: null,
    });
  });

  it("runs in the mode chosen, else the agent's default, else the station's", () => {
    expect(modeOf({ ...DRIVE, mode: "plan" }, QWEN, "auto")).toBe("plan");
    expect(modeOf(DRIVE, QWEN, "auto")).toBe("default");
    expect(modeOf(DRIVE, { ...QWEN, defaultMode: null }, "plan")).toBe("plan");
    expect(modeOf(DRIVE, null, undefined)).toBe("auto");
  });
});

describe("the start form's agent fields", () => {
  it("offer the agent only where the station has more than one", () => {
    const choice = (agents: CodingAgent[]) => renderToStaticMarkup(createElement(AgentChoice, { agents, chosen: agents[0] ?? null, onChoose: () => {}, t: T }));
    expect(choice([CLAUDE])).toBe("");
    expect(choice([])).toBe("");
    const two = choice([CLAUDE, QWEN]);
    expect(two).toContain(T.codingAgent);
    expect(two).toContain(">Qwen Code</option>");
    expect(two).toContain(T.codingAgentHint);
  });

  it("show Qwen Code's model and modes, and neither a background run nor Remote Control", () => {
    const html = fields(QWEN);
    expect(html).toContain(`value="${MODEL}"`);
    expect(html).toContain("readOnly");
    expect(html).toContain("Set on the station");
    expect(html).toContain(">Auto edit</option>");
    expect(html).toContain("Station default (Default)");
    expect(html).not.toContain(T.remoteControl);
    expect(html).not.toContain(T.runBackground);
    expect(html).not.toContain(WARNING);
  });

  it("say what Qwen Code's Auto does without asking, chosen or as its default", () => {
    expect(fields(QWEN, { ...DRIVE, mode: "auto" })).toContain(T.unaskedWarning);
    expect(fields({ ...QWEN, defaultMode: "auto" })).toContain(WARNING);
    expect(fields(CLAUDE, { ...DRIVE, mode: "auto" })).not.toContain(WARNING);
    expect(runsUnasked(QWEN_ID, "auto-edit")).toBe(false);
  });

  it("keep Claude Code's fields: its modes by name, a background run, Remote Control, and no model", () => {
    const html = fields(CLAUDE);
    expect(html).toContain(">Default</option>");
    expect(html).toContain(T.remoteControl);
    expect(html).toContain(T.runBackground);
    expect(html).not.toContain(T.modelLabel);
  });

  it("keep the form's own modes where the station doesn't report them", () => {
    const html = fields(OLD);
    expect(html).toContain(">acceptEdits</option>");
    expect(html).toContain("Station default (auto)");
    expect(fields(null)).toContain(">acceptEdits</option>");
  });
});

describe("the start form", () => {
  const form = (agents: CodingAgent[]) => {
    const s = {
      ...station(agents),
      boundary: "connected",
      online: true,
      host: { ...HOST, roots: [], connectors: [{ name: "Gmail", source: "claude.ai" }], plugins: [], agents },
    };
    const props = { t: T, stations: [s as unknown as StationView], agents: [], choices: { workspaces: [], defaults: [] }, maxText: 1000, onDone: () => {} };
    return renderToStaticMarkup(createElement(StartForm, props));
  };

  it("asks which agent only on a station with more than one, Claude Code first chosen with its connectors", () => {
    const two = form([QWEN, CLAUDE]);
    expect(two).toContain('data-testid="coding-agent"');
    expect(two).toMatch(/value="claude-code" selected=""/);
    expect(two).toContain('data-testid="connector-ticks"');
    expect(form([CLAUDE])).not.toContain('data-testid="coding-agent"');
  });

  it("follows the agent where it is the station's only one: Qwen Code's model, no connectors, no Remote Control", () => {
    const html = form([QWEN]);
    expect(html).toContain(`value="${MODEL}"`);
    expect(html).not.toContain('data-testid="connector-ticks"');
    expect(html).not.toContain(T.remoteControl);
  });
});

describe("a session's agent and model", () => {
  it("in words: the agent with its model, or the agent alone while the model is its own choice", () => {
    expect(agentText({ name: "Qwen Code" }, MODEL, T)).toBe(`Qwen Code · ${MODEL}`);
    expect(agentText({ name: CLAUDE_NAME }, null, T)).toBe(CLAUDE_NAME);
    expect(agentText(undefined, MODEL, T)).toBe("");
    expect(agentText({ name: "Qwen Code" }, MODEL, copyFor("de").sessions)).toBe(`Qwen Code · ${MODEL}`);
  });

  it("show in the sessions table's row", () => {
    const x = {
      stationId: "st1",
      sessionId: "s1",
      name: "box-1",
      label: "box-1",
      station: "box",
      kind: "driven",
      state: "working",
      status: "working",
      stationOnline: true,
      codingAgent: { id: QWEN_ID, name: "Qwen Code" },
      model: MODEL,
      agent: null,
      agentWorkspaces: [],
      clones: [],
      prs: [],
      remoteControl: false,
    } as unknown as SessionView;
    const props = {
      shown: [x],
      sessions: [x],
      counts: { all: 1, archived: 0 },
      live: true,
      now: Date.now(),
      t: T,
      view: { filter: "all", setFilter: () => {}, query: "", setQuery: () => {}, descending: false, setDescending: () => {} },
      choices: [],
      stations: [station([CLAUDE, QWEN])],
      selected: new Set<string>(),
      setSelected: () => {},
      onStop: () => {},
      onWake: () => {},
      onRemove: () => {},
      onRemoveMany: () => {},
      onArchiveMany: () => {},
    } as unknown as Parameters<typeof AllSessions>[0];
    expect(renderToStaticMarkup(createElement(AllSessions, props))).toContain(`data-testid="session-agent">Qwen Code · ${MODEL}</small>`);
  });
});

describe("a session's settings", () => {
  it("show its agent and model, with what Qwen Code's Auto does without asking", () => {
    const session = {
      status: "idle",
      modes: QWEN.modes,
      allowBypass: false,
      codingAgent: { id: QWEN_ID, name: "Qwen Code" },
      model: MODEL,
      selection: null,
    } as unknown as DrivenView;
    const settings = (current: string, s: DrivenView = session) =>
      renderToStaticMarkup(
        createElement(
          SESSION_SOURCE,
          { value: {} as SessionSource },
          createElement(SessionSettings, { session: s, current, onMode: async () => {}, t: EN.session }),
        ),
      );
    const auto = settings("auto");
    expect(auto).toContain(EN.session.unaskedWarning);
    expect(auto).toContain(`${EN.session.codingAgent} </span>Qwen Code`);
    expect(auto).toContain(MODEL);
    expect(settings("default")).not.toContain(WARNING);
    expect(auto).toContain('data-testid="session-selection"');
    const noConnectors = renderToStaticMarkup(
      createElement(
        SESSION_SOURCE,
        { value: {} as SessionSource },
        createElement(SessionSettings, { session, current: "default", entry: QWEN, onMode: async () => {}, t: EN.session }),
      ),
    );
    expect(noConnectors).not.toContain('data-testid="session-selection"');
    // A session over this Mac's door carries no agent of the hub's.
    expect(settings("default", { ...session, codingAgent: undefined } as unknown as DrivenView)).not.toContain('data-testid="session-agent"');
  });

  it("say in the mode switch, before Auto is chosen, that Qwen Code's Auto runs everything without asking", () => {
    const session = {
      status: "idle",
      modes: QWEN.modes,
      allowBypass: false,
      codingAgent: { id: QWEN_ID, name: "Qwen Code" },
      model: MODEL,
    } as unknown as DrivenView;
    const html = (s: DrivenView, t = EN.session) =>
      renderToStaticMarkup(
        createElement(
          SESSION_SOURCE,
          { value: {} as SessionSource },
          createElement(SessionSettings, { session: s, current: "default", onMode: async () => {}, t }),
        ),
      );
    expect(html(session)).toContain(`>Auto – ${EN.session.unaskedMode}</option>`);
    expect(html(session, DE.session)).toContain(`– ${DE.session.unaskedMode}</option>`);
    expect(html(session)).toContain(">Default</option>");
    const claude = { ...session, modes: [{ id: "auto", name: "Auto" }], codingAgent: { id: "claude-code", name: "Claude Code" } } as unknown as DrivenView;
    expect(html(claude)).not.toContain(EN.session.unaskedMode);
    expect(modeName(undefined, { id: "plan" }, EN.session)).toBe("plan");
  });
});
