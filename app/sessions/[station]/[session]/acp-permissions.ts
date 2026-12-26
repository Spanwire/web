// The permission prompts of one ACP connection (ADR 0055): each is asked of the view, and stays shown as being sent after the person
// answered until the session's state no longer waits on it. The hub withdraws one answered elsewhere, and asks one again whose answer the
// station didn't take.
import type { RequestPermissionRequest, RequestPermissionResponse } from "@agentclientprotocol/sdk";
import type { OpenRequest } from "@/client/types";
import type { SessionClient } from "./session-connection";

type Ask = { stop: AbortController; sent: boolean };

/** The tool call a request of the session's state is about, as the hub's ACP request names it. */
const toolCallOf = (q: OpenRequest) => {
  const id = (q.toolCall as { toolCallId?: unknown } | undefined)?.toolCallId;
  return typeof id === "string" ? id : String(q.id);
};

/** What is asked of the view over one session, by tool call. */
export class PermissionAsks {
  private readonly asks = new Map<string, Ask>();
  private requests: OpenRequest[] = [];

  constructor(private readonly client: SessionClient) {}

  /** Asks the view one prompt; `withdrawn` aborts when the hub cancels it. */
  async ask(request: RequestPermissionRequest, withdrawn: AbortSignal): Promise<RequestPermissionResponse> {
    const id = request.toolCall.toolCallId;
    this.end(id);
    const a: Ask = { stop: new AbortController(), sent: false };
    this.asks.set(id, a);
    const cancel = () => this.end(id);
    withdrawn.addEventListener("abort", cancel);
    const r = await this.client.requestPermission(request, a.stop.signal);
    withdrawn.removeEventListener("abort", cancel);
    a.sent = r.outcome.outcome === "selected";
    return r;
  }

  /** The session's state: an answer sent for a prompt it no longer waits on was taken. */
  state(now: OpenRequest[]): void {
    this.requests = now;
    const open = new Set(now.filter(q => q.kind === "permission" && !q.answeredBy).map(toolCallOf));
    [...this.asks.keys()].filter(id => !open.has(id)).forEach(id => this.took(id));
  }

  /** A request was answered, by someone. */
  answered(request: string): void {
    const q = this.requests.find(r => String(r.id) === request);
    if (q) {
      this.took(toolCallOf(q));
    }
  }

  /** Withdraws everything asked: the connection is gone, and the next one is asked anew. */
  close(): void {
    [...this.asks.keys()].forEach(id => this.end(id));
  }

  private end(id: string): void {
    this.asks.get(id)?.stop.abort();
    this.asks.delete(id);
  }

  /** The session took an answer sent from here, if one was. */
  private took(id: string): void {
    if (this.asks.get(id)?.sent) {
      this.client.answered({ ok: true, value: undefined });
      this.end(id);
    }
  }
}
