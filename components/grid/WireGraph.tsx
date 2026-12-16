// The wire graph (brand design-system.md): agents as nodes, sagging wires between agents that have messaged each other, dashed when they
// cross to another company. A message that arrives travels as a green dot along its wire, the wire lights up, the receiving node flashes.
// Every node says its status in words; nodes are buttons (Enter or Space selects one for the inspector). No motion under reduced motion.
import { useEffect, useMemo, useRef, useState, type FocusEvent, type RefObject } from "react";
import type { GridAgent, GridMessage, GridWire } from "@/client/types";
import { fill } from "@/components/fill";

/** The graph's strings, plain so a client component can take them. */
export type GraphCopy = { graphLabel: string; agentLabel: string; otherCompany: string; waitingN: string; status: Record<GridAgent["status"], string> };

type Point = { x: number; y: number };

type Box = { w: number; h: number };

/** Below this width the graph is a phone's: names only, the status and owner in the node's label and the inspector. */
const COMPACT = 560;
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** How many wires each agent has. */
function degreesOf(wires: GridWire[]): Map<string, number> {
  const degree = new Map<string, number>();
  for (const id of wires.flatMap(x => [x.a, x.b])) {
    degree.set(id, (degree.get(id) ?? 0) + 1);
  }
  return degree;
}

/** The node in the middle: the most connected agent once there are four or more and it has two wires, or the only one. */
function hubOf(sorted: GridAgent[], degree: Map<string, number>): GridAgent | null {
  if (sorted.length === 1) {
    return sorted[0]!;
  }
  const best = sorted.reduce((m, a) => ((degree.get(a.id) ?? 0) > (degree.get(m.id) ?? 0) ? a : m), sorted[0]!);
  return sorted.length >= 4 && (degree.get(best.id) ?? 0) >= 2 ? best : null;
}

/** Where each node stands, in the stage's own pixels: the most connected agent in the middle once there are four or more, the others on
 *  one or two ellipses that fill the stage (room left for the labels below each node and the legend at the top). */
function layout(agents: GridAgent[], wires: GridWire[], { w, h }: Box): Map<string, Point> {
  const at = new Map<string, Point>();
  if (!agents.length) {
    return at;
  }
  const compact = w < COMPACT;
  // Room above the top node (its ring, the legend) and below the bottom one (its name, and on a desktop its status line).
  const [top, bottom] = compact ? [34, 50] : [42, 68];
  const center = { x: w / 2, y: (top + h - bottom) / 2 };
  const sorted = [...agents].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const hub = hubOf(sorted, degreesOf(wires));
  if (hub) {
    at.set(hub.id, center);
  }
  const ring = sorted.filter(a => a !== hub);
  const two = ring.length > 14;
  const rx = Math.max(60, w / 2 - (compact ? 46 : 110));
  const ry = Math.max(40, (h - top - bottom) / 2);
  ring.forEach((a, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / ring.length;
    const k = two && i % 2 === 1 ? 0.55 : 1;
    at.set(a.id, { x: center.x + rx * k * Math.cos(angle), y: center.y + ry * k * Math.sin(angle) });
  });
  return at;
}

const curve = (a: Point, b: Point) => {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 + Math.min(60, Math.hypot(b.x - a.x, b.y - a.y) * 0.12);
  return `M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}`;
};

const wireKey = (x: string, y: string) => (x < y ? `${x}:${y}` : `${y}:${x}`);

/** The stage's size in its own pixels, once the browser has measured it, and again whenever it changes. */
function useStageBox(svg: RefObject<SVGSVGElement | null>): Box | null {
  // The graph is drawn only once the browser has measured the stage: the server can't know its size, and its Math.cos and Math.sin need not
  // agree with the browser's to the last digit, so server and first render are the same empty stage and hydrate without a mismatch.
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    const el = svg.current;
    const measure = () => {
      const r = el?.getBoundingClientRect();
      if (r?.width && r.height) {
        setBox(b => (b && Math.round(r.width) === b.w && Math.round(r.height) === b.h ? b : { w: Math.round(r.width), h: Math.round(r.height) }));
      }
    };
    const observer = new ResizeObserver(measure);
    if (el) {
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, [svg]);
  return box;
}

type Toggle = (set: (f: (s: Set<string>) => Set<string>) => void, key: string, ms: number) => void;
type Running = { timers: ReturnType<typeof setTimeout>[]; frames: number[]; dots: SVGCircleElement[] };

/** Adds a key to a set now and takes it out again after `ms`. */
function toggler(running: Running): Toggle {
  return (set, key, ms) => {
    set(s => new Set(s).add(key));
    const drop = () =>
      set(s => {
        const n = new Set(s);
        n.delete(key);
        return n;
      });
    running.timers.push(setTimeout(drop, ms));
  };
}

type Effects = { setHot: (f: (s: Set<string>) => Set<string>) => void; setFlash: (f: (s: Set<string>) => Set<string>) => void };

/** Sends one message's packet along its wire: the wire lights up, a dot travels from sender to recipient, the recipient flashes. */
function sendPacket(m: GridMessage, path: SVGPathElement, layer: SVGGElement, running: Running, fx: Effects) {
  const toggle = toggler(running);
  toggle(fx.setHot, wireKey(m.fromId, m.toId), 1400);
  const length = path.getTotalLength();
  const forward = m.fromId < m.toId;
  const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  dot.setAttribute("r", "4.5");
  dot.setAttribute("class", "packet");
  layer.append(dot);
  running.dots.push(dot);
  const start = performance.now();
  const duration = 900 + length * 1.4;
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / duration);
    const p = path.getPointAtLength((forward ? k : 1 - k) * length);
    dot.setAttribute("cx", String(p.x));
    dot.setAttribute("cy", String(p.y));
    if (k < 1) {
      running.frames.push(requestAnimationFrame(step));
      return;
    }
    dot.remove();
    toggle(fx.setFlash, m.toId, 260);
  };
  running.frames.push(requestAnimationFrame(step));
}

type PacketPlace = { paths: Map<string, SVGPathElement>; layer: SVGGElement | null; running: Running; set: Effects };

/** Sends a message's packet along its wire after `delay` ms, when the wire is drawn. */
function schedulePacket(m: GridMessage, delay: number, { paths, layer, running, set }: PacketPlace) {
  const path = paths.get(wireKey(m.fromId, m.toId));
  if (path && layer) {
    running.timers.push(setTimeout(() => sendPacket(m, path, layer, running, set), delay));
  }
}

/** The wires lit and the nodes flashing while the messages that just arrived travel, at most twelve, 180ms apart; none under reduced motion. */
function usePackets(incoming: GridMessage[], reduce: boolean, paths: RefObject<Map<string, SVGPathElement>>, packets: RefObject<SVGGElement | null>) {
  const [hot, setHot] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<Set<string>>(new Set());
  useEffect(() => {
    const running: Running = { timers: [], frames: [], dots: [] };
    const moving = reduce ? [] : incoming.slice(0, 12);
    moving.forEach((m, i) => schedulePacket(m, i * 180, { paths: paths.current, layer: packets.current, running, set: { setHot, setFlash } }));
    return () => {
      running.timers.forEach(clearTimeout);
      running.frames.forEach(cancelAnimationFrame);
      running.dots.forEach(d => d.remove());
    };
  }, [incoming, reduce, paths, packets]);
  return { hot, flash };
}

/** What the graph draws and who is selected. */
export type WireGraphProps = {
  agents: GridAgent[];
  wires: GridWire[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** Messages that just arrived, to send along their wires. */
  incoming: GridMessage[];
  reduce: boolean;
  workspace: string;
  t: GraphCopy;
};

/** The wire graph of a workspace: its agents as nodes, wires between those that have written to each other, packets for new messages. */
export function WireGraph({ agents, wires, selected, onSelect, incoming, reduce, workspace, t }: WireGraphProps) {
  const svg = useRef<SVGSVGElement>(null);
  const box = useStageBox(svg);
  const compact = box ? box.w < COMPACT : false;
  const at = useMemo(() => (box ? layout(agents, wires, box) : new Map<string, Point>()), [agents, wires, box]);
  const paths = useRef(new Map<string, SVGPathElement>());
  const packets = useRef<SVGGElement>(null);
  const { hot, flash } = usePackets(incoming, reduce, paths, packets);
  const [focused, setFocused] = useState<string | null>(null);
  const shown = agents.flatMap(a => {
    const p = at.get(a.id);
    return p ? [{ a, p }] : [];
  });
  // The drawing is hidden from screen readers; each node is a button over its drawing, which the drawing follows (selected, focused).
  return (
    <section aria-label={fill(t.graphLabel, { workspace })} className="absolute inset-0 size-full">
      <svg ref={svg} viewBox={box ? `0 0 ${box.w} ${box.h}` : undefined} className="absolute inset-0 size-full" aria-hidden="true">
        <Wires wires={wires} at={at} hot={hot} paths={paths} />
        <g ref={packets} />
        {shown.map(({ a, p }) => (
          <Node key={a.id} agent={a} at={p} compact={compact} selected={selected === a.id} focused={focused === a.id} flash={flash.has(a.id)} t={t} />
        ))}
      </svg>
      {shown.map(({ a, p }) => (
        <NodeButton key={a.id} agent={a} at={p} compact={compact} selected={selected === a.id} onSelect={onSelect} setFocused={setFocused} t={t} />
      ))}
    </section>
  );
}

/** The wires, lit while a packet travels, dashed across companies; each path is kept by its key for the packets to follow. */
function Wires({ wires, at, hot, paths }: { wires: GridWire[]; at: Map<string, Point>; hot: Set<string>; paths: RefObject<Map<string, SVGPathElement>> }) {
  const keep = (key: string) => (el: SVGPathElement | null) => {
    if (el) {
      paths.current.set(key, el);
    } else {
      paths.current.delete(key);
    }
  };
  return wires.map(w => {
    const a = at.get(w.a);
    const b = at.get(w.b);
    const key = wireKey(w.a, w.b);
    return a && b ? <path key={key} ref={keep(key)} className="wire" data-hot={hot.has(key)} data-cross={w.otherCompany} d={curve(a, b)} /> : null;
  });
}

/** The line under a node's name: whose it is and its status. */
function subOf(a: GridAgent, t: GraphCopy) {
  const whose = a.otherCompany ? `${a.person} · ${t.otherCompany}` : a.person;
  return [whose, t.status[a.status]].join(" · ");
}

type NodeProps = { agent: GridAgent; at: Point; compact: boolean; selected: boolean; focused: boolean; flash: boolean; t: GraphCopy };

/** One agent's drawing: its ring in its status colour, its initials, a badge with what waits for it, and its name and status line below. */
function Node({ agent: a, at: p, compact, selected, focused, flash, t }: NodeProps) {
  // How many messages wait is the amber badge on the ring, so the ring keeps its status colour (green is live) and amber stays a mark.
  return (
    <g
      className="node"
      data-status={a.status}
      data-waiting={a.waiting > 0}
      data-flash={flash}
      data-selected={selected}
      data-focus={focused}
      transform={`translate(${p.x} ${p.y})`}
    >
      <NodeFace name={a.name} waiting={a.waiting} sub={subOf(a, t)} compact={compact} />
    </g>
  );
}

type NodeButtonProps = {
  agent: GridAgent;
  at: Point;
  compact: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
  setFocused: (id: string | null) => void;
  t: GraphCopy;
};

/** The ring's radius, and how far below the node's centre its labels end (the status line, or the name on a phone). */
const RING = 29;
const LABELS_END = { full: 61, compact: 46 };

/** The button over a node's drawing, as large as the ring and its labels; the label read out says all the drawing shows. */
function NodeButton({ agent: a, at: p, compact, selected, onSelect, setFocused, t }: NodeButtonProps) {
  const sub = subOf(a, t);
  const said = a.waiting ? `${sub} · ${fill(t.waitingN, { n: a.waiting })}` : sub;
  // The labels are set in the monospaced font, so their width in ch is their length; the ring is the least.
  const nameWidth = short(a.name, compact ? 12 : 24).length;
  const subWidth = compact ? 0 : short(sub, 44).length;
  const widest = Math.max(nameWidth, subWidth);
  const height = RING + (compact ? LABELS_END.compact : LABELS_END.full);
  const style = { left: p.x, top: p.y - RING, height, width: `max(${2 * RING}px, ${widest}ch)` };
  // Only a keyboard focus (focus-visible) draws the dashed ring, as on any other control.
  const onFocus = (e: FocusEvent<HTMLButtonElement>) => setFocused(e.currentTarget.matches(":focus-visible") ? a.id : null);
  return (
    <button
      type="button"
      className="absolute -translate-x-1/2 cursor-pointer rounded-md tabular-nums text-[12px] outline-none"
      style={style}
      aria-pressed={selected}
      aria-label={fill(t.agentLabel, { name: a.name, status: said })}
      onClick={() => onSelect(a.id)}
      onFocus={onFocus}
      onBlur={() => setFocused(null)}
    />
  );
}

/** What a node draws, hidden from screen readers (its label says it). */
function NodeFace({ name, waiting, sub, compact }: { name: string; waiting: number; sub: string; compact: boolean }) {
  const count = waiting > 99 ? "99+" : String(waiting);
  return (
    <>
      <circle className="ring" r={29} />
      <circle className="core" r={22} />
      <text className="tag" dy={4} aria-hidden="true">
        {name.slice(0, 2).toUpperCase()}
      </text>
      {waiting > 0 && (
        <g className="badge" transform="translate(17 -17)" aria-hidden="true">
          <rect x={-(5 + count.length * 3.3)} y={-8} width={10 + count.length * 6.6} height={16} rx={8} />
          <text dy={3.5}>{count}</text>
        </g>
      )}
      <text dy={42} aria-hidden="true">
        {short(name, compact ? 12 : 24)}
      </text>
      {!compact && (
        <text className="sub" dy={57} aria-hidden="true">
          {short(sub, 44)}
        </text>
      )}
    </>
  );
}
