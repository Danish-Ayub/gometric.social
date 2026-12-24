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

interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

function part(g: THREE.BufferGeometry, id: number): THREE.BufferGeometry {
  g.deleteAttribute("uv");
  g.setAttribute("part", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
  return g;
}

/**
 * A 1.7 m person, facing +z. Faces and shirt patterns are drawn by the shader.
 * 0 legs, 1 torso, 2 head, 3 hair, 4/5 sleeves, 4.25/5.25 hands, 5.4 phone, 8 shoes, 9 bun, 10 cap peak, 11 neck.
 */
function personParts(): THREE.BufferGeometry[] {
  const leg = (x: number) => [
    part(new THREE.CylinderGeometry(0.088, 0.062, 0.8, 8, 1, true).translate(x, 0.45, 0), 0),
    part(new THREE.SphereGeometry(0.078, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 1.15, 1.6).translate(x, 0, 0.04), 8),
  ];
  const arm = (x: number, id: number) => [
    part(new THREE.CapsuleGeometry(0.054, 0.45, 3, 8).translate(x, 1.12, 0), id),
    part(new THREE.SphereGeometry(0.062, 7, 5).scale(0.55, 1.05, 0.8).translate(x, 0.8, 0), id + 0.25),
    part(new THREE.BoxGeometry(0.03, 0.06, 0.03).rotateX(-0.6).translate(x, 0.82, 0.055), id + 0.25),
  ];
  const torso = [[0.155, 0.8], [0.172, 0.86], [0.166, 1.0], [0.188, 1.18], [0.21, 1.32], [0.195, 1.39], [0.12, 1.445], [0.05, 1.46]];
  return [
    ...leg(-0.09),
    ...leg(0.09),
    part(new THREE.LatheGeometry(torso.map(([r, y]) => new THREE.Vector2(r, y)), 12).scale(1, 1, 0.66), 1),
    part(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 8, 1, true).translate(0, 1.47, 0), 11),
    part(new THREE.SphereGeometry(0.125, 16, 11).scale(0.94, 1.06, 1).translate(0, 1.58, 0.01), 2),
    part(new THREE.SphereGeometry(0.024, 5, 4).scale(0.6, 1.1, 0.9).translate(-0.12, 1.575, 0), 11),
    part(new THREE.SphereGeometry(0.024, 5, 4).scale(0.6, 1.1, 0.9).translate(0.12, 1.575, 0), 11),
    part(new THREE.SphereGeometry(0.142, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.5).translate(0, 1.6, -0.012), 3),
    part(new THREE.SphereGeometry(0.068, 7, 5).translate(0, 1.73, -0.07), 9),
    part(new THREE.CylinderGeometry(0.115, 0.115, 0.016, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(0.15).translate(0, 1.655, 0.105), 10),
    ...arm(-0.25, 4),
    ...arm(0.25, 5),
    part(new THREE.BoxGeometry(0.08, 0.16, 0.012).translate(0.25, 0.7, 0), 5.4),
  ];
}

/** The same person with just enough shape to throw a shadow. */
function shadowParts(): THREE.BufferGeometry[] {
  const post = (r0: number, r1: number, h: number, x: number, y: number, id: number) => part(new THREE.CylinderGeometry(r0, r1, h, 4, 1, true).translate(x, y, 0), id);
  return [
    post(0.1, 0.08, 0.85, -0.09, 0.42, 0),
    post(0.1, 0.08, 0.85, 0.09, 0.42, 0),
    part(new THREE.CylinderGeometry(0.2, 0.17, 0.64, 6).scale(1, 1, 0.7).translate(0, 1.12, 0), 1),
    part(new THREE.SphereGeometry(0.14, 7, 5).translate(0, 1.6, 0), 2),
    post(0.06, 0.05, 0.6, -0.25, 1.06, 4),
    post(0.06, 0.05, 0.6, 0.25, 1.06, 5),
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
    uBack: { value: new THREE.Vector4(1, 0, 0, 0) },
    uSolo: { value: 1 },
    uSun: { value: new THREE.Vector2(0, -1) },
  };
  private ground: THREE.ShaderMaterial;
  private people: THREE.InstancedBufferGeometry;
  private peopleShadows: THREE.InstancedBufferGeometry;
  private frontPlaces: Float32Array;
  private backPlaces: Float32Array | null = null;
  private atBack = false;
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
    const casting = mergeGeometries(shadowParts());
    this.peopleShadows = new THREE.InstancedBufferGeometry().copy(casting as THREE.InstancedBufferGeometry);
    this.peopleShadows.setAttribute("place", this.people.attributes.place);
    this.addWithShadow(this.people, personVertex, personFragment, { uYou: { value: 0 }, uLift: { value: 0 } }, this.peopleShadows);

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
    this.sign.tex?.dispose();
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
      return { pos, look: new THREE.Vector3(pos.x - Math.sin(a) * 10, pos.y - 0.2 - pitch * 8, pos.z - Math.cos(a) * 10) };
    }
    if (view === "back") {
      const back = depth + 3.2;
      const pos = new THREE.Vector3(Math.sin(yaw * 0.35) * back, 2.75 + Math.max(0, pitch) * 6, -Math.cos(yaw * 0.35) * back);
      return { pos, look: new THREE.Vector3(0, 1.4, 0) };
    }
    const el = 0.5 + pitch;
    const az = 0.3 + yaw;
    const reach = (depth * (this.tight ? 1.36 : portrait ? 2.85 : 1.7) + 8) * (1 + 0.1 * Math.max(0, 1.2 - this.camera.aspect));
    const mid = new THREE.Vector3(0, 0, -depth * 0.52);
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
    this.camera.setViewOffset(w, h, 0, -h * (this.tight ? 0.1 : portrait ? 0.075 : 0.06), w, h);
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
    u.uSolo.value = this.view === "stage" || this.move < 0.6 ? 0 : 1; // don't block your own view
    u.uPixel.value = px;
    u.uFog.value = Math.max(90, depth * 5, high * 7);

    // From high enough up, single people are smaller than a pixel: let the ground shader draw them all.
    const sheetOnly = high * px > 0.9;
    const detailed = high * px < 0.13;
    const front = sheetOnly ? 0 : Math.min(this.near, Math.ceil(n));
    this.people.instanceCount = this.peopleShadows.instanceCount = detailed ? front : 0;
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
      const near = new THREE.InstancedBufferAttribute(places.subarray(0, this.near * 4), 4);
      for (const g of [this.people, this.peopleShadows, this.cutoutsNear]) g.setAttribute("place", near);
      this.cutouts.setAttribute("place", new THREE.InstancedBufferAttribute(places.subarray(this.near * 4), 4));
    }
    if (here) this.ground.uniforms.uInner.value = 0;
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
    const seen = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect * (0.5 - z);
    const width = Math.min(depth * 1.45 + 3, seen * 0.8, (depth * 0.3 + 2) * s.ratio);
    const height = width / s.ratio;
    this.signBox.value.set(width, height, z, height * 0.16);
    this.signRaise.value = Math.max(1.2, height * 0.02);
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
  const u = Math.max(depth * 0.55, long * 0.55);
  const v = off + Math.max(0.8, depth * 0.05);
  return { x: -Math.sin(edge) * u - Math.cos(edge) * v, y: -Math.cos(edge) * u + Math.sin(edge) * v, turn: edge - Math.PI / 2 };
}
