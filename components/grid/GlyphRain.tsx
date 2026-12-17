// The quiet glyph rain behind the wire graph (brand design-system.md): columns of hex digits and operators in --rain, fading as they fall.
// Decorative: hidden from screen readers, drawn only while `on`, never under reduced motion.
import { useEffect, useRef } from "react";
import { glyph } from "./motion";

const SIZE = 14;
const FRAME_MS = 55;

type Drop = { columns: number[]; width: number; height: number };

/** Fits the canvas to its box at the device's pixel ratio and starts every column at a random height above it. */
function fit(cv: HTMLCanvasElement, cx: CanvasRenderingContext2D, drop: Drop) {
  const r = cv.getBoundingClientRect();
  const d = devicePixelRatio || 1;
  drop.width = r.width;
  drop.height = r.height;
  cv.width = r.width * d;
  cv.height = r.height * d;
  cx.setTransform(d, 0, 0, d, 0, 0);
  drop.columns = Array.from({ length: Math.ceil(r.width / SIZE) }, () => Math.random() * -40);
}

/** One frame: what was drawn fades, then every column gets its next glyph. */
function frame(cv: HTMLCanvasElement, cx: CanvasRenderingContext2D, drop: Drop) {
  const rain = getComputedStyle(cv).getPropertyValue("--rain").trim() || "61 255 140";
  // Fade what was drawn toward transparent, so the panel's own fill shows through in both themes.
  cx.globalCompositeOperation = "destination-out";
  cx.fillStyle = "rgb(0 0 0 / 0.12)";
  cx.fillRect(0, 0, drop.width, drop.height);
  cx.globalCompositeOperation = "source-over";
  cx.font = `${SIZE}px ${getComputedStyle(cv).fontFamily}`;
  drop.columns.forEach((y, i) => {
    cx.fillStyle = Math.random() < 0.04 ? `rgb(${rain} / 0.95)` : `rgb(${rain} / 0.55)`;
    cx.fillText(glyph(), i * SIZE, y * SIZE);
    drop.columns[i] = y * SIZE > drop.height && Math.random() > 0.975 ? 0 : y + 1;
  });
}

/** Starts the rain on the canvas; returns what stops it and clears the canvas. */
function startRain(cv: HTMLCanvasElement, cx: CanvasRenderingContext2D): () => void {
  const drop: Drop = { columns: [], width: 0, height: 0 };
  const observer = new ResizeObserver(() => fit(cv, cx, drop));
  observer.observe(cv);
  fit(cv, cx, drop);
  let timer: ReturnType<typeof setTimeout>;
  let next = 0;
  const draw = () => {
    frame(cv, cx, drop);
    timer = setTimeout(() => (next = requestAnimationFrame(draw)), FRAME_MS);
  };
  draw();
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(next);
    observer.disconnect();
    cx.clearRect(0, 0, cv.width, cv.height);
  };
}

/** The glyph rain on a canvas filling its parent, running while `on`. */
export function GlyphRain({ on }: { on: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = canvas.current;
    const cx = cv?.getContext("2d");
    if (cv && cx && !on) {
      cx.clearRect(0, 0, cv.width, cv.height);
    }
    return cv && cx && on ? startRain(cv, cx) : () => {};
  }, [on]);
  return <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full font-mono opacity-70 dark:opacity-40" />;
}
