// Archiving stopped sessions (#337): the table's filter keeps archived sessions out of all and every state and lists them under Archived,
// Archive is offered for a stopped session only, and archiving several says how it went.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { archivedWordsOf } from "@/app/sessions/[station]/[session]/DrivenSessionView";
import { ArchivedBanner } from "@/app/sessions/[station]/[session]/SessionPage";
import { actionsOf, countsOf, shownOf } from "@/app/sessions/session-text";
import { archiveEach, archiveMany, archiveNote } from "@/app/sessions/useArchive";
import type { DrivenView, SessionView, StationView } from "@/client/types";
import { DE } from "@/components/copy/de";
import { EN } from "@/components/copy/en";
import { hub } from "./fake-hub";

const T = EN.sessions;

/** A session with just the fields the filter and archiving use. */
function session(name: string, over: Partial<SessionView> = {}): SessionView {
  return {
    name,
    sessionId: `id-${name}`,
    stationId: "box",
    station: "box",
    state: "stopped",
    stopped: true,
    archived: false,
    status: "stopped",
    reportedState: "done",
    title: null,
    firstRequest: null,
    agent: null,
    clones: [],
    ...over,
  } as SessionView;
}

const RUNNING = session("running", { state: "working", stopped: false, status: "busy", reportedState: "working" });
const STOPPED = session("stopped");
const ARCHIVED = session("archived", { archived: true });

describe("the Archived filter", () => {
  it("counts archived sessions apart from their state", () => {
    const counts = countsOf([RUNNING, STOPPED, ARCHIVED]);
    expect(counts.working).toBe(1);
    expect(counts.stopped).toBe(1);
    expect(counts.archived).toBe(1);
  });

  it("leaves archived sessions out of all and their state, and shows only them under Archived, search included", () => {
    const all = [RUNNING, STOPPED, ARCHIVED];
    expect(shownOf(all, "all", "", false)).toEqual([RUNNING, STOPPED]);
    expect(shownOf(all, "stopped", "", false)).toEqual([STOPPED]);
    expect(shownOf(all, "archived", "", false)).toEqual([ARCHIVED]);
    expect(shownOf(all, "archived", "arch", false)).toEqual([ARCHIVED]);
    expect(shownOf(all, "archived", "nothing", false)).toEqual([]);
  });
});

describe("archiving", () => {
  it("is offered for a stopped session that isn't archived yet", () => {
    expect(actionsOf(STOPPED).archive).toBe(true);
    expect(actionsOf(RUNNING).archive).toBe(false);
    expect(actionsOf(ARCHIVED).archive).toBe(false);
  });

  it("archives each session once and says how it went: one by name, more by count, failures named", async () => {
    const asked: string[] = [];
    const one = await archiveEach([STOPPED], async x => (asked.push(x.sessionId), { ok: true }), T);
    expect(one).toEqual({ ok: true, text: "Archived stopped; write to it or resume it, and it is back." });
    const many = await archiveEach([STOPPED, ARCHIVED, RUNNING], async x => (x === RUNNING ? { ok: false, error: "station offline" } : { ok: true }), T);
    expect(many).toEqual({ ok: false, text: "Archived 2 sessions; write to one or resume it, and it is back. That didn't work: running: station offline" });
    expect(asked).toEqual(["id-stopped"]);
  });

  it("says the working copies go too where the station cleans up (#68), and not for Back to Stopped", async () => {
    const one = await archiveEach([STOPPED], async () => ({ ok: true }), T, true);
    expect(one.text).toBe(`Archived stopped; write to it or resume it, and it is back. ${T.archivedCleared}`);
    const many = await archiveEach([STOPPED, ARCHIVED], async () => ({ ok: true }), T, true);
    expect(many.text).toContain(T.archivedCleared);
    expect(archiveNote({ ok: true }, ARCHIVED, true, T, true)).not.toContain(T.archivedCleared);
    const plain = await archiveEach([STOPPED], async () => ({ ok: true }), T);
    expect(plain.text).not.toContain(T.archivedCleared);
    expect(DE.sessions.archivedCleared).toContain("Arbeitskopien");
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("archiving through the hub", () => {
  it("archives the selected sessions one by one, clears the selection and says how it went", async () => {
    const asked = hub([200, {}], [409, { error: "it runs again" }]);
    const said: [boolean, string][] = [];
    let cleared = false;
    await archiveMany(
      [STOPPED, ARCHIVED],
      T,
      () => (cleared = true),
      (ok, text) => said.push([ok, text]),
    );
    expect(asked.map(([method, url]) => `${method} ${url}`)).toEqual(["PUT /api/v1/sessions/id-stopped/archive", "PUT /api/v1/sessions/id-archived/archive"]);
    expect(cleared).toBe(true);
    expect(said).toHaveLength(1);
    expect(said[0]![0]).toBe(false);
    expect(said[0]![1]).toContain("archived");
  });

  it("says a row's Archive and Back to Stopped by name, and a refusal as it came", () => {
    expect(archiveNote({ ok: true }, STOPPED, false, T)).toContain("stopped");
    expect(archiveNote({ ok: true }, ARCHIVED, true, T)).toContain("archived");
    expect(archiveNote({ ok: false, error: "no such session" }, STOPPED, false, T)).toBe("no such session");
  });

  it("says the working copies go too when one of the stations cleans up (#68)", async () => {
    hub([200, {}]);
    const said: [boolean, string][] = [];
    await archiveMany(
      [STOPPED],
      T,
      () => {},
      (ok, text) => said.push([ok, text]),
      [{ id: "box", host: { workingCopies: "clean" } } as StationView],
    );
    expect(said).toHaveLength(1);
    expect(said[0]![1]).toContain(T.archivedCleared);
  });
});

describe("an archived session's page", () => {
  const words = archivedWordsOf(T, "fixer");
  const banner = (stationOnline: boolean) =>
    renderToStaticMarkup(createElement(ArchivedBanner, { session: { stationId: "box", sessionId: "s1", stationOnline } as DrivenView, words }));

  it("says the conversation is archived and offers Resume while its station is online", () => {
    expect(words).toEqual({ banner: T.archivedBanner, resume: T.resumeSession, resumed: expect.stringContaining("fixer") });
    const online = banner(true);
    expect(online).toContain('data-testid="archived"');
    expect(online).toContain(T.resumeSession);
    expect(online).not.toContain(`disabled=""`);
    expect(banner(false)).toContain(`disabled=""`);
  });
});
