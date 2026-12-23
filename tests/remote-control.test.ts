// When a driven session's Remote Control item can switch (#293): a driven session on a station online that reports it, and through the
// ACP adapter (where the switch is a prompt) only between turns.
import { describe, expect, it } from "vitest";
import { switchable, type Switchable } from "@/app/sessions/useRemoteControl";

const SESSION: Switchable = {
  stationId: "box",
  sessionId: "s1",
  name: "devbox-4b19",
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

  it("doesn't switch a session in a terminal, one on a station offline, or one whose station doesn't report it", () => {
    expect(switchable({ ...SESSION, kind: "terminal" })).toBe(false);
    expect(switchable({ ...SESSION, stationOnline: false })).toBe(false);
    expect(switchable({ ...SESSION, remoteControl: null })).toBe(false);
    expect(switchable({ ...SESSION, remoteControl: undefined })).toBe(false);
  });

  it("waits for the turn's end through the ACP adapter, not through stream-json", () => {
    for (const status of ["working", "waiting"]) {
      expect(switchable({ ...SESSION, status })).toBe(false);
      expect(switchable({ ...SESSION, status, runner: "stream-json" })).toBe(true);
    }
  });
});
