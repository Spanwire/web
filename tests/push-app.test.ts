// The iPhone app's half of the push card (Spanwire/spanwire#464, step 3): the bridge's detection, the token this iPhone remembers,
// the pure decisions apple.ts makes, and the card's markup in the app's states — on, off, and the server that does not push.
import { DisplaySettings } from "next-app-kit-ui";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PushCard } from "@/app/account/PushCard";
import { appleRead, forgetToken, pushBridge, rememberedToken, rememberToken, thisDevice, type PushDevice } from "@/app/account/apple";
import { pushCopy } from "@/app/account/useAccountPage";
import { copyFor } from "@/components/copy";
import { FORMAT } from "@/components/dates";
import type { ReadPushOk } from "@/client/hub-types";

const T = pushCopy(copyFor("en").notifications.push);

const IPHONE: PushDevice = {
  id: "dev-1",
  kind: "apple",
  endpoint: null,
  token: "abc123",
  environment: "production",
  lang: "en",
  createdAt: "2026-12-01T10:00:00Z",
};
const BROWSER: PushDevice = {
  id: "dev-2",
  kind: "web",
  endpoint: "https://push.example/e",
  token: null,
  environment: null,
  lang: "de",
  createdAt: "2026-11-01T10:00:00Z",
};

/** The hub's answer as the app's branch reads it. */
const PUSH_READ: ReadPushOk = { publicKey: "key", apple: true, devices: [IPHONE, BROWSER] };

/** A storage that keeps its values in a Map, for the token store's tests. */
function fakeStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

/** The app's window, with the push bridge as given; the storage too, so the token store works. */
function inTheApp(bridge?: { apple: { on: (lang: string) => Promise<string>; off: () => Promise<void> } }) {
  vi.stubGlobal("window", { spanwireNative: { hub: { push: bridge } } });
  const storage = fakeStorage();
  vi.stubGlobal("localStorage", storage);
  return storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Rendered as the account page renders it, with the display settings around it. */
const html = (el: ReactElement) =>
  renderToStaticMarkup(
    createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" }, format: FORMAT } as Parameters<typeof DisplaySettings>[0], el),
  );

describe("pushBridge", () => {
  it("is the app's bridge when the app has one", () => {
    const bridge = { apple: { on: async () => "abc123", off: async () => {} } };
    inTheApp(bridge);
    expect(pushBridge()).toBe(bridge.apple);
  });

  it("is undefined in a window without the app's bridge", () => {
    vi.stubGlobal("window", {});
    expect(pushBridge()).toBeUndefined();
  });
});

describe("the token store", () => {
  it("remembers what on resolved with, and forgets it again", () => {
    const storage = inTheApp();
    expect(rememberedToken()).toBeNull();
    rememberToken("abc123");
    expect(rememberedToken()).toBe("abc123");
    expect(storage.values.get("spanwire:apple:push:token")).toBe("abc123");
    forgetToken();
    expect(rememberedToken()).toBeNull();
  });
});

describe("thisDevice", () => {
  it("is the apple device whose token the page remembers", () => {
    expect(thisDevice([IPHONE, BROWSER], "abc123")).toBe(IPHONE);
  });

  it("is null with no token, a token among the browsers, or a token the hub no longer knows", () => {
    expect(thisDevice([IPHONE, BROWSER], null)).toBeNull();
    expect(thisDevice([IPHONE, BROWSER], "dev-2")).toBeNull();
    expect(thisDevice([BROWSER], "abc123")).toBeNull();
  });
});

describe("appleRead", () => {
  it("leaves the browser's own state to decide outside the app", () => {
    expect(appleRead(PUSH_READ, false, "abc123")).toBeNull();
  });

  it("reads the server as not pushing to iPhones when the hub says so or the read was refused", () => {
    expect(appleRead({ ...PUSH_READ, apple: false }, true, "abc123")).toBe("serverOff");
    expect(appleRead(null, true, "abc123")).toBe("serverOff");
  });

  it("lists the hub's devices, with this iPhone's when its token is among them", () => {
    expect(appleRead(PUSH_READ, true, "abc123")).toEqual({ devices: [IPHONE, BROWSER], thisDevice: IPHONE });
    expect(appleRead(PUSH_READ, true, null)).toEqual({ devices: [IPHONE, BROWSER], thisDevice: null });
  });
});

describe("the push card in the app", () => {
  it("shows the on-state, the devices with this one marked, and their Remove", () => {
    const markup = html(
      createElement(PushCard, { t: T, push: { state: "appOn", busy: false, devices: [IPHONE, BROWSER], thisDevice: IPHONE, act: () => {} } }),
    );
    expect(markup).toContain("On for this device");
    expect(markup).toContain(T.devicesTitle);
    expect(markup).toContain(T.deviceIphone);
    expect(markup).toContain(T.deviceBrowser);
    expect(markup).toContain(`>${T.thisDevice}<`);
    expect(markup).toContain("On since");
    expect(markup).toContain('aria-label="Remove iPhone"');
    expect(markup).toContain('aria-label="Remove Browser"');
    expect(markup).toContain(T.test);
  });

  it("shows the off-state with the hub's devices and no marker", () => {
    const markup = html(createElement(PushCard, { t: T, push: { state: "appOff", busy: false, devices: [BROWSER], thisDevice: null, act: () => {} } }));
    expect(markup).toContain("Off for this device");
    expect(markup).toContain(T.turnOn);
    expect(markup).toContain(T.devicesTitle);
    expect(markup).not.toContain(`>${T.thisDevice}<`);
  });

  it("says the server does not push to iPhones, with no buttons and no devices", () => {
    const markup = html(createElement(PushCard, { t: T, push: { state: "serverOff", busy: false, devices: [], thisDevice: null, act: () => {} } }));
    expect(markup).toContain(T.serverOff);
    expect(markup).not.toContain("push-state");
    expect(markup).not.toContain(T.devicesTitle);
  });

  it("keeps the browser's intro and no device list outside the app", () => {
    const markup = html(createElement(PushCard, { t: T, push: { state: "off", busy: false, act: () => {} } }));
    expect(markup).toContain(T.intro);
    expect(markup).not.toContain(T.appIntro);
    expect(markup).not.toContain(T.devicesTitle);
  });
});
