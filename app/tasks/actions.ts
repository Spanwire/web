// The task pages' calls (#453, Spanwire ADR 0090): each one call to the hub as the person signed in, a refusal in the page's language.
import { call } from "@/client/hub";
import type { Event, TaskWhole } from "@/client/types";
import { fill } from "@/components/fill";
import { done, given } from "../sessions/run-as";
import type { TasksCopy } from "./board";

/** Adds a task to a workspace: its text, and the station and the agent only when one was chosen (else any that fits). */
export async function postTask(input: { text: string; workspace: string; station: string; agent: string }) {
  const body = given({ text: input.text, workspace: input.workspace, station: input.station, coding_agent: input.agent });
  return done(call("postTask", { body: { ...body, text: input.text } }));
}

/** Cancels a task; the hub stops the session it started for it. */
export async function cancelTask(id: string) {
  return done(call("cancelTask", { params: { task: id } }));
}

/** Hands a task back, open again: only while `claim` is still its claim, so a page that is behind can't free a newer one. */
export async function handBack(id: string, claim: number) {
  return done(call("releaseTask", { params: { task: id }, body: { claim } }));
}

/** A task whole; null when there is none the person may see. */
export async function readTask(id: string): Promise<TaskWhole | null> {
  const r = await call("getTask", { params: { task: id } });
  return r.ok ? (r.value as TaskWhole) : null;
}

/** What happened to a task: its workspace's task activity, the newest 200 entries, this task's oldest first. */
export async function historyOf(workspaceId: string, taskId: string): Promise<Event[]> {
  const r = await call("listEvents", { params: { workspaceId }, query: { category: "tasks", limit: 200 } });
  return r.ok ? r.value.events.filter(e => e.data.task === taskId).reverse() : [];
}

/** One entry of a task's activity in words: who did what; a kind this page doesn't know yet by its name. */
export function eventText(e: Pick<Event, "type" | "data">, t: TasksCopy): string {
  const template = t.events[e.type];
  if (!template) {
    return e.type;
  }
  const word = (key: string) => (typeof e.data[key] === "string" ? (e.data[key] as string) : t.someone);
  return fill(template, { by: word("by"), holder: word("holder"), why: word("why") });
}

/** A station's setting for tasks: on, only when no other station is available (last), or off; and how many at once. */
export async function saveTaskSetting(stationId: string, tasks: "on" | "last" | "off", tasksAtOnce: number) {
  return done(call("editStation", { params: { station: stationId }, body: { tasks, tasksAtOnce } }));
}
