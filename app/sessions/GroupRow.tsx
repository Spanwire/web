// The row above a session's connectors (#461): All, None and the person's own groups, each ticking exactly that with one tap; the button
// of what the ticks make is pressed. What the pressed group names and the station doesn't offer is said in one line.
import { useState, type ReactNode } from "react";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import type { TickWords } from "./ConnectorTicks";
import { groupTicks, notOffered, offersNothing, pressedGroup, type ConnectorGroup, type GroupActions } from "./groups";
import { GroupMenu, GroupTools, type Editing } from "./GroupTools";
import { allTicked, noneTicked, selectionOf, type Offer, type Ticks } from "./selection";

type RowProps = {
  offer: Offer;
  ticks: Ticks;
  setTicks: (t: Ticks) => void;
  groups: ConnectorGroup[];
  onPick?: (g: ConnectorGroup) => void;
  menu?: (g: ConnectorGroup) => ReactNode;
  t: TickWords;
};

/** One button of the row: pressed while the ticks are what it ticks. */
function Choice({ label, pressed, disabled = false, onClick }: { label: string; pressed: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <Button type="button" size="sm" variant={pressed ? "default" : "secondary"} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {label}
    </Button>
  );
}

/** All, None and the person's groups; a group the station offers nothing of can't be picked here. */
export function GroupRow({ offer, ticks, setTicks, groups, onPick = () => {}, menu = () => null, t }: RowProps) {
  const selection = selectionOf(offer, ticks);
  const pressed = selection === "all" || selection === "none" ? null : pressedGroup(offer, ticks, groups);
  const missing = pressed ? notOffered(offer, pressed) : [];
  return (
    <div className="grid gap-1.5">
      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="sr-only">{t.connectorsGroups}</legend>
        <Choice label={t.connectorsAll} pressed={selection === "all"} onClick={() => setTicks(allTicked(offer))} />
        <Choice label={t.connectorsNone} pressed={selection === "none"} onClick={() => setTicks(noneTicked())} />
        {groups.map(g => (
          <span key={g.id} className="inline-flex items-center">
            <Choice
              label={g.name}
              pressed={pressed?.id === g.id}
              disabled={offersNothing(offer, g)}
              onClick={() => {
                setTicks(groupTicks(offer, g));
                onPick(g);
              }}
            />
            {menu(g)}
          </span>
        ))}
      </fieldset>
      {missing.length > 0 && <p className="text-xs text-muted-foreground">{fill(t.connectorsNotOffered, { names: missing.join(", ") })}</p>}
    </div>
  );
}

/**
 * The row, and where the hub keeps groups, keeping them: the group last picked (by id, so a rename keeps it and a delete forgets it) has
 * the ⋯ menu beside its button; "Save as group" is under the row.
 */
export function Groups({ actions, ...row }: Omit<RowProps, "onPick" | "menu"> & { actions?: GroupActions }) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const kept = { offer: row.offer, ticks: row.ticks, t: row.t };
  const menu = (g: ConnectorGroup) => actions && g.id === chosenId && <GroupMenu group={g} actions={actions} setEditing={setEditing} {...kept} />;
  return (
    <>
      <GroupRow {...row} onPick={g => setChosenId(g.id)} menu={menu} />
      {actions && <GroupTools actions={actions} editing={editing} setEditing={setEditing} {...kept} />}
    </>
  );
}
