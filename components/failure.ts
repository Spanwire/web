// What a form shows when an action is refused: the refusal's kind in the reader's language, then the server's own words (a station's
// error, a field's rule), which stay as the server wrote them.
import type { Copy } from "./copy";

/** A refusal as the server gives it: its kind and its own words. */
export type Refusal = { reason: string; message: string };

/** The refusal in the reader's language, the server's words in brackets. */
export function refusalText(t: Copy, r: Refusal): string {
  const kind = t.errors[r.reason as keyof Copy["errors"]] ?? t.errors.invalid;
  return r.message ? `${kind} (${r.message})` : kind;
}

const BY_STATUS: Record<number, keyof Copy["errors"]> = { 401: "signedOut", 403: "forbidden", 404: "not_found", 409: "conflict", 429: "limited" };

/** A hub refusal (#316) in the reader's language by its status, the hub's words in brackets; signed out needs none. */
export function hubRefusalText(t: Copy, r: { status: number; error: string }): string {
  const kind = t.errors[BY_STATUS[r.status] ?? "invalid"];
  return r.status === 401 ? kind : `${kind} (${r.error})`;
}
