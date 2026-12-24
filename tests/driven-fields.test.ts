// The driven start's Remote Control (#293): the box starts from the station's default, and the start sends `remoteControl` only once the
// person changed it; otherwise the hub fills in the station's default, as it does for the mode.
import { describe, expect, it } from "vitest";
import { drivenArgs, remoteControlOf, type Drive } from "@/app/sessions/DrivenFields";

const UNTOUCHED: Drive = { driven: true, mode: "", folder: "", remoteControl: null };
const HOST = { allowBypass: false, defaultMode: "auto" };

describe("remoteControlOf", () => {
  it("ticks the box as the station's default until the person changes it", () => {
    expect(remoteControlOf(UNTOUCHED, { ...HOST, defaultRemoteControl: true })).toBe(true);
    expect(remoteControlOf(UNTOUCHED, { ...HOST, defaultRemoteControl: false })).toBe(false);
    expect(remoteControlOf({ ...UNTOUCHED, remoteControl: false }, { ...HOST, defaultRemoteControl: true })).toBe(false);
    expect(remoteControlOf({ ...UNTOUCHED, remoteControl: true }, { ...HOST, defaultRemoteControl: false })).toBe(true);
  });

  it("leaves it off where the station doesn't say", () => {
    expect(remoteControlOf(UNTOUCHED, HOST)).toBe(false);
    expect(remoteControlOf(UNTOUCHED, null)).toBe(false);
  });
});

describe("drivenArgs", () => {
  it("leaves the mode and Remote Control to the station while they are untouched", () => {
    expect(drivenArgs(UNTOUCHED)).toEqual({ driven: true, folder: "" });
  });

  it("sends what the person chose", () => {
    expect(drivenArgs({ ...UNTOUCHED, mode: "plan", remoteControl: false })).toEqual({ driven: true, folder: "", mode: "plan", remoteControl: false });
    expect(drivenArgs({ ...UNTOUCHED, remoteControl: true })).toEqual({ driven: true, folder: "", remoteControl: true });
  });

  it("sends only the folder for a background start, and nothing for a station that doesn't drive", () => {
    expect(drivenArgs({ ...UNTOUCHED, driven: false, folder: "/srv", remoteControl: true })).toEqual({ driven: false, folder: "/srv" });
    expect(drivenArgs(null)).toEqual({});
  });
});
