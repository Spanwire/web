// Stations that name the same machine stand together in the Stations table (#484): a heading row with the machine's name, how many of its
// stations are online and how many sessions need the person; the stations under it indented, their names cut to what the machine's name
// doesn't already say with the whole name for a screen reader; a machine with one shown station stays a plain row with its whole name.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SessionView, StationView } from "@/client/types";
import { copyFor } from "@/components/copy";
import { NEVER_ASKED } from "./update-fixture";

vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/sessions", useSearchParams: () => new URLSearchParams() };
});

const { StationsTable } = await import("@/app/sessions/StationsTable");

const T = copyFor("en").sessions;
const noop = () => {};
const station = (id: string, name: string, more: Partial<StationView> = {}) =>
  ({
    id,
    name,
    boundary: "connected",
    online: true,
    machine: null,
    update: null,
    selfUpdate: NEVER_ASKED,
    install: { startDir: null, claudeCommand: null, claudeConfigDir: null },
    ...more,
  }) as StationView;

const html = (stations: StationView[], sessions: SessionView[] = []) =>
  renderToStaticMarkup(
    createElement(StationsTable, {
      stations,
      doors: null,
      sessions,
      now: Date.UTC(2026, 0, 1),
      t: T,
      onReissue: noop,
      onRevoke: noop,
      onSettings: noop,
      onRefresh: noop,
      onStartHere: noop,
    }),
  );

describe("the stations table grouped by machine", () => {
  it("stands a machine's stations together under one heading with its name, how many are online and how many sessions need the person", () => {
    const out = html(
      [
        station("s1", "Studio One", { machine: "Studio" }),
        station("s2", "Studio Two", { machine: "Studio", online: false }),
        station("s3", "Laptop", { machine: "Laptop" }),
        station("s4", "Tablet"),
      ],
      [{ stationId: "s1", state: "needs_you" } as SessionView],
    );
    // One heading for the machine with two stations; the machines with one shown station stay plain rows, and so does the one without.
    expect(out.match(/data-testid="machine-heading"/g)).toHaveLength(1);
    expect(out).toContain('scope="colgroup" colSpan="6"');
    expect(out).toContain(">Studio</span>");
    expect(out).toContain("1 of 2 online");
    expect(out).toContain("1 session needs you");
    // Under the heading the names are cut to what the machine's name doesn't say, with the whole name for a screen reader.
    expect(out).toMatch(/<a[^>]*aria-label="Studio One"[^>]*>One<\/a>/);
    expect(out).toMatch(/<a[^>]*aria-label="Studio Two"[^>]*>Two<\/a>/);
    // Everywhere else the whole name stays, and the grouped rows stand a little indented.
    expect(out).toMatch(/<a[^>]*>Laptop<\/a>/);
    expect(out).not.toContain('aria-label="Laptop"');
    expect(out).toMatch(/<a[^>]*>Tablet<\/a>/);
    expect(out).toContain("pl-8");
  });
});
