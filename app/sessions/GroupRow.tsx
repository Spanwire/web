// The row above a session's connectors (#461): All, None and the person's own groups, each ticking exactly that with one tap; the button
// of what the ticks make is pressed. What the pressed group names and the station doesn't offer is said in one line.
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import type { TickWords } from "./ConnectorTicks";
import { groupTicks, notOffered, offersNothing, pressedGroup, type ConnectorGroup } from "./groups";
import { allTicked, noneTicked, selectionOf, type Offer, type Ticks } from "./selection";

type RowProps = { offer: Offer; ticks: Ticks; setTicks: (t: Ticks) => void; groups: ConnectorGroup[]; t: TickWords };

/** One button of the row: pressed while the ticks are what it ticks. */
function Choice({ label, pressed, disabled = false, onClick }: { label: string; pressed: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <Button type="button" size="sm" variant={pressed ? "default" : "secondary"} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {label}
    </Button>
  );
}

/** All, None and the person's groups; a group the station offers nothing of can't be picked here. */
export function GroupRow({ offer, ticks, setTicks, groups, t }: RowProps) {
  const selection = selectionOf(offer, ticks);
  const pressed = selection === "all" || selection === "none" ? null : pressedGroup(offer, ticks, groups);
  const missing = pressed ? notOffered(offer, pressed) : [];
  return (
    <div className="grid gap-1.5">
      <fieldset className="flex flex-wrap gap-1.5">
        <legend className="sr-only">{t.connectorsGroups}</legend>
        <Choice label={t.connectorsAll} pressed={selection === "all"} onClick={() => setTicks(allTicked(offer))} />
        <Choice label={t.connectorsNone} pressed={selection === "none"} onClick={() => setTicks(noneTicked())} />
        {groups.map(g => (
          <Choice key={g.id} label={g.name} pressed={pressed?.id === g.id} disabled={offersNothing(offer, g)} onClick={() => setTicks(groupTicks(offer, g))} />
        ))}
      </fieldset>
      {missing.length > 0 && <p className="text-xs text-muted-foreground">{fill(t.connectorsNotOffered, { names: missing.join(", ") })}</p>}
    </div>
  );
}
