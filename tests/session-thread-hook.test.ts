// The session page's hook (Spanwire/web #15): what it decides without React. Whether the session works (a prompt queues, the turn can be
// cancelled), the text the composer sent, and how a permission prompt waits on the person until they answer or it is withdrawn.
import type { AppendMessage } from "@assistant-ui/react";
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { describe, expect, it } from "vitest";
import { isWorking, textOfAppend, waitForAnswer, type Asking } from "@/app/sessions/[station]/[session]/use-session-thread";
import type { DrivenView } from "@/client/types";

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

  it("sends the composer's text parts, trimmed", () => {
    const m = {
      content: [
        { type: "text", text: " fix " },
        { type: "image", image: "x" },
        { type: "text", text: "it " },
      ],
    } as unknown as AppendMessage;
    expect(textOfAppend(m)).toBe("fix it");
  });

  it("lists a prompt until the person picks an option", async () => {
    const l = list();
    const answer = waitForAnswer(REQUEST, new AbortController().signal, l.set);
    expect(l.now().map(a => a.request)).toEqual([REQUEST]);
    l.now()[0]!.answer("allow");
    expect(await answer).toEqual({ outcome: { outcome: "selected", optionId: "allow" } });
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
