// Waking a machine (#61, Spanwire/spanwire#322): what the wake control says for each reason a station can't be woken and each state of
// a wake-up in flight, the wake action's answer and the hub's refusals, the wake-for-tasks switch, the two notification sentences, and
// the waiting task's reason.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StationView, TaskWaiting } from "@/client/types";
import { StationWake } from "@/app/sessions/StationWake";
import { TasksPart } from "@/app/sessions/TasksPart";
import { wakeMachine } from "@/app/sessions/actions";
import { saveTaskSetting } from "@/app/tasks/actions";
import { waitingText } from "@/app/tasks/board";
import { headline } from "@/components/notifications/text";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const EN = copyFor("en").sessions;
const DE = copyFor("de").sessions;
const ASKED_AT = "2026-12-26T12:00:00Z";
const NOW = Date.parse(ASKED_AT);
const wake = (x: Partial<StationView["wake"]>): StationView =>
  ({ id: "s1", name: "devbox", wake: { forTasks: false, state: null, askedAt: null, blocked: null, message: null, ...x } }) as unknown as StationView;
const markup = (s: StationView | null, t = EN, full = false) => renderToStaticMarkup(createElement(StationWake, { s, t, now: NOW, full }));
/** Copy as static markup shows it: an apostrophe becomes `&#x27;`. */
const esc = (s: string) => s.replaceAll("'", "&#x27;");

describe("the wake control (#61)", () => {
  it("offers the wake button when nothing blocks it, by the machine's name", () => {
    const html = markup(wake({ blocked: null }));
    expect(html).toContain(">Wake</button>");
    expect(html).toContain('aria-label="Wake devbox"');
    expect(markup(wake({ blocked: null }), DE)).toContain("Wecken");
  });

  it("says nothing for a station that is online, one with no hub data, or none at all", () => {
    expect(markup(wake({ blocked: "online" }))).toBe("");
    expect(markup(null)).toBe("");
  });

  it("shows the button again once a wake-up ended and the hub carries no state", () => {
    const html = markup(wake({ state: null, blocked: null }));
    expect(html).toContain(">Wake</button>");
  });

  it("announces only Waking… to a screen reader, the ticking time beside it", () => {
    const html = markup(wake({ state: "waking", askedAt: "2026-12-26T11:57:30Z" }));
    expect(html).toContain(`<span aria-live="polite">${EN.wakeMachineWaking}</span>`);
    expect(html).toContain("asked 2 min ago");
    expect(markup(wake({ state: "waking", askedAt: "2026-12-26T11:57:30Z" }), DE)).toContain("vor 2 min angefragt");
  });

  it("shows Waking… without a time when the hub gave none", () => {
    const html = markup(wake({ state: "waking", askedAt: null }));
    expect(html).toContain(EN.wakeMachineWaking);
    expect(html).not.toContain("ago");
  });
  it("keeps the causes out of a station that is waking or wakeable", () => {
    expect(markup(wake({ state: "waking", askedAt: null }))).not.toContain(EN.wakeMachineCauses);
    expect(markup(wake({ blocked: null }))).not.toContain(EN.wakeMachineCauses);
  });
});

describe("a blocked or failed machine (#61)", () => {
  it.each(["presence", "no_address", "no_helper"] as const)("on the station's page says why it can't be woken, with no button: %s", b => {
    const html = markup(wake({ blocked: b }), EN, true);
    expect(html).toContain(esc(EN.wakeMachineBlocked[b]));
    expect(html).not.toContain("<button");
    expect(markup(wake({ blocked: b }), DE, true)).toContain(esc(DE.wakeMachineBlocked[b]));
  });

  it.each(["presence", "no_address", "no_helper"] as const)("in the table and the list says nothing about a machine that can't be woken: %s", b => {
    expect(markup(wake({ blocked: b }))).toBe("");
  });

  it("in the table and the list shows the failed sentence and Wake again, without the causes", () => {
    const html = markup(wake({ state: "failed" }));
    expect(html).toContain(esc(EN.wakeMachineFailed));
    expect(html).not.toContain(EN.wakeMachineCauses);
    expect(html).toContain("Wake again");
  });

  it("on the station's page lists the causes and offers Wake again after a wake-up failed", () => {
    const html = markup(wake({ state: "failed" }), EN, true);
    expect(html).toContain(esc(EN.wakeMachineFailed));
    expect(html).toContain(esc(EN.wakeMachineCauses));
    expect(html).toContain("Wake again");
    expect(html).toContain('aria-label="Wake devbox again"');
    const de = markup(wake({ state: "failed" }), DE, true);
    expect(de).toContain(esc(DE.wakeMachineFailed));
    expect(de).toContain("Erneut wecken");
  });
});

describe("the wake action (#61)", () => {
  it("asks the hub once, with the station in the path, and answers what the control takes", async () => {
    const asked = hub([200, { station: "s1", state: "waking", sentBy: "bench", askedAt: ASKED_AT, givesUpAt: "2026-12-26T12:05:00Z" }]);
    expect(await wakeMachine("st 1")).toEqual({
      ok: true,
      value: { station: "s1", state: "waking", sentBy: "bench", askedAt: ASKED_AT, givesUpAt: "2026-12-26T12:05:00Z" },
    });
    expect(asked).toEqual([["POST", "/api/v1/stations/st%201/wake", undefined]]);
  });

  it.each([
    [409, { error: "This station keeps its sessions on its machine." }],
    [429, { error: "Asked a moment ago; wait." }],
  ] as const)("shows the hub's refusal as it came: %i", async (status, body) => {
    hub([status, body]);
    const r = await wakeMachine("st 1");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain(body.error);
    }
  });
});

describe("the wake-for-tasks switch (#61)", () => {
  const part = (on: boolean) =>
    renderToStaticMarkup(
      createElement(TasksPart, {
        station: { ...wake({ forTasks: on }), tasks: "on", tasksAtOnce: null, host: null },
        setData: () => {},
        say: () => {},
        t: EN,
      }),
    );

  it("shows the switch ticked as the hub has it, with its hint", () => {
    expect(part(true)).toContain('type="checkbox" checked=""');
    expect(part(false)).not.toContain('type="checkbox" checked=""');
    expect(part(false)).toContain(EN.taskSetting.wakeForTasks);
    expect(part(false)).toContain(EN.taskSetting.wakeForTasksHint);
  });

  it("sends the switch to the hub with the rest of the setting, and takes the new one back", async () => {
    const asked = hub([200, { name: "Mac", tasks: "on", tasksAtOnce: null, wakeForTasks: true }]);
    expect(await saveTaskSetting("st 1", "on", null, true)).toEqual({
      ok: true,
      value: { name: "Mac", tasks: "on", tasksAtOnce: null, wakeForTasks: true },
    });
    expect(asked).toEqual([["PATCH", "/api/v1/stations/st%201/install", { tasks: "on", tasksAtOnce: null, wakeForTasks: true }]]);
  });
});

describe("the wake notification (#61)", () => {
  const about = { kind: "station.wake" as const, station: { id: "st1", name: "devbox" }, session: null, agent: null, detail: null };
  it("has a sentence for a wake-up sent and one for a failed one, in both languages", () => {
    expect(headline(copyFor("en").notifications, { ...about, tone: "done" })).toBe("Sent devbox a wake-up packet");
    expect(headline(copyFor("en").notifications, { ...about, tone: "failed" })).toBe("Waking devbox failed");
    expect(headline(copyFor("de").notifications, { ...about, tone: "done" })).toBe("Weckpaket an devbox geschickt");
    expect(headline(copyFor("de").notifications, { ...about, tone: "failed" })).toBe("Das Wecken von devbox ist fehlgeschlagen");
  });
});

describe("a waiting task's offline reason (#61)", () => {
  const waits = (w: Partial<TaskWaiting>): TaskWaiting => ({ reason: "offline", stations: [], detail: null, ...w });
  const tasksCopy = copyFor("en").tasks;

  it("shows the hub's reason when it gives one, like the wake-up's own words", () => {
    expect(waitingText(waits({ detail: "devbox is being woken." }), tasksCopy)).toBe("devbox is being woken.");
  });

  it("falls back to the page's own words when the hub gives none", () => {
    expect(waitingText(waits({ stations: [{ id: "a", name: "devbox", running: 0, atOnce: 1, why: null }] }), tasksCopy)).toBe(
      tasksCopy.waiting.offlineNamed.replace("{stations}", "devbox"),
    );
    expect(waitingText(waits({}), tasksCopy)).toBe(tasksCopy.waiting.offline);
  });
});
