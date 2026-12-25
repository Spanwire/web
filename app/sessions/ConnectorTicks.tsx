// The start form's connectors and plugins (#338, ADR 0071): the station's offer as ticks, grouped by where each comes from, all ticked at
// first, with None and All. What they make is selectionOf (selection.ts); the station refuses a name it doesn't offer.
import { useId } from "react";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import type { Connector } from "@/client/types";
import type { SessionsCopy } from "./copy";
import type { EN_CONNECTORS } from "@/components/copy/en-connectors";
import { useConnectorGroups } from "./connector-groups";
import { Groups } from "./GroupRow";
import { loadCount, type ConnectorGroup, type GroupActions } from "./groups";
import { groupsOf, ticked, type Offer, type Ticks } from "./selection";
import type { Ticking } from "./use-ticks";

/** The words the ticks need, from the Sessions copy: the start form and a session's Reload share them. */
export type TickWords = Pick<SessionsCopy, keyof typeof EN_CONNECTORS>;

type TicksProps = { offer: Offer; ticks: Ticks; setTicks: (t: Ticks) => void; t: TickWords };

/** A group's ticks in even columns, one on a phone, two from sm, three from lg; a long name wraps inside its column (#460). */
const COLUMNS = "grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3";

/**
 * What a tick shows for a connector: its name without the "claude.ai " prefix, which its group's heading already says (#460). What is ticked
 * and sent to the station stays the whole name.
 */
const shown = (name: string) => name.replace(/^claude\.ai /, "");

/** One tick. */
function Tick({ label, checked, disabled = false, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-w-0 items-center gap-2 break-words text-sm">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** A group of connectors under its heading; nothing when it is empty. */
function ConnectorGroup({ title, list, ticks, setTicks }: { title: string; list: Connector[]; ticks: Ticks; setTicks: (t: Ticks) => void }) {
  if (!list.length) {
    return null;
  }
  return (
    <div className="grid gap-1.5">
      <span className="text-label text-muted-foreground">{title}</span>
      <div className={COLUMNS}>
        {list.map(c => (
          <Tick key={c.name} label={shown(c.name)} checked={ticks.connectors.has(c.name)} onChange={on => setTicks(ticked(ticks, "connectors", c.name, on))} />
        ))}
      </div>
    </div>
  );
}

/** The plugins, each with its servers under it; a server is off while its plugin is. */
function PluginGroups({ offer, ticks, setTicks, t }: TicksProps) {
  const { plugins } = groupsOf(offer);
  if (!plugins.length) {
    return null;
  }
  return (
    <div className="grid gap-1.5">
      <span className="text-label text-muted-foreground">{t.connectorsPlugins}</span>
      {plugins.map(({ plugin, servers }) => (
        <div key={plugin.id} className="grid gap-1">
          <Tick label={plugin.name} checked={ticks.plugins.has(plugin.id)} onChange={on => setTicks(ticked(ticks, "plugins", plugin.id, on))} />
          {servers.length > 0 && (
            <div className={`${COLUMNS} pl-6`}>
              {servers.map(c => (
                <Tick
                  key={c.name}
                  label={shown(c.name)}
                  checked={ticks.plugins.has(plugin.id) && ticks.connectors.has(c.name)}
                  disabled={!ticks.plugins.has(plugin.id)}
                  onChange={on => setTicks(ticked(ticks, "connectors", c.name, on))}
                />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** The single ticks, folded behind how many are on; they open to change one. */
function Folded({ offer, ticks, setTicks, t }: TicksProps) {
  const { claude, local } = groupsOf(offer);
  return (
    <details className="group grid gap-2">
      <summary className="flex w-fit cursor-pointer list-none items-baseline gap-1 rounded-md text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <Icon icon={ACTION_ICONS.expand} className="group-open:rotate-90" />
        {fill(t.connectorsOn, { on: String(loadCount(offer, ticks).on), of: String(loadCount(offer, ticks).of) })}
      </summary>
      <div className="mt-2 grid gap-2">
        <ConnectorGroup title={t.connectorsClaude} list={claude} ticks={ticks} setTicks={setTicks} />
        <PluginGroups offer={offer} ticks={ticks} setTicks={setTicks} t={t} />
        <ConnectorGroup title={t.connectorsLocal} list={local} ticks={ticks} setTicks={setTicks} />
      </div>
    </details>
  );
}

/**
 * The station's offer as ticks: All, None and the person's groups with one tap (none where the hub keeps no groups), the single ticks
 * folded under how many are on; for a driven start or reload on a station that offers something.
 */
export function ConnectorTicks({ offer, ticks, setTicks, groups = [], actions, t }: TicksProps & { groups?: ConnectorGroup[]; actions?: GroupActions }) {
  const hintId = useId();
  return (
    <fieldset className="grid gap-2" aria-describedby={hintId} data-testid="connector-ticks">
      <legend className="mb-1.5 text-[0.8125rem] font-medium">{t.connectorsLegend}</legend>
      <Groups offer={offer} ticks={ticks} setTicks={setTicks} groups={groups} actions={actions} t={t} />
      <Folded offer={offer} ticks={ticks} setTicks={setTicks} t={t} />
      <span id={hintId} className="text-xs text-muted-foreground">
        {t.connectorsHint}
      </span>
    </fieldset>
  );
}

/** The ticks with the person's groups from the hub, kept there from the row's ⋯ menu and "Save as group". */
export function KeptTicks(props: TicksProps) {
  const kept = useConnectorGroups();
  return <ConnectorTicks {...props} groups={kept.groups} actions={kept.actions} />;
}

/** The ticks of the station chosen, across the form; nothing for a station without an offer. */
export function OfferTicks({ ticking, t }: { ticking: Ticking; t: SessionsCopy }) {
  if (!ticking.offer) {
    return null;
  }
  return (
    <div className="md:col-span-4">
      <KeptTicks offer={ticking.offer} ticks={ticking.ticks} setTicks={ticking.setTicks} t={t} />
    </div>
  );
}
