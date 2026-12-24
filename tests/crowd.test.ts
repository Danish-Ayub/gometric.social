import test from "node:test";
import assert from "node:assert/strict";
import { AREA_PER_PERSON, FAN, FRONT_ROW, MAX_COUNT, crowdDepth, parseCount, parseHandle, sharePath, standAt } from "../lib/crowd.ts";
import { factsFor, placeLine } from "../lib/facts.ts";

test("parses the ways people write counts", () => {
  const cases: [string, number | null][] = [
    ["738", 738], ["10,000", 10_000], ["12.5k", 12_500], ["1.2M", 1_200_000], ["3 billion", 3e9],
    ["0", null], ["", null], ["-4", null], ["abc", null], ["1e9", null], ["99999999999", MAX_COUNT],
  ];
  for (const [input, want] of cases) assert.equal(parseCount(input), want, input);
});

test("rejects anything that isn't a handle", () => {
  assert.equal(parseHandle("@dan_at_x"), "dan_at_x");
  for (const bad of ["", "a b", "<script>", "waytoolonghandle1", null]) assert.equal(parseHandle(bad), null);
});

test("crowd occupies exactly its floor area", () => {
  for (const n of [1, 738, 90_000, MAX_COUNT]) {
    const area = (FAN / 2) * (crowdDepth(n) ** 2 - FRONT_ROW ** 2);
    assert.ok(Math.abs(area / (n * AREA_PER_PERSON) - 1) < 1e-6);
  }
});

test("nobody stands on anybody", () => {
  const people = Array.from({ length: 2_000 }, (_, i) => standAt(i));
  let min = Infinity;
  for (let i = 0; i < people.length; i++)
    for (let j = i + 1; j < people.length; j++)
      min = Math.min(min, Math.hypot(people[i].x - people[j].x, people[i].z - people[j].z));
  assert.ok(min > 0.4, `closest pair is ${min.toFixed(2)} m apart`);
});

test("copy holds up across the whole range", () => {
  for (const n of [0, 1, 2, 15, 16, 738, 853, 5_272, 1e6, MAX_COUNT - 1, MAX_COUNT]) {
    const text = placeLine(n) + JSON.stringify(factsFor(n));
    assert.doesNotMatch(text, /NaN|undefined|Infinity/, String(n));
  }
  assert.equal(sharePath(738, "dan_at_x", "users"), "/738?by=dan_at_x&as=users");
});
