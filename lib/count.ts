/** Roughly everyone alive. */
export const MAX_COUNT = 8_300_000_000;

/** Stable pseudo-random number in [0, 1) for light `i`. */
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

/** What a link carries besides the number. */
export interface Extras {
  by?: string | null;
  unit?: Unit;
  say?: string;
  lights?: string;
}
export const DEFAULT_MESSAGE = "Thank you";
export const MAX_MESSAGE = 32;

export function sharePath(n: number, { by, unit, say, lights }: Extras = {}): string {
  const q = new URLSearchParams();
  if (by) q.set("by", by);
  if (say !== undefined && say !== DEFAULT_MESSAGE) q.set("say", say);
  if (unit && unit !== "followers") q.set("as", unit);
  if (lights && lights !== "ember") q.set("lights", lights);
  const s = q.toString();
  return `/${n}${s ? `?${s}` : ""}`;
}

export const formatCount = (n: number) => Math.round(n).toLocaleString("en-US");
