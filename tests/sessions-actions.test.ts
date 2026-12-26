// The Stations pages' actions (#316): each is one call to the hub with the session in the path and its station in the body, answers what
// the components take, and says a refusal in the page's language.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  add,
  archive,
  closeTmux,
  configure,
  dismiss,
  joinWorkspaces,
  reissue,
  remove,
  resume,
  setRemoteControl,
  start,
  stop,
  takeOver,
  wake,
} from "@/app/sessions/actions";
import { hubSession } from "@/app/sessions/[station]/[session]/session-source";
import { given } from "@/app/sessions/run-as";
import { readSessionsPage } from "@/app/sessions/sessions-page";
import { readDrivenPage } from "@/app/sessions/[station]/[session]/session-page";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const AT = { stationId: "box", sessionId: "s1" };
const CLAUDE = { id: "claude-code", name: "Claude Code", model: null, modes: [], defaultMode: "auto", remoteControl: true, connectors: true };
const QWEN = { id: "qwen-code", name: "Qwen Code", model: "qwen4-35b-a3b", modes: [], defaultMode: "default", remoteControl: false, connectors: false };

afterEach(() => vi.unstubAllGlobals());

describe("the Stations pages' actions", () => {
  it("call the hub's session operations with the station in the body", async () => {
    const asked = hub();
    await stop(AT);
    await takeOver(AT);
    await wake({ ...AT, message: "go on" });
    await dismiss(AT);
    await dismiss({ ...AT, back: true });
    await remove({ ...AT, discardUnpushed: "" });
    await archive(AT);
    await archive({ ...AT, back: true });
    await resume(AT);
    await start({ station: "box", prompt: "", bindAgent: "fixer", driven: true });
    expect(asked).toEqual([
      ["POST", "/api/v1/sessions/s1/stop", { station: "box" }],
      ["POST", "/api/v1/sessions/s1/take-over", { station: "box" }],
      ["POST", "/api/v1/sessions/s1/wake", { station: "box", message: "go on" }],
      ["PUT", "/api/v1/sessions/s1/dismissal", { station: "box" }],
      ["DELETE", "/api/v1/sessions/s1/dismissal?station=box", undefined],
      ["POST", "/api/v1/sessions/s1/remove", { station: "box" }],
      ["PUT", "/api/v1/sessions/s1/archive", { station: "box" }],
      ["DELETE", "/api/v1/sessions/s1/archive?station=box", undefined],
      ["POST", "/api/v1/sessions/s1/reload", { station: "box" }],
      ["POST", "/api/v1/sessions", { station: "box", bindAgent: "fixer", driven: true }],
    ]);
  });

  it("call the hub's station operations and answer an install command once", async () => {
    const asked = hub([201, { station: { name: "box" }, install: "curl …" }], [200, { station: { name: "box" }, install: "curl again" }], [200, {}], [200, {}]);
    expect(await add({ name: "box", orgId: "", startDir: "", claudeCommand: "", claudeConfigDir: "" })).toEqual({
      ok: true,
      value: { name: "box", install: "curl …" },
    });
    expect(await reissue("st1")).toEqual({ ok: true, value: { name: "box", install: "curl again" } });
    await configure({ stationId: "st1", allowSlashCommands: true, allowBypass: false, defaultMode: "default", roots: [], defaultRemoteControl: true });
    await closeTmux({ stationId: "st1", name: "old" });
    expect(asked.map(([m, u, b]) => [m, u, b])).toEqual([
      ["POST", "/api/v1/stations", { name: "box" }],
      ["POST", "/api/v1/stations/st1/token", undefined],
      ["PATCH", "/api/v1/stations/st1/settings", { allowSlashCommands: true, allowBypass: false, defaultMode: "default", defaultRemoteControl: true }],
      ["DELETE", "/api/v1/stations/st1/tmux/old", undefined],
    ]);
  });

  it("put an agent into each workspace ticked, and stop at a refusal in the page's language", async () => {
    hub([201, {}], [201, {}]);
    expect(await joinWorkspaces({ agent: "fixer", workspaces: ["w1", "w2"] })).toEqual({ ok: true, value: { agent: "fixer", joined: ["w1", "w2"] } });
    hub([404, { error: "no such workspace", code: "not_found" }]);
    expect(await joinWorkspaces({ agent: "fixer", workspaces: ["w9"] })).toEqual({
      ok: false,
      error: `${copyFor("en").errors.not_found} (no such workspace)`,
    });
  });

  it("drive a session: history, prompt, answer, mode, cancel and reload", async () => {
    const asked = hub([200, { page: { items: [] }, seq: 7, session: {} }]);
    const s1 = hubSession({ station: "box", session: "s1" });
    expect(await s1.history(null)).toEqual({ ok: true, value: { page: { items: [] }, seq: 7 } });
    await s1.prompt("hi");
    await s1.answer({ request: "r1", values: { ok: true } });
    await s1.mode("plan");
    await s1.cancel();
    await s1.reload();
    expect(asked.map(([m, u]) => `${m} ${u}`)).toEqual([
      "GET /api/v1/sessions/s1?station=box",
      "POST /api/v1/sessions/s1/prompt",
      "POST /api/v1/sessions/s1/answer",
      "POST /api/v1/sessions/s1/mode",
      "POST /api/v1/sessions/s1/cancel",
      "POST /api/v1/sessions/s1/reload",
    ]);
    expect(asked[2]![2]).toEqual({ station: "box", request: "r1", values: { ok: true } });
  });

  it("leave out what was not given", () => {
    expect(given({ a: "", b: " ", c: "x", d: undefined, e: false })).toEqual({ c: "x", e: false });
  });
});

describe("switching Remote Control (#293)", () => {
  it("calls the hub with the session in the path and its station and the state in the body", async () => {
    const asked = hub([200, { remoteControl: false }]);
    expect(await setRemoteControl({ ...AT, remoteControl: false })).toEqual({ ok: true, value: { remoteControl: false } });
    expect(asked.map(([m, u, b]) => [m, u, b])).toEqual([["POST", "/api/v1/sessions/s1/remote-control", { station: "box", remoteControl: false }]]);
  });
});

describe("the Stations pages' reads", () => {
  it("read everything, the admin organizations only, and nothing for a station that is not the person's", async () => {
    hub(
      [200, { stations: [{ id: "st1" }], sessions: [] }],
      [200, { agents: [{ id: "a1", name: "fixer", workspaces: [{ workspaceId: "w1" }] }], sort: "recent" }],
      [
        200,
        {
          organizations: [
            { id: "o1", name: "Acme", role: "admin" },
            { id: "o2", name: "Other", role: "member" },
          ],
        },
      ],
      [200, { workspaces: [], defaults: [] }],
    );
    expect(await readSessionsPage()).toEqual({
      initial: { stations: [{ id: "st1" }], sessions: [] },
      agents: [{ id: "a1", name: "fixer", workspaces: ["w1"] }],
      choices: { workspaces: [], defaults: [] },
      orgs: [{ id: "o1", name: "Acme" }],
    });
    hub([200, { stations: [], sessions: [] }], [200, { agents: [] }], [200, { organizations: [] }], [200, { workspaces: [], defaults: [] }]);
    expect(await readSessionsPage("nope")).toBeNull();
  });

  it("read a driven session with the agent it works as, its workspaces and whether it is archived", async () => {
    const state = { session: { stationId: "st1", sessionId: "s1", station: "box", codingAgent: { id: CLAUDE.id, name: CLAUDE.name } }, requests: [] };
    hub(
      [200, state],
      [200, { stations: [], sessions: [{ sessionId: "s1", agent: "fixer", agentWorkspaces: [{ id: "w1", name: "ops" }], archived: true }] }],
      [200, { workspaces: [{ id: "w1", name: "ops", org: "Acme" }], defaults: [] }],
    );
    expect(await readDrivenPage("box", "s1")).toEqual({
      state,
      agent: "fixer",
      places: [{ id: "w1", name: "ops" }],
      choices: [{ id: "w1", name: "ops", org: "Acme" }],
      offer: null,
      codingAgent: null,
      archived: true,
      task: null,
    });
    hub([404, { error: "no such session", code: "not_found" }]);
    expect(await readDrivenPage("box", "gone")).toBeNull();
  });

  it("read a driven session with what its station offers to load, for Reload (#338)", async () => {
    const state = { session: { stationId: "st1", sessionId: "s1", station: "box", codingAgent: { id: CLAUDE.id, name: CLAUDE.name } }, requests: [] };
    const offer = { connectors: [{ name: "Gmail", source: "claude.ai" }], plugins: [{ id: "teamscale@tools", name: "teamscale" }] };
    hub([200, state], [200, { stations: [{ id: "st1", host: { ...offer, agents: [CLAUDE] } }], sessions: [] }], [200, { workspaces: [], defaults: [] }]);
    expect((await readDrivenPage("box", "s1"))?.offer).toEqual(offer);
    hub(
      [200, state],
      [200, { stations: [{ id: "st1", host: { connectors: [], plugins: [], agents: [CLAUDE] } }], sessions: [] }],
      [200, { workspaces: [], defaults: [] }],
    );
    expect((await readDrivenPage("box", "s1"))?.offer).toBeNull();
  });

  it("read a Qwen Code session with its station's entry, and no connectors to reload with where the agent takes none (#443)", async () => {
    const state = { session: { stationId: "st1", sessionId: "s1", station: "box", codingAgent: { id: QWEN.id, name: QWEN.name } }, requests: [] };
    const host = { connectors: [{ name: "Gmail", source: "claude.ai" }], plugins: [], agents: [CLAUDE, QWEN] };
    hub([200, state], [200, { stations: [{ id: "st1", host }], sessions: [] }], [200, { workspaces: [], defaults: [] }]);
    const read = await readDrivenPage("box", "s1");
    expect(read?.codingAgent).toEqual(QWEN);
    expect(read?.offer).toBeNull();
  });

  it("start a session with the agent that runs it (#443)", async () => {
    const asked = hub();
    await start({ station: "box", prompt: "", bindAgent: "", driven: true, codingAgent: "qwen-code" });
    expect(asked).toEqual([["POST", "/api/v1/sessions", { station: "box", driven: true, codingAgent: "qwen-code" }]]);
  });
});

describe("the task a session was started for", () => {
  it("comes with its path and poster on a driven session's read (Spanwire #477)", async () => {
    const state = { session: { stationId: "st1", sessionId: "s1", station: "box", codingAgent: { id: CLAUDE.id, name: CLAUDE.name } }, requests: [] };
    const started = { id: "t1", path: "/tasks/t1", poster: { name: "mac-claude-1", person: "marcel" } };
    hub([200, state], [200, { stations: [], sessions: [{ sessionId: "s1", task: started }] }], [200, { workspaces: [], defaults: [] }]);
    expect((await readDrivenPage("box", "s1"))?.task).toEqual(started);
  });
});
