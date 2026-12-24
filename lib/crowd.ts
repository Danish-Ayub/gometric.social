/**
 * The crowd model. Everything on the site (3D scene, share card, facts) is
 * derived from these few numbers, so the scene and the maths can't disagree.
 */

/** Roughly everyone alive. */
export const MAX_COUNT = 8_300_000_000;
/** Floor area per standing person, m². A comfortable gig, not a crush. */
export const AREA_PER_PERSON = 0.5;
/** The crowd fans out in front of the stage across this angle. */
export const FAN = (110 * Math.PI) / 180;
/** Distance from the stage to the front row, m. */
export const FRONT_ROW = 4;

const GOLDEN = 0.6180339887498949;

/** Distance from the stage to the back of a crowd of `n`, m. */
export function crowdDepth(n: number): number {
  return Math.sqrt(FRONT_ROW ** 2 + (2 * n * AREA_PER_PERSON) / FAN);
}

/**
 * Where person `i` stands. Radius follows from area, angle from the golden
 * ratio: the crowd is evenly spaced at any size, and person n+1 always
 * joins at the back without anyone else moving.
 */
export function standAt(i: number): { x: number; z: number; r: number; angle: number } {
  const r = crowdDepth(i + 0.5);
  const angle = (((i + 0.5) * GOLDEN) % 1 - 0.5) * FAN;
  return { x: Math.sin(angle) * r, z: -Math.cos(angle) * r, r, angle };
}

/** Stable pseudo-random number in [0, 1) for person `i`. */
export function hash(i: number, salt = 0): number {
  let h = (Math.imul(i + 1, 374761393) + Math.imul(salt + 1, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const UNITS = ["followers", "subscribers", "users", "customers", "readers", "players"] as const;
export type Unit = (typeof UNITS)[number];

export function toUnit(value: unknown): Unit {
  return UNITS.includes(value as Unit) ? (value as Unit) : "followers";
}

/** "1 follower", "2 followers" */
export function unitLabel(unit: Unit, n: number): string {
  return n === 1 ? unit.slice(0, -1) : unit;
}

/** Accepts "738", "10,000", "12.5k", "1.2M", "3 billion". Null if it isn't a count. */
export function parseCount(input: string): number | null {
  const m = input
    .trim()
    .toLowerCase()
    .replace(/[,_\s]/g, "")
    .match(/^(\d+(?:\.\d+)?|\.\d+)(k|thousand|m|mil|million|b|bn|billion)?$/);
  if (!m) return null;
  const scale = !m[2] ? 1 : /^(k|t)/.test(m[2]) ? 1e3 : m[2].startsWith("m") ? 1e6 : 1e9;
  const n = Math.round(Number(m[1]) * scale);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(n, MAX_COUNT);
}

/** An X-style handle without the @, or null. */
export function parseHandle(input: string | null | undefined): string | null {
  const h = (input ?? "").trim().replace(/^@/, "");
  return /^[A-Za-z0-9_]{1,15}$/.test(h) ? h : null;
}

export function sharePath(n: number, by?: string | null, unit: Unit = "followers"): string {
  const q = new URLSearchParams();
  if (by) q.set("by", by);
  if (unit !== "followers") q.set("as", unit);
  const s = q.toString();
  return `/${n}${s ? `?${s}` : ""}`;
}

export const formatCount = (n: number) => Math.round(n).toLocaleString("en-US");
