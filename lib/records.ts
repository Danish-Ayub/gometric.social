import { formatCount } from "./count.ts";
import { MAX_LIGHTS } from "./formation.ts";

export interface Flown { n: number; name: string; where: string; year: number }

/** Real drone shows, smallest first. Guinness World Records unless it's an Olympics. */
export const FLOWN: Flown[] = [
  { n: 100, name: "the first record drone show", where: "Tornesch, Germany", year: 2015 },
  { n: 500, name: "Intel's second record", where: "Krailling, Germany", year: 2016 },
  { n: 1_218, name: "the PyeongChang Winter Olympics", where: "PyeongChang, South Korea", year: 2018 },
  { n: 1_824, name: "the Tokyo Olympics", where: "Tokyo, Japan", year: 2021 },
  { n: 3_051, name: "the 2020 record", where: "Zhuhai, China", year: 2020 },
  { n: 10_197, name: "the 2024 record", where: "Shenzhen, China", year: 2024 },
  { n: 11_787, name: "the summer 2025 record", where: "Chongqing, China", year: 2025 },
  { n: 22_580, name: "the Spring Festival Gala", where: "Hefei, China", year: 2026 },
  { n: 33_615, name: "the world record", where: "Dujiangyan, China", year: 2026 },
];
export const RECORD = FLOWN[FLOWN.length - 1];
export const RECORD_SOURCE = "https://www.guinnessworldrecords.com/world-records/373319-most-unmanned-aerial-vehicles-uavs-airborne-simultaneously-5-kg-or-less";

/** One line on how this show compares with real ones. */
export function recordLine(n: number): string {
  if (n > RECORD.n) {
    const each = n / MAX_LIGHTS;
    const times = n / RECORD.n;
    const size = times < 2 ? "Bigger than any drone show ever flown." : `${times < 10 ? Math.floor(times) : formatCount(times)} times the biggest drone show ever flown.`;
    return `${size} Each light is ${each < 10 ? Number(each.toFixed(1)) : formatCount(each)} of them.`;
  }
  const next = FLOWN.find((f) => f.n > n);
  const past = FLOWN.findLast((f) => f.n <= n);
  if (!next) return "Level with the biggest drone show ever flown.";
  const toGo = `${formatCount(next.n - n)} more to match ${next.name}.`;
  if (n === 1) return `One light. Every show starts here.`;
  if (!past) return toGo;
  return past.n === n ? `As many as ${past.name} flew. ${toGo}` : `More lights than ${past.name}. ${toGo}`;
}
