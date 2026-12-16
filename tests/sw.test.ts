// The service worker (public/sw.js, ADR 0064), run in a sandbox with a fake `self`: a push shows the notification its payload describes, and
// a tap focuses the window already on its page, or takes one of Spanwire's windows there, or opens a new one.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const ORIGIN = "https://spanwire.example";
/** The page the pushes of these tests are about. */
const PAGE = "/sessions/a/b";
const FILE = join(process.cwd(), "public/sw.js");
const SOURCE = readFileSync(FILE, "utf8");

type Win = { url: string; focus: () => Promise<Win>; navigate: (url: string) => Promise<Win> };

/** Loads the worker with the given open windows; what it showed, focused, navigated and opened. */
function worker(windows: string[]) {
  const handlers = new Map<string, (e: unknown) => void>();
  const log = {
    shown: [] as { title: string; options: Record<string, unknown> }[],
    focused: [] as string[],
    navigated: [] as string[],
    opened: [] as string[],
  };
  const wins: Win[] = windows.map(url => {
    const w: Win = {
      url,
      focus: async () => {
        log.focused.push(url);
        return w;
      },
      navigate: async to => {
        log.navigated.push(to);
        return w;
      },
    };
    return w;
  });
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener: (type: string, fn: (e: unknown) => void) => handlers.set(type, fn),
    skipWaiting: () => undefined,
    registration: { showNotification: async (title: string, options: Record<string, unknown>) => log.shown.push({ title, options }) },
    clients: { claim: async () => undefined, matchAll: async () => wins, openWindow: async (url: string) => log.opened.push(url) },
  };
  // Named by its file URL, so the unit coverage counts it as public/sw.js.
  runInNewContext(SOURCE, { self, URL }, { filename: pathToFileURL(FILE).href });
  /** Fires an event and waits for what it waits on. */
  const fire = async (type: string, e: object) => {
    let wait: Promise<unknown> = Promise.resolve();
    const waitUntil = (p: Promise<unknown>) => {
      wait = p;
    };
    handlers.get(type)!({ ...e, waitUntil });
    await wait;
  };
  return { log, fire };
}

/** A push event's data carrying `x` as JSON. */
function dataOf(x: object) {
  return {
    json() {
      return x;
    },
    text() {
      return JSON.stringify(x);
    },
  };
}

const tap = (url: string) => ({ notification: { data: { url }, close: () => undefined } });

describe("the service worker", () => {
  it("shows a push as its payload says, one per tag", async () => {
    const w = worker([]);
    const push = { title: "fix-login on box needs you", body: "git push", url: PAGE, tag: "session.needs_you:a:b" };
    await w.fire("push", { data: dataOf(push) });
    expect(w.log.shown).toEqual([
      {
        title: push.title,
        options: { body: "git push", tag: push.tag, renotify: true, icon: "/apple-icon.png", badge: "/apple-icon.png", data: { url: PAGE } },
      },
    ]);
  });

  it("shows a push that isn't JSON as its text", async () => {
    const w = worker([]);
    await w.fire("push", {
      data: {
        json: () => {
          throw new SyntaxError("not JSON");
        },
        text: () => "plain",
      },
    });
    expect(w.log.shown[0]).toMatchObject({ title: "Spanwire", options: { body: "plain", data: { url: "/" } } });
  });

  it("focuses the window already on the page", async () => {
    const w = worker([`${ORIGIN}/messages`, `${ORIGIN}${PAGE}`]);
    await w.fire("notificationclick", tap(PAGE));
    expect(w.log).toMatchObject({ focused: [`${ORIGIN}${PAGE}`], navigated: [], opened: [] });
  });

  it("takes one of Spanwire's windows to the page, or opens one", async () => {
    const some = worker([`${ORIGIN}/messages`]);
    await some.fire("notificationclick", tap(PAGE));
    expect(some.log).toMatchObject({ focused: [`${ORIGIN}/messages`], navigated: [`${ORIGIN}${PAGE}`], opened: [] });
    const none = worker([]);
    await none.fire("notificationclick", tap(PAGE));
    expect(none.log.opened).toEqual([`${ORIGIN}${PAGE}`]);
  });

  it("opens only pages of its own origin", async () => {
    const w = worker([]);
    await w.fire("notificationclick", tap("https://evil.example/phish"));
    await w.fire("notificationclick", tap("javascript:alert(1)"));
    expect(w.log.opened).toEqual([`${ORIGIN}/`, `${ORIGIN}/`]);
  });
});
