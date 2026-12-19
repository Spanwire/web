// What this machine's stations hold for the person's approval (door protocol 3, Spanwire #378, station ADR 0024): a session's send or search,
// held until the person answers here or with Touch ID, whichever comes first. Read only from the station's door; answered over it, never
// through the hub. What the person approves is what they saw: every field uncut, with what would hide text made visible.
import type { Held, LocalStation } from "@/client/local";
import { ask, windowBridge, type Bridge } from "./[station]/[session]/local-source";
import type { Done } from "./run-as";

/** The id of the Held list on the Stations page, which the side bar's Needs you links to. */
export const HELD_ID = "held";

/** Every held request of this machine's open doors, with its station. */
export function heldOf(doors: LocalStation[] | null): { station: string; held: Held }[] {
  return (doors ?? []).filter(d => d.door === "open").flatMap(d => d.held.map(held => ({ station: d.name, held })));
}

/** Approves or refuses a held request over its station's door. A request settled already is refused, with the station's reason. */
export function answerHeld(station: string, id: string, approve: boolean, bridge: Bridge = windowBridge()): Promise<Done<null>> {
  return ask(bridge, station, approve ? "approve" : "refuse", { id }, () => null);
}

/** One piece of shown text: as it is, or a character that would hide or reorder text, shown as its code point. */
export type Shown = { text: string; hidden?: boolean };

// C0 controls but line feed and tab, DEL and C1 controls; the bidirectional marks, embeddings, overrides and isolates; zero-width characters
// and the word joiner; the BOM; the interlinear annotation characters and the object replacement character.
const HIDING = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F؜​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￼]/gu;

/** The text with every character that could hide or reorder what the person reads shown as its code point, e.g. ⟨U+202E⟩. */
export function visible(text: string): Shown[] {
  const out: Shown[] = [];
  let last = 0;
  for (const m of text.matchAll(HIDING)) {
    if (m.index > last) {
      out.push({ text: text.slice(last, m.index) });
    }
    out.push({ text: `U+${m[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`, hidden: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    out.push({ text: text.slice(last) });
  }
  return out;
}

/** Metadata as the person reads it: indented JSON, whose strings are made visible like the text. */
export const metadataText = (metadata: Record<string, unknown>) => JSON.stringify(metadata, null, 2);
