// better-auth's React client as next-app-kit-ui gets it in the app's build (ADR 0074; vite.config.ts sends only the kit's import here).
// The kit creates the client when it is imported, and without a base URL better-auth takes the page's origin, which in Spanwire's app is
// tauri://localhost and which it refuses. The app's build never uses that client (it signs in and out through the app), so it gets an
// address that parses and that nothing reaches; the app's CSP refuses it anyway. Goes when Marceltov/next-app-kit#48 is fixed.
import { createAuthClient as create } from "better-auth/react";

/** better-auth's createAuthClient, with an address of its own when none is given; the only thing the kit imports from better-auth/react. */
export function createAuthClient(options?: Parameters<typeof create>[0]): ReturnType<typeof create> {
  return create({ baseURL: "http://localhost.invalid", ...options });
}
