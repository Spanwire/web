// The contrast measured inside the page, where axe can't tell (contrast.spec.ts). These functions run in the browser: the spec injects their
// source text as one script, so each stands alone and calls the others only by name. Their names start with `contrast` so they don't
// shadow the page's own globals.

/** A canvas to turn any CSS colour into its numbers, made once per page. */
export function contrastCanvas(): CanvasRenderingContext2D {
  const w = window as unknown as { contrastContext?: CanvasRenderingContext2D };
  w.contrastContext ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  return w.contrastContext;
}

/** A CSS colour as red, green, blue (0–255) and alpha (0–1). */
export function contrastRgba(css: string): number[] {
  const ctx = contrastCanvas();
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#000";
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
}

/** `top` laid over `under`, as an opaque colour. */
export function contrastOver(top: number[], under: number[]): number[] {
  return [0, 1, 2].map(i => top[i]! * top[3]! + under[i]! * (1 - top[3]!)).concat(1);
}

/** The colour behind an element: its own and its ancestors' backgrounds, laid over white up to the first opaque one. */
export function contrastBehind(el: Element | null): number[] {
  const layers: number[][] = [];
  for (let e = el; e; e = e.parentElement) {
    const c = contrastRgba(getComputedStyle(e).backgroundColor);
    if (c[3]! > 0) {
      layers.push(c);
    }
    if (c[3] === 1) {
      break;
    }
  }
  return layers.reduceRight((under, top) => contrastOver(top, under), [255, 255, 255, 1]);
}

/** A colour's relative luminance (WCAG). */
export function contrastLuminance(c: number[]): number {
  const [r, g, b] = c.slice(0, 3).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The contrast ratio of two opaque colours. */
export function contrastRatio(a: number[], b: number[]): number {
  const [x, y] = [contrastLuminance(a), contrastLuminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** How faded an element is: text in a faded element is the fainter for it. */
export function contrastFade(el: Element): number {
  let o = 1;
  for (let e: Element | null = el; e; e = e.parentElement) {
    o *= Number(getComputedStyle(e).opacity);
  }
  return o;
}

/** Adds a line to `out` when the element's text in `colour` on `bg` falls under AA (3:1 for large text, else 4.5:1). */
export function contrastCheck(out: string[], name: string, el: Element, colour: number[], bg: number[]) {
  const fg = [...colour.slice(0, 3), colour[3]! * contrastFade(el)];
  const st = getComputedStyle(el);
  const px = parseFloat(st.fontSize);
  const large = px >= 24 || (px >= 18.66 && Number(st.fontWeight) >= 700);
  const r = contrastRatio(contrastOver(fg, bg), bg);
  if (r < (large ? 3 : 4.5)) {
    out.push(`${name}: ${r.toFixed(2)} < ${large ? 3 : 4.5}:1 (${st.color || st.fill})`);
  }
}

/** What a node's text stands on: a badge's count on the badge's own fill, other text on its halo, else on the panel. */
export function contrastNodeGround(t: Element): number[] {
  const st = getComputedStyle(t);
  const plate = t.closest(".badge")?.querySelector("rect");
  if (plate) {
    return contrastRgba(getComputedStyle(plate).fill);
  }
  const halo = st.stroke !== "none" && parseFloat(st.strokeWidth) >= 3 ? contrastRgba(st.stroke) : null;
  return halo?.[3] === 1 ? halo : contrastBehind(t.closest("svg"));
}

/** The contrast of `.node` labels (against their halo), visible placeholders, and the given elements, against what is behind them. */
export function contrastMeasure(selectors: string[]): string[] {
  const out: string[] = [];
  for (const t of document.querySelectorAll(".node text")) {
    contrastCheck(out, `.node text "${t.textContent}"`, t, contrastRgba(getComputedStyle(t).fill), contrastNodeGround(t));
  }
  const fields = [...document.querySelectorAll("input[placeholder], textarea[placeholder]")].filter(f => (f as HTMLElement).offsetParent !== null);
  for (const f of fields) {
    contrastCheck(out, `placeholder of ${f.getAttribute("name") ?? f.tagName}`, f, contrastRgba(getComputedStyle(f, "::placeholder").color), contrastBehind(f));
  }
  const others = selectors.map(sel => [sel, document.querySelector(sel)] as const).filter(([, el]) => el && !el.closest(".node"));
  for (const [sel, el] of others) {
    contrastCheck(out, sel, el!, contrastRgba(getComputedStyle(el!).color), contrastBehind(el));
  }
  return out;
}

/** The functions above as one script's source, to inject into a page. */
export const CONTRAST_SCRIPT = [
  contrastCanvas,
  contrastRgba,
  contrastOver,
  contrastBehind,
  contrastLuminance,
  contrastRatio,
  contrastFade,
  contrastCheck,
  contrastNodeGround,
  contrastMeasure,
]
  .map(String)
  .join("\n");
