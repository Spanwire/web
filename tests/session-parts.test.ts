// The parts of the session's own turns (Spanwire/web #15): each is one item of the turn's list, the agent's text is said to be the agent's,
// a thought folds away, a message the session sent through Spanwire says to whom and that it is kept there, and a notice is plain text.
import type { ComponentType } from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { assistantParts, PromptImage } from "@/app/sessions/[station]/[session]/SessionThread";
import { copyFor } from "@/components/copy";

const COPY = copyFor("en").session;
const PARTS = assistantParts(COPY);
const html = (part: unknown, props: Record<string, unknown>) => renderToStaticMarkup(createElement(part as ComponentType<Record<string, unknown>>, props));

describe("the session's own parts", () => {
  it("draws the agent's text and a thought as items of the turn", () => {
    const text = html(PARTS.Text, { type: "text", text: "Both **pass**." });
    expect(text).toMatch(/^<li[^>]*data-testid="timeline-agent"/);
    expect(text).toContain(`<span class="sr-only">${COPY.agent}</span>`);
    expect(text).toContain("<strong>pass</strong>");
    const thought = html(PARTS.Reasoning, { type: "reasoning", text: "It races the cookie." });
    expect(thought).toMatch(/^<li data-testid="timeline-thought"><details/);
    expect(thought).toContain(COPY.thought);
  });

  it("draws a message the session sent through Spanwire, and a notice", () => {
    const sent = { kind: "tool", key: "tool-1", status: "failed", output: "no such agent", sent: { to: "bea", text: "Done." } };
    const row = html(PARTS.data.by_name.sent, { name: "sent", data: sent });
    expect(row).toMatch(/^<li[^>]*data-testid="timeline-sent" data-status="failed"/);
    expect(row).toContain(COPY.keptOnSpanwire);
    expect(row).toContain("no such agent");
    expect(html(PARTS.data.by_name.notice, { name: "notice", data: { text: "Context compacted" } })).toBe(
      '<li class="text-sm text-muted-foreground">Context compacted</li>',
    );
  });

  it("draws an image of the person's prompt with a text for who can't see it", () => {
    const image = "data:image/png;base64,QUJD";
    expect(html(PromptImage, { image, t: COPY })).toMatch(new RegExp(`^<img src="${image}" alt="${COPY.sentImage}"`));
  });
});
