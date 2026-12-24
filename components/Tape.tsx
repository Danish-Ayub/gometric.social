"use client";

import type { CSSProperties } from "react";
import { MAX_COUNT, formatCount } from "@/lib/crowd";
import { PLACES } from "@/lib/facts";

const STEPS = 2_000;
const span = Math.log(MAX_COUNT);
const toPos = (n: number) => Math.log(n) / span;
const at = (pos: number) => ({ "--at": pos.toFixed(5) }) as CSSProperties;

/** Round to three figures so dragging lands on numbers people would say. */
function fromPos(pos: number): number {
  const n = Math.exp(pos * span);
  if (pos >= 1) return MAX_COUNT;
  if (n < 100) return Math.round(n);
  const mag = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / mag) * mag;
}

const TICKS = Array.from({ length: 10 }, (_, d) => Array.from({ length: 9 }, (_, i) => (i + 1) * 10 ** d))
  .flat()
  .filter((n) => n <= MAX_COUNT);

export function Tape({ count, label, onScrub }: { count: number; label: string; onScrub: (n: number) => void }) {
  return (
    <div className="tape">
      <div className="tape-track">
        {TICKS.map((n) => (
          <i key={n} className={String(n)[0] === "1" ? "tick major" : "tick"} style={at(toPos(n))} />
        ))}
        {PLACES.slice(1).map((p) => (
          <span key={p.n} className={p.pin ? "place pin" : "place"} style={at(toPos(p.n))} data-passed={count >= p.n || undefined}>
            {p.short}
          </span>
        ))}
        <b className="marker" style={at(toPos(Math.max(1, count)))} />
        <input
          type="range"
          min={0}
          max={STEPS}
          value={Math.round(toPos(Math.max(1, count)) * STEPS)}
          onChange={(e) => onScrub(fromPos(Number(e.target.value) / STEPS))}
          aria-label="Crowd size"
          aria-valuetext={`${formatCount(count)} ${label}`}
        />
      </div>
    </div>
  );
}
