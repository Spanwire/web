// Whether the hub has tasks (#453): a hub from before Spanwire ADR 0090 answers 404 on /api/v1/tasks, and then the side bar shows no Tasks
// and nothing else changes. Only a 404 says no; any other failure (offline, a 500, signed out) says nothing, and is asked again.
import { useEffect, useState } from "react";
import { call } from "@/client/hub";

let known: boolean | undefined;
let asking: Promise<boolean | null> | undefined;

/** Asks the hub whether it has tasks: true, false (it answered 404), or null when the answer said nothing; a yes or no is kept. */
export function hasTasks(): Promise<boolean | null> {
  if (known !== undefined) {
    return Promise.resolve(known);
  }
  asking ??= call("listTasks", { query: { limit: 1 } }).then(r => {
    asking = undefined;
    if (r.ok) {
      known = true;
    } else if (r.status === 404) {
      known = false;
    }
    return known ?? null;
  });
  return asking;
}

/** Forgets the answer, for tests. */
export function forgetTasks() {
  known = undefined;
  asking = undefined;
}

/** How often a page asks again after an answer that said nothing. */
export const ASK_AGAIN_MS = 10_000;

/**
 * Asks with `ask` and hands each answer to `got`; an answer that said nothing (null) is asked again every ASK_AGAIN_MS until one does.
 * Returns what stops it, for an effect's cleanup.
 */
export function askUntilKnown<T>(ask: () => Promise<T | null>, got: (x: T | null) => void): () => void {
  let live = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const once = () => {
    ask().then(x => {
      if (!live) {
        return;
      }
      got(x);
      if (x === null) {
        timer = setTimeout(once, ASK_AGAIN_MS);
      }
    });
  };
  once();
  return () => {
    live = false;
    clearTimeout(timer);
  };
}

/** Whether the hub has tasks: undefined while asked, null after an answer that said nothing (asked again every 10 seconds). */
export function useTasksKnown(): boolean | null | undefined {
  const [has, setHas] = useState<boolean | null | undefined>(known);
  useEffect(() => askUntilKnown(hasTasks, setHas), []);
  return has;
}

/** Whether the side bar shows Tasks: only once the hub said it has them. */
export const useHasTasks = (): boolean => useTasksKnown() === true;
