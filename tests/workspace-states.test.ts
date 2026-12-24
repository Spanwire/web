// A message's three states on the workspace page (#409): waiting until it reaches the agent, delivered when a wake carried it whole into
// the agent's session, read when the agent asked for it. The log says each in words, the figures and the agent's details count the
// waiting apart from the delivered.
import { DisplaySettings } from "next-app-kit-ui";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GridAgent, GridMessage, WorkspaceGrid } from "@/client/types";
import { copyFor } from "@/components/copy";
import { FORMAT } from "@/components/dates";
import { Inspector, type InspectorProps } from "@/components/grid/Inspector";
import { MessageLog, logRows } from "@/components/grid/MessageLog";
import { KeyFigures, logCopy } from "@/components/grid/WorkspaceParts";
import { AgentsTable } from "@/components/grid/WorkspaceTables";
import { MessagesTable } from "@/app/messages/MessageParts";
import type { Found } from "@/client/types";

const COPY = copyFor("en");
const T = COPY.grid;
const AT = "2026-12-24T10:00:00.000Z";
const message = (id: string, state: GridMessage["state"]): GridMessage => ({
  id,
  fromId: "a",
  from: "alpha",
  toId: "b",
  to: "beta",
  text: `m ${id}`,
  createdAt: AT,
  state,
});
/** Rendered as a page renders it, with the display settings around it. */
const html = (el: ReactElement) =>
  renderToStaticMarkup(
    createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" }, format: FORMAT } as Parameters<typeof DisplaySettings>[0], el),
  );
/** Actions the inspector is given and these tests never call. */
const none = async () => null;
const ACTIONS = { send: none, rotate: none, revoke: none } as unknown as InspectorProps["actions"];
const BETA: GridAgent = {
  id: "b",
  name: "beta",
  kind: "agent",
  person: "ana",
  mine: true,
  status: "live",
  lastSeenAt: AT,
  waiting: 1,
  delivered: 2,
  otherCompany: false,
  activity: [],
};

describe("a message's state on the workspace page (#409)", () => {
  it("says in the log whether each message waits, was delivered or was read", () => {
    const rows = logRows([message("1", "waiting"), message("2", "delivered"), message("3", "read")], null);
    const log = html(createElement(MessageLog, { rows, fresh: new Set<string>(), reduce: true, t: logCopy(T) }));
    const states = [...log.matchAll(/data-variant="(\w+)"[^>]*>(?:<[^>]+>)*([a-z]+)</g)].map(m => [m[1], m[2]]);
    expect(states).toEqual([
      ["warning", "waiting"],
      ["success", "delivered"],
      ["neutral", "read"],
    ]);
  });

  it("counts the waiting apart from the delivered, in the figures and in the agent's details", () => {
    const grid = { waiting: 1, delivered: 2, lastMinute: 0, rejectedLastDay: null } as unknown as WorkspaceGrid;
    const figures = html(createElement(KeyFigures, { grid, liveCount: 1, agentCount: 2, stations: { online: 0, total: 0 }, t: T }));
    expect(figures).toMatch(/<dt[^>]*>waiting<\/dt><dd[^>]*>1</);
    expect(figures).toMatch(/<dt[^>]*>delivered<\/dt><dd[^>]*>2</);
    const details = html(
      createElement(Inspector, { agent: BETA, workspace: "Ops", workspaceId: "w1", org: "ana", own: null, actions: ACTIONS, activityMinutes: 30, t: T }),
    );
    expect(details).toContain("1 waiting");
    expect(details).toContain("2 delivered");
  });

  it("lists each agent's waiting apart from its delivered in the Agents table", () => {
    const table = html(createElement(AgentsTable, { agents: [BETA], selected: null, onSelect: () => {}, t: T }));
    expect(table).toMatch(/<th[^>]*>Waiting<\/th><th[^>]*>Delivered<\/th>/);
    expect(table).toMatch(/<td[^>]*text-warning[^>]*>1<\/td><td[^>]*>2<\/td>/);
  });

  it("calls a read message read in the search results, and an unread one between agents waiting", () => {
    const found = (id: string, read: boolean): Found => ({
      id,
      workspace: "Ops",
      from: "alpha",
      from_person: "bo",
      to: "beta",
      to_person: "bo",
      text: `m ${id}`,
      metadata: null,
      created_at: AT,
      read,
    });
    const you = { handle: "ana", email: "ana@example.com" };
    const table = html(createElement(MessagesTable, { messages: [found("1", true), found("2", false)], you, stamp: () => "10:00", t: COPY }));
    const states = [...table.matchAll(/data-variant="(\w+)"[^>]*>(?:<[^>]+>)*([a-z]+)</g)].map(m => [m[1], m[2]]);
    expect(states).toEqual([
      ["neutral", "read"],
      ["warning", "waiting"],
    ]);
  });
});
