// The part of the page the on-screen keyboard leaves free (Spanwire/web #56). Chromium shrinks the page for the keyboard
// (interactive-widget in index.html); Safari and the iPhone app's WKWebView lay the keyboard over it and pan the page up instead, header
// and all. So while a keyboard covers the page, the shell takes the height and the place of what stays visible (globals.css: --app-height,
// --app-top, --app-covered), and the page is panned back.
import { useEffect } from "react";

/** What of the page is visible: its height, how far down the page it starts, and how much of the page's foot is covered; in pixels. */
export type Area = { height: number; top: number; covered: number };

/** The least a keyboard, or the bar over a hardware one, covers; less than that is rounding or a browser's own bars. */
const LEAST = 40;

/** Whether the person zoomed into the page: it then stays where they moved it. */
const zoomed = (scale: number) => scale > 1.01;

/** The visible part of a page `pageHeight` tall while a keyboard covers some of it; null for the whole page, or one the person zoomed into. */
export function visibleArea({ height, pageTop, scale }: Pick<VisualViewport, "height" | "pageTop" | "scale">, pageHeight: number): Area | null {
  if (zoomed(scale) || pageHeight - height < LEAST) {
    return null;
  }
  const top = Math.max(0, pageTop);
  return { height, top, covered: Math.max(0, pageHeight - top - height) };
}

/** Writes the visible area on the root for globals.css; null takes it away, and the page is the browser's own height again. */
function write(root: HTMLElement, area: Area | null) {
  root.toggleAttribute("data-keyboard", area !== null);
  const sizes = { "--app-height": area?.height, "--app-top": area?.top, "--app-covered": area?.covered };
  for (const [name, px] of Object.entries(sizes)) {
    if (px === undefined) {
      root.style.removeProperty(name);
    } else {
      root.style.setProperty(name, `${px}px`);
    }
  }
}

/** Keeps the shell in the visible part of the page until the returned function is called. Only for pages that scroll inside the shell: it undoes the window's own scroll. */
export function followVisibleArea(win: Window): () => void {
  const viewport = win.visualViewport;
  if (!viewport) {
    return () => {};
  }
  const root = win.document.documentElement;
  let height = Infinity;
  const apply = () => {
    const area = visibleArea(viewport, root.clientHeight);
    write(root, area);
    if (!zoomed(viewport.scale) && viewport.pageTop > 0) {
      win.scrollTo(0, 0);
    }
    // The page just got shorter: a field low on it would now be below its edge.
    if (area && area.height < height) {
      win.document.activeElement?.scrollIntoView({ block: "nearest" });
    }
    height = area?.height ?? Infinity;
  };
  viewport.addEventListener("resize", apply);
  viewport.addEventListener("scroll", apply);
  return () => {
    viewport.removeEventListener("resize", apply);
    viewport.removeEventListener("scroll", apply);
    write(root, null);
  };
}

/** The shell keeps to the visible part of the page while it is shown. */
export const useVisibleArea = () => useEffect(() => followVisibleArea(window), []);
