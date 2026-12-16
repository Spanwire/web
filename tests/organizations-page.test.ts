// The Organizations page's forms (#316): each goes to the hub's operation, says `done` and reads the page again, or shows the refusal in
// the reader's language.
import { afterEach, describe, expect, it, vi } from "vitest";
import { inviteOf, orgActions } from "@/app/organizations/organizations";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const T = copyFor("en");

/** A form with these fields. */
function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => f.set(k, v));
  return f;
}

afterEach(() => vi.unstubAllGlobals());

describe("the Organizations page's forms", () => {
  it("make an organization, invite to it and withdraw an invite, reading the page again after each", async () => {
    const asked = hub([201, { id: "o1" }], [201, { id: "i1" }], [200, {}]);
    const after = vi.fn();
    const a = orgActions(T, after);
    expect(await a.makeOrg(null, form({ name: " Acme ", done: "made" }))).toEqual({ ok: true, note: "made" });
    expect(await a.invite(null, form({ orgId: "o1", email: " Ana@X.org ", role: "admin", done: "sent" }))).toEqual({ ok: true, note: "sent" });
    expect(await a.withdraw(null, form({ inviteId: "i1", done: "gone" }))).toEqual({ ok: true, note: "gone" });
    expect(asked).toEqual([
      ["POST", "/api/v1/organizations", { name: "Acme" }],
      ["POST", "/api/v1/invites", { email: "ana@x.org", role: "admin", orgId: "o1" }],
      ["DELETE", "/api/v1/invites/i1", undefined],
    ]);
    expect(after).toHaveBeenCalledTimes(3);
  });

  it("show a refusal in the reader's language and leave the page as it is", async () => {
    hub([409, { error: "the name is taken", code: "conflict" }], [401, { error: "no session", code: "unauthorized" }]);
    const after = vi.fn();
    const a = orgActions(T, after);
    expect(await a.makeOrg(null, form({ name: "Acme" }))).toEqual({ ok: false, error: `${T.errors.conflict} (the name is taken)` });
    expect(await a.makeOrg(null, form({ name: "Acme" }))).toEqual({ ok: false, error: T.errors.signedOut });
    expect(after).not.toHaveBeenCalled();
  });

  it("invites to a workspace as a member unless admin is asked for", () => {
    expect(inviteOf(form({ workspaceId: "w1", email: "b@x.org", role: "owner" }))).toEqual({ email: "b@x.org", role: "member", workspaceId: "w1" });
  });
});
