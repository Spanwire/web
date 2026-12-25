// Whether the hub has tasks (#453): a hub from before Spanwire ADR 0090 answers 404 on /api/v1/tasks, and then the side bar shows no Tasks
// and nothing else changes. Asked once per page load; a failure that says nothing (offline, signed out) is asked again on the next page.
import { useEffect, useState } from "react";
import { call } from "@/client/hub";

let known: boolean | undefined;
let asking: Promise<boolean> | undefined;

/** Asks the hub once whether it has tasks. */
export function hasTasks(): Promise<boolean> {
  if (known !== undefined) {
    return Promise.resolve(known);
  }
  asking ??= call("listTasks", { query: { limit: 1 } }).then(r => {
    asking = undefined;
    if (r.ok || r.status === 404) {
      known = r.ok;
    }
    return r.ok;
  });
  return asking;
}

/** Forgets the answer, for tests. */
export function forgetTasks() {
  known = undefined;
  asking = undefined;
}

/** Whether the hub has tasks; false until it said so. */
export function useHasTasks(): boolean {
  const [has, setHas] = useState(known ?? false);
  useEffect(() => {
    let live = true;
    void hasTasks().then(x => live && setHas(x));
    return () => {
      live = false;
    };
  }, []);
  return has;
}
