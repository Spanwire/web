// The Messages page's sends and reads (#239, #316): one text to agents of several people goes out once per person, a conversation is
// marked read, and a driven session's conversation is found on its page.
import { afterEach, describe, expect, it, vi } from "vitest";
import { byPerson, readConversation, sendChat, sessionPageOf } from "@/app/messages/messages";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

describe("the Messages page", () => {
  it("groups the recipients by their owner", () => {
    expect(
      byPerson([
        { agent: "a", person: "ana" },
        { agent: "b", person: "bo" },
        { agent: "c", person: "ana" },
      ]),
    ).toEqual(
      new Map([
        ["ana", ["a", "c"]],
        ["bo", ["b"]],
      ]),
    );
  });

  it("sends once per person and counts what went out, or stops at the first refusal", async () => {
    const asked = hub([201, { message_ids: ["m1", "m2"] }], [201, { message_ids: ["m3"] }], [403, { error: "not in a shared workspace", code: "forbidden" }]);
    const to = [
      { agent: "a", person: "ana" },
      { agent: "c", person: "ana" },
      { agent: "b", person: "bo" },
    ];
    expect(await sendChat({ to, text: "hi", workspace: "w1" })).toEqual({ ok: true, value: { sent: 3 } });
    expect(asked).toEqual([
      ["POST", "/api/v1/messages", { to: ["a", "c"], text: "hi", person: "ana", workspace: "w1" }],
      ["POST", "/api/v1/messages", { to: "b", text: "hi", person: "bo", workspace: "w1" }],
    ]);
    expect(await sendChat({ to: [{ agent: "x", person: "eve" }], text: "hi" })).toEqual({ ok: false, error: "not in a shared workspace" });
  });

  it("marks a conversation read", async () => {
    const asked = hub([200, { messages: [{}, {}] }]);
    expect(await readConversation({ agent: "a", person: "ana" })).toEqual({ ok: true, value: { read: 2 } });
    expect(asked).toEqual([["POST", "/api/v1/conversations/read", { agent: "a", person: "ana" }]]);
  });

  it("finds a driven session's conversation on its page, and nothing for someone else's agent", async () => {
    hub([200, { sessions: [{ agent: "fixer", kind: "driven", stationId: "box", sessionId: "s1" }] }]);
    expect(await sessionPageOf("fixer@ana", "ana")).toBe("/sessions/box/s1");
    expect(await sessionPageOf("fixer@bo", "ana")).toBeNull();
  });
});
