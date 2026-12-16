import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** Whether the person asked for less motion; every effect of the Grid (packets, flashes, rain, decode) stops then. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    changed => {
      const m = matchMedia(QUERY);
      m.addEventListener("change", changed);
      return () => m.removeEventListener("change", changed);
    },
    () => matchMedia(QUERY).matches,
    () => true,
  );
}

/** The glyphs the rain and the decode effect draw from: hex digits and operators, all in Geist Mono (no font needed for anything else). */
export const GLYPHS = "0123456789ABCDEF<>/*+=:#%$&|~^";
/** One glyph, at random. */
export const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]!;
