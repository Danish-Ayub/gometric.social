/**
 * A single-stroke alphabet. Drones can't fill shapes, they fly along lines,
 * so every character is a few pen strokes in a box one unit high.
 */
export type Point = [x: number, y: number];
export type Stroke = Point[];
interface Glyph { w: number; strokes: Stroke[] }

/** Part of an ellipse, in degrees, anticlockwise when `to` is larger. */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Point[] {
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 9));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}
function bend(a: Point, b: Point, c: Point): Point[] {
  return Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
  });
}
const dot = (x: number, y: number): Stroke => [[x - 0.012, y], [x + 0.012, y]];
const ring = (cx: number, cy: number, rx: number, ry: number) => arc(cx, cy, rx, ry, 90, 450);
const six: Stroke = [...bend([0.46, 1], [0.02, 0.74], [0, 0.32]), ...arc(0.31, 0.32, 0.31, 0.32, 180, 540)];

const G: Record<string, Glyph> = {
  "0": { w: 0.64, strokes: [ring(0.32, 0.5, 0.32, 0.5)] },
  "1": { w: 0.32, strokes: [[[0, 0.78], [0.27, 1], [0.27, 0]]] },
  "2": { w: 0.6, strokes: [[...arc(0.3, 0.7, 0.28, 0.3, 165, -35), [0, 0], [0.6, 0]]] },
  "3": { w: 0.6, strokes: [[...arc(0.29, 0.755, 0.25, 0.245, 150, -90), ...arc(0.29, 0.255, 0.31, 0.255, 90, -150)]] },
  "4": { w: 0.66, strokes: [[[0.48, 0], [0.48, 1], [0, 0.28], [0.66, 0.28]]] },
  "5": { w: 0.6, strokes: [[[0.54, 1], [0.1, 1], [0.05, 0.55], ...arc(0.28, 0.32, 0.32, 0.32, 128, -150)]] },
  "6": { w: 0.62, strokes: [six] },
  "7": { w: 0.58, strokes: [[[0, 1], [0.58, 1], [0.18, 0]]] },
  "8": { w: 0.62, strokes: [ring(0.31, 0.765, 0.25, 0.235), ring(0.31, 0.265, 0.31, 0.265)] },
  "9": { w: 0.62, strokes: [six.map(([x, y]) => [0.62 - x, 1 - y])] },
  A: { w: 0.7, strokes: [[[0, 0], [0.35, 1], [0.7, 0]], [[0.12, 0.33], [0.58, 0.33]]] },
  B: { w: 0.6, strokes: [[[0, 0.53], [0.3, 0.53], ...arc(0.32, 0.265, 0.28, 0.265, 90, -90), [0, 0], [0, 1], [0.28, 1], ...arc(0.28, 0.765, 0.25, 0.235, 90, -90)]] },
  C: { w: 0.62, strokes: [arc(0.36, 0.5, 0.36, 0.5, 48, 312)] },
  D: { w: 0.64, strokes: [[[0, 0], [0, 1], [0.22, 1], ...arc(0.22, 0.5, 0.42, 0.5, 90, -90), [0, 0]]] },
  E: { w: 0.5, strokes: [[[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0.07, 0.52], [0.44, 0.52]]] },
  F: { w: 0.5, strokes: [[[0.5, 1], [0, 1], [0, 0]], [[0.07, 0.52], [0.42, 0.52]]] },
  G: { w: 0.7, strokes: [[...arc(0.36, 0.5, 0.36, 0.5, 50, 330), [0.7, 0.46], [0.42, 0.46]]] },
  H: { w: 0.62, strokes: [[[0, 0], [0, 1]], [[0.62, 0], [0.62, 1]], [[0.07, 0.52], [0.55, 0.52]]] },
  I: { w: 0.02, strokes: [[[0.01, 0], [0.01, 1]]] },
  J: { w: 0.42, strokes: [[[0.42, 1], [0.42, 0.26], ...arc(0.21, 0.26, 0.21, 0.26, 0, -165)]] },
  K: { w: 0.6, strokes: [[[0, 0], [0, 1]], [[0.56, 1], [0.05, 0.44]], [[0.24, 0.6], [0.6, 0]]] },
  L: { w: 0.48, strokes: [[[0, 1], [0, 0], [0.48, 0]]] },
  M: { w: 0.8, strokes: [[[0, 0], [0.05, 1], [0.4, 0.3], [0.75, 1], [0.8, 0]]] },
  N: { w: 0.62, strokes: [[[0, 0], [0, 1], [0.62, 0], [0.62, 1]]] },
  O: { w: 0.78, strokes: [ring(0.39, 0.5, 0.39, 0.5)] },
  P: { w: 0.56, strokes: [[[0, 0], [0, 1], [0.28, 1], ...arc(0.28, 0.725, 0.28, 0.275, 90, -90), [0.06, 0.45]]] },
  Q: { w: 0.78, strokes: [ring(0.39, 0.5, 0.39, 0.5), [[0.5, 0.24], [0.76, -0.05]]] },
  R: { w: 0.58, strokes: [[[0, 0], [0, 1], [0.28, 1], ...arc(0.28, 0.735, 0.28, 0.265, 90, -90), [0.06, 0.47]], [[0.28, 0.42], [0.58, 0]]] },
  S: { w: 0.58, strokes: [[...arc(0.29, 0.75, 0.26, 0.25, 35, 270), ...arc(0.29, 0.25, 0.29, 0.25, 90, -145)]] },
  T: { w: 0.62, strokes: [[[0, 1], [0.62, 1]], [[0.31, 0.93], [0.31, 0]]] },
  U: { w: 0.62, strokes: [[[0, 1], [0, 0.32], ...arc(0.31, 0.32, 0.31, 0.32, 180, 360), [0.62, 1]]] },
  V: { w: 0.66, strokes: [[[0, 1], [0.33, 0], [0.66, 1]]] },
  W: { w: 0.96, strokes: [[[0, 1], [0.22, 0], [0.48, 0.8], [0.74, 0], [0.96, 1]]] },
  X: { w: 0.62, strokes: [[[0, 1], [0.62, 0]], [[0.62, 1], [0, 0]]] },
  Y: { w: 0.64, strokes: [[[0, 1], [0.32, 0.48], [0.64, 1]], [[0.32, 0.41], [0.32, 0]]] },
  Z: { w: 0.6, strokes: [[[0, 1], [0.6, 1], [0, 0], [0.6, 0]]] },
  "@": { w: 0.92, strokes: [ring(0.44, 0.42, 0.19, 0.21), [[0.645, 0.62], [0.645, 0.36], ...arc(0.765, 0.35, 0.12, 0.13, 180, 340), ...arc(0.45, 0.42, 0.45, 0.54, 0, 308)]] },
  "♥": { w: 0.9, strokes: [heartLine(48).map(([x, y]) => [0.45 + x * 0.45, 0.48 + y * 0.5])] },
  ",": { w: 0.12, strokes: [[[0.1, 0.07], [0.02, -0.15]]] },
  ".": { w: 0.03, strokes: [dot(0.015, 0.02)] },
  ":": { w: 0.03, strokes: [dot(0.015, 0.14), dot(0.015, 0.62)] },
  "!": { w: 0.03, strokes: [[[0.015, 1], [0.015, 0.3]], dot(0.015, 0.02)] },
  "?": { w: 0.52, strokes: [[...arc(0.26, 0.74, 0.26, 0.26, 165, -60), [0.26, 0.42], [0.26, 0.3]], dot(0.26, 0.02)] },
  "'": { w: 0.03, strokes: [[[0.015, 1], [0.015, 0.78]]] },
  "-": { w: 0.36, strokes: [[[0, 0.47], [0.36, 0.47]]] },
  "+": { w: 0.5, strokes: [[[0, 0.47], [0.5, 0.47]], [[0.25, 0.72], [0.25, 0.22]]] },
  "/": { w: 0.44, strokes: [[[0, -0.05], [0.44, 1.05]]] },
  "#": { w: 0.7, strokes: [[[0.18, 0], [0.28, 1]], [[0.44, 0], [0.54, 1]], [[0.02, 0.33], [0.66, 0.33]], [[0.06, 0.67], [0.7, 0.67]]] },
  "%": { w: 0.8, strokes: [[[0.14, 0], [0.66, 1]], ring(0.15, 0.82, 0.15, 0.18), ring(0.65, 0.18, 0.15, 0.18)] },
  "&": { w: 0.72, strokes: [[[0.7, 0], [0.16, 0.66], ...arc(0.32, 0.78, 0.19, 0.22, 200, -20), [0.1, 0.42], ...arc(0.27, 0.24, 0.27, 0.24, 140, 300), [0.7, 0.44]]] },
  _: { w: 0.52, strokes: [[[0, -0.06], [0.52, -0.06]]] },
};

/** The classic heart curve, filling roughly -1..1. */
export function heartLine(steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = Math.PI - (i / steps) * Math.PI * 2;
    return [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 14.5];
  });
}

/** What the alphabet can actually spell. */
export function spellable(text: string): string {
  return [...text.normalize("NFD").toUpperCase().replace(/[❤💛🧡💚💙💜🖤🤍]|<3/gu, "♥").replace(/[’‘`]/g, "'")]
    .filter((c) => c === " " || c in G)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

const GAP = 0.24;
const SPACE = 0.42;
const LEADING = 1.5;

function setLine(line: string): Glyph {
  let x = 0;
  const strokes: Stroke[] = [];
  for (const c of line) {
    if (c === " ") { x += SPACE; continue; }
    const g = G[c];
    for (const s of g.strokes) strokes.push(s.map(([px, py]) => [px + x, py]));
    x += g.w + GAP;
  }
  return { w: Math.max(0.01, x - GAP), strokes };
}

/** Lay text out centred on 0,0 inside a box `w` by `h`, on however many lines let it be biggest. */
export function layout(text: string, w: number, h: number): { strokes: Stroke[]; size: number } {
  const words = spellable(text).split(" ").filter(Boolean);
  if (!words.length) return { strokes: [], size: 0 };
  let best = { size: 0, lines: [] as Glyph[] };
  for (let count = 1; count <= Math.min(words.length, 4); count++) {
    for (const split of splits(words, count)) {
      const lines = split.map((l) => setLine(l.join(" ")));
      const size = Math.min(w / Math.max(...lines.map((l) => l.w)), h / (1 + (count - 1) * LEADING));
      if (size > best.size) best = { size, lines };
    }
  }
  const { size, lines } = best;
  const strokes = lines.flatMap((l, row) => {
    const y = ((lines.length - 1) / 2 - row) * LEADING - 0.5;
    return l.strokes.map((s) => s.map(([px, py]): Point => [(px - l.w / 2) * size, (py + y) * size]));
  });
  return { strokes, size };
}

function splits(words: string[], count: number): string[][][] {
  if (count === 1) return [[words]];
  const out: string[][][] = [];
  for (let i = 1; i <= words.length - count + 1; i++) for (const rest of splits(words.slice(i), count - 1)) out.push([words.slice(0, i), ...rest]);
  return out;
}
