// Notifications on this device (ADR 0064, Spanwire/spanwire#464): where this browser stands with Web Push, and turning it on or off and
// sending the test notification, through the hub's push operations. In Spanwire's iPhone app with notifications (apple.ts), the app's
// bridge does the turning, the test reaches the iPhone through Apple's push service, and the hub's devices are listed with their Remove.
import { useCallback, useEffect, useState } from "react";
import { call, type Answer, type NativePush } from "@/client/hub";
import type { ReadPushOk } from "@/client/hub-types";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { appleRead, forgetToken, pushBridge, rememberedToken, rememberToken, type PushDevice } from "./apple";

/** The card's strings, plain. */
export type PushCopy = {
  title: string;
  intro: string;
  on: string;
  off: string;
  turnOn: string;
  turnOff: string;
  test: string;
  testSent: string;
  turnedOn: string;
  turnedOff: string;
  serverOff: string;
  unsupported: string;
  denied: string;
  iosTitle: string;
  iosSteps: string;
  appIntro: string;
  devicesTitle: string;
  thisDevice: string;
  since: string;
  deviceIphone: string;
  deviceBrowser: string;
  remove: string;
  removeDevice: string;
  removeTitle: string;
  removeText: string;
  removeKeep: string;
  deviceRemoved: string;
  failed: string;
};

/** Where this device stands: the app's branch (appOff, appOn) when the page runs in Spanwire's iPhone app with notifications. */
export type PushState = "loading" | "unsupported" | "ios" | "serverOff" | "denied" | "off" | "on" | "appOff" | "appOn";

/** What the copy calls a device: its kind's name. */
export const kindName = (t: PushCopy, device: PushDevice): string => (device.kind === "apple" ? t.deviceIphone : t.deviceBrowser);

/** What a push operation answered: done, or the hub's words. */
type PushDone = { ok: true } | { ok: false; error: string };
const doneOf = (r: Answer<unknown>): PushDone => (r.ok ? { ok: true } : { ok: false, error: r.error });
const pushOn = async (device: { endpoint: string; keys: { p256dh: string; auth: string }; lang: string }) => doneOf(await call("turnOnPush", { body: device }));
const pushOff = async (endpoint: string) => doneOf(await call("turnOffPush", { query: { endpoint } }));
const pushTest = async (endpoint: string) => doneOf(await call("testPush", { body: { endpoint } }));

/** The service worker that shows pushes (public/sw.js). */
const WORKER = "/sw.js";

/** An iPhone or iPad (an iPad says it is a Mac, but has touch). */
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/** Opened from the Home Screen rather than in a browser tab. */
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** The VAPID public key as the bytes PushManager.subscribe wants. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

/** This browser's push subscription, the service worker registered first; null when there is none. */
async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.register(WORKER, { scope: "/" });
  return reg.pushManager.getSubscription();
}

/** Where this device stands, before anything is asked. */
async function stateNow(publicKey: string | null): Promise<PushState> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIos() && !standalone()) {
    return "ios";
  }
  if (!supported) {
    return "unsupported";
  }
  if (!publicKey) {
    return "serverOff";
  }
  if (Notification.permission === "denied") {
    return "denied";
  }
  return (await currentSubscription()) ? "on" : "off";
}

/** Asks for permission (iOS asks only after a tap), subscribes afresh and tells Spanwire; the new state, or the refusal. */
async function subscribe(publicKey: string, lang: string): Promise<{ state: PushState; done: PushDone }> {
  if ((await Notification.requestPermission()) !== "granted") {
    return { state: "denied", done: { ok: true } };
  }
  await currentSubscription().then(old => old?.unsubscribe());
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  const json = sub.toJSON();
  const done = await pushOn({ endpoint: sub.endpoint, keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" }, lang });
  if (!done.ok) {
    await sub.unsubscribe();
  }
  return { state: done.ok ? "on" : "off", done };
}

/** Tells Spanwire, then drops the browser's subscription. */
async function unsubscribe(): Promise<PushDone> {
  const sub = await currentSubscription();
  if (!sub) {
    return { ok: true };
  }
  const done = await pushOff(sub.endpoint);
  await sub.unsubscribe();
  return done;
}

/** The test notification for this device. */
async function sendTest(): Promise<PushDone> {
  const sub = await currentSubscription();
  return sub ? pushTest(sub.endpoint) : { ok: false, error: "" };
}

/** What a button does: the app's branch also removes one of the hub's devices, by the device it is given. */
export type Act = "on" | "off" | "test" | "remove";
/** What an action led to: the new state (unchanged when left out), and the toast. */
type Result = { state?: PushState; ok: boolean; text: string };

/** Does what a button asks; never throws. */
async function perform(t: PushCopy, what: Act, publicKey: string, lang: string): Promise<Result> {
  const failed = (d: PushDone): Result => ({ ok: false, text: `${t.failed}: ${d.ok ? "" : d.error}` });
  try {
    if (what === "on") {
      const r = await subscribe(publicKey, lang);
      if (!r.done.ok) {
        return { ...failed(r.done), state: r.state };
      }
      return r.state === "on" ? { state: "on", ok: true, text: t.turnedOn } : { state: r.state, ok: false, text: t.denied };
    }
    const done = what === "off" ? await unsubscribe() : await sendTest();
    if (!done.ok) {
      return failed(done);
    }
    return what === "off" ? { state: "off", ok: true, text: t.turnedOff } : { ok: true, text: t.testSent };
  } catch (e) {
    return { ok: false, text: `${t.failed}: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** The app's branch's on, off and test: the bridge turns them for this iPhone, the test reaches it through Apple's push service. */
export async function appStep(what: Act, bridge: NativePush["apple"], t: PushCopy, lang: string, mine: PushDevice | null): Promise<Result> {
  const failed = (error: string): Result => ({ ok: false, text: `${t.failed}: ${error}` });
  try {
    if (what === "on") {
      rememberToken(await bridge.on(lang));
      return { ok: true, text: t.turnedOn };
    }
    if (what === "off") {
      await bridge.off();
      forgetToken();
      return { ok: true, text: t.turnedOff };
    }
    if (mine === null) {
      return failed("");
    }
    const done = doneOf(await call("testPush", { body: { id: mine.id } }));
    return done.ok ? { ok: true, text: t.testSent } : failed(done.error);
  } catch (e) {
    return failed(e instanceof Error ? e.message : String(e));
  }
}

/**
 * Takes one of the hub's devices off the list. This iPhone's own row goes through the bridge — the app remembers that notifications are
 * on and registers its token again at every start, so removing the device alone would bring it back — and every other through the hub.
 */
export async function removeStep(t: PushCopy, device: PushDevice, mine: PushDevice | null, bridge?: NativePush["apple"]): Promise<Result> {
  try {
    if (mine?.id === device.id && bridge !== undefined) {
      await bridge.off();
      forgetToken();
      return { ok: true, text: fill(t.deviceRemoved, { name: kindName(t, device) }) };
    }
    const done = doneOf(await call("removePushDevice", { params: { device: device.id } }));
    if (!done.ok) {
      return { ok: false, text: `${t.failed}: ${done.error}` };
    }
    if (mine?.id === device.id) {
      forgetToken();
    }
    return { ok: true, text: fill(t.deviceRemoved, { name: kindName(t, device) }) };
  } catch (e) {
    return { ok: false, text: `${t.failed}: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** The card's state, the app's branch's devices, and the buttons' action. */
export type Push = {
  state: PushState;
  busy: boolean;
  devices?: PushDevice[];
  thisDevice?: PushDevice | null;
  act: (what: Act, device?: PushDevice) => void;
};

/** This device's state, with the hub's push state read first, and the buttons' action. */
export function usePush(t: PushCopy, lang: string): Push {
  const [state, setState] = useState<PushState>("loading");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [devices, setDevices] = useState<PushDevice[] | undefined>(undefined);
  const [thisDevice, setThisDevice] = useState<PushDevice | null>(null);
  const [busy, setBusy] = useState(false);
  const say = useToast();

  // What a readPush answer makes of the card: the app's branch's devices, or this browser's own state.
  const apply = useCallback((r: Answer<ReadPushOk>) => {
    const value = r.ok ? r.value : null;
    const bridge = pushBridge();
    const token = bridge === undefined ? null : rememberedToken();
    const app = appleRead(value, bridge !== undefined, token);
    if (app !== null) {
      if (app === "serverOff") {
        setState("serverOff");
        setDevices([]);
        setThisDevice(null);
        return;
      }
      setState(app.thisDevice === null ? "appOff" : "appOn");
      setDevices(app.devices);
      setThisDevice(app.thisDevice);
      return;
    }
    const key = value?.publicKey ?? null;
    setPublicKey(key);
    void stateNow(key).then(setState);
  }, []);

  const read = useCallback(async () => {
    try {
      apply(await call("readPush"));
    } catch {
      setState("unsupported");
    }
  }, [apply]);

  useEffect(() => {
    void call("readPush").then(apply, () => setState("unsupported"));
  }, [apply]);

  const act = useCallback(
    (what: Act, device?: PushDevice) => {
      setBusy(true);
      const bridge = pushBridge();
      let step: Promise<Result>;
      if (device !== undefined) {
        step = removeStep(t, device, thisDevice, bridge);
      } else if (bridge !== undefined) {
        step = appStep(what, bridge, t, lang, thisDevice);
      } else {
        step = perform(t, what, publicKey ?? "", lang);
      }
      step
        .then(r => {
          if (r.state) {
            setState(r.state);
          }
          say(r.ok, r.text);
          if (device !== undefined || bridge !== undefined) {
            void read();
          }
        })
        .finally(() => setBusy(false));
    },
    [t, publicKey, lang, thisDevice, say, read],
  );
  return { state, busy, devices, thisDevice, act };
}
