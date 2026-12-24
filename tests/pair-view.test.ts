// The Pair page's parts (#398): the folders a station reports, and the ends the page comes to, each with the way on from there.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";

// Link moves through the app's router; rendered on its own, there is none.
vi.mock("@/client/navigation", () => {
  const router = {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  };
  function useRouter() {
    return router;
  }
  return { useRouter };
});

const { Another, Ending, Folders } = await import("@/app/pair/PairView");

const C = copyFor("en");
const T = C.pair;

/** Text as React writes it into markup. */
const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");

describe("the Pair page's parts", () => {
  it("lists the folders one per line, and says None without any", () => {
    expect(renderToStaticMarkup(createElement(Folders, { roots: [], none: T.noRoots }))).toBe(T.noRoots);
    const list = renderToStaticMarkup(createElement(Folders, { roots: ["/home/you/projects", "/srv/work"], none: T.noRoots }));
    expect(list).toMatch(/^<ul[^>]*>/);
    expect(list.match(/<li /g)).toHaveLength(2);
    expect(list).toContain("/home/you/projects");
    expect(list).toContain("/srv/work");
  });

  it("links back to the field for another code", () => {
    expect(renderToStaticMarkup(createElement(Another, { t: T }))).toMatch(new RegExp(`<a[^>]*href="/pair"[^>]*>${T.another}</a>`));
  });
});

describe("the Pair page's ends", () => {
  it("ends added with a link to the station", () => {
    const added = renderToStaticMarkup(createElement(Ending, { step: { step: "added", station: { id: "st 1", name: "paired-box" }, handle: "ada" }, c: C }));
    expect(added).toContain(escaped("confirm that @ada approved it"));
    expect(added).toContain('href="/sessions/st%201"');
    expect(added).toContain("Open paired-box");
    expect(added).not.toContain(T.another);
  });

  it("ends gone or failed with the way back to the field, and refused without it", () => {
    const gone = renderToStaticMarkup(createElement(Ending, { step: { step: "gone" }, c: C }));
    expect(gone).toContain(escaped(T.gone));
    expect(gone).toContain(T.another);

    const failed = renderToStaticMarkup(
      createElement(Ending, { step: { step: "failed", refusal: { status: 409, error: "the name is taken", code: "conflict" } }, c: C }),
    );
    expect(failed).toContain(escaped(C.failed));
    expect(failed).toContain(T.another);

    const refused = renderToStaticMarkup(createElement(Ending, { step: { step: "refused" }, c: C }));
    expect(refused).toContain(escaped(T.refused));
    expect(refused).not.toContain(T.another);
  });
});
