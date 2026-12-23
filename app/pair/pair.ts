// The Pair page's hook (#398, Spanwire ADR 0080): a station installed without a token prints a code and a link to /pair?code=…; the signed-in
// person reads what the station reports of itself, then approves it (a name and an owner, as Add station has them) or refuses it. The code
// comes from the address, so signing in comes back to it; a typed code goes into the address too. The hub checks every input: the shape is
// checked here only so a typo doesn't count as a miss against the person.
import { useCallback, useEffect, useState } from "react";
import { call, pick, type Refusal } from "@/client/hub";
import type { ReadPairingOk } from "@/client/hub-types";
import { useRouter, useSearchParams } from "@/client/navigation";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";

/** The letters a code is made of (RFC 8628, section 6.1: consonants only, none a terminal font mixes up). */
export const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
const CODE_LENGTH = 8;

/** A code as typed, in any case, with or without the dash and spaces, as `XXXX-XXXX`; null when it can't be one. */
export function codeOf(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH || ![...code].every(c => CODE_LETTERS.includes(c))) {
    return null;
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** The Pair page's address for a code. */
export function pairHref(code: string): string {
  return `/pair?code=${encodeURIComponent(code)}`;
}

/** An organization the person may add a station to: one they are an admin of. */
export type Org = { id: string; name: string };
/** What a waiting station reports of itself. */
export type Pairing = ReadPairingOk;

/**
 * Where the page stands: a code to type (`shape` when what was typed can't be one), reading it, a station asking, or how it ended: added,
 * refused, no station waiting with the code (ran out, used, or never there), too many tries, signed out (the shell signs in and comes back),
 * or another refusal of the hub's.
 */
export type PairStep =
  | { step: "enter"; typed: string; shape: boolean }
  | { step: "reading"; code: string }
  | { step: "asking"; code: string; pairing: Pairing; orgs: Org[]; handle: string }
  | { step: "added"; station: { id: string; name: string }; handle: string }
  | { step: "refused" }
  | { step: "gone" }
  | { step: "limited" }
  | { step: "signedOut" }
  | { step: "failed"; refusal: Refusal };

/** The refusal of an answer, without its `ok`. */
const refusalOf = ({ status, error, code }: Refusal): Refusal => ({ status, error, code });

/** How a refusal of the hub's ends the page: 404 is a code no station waits with, 429 too many tries; null for one the form shows. */
export function endOf(refusal: Refusal): PairStep | null {
  if (refusal.status === 404) {
    return { step: "gone" };
  }
  if (refusal.status === 429) {
    return { step: "limited" };
  }
  if (refusal.status === 401) {
    return { step: "signedOut" };
  }
  return null;
}

/** Reads the station waiting with `code`, the organizations the person could add it to, and their handle, which the station shows as its approver. */
export async function readPairing(code: string): Promise<PairStep> {
  const [read, orgs, me] = await Promise.all([call("readPairing", { params: { code } }), call("listOrganizations"), call("whoami")]);
  if (!read.ok) {
    return endOf(read) ?? { step: "failed", refusal: refusalOf(read) };
  }
  const admin = pick(orgs, v => v.organizations.filter(o => o.role === "admin").map(o => ({ id: o.id, name: o.name })), [] as Org[]);
  return { step: "asking", code, pairing: read.value, orgs: admin, handle: pick(me, v => v.handle, "") };
}

/** What approving answered: how the page ends, or the refusal the form shows (a name taken, not an admin of the organization). */
export type Decided = { ok: true; next: PairStep } | { ok: false; refusal: Refusal };

/**
 * Approves the station waiting with `code` as `name` (its own name when empty), the person's or the organization `orgId`'s; `handle` is the
 * person's, for the page to say whom the station asks to confirm.
 */
export async function approvePairing(code: string, name: string, orgId: string, handle: string): Promise<Decided> {
  const body = { ...(name.trim() && { name: name.trim() }), ...(orgId && { orgId }) };
  const r = await call("approvePairing", { params: { code }, body });
  if (r.ok) {
    return { ok: true, next: { step: "added", station: { id: r.value.station.id, name: r.value.station.name }, handle } };
  }
  const end = endOf(r);
  return end ? { ok: true, next: end } : { ok: false, refusal: refusalOf(r) };
}

/** Refuses the station waiting with `code`: it hears so and stops, and nothing is added. */
export async function refusePairing(code: string): Promise<Decided> {
  const r = await call("refusePairing", { params: { code } });
  if (r.ok) {
    return { ok: true, next: { step: "refused" } };
  }
  const end = endOf(r);
  return end ? { ok: true, next: end } : { ok: false, refusal: refusalOf(r) };
}

/** What the page says once the station is added: whom to confirm on its terminal, or just to confirm when the handle is unknown (never a bare "@"). */
export function addedText(t: Copy["pair"], handle: string): string {
  return handle.trim() ? fill(t.added, { handle: handle.trim() }) : t.addedNoHandle;
}

/** How long until `expiresAt`, in milliseconds, from `now`; at least 0. */
export function msUntil(expiresAt: string, now = Date.now()): number {
  return Math.max(0, Date.parse(expiresAt) - now);
}

/** The step the address asks for before anything is read: a code to read, or the field (marked when the address's code can't be one). */
export function firstStep(address: string | null): PairStep {
  if (!address) {
    return { step: "enter", typed: "", shape: false };
  }
  const code = codeOf(address);
  return code ? { step: "reading", code } : { step: "enter", typed: address, shape: true };
}

/**
 * The step for the address: what the hub answered for its code, or what was decided since; before that, `firstStep`. Kept with the address
 * it is for, so another code in the address starts over.
 */
function useStep(address: string | null): [PairStep, (next: PairStep) => void] {
  const [held, setHeld] = useState<{ address: string | null; step: PairStep } | null>(null);
  useEffect(() => {
    let live = true;
    const first = firstStep(address);
    if (first.step === "reading") {
      readPairing(first.code).then(step => live && setHeld({ address, step }));
    }
    return () => {
      live = false;
    };
  }, [address]);
  const set = useCallback((step: PairStep) => setHeld({ address, step }), [address]);
  return [held && held.address === address ? held.step : firstStep(address), set];
}

/** Ends the page when the code runs out while it is open: the station has stopped waiting, so the page says so rather than offer Approve. */
function useExpiry(step: PairStep, set: (next: PairStep) => void) {
  const expiresAt = step.step === "asking" ? step.pairing.expiresAt : null;
  useEffect(() => {
    const timer = expiresAt ? setTimeout(() => set({ step: "gone" }), msUntil(expiresAt)) : undefined;
    return () => clearTimeout(timer);
  }, [expiresAt, set]);
}

/** Approving and refusing the station asking: busy while the hub answers, then the page's end or the refusal the form shows. */
function useDecide(step: PairStep, set: (next: PairStep) => void) {
  const [error, setError] = useState<Refusal | null>(null);
  const [pending, setPending] = useState(false);
  const code = step.step === "asking" ? step.code : "";
  const handle = step.step === "asking" ? step.handle : "";
  const decide = useCallback(
    async (run: () => Promise<Decided>) => {
      setPending(true);
      setError(null);
      const r = await run();
      setPending(false);
      if (r.ok) {
        set(r.next);
      } else {
        setError(r.refusal);
      }
    },
    [set],
  );
  const approve = useCallback((name: string, orgId: string) => decide(() => approvePairing(code, name, orgId, handle)), [decide, code, handle]);
  const refuse = useCallback(() => decide(() => refusePairing(code)), [decide, code]);
  return { error, pending, approve, refuse };
}

/** What the Pair page shows, and what it does: look a typed code up (into the address), approve, refuse. */
export function usePair() {
  const router = useRouter();
  const [step, set] = useStep(useSearchParams().get("code"));
  useExpiry(step, set);
  const decided = useDecide(step, set);
  const lookUp = useCallback(
    (typed: string) => {
      const code = codeOf(typed);
      if (code) {
        router.push(pairHref(code));
      } else {
        set({ step: "enter", typed, shape: true });
      }
    },
    [router, set],
  );
  return { step, lookUp, ...decided };
}
