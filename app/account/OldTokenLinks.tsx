// Tokens used to be cards on this page (/account#account-tokens, #account-assistants); a link kept from then lands on the Tokens page.
import { useEffect } from "react";

const MOVED = ["#account-tokens", "#account-assistants"];

/** Sends an old link to the token cards on to the same card on the Tokens page, loaded in full (the server never sees the fragment). Draws nothing. */
export function OldTokenLinks() {
  useEffect(() => {
    if (MOVED.includes(window.location.hash)) {
      window.location.replace(`/tokens${window.location.hash}`);
    }
  }, []);
  return null;
}
