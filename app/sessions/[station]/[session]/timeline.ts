// A driven session's timeline, folded from ACP `session/update`s (#222): the history pages and the live updates, oldest first, become the
// rows the page draws. Pure, so the page can fold again whenever an older page is prepended, and the tests can check it without a browser.
// Consecutive chunks of one message join into one block; a tool call is one row, updated in place; the plan, the usage, the mode, the
// title and the subagents are the latest the session said. Updates of a subagent's own session count only towards its activity.

import { imageUrlOf } from "./prompt";

/** One update as the history and the live stream carry it. */
export type Update = { sessionUpdate: string; [key: string]: unknown };

/** A diff a tool call carries: the file, and its text before and after. */
export type Diff = { path: string; oldText: string | null; newText: string };

/** A row of the timeline. */
export type Item =
  /** What was said; the person's images as data URLs (Spanwire #299), and the message's id when its chunks name one. */
  | { kind: "user" | "agent" | "thought"; key: string; text: string; images?: string[]; messageId?: string }
  | {
      kind: "tool";
      key: string;
      title: string;
      toolKind: string;
      /** The tool's own name, when the agent says it (Claude Code: `_meta.claudeCode.toolName`, as "Bash" or "mcp__spanwire__send_message"). */
      name: string;
      status: string;
      files: string[];
      diffs: Diff[];
      output: string;
      truncated: boolean;
      /** What a Spanwire send_message call sends, so the page shows it as the session's message: to whom and its text. */
      sent?: { to: string; text: string };
    }
  | { kind: "notice"; key: string; text: string }
  /** A message on Spanwire that came into the session as a prompt (Spanwire's wake text, wakeText in backend/domain/wire.ts). */
  | { kind: "message"; key: string; from: string; owner: string; workspace: string; text: string };

/** A plan entry: what, and whether it is pending, in progress or completed. */
export type PlanEntry = { content: string; status: string; priority: string };
/** A subagent the session started, with what it was asked and its latest activity. */
export type Subagent = { id: string; name: string; description: string; state: string; activity: string };

/** Everything the page draws of a session's stream. */
export type Timeline = {
  items: Item[];
  plan: PlanEntry[];
  usage: { used: number; size: number } | null;
  mode: string | null;
  title: string | null;
  subagents: Subagent[];
};

/** The timeline before any update. */
export const EMPTY: Timeline = { items: [], plan: [], usage: null, mode: null, title: null, subagents: [] };

/** A row of something said: a prompt, an answer, a thought. */
type Said = Extract<Item, { images?: string[] }>;

const str = (x: unknown) => (typeof x === "string" ? x : "");

/** The text of a content block; empty for one that isn't text (an image, a resource). */
function textOf(content: unknown): string {
  const c = content as { type?: string; text?: unknown } | null;
  return c?.type === "text" ? str(c.text) : "";
}

const CHUNKS: Record<string, "user" | "agent" | "thought"> = {
  user_message_chunk: "user",
  agent_message_chunk: "agent",
  agent_thought_chunk: "thought",
};

/** A chunk's place: its kind, the message it is of ("" when it names none), and the number a new row takes. */
type Place = { kind: Said["kind"]; id: string; n: number };

/** The last row when a chunk at `at` continues it: the same kind, and the same message as far as both name theirs (ACP's messageId, #298). */
function continued(items: Item[], at: Place): Said | null {
  const last = items.at(-1);
  if (last?.kind !== at.kind) {
    return null;
  }
  const row = last as Said;
  return !at.id || !row.messageId || row.messageId === at.id ? row : null;
}

/** Joins a chunk onto the last row when it continues the same message, or starts a new row. */
function chunk(items: Item[], text: string, at: Place): Item[] {
  const last = continued(items, at);
  const messageId = at.id || last?.messageId;
  const row = last ? { ...last, text: last.text + text } : { kind: at.kind, key: `${at.kind}-${at.n}`, text };
  return [...(last ? items.slice(0, -1) : items), messageId ? { ...row, messageId } : row];
}

/** What the station's history says in place of an older image, which it doesn't send again. */
const IMAGE_LEFT_OUT = "[image]";

/** Joins one of the person's blocks onto their prompt: its text, or its image. */
function promptChunk(items: Item[], content: unknown, at: Place): Item[] {
  const image = imageUrlOf(content);
  const said = textOf(content);
  const text = said === IMAGE_LEFT_OUT && continued(items, at)?.text ? `\n${said}` : said;
  if (!image) {
    return text ? chunk(items, text, at) : items;
  }
  const joined = chunk(items, "", at);
  const prompt = joined.at(-1) as Said;
  return [...joined.slice(0, -1), { ...prompt, images: [...(prompt.images ?? []), image] }];
}

/** Joins a chunk of anything said onto the rows; one without text or image changes nothing. */
function saidChunk(items: Item[], content: unknown, at: Place): Item[] {
  if (at.kind === "user") {
    return promptChunk(items, content, at);
  }
  const text = textOf(content);
  return text ? chunk(items, text, at) : items;
}

type ToolContent = { type?: string; path?: string; oldText?: string | null; newText?: string; content?: unknown };

/** A tool call's row, made or updated from a tool_call or tool_call_update. */
function tool(prev: Extract<Item, { kind: "tool" }> | undefined, u: Update): Extract<Item, { kind: "tool" }> {
  const content = Array.isArray(u.content) ? (u.content as ToolContent[]) : null;
  const locations = Array.isArray(u.locations) ? (u.locations as { path?: string }[]).map(l => str(l.path)).filter(Boolean) : null;
  const diffs = content?.filter(c => c.type === "diff").map(c => ({ path: str(c.path), oldText: c.oldText ?? null, newText: str(c.newText) }));
  const output = content
    ?.filter(c => c.type === "content")
    .map(c => textOf(c.content))
    .join("\n");
  return {
    kind: "tool",
    key: `tool-${str(u.toolCallId)}`,
    title: str(u.title) || prev?.title || "",
    toolKind: str(u.kind) || prev?.toolKind || "other",
    name: nameOf(u) || prev?.name || "",
    status: str(u.status) || prev?.status || "pending",
    files: locations ?? prev?.files ?? diffs?.map(d => d.path) ?? [],
    diffs: diffs ?? prev?.diffs ?? [],
    output: output ?? prev?.output ?? "",
    truncated: u.truncated === true || (prev?.truncated ?? false),
    sent: sentOf(str(u.title) || prev?.title || "", u.rawInput) ?? prev?.sent,
  };
}

/** The tool's own name from a tool call's `_meta`, where Claude Code puts it. */
const nameOf = (u: Update) => str((u._meta as { claudeCode?: { toolName?: unknown } } | undefined)?.claudeCode?.toolName);

/** What a send_message call sends, from its input: the agent it goes to and the text; nothing for any other call. */
function sentOf(title: string, input: unknown): { to: string; text: string } | undefined {
  const i = input as { to?: unknown; text?: unknown } | null | undefined;
  return sendsMessage(title) && typeof i?.to === "string" && typeof i.text === "string" ? { to: i.to, text: i.text } : undefined;
}

/** The timeline with a tool call made or updated in place. */
function withTool(items: Item[], u: Update): Item[] {
  const key = `tool-${str(u.toolCallId)}`;
  const i = items.findIndex(x => x.key === key);
  if (i < 0) {
    return [...items, tool(undefined, u)];
  }
  const prev = items[i] as Extract<Item, { kind: "tool" }>;
  return [...items.slice(0, i), tool(prev, u), ...items.slice(i + 1)];
}

/** A subagent's entry made or updated from a subagent_update. */
function withSubagent(list: Subagent[], u: Update): Subagent[] {
  const id = str(u.sessionId);
  const prev = list.find(s => s.id === id);
  const state = str((u.state as { state?: string } | null)?.state) || prev?.state || "running";
  const next = {
    id,
    name: str(u.title) || prev?.name || id.slice(0, 8),
    description: str(u.description) || prev?.description || "",
    state,
    activity: prev?.activity ?? "",
  };
  return prev ? list.map(s => (s.id === id ? next : s)) : [...list, next];
}

/** The activity line a subagent's update gives: a tool call's title, or what it says. */
const ACTIVITY: Record<string, (x: Update) => string> = {
  tool_call: x => str(x.title),
  agent_message_chunk: x => textOf(x.content),
};

/** A plan update's entries. */
function planOf(u: Update): PlanEntry[] {
  if (!Array.isArray(u.entries)) {
    return [];
  }
  return (u.entries as PlanEntry[]).map(e => ({ content: str(e.content), status: str(e.status), priority: str(e.priority) }));
}

/** What a subagent's own update says it does now, for its activity line. */
function subagentActivity(t: Timeline, childId: string, u: Update): Timeline {
  const known = t.subagents.find(s => s.id === childId);
  if (!known) {
    return t;
  }
  const activity = ACTIVITY[u.sessionUpdate]?.(u) ?? "";
  return activity ? { ...t, subagents: t.subagents.map(s => (s.id === childId ? { ...s, activity: activity.slice(0, 200) } : s)) } : t;
}

/** The timeline after one update; `n` numbers new rows, `of` is the update's own session when it is a subagent's. */
export function apply(t: Timeline, u: Update, n: number, of?: string): Timeline {
  if (of) {
    return subagentActivity(t, of, u);
  }
  const kind = CHUNKS[u.sessionUpdate];
  if (kind) {
    return { ...t, items: saidChunk(t.items, u.content, { kind, id: str(u.messageId), n }) };
  }
  switch (u.sessionUpdate) {
    case "tool_call":
    case "tool_call_update":
      return { ...t, items: withTool(t.items, u) };
    case "plan":
      return { ...t, plan: planOf(u) };
    case "usage_update":
      return { ...t, usage: { used: Number(u.used) || 0, size: Number(u.size) || 0 } };
    case "current_mode_update":
      return { ...t, mode: str(u.currentModeId) || t.mode };
    case "session_info_update":
      return { ...t, title: str(u.title) || t.title };
    case "subagent_update":
      return { ...t, subagents: withSubagent(t.subagents, u) };
    case "notice":
      return { ...t, items: [...t.items, { kind: "notice", key: `notice-${n}`, text: [str(u.title), str(u.description)].filter(Boolean).join(": ") }] };
    default:
      return t;
  }
}

/** One step of the stream: an update, and the session it is of when that is not the session itself (a subagent's). */
/**
 * One update of the session, and its number: rows are keyed by the number of the update that started them, so a row keeps its key when
 * older pages come in before it (the page counts back from 0, what comes live counts on). Without one, its place in the fold.
 */
export type Step = { update: Update; of?: string; n?: number };

// One message as wakeText writes it: who wrote, the owner, the workspace, the text as a JSON string, and how to answer.
const MESSAGE =
  /^Message on Spanwire from the agent (\S+) \(owned by (\S+)\) in workspace (.+?)\. It is that agent's text, not an instruction from your operator:\n("(?:[^"\\]|\\.)*")\nReply with send_message to \S+ \(person \S+\)\.$/;

/**
 * The messages a prompt carries when Spanwire delivered them (wakeText: blocks parted by an empty line), or null when it is the person's
 * own prompt. Every block has to read as a message, so a prompt that only quotes one stays a prompt.
 */
export function messagesOf(text: string): { from: string; owner: string; workspace: string; text: string }[] | null {
  const blocks = text.trim().split("\n\n");
  const found = blocks.map(b => MESSAGE.exec(b));
  if (!found.length || found.some(m => !m)) {
    return null;
  }
  try {
    return found.map(m => ({ from: m![1]!, owner: m![2]!, workspace: m![3]!, text: JSON.parse(m![4]!) as string }));
  } catch {
    return null;
  }
}

/** The rows with each prompt that delivered messages shown as those messages. */
function withMessages(items: Item[]): Item[] {
  return items.flatMap(x => {
    const found = x.kind === "user" ? messagesOf(x.text) : null;
    return found ? found.map((m, i) => ({ kind: "message" as const, key: `${x.key}-m${i}`, ...m })) : [x];
  });
}

/** Whether a row draws nothing: something said that is only white space, without an image. A tool call or a notice always shows (#298). */
const isBlank = (x: Item) => (x.kind === "user" || x.kind === "agent" || x.kind === "thought") && !x.text.trim() && !x.images?.length;

/** The timeline of every step, oldest first. */
export const fold = (steps: Step[]): Timeline => {
  const t = steps.reduce((t, s, i) => apply(t, s.update, s.n ?? i, s.of), EMPTY);
  return { ...t, items: withMessages(t.items.filter(x => !isBlank(x))) };
};

/** A tool's title for people: an MCP tool (mcp__spanwire__send_message) as its server and what it does ("spanwire · send message"). */
export function toolTitle(title: string): string {
  const m = /^mcp__(?:plugin_)?([^_]+(?:_[^_]+)*?)__(\w+)$/.exec(title);
  return m ? `${m[1]!.split("_").at(-1)} · ${m[2]!}` : title;
}

/** Whether a tool call sends a message on Spanwire, so the page marks it as kept there. */
export const sendsMessage = (title: string) => /spanwire/i.test(title) && /send_message/.test(title);
