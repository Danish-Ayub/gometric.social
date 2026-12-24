import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MESSAGE, MAX_COUNT, parseCount, parseHandle, sharePath } from "../lib/count.ts";
import { MAX_LIGHTS, SHAPES, lightsFor, padFormation, pairUp, pictureFormation, shapeFormation, share, textFormation, type Formation } from "../lib/formation.ts";
import { spellable } from "../lib/glyphs.ts";
import { FLOWN, recordLine } from "../lib/records.ts";

const box = { w: 2, h: 0.8 };
const picture = { size: 8, rgba: new Uint8ClampedArray(8 * 8 * 4).fill(200) };
const sound = (f: Formation, n: number, what: string) => {
  assert.equal(f.at.length, n * 3, `${what} with ${n} lights`);
  assert.ok(f.at.every(Number.isFinite), `${what} with ${n} lights has a stray`);
  assert.ok(f.gap > 0 && Number.isFinite(f.gap), `${what} with ${n} lights has no spacing`);
};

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

test("every follower gets exactly one light, in every formation", () => {
  for (const n of [1, 2, 3, 7, 12, 99, 738, 1_000, 5_001, MAX_LIGHTS]) {
    for (const text of [n.toLocaleString("en-US"), "@dan_at_x", "Thank you so much ♥", "i.", "!?"]) sound(textFormation(text, n, box), n, text);
    for (const shape of SHAPES) sound(shapeFormation(shape, n, box), n, shape);
    sound(pictureFormation(picture, n, box), n, "photo");
    sound(padFormation(n, -1), n, "the water");
  }
});

test("formations stay inside their patch of sky", () => {
  for (const patch of [{ w: 2, h: 0.62 }, { w: 2, h: 1.7 }]) {
    for (const f of [textFormation("8,300,000,000", 2_000, patch), textFormation("MMMMMMMMMMMMMMMM", 2_000, patch), ...SHAPES.map((s) => shapeFormation(s, 2_000, patch))]) {
      for (let i = 0; i < f.at.length; i += 3) {
        assert.ok(Math.abs(f.at[i]) <= 1.08 && Math.abs(f.at[i + 1]) <= patch.h * 0.62, `${f.at[i]}, ${f.at[i + 1]} in ${patch.w}×${patch.h}`);
      }
    }
  }
});

test("a letter's upright stays upright however many lanes it has", () => {
  const { at } = textFormation("U", 10_000, box);
  const xs = (from: number, to: number) => Array.from({ length: 10_000 }, (_, i) => [at[i * 3], at[i * 3 + 1]]).filter(([x, y]) => x < 0 && y > from && y < to).map(([x]) => x);
  const width = (v: number[]) => Math.max(...v) - Math.min(...v);
  const [low, high] = [width(xs(0, 0.05)), width(xs(0.2, 0.25))];
  assert.ok(Math.abs(low - high) < 0.01, `${low} against ${high}`);
});

test("changing formation moves lights around without losing any", () => {
  const to = shapeFormation("rocket", 738, box);
  const next = pairUp(textFormation("738", 738, box).at, to);
  const key = (at: Float32Array) => Array.from({ length: 738 }, (_, i) => at.slice(i * 3, i * 3 + 3).join()).sort();
  assert.deepEqual(key(next.at), key(to.at));
});

test("shares out exactly", () => {
  for (const n of [0, 1, 5, 1_000]) assert.equal(share(n, [0.3, 2, 0.01, 5]).reduce((a, b) => a + b, 0), n);
});

test("spells what it can and drops what it can't", () => {
  assert.equal(spellable("Merci, José 🎉"), "MERCI, JOSE");
  assert.equal(spellable("I <3 you"), "I ♥ YOU");
  assert.equal(spellable("🎉🎉"), "");
});

test("copy holds up across the whole range", () => {
  for (const n of [1, 2, 99, 100, 101, 1_824, 33_614, 33_615, 33_616, 70_000, 1e6, MAX_COUNT]) assert.doesNotMatch(recordLine(n), /NaN|undefined|Infinity/, String(n));
  assert.deepEqual(FLOWN.map((f) => f.n), FLOWN.map((f) => f.n).sort((a, b) => a - b));
  assert.equal(lightsFor(MAX_COUNT), MAX_LIGHTS);
  assert.equal(sharePath(738, { by: "dan_at_x", unit: "users", say: DEFAULT_MESSAGE, lights: "ember" }), "/738?by=dan_at_x&as=users");
  assert.equal(sharePath(738, { say: "hi all" }), "/738?say=hi+all");
});
