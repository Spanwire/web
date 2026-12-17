// What the kit's account cards do on the Tokens and Account pages (#314, #316): each goes to the hub's account operation, answers in the
// shape the cards expect, and reads the account again. The operations themselves are tested in account.test.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { accountActions, readAccount } from "@/app/account/account";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

describe("the account cards' actions", () => {
  it("make a token and give it once, read the account again, and refuse a token without a name before asking", async () => {
    const asked = hub([201, { id: "t1", token: "swp_x" }]);
    const refresh = vi.fn(async () => {});
    const actions = accountActions(refresh);
    expect(await actions.createToken({ name: "ci", scope: "read", expiresInDays: 30 })).toEqual({ token: "swp_x" });
    expect(asked).toEqual([["POST", "/api/v1/me/tokens", { name: "ci", scope: "read", expiresInDays: 30 }]]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(await actions.createToken({ name: " ", scope: "read", expiresInDays: null })).toEqual({ problem: "name_missing" });
    expect(asked).toHaveLength(1);
  });

  it("revoke a token, end a connection and keep a time zone, saying signed out or failed when refused", async () => {
    const asked = hub([200, { revoked: true }], [401, { error: "sign in first", code: "unauthorized" }], [400, { error: "bad zone", code: "invalid" }]);
    const actions = accountActions(async () => {});
    expect(await actions.revokeToken("t 1")).toEqual({ problem: null });
    expect(await actions.endConnection("c1")).toEqual({ problem: "signed_out" });
    expect(await actions.saveTimeZone!("Mars/Base")).toEqual({ problem: "failed" });
    expect(asked.map(([m, u]) => `${m} ${u}`)).toEqual(["DELETE /api/v1/me/tokens/t%201", "DELETE /api/v1/me/connections/c1", "PUT /api/v1/me/time-zone"]);
  });

  it("fail a token the hub refuses", async () => {
    hub([403, { error: "not with an API token", code: "forbidden" }]);
    expect(await accountActions(async () => {}).createToken({ name: "ci", scope: "read", expiresInDays: null })).toEqual({ problem: "failed" });
  });
});

describe("the account", () => {
  it("counts the other sessions, and is null for someone signed out", async () => {
    hub([200, { name: "Ana", email: "a@x", timeZone: null, passkeys: [], sessions: 3, tokens: [], connections: [] }], [401, {}]);
    expect(await readAccount()).toMatchObject({ name: "Ana", otherSessions: 2 });
    expect(await readAccount()).toBeNull();
  });
});
