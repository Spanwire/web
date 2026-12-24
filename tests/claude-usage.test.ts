// A station's Claude usage on its row and card (#425): the 5-hour and 7-day use, when each resets, a warning from 90 % of the 5-hour
// limit, and nothing for a station that reports none.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StationView } from "@/client/types";
import { usageOf } from "@/app/sessions/session-text";
import { UsageBadge } from "@/app/sessions/StationParts";
import { copyFor } from "@/components/copy";

const EN = copyFor("en").sessions;
const DE = copyFor("de").sessions;
const NOW = Date.parse("2026-12-05T09:30:00.000Z");
type Usage = NonNullable<NonNullable<StationView["host"]>["claudeUsage"]>;
const station = (claudeUsage: Usage | null) => ({ id: "s1", name: "devbox", host: { claudeUsage } }) as unknown as StationView;
const USAGE: Usage = {
  fiveHour: { utilization: 81.4, resetsAt: "2026-12-05T12:00:00.000Z" },
  sevenDay: { utilization: 33.5, resetsAt: "2026-12-06T10:30:00.000Z" },
  at: "2026-12-05T09:20:00.000Z",
};

describe("a station's Claude usage (#425)", () => {
  it("says both numbers, rounded, and when each resets", () => {
    expect(usageOf(station(USAGE), NOW, EN)).toEqual({
      text: "Claude 5h 81 % · 7d 34 %",
      title: "Its Claude login's use: the 5-hour limit resets in 2 h 30 min, the 7-day limit resets in 25 h 00 min; read 10 min ago.",
      high: false,
    });
    expect(usageOf(station(USAGE), NOW, DE)?.text).toBe("Claude 5h 81 % · 7d 34 %");
  });

  it("warns from 90 % of the 5-hour limit", () => {
    expect(usageOf(station({ ...USAGE, fiveHour: { utilization: 90, resetsAt: null } }), NOW, EN)?.high).toBe(true);
    const html = renderToStaticMarkup(createElement(UsageBadge, { s: station({ ...USAGE, fiveHour: { utilization: 95, resetsAt: null } }), now: NOW, t: EN }));
    expect(html).toContain('data-variant="warning"');
    expect(html).toContain("Claude 5h 95 %");
  });

  it("says a limit has reset when its time lies past, never a negative time", () => {
    const old = { ...USAGE, fiveHour: { utilization: 97, resetsAt: "2026-12-05T09:25:00.000Z" } };
    expect(usageOf(station(old), NOW, EN)?.title).toBe(
      "Its Claude login's use: the 5-hour limit has reset since, the 7-day limit resets in 25 h 00 min; read 10 min ago.",
    );
    expect(usageOf(station(old), NOW, DE)?.title).toContain("Das 5-Stunden-Limit ist seitdem zurückgesetzt, das 7-Tage-Limit setzt sich in");
    expect(usageOf(station(old), NOW, EN)?.title).not.toMatch(/-\d/);
  });

  it("shows a dash for a window Anthropic gave none of", () => {
    expect(usageOf(station({ ...USAGE, sevenDay: null }), NOW, EN)?.text).toBe("Claude 5h 81 % · 7d —");
  });

  it("shows nothing for a station that reports no usage", () => {
    expect(usageOf(station(null), NOW, EN)).toBeNull();
    expect(usageOf({ id: "s1", host: null } as unknown as StationView, NOW, EN)).toBeNull();
    expect(renderToStaticMarkup(createElement(UsageBadge, { s: station(null), now: NOW, t: EN }))).toBe("");
  });
});
