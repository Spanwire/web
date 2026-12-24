// The Messages chat's composer takes the session composer's keys (#303): its field announces Return, and its hint says Return sends and
// Ctrl+Return (⌘+Return on a Mac) makes a new line, in both languages.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Composer } from "@/app/messages/Composer";
import { copyFor } from "@/components/copy";

const html = (lang: "en" | "de") =>
  renderToStaticMarkup(
    createElement(Composer, {
      to: [{ agent: "builder", person: "sela" }],
      workspaces: [],
      label: "Message to builder",
      maxText: 100,
      onSent: () => {},
      t: copyFor(lang).chat,
    }),
  );

describe("the Messages composer's keys", () => {
  it("announces Return on its field and names the keys in its hint", () => {
    const page = html("en");
    expect(page).toMatch(/<textarea[^>]*aria-keyshortcuts="Enter"/);
    expect(page).toContain("Return sends, Ctrl+Return makes a new line");
  });

  it("names them in German too", () => {
    expect(html("de")).toContain("Enter sendet, Strg+Enter macht eine neue Zeile");
  });
});
