// The one empty Workspaces state (#64): the same card, with the same words, wherever a page shows that there is no workspace yet.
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

const { NoWorkspaceCard } = await import("@/components/shell/NoWorkspaceCard");

describe("the one empty Workspaces state", () => {
  it("says what a workspace is and offers to make one, in the words the start page uses", () => {
    const t = copyFor("en");
    const card = renderToStaticMarkup(createElement(NoWorkspaceCard, { t }));
    expect(card).toContain(t.grid.emptyTitle);
    expect(card).toContain(t.grid.emptyBody);
    expect(card).toContain(t.grid.makeWorkspace);
    expect(card).toMatch(new RegExp(`<a[^>]*href="/workspaces\\?new=workspace"[^>]*>`));
  });

  it("says the same in German", () => {
    const t = copyFor("de");
    const card = renderToStaticMarkup(createElement(NoWorkspaceCard, { t }));
    expect(card).toContain(t.grid.emptyTitle);
    expect(card).toContain(t.grid.emptyBody);
    expect(card).toContain(t.grid.makeWorkspace);
  });
});
