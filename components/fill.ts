/** Fills `{name}` placeholders in a copy string: client components get plain strings, never functions. */
export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));

/** `one` filled with {n} when n is 1, `many` otherwise: the copy's singular and plural. */
export const count = (n: number, one: string, many: string): string => fill(n === 1 ? one : many, { n });

/** "3 h 05 min", "41 min" or "under a minute", in the copy's words. */
export function duration(ms: number, t: { hours: string; minutes: string; lessThanMinute: string }): string {
  const m = Math.floor(Math.max(0, ms) / 60_000);
  if (m < 1) {
    return t.lessThanMinute;
  }
  if (m < 60) {
    return fill(t.minutes, { m });
  }
  return fill(t.hours, { h: Math.floor(m / 60), m: String(m % 60).padStart(2, "0") });
}
