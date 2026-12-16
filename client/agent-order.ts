// How Your agents can be ordered and narrowed (#287), and how an agent stands by its last call: the hub orders them, the page counts and
// narrows them by the same rules as the hub's backend/domain/agent-order.ts and grid.ts (#316).
import type { ListMyAgentsQuery } from "./hub-types";

/** How Your agents can be ordered. */
export const AGENT_SORTS = ["recent", "name", "created"] as const satisfies readonly NonNullable<ListMyAgentsQuery["sort"]>[];
/** One of AGENT_SORTS. */
export type AgentSort = (typeof AGENT_SORTS)[number];
/** Which of Your agents can be shown. */
export const AGENT_SHOWS = ["all", "live", "unplaced", "tokenless"] as const satisfies readonly NonNullable<ListMyAgentsQuery["show"]>[];
/** One of AGENT_SHOWS. */
export type AgentShow = (typeof AGENT_SHOWS)[number];

/** How long after its last call an agent still counts as live (backend IDLE_MINUTES). */
export const IDLE_MINUTES = 5;

/** An agent's status from its last call: live within IDLE_MINUTES, idle after that, offline if never seen. */
export function statusOf(lastSeenAt: string | null, now = Date.now()): "live" | "idle" | "offline" {
  if (!lastSeenAt) {
    return "offline";
  }
  return now - Date.parse(lastSeenAt) <= IDLE_MINUTES * 60_000 ? "live" : "idle";
}

/** What narrowing looks at in an agent. */
type Narrowable = { lastSeenAt: string | null; token: unknown; workspaces: unknown[]; session: unknown };

/** Whether the agent is among those `show` keeps: live ones, those in no workspace, those without a token of their own and no session. */
export function shows(a: Narrowable, show: AgentShow, now = Date.now()): boolean {
  if (show === "live") {
    return statusOf(a.lastSeenAt, now) === "live";
  }
  if (show === "unplaced") {
    return a.workspaces.length === 0;
  }
  if (show === "tokenless") {
    return !a.token && !a.session;
  }
  return true;
}
