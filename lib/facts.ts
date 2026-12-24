import { AREA_PER_PERSON, MAX_COUNT, formatCount } from "./crowd.ts";

type Ref = [size: number, name: string];

/** Places (and countries) by how many people they hold. Rounded, on purpose. */
export const PLACES: { n: number; name: string; short: string; pin?: boolean }[] = [
  { n: 1, name: "one person", short: "you" },
  { n: 16, name: "a minibus", short: "minibus" },
  { n: 87, name: "a London double-decker bus", short: "London bus" },
  { n: 853, name: "an Airbus A380", short: "Airbus A380", pin: true },
  { n: 5_272, name: "the Royal Albert Hall", short: "Royal Albert Hall" },
  { n: 19_500, name: "Madison Square Garden", short: "Madison Sq Garden" },
  { n: 90_000, name: "Wembley Stadium", short: "Wembley", pin: true },
  { n: 390_000, name: "Iceland", short: "Iceland" },
  { n: 1_370_000, name: "Estonia", short: "Estonia" },
  { n: 5_300_000, name: "New Zealand", short: "New Zealand" },
  { n: 41_000_000, name: "Canada", short: "Canada", pin: true },
  { n: 213_000_000, name: "Brazil", short: "Brazil" },
  { n: 1_460_000_000, name: "India", short: "India" },
  { n: MAX_COUNT, name: "planet Earth", short: "Earth", pin: true },
];

const LENGTHS: Ref[] = [
  [11.2, "a London bus"],
  [72.7, "an Airbus A380"],
  [330, "the Eiffel Tower"],
  [828, "the Burj Khalifa"],
  [2_737, "the Golden Gate Bridge"],
  [8_849, "Everest"],
  [42_195, "a marathon"],
  [344_000, "London to Paris"],
  [3_940_000, "Los Angeles to New York"],
  [40_075_000, "the way around the Earth"],
  [384_400_000, "the way to the Moon"],
];
const AREAS: Ref[] = [
  [12.5, "a parking space"],
  [261, "a tennis court"],
  [7_140, "a football pitch"],
  [490_000, "Vatican City"],
  [3_410_000, "Central Park"],
  [59_100_000, "Manhattan"],
  [1_572_000_000, "Greater London"],
];
const WEIGHTS: Ref[] = [
  [62, "one adult"],
  [1_500, "a family car"],
  [6_000, "an African elephant"],
  [150_000, "a blue whale"],
  [10_100_000, "the Eiffel Tower"],
  [52_310_000, "the Titanic"],
  [6_000_000_000, "the Great Pyramid"],
];

const TIMES: Ref[] = [
  [3, "one handshake"],
  [240, "a pop song"],
  [5_400, "a football match"],
  [86_400, "a whole day"],
  [2_629_800, "a month"],
  [31_557_600, "a year"],
  [2_300_000_000, "a lifetime"],
];

const round = (v: number) => (v >= 100 ? formatCount(v) : v >= 10 ? String(Math.round(v)) : String(Number(v.toFixed(1))));

function compare(value: number, refs: Ref[]): { ratio: number; note: string } {
  const [size, name] = [...refs].reverse().find(([s]) => s <= value) ?? refs[0];
  const ratio = value / size;
  if (ratio < 0.95) return { ratio, note: `${Math.max(1, Math.round(ratio * 100))}% of ${name}` };
  if (ratio < 1.05) return { ratio, note: `about the same as ${name}` };
  return { ratio, note: `${round(ratio)} × ${name}` };
}

export function formatLength(m: number): string {
  return m < 1_000 ? `${round(m)} m` : `${round(m / 1_000)} km`;
}
function formatArea(m2: number): string {
  if (m2 < 10_000) return `${round(m2)} m²`;
  if (m2 < 1_000_000) return `${round(m2 / 10_000)} hectares`;
  return `${round(m2 / 1_000_000)} km²`;
}
function formatWeight(kg: number): string {
  if (kg < 1_000) return `${round(kg)} kg`;
  if (kg < 1e9) return `${round(kg / 1_000)} tonnes`;
  return `${round(kg / 1e9)} million tonnes`;
}
function formatTime(s: number): string {
  if (s < 60) return `${round(s)} seconds`;
  if (s < 3_600) return `${round(s / 60)} minutes`;
  if (s < 86_400) return `${round(s / 3_600)} hours`;
  if (s < 86_400 * 365) return `${round(s / 86_400)} days`;
  return `${round(s / (86_400 * 365.25))} years`;
}

export interface Fact {
  title: string;
  value: string;
  note: string;
  /** How many of the thing in the note this is. */
  ratio: number;
}

export function factsFor(n: number): Fact[] {
  return [
    { title: "How much space do they take up?", value: formatArea(n * AREA_PER_PERSON), ...compare(n * AREA_PER_PERSON, AREAS) },
    { title: "How long is the queue to meet you?", value: formatLength(n * 0.5), ...compare(n * 0.5, LENGTHS) },
    { title: "How much do they weigh together?", value: formatWeight(n * 62), ...compare(n * 62, WEIGHTS) },
    { title: "How long to shake every hand, at 3 seconds each?", value: formatTime(n * 3), ...compare(n * 3, TIMES) },
  ];
}

/** One line on what this many people would fill, and what comes next. */
export function placeLine(n: number): string {
  if (n >= MAX_COUNT) return "That's everyone. Everyone alive.";
  if (n <= 1) return "One person showed up. Every crowd starts here.";
  const i = PLACES.findLastIndex((p) => p.n <= n);
  const next = PLACES[i + 1];
  const toGo = `${formatCount(next.n - n)} more to fill ${next.name}.`;
  if (i === 0) return `A good dinner party. ${toGo}`;
  const here = PLACES[i];
  const times = n / here.n;
  const lead =
    times < 1.1
      ? `Enough to fill ${here.name}.`
      : times < 2
        ? `More than enough to fill ${here.name}.`
        : `Enough to fill ${here.name} ${times < 3 ? "twice" : `${Math.floor(times)} times`}.`;
  return `${lead} ${toGo}`;
}
