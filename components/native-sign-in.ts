// Signing in inside Spanwire's app (#316, #318; Spanwire/native): the app's bundled UI never shows the hub's sign-in or consent pages. It
// asks the app, which signs in in the system browser and comes back to its loopback port (RFC 8252), so the person's password never enters
// the app's web view. The /sign-in page of the app's build is this one button, and back to where the person was after it.
import { useCallback, useState } from "react";
import { nativeHub } from "@/client/hub";

/** Where signing in stands: not started, waiting for the browser, or it failed (the app's reason). */
export type NativeSignIn = { state: "idle" } | { state: "waiting" } | { state: "failed"; error: string };

/** Where to go after signing in: `next` when it is a path of this app, else the start page. */
export function afterSignIn(search: string): string {
  const next = new URLSearchParams(search).get("next") ?? "";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/** Signs in through the app, then loads `afterSignIn(search)` in full, so every page reads again as the person. */
export async function signInThroughApp(search: string, go: (href: string) => void = href => window.location.assign(href)): Promise<NativeSignIn> {
  const hub = nativeHub();
  if (!hub) {
    return { state: "failed", error: "not in Spanwire's app" };
  }
  try {
    await hub.signIn();
  } catch (e) {
    return { state: "failed", error: e instanceof Error ? e.message : String(e) };
  }
  go(afterSignIn(search));
  return { state: "idle" };
}

/** The app's sign-in page's state and its button. */
export function useNativeSignIn(): { signIn: NativeSignIn; start: () => void } {
  const [signIn, setSignIn] = useState<NativeSignIn>({ state: "idle" });
  const start = useCallback(() => {
    setSignIn({ state: "waiting" });
    void signInThroughApp(window.location.search).then(setSignIn);
  }, []);
  return { signIn, start };
}
