// A task as the board and the pages get it (#453), for the tests.
import type { Task } from "@/client/types";

/** Eight in the morning, when the test task was posted. */
export const EIGHT = "2026-12-25T08:00:00Z";

/** A task as the board gets it, open and posted at eight, with `more` over it. */
export function task(more: Partial<Task> = {}): Task {
  return {
    id: "t1",
    workspace: { id: "w1", name: "Home" },
    text: "Fix the link",
    text_cut: false,
    needs: { coding_agent: null, os: null, station: null },
    state: "open",
    poster: { name: "marcel", person: "marcel" },
    holder: null,
    claim: 0,
    lost_claims: 0,
    tries: 0,
    result: null,
    result_cut: false,
    waiting: null,
    created_at: EIGHT,
    claimed_at: null,
    finished_at: null,
    path: "/tasks/t1",
    stalled_at: null,
    finished_by: null,
    issue: null,
    ...more,
  };
}
