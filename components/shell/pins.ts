// The side bar's pins (ADR 0059), kept in this browser: the person's own ordering, read by every list in the window and across windows.
import { useMemo, useSyncExternalStore } from "react";

const KEY = "spanwire.pins";
const LISTENERS = new Set<() => void>();

/** Subscribes to the pins, from this window or another (the storage event). */
function subscribe(changed: () => void) {
  LISTENERS.add(changed);
  window.addEventListener("storage", changed);
  return () => {
    LISTENERS.delete(changed);
    window.removeEventListener("storage", changed);
  };
}

/** The pinned addresses as stored, unparsed. */
function stored(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

/** Pins or unpins an address, in this browser, and tells every list. */
export function togglePin(href: string, pins: string[]) {
  const next = pins.includes(href) ? pins.filter(x => x !== href) : [...pins, href];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows may refuse storage; the pin then lasts until the page reloads.
  }
  LISTENERS.forEach(f => f());
}

/** The pinned addresses, in the order they were pinned. */
export function usePins(): string[] {
  const raw = useSyncExternalStore(subscribe, stored, () => "[]");
  return useMemo(() => {
    try {
      const v = JSON.parse(raw) as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [raw]);
}
