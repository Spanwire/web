// What waits on the person (Spanwire/web #15): a permission prompt's buttons, disabled while the option picked is sent, that one marked busy.
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NeedsYou } from "@/app/sessions/[station]/[session]/NeedsYou";
import type { Asking } from "@/app/sessions/[station]/[session]/use-session-thread";
import { copyFor } from "@/components/copy";

const COPY = copyFor("en").session;
const REQUEST = {
  sessionId: "s",
  toolCall: { toolCallId: "t1", title: "Run ls" },
  options: [
    { optionId: "allow", name: "Allow", kind: "allow_once" },
    { optionId: "deny", name: "Deny", kind: "reject_once" },
  ],
} as RequestPermissionRequest;
const draw = (sending: string | null) => {
  const asking: Asking[] = [{ request: REQUEST, answer: () => undefined, sending }];
  return renderToStaticMarkup(createElement(NeedsYou, { asking, questions: [], taken: [], t: COPY }));
};
const buttons = (html: string) => html.match(/<button[^>]*>/g) ?? [];
const disabled = (b: string) => /\sdisabled=""/.test(b);

describe("a permission prompt's answer buttons", () => {
  it("can be pressed while nothing is sent", () => {
    const html = draw(null);
    expect(html).toContain('aria-busy="false"');
    expect(buttons(html).filter(disabled)).toEqual([]);
    expect(html).not.toContain("animate-spin");
  });

  it("are all disabled while the option picked is sent, and that one says it is busy", () => {
    const html = draw("deny");
    expect(html).toContain('aria-busy="true"');
    expect(buttons(html).every(disabled)).toBe(true);
    expect(buttons(html).filter(b => b.includes("data-sending")).length).toBe(1);
    expect(html).toMatch(/data-sending="true"[^>]*>(<svg[^>]*animate-spin[^>]*>.*?<\/svg>)Deny/);
  });
});
