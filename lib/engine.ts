import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FAN, crowdDepth, hash, standAt } from "./crowd.ts";
import { formatLength } from "./facts.ts";
import { INK, RED, SKY } from "./palette.ts";
import { cutoutFragment, cutoutVertex, groundFragment, groundVertex, personFragment, personVertex } from "./shaders.ts";

export type View = "stage" | "back" | "drone";
const STAGE_HEIGHT = 0.9;

interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

function part(geo: THREE.BufferGeometry, id: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute("uv");
  g.setAttribute("part", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
  return g;
}

/** A 1.7 m person, facing +z. */
function personParts(): THREE.BufferGeometry[] {
  const leg = (x: number) => part(new THREE.CylinderGeometry(0.085, 0.065, 0.82, 6).translate(x, 0.41, 0), 0);
  // part 4/5 = left/right sleeve, 4.25/5.25 = the hand at the end of it
  const arm = (x: number, id: number) => [
    part(new THREE.CylinderGeometry(0.058, 0.042, 0.54, 6).translate(x, 1.11, 0), id),
    part(new THREE.BoxGeometry(0.035, 0.12, 0.085).translate(x, 0.79, 0), id + 0.25),
    part(new THREE.BoxGeometry(0.03, 0.06, 0.03).rotateX(-0.6).translate(x, 0.8, 0.055), id + 0.25),
  ];
  return [
    leg(-0.09),
    leg(0.09),
    part(new THREE.CylinderGeometry(0.2, 0.165, 0.62, 8).scale(1, 1, 0.68).translate(0, 1.1, 0), 1),
    part(new THREE.SphereGeometry(0.2, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 0.68).translate(0, 1.41, 0), 1),
    part(new THREE.SphereGeometry(0.125, 12, 9).scale(0.92, 1.08, 1).translate(0, 1.58, 0.01), 2),
    part(new THREE.SphereGeometry(0.142, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.5).translate(0, 1.6, -0.012), 3),
    ...arm(-0.245, 4),
    ...arm(0.245, 5),
  ];
}

export class CrowdEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1e6);
  /** Fires with the number of people currently standing there. */
  onCount: (n: number) => void = () => {};
  /** Fires when the last person of a new crowd is in place. */
  onSettled: () => void = () => {};
  /** Fires with the on-screen position of whoever is on stage (null if not visible). */
  onYou: (at: { x: number; y: number } | null) => void = () => {};

  private scene = new THREE.Scene();
  private near: number;
  private far: number;
  private time = 0;
  private shown = 1;
  private target = 1;
  private pace = 4;
  private cheerUntil = -10;
  private cheerFrom = -10;
  private view: View = "stage";
  private move = 1; // 0..1 progress of the current camera move
  private from: Pose = { pos: new THREE.Vector3(0, 3, 1), look: new THREE.Vector3(0, 1, -10) };
  private pose: Pose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  private drag = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
  private size = { w: 1, h: 1, dpr: 1 };
  private frame = 0;
  private last = 0;
  private busy = false;
  private disposed = false;
  private still: boolean;
  private tight = false; // exports have no UI to leave room for

  private shared = {
    uTime: { value: 0 },
    uReveal: { value: 1 },
    uCheer: { value: 0 },
    uFog: { value: 100 },
    uPixel: { value: 0.001 },
    uBow: { value: 0 },
    uSolo: { value: 1 },
  };
  private ground: THREE.ShaderMaterial;
  private people: THREE.InstancedBufferGeometry;
  private cutouts: THREE.InstancedBufferGeometry;
  private cutoutsNear: THREE.InstancedBufferGeometry;
  private labels = new THREE.Group();
  private labelKey = "";

  constructor(canvas: HTMLCanvasElement, opts: { small: boolean; still: boolean }) {
    this.near = opts.small ? 900 : 3_000;
    this.far = opts.small ? 40_000 : 150_000;
    this.still = opts.still;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.renderer.setClearColor(SKY);

    const place = new Float32Array(this.far * 4);
    for (let i = 0; i < this.far; i++) {
      const s = standAt(i);
      place[i * 4] = s.x + (hash(i, 1) - 0.5) * 0.12;
      place[i * 4 + 1] = s.z + (hash(i, 2) - 0.5) * 0.12;
      place[i * 4 + 2] = hash(i, 3);
      place[i * 4 + 3] = i;
    }

    this.ground = new THREE.ShaderMaterial({
      vertexShader: groundVertex,
      fragmentShader: groundFragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...this.shared,
        uInvView: { value: this.camera.matrixWorld },
        uInvProj: { value: this.camera.projectionMatrixInverse },
        uEye: { value: this.camera.position },
        uInner: { value: 1e9 },
        uDepth: { value: 10 },
        uMajor: { value: 5 },
      },
    });
    this.add(new THREE.PlaneGeometry(2, 2), this.ground, 0);
    this.labels.renderOrder = 1;
    this.scene.add(this.labels);

    // people with arms
    const person = mergeGeometries(personParts());
    this.people = new THREE.InstancedBufferGeometry().copy(person as THREE.InstancedBufferGeometry);
    this.people.setAttribute("place", new THREE.InstancedBufferAttribute(place.subarray(0, this.near * 4), 4));
    this.addWithShadow(this.people, personVertex, personFragment, { uYou: { value: 0 }, uLift: { value: 0 } });

    // cut-outs
    const quad = new THREE.PlaneGeometry(1, 1);
    const flat = (places: Float32Array) => {
      const geo = new THREE.InstancedBufferGeometry().copy(quad as unknown as THREE.InstancedBufferGeometry);
      geo.setAttribute("place", new THREE.InstancedBufferAttribute(places, 4));
      this.addWithShadow(geo, cutoutVertex, cutoutFragment, {});
      return geo;
    };
    this.cutoutsNear = flat(place.subarray(0, this.near * 4)); // stand-ins for the full people when seen from far up
    this.cutouts = flat(place.subarray(this.near * 4));

    // you, on a soapbox
    const you = new THREE.InstancedBufferGeometry().copy(person as THREE.InstancedBufferGeometry);
    you.setAttribute("place", new THREE.InstancedBufferAttribute(new Float32Array([0, -0.35, 0.31, 0]), 4));
    you.instanceCount = 1;
    this.addWithShadow(you, personVertex, personFragment, { uYou: { value: 1 }, uLift: { value: STAGE_HEIGHT } });
    const box = mergeGeometries([
      part(new THREE.BoxGeometry(3.4, STAGE_HEIGHT, 2.4).translate(0, STAGE_HEIGHT / 2, 0.4), 6),
      part(new THREE.CylinderGeometry(0.02, 0.02, 1.42, 6).translate(0.34, STAGE_HEIGHT + 0.71, -0.62), 6),
      part(new THREE.SphereGeometry(0.06, 8, 6).translate(0.34, STAGE_HEIGHT + 1.45, -0.62), 6),
    ]);
    const stage = new THREE.InstancedBufferGeometry().copy(box as THREE.InstancedBufferGeometry);
    stage.setAttribute("place", new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    stage.instanceCount = 1;
    this.addWithShadow(stage, personVertex, personFragment, { uYou: { value: 1 }, uLift: { value: 0 } });

    this.loop = this.loop.bind(this);
  }

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, order: number): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }

  /** Shadows are the same geometry flattened along the sun, painted straight onto the ground. */
  private addWithShadow(geo: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, own: Record<string, THREE.IUniform>) {
    const make = (shadow: number) =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        depthTest: !shadow,
        depthWrite: !shadow,
        uniforms: { ...this.shared, ...own, uShadow: { value: shadow } },
      });
    return [this.add(geo, make(1), 2), this.add(geo, make(0), 3)];
  }

  // ---- public controls -------------------------------------------------

  /** Resolves once shaders are compiled and the first frame is up. */
  async start() {
    this.draw();
    await this.renderer.compileAsync(this.scene, this.camera);
    if (this.disposed) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  resize(w: number, h: number, dpr: number) {
    this.size = { w, h, dpr };
    if (!this.busy) this.applySize(w, h, dpr);
  }

  /** `entrance` replays everyone arriving; otherwise the crowd grows or shrinks to fit. */
  setCount(n: number, entrance = false) {
    this.target = n;
    this.pace = entrance ? 1.9 : 7;
    if (this.still) {
      this.shown = n;
      this.onCount(n);
      this.onSettled();
    }
    else if (entrance) this.shown = Math.min(this.shown, 1);
  }

  setView(view: View) {
    if (view === this.view && this.move >= 1) {
      this.drag.toYaw = this.drag.toPitch = 0;
      return;
    }
    this.from = { pos: this.pose.pos.clone(), look: this.pose.look.clone() };
    this.view = view;
    this.move = this.still ? 1 : 0;
    this.drag = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
  }

  nudge(dx: number, dy: number) {
    this.drag.toYaw = THREE.MathUtils.clamp(this.drag.toYaw + dx, -Math.PI, Math.PI);
    this.drag.toPitch = THREE.MathUtils.clamp(this.drag.toPitch + dy, -0.5, 0.75);
  }

  cheer(seconds: number) {
    this.cheerFrom = this.time;
    this.cheerUntil = this.time + seconds;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.renderer.dispose();
  }

  // ---- camera ----------------------------------------------------------

  private poseFor(view: View, n: number): Pose {
    const depth = crowdDepth(n);
    const portrait = this.camera.aspect < 0.9;
    const { yaw, pitch } = this.drag;
    if (view === "stage") {
      const pos = new THREE.Vector3(0, STAGE_HEIGHT + 2.15, 0.5);
      const a = yaw * 0.6;
      return { pos, look: new THREE.Vector3(pos.x - Math.sin(a) * 10, pos.y - 0.55 - pitch * 8, pos.z - Math.cos(a) * 10) };
    }
    if (view === "back") {
      const back = depth + 3.2;
      const pos = new THREE.Vector3(Math.sin(yaw * 0.35) * back, 2.75 + Math.max(0, pitch) * 6, -Math.cos(yaw * 0.35) * back);
      return { pos, look: new THREE.Vector3(0, 1.4, 0) };
    }
    const el = 0.62 + pitch;
    const az = 0.34 + yaw;
    const reach = (depth * (this.tight ? 1.32 : portrait ? 2.5 : 1.66) + 8) * (1 + 0.1 * Math.max(0, 1.2 - this.camera.aspect));
    const mid = new THREE.Vector3(0, 0, -depth * 0.46);
    return {
      pos: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(reach).add(mid),
      look: mid,
    };
  }

  private aim() {
    const goal = this.poseFor(this.view, this.shown);
    if (this.move >= 1) this.pose = goal;
    else {
      // Climb by ratio rather than by metres, so leaving a 70 km crowd still starts gently.
      const e = this.move * this.move * (3 - 2 * this.move);
      const h0 = this.from.pos.y + 1;
      const h1 = goal.pos.y + 1;
      const k = Math.log(h1 / h0);
      const p = Math.abs(k) < 0.05 ? e : (Math.exp(k * e) - 1) / (Math.exp(k) - 1);
      this.pose.pos.lerpVectors(this.from.pos, goal.pos, p);
      const a = this.from.look.clone().sub(this.from.pos).normalize();
      const b = goal.look.clone().sub(goal.pos).normalize();
      const turn = Math.atan2(b.x, -b.z) - Math.atan2(a.x, -a.z);
      const yaw = Math.atan2(a.x, -a.z) + (Math.abs(turn) > Math.PI ? turn - Math.sign(turn) * 2 * Math.PI : turn) * e;
      const dip = THREE.MathUtils.lerp(Math.asin(a.y), Math.asin(b.y), e);
      const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(dip), Math.sin(dip), -Math.cos(yaw) * Math.cos(dip));
      this.pose.look.copy(this.pose.pos).addScaledVector(dir, 10);
    }
    this.camera.position.copy(this.pose.pos);
    this.camera.lookAt(this.pose.look);
  }

  private applySize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 64 : 48;
    // Push the subject down and right, clear of the headline.
    const portrait = w < h;
    this.camera.setViewOffset(w, h, portrait ? 0 : -w * (this.tight ? 0.04 : 0.09), -h * (this.tight ? 0.12 : portrait ? 0.1 : 0.09), w, h);
    this.camera.updateProjectionMatrix();
  }

  // ---- drawing ---------------------------------------------------------

  private loop(now: number) {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.loop);
    // The first frame can carry a timestamp from before start().
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000);
    this.last = now;
    if (this.busy) return;
    this.step(dt);
    this.draw();
    const v = new THREE.Vector3(0, STAGE_HEIGHT + 1.95, -0.35).project(this.camera);
    const visible = this.view !== "stage" && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
    this.onYou(visible ? { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h } : null);
  }

  private step(dt: number) {
    this.time += dt;
    this.move = Math.min(1, this.move + dt / 2.6);
    const settle = 1 - Math.exp(-dt * 10);
    this.drag.yaw += (this.drag.toYaw - this.drag.yaw) * settle;
    this.drag.pitch += (this.drag.toPitch - this.drag.pitch) * settle;

    if (this.shown !== this.target) {
      const a = Math.log(this.shown);
      const b = Math.log(this.target);
      const next = a + (b - a) * (1 - Math.exp(-dt * this.pace));
      this.shown = Math.abs(next - b) < 0.002 ? this.target : Math.exp(next);
      this.onCount(Math.round(this.shown));
      if (this.shown === this.target) this.onSettled();
    }
  }

  private draw() {
    const n = this.shown;
    const u = this.shared;
    const g = this.ground.uniforms;
    const depth = crowdDepth(n);
    this.aim();

    const high = this.camera.position.y;
    this.camera.near = Math.max(0.05, high * 0.02);
    this.camera.far = Math.max(2_000, high * 60);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const px = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / this.renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    u.uTime.value = this.still ? 1 : this.time;
    u.uReveal.value = n * 1.035 + 1;
    const fade = (t: number) => THREE.MathUtils.clamp(t, 0, 1);
    u.uCheer.value = this.still ? 0 : fade((this.time - this.cheerFrom) * 3) * fade((this.cheerUntil - this.time) * 0.9);
    const bow = this.time - this.cheerFrom;
    u.uBow.value = this.cheerUntil > this.time ? Math.sin(fade((bow - 0.15) / 2) * Math.PI) : 0;
    u.uSolo.value = this.view === "stage" || this.move < 0.6 ? 0 : 1; // don't block your own view
    u.uPixel.value = px;
    u.uFog.value = Math.max(90, depth * 5, high * 7);

    // From high enough up, single people are smaller than a pixel: let the ground shader draw them all.
    const sheetOnly = high * px > 0.9;
    const detailed = high * px < 0.13;
    const front = sheetOnly ? 0 : Math.min(this.near, Math.ceil(n));
    this.people.instanceCount = detailed ? front : 0;
    this.cutoutsNear.instanceCount = detailed ? 0 : front;
    this.cutouts.instanceCount = sheetOnly ? 0 : Math.max(0, Math.min(this.far, Math.ceil(n)) - this.near);
    g.uInner.value = sheetOnly ? 0 : n > this.far ? crowdDepth(this.far) : 1e9;
    g.uDepth.value = depth;

    const major = niceStep(depth / 5);
    g.uMajor.value = major;
    this.paintLabels(major, depth);
    this.renderer.render(this.scene, this.camera);
  }

  /** Numbers on the tape, and one familiar thing laid beside the crowd for scale. */
  private paintLabels(major: number, depth: number) {
    const marks = Math.floor(depth / major - 0.75);
    const ref = REFERENCES.findLast((r) => r.w < depth * 1.1) ?? null;
    const key = `${major}|${marks}|${ref?.name}|${Math.round(Math.log(depth) * 40)}`;
    if (key === this.labelKey) return;
    this.labelKey = key;
    for (const child of [...this.labels.children] as THREE.Mesh[]) {
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
      this.labels.remove(child);
    }
    const edge = FAN / 2;
    const along = new THREE.Vector2(Math.sin(edge), -Math.cos(edge));
    const out = new THREE.Vector2(-along.y, along.x);
    const put = (tex: THREE.Texture, w: number, h: number, x: number, z: number, turn: number) => {
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).rotateY(turn), mat);
      mesh.position.set(x, 0, z);
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      this.labels.add(mesh);
    };
    const turn = Math.PI / 2 - edge;
    const label = (text: string, at: number, color: string) => {
      const { tex, ratio } = textTexture(text, color);
      const h = major * Math.min(0.34, 0.8 / ratio);
      const off = 0.5 + major * 0.62;
      put(tex, h * ratio, h, along.x * at + out.x * off, along.y * at + out.y * off, turn);
    };
    for (let i = 1; i <= marks; i++) label(formatLength(i * major), i * major, INK);
    label(formatLength(depth), depth, RED);

    if (ref) {
      const { tex, ratio } = refTexture(ref);
      const w = ref.w * 1.02;
      const h = w / ratio;
      // lay it along the left-hand edge
      const at = Math.max(depth * 0.55, ref.w * 0.55);
      const off = h / 2 + Math.max(0.8, depth * 0.05);
      put(tex, w, h, -along.x * at - out.x * off, along.y * at + out.y * off, -turn);
    }
  }

  // ---- export ----------------------------------------------------------

  /**
   * Borrow the renderer at a fixed size and hand back frames one at a time.
   * Deterministic, so a slow laptop still exports smooth video.
   */
  async film(
    w: number,
    h: number,
    shoot: (frame: (at: { dt: number; view?: View; count?: number; cheer?: number }) => HTMLCanvasElement) => Promise<void>,
  ) {
    this.busy = true;
    const keep = {
      view: this.view, move: this.move, from: this.from, drag: this.drag,
      shown: this.shown, target: this.target, pace: this.pace, still: this.still,
    };
    try {
      this.tight = true;
      this.applySize(w, h, 1);
      await shoot(({ dt, view, count, cheer }) => {
        if (count !== undefined) this.shown = this.target = count;
        if (cheer) this.cheer(cheer);
        if (view) {
          this.still = false;
          this.setView(view);
          if (dt === 0) this.move = 1;
        }
        this.step(dt);
        this.draw();
        return this.renderer.domElement;
      });
    } finally {
      Object.assign(this, keep);
      this.tight = false;
      this.busy = false;
      this.applySize(this.size.w, this.size.h, this.size.dpr);
      this.last = performance.now();
    }
  }
}

function niceStep(v: number): number {
  const mag = 10 ** Math.floor(Math.log10(v));
  const f = v / mag;
  return Math.max(1, (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag);
}

const FONT = () => getComputedStyle(document.documentElement).getPropertyValue("--font-archivo") || "sans-serif";

function toTexture(canvas: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return { tex, ratio: canvas.width / canvas.height };
}

const textCache = new Map<string, { tex: THREE.Texture; ratio: number }>();
function textTexture(text: string, color: string) {
  const key = text + color;
  const hit = textCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = `800 104px ${FONT()}`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 12;
  canvas.height = 112;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 6, 60);
  const made = toTexture(canvas);
  if (textCache.size > 200) {
    textCache.forEach((t) => t.tex.dispose());
    textCache.clear();
  }
  textCache.set(key, made);
  return made;
}

/** Things people know the size of, in metres, seen from above. */
const REFERENCES = [
  { name: "London bus", w: 11.2, h: 2.55 },
  { name: "Football pitch", w: 105, h: 68 },
  { name: "Central Park", w: 4_000, h: 800 },
];
function refTexture(ref: (typeof REFERENCES)[number]) {
  const hit = textCache.get(ref.name);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round((1024 * ref.h) / ref.w);
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d")!;
  ctx.lineWidth = 8;
  ctx.strokeStyle = ctx.fillStyle = "#FFFDF5";
  ctx.strokeRect(6, 6, w - 12, h - 12);
  let size = Math.min(h * 0.34, 96);
  if (ref.name === "Football pitch") {
    const m = w / ref.w;
    ctx.beginPath();
    ctx.moveTo(w / 2, 6);
    ctx.lineTo(w / 2, h - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 9.15 * m, 0, 7);
    ctx.stroke();
    for (const x of [6, w - 6 - 16.5 * m]) ctx.strokeRect(x, h / 2 - 20.15 * m, 16.5 * m, 40.3 * m);
    size = 60;
  }
  ctx.font = `800 ${size}px ${FONT()}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ref.name, w / 2, ref.name === "Football pitch" ? h * 0.12 : h * 0.54);
  const made = toTexture(canvas);
  textCache.set(ref.name, made);
  return made;
}
