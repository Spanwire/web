// Signing out (#316): in a browser the session's cookie ends at the hub; in Spanwire's app, the app forgets its tokens (Spanwire/native).
// Either way the sign-in page then loads in full, so nothing a router kept of the signed-in pages is left.
import { authClient } from "next-app-kit-ui";
import { nativeHub } from "@/client/hub";

/** Signs out, then loads `signInPage`. */
export async function signOut(signInPage: string, go: (href: string) => void = href => window.location.assign(href)): Promise<void> {
  const app = nativeHub();
  try {
    await (app ? app.signOut() : authClient.signOut());
  } finally {
    go(signInPage);
  }
}
