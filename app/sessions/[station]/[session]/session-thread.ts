// The session's conversation as assistant-ui's messages (Spanwire/web #15): the rows folded from ACP's updates (timeline.ts) become the
// thread assistant-ui draws through useExternalStoreRuntime. The person's prompt is a user message; everything the session does until the
// next prompt is one assistant message, with its text, its thinking as reasoning and each tool call as a tool-call part. What is Spanwire's
// own (a message another agent sent in, one the session sent out, a notice) travels as a data part the page draws itself.
import type { SessionNotification } from "@agentclientprotocol/sdk";
import type { ThreadMessageLike } from "@assistant-ui/react";
import type { Item, Step, Update } from "./timeline";

type Part = Exclude<ThreadMessageLike["content"], string>[number];
type Tool = Extract<Item, { kind: "tool" }>;
type Text = Extract<Item, { kind: "user" | "agent" | "thought" }>;
type Message = Extract<Item, { kind: "message" }>;
/** What the person or Spanwire put into the session: a prompt, or a message from another agent. */
type Prompt = (Text & { kind: "user" }) | Message;

const isPrompt = (x: Item): x is Prompt => x.kind === "user" || x.kind === "message";

/** An ACP notification as a step of the fold: `of` is its session when that is another (a subagent's). */
export const stepOfNotification = (n: SessionNotification, sessionId: string): Step =>
  n.sessionId && n.sessionId !== sessionId ? { update: n.update as Update, of: n.sessionId } : { update: n.update as Update };

/** A tool call as assistant-ui's part; the row itself goes along as its artifact, which the page draws. */
function toolPart(x: Tool): Part {
  return {
    type: "tool-call",
    toolCallId: x.key,
    toolName: x.name || x.toolKind,
    args: {},
    argsText: "",
    artifact: x,
    ...(x.status === "completed" || x.status === "failed" ? { result: x.output, isError: x.status === "failed" } : {}),
  };
}

/** One row as a part of the assistant's message. */
function partOf(x: Exclude<Item, Prompt>): Part {
  if (x.kind === "tool") {
    return x.sent ? { type: "data-sent", data: x } : toolPart(x);
  }
  if (x.kind === "notice") {
    return { type: "data-notice", data: { text: x.text } };
  }
  return x.kind === "thought" ? { type: "reasoning", text: x.text } : { type: "text", text: x.text };
}

/** A message the person or Spanwire put into the session: their prompt as its images and its text, a message from another agent as Spanwire's own part. */
function userMessage(x: Prompt): ThreadMessageLike {
  if (x.kind === "message") {
    return { id: x.key, role: "user", content: [{ type: "data-message", data: x }] };
  }
  const images: Part[] = (x.images ?? []).map(image => ({ type: "image", image }));
  const content: Part[] = x.text ? [...images, { type: "text", text: x.text }] : images;
  return { id: x.key, role: "user", content };
}

/**
 * The rows as assistant-ui's messages, oldest first. The last assistant message runs while the session works, so assistant-ui shows it as
 * in progress; every other is complete.
 */
export function threadOf(items: Item[], running: boolean): ThreadMessageLike[] {
  const out: ThreadMessageLike[] = [];
  let parts: Part[] = [];
  let key = "";
  const flush = () => {
    if (parts.length) {
      out.push({ id: key, role: "assistant", content: parts, status: { type: "complete", reason: "stop" } });
    }
    parts = [];
  };
  for (const x of items) {
    if (isPrompt(x)) {
      flush();
      out.push(userMessage(x));
      continue;
    }
    if (!parts.length) {
      key = `a-${x.key}`;
    }
    parts.push(partOf(x));
  }
  flush();
  const tail = out.at(-1);
  if (running && tail?.role === "assistant") {
    out[out.length - 1] = { ...tail, status: { type: "running" } };
  }
  return out;
}
