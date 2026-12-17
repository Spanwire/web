// The Workspaces page's reads and forms (#316): the workspaces with their marks and people from the hub, the filter, and making,
// inviting and deleting, each reading the page again.
import { afterEach, describe, expect, it, vi } from "vitest";
import { filtered, readWorkspaces, workspaceActions } from "@/app/workspaces/workspaces";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const T = copyFor("en");
const OPS = { id: "w1", name: "Ops", orgId: "o1", org: "Acme", restricted: false, role: "admin" as const, agents: 3, unread: 0 };

/** A form with these fields. */
function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => f.set(k, v));
  return f;
}

afterEach(() => vi.unstubAllGlobals());

describe("the Workspaces page", () => {
  it("reads the workspaces, the organizations, the marks and each workspace's people", async () => {
    const ana = { personId: "p1", handle: "ana", role: "admin", direct: false, you: true };
    hub(
      [200, { workspaces: [OPS] }],
      [200, { organizations: [{ id: "o1", name: "Acme" }] }],
      [200, { otherCompany: ["w1"], agents: { w1: 2 } }],
      [200, { members: [ana] }],
    );
    const r = await readWorkspaces();
    expect(r.workspaces).toEqual([OPS]);
    expect(r.orgs).toEqual([{ id: "o1", name: "Acme" }]);
    expect(r.listing.shared).toEqual(["w1"]);
    expect(r.listing.counts).toEqual({ w1: 2 });
    expect(r.listing.members.get("w1")).toEqual([ana]);
  });

  it("shows nothing for what the hub refused", async () => {
    hub([500, {}], [500, {}], [500, {}]);
    expect(await readWorkspaces()).toEqual({ workspaces: [], orgs: [], listing: { shared: [], counts: {}, members: new Map() } });
  });

  it("filters by name or organization", () => {
    expect(filtered([OPS], " acme ")).toEqual([OPS]);
    expect(filtered([OPS], "dev")).toEqual([]);
    expect(filtered([OPS], "")).toEqual([OPS]);
  });

  it("makes a workspace, invites to it and deletes it, reading the page again after each", async () => {
    const asked = hub([201, OPS], [201, { id: "i1" }], [200, { deleted: true }], [409, { error: "the name is taken", code: "conflict" }]);
    const after = vi.fn();
    const a = workspaceActions(T, after);
    expect(await a.make(null, form({ orgId: "o1", name: " Ops " }))).toEqual({ ok: true, name: "Ops" });
    expect(await a.invite(null, form({ workspaceId: "w1", email: "b@x.org", role: "member", done: "sent" }))).toEqual({ ok: true, note: "sent" });
    expect(await a.remove(null, form({ workspaceId: "w1", confirmName: "Ops", done: "gone" }))).toEqual({ ok: true, note: "gone" });
    expect(await a.make(null, form({ orgId: "o1", name: "Ops" }))).toEqual({ ok: false, error: `${T.errors.conflict} (the name is taken)` });
    expect(asked.slice(0, 3)).toEqual([
      ["POST", "/api/v1/workspaces", { orgId: "o1", name: "Ops" }],
      ["POST", "/api/v1/invites", { email: "b@x.org", role: "member", workspaceId: "w1" }],
      ["DELETE", "/api/v1/workspaces/w1?confirmName=Ops", undefined],
    ]);
    expect(after).toHaveBeenCalledTimes(3);
  });
});
