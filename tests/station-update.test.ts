// A station's update (#487, #67): the badges beside its name, the Update button and what stands in its place for every reason not to ask,
// how an update goes, on the station's own page with the package manager's last lines, and the two notifications.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DisplaySettings } from "next-app-kit-ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StationView } from "@/client/types";
import { update as askUpdate } from "@/app/sessions/actions";
import type { Blocked } from "@/app/sessions/station-update";
import { StationUpdates, StatusBadge, UpdateBadge, UpdateButton } from "@/app/sessions/StationUpdates";
import { UpdateNotice } from "@/app/sessions/UpdateNotice";
import { copyFor } from "@/components/copy";
import { detailBelow, headline } from "@/components/notifications/text";
import { hub } from "./fake-hub";
import { asked, updatable, UPDATE } from "./update-fixture";

const EN = copyFor("en").sessions;
const DE = copyFor("de").sessions;
/** Every reason not to ask a station. */
const REASONS = Object.keys(EN.updateBlocked) as Blocked[];
/** The ones whose station has to be updated on its machine. */
const BY_HAND: Blocked[] = ["presence", "too_old", "cannot"];

type Part = (p: { s: StationView; t: typeof EN }) => unknown;
const html = (part: Part, s: StationView, t = EN) =>
  renderToStaticMarkup(
    createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" } } as never, createElement(part as never, { s, t })),
  );
/** The button's name for the station s1. */
const BUTTON = 'aria-label="Update s1"';
/** Why an update failed, as the hub tells. */
const NO_NEWER = "no newer version";

afterEach(() => vi.unstubAllGlobals());

describe("a station in the table (#67)", () => {
  it("marks the one with a newer release and offers to update it, by its name", () => {
    expect(html(UpdateBadge, updatable("s1"))).toContain("0.17.1 available");
    expect(html(UpdateBadge, updatable("s1"), DE)).toContain("0.17.1 verfügbar");
    expect(html(UpdateButton, updatable("s1"))).toContain(BUTTON);
    expect(html(UpdateButton, updatable("s1"), DE)).toContain('aria-label="s1 aktualisieren"');
  });

  it("shows nothing for one that is up to date", () => {
    const s = updatable("s1", { blocked: "up_to_date" }, { update: null });
    expect(html(UpdateBadge, s) + html(UpdateButton, s)).toBe("");
  });

  it.each(REASONS)("has no button when it can't be asked: %s", blocked => {
    expect(html(UpdateButton, updatable("s1", { blocked }))).toBe("");
  });

  it("says that it is being updated, not that it is offline", () => {
    const s = updatable("s1", asked("running"), { online: false });
    expect(html(StatusBadge, s)).toContain("Updating…");
    expect(html(StatusBadge, s)).not.toContain("offline");
    expect(html(UpdateBadge, s)).toBe("");
    expect(html(StatusBadge, updatable("s1", {}, { online: false }))).toContain("offline");
    expect(html(StatusBadge, updatable("s1"))).toContain("online");
  });

  it("says that its update failed, and offers it again", () => {
    const s = updatable("s1", asked("failed"));
    expect(html(UpdateBadge, s)).toContain("Update failed");
    expect(html(UpdateButton, s)).toContain("Update s1");
  });
});

describe("above the stations (#67)", () => {
  const above = (stations: StationView[], all = true) => renderToStaticMarkup(createElement(StationUpdates, { stations, read: () => {}, all, t: EN }));

  it("offers Update all from two stations on, counting only those that can be asked", () => {
    const offline = updatable("s3", { blocked: "offline" });
    expect(above([updatable("s1"), updatable("s2"), offline])).toContain("Update all (2)");
    expect(above([updatable("s1"), offline])).not.toContain("Update all");
    expect(above([updatable("s1"), updatable("s2")], false)).not.toContain("Update all");
  });

  it("tells a screen reader politely which stations are being updated", () => {
    expect(above([updatable("s1", asked("running")), updatable("s2")])).toMatch(/<output aria-live="polite"[^>]*>Updating s1…<\/output>/);
    expect(above([updatable("s1")])).toMatch(/<output aria-live="polite"[^>]*><\/output>/);
  });
});

describe("the station's own page (#487, #67)", () => {
  it("shows the version it runs and the button, without the command", () => {
    const out = html(UpdateNotice, updatable("s1"));
    expect(out).toContain("This station runs version 0.16.0; 0.17.1 is newer.");
    expect(out).toContain(BUTTON);
    expect(out).not.toContain(UPDATE.command);
  });

  it.each(REASONS)("says why it isn't asked, in both languages: %s", blocked => {
    const s = updatable("s1", { blocked });
    for (const t of [EN, DE]) {
      const out = html(UpdateNotice, s, t).replaceAll("&#x27;", "'");
      expect(out).toContain(t.updateBlocked[blocked]);
      expect(out).not.toContain('<button type="button" aria-label');
      expect(out.includes(UPDATE.command)).toBe(BY_HAND.includes(blocked));
      expect(out.includes(t.updateRestart)).toBe(BY_HAND.includes(blocked));
    }
  });

  it("says that it runs the latest version, and nothing where nothing is known", () => {
    expect(html(UpdateNotice, updatable("s1", { blocked: "up_to_date" }, { update: null }))).toContain("runs the latest version");
    expect(html(UpdateNotice, updatable("s1", {}, { update: null }))).toBe("");
    expect(html(UpdateNotice, updatable("s1", { blocked: "presence" }, { update: null }))).toBe("");
  });

  it("says how the update goes: running, updated and failed", () => {
    const running = html(UpdateNotice, updatable("s1", asked("running")));
    expect(running).toContain("Updating from version 0.16.0. The station goes offline for a moment");
    expect(running).not.toContain(EN.updateBlocked.running);
    expect(html(UpdateNotice, updatable("s1", asked("updated"), { update: null }))).toContain("Updated from version 0.16.0.");
    const failed = html(UpdateNotice, updatable("s1", { ...asked("failed"), message: "brew ended with 1" }));
    expect(failed).toContain("The update failed:");
    expect(failed).toContain("brew ended with 1");
    expect(failed).toContain(BUTTON);
  });

  it("shows the package manager's lines as text, never as HTML", () => {
    const out = html(UpdateNotice, updatable("s1", { ...asked("failed"), output: "Error: <img src=x onerror=alert(1)>\nline two" }));
    expect(out).toContain("Error: &lt;img src=x onerror=alert(1)&gt;\nline two");
    expect(out).not.toContain("<img");
  });
});

describe("asking a station to update itself (#67)", () => {
  it("posts to the station without a body", async () => {
    const calls = hub([200, { station: "s1", state: "running", askedAt: "2026-12-26T10:00:00.000Z" }]);
    expect((await askUpdate("s1")).ok).toBe(true);
    expect(calls).toEqual([["POST", "/api/v1/stations/s1/update", undefined]]);
  });

  it("gives back a 409's reason", async () => {
    hub([409, { error: "s1 is being updated already" }]);
    const r = await askUpdate("s1");
    expect(r).toEqual({ ok: false, error: expect.stringContaining("s1 is being updated already") as string });
  });
});

describe("the notifications of an update (#67)", () => {
  const note = (tone: "done" | "failed", detail: string | null) => ({
    kind: "station.update" as const,
    ...{ tone, detail, station: { id: "s1", name: "devbox" }, session: null, agent: null },
  });

  it("says that the station was updated, or that it failed, with the reason below", () => {
    const [en, de] = [copyFor("en").notifications, copyFor("de").notifications];
    expect(headline(en, note("done", null))).toBe("Updated devbox");
    expect(headline(de, note("done", null))).toBe("devbox aktualisiert");
    expect(headline(en, note("failed", NO_NEWER))).toBe("Updating devbox failed");
    expect(headline(de, note("failed", NO_NEWER))).toBe("devbox zu aktualisieren ist fehlgeschlagen");
    expect(detailBelow(en, note("failed", NO_NEWER))).toBe(NO_NEWER);
  });
});
