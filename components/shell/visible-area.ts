// The part of the page the on-screen keyboard leaves free (Spanwire/web #56). Chromium shrinks the page for the keyboard
// (interactive-widget in index.html); Safari and the iPhone app's WKWebView lay the keyboard over it and pan the page up instead, header
// and all. So while a keyboard covers the page, the shell takes the height and the place of what stays visible (globals.css: --app-height,
// --app-top, --app-covered), and the page is panned back.
// The keyboard is only there while an editable field has the focus (#62), so the focus decides whether the area stands: when it leaves
// the field, WKWebView sends no last resize with the full height, and the side bar would stay as short as the keyboard left it.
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

/** Kinds of input that never bring up the keyboard: a tick, a slider, a file picker. */
const NO_KEYS = new Set(["checkbox", "radio", "button", "submit", "reset", "file", "range", "color", "image", "hidden"]);

/** Whether an element takes text — a field, a search box, anything editable: the only focus the phone's keyboard belongs to (#62). */
function takesText(el: Element | null): boolean {
  if (!el) {
    return false;
  }
  const node = el as HTMLElement;
  if (node.isContentEditable) {
    return true;
  }
  const tag = node.tagName.toLowerCase();
  if (tag === "textarea") {
    return true;
  }
  if (tag !== "input") {
    return false;
  }
  return !NO_KEYS.has((node as HTMLInputElement).type.toLowerCase());
}

/** Keeps the shell in the visible part of the page until the returned function is called. Only for pages that scroll inside the shell: it undoes the window's own scroll. */
export function followVisibleArea(win: Window): () => void {
  const viewport = win.visualViewport;
  if (!viewport) {
    return () => {};
  }
  const doc = win.document;
  const root = doc.documentElement;
  let height = Infinity;
  let pending: number | undefined;
  const apply = () => {
    // The keyboard is only there while an editable field has the focus: with none, the page is the browser's own height again.
    const area = takesText(doc.activeElement) ? visibleArea(viewport, root.clientHeight) : null;
    write(root, area);
    if (!zoomed(viewport.scale) && viewport.pageTop > 0) {
      win.scrollTo(0, 0);
    }
    // The page just got shorter: a field low on it would now be below its edge.
    if (area && area.height < height) {
      doc.activeElement?.scrollIntoView({ block: "nearest" });
    }
    height = area?.height ?? Infinity;
  };
  const onfocusout = () => {
    // The next element takes the focus only after the event, so look again once it has arrived.
    win.clearTimeout(pending);
    pending = win.setTimeout(apply, 0);
  };
  viewport.addEventListener("resize", apply);
  viewport.addEventListener("scroll", apply);
  doc.addEventListener("focusin", apply);
  doc.addEventListener("focusout", onfocusout);
  return () => {
    viewport.removeEventListener("resize", apply);
    viewport.removeEventListener("scroll", apply);
    doc.removeEventListener("focusin", apply);
    doc.removeEventListener("focusout", onfocusout);
    win.clearTimeout(pending);
    write(root, null);
  };
}

/** The shell keeps to the visible part of the page while it is shown. */
export const useVisibleArea = () => useEffect(() => followVisibleArea(window), []);
