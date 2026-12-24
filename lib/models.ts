import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hash } from "./crowd.ts";
import { INK, RED, TAPE } from "./palette.ts";

/** Everything here is built in metres, at real size, standing on y = 0. */

type V3 = [number, number, number];
const WHITE = "#FFFDF5";
const GLASS = "#22303F";
const STEEL = "#4B463B";

function paint(geo: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute("uv");
  const c = new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);
  const tint = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < tint.length; i += 3) tint.set([c.r, c.g, c.b], i);
  g.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
  return g;
}
const box = (w: number, h: number, d: number, [x, y, z]: V3, color: string) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
/** A straight strut from a to b. */
function strut(a: V3, b: V3, thick: number, color: string, wide = thick) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const g = new THREE.BoxGeometry(wide, dir.length(), thick);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return paint(g.translate(...from.add(to).multiplyScalar(0.5).toArray()), color);
}
function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, 0).lineTo(w / 2 - r, 0).quadraticCurveTo(w / 2, 0, w / 2, r).lineTo(w / 2, h - r);
  s.quadraticCurveTo(w / 2, h, w / 2 - r, h).lineTo(-w / 2 + r, h).quadraticCurveTo(-w / 2, h, -w / 2, h - r);
  s.lineTo(-w / 2, r).quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
  return s;
}

/** The soapbox, with a sound system. The crowd is towards -z. */
export function stageModel(height: number): THREE.BufferGeometry {
  const w = 3.4;
  const d = 2.4;
  const z = 0.4;
  const parts = [
    box(w, height - 0.16, d, [0, (height - 0.16) / 2, z], INK),
    box(w + 0.12, 0.16, d + 0.12, [0, height - 0.08, z], TAPE), // a tape measure round the edge
    box(w - 0.1, 0.02, d - 0.1, [0, height, z], "#3A3222"),
    box(1.1, height * 0.33, 0.36, [0, height * 0.165, z + d / 2 + 0.54], STEEL),
    box(1.1, height * 0.66, 0.36, [0, height * 0.33, z + d / 2 + 0.18], STEEL),
  ];
  for (let i = 0; i <= 34; i++) {
    const tall = i % 5 === 0 ? 0.13 : 0.07;
    for (const side of [-1, 1]) parts.push(box(0.018, tall, 0.012, [(i / 34 - 0.5) * w, height - tall / 2, z + side * (d / 2 + 0.062)], INK));
    if (i <= 24) for (const side of [-1, 1]) parts.push(box(0.012, tall, 0.018, [side * (w / 2 + 0.062), height - tall / 2, z + (i / 24 - 0.5) * d], INK));
  }

  // microphone
  const disc = (r: number, h: number, at: V3, color: string) => paint(new THREE.CylinderGeometry(r, r, h, 18).translate(...at), color);
  parts.push(
    disc(0.17, 0.035, [0.34, height + 0.02, -0.62], INK),
    strut([0.34, height, -0.62], [0.34, height + 1.36, -0.62], 0.028, INK),
    strut([0.34, height + 1.34, -0.64], [0.16, height + 1.5, -0.56], 0.045, INK),
    paint(new THREE.SphereGeometry(0.062, 12, 9).translate(0.13, height + 1.53, -0.55), "#8C8674"),
  );
  // speaker stacks
  for (const side of [-1, 1]) {
    const x = side * 4.7;
    const cab = (cw: number, ch: number, cd: number, y: number) =>
      paint(new THREE.ExtrudeGeometry(rounded(cw, ch, 0.07), { depth: cd, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 3 }).translate(x, y, -0.35), INK);
    const cone = (r: number, y: number) => [
      paint(new THREE.CylinderGeometry(r, r, 0.03, 22).rotateX(Math.PI / 2).translate(x, y, -0.38), TAPE),
      paint(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.03, 22).rotateX(Math.PI / 2).translate(x, y, -0.39), STEEL),
      paint(new THREE.SphereGeometry(r * 0.36, 12, 8).scale(1, 1, 0.5).translate(x, y, -0.4), INK),
    ];
    const stack = [
      cab(1.1, 0.95, 0.75, 0.02), cab(0.94, 1.25, 0.65, 1.01), ...cone(0.38, 0.5), ...cone(0.31, 1.42), ...cone(0.14, 1.98),
      box(0.5, 0.05, 0.03, [x, 1.75, 0.34], STEEL), box(0.5, 0.05, 0.03, [x, 0.62, 0.44], STEEL), // handles, seen from behind
    ];
    parts.push(...stack.map((g) => g.translate(-x, 0, 0).scale(0.72, 0.72, 0.72).translate(x, 0, 0)));

    // balloons on strings
    const colors = [RED, WHITE, "#1D4ED8", RED, INK, WHITE];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const at: V3 = [side * 3.35 + Math.cos(a) * 0.26 * Math.sqrt(i), 2.35 + hash(i, 31 + side) * 0.75, 0.9 + Math.sin(a) * 0.26 * Math.sqrt(i)];
      const skin = new THREE.LatheGeometry(
        [[0.012, -0.03], [0.022, -0.025], [0.008, 0], ...Array.from({ length: 13 }, (_, k) => {
          const t = ((k + 0.5) / 13) * Math.PI;
          return [Math.sin(t) * 0.155 * (0.82 + 0.18 * (k / 12)), 0.22 - Math.cos(t) * 0.22];
        }), [0, 0.44]].map(([r, y]) => new THREE.Vector2(r, y)),
        20,
      );
      parts.push(paint(skin.translate(...at), colors[i]), strut([side * 3.35, 0, 0.9], at, 0.012, STEEL));
    }
    parts.push(box(0.26, 0.18, 0.26, [side * 3.35, 0.09, 0.9], RED));
  }
  return mergeGeometries(parts);
}

/** AEC Routemaster-ish: 11.2 m long, 4.4 m tall. Nose towards +x. */
function bus() {
  const L = 11.2;
  const shell = new THREE.ExtrudeGeometry(rounded(2.3, 3.75, 0.42), { depth: L - 0.3, bevelSize: 0.125, bevelThickness: 0.15, bevelSegments: 3, curveSegments: 5 })
    .rotateY(Math.PI / 2)
    .translate(-L / 2 + 0.15, 0.5, 0);
  const parts = [paint(shell, "#D31D18"), box(L - 0.5, 0.1, 2.59, [0, 2.5, 0], WHITE)];
  for (const z of [-1.28, 1.28]) {
    for (let i = 0; i < 7; i++) {
      parts.push(box(1.22, 0.92, 0.04, [-4.35 + i * 1.44, 3.32, z], GLASS));
      if (i < 6) parts.push(box(1.22, 0.98, 0.04, [-4.35 + i * 1.44, 1.86, z], GLASS));
    }
    parts.push(box(1.1, 1.75, 0.04, [4.4, 1.5, z], GLASS));
    for (const x of [-3.3, 3.1]) {
      const wheel = (r: number, t: number, color: string) => paint(new THREE.CylinderGeometry(r, r, t, 20).rotateX(Math.PI / 2).translate(x, 0.52, z * 0.93), color);
      parts.push(wheel(0.52, 0.34, INK), wheel(0.26, 0.38, "#B9B2A0"));
    }
  }
  const front = L / 2 + 0.005;
  parts.push(
    box(0.04, 0.95, 2.0, [front, 3.35, 0], GLASS),
    box(0.04, 1.15, 2.1, [front, 1.95, 0], GLASS),
    box(0.05, 0.3, 1.3, [front, 2.68, 0], INK),
    box(0.06, 0.16, 0.9, [front, 2.68, 0], TAPE),
    box(0.04, 0.9, 1.9, [-front, 3.35, 0], GLASS),
    box(0.04, 0.8, 1.5, [-front, 1.95, 0], GLASS),
  );
  for (const z of [-0.85, 0.85]) parts.push(box(0.06, 0.2, 0.32, [front, 0.95, z], WHITE), box(0.06, 0.2, 0.32, [-front, 0.95, z], INK));
  return mergeGeometries(parts);
}

/** Airbus A380: 72.7 m long, 79.8 m across, 24 m to the top of the fin. */
function plane() {
  const y = 7.2;
  const hull = new THREE.LatheGeometry(
    [[0, 36.3], [1.3, 35.6], [2.4, 34], [3.2, 31.5], [3.6, 28], [3.65, 20], [3.65, -10], [3.3, -18], [2.3, -27], [1.1, -34], [0.25, -36.4], [0, -36.4]]
      .reverse()
      .map(([r, x]) => new THREE.Vector2(r, x)),
    28,
  );
  hull.scale(1, 1, 1.14).rotateZ(-Math.PI / 2); // nose to +x; the long axis of the oval ends up vertical below
  hull.rotateX(Math.PI / 2).translate(0, y, 0);
  const parts = [paint(hull, WHITE)];
  const slab = (pts: [number, number][], thick: number) => {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 1 });
  };
  for (const side of [-1, 1]) {
    const wing = slab([[13, 2.5], [-4, 20], [-12.5, 39.7], [-15.5, 39.7], [-12, 20], [-9, 2.5]], 0.7).rotateX(Math.PI / 2);
    wing.rotateX(-0.07).translate(0, y - 1.3, 0).scale(1, 1, side);
    const tail = slab([[-26, 1], [-34, 15], [-37, 15], [-34.5, 1]], 0.4).rotateX(Math.PI / 2).translate(0, y + 1.6, 0).scale(1, 1, side);
    if (side < 0) for (const g of [wing, tail]) flip(g);
    parts.push(paint(wing, "#D8D2C0"), paint(tail, "#D8D2C0"));
    for (const [x, z] of [[5.2, 14.5], [-1.8, 25.5]]) {
      const engine = (r0: number, r1: number, len: number, at: number, color: string) =>
        paint(new THREE.CylinderGeometry(r0, r1, len, 18).rotateZ(-Math.PI / 2).translate(x + at, y - 3.1, side * z), color);
      parts.push(engine(1.75, 1.2, 5.4, 0, RED), engine(1.45, 1.45, 0.1, 2.72, INK));
    }
    for (const h of [0.35, 2.3]) for (let i = 0; i < 34; i++) parts.push(box(0.62, 0.62, 0.12, [27.5 - i * 1.45, y + h, side * (h > 1 ? 3.22 : 3.66)], GLASS));
    parts.push(strut([-4, 0, side * 5], [-4, y - 2, side * 3.4], 1.0, STEEL), box(4.4, 2, 1.4, [-4, 1, side * 5], INK));
  }
  const fin = slab([[-22, 0], [-32, 13.3], [-37, 13.3], [-34, 0]], 0.5).translate(0, y + 2.8, -0.25);
  parts.push(paint(fin, RED), strut([28, 0, 0], [28, y - 2, 0], 0.8, STEEL), box(2, 1.6, 1, [28, 0.8, 0], INK), box(1.7, 1, 3.6, [33.2, y + 1.7, 0], GLASS));
  return mergeGeometries(parts);
}
function flip(g: THREE.BufferGeometry) {
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setZ(i, -n.getZ(i));
}

/** The Eiffel Tower: 330 m, on a 125 m base. */
function tower() {
  const brown = "#7A5534";
  const parts: THREE.BufferGeometry[] = [];
  const half = (y: number) => 62.5 * Math.exp(-y / 82) + 1.2 * (1 - y / 330);
  const leg = (y: number) => 12.5 - y * 0.045; // half-width of one foot
  const cage = (at: (y: number) => [x: number, z: number, r: number], ys: number[], t: number) => {
    for (let k = 0; k + 1 < ys.length; k++) {
      const [a, b] = [ys[k], ys[k + 1]];
      const ring = (y: number) => {
        const [x, z, r] = at(y);
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + i * r, y, z + j * r] as V3);
      };
      const [lo, hi] = [ring(a), ring(b)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        parts.push(strut(lo[i], hi[i], t, brown), strut(lo[i], hi[j], t * 0.5, brown), strut(lo[j], hi[i], t * 0.5, brown), strut(hi[i], hi[j], t * 0.6, brown));
      }
    }
  };
  for (const i of [-1, 1])
    for (const j of [-1, 1]) cage((y) => [i * (half(y) - leg(y)), j * (half(y) - leg(y)), leg(y)], [0, 14, 28, 42, 57, 72, 86, 100, 115], 3.4);
  cage((y) => [0, 0, half(y)], [115, 132, 150, 169, 189, 210, 232, 254, 276], 2.8);
  for (const [y, h] of [[57, 5], [115, 4], [276, 5]]) parts.push(box((half(y) + 3) * 2, h, (half(y) + 3) * 2, [0, y, 0], "#5E3F26"));
  parts.push(box(9, 16, 9, [0, 286, 0], brown), strut([0, 290, 0], [0, 330, 0], 2.6, brown));
  for (let k = 0; k < 4; k++) parts.push(paint(new THREE.TorusGeometry(35, 1.7, 5, 20, Math.PI).rotateX(-0.48).translate(0, 12, 54).rotateY((k * Math.PI) / 2), brown));
  for (const i of [-1, 1]) for (const j of [-1, 1]) parts.push(box(30, 4, 30, [i * 50, 2, j * 50], "#CFC6AD"));
  return mergeGeometries(parts);
}

/** The Golden Gate Bridge: 2,737 m end to end, towers 227 m tall. */
function bridge() {
  const orange = "#C8361F";
  const L = 2_737;
  const span = 640;
  const parts = [box(L, 9, 30, [0, 67, 0], orange), box(L, 1.5, 24, [0, 72, 0], INK)];
  const cable = (x: number) => (Math.abs(x) < span ? 82 + 140 * (x / span) ** 2 : 72 + 150 * Math.max(0, 1 - (Math.abs(x) - span) / 343));
  for (const z of [-14, 14]) {
    for (const x of [-span, span]) {
      parts.push(box(16, 227, 9, [x, 113.5, z], orange));
      if (z > 0) for (const y of [30, 110, 150, 187, 220]) parts.push(box(12, 13, 28, [x, y, 0], orange));
    }
    for (let x = -980; x < 980; x += 40) {
      parts.push(strut([x, cable(x), z], [x + 40, cable(x + 40), z], 5, orange));
      parts.push(strut([x, 70, z], [x, cable(x) + 0.1, z], 2, orange));
    }
  }
  for (let x = -1_300; x <= 1_300; x += 130) if (Math.abs(x) > 960) parts.push(box(14, 66, 24, [x, 33, 0], "#CFC6AD"));
  for (const x of [-span, span]) parts.push(box(50, 14, 60, [x, 7, 0], "#CFC6AD"));
  return mergeGeometries(parts);
}

/** Everest from sea level, 8,849 m: three faces, three ridges. */
function mountain() {
  const rings = 26;
  const turns = 60;
  const at = (i: number, k: number): V3 => {
    const t = i / rings; // 0 summit, 1 foot
    const a = (k % turns) * ((Math.PI * 2) / turns);
    const ridge = 1 + 0.2 * Math.cos(a * 3 + 0.5) * (1 - t * 0.4) + 0.1 * Math.cos(a * 7 + t * 5) * t;
    const rough = (hash(i * turns + (k % turns), 41) - 0.5) * Math.min(1, t * 5) * (1 - t);
    const r = 8_400 * t ** 1.12 * ridge * (1 + rough * 0.16);
    return [Math.cos(a) * r, i === rings ? 0 : 8_849 * (1 - t) ** 1.28 + rough * 620, Math.sin(a) * r];
  };
  const pos: number[] = [];
  const tint: number[] = [];
  const put = (...v: V3[]) => {
    const [a, b, c] = v.map((p) => new THREE.Vector3(...p));
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const y = (a.y + b.y + c.y) / 3;
    const snow = y > 3_900 + (hash(pos.length, 43) - 0.5) * 1_800 && (n.y > 0.44 || y > 7_000);
    const col = new THREE.Color().setStyle(snow ? "#FFFFFF" : y > 1_400 ? "#6A6470" : "#7D7560", THREE.LinearSRGBColorSpace);
    for (const p of v) {
      pos.push(...p);
      tint.push(col.r, col.g, col.b);
    }
  };
  for (let i = 0; i < rings; i++)
    for (let k = 0; k < turns; k++) {
      const [a, b, c, d] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
      if (i) put(a, b, c);
      put(a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

/** Things people know the size of. Each one stands beside the crowd until the crowd outgrows it. */
export const LANDMARKS: { name: string; from: number; long: number; deep: number; build: () => THREE.BufferGeometry }[] = [
  { name: "London bus", from: 10, long: 11.2, deep: 2.6, build: bus },
  { name: "Airbus A380", from: 115, long: 72.7, deep: 79.8, build: plane },
  { name: "Eiffel Tower", from: 260, long: 125, deep: 125, build: tower },
  { name: "Golden Gate Bridge", from: 2_300, long: 2_737, deep: 60, build: bridge },
  { name: "Everest", from: 9_000, long: 16_800, deep: 16_800, build: mountain },
];
