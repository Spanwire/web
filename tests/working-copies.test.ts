// What a finished session leaves behind (#68): the working copies setting in the station's settings — shown, hidden, or limited by the
// machine, saved, or refused — and the last clean-up on the station's own page, with a word for every why code in both languages.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DisplaySettings } from "next-app-kit-ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StationView } from "@/client/types";
import { configure } from "@/app/sessions/actions";
import { CleanUp } from "@/app/sessions/CleanUp";
import { SessionPart } from "@/app/sessions/StationSettings";
import { copyFor } from "@/components/copy";
import type { SessionsCopy } from "@/app/sessions/copy";
import { hub } from "./fake-hub";

const T = copyFor("en").sessions;
const DE = copyFor("de").sessions;
const noop = () => {};
const PROJECTS = "/home/you/projects";
const YOU = "/home/you";

const HOST = {
  hostname: "box",
  os: "Linux",
  version: "0.20.0",
  startDir: PROJECTS,
  doneAfterMinutes: 10,
  allowBypass: false,
  allowSlashCommands: true,
  defaultMode: "auto",
  limits: { allowSlashCommands: true, allowBypass: false, roots: [YOU], workingCopies: "clean" },
  runner: "acp",
  runnerReason: "",
  roots: [PROJECTS],
  stopIdleAfterMinutes: 0,
  defaultRemoteControl: true,
  connectors: [],
  plugins: [],
  claudeUsage: null,
  load: null,
  workingCopies: "keep",
  agents: [
    { id: "claude-code", name: "Claude Code", model: null, modes: [], defaultMode: "auto", remoteControl: true, connectors: true, wait: null, room: null },
  ],
} satisfies NonNullable<StationView["host"]>;

/** An older station, which never reported working copies. */
const OLDER_HOST = (({ workingCopies, ...rest }) => rest)(HOST);

const station = (more: Partial<StationView> = {}) =>
  ({
    id: "s1",
    name: "box",
    boundary: "connected",
    online: true,
    machine: null,
    install: { startDir: null, claudeCommand: null, claudeConfigDir: null },
    host: HOST,
    ...more,
  }) as StationView;

/** The session settings part of a station whose host carries `host`, with apostrophes as written. */
const part = (host: NonNullable<StationView["host"]>, t: SessionsCopy = T) =>
  renderToStaticMarkup(createElement(SessionPart, { station: station({ host }), say: noop, t })).replaceAll("&#x27;", "'");

/** The station's page, in the given copy. */
const page = (s: StationView, t: SessionsCopy = T) =>
  renderToStaticMarkup(
    createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" } } as never, createElement(CleanUp as never, { s, t })),
  );

/** A station whose clean-up report says what `more` says. */
const cleaned = (more: Partial<NonNullable<StationView["cleanUp"]>> = {}) => station({ cleanUp: { kept: [], last: null, ...more } });

const LAST = { at: "2026-12-26T10:00:00.000Z", freedBytes: 12_400_000 };
const FIELD = 'name="workingCopies"';
const WEB_PATH = "/home/you/projects/spanwire/web";

afterEach(() => vi.unstubAllGlobals());

describe("the working copies setting (#68)", () => {
  it("offers keep or clean where the station reports it, with the station's own value chosen", () => {
    const html = part(HOST);
    expect(html).toContain(T.workingCopiesLabel);
    expect(html).toContain(FIELD);
    expect(html).toContain(`>${T.workingCopiesKeep}<`);
    expect(html).toContain(`>${T.workingCopiesClean}<`);
    expect(html).toMatch(/value="keep" selected=""/);
    expect(html).not.toContain('value="clean" disabled=""');
    expect(html).not.toContain(T.workingCopiesOff);
    expect(html).not.toContain(T.workingCopiesKeepOnly);
  });

  it("shows nothing where the station never reported it", () => {
    const html = part(OLDER_HOST);
    expect(html).not.toContain(T.workingCopiesLabel);
    expect(html).not.toContain(FIELD);
  });

  it("says the machine turned clearing up off instead of offering the choice", () => {
    const html = part({ ...HOST, limits: { ...HOST.limits, workingCopies: "off" } });
    expect(html).toContain(T.workingCopiesOff);
    expect(html).not.toContain(FIELD);
    expect(html).not.toContain(T.workingCopiesKeep);
  });

  it("refuses cleaning where the machine's own configuration allows only keeping", () => {
    const html = part({ ...HOST, limits: { ...HOST.limits, workingCopies: "keep" } });
    expect(html).toContain(T.workingCopiesKeepOnly);
    expect(html).toContain(`>${T.workingCopiesKeep}<`);
    expect(html).toContain('value="clean" disabled=""');
  });

  it("sends the choice with the other settings, and leaves it out for a station that doesn't report it", async () => {
    const asked = hub([200, { station: { name: "box" } }], [200, { station: { name: "box" } }]);
    const base = { stationId: "st1", allowSlashCommands: true, allowBypass: false, defaultMode: "default", roots: [], defaultRemoteControl: true };
    await configure({ ...base, workingCopies: "clean" });
    await configure(base);
    expect(asked).toEqual([
      [
        "PATCH",
        "/api/v1/stations/st1/settings",
        { allowSlashCommands: true, allowBypass: false, defaultMode: "default", defaultRemoteControl: true, workingCopies: "clean" },
      ],
      ["PATCH", "/api/v1/stations/st1/settings", { allowSlashCommands: true, allowBypass: false, defaultMode: "default", defaultRemoteControl: true }],
    ]);
  });

  it("shows the hub's sentence when the station refuses the choice", async () => {
    hub([400, { error: "this machine allows only keeping working copies" }]);
    const r = await configure({
      stationId: "st1",
      allowSlashCommands: true,
      allowBypass: false,
      defaultMode: "default",
      roots: [],
      defaultRemoteControl: true,
      workingCopies: "clean",
    });
    expect(r).toEqual({ ok: false, error: expect.stringContaining("this machine allows only keeping working copies") as string });
  });
});

describe("the last clean-up on the station's page (#68)", () => {
  it("shows nothing where the station reports no clean-up", () => {
    expect(page(station())).toBe("");
  });

  it("says nothing went yet where no clean-up has run", () => {
    const out = page(cleaned());
    expect(out).toContain(T.cleanUpTitle);
    expect(out).toContain(T.cleanUpNothingYet);
    expect(out).not.toContain(T.cleanUpRemoved);
    expect(out).not.toContain(T.cleanUpKept);
  });

  it("says when it ran and what it freed, and lists what it removed by the path's last two parts", () => {
    const out = page(
      cleaned({
        last: {
          ...LAST,
          removed: [
            { path: WEB_PATH, what: "copy", bytes: 12_000_000 },
            { path: "/srv/web/dist", what: "build_output", bytes: 400_000 },
          ],
        },
      }),
    );
    expect(out).toMatch(/The last clean-up ran .+ and freed 12\.4 MB/);
    expect(out).toContain(T.cleanUpRemoved);
    expect(out).toContain("Working copy");
    expect(out).toContain("spanwire/web");
    expect(out).toContain(`title="${WEB_PATH}"`);
    expect(out).toContain("12 MB");
    expect(out).toContain("Build output");
    expect(out).toContain("web/dist");
    expect(out).toContain("400 KB");
  });

  it("lists the copies that stayed, each with the word for why and the station's reason", () => {
    const out = page(cleaned({ kept: [{ path: WEB_PATH, why: "uncommitted", reason: "three files are not committed" }] }));
    expect(out).toContain(T.cleanUpKept);
    expect(out).toContain(T.cleanUpWhy.uncommitted);
    expect(out).toContain("three files are not committed");
    expect(out).toContain(`title="${WEB_PATH}"`);
  });

  it("has the words in German too", () => {
    const out = page(
      cleaned({
        last: { ...LAST, removed: [{ path: WEB_PATH, what: "copy", bytes: 12_000_000 }] },
        kept: [{ path: "/srv/web", why: "unpushed", reason: "one commit is on no remote" }],
      }),
      DE,
    );
    expect(out).toContain(DE.cleanUpTitle);
    expect(out).toContain("Arbeitskopie");
    expect(out).toContain(DE.cleanUpWhy.unpushed);
    expect(out).toContain("one commit is on no remote");
  });

  it("has a word for every why code in both languages", () => {
    const codes = Object.keys(T.cleanUpWhy) as (keyof SessionsCopy["cleanUpWhy"])[];
    expect(codes).toHaveLength(14);
    expect(Object.keys(DE.cleanUpWhy).sort()).toEqual([...codes].sort());
    for (const code of codes) {
      expect(T.cleanUpWhy[code].length).toBeGreaterThan(0);
      expect(DE.cleanUpWhy[code].length).toBeGreaterThan(0);
    }
  });
});
