import { FAN, crowdDepth, hash, standAt } from "./crowd.ts";
import { HAIRS, INK, RED, SHIRTS, SKINS, SKY, TAPE, TAPE_DARK } from "./palette.ts";

/** The share-card crowd as SVG: same positions as the 3D scene, seen from above the stage. */
export function crowdSvg(n: number, w: number, h: number): { ground: string; people: string; back: number } {
  const depth = crowdDepth(n);
  const drawn = Math.min(n, 5_000);
  const size = Math.sqrt(n / drawn) * (n > drawn ? 0.85 : 1); // each figure stands in for size² people once they'd be dots anyway

  // camera above and behind the stage, tilted down
  const el = 0.6;
  const reach = depth * 1.22 + 6.5;
  const eye = { y: Math.sin(el) * reach, z: Math.cos(el) * reach - depth * 0.5 };
  const s = Math.sin(el);
  const c = Math.cos(el);
  const focal = w * 0.74;
  const project = (x: number, y: number, z: number) => {
    const dy = y - eye.y;
    const dz = eye.z - z;
    const zc = dz * c - dy * s;
    const yc = dz * s + dy * c;
    return { x: w * 0.5 + (x / zc) * focal, y: h * 0.72 - (yc / zc) * focal, k: focal / zc };
  };

  const parts: string[] = [];
  const horizon = h * 0.72 - Math.tan(el) * focal;
  parts.push(`<rect width="${w}" height="${h}" fill="${TAPE}"/>`);
  if (horizon > 0) parts.push(`<rect width="${w}" height="${horizon.toFixed(0)}" fill="${SKY}"/>`);

  // ground grid
  const step = 10 ** Math.max(0, Math.round(Math.log10(depth / 6)));
  let grid = "";
  for (let i = -40; i <= 40; i++) {
    const a = project(i * step, 0, Math.min(eye.z - 1, depth * 0.35));
    const b = project(i * step, 0, -depth * 3);
    grid += `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    const z = -i * step;
    if (z < eye.z - depth * 0.2 && z > -depth * 3) {
      const l = project(-depth * 6, 0, z);
      const r = project(depth * 6, 0, z);
      grid += `M${l.x.toFixed(1)} ${l.y.toFixed(1)}L${r.x.toFixed(1)} ${r.y.toFixed(1)}`;
    }
  }
  parts.push(`<path d="${grid}" stroke="${TAPE_DARK}" stroke-opacity=".5" stroke-width="1.5" fill="none"/>`);

  // the tape along the edge
  const edge = FAN / 2;
  const on = (u: number, v: number) =>
    project(Math.sin(edge) * u + Math.cos(edge) * v, 0, -Math.cos(edge) * u + Math.sin(edge) * v);
  let ticks = "";
  for (let i = 0; i <= 50; i++) {
    const u = (depth * i) / 50;
    const a = on(u, depth * 0.03);
    const b = on(u, depth * (i % 10 === 0 ? 0.13 : i % 5 === 0 ? 0.1 : 0.07));
    ticks += `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  parts.push(`<path d="${ticks}" stroke="${INK}" stroke-width="3" fill="none"/>`);

  const people: { z: number; svg: string }[] = [];
  let shadows = "";
  const dot = (v: number) => v.toFixed(1);
  for (let j = 0; j < drawn; j++) {
    const { angle } = standAt(j);
    const r0 = crowdDepth(((j + 0.5) * n) / drawn);
    const p = { x: Math.sin(angle) * r0, z: -Math.cos(angle) * r0 };
    const foot = project(p.x, 0, p.z);
    const top = project(p.x, 1.5 * size, p.z);
    const cast = project(p.x + 1.5 * size, 0, p.z - 0.66 * size);
    const r = Math.max(0.21 * foot.k * size, 0.8);
    const pick = (list: string[], salt: number) => list[Math.floor(hash(j, salt) * list.length)];
    shadows += `M${dot(foot.x)} ${dot(foot.y)}L${dot(cast.x)} ${dot(cast.y)}`;
    people.push({
      z: p.z,
      svg:
        `<path d="M${dot(foot.x)} ${dot(foot.y)}L${dot(foot.x)} ${dot(top.y + r * 0.9)}" stroke="${pick(SHIRTS, 5)}" stroke-width="${dot(r * 2)}"/>` +
        `<circle cx="${dot(top.x)}" cy="${dot(top.y - r * 0.35)}" r="${dot(r * 0.72)}" fill="${pick(r > 3 ? SKINS : HAIRS, 6)}"/>`,
    });
  }
  const mid = project(0, 0, -depth * 0.5);
  parts.push(`<path d="${shadows}" stroke="${TAPE_DARK}" stroke-width="${dot(Math.max(0.36 * mid.k * size, 1))}" stroke-linecap="round" fill="none"/>`);
  const ground = parts.splice(0);
  people.sort((a, b) => a.z - b.z);
  parts.push(`<g stroke-linecap="round">${people.map((p) => p.svg).join("")}</g>`);

  // you, on the soapbox
  const you = project(0, 0.9, 0);
  const box = project(0, 0, 1);
  const k = Math.max(you.k, 9);
  parts.push(
    `<rect x="${dot(box.x - 1.7 * k)}" y="${dot(you.y)}" width="${dot(3.4 * k)}" height="${dot(1.5 * k)}" fill="${INK}"/>` +
      `<path d="M${dot(you.x)} ${dot(you.y)}v${dot(-1.05 * k)}" stroke="${RED}" stroke-width="${dot(0.46 * k)}" stroke-linecap="round"/>` +
      `<circle cx="${dot(you.x)}" cy="${dot(you.y - 1.45 * k)}" r="${dot(0.19 * k)}" fill="${HAIRS[0]}"/>`,
  );
  const svg = (body: string[]) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body.join("")}</svg>`;
  return { ground: svg(ground), people: svg(parts), back: project(0, 0, -depth * 1.04).y };
}
