import { hash } from "@/lib/crowd";
import { HAIRS, INK, SHIRTS, SKINS, TROUSERS } from "@/lib/palette";

const PEOPLE = 27;
const GAP = 13; // the free spot, in the middle so it stays on screen on phones
const STEP = 62;

/** A row of people seen from the stage, with one space left. */
export function BackRow() {
  const width = PEOPLE * STEP;
  const pick = (list: string[], i: number, salt: number) => list[Math.floor(hash(i, salt) * list.length)];
  return (
    <svg className="back-row" viewBox={`0 0 ${width} 230`} preserveAspectRatio="xMidYMax slice" role="img" aria-label="A row of people with one free space">
      {Array.from({ length: PEOPLE }, (_, i) => {
        const x = i * STEP + STEP / 2 + (i === GAP ? 0 : (hash(i, 1) - 0.5) * 8);
        const tall = i === GAP ? 1 : 0.92 + hash(i, 2) * 0.16;
        const at = `translate(${x.toFixed(1)} 230) scale(${tall.toFixed(3)})`;
        if (i === GAP)
          return (
            <g key={i} transform={at} fill="none" stroke={INK} strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round">
              <circle cy="-172" r="15" />
              <path d="M-21-128q0-22 21-22t21 22v52h-7V-2H-14v-74h-7z" />
            </g>
          );
        const shirt = pick(SHIRTS, i, 3);
        const skin = pick(SKINS, i, 4);
        const up = hash(i, 6) > 0.62;
        return (
          <g key={i} transform={at}>
            <path d="M-14-84H14V0H2V-62H-2V0H-14z" fill={pick(TROUSERS, i, 5)} />
            <path d={up ? "M-20-138-25-196M20-138 25-196" : "M-20-136-22-84M20-136 22-84"} stroke={shirt} strokeWidth="10" strokeLinecap="round" />
            <g fill={skin}>
              <circle cx={up ? -26 : -22} cy={up ? -201 : -79} r="6" />
              <circle cx={up ? 26 : 22} cy={up ? -201 : -79} r="6" />
              <path d="M-5-160H5v14H-5z" />
              <circle cy="-172" r="15" />
            </g>
            <path d="M-21-130q0-19 21-19t21 19v54h-42z" fill={shirt} />
            <path d="M-16-171a16 16 0 0 1 32 0q-16-10-32 0z" fill={pick(HAIRS, i, 7)} />
            <path d="M-5-170v2M5-170v2" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      })}
    </svg>
  );
}
