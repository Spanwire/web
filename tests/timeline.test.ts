// The session page's timeline (#222): the fixture batch folds into the rows the page draws, chunks of one message join, a tool call is
// one row updated in place, and a subagent's own updates count only towards its activity.
import { describe, expect, it } from "vitest";
import { notificationOf } from "@/app/sessions/[station]/[session]/acp-connection";
import { stepOfNotification, threadOf } from "@/app/sessions/[station]/[session]/session-thread";
import { fold, messagesOf, toolTitle, type Step } from "@/app/sessions/[station]/[session]/timeline";
import { readFileSync } from "node:fs";
import { fixture } from "./fake-station";

/** The station's batch of a driven session's ACP messages (wire/fixtures/acp-batch.json). */
type AcpBatch = { messages: { message: { method?: string; params?: unknown } }[] };

const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const steps = () =>
  fixture<AcpBatch>("acp-batch.json").messages.flatMap(m => {
    const n = notificationOf(m.message, SESSION);
    return n ? [stepOfNotification(n, SESSION)] : [];
  });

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

describe("the folded steps as assistant-ui's thread (#284, web #15)", () => {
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
  const partsOf = (m: { content: unknown }) => (m.content as { type: string }[]).map(p => p.type);

  it("makes everything between two prompts one assistant message, a Spanwire send its own part between the tool calls", () => {
    const sent = { ...tool("s", "mcp__spanwire__send_message"), sent: { to: "sela", text: "done" } };
    const agent = { kind: "agent" as const, key: "agent-1", text: "Ran them." };
    const user = { kind: "user" as const, key: "user-0", text: "Run them." };
    const thread = threadOf([user, tool("a"), tool("b"), agent, tool("c"), sent, tool("d")], false);
    expect(thread.map(m => m.role)).toEqual(["user", "assistant"]);
    expect(partsOf(thread[1]!)).toEqual(["tool-call", "tool-call", "text", "tool-call", "data-sent", "tool-call"]);
    expect(thread[1]!.status).toEqual({ type: "complete", reason: "stop" });
  });

  it("draws the fixture's turn as a prompt, then thinking, text and two tool calls", () => {
    const thread = threadOf(fold(steps()).items, true);
    expect(thread.map(m => m.role)).toEqual(["user", "assistant"]);
    expect(partsOf(thread[1]!)).toEqual(["reasoning", "text", "tool-call", "tool-call"]);
    expect(thread[1]!.status).toEqual({ type: "running" });
  });

  it("gives a message from another agent and a notice their own parts, and a finished tool call its result", () => {
    const message = { kind: "message" as const, key: "user-0-m0", from: "sela", owner: "marcel", workspace: "dev", text: "hi" };
    const notice = { kind: "notice" as const, key: "notice-1", text: "Compacted" };
    const failed = { ...tool("f"), status: "failed", output: "boom" };
    const running = { ...tool("r"), status: "in_progress" };
    const thread = threadOf([message, notice, failed, running], false);
    expect(partsOf(thread[0]!)).toEqual(["data-message"]);
    expect(thread[1]!.content).toMatchObject([
      { type: "data-notice", data: { text: "Compacted" } },
      { result: "boom", isError: true },
      { toolCallId: "tool-r" },
    ]);
    expect((thread[1]!.content as object[])[2]).not.toHaveProperty("result");
  });

  it("leaves a thread that ends in a prompt complete, even while the session works", () => {
    expect(threadOf([{ kind: "user", key: "user-0", text: "go" }], true).map(m => m.status)).toEqual([undefined]);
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
