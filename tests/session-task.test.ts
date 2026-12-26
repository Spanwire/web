// The line about the task a session was started for (Spanwire #477), on the Sessions page's row and the session's page (app/sessions/
// session-text.ts): who posted it, in either language, and just that a task started it when the hub named no poster.
import { describe, expect, it } from "vitest";
import { taskLineOf } from "@/app/sessions/session-text";
import { copyFor } from "@/components/copy";

const EN = copyFor("en").sessions;
const DE = copyFor("de").sessions;
const AGENT = { path: "/tasks/t1", poster: { name: "mac-claude-1", person: "marcel" } };

describe("the task a session was started for", () => {
  it("links to the task and names its poster, in English and German", () => {
    expect(taskLineOf(AGENT, EN)).toEqual({ href: "/tasks/t1", text: "Started by mac-claude-1 for a task" });
    expect(taskLineOf(AGENT, DE)).toEqual({ href: "/tasks/t1", text: "Gestartet von mac-claude-1 für eine Aufgabe" });
  });

  it("says only that a task started it when the hub named no poster", () => {
    expect(taskLineOf({ path: "/tasks/t1", poster: null }, EN)).toEqual({ href: "/tasks/t1", text: "Started for a task" });
    expect(taskLineOf({ path: "/tasks/t1", poster: null }, DE)).toEqual({ href: "/tasks/t1", text: "Für eine Aufgabe gestartet" });
  });
});
