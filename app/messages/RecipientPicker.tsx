// Picking recipients from suggestions instead of typing names (#237): the To field suggests the agents the person can write to (the chat's
// directory, from list_agents) as a list of buttons under it. Enter or Tab picks the first, ↓ moves into the list and ↑/↓ through it, a click
// or Enter picks one and adds a chip; × or Backspace removes one. Only listed agents can be picked; with a workspace chosen, only its
// members are suggested. The list opens as the field gets focus, also empty: then it holds every agent the person can write to, the recent
// conversations' first, the rest by workspace under its name. Plain buttons, not an ARIA listbox: they need no roles of their own, and each
// keeps the second line that tells alike names apart.
import { useId, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from "react";
import type { Party, Reachable } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { useHydrated } from "./hydrated";
import { keyOf } from "./party";

const MAX_SUGGESTIONS = 8;
/** How many an empty field lists: every agent one can write to, up to this many. */
const MAX_LISTED = 50;

type Props = {
  directory: Reachable[];
  recent: Party[];
  picked: Reachable[];
  setPicked: (p: Reachable[]) => void;
  workspace: string;
  you: string;
  t: Copy["chat"];
};

/** The workspace an agent is listed under: the chosen one, or its first. */
const groupOf = (d: Reachable, workspace: string) => (d.workspaces.find(w => w.id === workspace) ?? d.workspaces[0])?.name ?? "";

/** Agents by the workspace they are listed under, then by name. */
const byGroup = (workspace: string) => (a: Reachable, b: Reachable) =>
  groupOf(a, workspace).localeCompare(groupOf(b, workspace)) || a.agent.localeCompare(b.agent);

/**
 * The agents to suggest for what is typed: by name, owner or workspace, the picked ones left out. An empty field lists them all, the recent
 * conversations' agents first, the rest by workspace.
 */
export function suggestionsFor(q: string, { directory, recent, picked, workspace }: Pick<Props, "directory" | "recent" | "picked" | "workspace">): Reachable[] {
  const taken = new Set(picked.map(keyOf));
  const open = directory.filter(d => !taken.has(keyOf(d)) && (!workspace || d.workspaces.some(w => w.id === workspace)));
  const needle = q.trim().toLowerCase();
  if (!needle) {
    const recentKeys = recent.map(keyOf);
    const first = recentKeys.flatMap(k => open.filter(d => keyOf(d) === k));
    const rest = open.filter(d => !recentKeys.includes(keyOf(d))).sort(byGroup(workspace));
    return [...first, ...rest].slice(0, MAX_LISTED);
  }
  const hit = (d: Reachable) => [d.agent, d.person, ...d.workspaces.map(w => w.name)].some(x => x.toLowerCase().includes(needle));
  const starts = (d: Reachable) => (d.agent.toLowerCase().startsWith(needle) ? 0 : 1);
  return open
    .filter(hit)
    .sort((a, b) => starts(a) - starts(b))
    .slice(0, MAX_SUGGESTIONS);
}

/** The line under a suggestion's name: its owner when not the person, and its workspaces, so two alike names can be told apart. */
function detailOf(d: Reachable, you: string): string {
  return [d.person === you ? null : d.person, d.workspaces.map(w => w.name).join(", ")].filter(Boolean).join(" · ");
}

/** A picked recipient, with its button to remove it. */
function Chip({ d, onRemove, t }: { d: Reachable; onRemove: () => void; t: Copy["chat"] }) {
  return (
    <li className="inline-flex items-center gap-1 rounded-sm bg-primary-soft py-0.5 pr-0.5 pl-1.5 text-[12px]" data-testid="recipient">
      {d.agent}
      <button type="button" onClick={onRemove} aria-label={fill(t.removeRecipient, { name: d.agent })} className="rounded-sm p-0.5 hover:bg-muted">
        <Icon icon={ACTION_ICONS.close} />
      </button>
    </li>
  );
}

/** Moves focus to the suggestion `step` away from the focused one (or the first), or back to the field before the first. */
function moveFocus(list: HTMLElement | null, field: HTMLInputElement | null, step: number) {
  const buttons = [...(list?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next = at + step;
  if (next < 0) {
    field?.focus();
    return;
  }
  buttons[Math.min(next, buttons.length - 1)]?.focus();
}

type SuggestionsProps = {
  hits: Reachable[];
  /** The heading each suggestion is listed under (Recent, or its workspace); a new heading starts where it changes. */
  groups: string[];
  pick: (d: Reachable) => void;
  label: string;
  shown: boolean;
  you: string;
  listRef: RefObject<HTMLUListElement | null>;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
};

/** The suggestions under the field, each a button with the line that tells alike names apart. */
function Suggestions({ hits, groups, pick, label, shown, you, listRef, onKeyDown }: SuggestionsProps) {
  return (
    <ul
      ref={listRef}
      aria-label={label}
      hidden={!shown}
      className="absolute top-full z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-card py-1 shadow-lg"
    >
      {hits.map((d, i) => (
        <li key={keyOf(d)}>
          {groups[i] && groups[i] !== groups[i - 1] && (
            <p className="px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-[0.04em] text-faint uppercase">{groups[i]}</p>
          )}
          <button
            type="button"
            onClick={() => pick(d)}
            onKeyDown={onKeyDown}
            className="grid w-full cursor-pointer px-3 py-1 text-left hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none"
          >
            <span className="text-[13px]">{d.agent}</span>
            <span className="text-[11px] text-muted-foreground">{detailOf(d, you)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The picked agents as chips, each removable. */
function Chips({ picked, setPicked, t }: Pick<Props, "picked" | "setPicked" | "t">) {
  if (!picked.length) {
    return null;
  }
  return (
    <ul className="contents" aria-label={t.to}>
      {picked.map(d => (
        <Chip key={keyOf(d)} d={d} t={t} onRemove={() => setPicked(picked.filter(x => keyOf(x) !== keyOf(d)))} />
      ))}
    </ul>
  );
}

/**
 * The field's state and keys: what is typed, whether the list is open, and picking. In the field, Enter (or Tab with something typed) picks
 * the first suggestion, ↓ moves into the list, Escape closes it and Backspace on an empty field removes the last chip; in the list, ↑/↓
 * move (↑ from the first goes back to the field) and Escape goes back to the field.
 */
function usePicker(p: Props) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const hits = suggestionsFor(q, p);
  const recentKeys = q.trim() ? [] : p.recent.map(keyOf);
  const groups = hits.map(d => (recentKeys.includes(keyOf(d)) ? p.t.recent : groupOf(d, p.workspace)));
  const pick = (d: Reachable) => {
    p.setPicked([...p.picked, d]);
    setQ("");
    fieldRef.current?.focus();
  };
  const onFieldKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && hits.length) {
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => moveFocus(listRef.current, fieldRef.current, 1));
    } else if ((e.key === "Enter" || (e.key === "Tab" && q)) && hits[0]) {
      e.preventDefault();
      pick(hits[0]);
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Backspace" && !q && p.picked.length) {
      p.setPicked(p.picked.slice(0, -1));
    }
  };
  const onListKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveFocus(listRef.current, fieldRef.current, e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Escape") {
      fieldRef.current?.focus();
    }
  };
  // The list stays open while focus is in the field or the list, and closes once it leaves both.
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setOpen(false);
    }
  };
  return { q, setQ, open, setOpen, listRef, fieldRef, hits, groups, pick, onFieldKey, onListKey, onBlur };
}

/** The To field: chips for the picked agents, then the input with its list of suggestions. */
export function RecipientPicker(p: Props) {
  const { picked, setPicked, you, t } = p;
  const id = useId();
  const hydrated = useHydrated();
  const { q, setQ, open, setOpen, listRef, fieldRef, hits, groups, pick, onFieldKey, onListKey, onBlur } = usePicker(p);
  return (
    <div className="relative grid gap-1" onBlur={onBlur}>
      <label htmlFor={`${id}-input`} className="text-[12px] text-muted-foreground">
        {t.to}
      </label>
      <div className="flex flex-wrap items-center gap-1 rounded-sm border border-input bg-background px-1.5 py-1 focus-within:outline-2 focus-within:outline-ring">
        <Chips picked={picked} setPicked={setPicked} t={t} />
        <input
          id={`${id}-input`}
          ref={fieldRef}
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          disabled={!hydrated}
          value={q}
          placeholder={picked.length ? "" : t.toPlaceholder}
          onChange={e => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onFieldKey}
          className="min-w-[10ch] flex-1 bg-transparent px-1 py-0.5 text-[13px] outline-none"
        />
      </div>
      <p id={`${id}-hint`} className="sr-only">
        {t.toHint}
      </p>
      {q.trim() && !hits.length && <output className="text-[12px] text-destructive">{fill(t.noMatch, { q: q.trim() })}</output>}
      <Suggestions hits={hits} groups={groups} pick={pick} label={t.to} shown={open && hits.length > 0} you={you} listRef={listRef} onKeyDown={onListKey} />
    </div>
  );
}
