// The iPhone app's half of notifications (Spanwire/spanwire#464, step 3), as the Account page sees it: the app's push bridge on
// window.spanwireNative.hub (client/hub.ts), the device token this iPhone remembers in its own storage, and the pure decisions the push
// hook makes with them — which of the hub's devices is this iPhone's, and what the app's branch makes of GET /me/push. The app itself
// registers the token with the hub (Spanwire/native's push.rs, at each start while notifications are on); the page only turns them on
// or off through the bridge and reads the devices back.

import type { NativePush } from "@/client/hub";
import type { ReadPushOk } from "@/client/hub-types";

/** One of the person's devices with push on, as GET /me/push lists it: an iPhone's has a token and no endpoint, a browser's the reverse. */
export type PushDevice = ReadPushOk["devices"][number];

/** Where this iPhone keeps its device token, so the next read knows which of the hub's devices is its own. */
const TOKEN_KEY = "spanwire:apple:push:token";

/**
 * The app's Apple-push bridge, when the page runs in Spanwire's iPhone app built with notifications (Spanwire/native's bridge.js):
 * `on` asks the person, registers the device with Apple and gives the hub its token, resolving with it; `off` takes the token back.
 * Undefined in a browser and in an app built without them, where the card keeps the browser's Web Push way.
 */
export function pushBridge(): NativePush["apple"] | undefined {
  return typeof window === "undefined" ? undefined : window.spanwireNative?.hub?.push?.apple;
}

/** The device token this iPhone last turned notifications on with; null when it never did, or when storage refuses. */
export function rememberedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Remembers the token `on` resolved with, so the next read knows which device is this iPhone's. */
export function rememberToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Private windows may refuse storage; the on-state then reads as off until the token is remembered again.
  }
}

/** Forgets the token: notifications are off for this iPhone, or its device is gone from the hub. */
export function forgetToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing to forget when storage refuses; the read's devices decide the state either way.
  }
}

/** The device that is this iPhone: the apple one whose token the page remembers; null when none does (off, or the hub dropped it). */
export function thisDevice(devices: PushDevice[], token: string | null): PushDevice | null {
  return token === null ? null : (devices.find(d => d.kind === "apple" && d.token === token) ?? null);
}

/** What the app's branch makes of GET /me/push: the devices to show and which is this iPhone's, or that the server does not push to iPhones. */
export type AppRead = { devices: PushDevice[]; thisDevice: PushDevice | null } | "serverOff";

/**
 * The app's branch's decision on the hub's answer: null when the page does not run in the app, where the browser's own state decides;
 * "serverOff" when the server does not push to iPhones or the read was refused, as in the browser; else the devices, with the one that
 * is this iPhone's when its token is among them.
 */
export function appleRead(value: ReadPushOk | null, inApp: boolean, token: string | null): AppRead | null {
  if (!inApp) {
    return null;
  }
  if (value === null || !value.apple) {
    return "serverOff";
  }
  return { devices: value.devices, thisDevice: thisDevice(value.devices, token) };
}
