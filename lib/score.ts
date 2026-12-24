/**
 * The soundtrack, synthesised so there's nothing to license: slow warm chords,
 * one per scene, and a bell figure that climbs as the lights take off.
 */
const CHORDS = [
  [45, 57, 60, 64, 71], // Am9
  [41, 57, 60, 65, 72], // F
  [48, 55, 60, 64, 74], // C(9)
  [43, 55, 59, 62, 69], // G(9)
];
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function makeScore(ctx: BaseAudioContext, seconds: number, scenes: number[]): AudioBuffer {
  const rate = 44_100;
  const buffer = ctx.createBuffer(2, Math.ceil(seconds * rate), rate);
  const out = [buffer.getChannelData(0), buffer.getChannelData(1)];

  /** A soft tone with a few harmonics. */
  const tone = (at: number, note: number, long: number, attack: number, level: number, pan: number, harmonics: number[]) => {
    const from = Math.floor(at * rate);
    const count = Math.min(Math.floor(long * rate), out[0].length - from);
    const step = (2 * Math.PI * hz(note)) / rate;
    const [left, right] = [Math.cos((pan * Math.PI) / 2), Math.sin((pan * Math.PI) / 2)];
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const env = Math.min(1, t / attack) * (attack > 0.2 ? Math.min(1, (long - t) / 1.6) : Math.exp(-t * 3.2) * Math.min(1, (long - t) * 8));
      let v = 0;
      for (let h = 0; h < harmonics.length; h++) v += harmonics[h] * Math.sin(step * (h + 1) * i);
      v *= env * level;
      out[0][from + i] += v * left;
      out[1][from + i] += v * right;
    }
  };

  scenes.forEach((at, k) => {
    const chord = CHORDS[k % CHORDS.length];
    const long = (scenes[k + 1] ?? seconds) - at + 1.4;
    chord.forEach((note, i) => {
      tone(at, note, long, 0.9, i ? 0.05 : 0.10, 0.2 + i * 0.15, [1, 0.35, 0.12, 0.05]);
      tone(at, note + 0.06, long, 1.2, i ? 0.035 : 0.05, 0.8 - i * 0.15, [1, 0.3, 0.08]); // slightly out of tune with itself, for width
    });
    const bells = [...chord.slice(1), chord[1] + 12, chord[3] + 12, chord[4] + 12, chord[2] + 24];
    bells.forEach((note, i) => tone(at + 0.18 + i * 0.27, note + 12, 1.8, 0.004, 0.05, 0.25 + 0.5 * ((i * 0.618) % 1), [1, 0, 0.28, 0, 0.08]));
  });

  const fadeOut = 1.6 * rate;
  for (const side of out) {
    for (let i = 0; i < side.length; i++) side[i] = Math.tanh(side[i] * 1.25) * Math.min(1, (side.length - i) / fadeOut);
  }
  return buffer;
}
