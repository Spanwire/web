// What a driven session's page says about it (app/sessions/[station]/[session]/name.ts): its name, and why it stopped.
import { describe, expect, it } from "vitest";
import { nameOf, stoppedText } from "@/app/sessions/[station]/[session]/name";
import type { DrivenView } from "@/client/types";
import { EN_SESSION } from "@/components/copy/en-session";

/** The station's name for the session. */
const HANDLE = "devbox-4b19";

const session = (over: Partial<DrivenView>) =>
  ({ sessionId: "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84", name: "", shortId: "", stoppedReason: "", ...over }) as DrivenView;

describe("a driven session's text", () => {
  it("says why the session stopped when the station gave a reason, and only that it stopped otherwise", () => {
    expect(stoppedText(session({ stoppedReason: "crashed" }), EN_SESSION)).toBe("Stopped (crashed) — sending a prompt resumes it.");
    expect(stoppedText(session({ stoppedReason: "stopped" }), EN_SESSION)).toBe("Stopped — sending a prompt resumes it.");
    expect(stoppedText(session({}), EN_SESSION)).toBe("Stopped — sending a prompt resumes it.");
  });

  it("names the session by the label the hub gives it, not its name (#417)", () => {
    expect(nameOf(session({ name: HANDLE, title: null, firstRequest: "say pong", label: "say pong" }))).toBe("say pong");
  });
});
