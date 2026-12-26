// Stations that name the same machine stand together in the Stations table (#484): grouping is a pure function, so the table only draws the
// rows it is handed — a heading row where a group stands, a group a page cuts carrying its heading onto both pages, and a name cut short
// under its machine's heading when the machine's name already says it.
import { describe, expect, it } from "vitest";
import { groupByMachine, pageOf, shortName, wholeOf, type GroupRow } from "@/app/sessions/station-groups";

type St = { name: string; machine: string | null };
const st = (name: string, machine: string | null): St => ({ name, machine });
const machineOf = (s: St) => s.machine;
const STUDIO = "Studio";
const STUDIO_ONE = "Studio One";

/** The rows as words, for a short assertion: a group by its machine and its stations' names, a plain station by its name. */
const shape = (rows: GroupRow<St>[]) =>
  rows.map(r => (r.kind === "machine" ? `machine:${r.machine}[${r.items.map(i => i.name).join(",")}]` : `station:${r.item.name}`));

describe("grouping stations by machine", () => {
  it("leaves a machine's one shown station a plain row, and a station without a machine too", () => {
    expect(shape(groupByMachine([st("a", STUDIO), st("b", null)], machineOf))).toEqual(["station:a", "station:b"]);
  });

  it("puts the stations of one machine together under one heading, in today's order", () => {
    expect(shape(groupByMachine([st(STUDIO_ONE, STUDIO), st("Studio Two", STUDIO)], machineOf))).toEqual(["machine:Studio[Studio One,Studio Two]"]);
  });

  it("stands a group where its first station would stand, keeps the order within it, and leaves the others between", () => {
    const rows = groupByMachine([st("a", STUDIO), st("b", null), st("c", STUDIO), st("d", null), st("e", STUDIO)], machineOf);
    expect(shape(rows)).toEqual(["machine:Studio[a,c,e]", "station:b", "station:d"]);
  });
});

describe("the page of a grouped table", () => {
  const group: GroupRow<St> = { kind: "machine", machine: STUDIO, items: [st("a", STUDIO), st("b", STUDIO), st("c", STUDIO), st("d", STUDIO)] };
  const plain = (name: string): GroupRow<St> => ({ kind: "station", item: st(name, null) });
  const rows = [group, plain("box"), plain("laptop"), plain("tablet")];
  const ab = "machine:Studio[a,b]";
  const box = "station:box";
  const laptop = "station:laptop";

  it("counts stations, not headings", () => {
    expect(shape(pageOf(rows, 0, 2))).toEqual([ab]);
    expect(shape(pageOf(rows, 1, 2))).toEqual(["machine:Studio[c,d]"]);
    expect(shape(pageOf(rows, 2, 2))).toEqual([box, laptop]);
    expect(shape(pageOf(rows, 3, 2))).toEqual(["station:tablet"]);
  });

  it("carries a group's heading onto both pages it cuts, with only that page's stations under it", () => {
    const cut = [plain("box"), group, plain("laptop")];
    expect(shape(pageOf(cut, 0, 2))).toEqual([box, "machine:Studio[a]"]);
    expect(shape(pageOf(cut, 1, 2))).toEqual(["machine:Studio[b,c]"]);
    expect(shape(pageOf(cut, 2, 2))).toEqual(["machine:Studio[d]", laptop]);
  });

  it("leaves a group wholly on a later page without its heading on the first", () => {
    const late = [plain("box"), plain("laptop"), group];
    expect(shape(pageOf(late, 0, 2))).toEqual([box, laptop]);
    expect(shape(pageOf(late, 1, 2))).toEqual([ab]);
    expect(shape(pageOf(late, 2, 2))).toEqual(["machine:Studio[c,d]"]);
  });
});

describe("a station's name under its machine's heading", () => {
  it("is cut to what the machine's name doesn't already say, and stays whole otherwise", () => {
    expect(shortName(STUDIO_ONE, STUDIO)).toBe("One");
    expect(shortName(STUDIO, STUDIO)).toBe(STUDIO);
    expect(shortName("Laptop", STUDIO)).toBe("Laptop");
    expect(shortName(STUDIO_ONE, null)).toBe(STUDIO_ONE);
  });
});

describe("the whole of a grouped table", () => {
  it("gives each machine group its whole items, so a heading's counts stand on every page the group is cut across", () => {
    const whole = wholeOf(groupByMachine([st("a", STUDIO), st("b", null), st("c", STUDIO)], machineOf));
    expect([...whole.keys()]).toEqual([STUDIO]);
    expect(whole.get(STUDIO)?.map(i => i.name)).toEqual(["a", "c"]);
  });
});
