// The Markdown a driven session's conversation shows (#268): every element GitHub's Markdown has comes out as HTML, links open in a new
// tab without handing over the page, and raw HTML stays text.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "@/components/Markdown";

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text }));

describe("Markdown", () => {
  it("draws GitHub's Markdown as HTML", () => {
    const out = html("# Title\n\n**bold** and `code`\n\n- one\n\n1. first\n\n> quoted\n\n---\n\n```sh\nnpm test\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |");
    for (const tag of [
      "<h1",
      "<strong>bold</strong>",
      "<code>code</code>",
      "<ul>",
      "<ol>",
      "<blockquote>",
      "<hr",
      "<pre><code",
      "<table>",
      "<th>a</th>",
      "<td>1</td>",
    ]) {
      expect(out).toContain(tag);
    }
  });

  it("opens a link in a new tab without handing over the page", () => {
    expect(html("[the docs](https://docs.spanwire.app)")).toContain(
      '<a href="https://docs.spanwire.app" target="_blank" rel="noreferrer noopener">the docs</a>',
    );
  });

  it("keeps raw HTML as text", () => {
    expect(html('<img src=x onerror="alert(1)">')).not.toContain("<img");
  });
});
