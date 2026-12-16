// Notifications on this device (ADR 0064, #316): where this browser stands with Web Push, and turning it on or off and sending the test
// notification, through the hub's push operations.
import { useCallback, useEffect, useState } from "react";
import { call, type Answer } from "@/client/hub";
import { useToast } from "@/components/shell/Toasts";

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
  failed: string;
};

/** Where this device stands. */
export type PushState = "loading" | "unsupported" | "ios" | "serverOff" | "denied" | "off" | "on";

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

/** What a button does. */
export type Act = "on" | "off" | "test";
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

/** The card's state and its buttons' action. */
export type Push = { state: PushState; busy: boolean; act: (what: Act) => void };

/** This device's state, with the hub's push key read first, and the buttons' action. */
export function usePush(t: PushCopy, lang: string): Push {
  const [state, setState] = useState<PushState>("loading");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const say = useToast();
  useEffect(() => {
    void call("readPush")
      .then(r => {
        const key = r.ok ? r.value.publicKey : null;
        setPublicKey(key);
        return stateNow(key);
      })
      .then(setState, () => setState("unsupported"));
  }, []);
  const act = useCallback(
    (what: Act) => {
      setBusy(true);
      perform(t, what, publicKey ?? "", lang)
        .then(r => {
          if (r.state) {
            setState(r.state);
          }
          say(r.ok, r.text);
        })
        .finally(() => setBusy(false));
    },
    [t, publicKey, lang, say],
  );
  return { state, busy, act };
}
