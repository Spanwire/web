import type { DateFormat } from "next-app-kit/display";

/**
 * How Spanwire writes dates, given to next-app-kit's `stamp` and `<DisplaySettings>`: the kit's lengths with a 24-hour clock, "Dec 3, 19:14"
 * in tables ("short"), "Dec 3, 2026, 19:14" in the inspector ("long"), "19:14" ("clock") and "19:14:05" in the live log ("tick").
 */
export const FORMAT: DateFormat = { hourCycle: "h23" };
