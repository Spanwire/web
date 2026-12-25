// The connector groups at the hub (#461): read, made, changed and deleted with the calls of openapi.json, the list kept sorted by name
// after each, a hub without groups giving none, and a refusal said in the page's words.
import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteGroup, groupActions, readGroups, saveGroup, withoutId, withSaved } from "@/app/sessions/connector-groups";
import type { ConnectorGroup } from "@/app/sessions/groups";
import { hub } from "./fake-hub";

const GMAIL = "claude.ai Gmail";
const PATH = "/api/v1/connector-groups";
const WORK: ConnectorGroup = { id: "g1", name: "Work", connectors: [GMAIL], plugins: [] };
const BUSINESS: ConnectorGroup = { id: "g2", name: "business", connectors: [], plugins: ["lint@market"] };

afterEach(() => vi.unstubAllGlobals());

describe("the connector groups at the hub", () => {
  it("reads the person's groups", async () => {
    const asked = hub([200, { groups: [WORK] }]);
    expect(await readGroups()).toEqual([WORK]);
    expect(asked[0].slice(0, 2)).toEqual(["GET", PATH]);
  });

  it("gives none where the hub keeps no groups", async () => {
    hub([404, { error: "not found", code: "not_found" }]);
    expect(await readGroups()).toBeNull();
  });

  it("makes a group without an id and changes one with its id, sending the name and both lists", async () => {
    const asked = hub([201, WORK], [200, WORK]);
    await saveGroup({ name: "Work", connectors: [GMAIL], plugins: [] });
    await saveGroup({ id: "g1", name: "Work", connectors: [GMAIL], plugins: [] });
    expect(asked[0]).toEqual(["POST", PATH, { name: "Work", connectors: [GMAIL], plugins: [] }]);
    expect(asked[1]).toEqual(["PATCH", `${PATH}/g1`, { name: "Work", connectors: [GMAIL], plugins: [] }]);
  });

  it("deletes a group by its id", async () => {
    const asked = hub([200, { deleted: true }]);
    expect((await deleteGroup("g1")).ok).toBe(true);
    expect(asked[0].slice(0, 2)).toEqual(["DELETE", `${PATH}/g1`]);
  });

  it("says a taken name in the page's words, the hub's in brackets", async () => {
    hub([409, { error: "a group named Work exists", code: "conflict" }]);
    const r = await saveGroup({ name: "work", connectors: ["x"], plugins: [] });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain("(a group named Work exists)");
  });
});

describe("the connector groups kept on the page", () => {
  it("keeps the list sorted by name, ignoring case, a changed group in place of the old", () => {
    expect(withSaved([WORK], BUSINESS).map(g => g.name)).toEqual(["business", "Work"]);
    expect(withSaved([BUSINESS, WORK], { ...WORK, name: "Admin" }).map(g => g.name)).toEqual(["Admin", "business"]);
    expect(withoutId([BUSINESS, WORK], "g2")).toEqual([WORK]);
  });

  it("changes the list after a save or a delete, and leaves it after a refusal", async () => {
    const set = vi.fn();
    hub([201, BUSINESS], [200, { deleted: true }], [409, { error: "taken", code: "conflict" }]);
    const actions = groupActions([WORK], set);
    await actions.save({ name: "business", connectors: [], plugins: ["lint@market"] });
    await actions.remove("g1");
    await actions.save({ name: "work", connectors: ["x"], plugins: [] });
    expect(set.mock.calls).toEqual([[[BUSINESS, WORK]], [[]]]);
  });
});
