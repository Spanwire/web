// A station's update (#487): the badge with the newer release beside its name, nothing when it is up to date, and on the station's own
// page the notice with the version it runs, the command to copy and the restart line.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StationView } from "@/client/types";
import { UpdateBadge } from "@/app/sessions/StationParts";
import { UpdateNotice } from "@/app/sessions/UpdateNotice";
import { copyFor } from "@/components/copy";

const EN = copyFor("en").sessions;
const DE = copyFor("de").sessions;
type Update = NonNullable<StationView["update"]>;
const UPDATE: Update = { latest: "0.17.1", command: "curl -fsSL https://spanwire.app/station.sh | sh" };
const station = (update: Update | null, version = "0.16.0") => ({ id: "s1", name: "devbox", host: { version }, update }) as unknown as StationView;

describe("a station's update (#487)", () => {
  it("marks the station with the newer release", () => {
    const html = renderToStaticMarkup(createElement(UpdateBadge, { s: station(UPDATE), t: EN }));
    expect(html).toContain('data-variant="warning"');
    expect(html).toContain('data-testid="station-update"');
    expect(html).toContain("0.17.1 available");
    expect(renderToStaticMarkup(createElement(UpdateBadge, { s: station(UPDATE), t: DE }))).toContain("0.17.1 verfügbar");
  });

  it("shows nothing for a station that is up to date", () => {
    expect(renderToStaticMarkup(createElement(UpdateBadge, { s: station(null), t: EN }))).toBe("");
  });

  it("shows the version it runs, the command and the restart line on the station's own page", () => {
    const html = renderToStaticMarkup(createElement(UpdateNotice, { s: station(UPDATE), t: EN }));
    expect(html).toContain("This station runs version 0.16.0; 0.17.1 is newer.");
    expect(html).toContain(UPDATE.command);
    expect(html).toContain("After the update, the station&#x27;s service has to be restarted.");
    expect(renderToStaticMarkup(createElement(UpdateNotice, { s: station(null), t: EN }))).toBe("");
  });
});
