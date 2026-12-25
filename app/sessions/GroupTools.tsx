// Keeping the person's groups of connectors (#461), under the row that picks them: "Save as group" names the current ticks; the group
// last picked has a ⋯ menu beside its button to rename it, change it to the current ticks, or delete it, each asked in place. What a group names and this
// station doesn't offer stays in it (savedLists).
import { useId, useState } from "react";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { RowMenu } from "@/components/RowMenu";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TickWords } from "./ConnectorTicks";
import { namesAny, renameGroup, saveAsGroup, savedLists, updateGroup, type ConnectorGroup, type GroupActions } from "./groups";
import type { Done } from "./run-as";
import type { Offer, Ticks } from "./selection";

/** What is being asked in place: a name for a new group, a new name for one, or whether to delete one. */
export type Editing = { kind: "new" } | { kind: "rename"; group: ConnectorGroup } | { kind: "delete"; group: ConnectorGroup } | null;

/** The longest name the hub keeps for a group. */
const NAME_MAX = 60;

type ToolsProps = { offer: Offer; ticks: Ticks; actions: GroupActions; t: TickWords };
type MenuProps = ToolsProps & { group: ConnectorGroup; setEditing: (e: Editing) => void };

/**
 * The name field's keys: Enter saves, as it would otherwise start the session the form around it holds; Escape gives up naming, and the
 * dialog stays open (data-keeps-escape, SessionDialogs.tsx).
 */
export const nameKeys = (save: () => void, cancel: () => void) => (e: Pick<KeyboardEvent, "key" | "preventDefault">) => {
  if (e.key === "Enter") {
    e.preventDefault();
    save();
  } else if (e.key === "Escape") {
    cancel();
  }
};

type NameProps = { initial: string; busy: boolean; onSave: (name: string) => void; onCancel: () => void; t: TickWords };

/** A name asked in place, with Save and Cancel. */
function NameForm({ initial, busy, onSave, onCancel, t }: NameProps) {
  const id = useId();
  const [name, setName] = useState(initial);
  const ready = !busy && !!name.trim();
  const keys = nameKeys(() => ready && onSave(name.trim()), onCancel);
  return (
    <div className="flex flex-wrap items-end gap-2" data-keeps-escape>
      <label htmlFor={id} className="grid gap-1 text-xs text-muted-foreground">
        {t.groupName}
        <Input id={id} value={name} maxLength={NAME_MAX} autoFocus onKeyDown={keys} onChange={e => setName(e.target.value)} className="h-8 w-56" />
      </label>
      <Button type="button" size="sm" disabled={!ready} onClick={() => onSave(name.trim())}>
        {t.groupSaveConfirm}
      </Button>
      <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
        {t.groupCancel}
      </Button>
    </div>
  );
}

/** Whether to delete a group, asked in place, Keep first. */
function DeleteAsk({ group, busy, onDelete, onKeep, t }: { group: ConnectorGroup; busy: boolean; onDelete: () => void; onKeep: () => void; t: TickWords }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{fill(t.groupDeleteAsk, { name: group.name })}</span>
      <Button type="button" size="sm" variant="secondary" onClick={onKeep}>
        {t.groupKeep}
      </Button>
      <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={onDelete}>
        {t.groupDelete}
      </Button>
    </div>
  );
}

/** Runs one of the actions, says how it went, and closes what was asked once it went through. */
function useRun(close: () => void) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    run: async (go: () => Promise<Done<unknown>>, done: string) => {
      setBusy(true);
      const r = await go();
      setBusy(false);
      say(r.ok, r.ok ? done : r.error);
      if (r.ok) {
        close();
      }
    },
  };
}

/** What is asked in place, if anything. */
export function Asked({ editing, offer, ticks, actions, setEditing, t }: ToolsProps & { editing: Editing; setEditing: (e: Editing) => void }) {
  const close = () => setEditing(null);
  const { busy, run } = useRun(close);
  if (editing?.kind === "new") {
    const save = (name: string) => run(() => saveAsGroup(actions, offer, ticks, name), fill(t.groupSaved, { name }));
    return <NameForm initial="" busy={busy} onSave={save} onCancel={close} t={t} />;
  }
  if (editing?.kind === "rename") {
    const { group } = editing;
    const save = (name: string) => run(() => renameGroup(actions, group, name), fill(t.groupSaved, { name }));
    return <NameForm initial={group.name} busy={busy} onSave={save} onCancel={close} t={t} />;
  }
  if (editing?.kind === "delete") {
    const { group } = editing;
    return (
      <DeleteAsk
        group={group}
        busy={busy}
        onDelete={() => run(() => actions.remove(group.id), fill(t.groupDeleted, { name: group.name }))}
        onKeep={close}
        t={t}
      />
    );
  }
  return null;
}

/** The ⋯ menu beside the group last picked: rename it, change it to the current ticks, or delete it. */
export function GroupMenu({ group, offer, ticks, actions, setEditing, t }: MenuProps) {
  const say = useToast();
  const update = async () => {
    const r = await updateGroup(actions, offer, ticks, group);
    say(r.ok, r.ok ? fill(t.groupSaved, { name: group.name }) : r.error);
  };
  return (
    <RowMenu
      label={fill(t.groupMore, { name: group.name })}
      actions={[
        { label: t.groupRename, onSelect: () => setEditing({ kind: "rename", group }) },
        { label: t.groupUpdate, onSelect: update, disabled: !namesAny(savedLists(offer, ticks, group)) },
        { label: t.groupDelete, danger: true, onSelect: () => setEditing({ kind: "delete", group }) },
      ]}
    />
  );
}

/** What is asked, by its kind and its group: asking about another group starts afresh. */
export const editKey = (editing: Editing): string => (editing ? `${editing.kind}:${"group" in editing ? editing.group.id : ""}` : "none");

/** "Save as group", and what it or a group's ⋯ menu asks in place. */
export function GroupTools({ editing, setEditing, ...rest }: ToolsProps & { editing: Editing; setEditing: (e: Editing) => void }) {
  return (
    <div className="grid gap-2">
      <div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="-ml-[13px]"
          disabled={!namesAny(savedLists(rest.offer, rest.ticks))}
          onClick={() => setEditing({ kind: "new" })}
        >
          <Icon icon={ACTION_ICONS.add} />
          {rest.t.groupSave}
        </Button>
      </div>
      <Asked key={editKey(editing)} editing={editing} setEditing={setEditing} {...rest} />
    </div>
  );
}
