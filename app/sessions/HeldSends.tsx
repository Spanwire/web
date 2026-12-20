// What this machine's stations hold for the person's approval (door protocol 3, Spanwire #378): each send or search in full, uncut, with the
// characters that could hide text shown by their code, and Send it / Refuse. Touch ID may answer first; the request then leaves the list.
import { useState } from "react";
import type { Held, LocalStation } from "@/client/local";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import type { SessionsCopy } from "./copy";
import { useSteady } from "./use-steady";
import { answerHeld, heldOf, HELD_ID, metadataText, visible, type Shown } from "./local-approve";

/** Text with every character that could hide or reorder it marked by its code. */
function Marked({ text }: { text: string }) {
  return visible(text).map((part, i) => <Part key={i} part={part} />);
}

/** One piece of shown text; a hiding character marked as such. */
function Part({ part }: { part: Shown }) {
  if (!part.hidden) {
    return <span>{part.text}</span>;
  }
  return (
    <span className="rounded-sm bg-destructive/15 px-0.5 text-destructive" data-testid="held-hidden">
      {part.text}
    </span>
  );
}

/** Text as the person must read it before it leaves: all of it, wrapped, with hiding characters marked. */
function Exact({ text, label }: { text: string; label?: string }) {
  return (
    <pre aria-label={label} className="whitespace-pre-wrap rounded-md bg-muted px-3 py-2 font-mono text-sm [overflow-wrap:anywhere]" data-testid="held-text">
      <Marked text={text} />
    </pre>
  );
}

/** Who it goes to, or what is searched: every name in full. */
function headOf(h: Held, t: SessionsCopy): string {
  if (h.kind === "search") {
    return fill(t.heldSearch, { agent: h.agent });
  }
  const parts = [fill(t.heldSend, { agent: h.agent, to: (h.to ?? []).join(", ") })];
  if (h.person) {
    parts.push(fill(t.heldOf, { person: h.person }));
  }
  if (h.workspace) {
    parts.push(fill(t.heldIn, { workspace: h.workspace }));
  }
  return parts.join(" ");
}

/** A search's filters, one per line; null for none. */
function filtersText(h: Held): string | null {
  const filters = Object.entries(h.filters ?? {});
  return filters.length ? filters.map(([k, v]) => `${k}: ${v}`).join("\n") : null;
}

/** Whether anything the card shows has a character that could hide or reorder text. */
function hidesAnything(h: Held, t: SessionsCopy): boolean {
  const shown = [headOf(h, t), h.text, h.metadata ? metadataText(h.metadata) : "", filtersText(h) ?? ""];
  return shown.some(text => visible(text).some(p => p.hidden));
}

/** The parts of a held request besides its head and buttons. */
function Body({ h, t }: { h: Held; t: SessionsCopy }) {
  const filters = filtersText(h);
  return (
    <>
      <Exact text={h.text} label={h.kind === "search" ? t.heldQuery : undefined} />
      {h.inReplyTo && <p className="text-sm text-muted-foreground">{fill(t.heldReplyTo, { id: h.inReplyTo })}</p>}
      {h.metadata && Object.keys(h.metadata).length > 0 && (
        <div className="grid gap-1">
          <p className="text-label text-muted-foreground">{t.heldMetadata}</p>
          <Exact text={metadataText(h.metadata)} label={t.heldMetadata} />
        </div>
      )}
      {filters && (
        <div className="grid gap-1">
          <p className="text-label text-muted-foreground">{t.heldFilters}</p>
          <Exact text={filters} label={t.heldFilters} />
        </div>
      )}
    </>
  );
}

/** Answers a held request over its door, and says how it went. */
function useAnswer(station: string, h: Held, t: SessionsCopy, steady: () => boolean) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  async function answer(approve: boolean) {
    if (!steady()) {
      return;
    }
    setBusy(true);
    const r = await answerHeld(station, h.id, approve);
    setBusy(false);
    if (!r.ok) {
      say(false, `${t.failed} ${r.error}`);
      return;
    }
    say(true, approve ? fill(t.heldApproved, { agent: h.agent }) : t.heldRefused);
  }
  return { busy, answer };
}

/** One held request: what would leave, and the two answers. */
function HeldCard({ station, h, t, steady }: { station: string; h: Held; t: SessionsCopy; steady: () => boolean }) {
  const { busy, answer } = useAnswer(station, h, t, steady);
  return (
    <li className="grid gap-2 rounded-lg border p-3" data-testid="held">
      <p className="font-medium [overflow-wrap:anywhere]">
        <Marked text={headOf(h, t)} />
      </p>
      <Body h={h} t={t} />
      {hidesAnything(h, t) && <p className="text-sm text-destructive">{t.heldHidden}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm text-muted-foreground">{h.touchId ? t.heldTouchId : t.heldAppOnly}</span>
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => answer(false)}>
          {t.heldRefuse}
        </Button>
        <Button type="button" size="sm" disabled={busy} onClick={() => answer(true)}>
          {h.kind === "search" ? t.heldApproveSearch : t.heldApprove}
        </Button>
      </div>
    </li>
  );
}

/** Everything this machine's stations hold for approval; nothing when they hold nothing. */
export function HeldSends({ stations, t }: { stations: LocalStation[] | null; t: SessionsCopy }) {
  const all = heldOf(stations);
  const steady = useSteady(all.map(({ station, held }) => `${station}/${held.id}`).join(" "));
  if (!all.length) {
    return null;
  }
  return (
    <section id={HELD_ID} aria-labelledby="held-title" className="grid gap-2" data-testid="held-sends">
      <h2 id="held-title" className="text-[15px] font-semibold">
        {t.heldTitle}
      </h2>
      <p className="text-sm text-muted-foreground">{t.heldIntro}</p>
      <ul className="grid gap-2">
        {all.map(({ station, held }) => (
          <HeldCard key={`${station}/${held.id}`} station={station} h={held} t={t} steady={steady} />
        ))}
      </ul>
    </section>
  );
}
