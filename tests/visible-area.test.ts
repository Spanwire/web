// The part of the page the on-screen keyboard leaves free (Spanwire/web #56): WKWebView covers the page with it and pans the page up, so the
// shell takes the height and the place of what stays visible. A page without a keyboard, or one the person zoomed into, stays as it is.
import { describe, expect, it, vi } from "vitest";
import { followVisibleArea, visibleArea } from "@/components/shell/visible-area";

const PAGE = 844;

describe("the visible area", () => {
  it("is what the keyboard leaves free, where the page was panned to", () => {
    expect(visibleArea({ height: 508, pageTop: 120, scale: 1 }, PAGE)).toEqual({ height: 508, top: 120, covered: 216 });
    expect(visibleArea({ height: 508, pageTop: 0, scale: 1 }, PAGE)).toEqual({ height: 508, top: 0, covered: 336 });
  });

  it("is the whole page without a keyboard, with a browser's bars coming and going, and while the person zooms", () => {
    expect(visibleArea({ height: PAGE, pageTop: 0, scale: 1 }, PAGE)).toBeNull();
    expect(visibleArea({ height: PAGE - 20, pageTop: 0, scale: 1 }, PAGE)).toBeNull();
    expect(visibleArea({ height: PAGE + 80, pageTop: 0, scale: 1 }, PAGE)).toBeNull();
    expect(visibleArea({ height: 422, pageTop: 100, scale: 2 }, PAGE)).toBeNull();
  });
});

/** A window with a visual viewport a test moves, and the root's style and attributes as the page would have them. */
function fakeWindow() {
  const style = new Map<string, string>();
  const attributes = new Set<string>();
  const viewport = Object.assign(new EventTarget(), { height: PAGE, pageTop: 0, scale: 1 });
  const field = { scrollIntoView: vi.fn() };
  const documentElement = {
    clientHeight: PAGE,
    style: { setProperty: (k: string, v: string) => style.set(k, v), removeProperty: (k: string) => style.delete(k) },
    toggleAttribute: (k: string, on: boolean) => (on ? attributes.add(k) : attributes.delete(k)),
    hasAttribute: (k: string) => attributes.has(k),
  };
  const scrollTo = vi.fn();
  const win = { visualViewport: viewport, document: { documentElement, activeElement: field }, scrollTo } as unknown as Window;
  const move = (to: Partial<{ height: number; pageTop: number; scale: number }>, event = "resize") => {
    Object.assign(viewport, to);
    viewport.dispatchEvent(new Event(event));
  };
  return { win, move, style, attributes, field, scrollTo };
}

describe("following the visible area", () => {
  it("gives the page the free height while the keyboard is open, brings the focused field into it, and undoes the pan", () => {
    const f = fakeWindow();
    followVisibleArea(f.win);
    expect(f.style.size).toBe(0);
    f.move({ height: 508, pageTop: 120 });
    expect(Object.fromEntries(f.style)).toEqual({ "--app-height": "508px", "--app-top": "120px", "--app-covered": "216px" });
    expect(f.attributes.has("data-keyboard")).toBe(true);
    expect(f.scrollTo).toHaveBeenCalledWith(0, 0);
    expect(f.field.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
  });

  it("brings the field into view once, not on every pan", () => {
    const f = fakeWindow();
    followVisibleArea(f.win);
    f.move({ height: 508 });
    f.move({ pageTop: 10 }, "scroll");
    expect(f.field.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("gives the whole page back when the keyboard closes, and a pan it leaves behind goes too", () => {
    const f = fakeWindow();
    followVisibleArea(f.win);
    f.move({ height: 508 });
    f.move({ height: PAGE, pageTop: 24 });
    expect(f.style.size).toBe(0);
    expect(f.attributes.size).toBe(0);
    expect(f.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("leaves a zoomed page where the person moved it", () => {
    const f = fakeWindow();
    followVisibleArea(f.win);
    f.move({ height: 422, pageTop: 100, scale: 2 });
    expect(f.style.size).toBe(0);
    expect(f.scrollTo).not.toHaveBeenCalled();
  });

  it("stops, and leaves nothing behind", () => {
    const f = fakeWindow();
    const stop = followVisibleArea(f.win);
    f.move({ height: 508 });
    stop();
    expect(f.style.size).toBe(0);
    f.move({ height: 400 });
    expect(f.style.size).toBe(0);
  });

  it("does nothing in a browser without a visual viewport", () => {
    expect(() => followVisibleArea({} as Window)()).not.toThrow();
  });
});
