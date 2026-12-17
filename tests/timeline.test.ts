// The session page's timeline (#222): the fixture batch folds into the rows the page draws, chunks of one message join, a tool call is
// one row updated in place, and a subagent's own updates count only towards its activity.
import { describe, expect, it } from "vitest";
import { drawn, fold, messagesOf, stepOf, toolTitle, type Step } from "@/app/sessions/[station]/[session]/timeline";
import { readFileSync } from "node:fs";
import { fixture } from "./fake-station";

/** The station's batch of a driven session's ACP messages (wire/fixtures/acp-batch.json). */
type AcpBatch = { messages: { message: { method?: string; params?: unknown } }[] };

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const steps = () => fixture<AcpBatch>("acp-batch.json").messages.flatMap(m => stepOf(m.message, SESSION) ?? []);

describe("the timeline", () => {
  it("draws messages, thoughts, tool calls, the plan, usage, mode, title and subagents from the batch", () => {
    const t = fold(steps());
    expect(t.items.map(i => i.kind)).toEqual(["user", "thought", "agent", "tool", "tool"]);
    const edit = t.items.find(i => i.kind === "tool" && i.toolKind === "edit");
    expect(edit).toMatchObject({ status: "completed", files: ["/home/you/projects/webapp/src/login.ts"] });
    expect(edit?.kind === "tool" && edit.diffs[0]?.newText).toContain("waitForURL");
    expect(t.plan.map(p => p.status)).toEqual(["completed", "in_progress", "pending"]);
    expect(t.usage).toEqual({ used: 53000, size: 200000 });
    expect(t.mode).toBe("default");
    expect(t.title).toBe("Fix the flaky login test");
    expect(t.subagents).toEqual([
      expect.objectContaining({ name: "Explore", state: "running", activity: "Found 3 tests that read the URL right after a click." }),
    ]);
  });

  it("joins consecutive chunks of one message and updates a tool call in place", () => {
    const chunk = (text: string): Step => ({ update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } });
    const call = (status: string): Step => ({
      update: { sessionUpdate: (status === "pending" && "tool_call") || "tool_call_update", toolCallId: "t1", title: "ls", kind: "execute", status },
    });
    const t = fold([chunk("Hel"), chunk("lo"), call("pending"), call("completed"), chunk("Done")]);
    expect(t.items.map(i => (i.kind === "tool" ? `tool:${i.status}` : `${i.kind}:${"text" in i ? i.text : ""}`))).toEqual([
      "agent:Hello",
      "tool:completed",
      "agent:Done",
    ]);
  });

  it("shows a subagent's own tool call as its activity, by the call's title", () => {
    const of = "3e9a5d71-0c2b-4f8e-a6d4-b19c7e2f5a03";
    const call: Step = { update: { sessionUpdate: "tool_call", toolCallId: "t2", title: "grep -rn page.url() e2e", kind: "search", status: "pending" }, of };
    expect(fold([...steps(), call]).subagents).toEqual([expect.objectContaining({ name: "Explore", activity: "grep -rn page.url() e2e" })]);
  });

  it("shows a prompt that delivered messages as those messages, and the person's own prompt as a prompt", () => {
    // The hub writes this text (wakeText; its test holds it to the same fixture).
    const delivered = readFileSync("wire/fixtures/wake-prompt.txt", "utf8");
    const user = (text: string): Step => ({ update: { sessionUpdate: "user_message_chunk", content: { type: "text", text } } });
    const t = fold([user(delivered), { update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "ok" } } }, user("Fix the test")]);
    expect(t.items.map(i => i.kind)).toEqual(["message", "message", "agent", "user"]);
    expect(t.items[0]).toMatchObject({ from: "scout", owner: "ana", workspace: "Ops", text: 'Done: "deploy" ran\nall green' });
    expect(messagesOf(`Look at this:\n\n${delivered}`)).toBeNull();
  });

  it("names an MCP tool by its server and what it does", () => {
    expect(toolTitle("mcp__spanwire__send_message")).toBe("spanwire · send_message");
    expect(toolTitle("mcp__plugin_playwright_playwright-headless__browser_run_code_unsafe")).toBe("playwright-headless · browser_run_code_unsafe");
    expect(toolTitle("Bash: ls")).toBe("Bash: ls");
  });
});

describe("the folded steps (#284)", () => {
  it("folds each run of tool calls into one row, and leaves a message sent through Spanwire as its own (#284)", () => {
    const tool = (id: string, title = "ls") => ({
      kind: "tool" as const,
      key: `tool-${id}`,
      title,
      toolKind: "execute",
      name: "",
      status: "completed",
      files: [],
      diffs: [],
      output: "",
      truncated: false,
    });
    const sent = { ...tool("s", "mcp__spanwire__send_message"), sent: { to: "sela", text: "done" } };
    const agent = { kind: "agent" as const, key: "agent-1", text: "Ran them." };
    const rows = drawn([tool("a"), tool("b"), agent, tool("c"), sent, tool("d")]);
    expect(rows.map(r => ("steps" in r ? r.steps.map(x => x.key) : r.key))).toEqual([["tool-a", "tool-b"], "agent-1", ["tool-c"], "tool-s", ["tool-d"]]);
    expect(drawn(fold(steps()).items).map(r => ("steps" in r ? `${r.steps.length} steps` : r.key.split("-")[0]))).toEqual([
      "user",
      "thought",
      "agent",
      "2 steps",
    ]);
  });

  it("keeps the tool's own name for a call without a title", () => {
    // Claude Code sends it in _meta.
    const call: Step = {
      update: {
        sessionUpdate: "tool_call",
        toolCallId: "t9",
        title: "",
        kind: "other",
        status: "pending",
        _meta: { claudeCode: { toolName: "mcp__spanwire__check_inbox" } },
      },
    };
    expect(fold([call]).items[0]).toMatchObject({ name: "mcp__spanwire__check_inbox" });
  });
});
