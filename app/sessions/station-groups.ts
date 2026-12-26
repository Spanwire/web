// Stations that name the same machine stand together in the Stations table (#484): grouping is a pure function, so the table only draws the
// rows it is handed — a heading row where a group stands, a group a page cuts carrying its heading onto both of its pages, and a name cut
// short under its machine's heading when the machine's name already says it.
/** One row of a grouped table: a station on its own, or a machine's stations under one heading. */
export type GroupRow<T> = { kind: "station"; item: T } | { kind: "machine"; machine: string; items: T[] };

/**
 * Groups items by their machine: a machine's items stand together where its first one would stand, in the order they come; a machine with
 * only one item in the whole list stays a plain row, and so does an item without a machine.
 */
export function groupByMachine<T>(items: T[], machineOf: (item: T) => string | null): GroupRow<T>[] {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const item of items) {
    const machine = machineOf(item);
    if (machine) {
      if (seen.has(machine)) {
        shared.add(machine);
      }
      seen.add(machine);
    }
  }
  const rows: GroupRow<T>[] = [];
  const open = new Map<string, { kind: "machine"; machine: string; items: T[] }>();
  for (const item of items) {
    const machine = machineOf(item);
    if (!machine || !shared.has(machine)) {
      rows.push({ kind: "station", item });
      continue;
    }
    let group = open.get(machine);
    if (!group) {
      group = { kind: "machine", machine, items: [] };
      open.set(machine, group);
      rows.push(group);
    }
    group.items.push(item);
  }
  return rows;
}

/**
 * The page of a grouped table: `size` items at a time, headings counted as nothing. A group a page cuts keeps its heading on both of its
 * pages, with only that page's items under it; a group wholly on a later page carries no heading on the earlier one.
 */
export function pageOf<T>(rows: GroupRow<T>[], page: number, size: number): GroupRow<T>[] {
  const start = page * size;
  const end = start + size;
  const out: GroupRow<T>[] = [];
  let pos = 0;
  for (const row of rows) {
    const n = row.kind === "machine" ? row.items.length : 1;
    if (pos + n > start && pos < end) {
      out.push(row.kind === "station" ? row : { ...row, items: row.items.slice(Math.max(0, start - pos), Math.min(n, end - pos)) });
    }
    pos += n;
    if (pos >= end) {
      break;
    }
  }
  return out;
}

/** A station's name under its machine's heading: cut to what the machine's name doesn't already say ("Studio One" under "Studio" is "One");
 * whole when the machine's name doesn't prefix it, or there is no machine. */
export function shortName(name: string, machine: string | null): string {
  const prefix = machine ? `${machine} ` : "";
  return prefix && name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

/** Each machine group's whole items, keyed by its machine: a heading's counts stand whole on every page a cut group appears on. */
export function wholeOf<T>(rows: GroupRow<T>[]): Map<string, T[]> {
  const whole = new Map<string, T[]>();
  for (const row of rows) {
    if (row.kind === "machine") {
      whole.set(row.machine, row.items);
    }
  }
  return whole;
}
