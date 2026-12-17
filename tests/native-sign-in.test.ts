// Signing in and out inside Spanwire's app (#316, #318): through the app's transport, never the hub's pages, and back to where the person was.
import { afterEach, describe, expect, it, vi } from "vitest";
import { afterSignIn, signInThroughApp } from "@/components/native-sign-in";
import { signOut } from "@/components/shell/sign-out";

/** Spanwire's app on window, with the hub's sign-in and sign-out as given. */
function inTheApp(hub: { signIn?: () => Promise<void>; signOut?: () => Promise<void> }) {
  vi.stubGlobal("window", { spanwireNative: { hub: { signedIn: false, signIn: async () => {}, signOut: async () => {}, ...hub } } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("after signing in", () => {
  it("goes back to the page the person was on", () => {
    expect(afterSignIn("?next=%2Fsessions%2Fst-1")).toBe("/sessions/st-1");
  });

  it("goes to the start page for anything but a path of the app", () => {
    for (const search of ["", "?next=", "?next=https%3A%2F%2Fevil.example", "?next=%2F%2Fevil.example", "?next=javascript%3Aalert(1)"]) {
      expect(afterSignIn(search)).toBe("/");
    }
  });
});

describe("signing in in the app", () => {
  it("asks the app, then loads the page the person came from", async () => {
    const signIn = vi.fn(async () => {});
    inTheApp({ signIn });
    const go = vi.fn();
    expect(await signInThroughApp("?next=%2Fmessages", go)).toEqual({ state: "idle" });
    expect(signIn).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledWith("/messages");
  });

  it("stays on the page with the app's reason when signing in fails", async () => {
    inTheApp({
      signIn: async () => Promise.reject(new Error("the browser didn't come back")),
    });
    const go = vi.fn();
    expect(await signInThroughApp("", go)).toEqual({ state: "failed", error: "the browser didn't come back" });
    expect(go).not.toHaveBeenCalled();
  });

  it("refuses outside the app", async () => {
    vi.stubGlobal("window", {});
    expect(await signInThroughApp("", vi.fn())).toEqual({ state: "failed", error: "not in Spanwire's app" });
  });
});

describe("signing out in the app", () => {
  it("makes the app forget its tokens, then loads the sign-in page", async () => {
    const out = vi.fn(async () => {});
    inTheApp({ signOut: out });
    const go = vi.fn();
    await signOut("/sign-in", go);
    expect(out).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledWith("/sign-in");
  });
});
