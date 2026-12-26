// What waits on the person (Spanwire/web #15): a permission prompt's buttons, disabled while the option picked is sent, that one marked busy;
// and an answered one as one quiet line (#56).
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NeedsYou } from "@/app/sessions/[station]/[session]/NeedsYou";
import type { Asking, Taken } from "@/app/sessions/[station]/[session]/use-session-thread";
import type { OpenRequest } from "@/client/types";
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
  return renderToStaticMarkup(createElement(NeedsYou, { asking, questions: [], taken: [], onAnswered: () => undefined, t: COPY }));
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

const ASKED = "npm test";
const BRANCH = "Which branch?";

describe("an answered request", () => {
  const taken: Taken[] = [
    { id: "7", kind: "permission", title: ASKED, by: "bea" },
    { id: "8", kind: "question", title: BRANCH, by: null },
  ];
  const drawn = (asking: Asking[], questions: OpenRequest[] = []) =>
    renderToStaticMarkup(createElement(NeedsYou, { asking, questions, taken, onAnswered: () => undefined, t: COPY }));
  const text = (html: string) => html.replace(/<[^>]+>/g, "");

  it("is one line with what was asked and who answered, without Needs you or its amber frame", () => {
    const html = drawn([]);
    expect(html).not.toContain(COPY.needsYou);
    expect(html).not.toContain("border-warning");
    const lines = html.match(/<p [^>]*data-testid="answered".*?<\/p>/g)!;
    expect(lines.map(text)).toEqual(["Permission: npm test · Answered by bea.", "Question: Which branch? · Answered."]);
  });

  it("stays outside the frame of what still waits, which doesn't list it again", () => {
    const [before, waiting] = drawn(
      [{ request: REQUEST, answer: () => undefined, sending: null }],
      [{ id: 8, kind: "question", title: BRANCH, at: "2026-12-23T10:01:00Z" }],
    ).split("<section");
    expect(text(before!)).toContain(ASKED);
    expect(waiting).toContain(COPY.needsYou);
    expect(waiting).toContain("Run ls");
    expect(waiting).not.toContain(ASKED);
    expect(waiting).not.toContain(BRANCH);
  });
});
