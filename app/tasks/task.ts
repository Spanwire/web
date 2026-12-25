// A task's page hook (#453): the task whole and what happened to it, read again whenever a task of its workspace changes (/api/live/tasks)
// or the person cancelled, handed back or finished it here (#466); its holder's session live from /api/live/sessions.
import { useCallback, useEffect, useState } from "react";
import { follow } from "@/client/hub";
import type { Event, SessionsList, SessionView, TaskWhole } from "@/client/types";
import { cancelTask, finishTask, handBack, historyOf, readTask, type Outcome } from "./actions";
import type { TasksCopy } from "./board";
import { mayFinish, useWho } from "./who";

/** A task's page as read: the task (null when there is none the person may see) and what happened to it. */
type Read = { id: string; task: TaskWhole | null; history: Event[] };

/** Reads a task and what happened to it. */
async function load(id: string): Promise<Read> {
  const task = await readTask(id);
  return { id, task, history: task ? await historyOf(task.workspace.id, task.id) : [] };
}

/** The person's sessions, live. */
function useSessions() {
  const [sessions, setSessions] = useState<SessionView[]>([]);
  useEffect(() => {
    const show = (list: SessionsList) => {
      setSessions(list.sessions);
    };
    return follow("/api/live/sessions", { sessions: show });
  }, []);
  return sessions;
}

/** The task as read, and `again` to read it anew. */
function useRead(id: string) {
  const [read, setRead] = useState<Read | null>(null);
  const [tick, setTick] = useState(0);
  const again = useCallback(() => setTick(n => n + 1), []);
  useEffect(() => {
    let live = true;
    load(id).then(r => {
      if (live) {
        setRead(r);
      }
    });
    return () => {
      live = false;
    };
  }, [id, tick]);
  return { read, again };
}

/** The task, undefined while it is read, null when there is none the person may see. */
export function useTask(id: string, t: TasksCopy) {
  const { read, again } = useRead(id);
  const sessions = useSessions();
  const who = useWho();
  const task = read?.id === id ? read.task : undefined;
  const workspace = task?.workspace.id;
  useEffect(() => {
    if (!workspace) {
      return undefined;
    }
    return follow("/api/live/tasks", { tasks: again }, { workspace });
  }, [workspace, again]);
  const claim = task?.claim ?? 0;
  const cancel = useCallback(() => cancelTask(id).finally(again), [id, again]);
  const back = useCallback(() => handBack(id, claim).finally(again), [id, claim, again]);
  // Finished or refused, the page reads the task again: a 409 shows it as it is now.
  const finish = useCallback((outcome: Outcome, result: string) => finishTask({ id, claim, outcome, result }, t).finally(again), [id, claim, t, again]);
  const finishes = !!task && mayFinish(task, who);
  return { task, history: task ? (read?.history ?? []) : [], sessions, cancel, handBack: back, finish: finishes ? finish : undefined };
}
