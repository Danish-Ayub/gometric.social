import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FAN, crowdDepth, formatCount, hash, standAt } from "./crowd.ts";
import { formatLength } from "./facts.ts";
import { LANDMARKS, stageModel } from "./models.ts";
import { INK, RED, SKY } from "./palette.ts";
import {
  confettiFragment,
  confettiVertex,
  cutoutFragment,
  cutoutVertex,
  frameFragment,
  frameVertex,
  groundFragment,
  groundVertex,
  personFragment,
  personVertex,
  modelFragment,
  modelVertex,
  signFragment,
  signVertex,
} from "./shaders.ts";

export type View = "stage" | "back" | "drone";
const STAGE_HEIGHT = 0.9;
const HERO = { up: 4, back: 8, tilt: 0.075 };
const SPAN = 38; // degrees of view between the controls at the top and the bottom

interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

function part(g: THREE.BufferGeometry, id: number): THREE.BufferGeometry {
  g.deleteAttribute("uv");
  g.setAttribute("part", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
  return g;
}

const lathe = (points: number[][], around: number) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), around);

/**
 * A 1.7 m person, facing +z. The shader poses the arms, styles the hair and draws the face.
 * 0 legs, 1 torso, 2 head, 3 hair, 4/5 sleeves, 4.25/5.25 hands, 5.4 phone, 8 shoes, 9 bun, 10 cap peak, 11 neck, ears, nose.
 */
function personParts(fine: boolean): THREE.BufferGeometry[] {
  const q = (n: number) => (fine ? n : Math.ceil(n * 0.6));
  const leg = (x: number) => [
    part(lathe([[0.066, 0.05], [0.072, 0.4], [0.094, 0.84]], q(12)).translate(x, 0, 0), 0),
    part(new THREE.SphereGeometry(0.085, q(12), q(5), 0, Math.PI * 2, 0, Math.PI / 2).scale(0.86, 1.05, 1.55).translate(x, 0, 0.045), 8),
  ];
  const arm = (side: number, id: number) => {
    const x = side * 0.205;
    // one tube from a round shoulder to the cuff, with rings close together at the elbow
    const tube = [[0.001, 0.071], [0.045, 0.057], [0.068, 0.02], [0.067, -0.05], [0.06, -0.15], [0.056, -0.22], [0.054, -0.25], [0.054, -0.28], [0.053, -0.32], [0.049, -0.42], [0.052, -0.485], [0.03, -0.487]];
    return [
      part(lathe([...tube].reverse(), q(10)).translate(x, 1.305, 0), id),
      part(new THREE.SphereGeometry(0.056, q(10), q(8)).scale(0.72, 1.15, 1).translate(x, 0.775, 0.004), id + 0.25),
      part(new THREE.SphereGeometry(0.022, q(7), q(5)).scale(0.9, 1.7, 0.9).rotateX(-0.55).translate(x - side * 0.008, 0.795, 0.056), id + 0.25),
    ];
  };
  const torso = [[0.001, 0.775], [0.15, 0.78], [0.168, 0.8], [0.17, 0.88], [0.166, 1.0], [0.178, 1.14], [0.196, 1.26], [0.196, 1.32], [0.165, 1.375], [0.105, 1.41], [0.062, 1.425]];
  // hair: angle round the head and distance down from the crown; the shader does the rest
  const hair = new THREE.PlaneGeometry(Math.PI * 2, 1, q(20), q(10)).translate(0, 0.5, 0);
  return [
    ...leg(-0.088),
    ...leg(0.088),
    part(lathe(torso, q(18)).scale(1, 1, 0.68), 1),
    part(new THREE.CylinderGeometry(0.052, 0.06, 0.09, q(10), 1, true).translate(0, 1.44, 0), 11),
    part(new THREE.SphereGeometry(0.155, q(22), q(15)).scale(0.96, 1.05, 0.98).translate(0, 1.575, 0), 2),
    part(new THREE.SphereGeometry(0.03, q(7), q(5)).scale(0.6, 1.1, 0.85).translate(-0.15, 1.56, 0), 11),
    part(new THREE.SphereGeometry(0.03, q(7), q(5)).scale(0.6, 1.1, 0.85).translate(0.15, 1.56, 0), 11),
    part(new THREE.SphereGeometry(0.017, q(7), q(5)).translate(0, 1.55, 0.153), 11),
    part(hair, 3),
    part(new THREE.SphereGeometry(0.075, q(10), q(7)).translate(0, 1.79, -0.06), 9),
    part(new THREE.CylinderGeometry(0.135, 0.135, 0.016, q(14), 1, false, -Math.PI / 2, Math.PI).rotateX(0.14).translate(0, 1.615, 0.115), 10),
    ...arm(-1, 4),
    ...arm(1, 5),
    part(new THREE.BoxGeometry(0.075, 0.15, 0.012).translate(0.205, 0.68, 0.03), 5.4),
  ];
}

/** The same person with just enough shape to throw a shadow. */
function shadowParts(): THREE.BufferGeometry[] {
  const post = (r0: number, r1: number, h: number, x: number, y: number, id: number, rows = 1) => part(new THREE.CylinderGeometry(r0, r1, h, 4, rows, true).translate(x, y, 0), id);
  return [
    post(0.1, 0.08, 0.85, -0.09, 0.42, 0),
    post(0.1, 0.08, 0.85, 0.09, 0.42, 0),
    part(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 6).scale(1, 1, 0.7).translate(0, 1.09, 0), 1),
    part(new THREE.SphereGeometry(0.17, 7, 5).translate(0, 1.58, 0), 2),
    post(0.07, 0.055, 0.56, -0.205, 1.025, 4, 4),
    post(0.07, 0.055, 0.56, 0.205, 1.025, 5, 4),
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
  private fine: number;
  private far: number;
  private time = 0;
  private shown = 1;
  private target = 1;
  private pace = 4;
  private cheerUntil = -10;
  private cheerFrom = -10;
  private view: View = "stage";
  private above = 0; // 0 on the ground, 1 in the aerial view
  private move = 1; // 0..1 progress of the current camera move
  private from: Pose & { above: number } = { pos: new THREE.Vector3(0, 3, 1), look: new THREE.Vector3(0, 1, -10), above: 0 };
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
    uBack: { value: new THREE.Vector4(1, 0, 0, 0) },
    uSun: { value: new THREE.Vector2(0, -1) },
  };
  private ground: THREE.ShaderMaterial;
  private close: THREE.InstancedBufferGeometry;
  private people: THREE.InstancedBufferGeometry;
  private peopleShadows: THREE.InstancedBufferGeometry;
  private frontPlaces: Float32Array;
  private backPlaces: Float32Array | null = null;
  private atBack = false;
  private clear: [number, number] = [0, 1];
  private patchRadius: number;
  private landmark: { index: number; since: number; at: THREE.Vector4; meshes: THREE.Mesh[] } | null = null;
  private cutouts: THREE.InstancedBufferGeometry;
  private cutoutsNear: THREE.InstancedBufferGeometry;
  private labels = new THREE.Group();
  private labelKey = "";
  private sign = { canvas: document.createElement("canvas"), text: "", ratio: 1, tex: null as THREE.CanvasTexture | null };
  private signBox = { value: new THREE.Vector4(1, 1, -10, 0.1) };
  private signRaise = { value: 2 };
  private signPull = { value: 1 };
  private signMap: THREE.IUniform<THREE.Texture | null> = { value: null };
  private drop = { value: new THREE.Vector4(10, 6, 0.1, 99) };
  private confetti: THREE.Mesh;

  constructor(canvas: HTMLCanvasElement, opts: { small: boolean; still: boolean }) {
    this.near = opts.small ? 900 : 3_000;
    this.fine = opts.small ? 160 : 420;
    this.far = opts.small ? 40_000 : 150_000;
    this.still = opts.still;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true, stencil: true });
    this.renderer.setClearColor(SKY);

    const place = new Float32Array(this.far * 4);
    for (let i = 0; i < this.far; i++) {
      const s = standAt(i);
      place[i * 4] = s.x + (hash(i, 1) - 0.5) * 0.12;
      place[i * 4 + 1] = s.z + (hash(i, 2) - 0.5) * 0.12;
      place[i * 4 + 2] = hash(i, 3);
      place[i * 4 + 3] = i;
    }

    this.frontPlaces = place;
    this.patchRadius = Math.sqrt(this.far / Math.PI); // a half-disc at two people per m²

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
        uRuler: { value: 0 }, uMajor: { value: 5 },
      },
    });
    this.add(new THREE.PlaneGeometry(2, 2), this.ground, 0);
    this.labels.renderOrder = 1;
    this.scene.add(this.labels);

    // people with arms
    const person = mergeGeometries(personParts(true));
    const near = place.subarray(0, this.near * 4);
    this.close = new THREE.InstancedBufferGeometry().copy(person as THREE.InstancedBufferGeometry);
    this.people = new THREE.InstancedBufferGeometry().copy(mergeGeometries(personParts(false)) as THREE.InstancedBufferGeometry);
    const casting = mergeGeometries(shadowParts());
    this.peopleShadows = new THREE.InstancedBufferGeometry().copy(casting as THREE.InstancedBufferGeometry);
    const crowd = { uYou: { value: 0 }, uLift: { value: 0 } };
    const [, some] = this.addWithShadow(this.people, personVertex, personFragment, crowd, this.peopleShadows);
    this.add(this.close, some.material as THREE.Material, 3);

    // cut-outs
    const quad = new THREE.PlaneGeometry(1, 1);
    const flat = (places: Float32Array) => {
      const geo = new THREE.InstancedBufferGeometry().copy(quad as unknown as THREE.InstancedBufferGeometry);
      geo.setAttribute("place", new THREE.InstancedBufferAttribute(places, 4));
      this.addWithShadow(geo, cutoutVertex, cutoutFragment, {});
      return geo;
    };
    this.cutoutsNear = flat(near); // stand-ins for the full people when seen from far up
    this.cutouts = flat(place.subarray(this.near * 4));
    this.seat(place);

    // you, on a soapbox
    const you = new THREE.InstancedBufferGeometry().copy(person as THREE.InstancedBufferGeometry);
    you.setAttribute("place", new THREE.InstancedBufferAttribute(new Float32Array([0, -0.35, 0.31, 0]), 4));
    you.instanceCount = 1;
    this.addWithShadow(you, personVertex, personFragment, { uYou: { value: 1 }, uLift: { value: STAGE_HEIGHT } });
    this.addModel(stageModel(STAGE_HEIGHT), new THREE.Vector4(0, 0, 0, 1));

    // the number itself
    const layers = 14;
    const slab = new THREE.InstancedBufferGeometry().copy(quad as unknown as THREE.InstancedBufferGeometry);
    slab.setAttribute("layer", new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => (layers - 1 - i) / (layers - 1)), 1));
    slab.instanceCount = layers;
    const placing = { uBox: this.signBox, uRaise: this.signRaise, uPull: this.signPull };
    const [, face] = this.addWithShadow(slab, signVertex, signFragment, { ...placing, uText: this.signMap });
    (face.material as THREE.ShaderMaterial).transparent = true;
    const beams = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(1, 1, 1) as unknown as THREE.InstancedBufferGeometry);
    const layout = [-0.42, -0.14, 0.14, 0.42].flatMap((x) => [x, 0, -1, 0]).concat([-0.42, -0.14, 0.14, 0.42].flatMap((x) => [x, 0, -2, 0]), [0, 0.32, 0.94, 0, 0, 0.72, 0.94, 0]);
    beams.setAttribute("beam", new THREE.InstancedBufferAttribute(new Float32Array(layout), 4));
    beams.instanceCount = 10;
    this.addWithShadow(beams, frameVertex, frameFragment, placing);

    const bits = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 0.6, 9, 1) as unknown as THREE.InstancedBufferGeometry);
    bits.setAttribute("place", new THREE.InstancedBufferAttribute(Float32Array.from({ length: 1_500 * 4 }, (_, i) => hash(i, 9)), 4));
    bits.instanceCount = 1_500;
    this.confetti = this.add(
      bits,
      new THREE.ShaderMaterial({
        vertexShader: confettiVertex,
        fragmentShader: confettiFragment,
        side: THREE.DoubleSide,
        uniforms: { ...this.shared, uDrop: this.drop },
      }),
      4,
    );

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
  private addWithShadow(geo: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, own: Record<string, THREE.IUniform>, casting = geo) {
    const make = (shadow: number) =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        depthTest: !shadow,
        depthWrite: !shadow,
        uniforms: { ...this.shared, ...own, uShadow: { value: shadow } },
      });
    return [this.add(casting, make(1), 2), this.add(geo, make(0), 3)];
  }

  private addModel(geo: THREE.BufferGeometry, at: THREE.Vector4) {
    const uniforms = { ...this.shared, uAt: { value: at } };
    const shaders = { vertexShader: modelVertex, fragmentShader: modelFragment, side: THREE.DoubleSide };
    // The shadow multiplies whatever is on the ground (often more crowd), once per pixel.
    const shadow = new THREE.ShaderMaterial({
      ...shaders, uniforms: { ...uniforms, uShadow: { value: 1 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    });
    return [this.add(geo, shadow, 2), this.add(geo, new THREE.ShaderMaterial({ ...shaders, uniforms: { ...uniforms, uShadow: { value: 0 } } }), 3)];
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

  /** `clear` is the band of the canvas nothing covers, as fractions of its height. */
  resize(w: number, h: number, dpr: number, clear: [top: number, bottom: number]) {
    this.size = { w, h, dpr };
    this.clear = clear;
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
    this.from = { pos: this.pose.pos.clone(), look: this.pose.look.clone(), above: this.above };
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
    this.sign.tex?.dispose();
    this.renderer.dispose();
  }

  // ---- camera ----------------------------------------------------------

  private poseFor(view: View, n: number): Pose {
    const depth = crowdDepth(n);
    const portrait = this.camera.aspect < 0.9;
    const { yaw, pitch } = this.drag;
    if (view === "stage") {
      // Over your shoulder: you, the front row's shoes, and the number, all in one shot.
      const drift = this.still ? 0 : Math.sin(this.time * 0.22) * 0.03;
      const a = THREE.MathUtils.clamp(yaw * 0.6 + drift, -1.1, 1.1);
      const pos = new THREE.Vector3(Math.sin(a) * HERO.back, HERO.up + Math.max(-0.4, pitch) * 5, Math.cos(a) * HERO.back);
      return { pos, look: new THREE.Vector3(0, pos.y - HERO.back * HERO.tilt - Math.max(0, pitch) * 7, 0) };
    }
    if (view === "back") {
      const back = depth + 3.2;
      const pos = new THREE.Vector3(Math.sin(yaw * 0.35) * back, 3.1 + Math.max(0, pitch) * 6, -Math.cos(yaw * 0.35) * back);
      return { pos, look: new THREE.Vector3(0, 0, 0).lerp(pos, 1 - 9 / Math.max(9, back)).setY(pos.y - 1.3) };
    }
    const el = 0.5 + pitch;
    const az = 0.3 + yaw;
    const half = Math.tan((SPAN * Math.PI) / 360);
    const wide = Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    const reach = Math.max((depth * 0.55 + 3) / half, (depth * 0.95 + 3) / wide);
    const mid = new THREE.Vector3(0, 0, -depth * 0.64 - 1);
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
    // Compose for the part of the picture the controls leave free.
    const [top, bottom] = this.tight ? [0.1, 0.98] : this.clear;
    const free = Math.max(0.3, bottom - top);
    this.camera.fov = Math.min(95, (Math.atan(Math.tan((SPAN * Math.PI) / 360) / free) * 360) / Math.PI);
    this.camera.setViewOffset(w, h, 0, -h * ((top + bottom) / 2 - 0.5), w, h);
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
    const v = new THREE.Vector3(0, STAGE_HEIGHT + 2.02, -0.35).project(this.camera);
    const visible = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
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
    this.camera.near = Math.max(0.15, high * 0.02);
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
    u.uPixel.value = px;
    u.uFog.value = Math.max(90, depth * 5, high * 7);

    // From high enough up, single people are smaller than a pixel: let the ground shader draw them all.
    const sheetOnly = high * px > 0.9;
    const detailed = high * px < 0.13;
    const front = sheetOnly ? 0 : Math.min(this.near, Math.ceil(n));
    this.peopleShadows.instanceCount = detailed ? front : 0;
    this.close.instanceCount = detailed ? Math.min(front, this.fine) : 0;
    this.people.instanceCount = detailed ? Math.max(0, front - this.fine) : 0;
    this.cutoutsNear.instanceCount = detailed ? 0 : front;
    this.cutouts.instanceCount = sheetOnly ? 0 : Math.max(0, Math.min(this.far, Math.ceil(n)) - this.near);
    g.uInner.value = sheetOnly ? 0 : n > this.far ? crowdDepth(this.far) : 1e9;
    g.uDepth.value = depth;

    this.standAtTheBack(n, depth);
    this.placeSign(n, depth);
    this.placeLandmark(depth);
    this.drop.value.set(Math.max(16, depth * 1.7), Math.max(9, depth * 0.75), Math.max(0.16, depth * 0.011), bow);
    this.confetti.visible = bow < 7;

    const major = niceStep(depth / 5);
    g.uMajor.value = major;
    // Writing on the floor is upside down from the stage, so it only shows from above.
    g.uRuler.value = fade(this.above * 2 - 1);
    this.labels.visible = g.uRuler.value > 0.5;
    this.paintLabels(major, depth);
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * People are drawn from the front row back, up to a limit. In a bigger crowd than
   * that, standing at the back means bringing the same people round to where we are.
   */
  private standAtTheBack(n: number, depth: number) {
    const { x, y, z } = this.camera.position;
    const away = Math.hypot(x, z);
    const here = n > this.far && y < 60 && away > depth * 0.6;
    const back = this.shared.uBack.value;
    back.set(here ? -z / away : 1, here ? x / away : 0, here ? depth : 0, this.patchRadius);
    if (here !== this.atBack) {
      this.atBack = here;
      const places = here ? (this.backPlaces ??= this.makeBackPlaces()) : this.frontPlaces;
      this.seat(places);
    }
    if (here) this.ground.uniforms.uInner.value = 0;
  }

  /** Hand out places, nearest first: the first few get the detailed model. */
  private seat(places: Float32Array) {
    const slice = (from: number, to: number) => new THREE.InstancedBufferAttribute(places.subarray(from * 4, to * 4), 4);
    const near = slice(0, this.near);
    this.close.setAttribute("place", slice(0, this.fine));
    this.people.setAttribute("place", slice(this.fine, this.near));
    this.peopleShadows.setAttribute("place", near);
    this.cutoutsNear.setAttribute("place", near);
    this.cutouts.setAttribute("place", slice(this.near, this.far));
  }

  /** Two people per square metre in a half-disc, nearest to the middle of the back row first. */
  private makeBackPlaces(): Float32Array {
    const step = Math.SQRT1_2;
    const reach = Math.ceil(this.patchRadius / step) + 2;
    const spots: [x: number, y: number, d: number][] = [];
    for (let row = 0; row < reach; row++)
      for (let col = -reach; col <= reach; col++) {
        const i = row * 4_096 + col + 2_048;
        const px = (col + (hash(i, 1) - 0.5) * 0.4) * step;
        const py = (row + 0.5 + (hash(i, 2) - 0.5) * 0.4) * step;
        spots.push([px, py, px * px + py * py]);
      }
    spots.sort((a, b) => a[2] - b[2]);
    const out = new Float32Array(this.far * 4);
    for (let i = 0; i < this.far; i++) out.set([spots[i][0], spots[i][1], hash(i, 3), 0], i * 4);
    return out;
  }

  /** The count stands behind the back row, as wide as the crowd (or as the screen allows). */
  private placeSign(n: number, depth: number) {
    const text = formatCount(n);
    const s = this.sign;
    if (text !== s.text) {
      const ctx = s.canvas.getContext("2d")!;
      const size = text.length > 9 ? 150 : 230;
      const font = `800 ${size}px ${FONT()}`;
      const style = () => {
        ctx.font = font;
        ctx.fontStretch = "expanded";
        ctx.letterSpacing = `${-size * 0.035}px`;
      };
      style();
      const m = ctx.measureText(text);
      const w = Math.ceil(m.width + size * 0.12);
      const h = Math.ceil(size * 0.92);
      if (!s.tex || s.canvas.width !== w || s.canvas.height !== h) {
        s.canvas.width = w;
        s.canvas.height = h;
        s.tex?.dispose();
        s.tex = new THREE.CanvasTexture(s.canvas);
        s.tex.colorSpace = THREE.NoColorSpace;
        s.tex.anisotropy = 8;
        this.signMap.value = s.tex;
      }
      style();
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(text, size * 0.05, size * 0.75); // digits stand on the ground line, commas hang below
      // green counts inwards from the outline, for the chiselled edge
      ctx.globalCompositeOperation = "source-atop";
      ctx.lineJoin = "round";
      for (let d = 9; d >= 1; d--) {
        ctx.lineWidth = d * 2 * (size / 230);
        ctx.strokeStyle = `rgb(255 ${Math.round((d / 10) * 255)} 255)`;
        ctx.strokeText(text, size * 0.05, size * 0.75);
      }
      ctx.globalCompositeOperation = "source-over";
      s.tex.needsUpdate = true;
      s.text = text;
      s.ratio = w / h;
    }
    const z = -(depth * 1.06 + 5);
    const seen = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect * (HERO.back - z);
    // Seen from the stage: clear of your head and label below, and of the controls above.
    const away = HERO.back - z;
    const raise = HERO.up + away * 0.012;
    const tallest = Math.tan((SPAN * 0.46 * Math.PI) / 180 - HERO.tilt) * away + HERO.up - raise;
    const width = Math.min(depth * 1.45 + 4, seen * (this.camera.aspect < 0.9 ? 0.86 : 0.66), tallest * s.ratio);
    const height = width / s.ratio;
    this.signBox.value.set(width, height, z, height * 0.16);
    this.above = THREE.MathUtils.lerp(this.from.above, this.view === "drone" ? 1 : 0, THREE.MathUtils.smoothstep(this.move, 0, 1));
    this.signRaise.value = THREE.MathUtils.lerp(raise, 1.6 + height * 0.03, this.above); // no heads to clear from up there
    this.signPull.value = this.camera.position.y < 40 ? Math.min(1, 1_500 / -z) : 1;
  }

  /** One familiar thing, at real size, standing by the left-hand edge of the crowd. */
  private placeLandmark(depth: number) {
    const index = LANDMARKS.findLastIndex((l) => l.from <= depth);
    if (index !== (this.landmark?.index ?? -1)) {
      this.landmark?.meshes.forEach((m) => {
        this.scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      this.landmark = null;
      if (index >= 0) {
        const at = new THREE.Vector4(0, 0, 0, 0);
        this.landmark = { index, since: this.time, at, meshes: this.addModel(LANDMARKS[index].build(), at) };
      }
    }
    if (!this.landmark) return;
    const { long, deep } = LANDMARKS[index];
    const t = this.still ? 1 : Math.min(1, (this.time - this.landmark.since) / 0.7);
    const pop = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // overshoots a little
    const p = beside(depth, long, deep / 2);
    this.landmark.at.set(p.x, p.y, p.turn, pop);
  }

  /** Numbers on the tape, and the name of the thing standing beside the crowd. */
  private paintLabels(major: number, depth: number) {
    const marks = Math.floor(depth / major - 0.75);
    const ref = LANDMARKS.findLast((l) => l.from <= depth) ?? null;
    const key = `${major}|${marks}|${ref?.name}|${Math.round(Math.log(depth) * 40)}`;
    if (key === this.labelKey) return;
    this.labelKey = key;
    for (const child of [...this.labels.children] as THREE.Mesh[]) {
      child.geometry.dispose(); // the material is cached with its texture
      this.labels.remove(child);
    }
    const edge = FAN / 2;
    const along = new THREE.Vector2(Math.sin(edge), -Math.cos(edge));
    const out = new THREE.Vector2(-along.y, along.x);
    const put = (mat: THREE.Material, w: number, h: number, x: number, z: number, turn: number) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).rotateY(turn), mat);
      mesh.position.set(x, 0, z);
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      this.labels.add(mesh);
    };
    const turn = Math.PI / 2 - edge;
    const label = (text: string, at: number, color: string) => {
      const { mat, ratio } = labelFor(text, color);
      const h = major * Math.min(0.34, 0.8 / ratio);
      const off = 0.5 + major * 0.62;
      put(mat, h * ratio, h, along.x * at + out.x * off, along.y * at + out.y * off, turn);
    };
    for (let i = 1; i <= marks; i++) label(formatLength(i * major), i * major, INK);
    label(formatLength(depth), depth, RED);

    if (ref) {
      const { mat, ratio } = labelFor(ref.name, INK);
      const w = Math.min(Math.max(ref.long * 0.8, depth * 0.3), depth * 0.6);
      const p = beside(depth, ref.long, ref.deep + Math.max(w / ratio, depth * 0.03));
      put(mat, w, w / ratio, p.x, p.y, p.turn);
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

const labelCache = new Map<string, { mat: THREE.MeshBasicMaterial; ratio: number }>();
function labelFor(text: string, color: string) {
  const key = text + color;
  const hit = labelCache.get(key);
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
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 8;
  if (labelCache.size > 200) {
    labelCache.forEach(({ mat }) => {
      mat.map?.dispose();
      mat.dispose();
    });
    labelCache.clear();
  }
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const made = { mat, ratio: canvas.width / canvas.height };
  labelCache.set(key, made);
  return made;
}

/** A spot along the left-hand edge of the crowd, `off` metres clear of it. */
function beside(depth: number, long: number, off: number) {
  const edge = FAN / 2;
  const u = Math.max(depth * 0.72, long * 0.6);
  const v = off + Math.max(0.8, depth * 0.05);
  return { x: -Math.sin(edge) * u - Math.cos(edge) * v, y: -Math.cos(edge) * u + Math.sin(edge) * v, turn: edge - Math.PI / 2 };
}
