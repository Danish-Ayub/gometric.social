import { formatCount, unitLabel, type Unit } from "@/lib/count";
import { FLOWN, RECORD_SOURCE } from "@/lib/records";

/** Real drone shows by size, with this one slotted in where it belongs. */
export function Records({ mine }: { mine?: { n: number; name: string; unit: Unit } }) {
  const top = Math.max(FLOWN[FLOWN.length - 1].n, Math.min(mine?.n ?? 0, 60_000));
  const rows = [
    ...FLOWN.map((f) => ({ n: f.n, title: f.where, note: String(f.year), mine: false })),
    ...(mine ? [{ n: mine.n, title: mine.name, note: unitLabel(mine.unit, mine.n), mine: true }] : []),
  ].sort((a, b) => b.n - a.n);
  return (
    <figure className="records">
      <ol>
        {rows.map((r) => (
          <li key={r.title + r.n} data-mine={r.mine || undefined}>
            <b>{formatCount(r.n)}</b>
            <span>{r.title} <i>{r.note}</i></span>
            <em aria-hidden style={{ width: `${Math.max(0.4, Math.min(1, r.n / top) * 100)}%` }} />
          </li>
        ))}
      </ol>
      <figcaption>
        Drones in the air at once. Records from <a href={RECORD_SOURCE}>Guinness World Records</a>, plus two Olympic opening ceremonies.
      </figcaption>
    </figure>
  );
}
