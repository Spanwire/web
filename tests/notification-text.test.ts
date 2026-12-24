// A notification's sentence (components/notifications/text.ts): the session in it is called by its label (#404), not its name.
import { describe, expect, it } from "vitest";
import { copyFor } from "@/components/copy";
import { headline } from "@/components/notifications/text";

const about = (session: { id: string; name: string; label: string } | null) => ({
  kind: "session.needs_you" as const,
  tone: "attention" as const,
  station: { id: "5e1f", name: "Mac" },
  session,
  agent: null,
  detail: null,
});

describe("a notification's sentence", () => {
  it("calls the session by its label, in either language", () => {
    const x = about({ id: "62d71690", name: "mac-personal-claude-8213", label: "say pong" });
    expect(headline(copyFor("en").notifications, x)).toBe("say pong on Mac needs you");
    expect(headline(copyFor("de").notifications, x)).toBe("say pong auf Mac braucht dich");
  });

  it("falls back to the name, then the id, when the label is empty", () => {
    expect(headline(copyFor("en").notifications, about({ id: "62d71690", name: "mac-personal-claude-8213", label: "" }))).toBe(
      "mac-personal-claude-8213 on Mac needs you",
    );
    expect(headline(copyFor("en").notifications, about({ id: "62d71690", name: "", label: "" }))).toBe("62d71690 on Mac needs you");
  });
});
