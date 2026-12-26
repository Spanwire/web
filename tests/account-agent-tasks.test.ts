// The account's setting for how many sessions an agent's task starts at once (Spanwire #477): read from whoami, saved with the hub's
// agent-tasks operation, which answers with the number it then has, or refuses with a word.
import { afterEach, describe, expect, it, vi } from "vitest";
import { readWhoami, saveAgentTasks } from "@/app/account/account";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

describe("the agent-tasks setting", () => {
  it("reads who you are, with the number the hub has", async () => {
    const asked = hub([200, { handle: "marcel", agentTasksAtOnce: 3 }]);
    expect(await readWhoami()).toMatchObject({ handle: "marcel", agentTasksAtOnce: 3 });
    expect(asked).toEqual([["GET", "/api/v1/me", undefined]]);
  });

  it("saves the number and answers with what the hub then has", async () => {
    const asked = hub([200, { handle: "marcel", agentTasksAtOnce: 0 }]);
    expect(await saveAgentTasks(0)).toEqual({ ok: true, atOnce: 0 });
    expect(asked).toEqual([["PUT", "/api/v1/me/agent-tasks", { atOnce: 0 }]]);
  });

  it("says why a save the hub refused", async () => {
    hub([400, { error: "the number is out of range", code: "invalid" }]);
    expect(await saveAgentTasks(200)).toEqual({ ok: false, error: "the number is out of range" });
  });
});
