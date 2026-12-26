// A notification in the reader's language (ADR 0053), for the bell, the toasts and the full page: the sentence of its kind with its
// station, session and agent filled in, and whether its detail (the failure in its own words) goes below the sentence.
import type { Notification } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";

/** The notification center's strings: plain strings only, so a client component gets them as they are. */
export type NotificationsCopy = Copy["notifications"];

/** `nameless`: the sentence for a session that isn't named, one on a presence-only station (ADR 0065). */
type KindCopy = { label: string; done?: string; failed?: string; event?: string; nameless?: string };

/** The kind's strings; a kind this copy doesn't know yet gets its own name. */
const kindOf = (t: NotificationsCopy, kind: string): KindCopy => (t.kinds as Record<string, KindCopy>)[kind] ?? { label: kind, done: kind };

/** The sentence of a kind for its tone, unfilled; the nameless one when the session has no name, if the kind has one. */
function template(t: NotificationsCopy, n: Pick<Notification, "kind" | "tone"> & { session?: Notification["session"] }): string {
  const k = kindOf(t, n.kind);
  const named = (n.tone === "failed" ? k.failed : (k.done ?? k.event)) ?? k.label;
  return n.session === null && k.nameless ? k.nameless : named;
}

/** The notification's sentence in the reader's language. */
export function headline(t: NotificationsCopy, n: Pick<Notification, "kind" | "tone" | "station" | "session" | "agent" | "detail">): string {
  return fill(template(t, n), {
    station: n.station?.name ?? t.someone.station,
    session: n.session?.label || n.session?.name || n.session?.id || t.someone.session,
    agent: n.agent?.name ?? t.someone.agent,
    detail: n.detail ?? "",
  });
}

/** What an agent may do now, from the hub's "start: true, read: own, answer: off, stop: off" (Spanwire #289); the hub's text when it reads otherwise. */
function grantsText(t: NotificationsCopy, detail: string): string {
  const words = t.grants;
  const on: string[] = [];
  for (const part of detail.split(", ")) {
    const [, name, to] = /^(start|read|answer|stop): (true|false|off|own|all)$/.exec(part) ?? [];
    if (!name || !to) {
      return detail;
    }
    if (to === "true") {
      on.push(words[name as "start"]);
    } else if (to === "own" || to === "all") {
      on.push(`${words[name as "start"]} (${words[to]})`);
    }
  }
  return on.length ? on.join(" · ") : words.nothing;
}

/** The detail shown below the sentence, unless the sentence names it already. */
export function detailBelow(t: NotificationsCopy, n: Pick<Notification, "kind" | "tone" | "detail">): string | null {
  if (!n.detail || template(t, n).includes("{detail}")) {
    return null;
  }
  return n.kind === "agent.grants" ? grantsText(t, n.detail) : n.detail;
}

/** A kind's name, for the filter. */
export const kindLabel = (t: NotificationsCopy, kind: string) => kindOf(t, kind).label;
