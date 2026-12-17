// How the chat writes days: in the reader's language and time zone (their settings). Only dates without a time are written here, which
// every browser writes as the server does; times of day come from next-app-kit's stamp ("clock"), which takes care of the browsers' ways.
import type { Stamp } from "next-app-kit/display";
import type { Copy } from "@/components/copy";

/** The reader's language and time zone. */
export type Clock = { lang: string; timeZone: string; now: string };

/** The calendar day of an instant in the reader's time zone, as 2026-12-10. */
const dateKey = (at: string | Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(at));

/** A day heading: Today, Yesterday, or the date. */
export function dayOf(at: string, clock: Clock, t: Copy["chat"]): string {
  const day = dateKey(at, clock.timeZone);
  const today = dateKey(clock.now, clock.timeZone);
  const yesterday = dateKey(new Date(new Date(clock.now).getTime() - 86_400_000), clock.timeZone);
  if (day === today) {
    return t.today;
  }
  if (day === yesterday) {
    return t.yesterday;
  }
  return new Intl.DateTimeFormat(clock.lang, { day: "numeric", month: "long", year: "numeric", timeZone: clock.timeZone }).format(new Date(at));
}

/** A conversation's last time in the list: the time today (`time`, the kit's clock), the date before. */
export function whenOf(at: string, clock: Clock, time: Stamp): string {
  if (dateKey(at, clock.timeZone) === dateKey(clock.now, clock.timeZone)) {
    return time(at);
  }
  return new Intl.DateTimeFormat(clock.lang, { day: "numeric", month: "short", timeZone: clock.timeZone }).format(new Date(at));
}
