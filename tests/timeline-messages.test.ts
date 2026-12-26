// The session page's timeline across a compaction and with prompts sent while the agent works (Spanwire #298): messages stay apart by ACP's
// messageId, one that draws nothing gets no row, and the compaction is one step, closed where it stands.
import { describe, expect, it } from "vitest";
import { fold, type Step } from "@/app/sessions/[station]/[session]/timeline";

/** A chunk of a message: a text, or an image's data. */
const chunkOf = (sessionUpdate: string, messageId: string | undefined, content: object): Step => ({
  update: { sessionUpdate, content, ...(messageId && { messageId }) },
});
const textChunk = (kind: string, messageId: string | undefined, text: string) => chunkOf(kind, messageId, { type: "text", text });
const rowsOf = (steps: Step[]) => fold(steps).items.map(i => ("text" in i ? i.text : i.kind));

describe("messages in a row", () => {
  it("keeps two messages in a row apart by their messageId, and one message's chunks together (#298)", () => {
    const image = (data: string) => chunkOf("user_message_chunk", "p2", { type: "image", mimeType: "image/png", data });
    const t = fold([
      textChunk("user_message_chunk", "p1", "Paint the door green"),
      textChunk("user_message_chunk", "p2", "Which boat is longer?"),
      image("QUFB"),
      image("QkJC"),
      textChunk("agent_message_chunk", "m1", "The le"),
      textChunk("agent_message_chunk", "m1", "ft one."),
      textChunk("agent_message_chunk", "m2", "And wider."),
    ]);
    expect(t.items).toMatchObject([
      { kind: "user", text: "Paint the door green" },
      { kind: "user", text: "Which boat is longer?", images: ["data:image/png;base64,QUFB", "data:image/png;base64,QkJC"] },
      { kind: "agent", text: "The left one." },
      { kind: "agent", text: "And wider." },
    ]);
  });

  it("joins a chunk that names no message onto the one before, as a station before #298 sends them", () => {
    expect(rowsOf([textChunk("agent_message_chunk", "m1", "Hel"), textChunk("agent_message_chunk", undefined, "lo")])).toEqual(["Hello"]);
  });

  it("gives a message of white space only no row, and keeps the space inside one (#298)", () => {
    const steps = [
      textChunk("agent_message_chunk", "m1", "\n\n"),
      textChunk("agent_thought_chunk", "m2", " "),
      textChunk("agent_message_chunk", "m3", "\n"),
      textChunk("agent_message_chunk", "m3", "Oiled."),
    ];
    expect(rowsOf(steps)).toEqual(["\nOiled."]);
  });

  it("closes a compaction's step in place when it ends, whatever came after it started (#298)", () => {
    const compact = (sessionUpdate: string, status: string): Step => ({
      update: { sessionUpdate, toolCallId: "c1", status, ...(sessionUpdate === "tool_call" && { title: "Compact conversation", kind: "think" }) },
    });
    const t = fold([
      textChunk("agent_message_chunk", "m1", "Before."),
      compact("tool_call", "in_progress"),
      textChunk("user_message_chunk", "p1", "Meanwhile"),
      compact("tool_call_update", "completed"),
    ]);
    expect(t.items).toMatchObject([{ text: "Before." }, { title: "Compact conversation", status: "completed" }, { text: "Meanwhile" }]);
  });
});
