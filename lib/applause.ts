/**
 * Applause for a crowd of a given size, synthesised one clap at a time.
 * One person sounds like one person. That's the joke, and the point.
 */
export function makeApplause(ctx: BaseAudioContext, people: number, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const out = ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
  const data = out.getChannelData(0);

  // A few distinct pairs of hands.
  const claps = Array.from({ length: 14 }, (_, k) => {
    const len = Math.floor(rate * 0.035);
    const clap = new Float32Array(len);
    const w = (2 * Math.PI * (750 + k * 130)) / rate;
    const r = 0.93;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < len; i++) {
      const x = (Math.random() * 2 - 1) * Math.exp(-i / (rate * 0.005));
      const y = x + 2 * r * Math.cos(w) * y1 - r * r * y2;
      y2 = y1;
      y1 = y;
      clap[i] = y * 0.25;
    }
    return clap;
  });

  const hands = Math.min(people, 700);
  for (let p = 0; p < hands; p++) {
    const gap = 0.21 + Math.random() * 0.12;
    const gain = 1 / (1 + 3 * Math.random() * Math.min(1, hands / 40));
    const stop = seconds - 0.4 - Math.random() * Math.min(1.4, seconds * 0.4);
    const clap = claps[p % claps.length];
    for (let t = 0.05 + Math.random() * 0.5; t < stop; t += gap * (0.92 + Math.random() * 0.16)) {
      const at = Math.floor(t * rate);
      for (let i = 0; i < clap.length && at + i < data.length; i++) data[at + i] += clap[i] * gain;
    }
  }

  // Past a few hundred people it stops being claps and becomes weather.
  const roar = Math.min(1, Math.max(0, (Math.log10(people) - 2) / 3));
  if (roar > 0) {
    let low = 0;
    let band = 0;
    const f = 2 * Math.sin((Math.PI * 850) / rate);
    const level = 0.5 * Math.sqrt(hands) * roar;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.7) * Math.min(1, Math.max(0, (seconds - t) / 1.3));
      low += f * band;
      band += f * (Math.random() * 2 - 1 - low - 0.9 * band);
      data[i] += band * level * env;
    }
  }

  let peak = 1e-6;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const loud = Math.min(0.9, 0.32 + 0.13 * Math.log10(people));
  for (let i = 0; i < data.length; i++) data[i] = Math.tanh((data[i] / peak) * 1.6) * loud;
  return out;
}
