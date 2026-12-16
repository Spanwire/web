// The wire graph's legend, behind a "?" in the graph's corner: every kind of circle and line the graph draws, each beside a sample drawn
// with the graph's own classes (globals.css), so the legend always looks like the graph. A <details>, so it opens without script; a click
// outside or Escape closes it.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";

/** The legend's strings. */
export type LegendCopy = {
  legendHelp: string;
  legendLabel: string;
  legendLive: string;
  legendIdle: string;
  legendOffline: string;
  legendSelected: string;
  legendFlash: string;
  legendWaiting: string;
  legendWire: string;
  legendHot: string;
  legendCross: string;
};

const Sample = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden="true" viewBox="-16 -12 32 24" className="h-6 w-8 shrink-0 overflow-visible">
    {children}
  </svg>
);

const Agent = ({ status = "live", children, ...marks }: { status?: string; "data-flash"?: boolean; "data-selected"?: boolean; children?: ReactNode }) => (
  <g className="node" data-status={status} {...marks}>
    <circle className="ring" r={11} />
    <circle className="core" r={8} />
    {children}
  </g>
);

/** Closes the open legend on a click outside it or on Escape. */
function useClosing(box: RefObject<HTMLDetailsElement | null>, open: boolean) {
  useEffect(() => {
    const close = () => box.current?.removeAttribute("open");
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    const onEscape = (e: KeyboardEvent) => e.key === "Escape" && close();
    if (open) {
      document.addEventListener("pointerdown", outside);
      document.addEventListener("keydown", onEscape);
    }
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [box, open]);
}

/** Every mark the graph draws, as a sample and its meaning. */
function legendRows(t: LegendCopy, idleMinutes: number): [ReactNode, string][] {
  return [
    [<Agent key="s" />, fill(t.legendLive, { n: idleMinutes })],
    [<Agent key="s" status="idle" />, fill(t.legendIdle, { n: idleMinutes })],
    [<Agent key="s" status="offline" />, t.legendOffline],
    [<Agent key="s" data-selected />, t.legendSelected],
    [<Agent key="s" data-flash />, t.legendFlash],
    [
      <Agent key="s">
        <g className="badge" transform="translate(8 -7)">
          <rect x={-6} y={-6} width={12} height={12} rx={6} />
          <text dy={3.5}>{3}</text>
        </g>
      </Agent>,
      t.legendWaiting,
    ],
    [<path key="s" className="wire" d="M-15 0 H15" />, t.legendWire],
    [<path key="s" className="wire" data-hot="true" d="M-15 0 H15" />, t.legendHot],
    [<path key="s" className="wire" data-cross="true" d="M-15 0 H15" />, t.legendCross],
  ];
}

/** The legend behind the "?" in the graph's corner. */
export function GraphLegend({ t, idleMinutes }: { t: LegendCopy; idleMinutes: number }) {
  const box = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useClosing(box, open);
  const rows = legendRows(t, idleMinutes);
  return (
    <details ref={box} className="absolute top-2.5 right-3 z-10" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary
        aria-label={t.legendHelp}
        title={t.legendHelp}
        className="grid size-7 cursor-pointer list-none place-items-center rounded-sm border border-border bg-card/85 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden"
      >
        <Icon icon={ACTION_ICONS.help} />
      </summary>
      <div className="absolute right-0 mt-1.5 w-72 rounded-md border border-border bg-popover p-3 text-popover-foreground shadow-lg">
        <h3 className="mb-2 text-sm font-semibold">{t.legendLabel}</h3>
        <ul className="grid gap-1.5 tabular-nums text-label text-muted-foreground">
          {rows.map(([sample, text]) => (
            <li key={text} className="flex items-center gap-2.5">
              <Sample>{sample}</Sample>
              {text}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
