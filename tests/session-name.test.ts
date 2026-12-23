// What a driven session's page says about it (app/sessions/[station]/[session]/name.ts): its name, and why it stopped.
import { describe, expect, it } from "vitest";
import { nameOf, stoppedText } from "@/app/sessions/[station]/[session]/name";
import { firstLine, LABEL_MAX, labelOf } from "@/app/sessions/session-text";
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

  it("names the session by its Claude title, else by its first request, else as the station does, else by its short id (#270, #404)", () => {
    expect(nameOf(session({ name: HANDLE, title: "Fix the login", firstRequest: "say pong" }))).toBe("Fix the login");
    expect(nameOf(session({ name: HANDLE, title: null, firstRequest: "say pong" }))).toBe("say pong");
    expect(nameOf(session({ name: HANDLE, title: null, firstRequest: " \n " }))).toBe(HANDLE);
    expect(nameOf(session({}))).toBe("8b0c6f2e");
  });

  it("labels by the first line of the first request, its spaces collapsed, cut to LABEL_MAX characters (#404)", () => {
    expect(firstLine("\n  Check   the runner\r\nand the rest")).toBe("Check the runner");
    const cut = firstLine(`${"ä".repeat(70)} end`);
    expect(Array.from(cut)).toHaveLength(LABEL_MAX);
    expect(cut.endsWith("…")).toBe(true);
    expect(firstLine("x".repeat(LABEL_MAX))).toBe("x".repeat(LABEL_MAX));
    expect(labelOf({ sessionId: "8b0c6f2e-4d1a", name: HANDLE, title: "  ", firstRequest: null })).toBe(HANDLE);
  });
});
