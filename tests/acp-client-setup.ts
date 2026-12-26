// What the tests of a hub session's connection share (Spanwire/web #16): a client that keeps what it hears, and a connection to the fake hub.
import type { RequestPermissionRequest, RequestPermissionResponse, SessionNotification } from "@agentclientprotocol/sdk";
import { expect, vi } from "vitest";
import { connectSession } from "@/app/sessions/[station]/[session]/acp-connection";
import type { SessionClient, State } from "@/app/sessions/[station]/[session]/session-connection";
import { fakeAcpHub } from "./fake-acp-hub";

/** The session's ACP id. */
export const ID = "st-1~se-1";
/** Where the session is. */
export const WHERE = { station: "st-1", session: "se-1" };
/** An update with a text in it. */
export const chunk = (text: string, sessionUpdate = "agent_message_chunk") => ({ sessionUpdate, content: { type: "text", text } }) as never;
/** A notification's text. */
export const textOf = (n: SessionNotification) => (n.update as { content?: { text?: string } }).content?.text;
/** Lets what is under way happen. */
export const pause = (ms = 20) => new Promise(r => setTimeout(r, ms));
/** Waits until `check` holds. */
export const until = (check: () => unknown) => vi.waitFor(() => expect(check()).toBeTruthy(), { timeout: 3000, interval: 5 });

/** A client that keeps what it hears; permission prompts wait until the test answers them. */
export function fakeClient() {
  const heard: SessionNotification[] = [];
  const asked: { request: RequestPermissionRequest; signal: AbortSignal; answer: (r: RequestPermissionResponse) => void }[] = [];
  const lives: string[] = [];
  const told = { resets: 0, answered: 0, taken: [] as [string, string | null][], refused: [] as string[], states: [] as State[] };
  const client: SessionClient = {
    sessionUpdate: n => heard.push(n),
    requestPermission: (request, signal) => new Promise(answer => asked.push({ request, signal, answer })),
    state: s => told.states.push(s),
    live: s => lives.push(s),
    reset: () => (told.resets += 1),
    answered: () => (told.answered += 1),
    taken: (request, by) => told.taken.push([request, by]),
    words: { offline: "offline", hubRefused: status => `refused ${status}` },
    refused: e => told.refused.push(e),
  };
  return { client, heard, asked, lives, told };
}

/** A connection to the fake hub, its newest page loaded. */
export async function connected() {
  const hub = fakeAcpHub();
  const c = fakeClient();
  const conn = connectSession(WHERE, c.client);
  const loaded = await conn.agent.load(null);
  return { hub, c, conn, loaded };
}

/** A state of /api/live/session with these requests. */
export const state = (requests: unknown[], stationOnline = true) => ({ session: { stationOnline }, requests });
/** A permission prompt as the state lists it. */
export const PERMISSION = { id: 7, kind: "permission", title: "Run ls", toolCall: { toolCallId: "t1" } };
/** The same prompt as the hub asks it over ACP. */
export const ASK = {
  sessionId: ID,
  toolCall: { toolCallId: "t1", title: "Run ls" },
  options: [{ optionId: "allow", name: "Allow", kind: "allow_once" as const }],
};
/** The person picking "Allow". */
export const ALLOW: RequestPermissionResponse = { outcome: { outcome: "selected", optionId: "allow" } };
