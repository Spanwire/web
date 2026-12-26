// A station's settings in one dialog (#301): Session settings, live, with the allowed folders and a warning while the default folder is
// outside them; Station settings, for the next install command, with a note while the station runs with another default folder. And the
// start form's Folder, which offers the default and the allowed folders and marks one outside them before Start.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StationView } from "@/client/types";
import { FolderField } from "@/app/sessions/FolderField";
import { folderChoices, insideAllowed, linesOf, waitsForReinstall } from "@/app/sessions/folders";
import { StationPart } from "@/app/sessions/StationPart";
import { SessionPart, sessionSettingsAbsent } from "@/app/sessions/StationSettings";
import { copyFor } from "@/components/copy";

const T = copyFor("en").sessions;
const INVALID = 'aria-invalid="true"';
const PROJECTS = "/home/you/projects";
const WORK = "/home/you/work";
const YOU = "/home/you";
const NOT_INSIDE = "is not inside an allowed folder";
const HOST = {
  hostname: "box",
  os: "Linux",
  version: "0.20.0",
  startDir: PROJECTS,
  doneAfterMinutes: 10,
  allowBypass: false,
  allowSlashCommands: true,
  defaultMode: "auto",
  limits: { allowSlashCommands: true, allowBypass: false, roots: [YOU] },
  runner: "acp",
  runnerReason: "",
  roots: [PROJECTS, WORK],
  stopIdleAfterMinutes: 0,
  defaultRemoteControl: true,
  connectors: [],
  plugins: [],
  claudeUsage: null,
  load: null,
  agents: [
    { id: "claude-code", name: "Claude Code", model: null, modes: [], defaultMode: "auto", remoteControl: true, connectors: true, wait: null, room: null },
  ],
} satisfies NonNullable<StationView["host"]>;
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
const noop = () => {};

describe("a station's folders", () => {
  it("judges an absolute folder by the allowed ones, and leaves ~ and relative paths to the station", () => {
    const allowed = ["/home/you/projects/", "/srv"];
    expect(insideAllowed(PROJECTS, allowed)).toBe(true);
    expect(insideAllowed("/home/you/projects/spanwire/", allowed)).toBe(true);
    expect(insideAllowed("/home/you/projects-old", allowed)).toBe(false);
    expect(insideAllowed("/etc", allowed)).toBe(false);
    expect(insideAllowed("~/elsewhere", allowed)).toBe(true);
    expect(insideAllowed("/anything", [])).toBe(true);
    expect(insideAllowed("/anything", ["/"])).toBe(true);
  });

  it("offers the default folder first, then the allowed ones, each once", () => {
    expect(folderChoices({ startDir: "/home/you/work/", roots: [PROJECTS, WORK] })).toEqual([WORK, PROJECTS]);
    expect(folderChoices(null)).toEqual([]);
  });

  it("says a default folder waits for a reinstall only when the install command gives another one than the station runs with", () => {
    expect(waitsForReinstall("/srv/e2e", YOU)).toBe(true);
    expect(waitsForReinstall("/srv/e2e/", "/srv/e2e")).toBe(false);
    expect(waitsForReinstall(null, YOU)).toBe(false);
    expect(waitsForReinstall("/srv/e2e", undefined)).toBe(false);
  });

  it("reads the allowed folders one per line, without blank lines", () => {
    expect(linesOf(" /a \n\n/b\n")).toEqual(["/a", "/b"]);
  });
});

describe("the settings dialog's parts", () => {
  it("says why the session settings can't be changed: presence-only, or offline", () => {
    expect(sessionSettingsAbsent(station({ boundary: "presence" }), T)).toContain("keeps its sessions on its machine");
    expect(sessionSettingsAbsent(station({ online: false }), T)).toContain("box is offline");
    expect(sessionSettingsAbsent(station(), T)).toBeNull();
  });

  it("draws the session settings with the allowed folders, and warns while the default folder is outside them", () => {
    const inside = renderToStaticMarkup(createElement(SessionPart, { station: station(), say: noop, t: T }));
    expect(inside).toContain(T.sessionSettings);
    expect(inside).toContain(T.rootsLabel);
    expect(inside).toContain(T.sessionSettingsSave);
    expect(inside).not.toContain(NOT_INSIDE);
    // The Remote Control default for new sessions (#293), ticked as the station reports it.
    expect(inside).toMatch(/<input type="checkbox" name="remote-control" checked=""\/>Start new sessions on claude.ai too \(Remote Control\)/);
    const outside = renderToStaticMarkup(createElement(SessionPart, { station: station({ host: { ...HOST, startDir: YOU } }), say: noop, t: T }));
    expect(outside).toContain("The default folder /home/you is not inside an allowed folder");
    const offline = renderToStaticMarkup(createElement(SessionPart, { station: station({ online: false }), say: noop, t: T }));
    expect(offline).not.toContain("<form");
  });

  it("draws the station settings with the default folder, the reinstall note, and the station's folder while it differs", () => {
    const props = { stations: [], setData: noop, onReissue: noop, say: noop, t: T };
    const same = renderToStaticMarkup(createElement(StationPart, { station: station(), ...props }));
    expect(same).toContain(T.stationSettings);
    expect(same).toContain(T.startDir);
    expect(same).toContain(T.stationSettingsReinstall);
    expect(same).toContain(T.newInstallCommand);
    expect(same).not.toContain("runs-with");
    const differs = station({ install: { startDir: "/srv/e2e", claudeCommand: null, claudeConfigDir: null } });
    expect(renderToStaticMarkup(createElement(StationPart, { station: differs, ...props }))).toContain(
      "It runs with /home/you/projects as its default folder until it is reinstalled.",
    );
  });
});

describe("the start form's Folder", () => {
  const field = (folder: string, host: Parameters<typeof FolderField>[0]["host"] = HOST) =>
    renderToStaticMarkup(createElement(FolderField, { drive: { driven: true, mode: "", folder, remoteControl: false }, setDrive: noop, host, t: T }));

  it("offers the default folder and the allowed ones, and says which are allowed", () => {
    const html = field("");
    expect(html).toContain('placeholder="The default folder, /home/you/projects"');
    expect(html).toMatch(/<option value="\/home\/you\/projects"><\/option><option value="\/home\/you\/work"><\/option>/);
    expect(html).toContain("Allowed: /home/you/projects, /home/you/work, and any folder inside them.");
    expect(html).not.toContain(INVALID);
  });

  it("takes a folder inside an allowed one, and marks one outside them", () => {
    expect(field("/home/you/work/spanwire")).not.toContain(INVALID);
    const outside = field("/etc");
    expect(outside).toContain(INVALID);
    expect(outside).toContain("/etc is not inside an allowed folder");
  });

  it("asks nothing of a door, which says no folders", () => {
    const html = field("/etc", { allowBypass: false, defaultMode: "auto" });
    expect(html).toContain(`placeholder="${T.folderPlaceholderNone.replace("'", "&#x27;")}"`);
    expect(html).not.toContain(INVALID);
  });
});
