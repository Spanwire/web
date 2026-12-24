// The sessions table's search field and state filter: all, each state that has sessions, and Archived once there are archived ones (#337).
import type { SessionsCopy } from "./copy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ORDER, type Filter } from "./session-text";

/** The search, the state filter and the order the person picked, with their setters. */
export type SessionsFilter = {
  filter: Filter;
  setFilter: (f: Filter) => void;
  query: string;
  setQuery: (q: string) => void;
  descending: boolean;
  setDescending: (d: (was: boolean) => boolean) => void;
};

/** The counts the filter shows: per state, and the archived ones. */
export type Counts = Record<Exclude<Filter, "all">, number>;

/** A filter button's word: all, archived, or the state's. */
function filterLabel(f: Filter, t: SessionsCopy): string {
  if (f === "all") {
    return t.all;
  }
  return f === "archived" ? t.archiveFilter : t[`state_${f}`];
}

/** One button of the state filter, with the count of sessions in that state. */
function FilterButton({ f, n, view, t }: { f: Filter; n: number; view: SessionsFilter; t: SessionsCopy }) {
  const label = filterLabel(f, t);
  return (
    <Button type="button" size="sm" variant={view.filter === f ? "default" : "secondary"} aria-pressed={view.filter === f} onClick={() => view.setFilter(f)}>
      {label}
      <span className="font-normal">{n}</span>
    </Button>
  );
}

/** The search field and the state filter: all, each state that has sessions, and Archived once there are archived ones (#337). */
export function SearchAndFilter({ view, counts, total, t }: { view: SessionsFilter; counts: Counts; total: number; t: SessionsCopy }) {
  const states = ORDER.filter(f => counts[f]);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Input
        type="search"
        aria-label={t.search}
        placeholder={t.searchPlaceholder}
        value={view.query}
        onChange={e => view.setQuery(e.target.value)}
        className="min-w-0 flex-[1_1_240px] sm:max-w-[360px]"
      />
      <fieldset aria-label={t.filterLabel} className="flex min-w-0 flex-[1_1_320px] flex-wrap gap-2">
        <FilterButton f="all" n={total} view={view} t={t} />
        {states.map(f => (
          <FilterButton key={f} f={f} n={counts[f]} view={view} t={t} />
        ))}
        {counts.archived > 0 && <FilterButton f="archived" n={counts.archived} view={view} t={t} />}
      </fieldset>
    </div>
  );
}
