// The session page's hook (Spanwire/web #15): what it decides without React. Whether the session works (a prompt queues, the turn can be
// cancelled), the text the composer sent, and how a permission prompt waits on the person until they answer or it is withdrawn.
import type { AppendMessage } from "@assistant-ui/react";
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { describe, expect, it } from "vitest";
import {
  heardLive,
  isWorking,
  newest,
  pageSteps,
  prepended,
  promptOfAppend,
  waitForAnswer,
  withTaken,
  type Asking,
  type Read,
} from "@/app/sessions/[station]/[session]/use-session-thread";
import { fold, type Step } from "@/app/sessions/[station]/[session]/timeline";
import type { DrivenView, OpenRequest } from "@/client/types";
import { promptOf } from "@/app/sessions/[station]/[session]/prompt";

const view = (status: string, stationOnline = true) => ({ status, stationOnline }) as unknown as DrivenView;
const REQUEST = { sessionId: "s", toolCall: { toolCallId: "t1", title: "Run ls" }, options: [] } as RequestPermissionRequest;

/** The list the hook keeps, as setState would change it. */
function list() {
  let asking: Asking[] = [];
  const set = (f: (a: Asking[]) => Asking[]) => {
    asking = f(asking);
  };
  return { set, now: () => asking };
}

describe("the session page's hook", () => {
  it("counts busy, working and waiting as a turn, and nothing while the station is offline", () => {
    expect(["busy", "working", "waiting"].map(s => isWorking(view(s)))).toEqual([true, true, true]);
    expect(isWorking(view("idle"))).toBe(false);
    expect(isWorking(view("working", false))).toBe(false);
  });

  it("sends the composer's text parts, trimmed, and the images added", () => {
    const m = {
      content: [
        { type: "text", text: " fix " },
        { type: "text", text: "it " },
      ],
      attachments: [{ content: [{ type: "image", image: "data:image/png;base64,QUJD" }], status: { type: "complete" } }],
    } as unknown as AppendMessage;
    expect(promptOfAppend(m)).toEqual([
      { type: "text", text: "fix it" },
      { type: "image", mimeType: "image/png", data: "QUJD" },
    ]);
  });

  it("ends a prompt with the option picked, and lists it as being sent until the session took the answer", async () => {
    const l = list();
    const stop = new AbortController();
    const answer = waitForAnswer(REQUEST, stop.signal, l.set);
    expect(l.now().map(a => [a.request, a.sending])).toEqual([[REQUEST, null]]);
    l.now()[0]!.answer("allow");
    l.now()[0]!.answer("deny");
    expect(await answer).toEqual({ outcome: { outcome: "selected", optionId: "allow" } });
    expect(l.now().map(a => a.sending)).toEqual(["allow"]);
    stop.abort();
    expect(l.now()).toEqual([]);
  });

  it("drops a withdrawn prompt and ends it as cancelled", async () => {
    const l = list();
    const stop = new AbortController();
    const answer = waitForAnswer(REQUEST, stop.signal, l.set);
    stop.abort();
    expect(await answer).toEqual({ outcome: { outcome: "cancelled" } });
    expect(l.now()).toEqual([]);
  });
});

describe("reading the page before", () => {
  const step = (text: string) => ({ update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } }) as Step;
  const texts = (x: Read) => [...x.older, ...x.live].map(s => `${s.n}:${(s.update.content as { text: string }).text}`);

  it("numbers the newest page from 0, the page before back from it, and what comes live on after it", () => {
    const read = heardLive(
      prepended(newest({ steps: [step("c"), step("d")], before: "p2" }), "p2", { steps: [step("a"), step("b")], before: "p1" }),
      step("e"),
    );
    expect(texts(read)).toEqual(["-2:a", "-1:b", "0:c", "1:d", "2:e"]);
    expect(read.before).toBe("p1");
  });

  it("keeps each row's key when the page before comes in", () => {
    const keys = (x: Read) => fold([...x.older, ...x.live]).items.map(i => i.key);
    const read = newest({ steps: [step("c")], before: "p2" });
    const more = prepended(read, "p2", { steps: [{ update: { sessionUpdate: "user_message_chunk", content: { type: "text", text: "a" } } }], before: null });
    expect(keys(more)).toEqual(["user--1", ...keys(read)]);
  });

  it("drops a page read before the history was read again, or one already put in front", () => {
    const again = newest({ steps: [step("new")], before: "p9" });
    expect(prepended(again, "p2", { steps: [step("old")], before: "p1" })).toBe(again);
    const once = prepended(newest({ steps: [step("c")], before: "p2" }), "p2", { steps: [step("b")], before: "p1" });
    expect(prepended(once, "p2", { steps: [step("b")], before: "p1" })).toBe(once);
  });
});

describe("requests someone answered", () => {
  const requests: OpenRequest[] = [
    { id: 7, kind: "permission", title: "Run ls", at: "2026-12-23T10:00:00Z" },
    { id: 8, kind: "question", title: "Which branch?", at: "2026-12-23T10:01:00Z" },
  ];

  it("keeps what each asked and who answered it, once", () => {
    const one = withTaken([], requests, "7", "bea");
    const two = withTaken(one, requests, "8", null);
    expect(two).toEqual([
      { id: "7", kind: "permission", title: "Run ls", by: "bea" },
      { id: "8", kind: "question", title: "Which branch?", by: null },
    ]);
    expect(withTaken(two, requests, "7", "bea")).toBe(two);
  });

  it("leaves out an answer to a request the session didn't list", () => {
    const none: ReturnType<typeof withTaken> = [];
    expect(withTaken(none, requests, "9", "bea")).toBe(none);
  });
});

describe("prompts a broken connection may have lost", () => {
  it("shows each again after the history, saying it may not have arrived", () => {
    const update = { sessionUpdate: "agent_message_chunk" as const, content: { type: "text" as const, text: "done" } };
    const load = { updates: [{ sessionId: "s", update }], before: null, unconfirmed: [promptOf("run it")] };
    expect(fold(pageSteps(load, "s", "May not have arrived")).items.map(x => [x.kind, "text" in x ? x.text : ""])).toEqual([
      ["agent", "done"],
      ["user", "run it"],
      ["notice", "May not have arrived"],
    ]);
  });
});
