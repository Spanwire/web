// Who may finish a task in its session's place (#466, Spanwire ADR 0093): whoever may cancel it, the poster's person or an admin of its
// workspace. The page asks the hub once who is signed in and where they are an admin; the hub decides anyway (403).
import { useEffect, useState } from "react";
import { call } from "@/client/hub";
import type { Task } from "@/client/types";

/** The person signed in: their handle, and the workspaces they are an admin of. */
export type Who = { handle: string; adminOf: string[] };

/** Who is signed in; null when the hub doesn't say. */
export async function readWho(): Promise<Who | null> {
  const [me, workspaces] = await Promise.all([call("whoami"), call("listWorkspaces")]);
  if (!me.ok) {
    return null;
  }
  const adminOf = workspaces.ok ? workspaces.value.workspaces.filter(w => w.role === "admin").map(w => w.id) : [];
  return { handle: me.value.handle, adminOf };
}

/** Whether `who` may finish (and cancel) the task: they posted it, or they are an admin of its workspace. */
export const mayFinish = (task: Pick<Task, "poster" | "workspace">, who: Who | null): boolean =>
  !!who && (task.poster?.person === who.handle || who.adminOf.includes(task.workspace.id));

/** Who is signed in, read once; null until known. */
export function useWho(): Who | null {
  const [who, setWho] = useState<Who | null>(null);
  useEffect(() => {
    let live = true;
    readWho().then(w => live && setWho(w));
    return () => {
      live = false;
    };
  }, []);
  return who;
}
