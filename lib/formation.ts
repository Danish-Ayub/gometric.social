import { hash } from "./count.ts";
import { heartLine, layout, type Point, type Stroke } from "./glyphs.ts";

/**
 * Where every light goes. A formation is always exactly `n` lights: that's the
 * whole point, so nothing here rounds, drops or pads.
 */
export interface Formation {
  /** x, y, z per light, centred on 0. */
  at: Float32Array;
  /** Red, green, blue and brightness per light; null to use the show's own colours. */
  colour: Float32Array | null;
  /** Typical distance between neighbours, which decides how big each light looks. */
  gap: number;
  /** Solid shapes turn far enough to show their depth, flat ones only sway. */
  solid: boolean;
}

/** Past this, one light stands for several followers. */
export const MAX_LIGHTS = 20_000;
export const lightsFor = (count: number) => Math.min(count, MAX_LIGHTS);

/** The patch of sky a formation has to fit in. */
export interface Box { w: number; h: number }
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Shift a line sideways, keeping corners joined. */
function shift(s: Stroke, by: number): Stroke {
  if (!by) return s;
  const closed = isClosed(s);
  return s.map((p, i) => {
    const before = i ? s[i - 1] : closed ? s[s.length - 2] : null;
    const after = i < s.length - 1 ? s[i + 1] : closed ? s[1] : null;
    const a = before && unit(before, p);
    const b = after && unit(p, after);
    const [ux, uy] = a ?? b ?? [1, 0];
    const [vx, vy] = b ?? a ?? [1, 0];
    const mx = ux + vx;
    const my = uy + vy;
    const reach = Math.min(1.6, 2 / Math.max(0.2, Math.hypot(mx, my))); // mitre, but never a spike
    const m = Math.hypot(mx, my) || 1;
    return [p[0] - (my / m) * by * reach, p[1] + (mx / m) * by * reach];
  });
}
const unit = (a: Point, b: Point): Point => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};
const isClosed = (s: Stroke) => s.length > 3 && Math.hypot(s[0][0] - s[s.length - 1][0], s[0][1] - s[s.length - 1][1]) < 1e-6;
const lengthOf = (s: Stroke) => s.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0), 0);

/** Split `n` between parts in proportion, exactly. */
export function share(n: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const exact = weights.map((w) => (n * w) / total);
  const out = exact.map(Math.floor);
  let left = n - out.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - out[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k][1]]++;
  return out;
}

/** String `n` lights along some lines, in as many parallel rows as they fill. */
export function alongLines(strokes: Stroke[], n: number, weight: number): { points: Point[]; gap: number } {
  // where a straight runs into a curve the joint is listed twice, and a lane can't turn on a line with no length
  strokes = strokes.map((s) => s.filter((p, i) => !i || Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) > 1e-6));
  const long = strokes.reduce((sum, s) => sum + lengthOf(s), 0);
  // rows × long / n is both the spacing along a row and between rows; together the rows are `weight` wide.
  const rows = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * weight * n) / long)) / 2 + 0.3));
  const gap = (rows * long) / n;
  const between = rows > 1 ? Math.min(gap, weight / (rows - 1)) : 0;
  const lanes = strokes.flatMap((s) => Array.from({ length: rows }, (_, r) => shift(s, (r - (rows - 1) / 2) * between)));
  const counts = share(n, lanes.map((l) => Math.max(lengthOf(l), gap * 0.6)));
  const points: Point[] = [];
  lanes.forEach((lane, k) => {
    const m = counts[k];
    if (!m) return;
    const total = lengthOf(lane);
    const closed = isClosed(lane);
    const step = closed ? total / m : m > 1 ? total / (m - 1) : 0;
    let seg = 1;
    let done = 0;
    for (let i = 0; i < m; i++) {
      const want = m === 1 && !closed ? total / 2 : i * step;
      let size = Math.hypot(lane[seg][0] - lane[seg - 1][0], lane[seg][1] - lane[seg - 1][1]);
      while (seg < lane.length - 1 && done + size < want) {
        done += size;
        seg++;
        size = Math.hypot(lane[seg][0] - lane[seg - 1][0], lane[seg][1] - lane[seg - 1][1]);
      }
      const t = size ? Math.min(1, (want - done) / size) : 0;
      points.push([lane[seg - 1][0] + (lane[seg][0] - lane[seg - 1][0]) * t, lane[seg - 1][1] + (lane[seg][1] - lane[seg - 1][1]) * t]);
    }
  });
  return { points, gap };
}

/** Resample a line so its points are the same distance apart. */
function evenly(line: Point[], steps: number): Point[] {
  return [...alongLines([line.slice(0, -1).concat([line[0]])], steps, 0).points, line[0]];
}

const pack = (points: ArrayLike<number>[]): Float32Array => {
  const at = new Float32Array(points.length * 3);
  points.forEach((p, i) => at.set([p[0], p[1], p[2] ?? 0], i * 3));
  return at;
};

export function textFormation(text: string, n: number, box: Box): Formation {
  const { strokes, size } = layout(text, box.w * 0.96, box.h * 0.84);
  if (!strokes.length) return shapeFormation("heart", n, box);
  const { points, gap } = alongLines(strokes, n, size * (/[a-z]/i.test(text) ? 0.12 : 0.16));
  return { at: pack(points), colour: null, gap, solid: false };
}

// ---- shapes ---------------------------------------------------------------

export const SHAPES = ["heart", "planet", "rocket", "trophy"] as const;
export type Shape = (typeof SHAPES)[number];

/** Even spread over a surface of revolution. `profile` runs from bottom to top as [radius, height]. */
function turned(profile: Point[], n: number): number[][] {
  const bands = profile.slice(1).map((p, i) => {
    const q = profile[i];
    return { q, p, area: ((p[0] + q[0]) / 2) * Math.hypot(p[0] - q[0], p[1] - q[1]) };
  });
  const total = bands.reduce((s, b) => s + b.area, 0);
  let band = 0;
  let before = 0;
  return Array.from({ length: n }, (_, i) => {
    const want = ((i + 0.5) / n) * total;
    while (band < bands.length - 1 && before + bands[band].area < want) before += bands[band++].area;
    const { q, p, area } = bands[band];
    const t = area ? (want - before) / area : 0;
    const r = q[0] + (p[0] - q[0]) * t;
    const a = i * GOLDEN_ANGLE;
    return [Math.cos(a) * r, q[1] + (p[1] - q[1]) * t, Math.sin(a) * r];
  });
}
const smooth = (points: Point[], steps = 8): Point[] => {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([Math.max(0, f(0)), f(1)]);
    }
  }
  return [...out, points[points.length - 1]];
};

export function shapeFormation(shape: Shape, n: number, box: Box): Formation {
  const R = Math.min(box.h, box.w * 0.8) / 2;
  let points: number[][] = [];
  let area = 1;
  if (shape === "heart") {
    const line = evenly(heartLine(240) as Point[], 240);
    points = Array.from({ length: n }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / n);
      const [x, y] = line[Math.floor((((i * GOLDEN_ANGLE) / (Math.PI * 2)) % 1) * 240)];
      const puff = Math.sqrt(Math.max(0, 1 - r * r)) * 0.42 * (i % 2 ? 1 : -1);
      return [x * r * R * 1.08, (y * r - 0.02) * R, puff * R];
    });
    area = 3.6 * R * R;
  } else if (shape === "planet") {
    const [body, ring] = share(n, [0.62, 0.38]);
    const tilt = 0.42;
    points = Array.from({ length: body }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / body;
      const r = Math.sqrt(1 - y * y);
      return [Math.cos(i * GOLDEN_ANGLE) * r * R * 0.68, y * R * 0.68, Math.sin(i * GOLDEN_ANGLE) * r * R * 0.68];
    });
    for (let i = 0; i < ring; i++) {
      const r = R * Math.sqrt(0.95 ** 2 + (1.42 ** 2 - 0.95 ** 2) * ((i + 0.5) / ring));
      const a = i * GOLDEN_ANGLE;
      const x = Math.cos(a) * r;
      points.push([x * Math.cos(tilt), x * Math.sin(tilt) * 0.9, Math.sin(a) * r]);
    }
    area = 9 * R * R;
  } else if (shape === "rocket") {
    const [body, fins, flame] = share(n, [0.66, 0.2, 0.14]);
    const hull = smooth([[0.13, -0.5], [0.2, -0.3], [0.245, 0.05], [0.2, 0.45], [0.1, 0.8], [0, 1]]);
    points = turned(hull, body);
    for (let i = 0; i < fins; i++) {
      const a = ((i % 3) / 3) * Math.PI * 2 + 0.5;
      const u = (i * 0.7548776662) % 1;
      const v = (i * 0.5698402910) % 1;
      const r = 0.17 + 0.3 * u;
      const y = -0.72 - 0.06 * u + (0.6 - 0.42 * u) * v;
      points.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    for (let i = 0; i < flame; i++) {
      const t = Math.sqrt((i * 0.7548776662) % 1);
      const r = 0.12 * (1 - t * 0.95) * Math.sqrt((i * 0.5698402910) % 1);
      const a = i * GOLDEN_ANGLE;
      points.push([Math.cos(a) * r, -0.56 - t * 0.44, Math.sin(a) * r]);
    }
    points = points.map(([x, y, z]) => [x * R * 1.25, y * R, z * R * 1.25]);
    area = 3.2 * R * R;
  } else {
    const [cup, handles] = share(n, [0.84, 0.16]);
    points = turned(smooth([[0.36, -1], [0.36, -0.84], [0.1, -0.72], [0.08, -0.4], [0.2, -0.2], [0.46, 0.1], [0.54, 0.55], [0.55, 0.95]]), cup);
    for (let i = 0; i < handles; i++) {
      const side = i % 2 ? 1 : -1;
      const a = -1.75 + 3.3 * (Math.floor(i / 2) / Math.max(1, handles / 2 - 1));
      const wobble = (hash(i, 7) - 0.5) * 0.09;
      points.push([side * (0.5 + Math.cos(a) * 0.3), 0.42 + Math.sin(a) * 0.32, wobble]);
    }
    points = points.map(([x, y, z]) => [x * R, y * R, z * R]);
    area = 5 * R * R;
  }
  return { at: pack(points), colour: null, gap: Math.sqrt(area / n) * 0.72, solid: true };
}

// ---- pictures -------------------------------------------------------------

/** Pixels of a square picture, already scaled down to `size` across. */
export interface Picture { size: number; rgba: Uint8ClampedArray }

/** Spread like seeds in a sunflower: evenly spaced, round, and exact for any number. */
export function pictureFormation(picture: Picture, n: number, box: Box): Formation {
  const R = Math.min(box.h, box.w) / 2;
  const at = new Float32Array(n * 3);
  const colour = new Float32Array(n * 4);
  const { size, rgba } = picture;
  const spread = Math.max(1, Math.round((size * 0.5) / Math.sqrt(n))); // average the patch each light stands for
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n);
    const x = Math.cos(i * GOLDEN_ANGLE) * r;
    const y = Math.sin(i * GOLDEN_ANGLE) * r;
    at.set([x * R, y * R, 0], i * 3);
    const cx = (x * 0.5 + 0.5) * size;
    const cy = (0.5 - y * 0.5) * size;
    let [red, green, blue, seen] = [0, 0, 0, 0];
    for (let py = Math.floor(cy - spread); py <= cy + spread; py++) {
      for (let px = Math.floor(cx - spread); px <= cx + spread; px++) {
        if (px < 0 || py < 0 || px >= size || py >= size) continue;
        const k = (py * size + px) * 4;
        red += rgba[k]; green += rgba[k + 1]; blue += rgba[k + 2]; seen++;
      }
    }
    const [lr, lg, lb] = [red, green, blue].map((v) => (v / Math.max(1, seen) / 255) ** 1.7);
    const top = Math.max(lr, lg, lb, 0.02);
    colour.set([lr / top, lg / top, lb / top, 0.1 + 0.9 * top], i * 4); // drones can't glow black, only fly dimmer
  }
  return { at, colour, gap: Math.sqrt((Math.PI * R * R) / n), solid: false };
}

/** Parked on the water in neat rows, waiting. `y` is the height of the water. */
export function padFormation(n: number, y: number): Formation {
  const across = Math.ceil(Math.sqrt(n * 5));
  const at = new Float32Array(n * 3);
  const deep = Math.ceil(n / across);
  for (let i = 0; i < n; i++) {
    at.set([((i % across) + 0.5) / across * 1.7 - 0.85, y, (((Math.floor(i / across) + 0.5) / deep) - 0.5) * 0.3], i * 3);
  }
  return { at, colour: null, gap: 1.7 / across, solid: false };
}

/**
 * Decide who flies where: everyone keeps to their own part of the sky, so the
 * swarm folds from one picture into the next instead of turning into soup.
 */
export function pairUp(from: Float32Array, to: Formation): Formation {
  const n = from.length / 3;
  const columns = Math.max(4, Math.round(Math.sqrt(n) / 2));
  const order = (at: Float32Array) => {
    const byX = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => at[a * 3] - at[b * 3]);
    const per = Math.ceil(n / columns);
    for (let c = 0; c < n; c += per) byX.subarray(c, c + per).sort((a, b) => at[a * 3 + 1] - at[b * 3 + 1]);
    return byX;
  };
  const a = order(from);
  const b = order(to.at);
  const at = new Float32Array(n * 3);
  const colour = to.colour && new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    at.set(to.at.subarray(b[i] * 3, b[i] * 3 + 3), a[i] * 3);
    colour?.set(to.colour!.subarray(b[i] * 4, b[i] * 4 + 4), a[i] * 4);
  }
  return { ...to, at, colour };
}
