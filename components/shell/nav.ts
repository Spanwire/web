/**
 * The places a page belongs to (ADR 0059, issues #206 and #235): the side bar marks Tasks (#453), Stations, Agents and Workspaces (the overview counts as
 * Workspaces); Messages is reached through its chats. What is about the person (Account, Tokens) is in the account menu.
 */
export type NavKey = "overview" | "agents" | "messages" | "stations" | "workspaces" | "tasks";

/** The account menu's pages about the person, in order. */
export const YOU = [
  { key: "account", href: "/account" },
  { key: "tokens", href: "/tokens" },
  { key: "organizations", href: "/organizations" },
] as const;

/** Where a page stands in the shell: its area, and the breadcrumb after the organization (a workspace or the page's name). */
export type Place = {
  nav?: NavKey;
  org?: { name: string; href: string };
  here: string;
  /** What the page shows, so the side bar marks it. */
  workspaceId?: string;
  stationId?: string;
  sessionId?: string;
  agentId?: string;
};
