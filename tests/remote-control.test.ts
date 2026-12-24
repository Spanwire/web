// When a driven session's Remote Control item can switch (#293): a driven session on a station online, and through the ACP adapter (where
// the switch is a prompt) only between turns; and what its toast says.
import { describe, expect, it } from "vitest";
import { switchable, switchedText, type Switchable } from "@/app/sessions/useRemoteControl";
import { EN } from "@/components/copy/en";

const NAME = "devbox-4b19";
const SESSION: Switchable = {
  stationId: "box",
  sessionId: "s1",
  name: NAME,
  kind: "driven",
  stationOnline: true,
  status: "idle",
  runner: "acp",
  remoteControl: false,
};

describe("switchable", () => {
  it("switches an idle driven session on a station online", () => {
    expect(switchable(SESSION)).toBe(true);
    expect(switchable({ ...SESSION, remoteControl: true })).toBe(true);
  });

  it("doesn't switch a session in a terminal or one on a station offline", () => {
    expect(switchable({ ...SESSION, kind: "terminal" })).toBe(false);
    expect(switchable({ ...SESSION, stationOnline: false })).toBe(false);
  });

  it("switches a stopped session too: the choice holds from its next resume", () => {
    expect(switchable({ ...SESSION, status: "stopped" })).toBe(true);
  });

  it("waits for the turn's end through the ACP adapter, not through stream-json", () => {
    for (const status of ["working", "waiting"]) {
      expect(switchable({ ...SESSION, status })).toBe(false);
      expect(switchable({ ...SESSION, status, runner: "stream-json" })).toBe(true);
    }
  });
});

describe("switchedText", () => {
  const t = EN.sessions;
  it("says the state the station holds now, or why it failed", () => {
    expect(switchedText({ ok: true, value: { remoteControl: true } }, NAME, t)).toBe(`${NAME} is on claude.ai again (Remote Control on).`);
    expect(switchedText({ ok: true, value: { remoteControl: false } }, NAME, t)).toBe(`${NAME} left claude.ai (Remote Control off).`);
    expect(switchedText({ ok: false, error: "station offline" }, NAME, t)).toBe(`${t.failed} station offline`);
  });
});
