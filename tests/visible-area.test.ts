// The part of the page the on-screen keyboard leaves free (Spanwire/web #56): WKWebView covers the page with it and pans the page up, so the
// shell takes the height and the place of what stays visible. A page without a keyboard, or one the person zoomed into, stays as it is.
import { afterEach, describe, expect, it, vi } from "vitest";
import { followVisibleArea, visibleArea } from "@/components/shell/visible-area";

const PAGE = 844;

afterEach(() => {
  vi.useRealTimers();
});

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

/** A window with a visual viewport a test moves, a document whose focus a test moves, and the root's style and attributes as the page would have them. */
function fakeWindow() {
  const style = new Map<string, string>();
  const attributes = new Set<string>();
  const viewport = Object.assign(new EventTarget(), { height: PAGE, pageTop: 0, scale: 1 });
  // The composer's field: an input that takes text, so the keyboard is up while it has the focus.
  const field = { tagName: "INPUT", type: "text", scrollIntoView: vi.fn() };
  const documentElement = {
    clientHeight: PAGE,
    style: { setProperty: (k: string, v: string) => style.set(k, v), removeProperty: (k: string) => style.delete(k) },
    toggleAttribute: (k: string, on: boolean) => (on ? attributes.add(k) : attributes.delete(k)),
    hasAttribute: (k: string) => attributes.has(k),
  };
  const doc = Object.assign(new EventTarget(), { documentElement, activeElement: field as unknown as Element | null });
  const scrollTo = vi.fn();
  const win = { visualViewport: viewport, document: doc, scrollTo, setTimeout, clearTimeout } as unknown as Window;
  const move = (to: Partial<{ height: number; pageTop: number; scale: number }>, event = "resize") => {
    Object.assign(viewport, to);
    viewport.dispatchEvent(new Event(event));
  };
  /** The focus leaves the field for `to` (nothing by default): focusout fires first, and the next element takes the focus only after it. */
  const blur = (to: Element | null = null) => {
    doc.dispatchEvent(new Event("focusout"));
    doc.activeElement = to;
  };
  /** The focus comes to `el`, the field by default. */
  const focus = (el: Element = field as unknown as Element) => {
    doc.activeElement = el;
    doc.dispatchEvent(new Event("focusin"));
  };
  return { win, move, blur, focus, style, attributes, field, scrollTo };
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
    vi.useFakeTimers();
    const f = fakeWindow();
    const stop = followVisibleArea(f.win);
    f.move({ height: 508 });
    stop();
    expect(f.style.size).toBe(0);
    f.move({ height: 400 });
    expect(f.style.size).toBe(0);
    // The focus listeners go too: nothing a focus does after the stop writes the area again.
    f.blur();
    f.focus();
    vi.runAllTimers();
    expect(f.style.size).toBe(0);
  });

  it("does nothing in a browser without a visual viewport", () => {
    expect(() => followVisibleArea({} as Window)()).not.toThrow();
  });
});

describe("the keyboard's focus, though WKWebView reports no last resize (#62)", () => {
  it("gives the whole page back when the focus leaves the field", () => {
    vi.useFakeTimers();
    const f = fakeWindow();
    followVisibleArea(f.win);
    f.move({ height: 508, pageTop: 120 });
    expect(Object.fromEntries(f.style)).toEqual({ "--app-height": "508px", "--app-top": "120px", "--app-covered": "216px" });
    // The side bar's button takes the focus; WKWebView sends no last resize with the full height.
    f.blur();
    vi.runAllTimers();
    expect(f.style.size).toBe(0);
    expect(f.attributes.size).toBe(0);
  });

  it("takes the free height again when a field takes the focus back and the keyboard opens with it", () => {
    vi.useFakeTimers();
    const f = fakeWindow();
    followVisibleArea(f.win);
    f.move({ height: 508, pageTop: 120 });
    f.blur();
    vi.runAllTimers();
    expect(f.style.size).toBe(0);
    f.focus();
    f.move({ height: 508, pageTop: 120 });
    expect(Object.fromEntries(f.style)).toEqual({ "--app-height": "508px", "--app-top": "120px", "--app-covered": "216px" });
  });
});
