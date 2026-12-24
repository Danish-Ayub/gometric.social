import { textFormation } from "@/lib/formation";
import { AUTHOR } from "@/lib/site";

const { at } = textFormation(`@${AUTHOR}`, 239, { w: 2, h: 0.5 });
const GAP = 101; // the one that hasn't turned up yet
const dots = Array.from({ length: at.length / 3 }, (_, i) => [500 + at[i * 3] * 490, 110 - at[i * 3 + 1] * 490]);

/** My handle in lights, one short. */
export function Missing() {
  const [x, y] = dots[GAP];
  return (
    <svg className="missing" viewBox="0 0 1000 220" role="img" aria-label={`@${AUTHOR} spelled in lights, with one light missing`}>
      <path d={dots.filter((_, i) => i !== GAP).map(([a, b]) => `M${a.toFixed(1)} ${b.toFixed(1)}h0`).join("")} stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
      <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r="8" className="gap" />
    </svg>
  );
}
