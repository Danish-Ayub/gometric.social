import * as THREE from "three";
import { hash } from "./count.ts";
import { padFormation, pairUp, type Box, type Formation } from "./formation.ts";
import { SPREAD, lakeFragment, lightFragment, lightVertex, skyFragment, skyVertex } from "./shaders.ts";

const EYE = 2; // metres above the water
const AWAY = 60; // metres from the camera to the show
const FOV = 40;
const FLIGHT = 2.6; // seconds from one picture to the next
const HOLD = 3.1; // seconds to look at it
export const SCENE_SECONDS = FLIGHT + HOLD;
export const LIFTOFF = 1.1; // seconds on the water before the first picture

export type Script = (box: Box) => Formation[];

/** What a film crew gets to do. */
export interface Take {
  /** Move time on and hand back the picture. */
  frame: (dt: number) => HTMLCanvasElement;
  /** Cut straight to a finished scene. */
  jump: (scene: number) => void;
  /** Start again from the water. */
  launch: () => void;
  scenes: number;
}

/** Flies a fixed number of lights through a list of formations. */
export class Show {
  onScene: (index: number) => void = () => {};
  /** 0..1 through the current scene, every frame. */
  onProgress: (index: number, t: number) => void = () => {};

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  private geometry = new THREE.BufferGeometry();
  private lake: THREE.ShaderMaterial;
  private painter: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private painting = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
  private u = {
    uTime: { value: 0 }, uMove: { value: 0 }, uAngle: { value: 0 }, uNod: { value: 0 },
    uCentre: { value: new THREE.Vector3(0, 15, 0) }, uScale: { value: 15 },
    uSizeFrom: { value: 0.1 }, uSizeTo: { value: 0.1 }, uDots: { value: 1000 },
    uWarm: { value: new THREE.Color() }, uCool: { value: new THREE.Color() },
    uHand: { value: new THREE.Vector4(0, 0, 2, 0) }, uRing: { value: new THREE.Vector4(0, 0, 0, 99) },
  };
  private script: Script = () => [];
  private formations: Formation[] = [];
  private lights = 0;
  private index = 0;
  private clock = 0; // seconds into this scene
  private wait = 0; // seconds left on the water
  private spin = 0; // how far the visitor has turned it
  private spinTo = 0;
  private push = 0;
  private size = { w: 1, h: 1, dpr: 1 };
  private clear: [number, number] = [0.12, 0.66];
  private box: Box = { w: 2, h: 0.8 };
  private horizon = 0.6;
  private last = 0;
  private frame = 0;
  private busy = false;
  private gone = false;
  private pace = 1;
  playing = true;

  constructor(canvas: HTMLCanvasElement, private opts: { still: boolean }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    const flat = { vertexShader: skyVertex, depthTest: false, depthWrite: false };
    const seen = { uTan: { value: new THREE.Vector2() }, uTop: { value: 1 }, uPixel: { value: 0.001 } };
    const screen = new THREE.PlaneGeometry(2, 2);
    this.painter = new THREE.Mesh(screen, new THREE.ShaderMaterial({ ...flat, fragmentShader: skyFragment, uniforms: seen }));
    this.painter.frustumCulled = false;
    this.lake = new THREE.ShaderMaterial({
      ...flat, fragmentShader: lakeFragment,
      uniforms: {
        ...seen, uTime: this.u.uTime, uSky: { value: this.painting.texture }, uHorizon: { value: 0 },
        uGlow: { value: new THREE.Color(0, 0, 0) }, uGlowAt: { value: new THREE.Vector2() },
      },
    });
    const back = new THREE.Mesh(screen, this.lake);
    back.frustumCulled = false;
    this.scene.add(back);
    for (const mirror of [1, 0]) {
      const points = new THREE.Points(this.geometry, new THREE.ShaderMaterial({
        vertexShader: lightVertex, fragmentShader: lightFragment, uniforms: { ...this.u, uMirror: { value: mirror } },
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthTest: false, depthWrite: false,
      }));
      points.frustumCulled = false;
      points.renderOrder = 2 - mirror;
      this.scene.add(points);
    }
    this.camera.position.set(0, EYE, AWAY);
    if (opts.still) this.playing = false;
  }

  start() {
    this.last = performance.now();
    this.loop(this.last);
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.geometry.dispose();
    this.painting.dispose();
    this.renderer.dispose();
  }

  setColours(from: string, to: string) {
    this.u.uWarm.value.set(from).convertLinearToSRGB();
    this.u.uCool.value.set(to).convertLinearToSRGB();
  }

  /** Put on a show. A different number of lights starts over from the water. */
  perform(script: Script, relaunch: boolean) {
    this.script = script;
    this.formations = script(this.box);
    const n = this.formations[0].at.length / 3;
    if (relaunch || n !== this.lights) this.launch(n);
    else this.go(Math.min(this.index, this.formations.length - 1));
  }

  private launch(n: number) {
    this.lights = n;
    const pad = padFormation(n, -this.u.uCentre.value.y / this.u.uScale.value);
    this.index = 0;
    this.fly(pad.at, new Float32Array(n * 4), pad.gap * 0.7, 0, true);
    this.wait = this.opts.still && !this.busy ? 0 : LIFTOFF;
    this.onScene(0);
  }

  go(index: number) {
    if (!this.formations[index]) return;
    const now = this.freeze();
    this.index = index;
    this.fly(now.at, now.colour, now.gap, index, false);
    this.onScene(index);
  }

  /** Where everyone is this instant, so a scene can be cut short without a jump. */
  private freeze() {
    const { aFrom, aTo, aFromColour, aToColour, aWhen } = this.geometry.attributes;
    const n = this.lights;
    const at = new Float32Array(n * 3);
    const colour = new Float32Array(n * 4);
    const [c, s] = [Math.cos(this.u.uAngle.value), Math.sin(this.u.uAngle.value)];
    for (let i = 0; i < n; i++) {
      const p = THREE.MathUtils.clamp(this.u.uMove.value * (1 + SPREAD) - aWhen.array[i * 2] * SPREAD, 0, 1);
      const e = THREE.MathUtils.smootherstep(p, 0, 1);
      const [x, y, z] = [aTo.array[i * 3], aTo.array[i * 3 + 1], aTo.array[i * 3 + 2]];
      const to = [c * x + s * z, y, c * z - s * x];
      for (let k = 0; k < 3; k++) at[i * 3 + k] = aFrom.array[i * 3 + k] * (1 - e) + to[k] * e;
      const from = e > 0.5 ? aToColour : aFromColour;
      for (let k = 0; k < 4; k++) colour[i * 4 + k] = from.array[i * 4 + k];
    }
    return { at, colour, gap: this.u.uMove.value > 0.5 ? this.gap.to : this.gap.from };
  }
  private gap = { from: 0.05, to: 0.05 };

  private fly(at: Float32Array, colour: Float32Array, gap: number, index: number, launch: boolean) {
    const next = pairUp(at, this.formations[index]);
    const n = this.lights;
    const when = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = at[i * 3];
      const order = launch ? Math.abs(x) : 0.5 + x * 0.5;
      when[i * 2] = THREE.MathUtils.clamp(order * 0.75 + hash(i, 9) * 0.25, 0, 1);
      when[i * 2 + 1] = hash(i, 2);
    }
    const set = (name: string, data: Float32Array, size: number) => this.geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
    set("aFrom", at, 3);
    set("aTo", next.at, 3);
    set("aFromColour", colour, 4);
    set("aToColour", next.colour ?? new Float32Array(n * 4), 4);
    set("aWhen", when, 2);
    set("position", next.at, 3);
    this.gap = { from: gap, to: next.gap };
    this.clock = 0;
    this.wait = 0;
    this.spin = this.spinTo = 0;
    if (this.opts.still && !this.busy) this.clock = FLIGHT;
  }

  /** `clear` is the band of the canvas nothing covers, as fractions of its height. */
  resize(w: number, h: number, dpr: number, clear: [number, number]) {
    this.size = { w, h, dpr };
    this.clear = clear;
    if (!this.busy) this.applySize(w, h, dpr, clear);
  }

  private applySize(w: number, h: number, dpr: number, [top, bottom]: [number, number]) {
    if (w < 2 || h < 2) return;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const tan = Math.tan((FOV * Math.PI) / 360);
    const high = 2 * AWAY * tan; // metres of view at the show
    const wide = (high * w) / h;
    this.horizon = bottom - 0.065;
    const band = (this.horizon - top) * high;
    const room = { w: Math.min(wide * 0.9, high * 1.9), h: band * 0.86 };
    const scale = Math.min(room.w / 2, room.h / 0.62);
    this.u.uScale.value = scale;
    this.u.uCentre.value.set(0, EYE + band * 0.52, 0);
    this.u.uDots.value = (h * dpr) / (2 * tan);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, -h * (this.horizon - 0.5), w, h);
    this.camera.updateProjectionMatrix();
    const s = this.lake.uniforms;
    s.uTan.value.set((tan * w) / h, tan);
    s.uHorizon.value = 1 - 2 * this.horizon;
    s.uPixel.value = (2 * tan) / (h * dpr);
    s.uGlowAt.value.set(0, (band * 0.52) / AWAY);
    s.uTop.value = Math.max(this.horizon, 1 - this.horizon) * 2 * tan * 1.05;
    this.painting.setSize(Math.ceil(w * dpr * 1.1), Math.ceil(h * dpr * (s.uTop.value / (2 * tan))));
    this.renderer.setRenderTarget(this.painting);
    this.renderer.render(this.painter, this.camera);
    this.renderer.setRenderTarget(null);
    const box = { w: 2, h: THREE.MathUtils.clamp(room.h / scale, 0.62, 1.7) };
    const changed = Math.abs(box.h - this.box.h) > 0.02;
    this.box = box;
    if (changed && this.lights && !this.busy) {
      this.formations = this.script(box);
      this.go(this.index);
    }
  }

  // ---- hands on --------------------------------------------------------

  private toWorld(x: number, y: number) {
    const tan = Math.tan((FOV * Math.PI) / 360);
    const { w, h } = this.size;
    return { x: (x / w - 0.5) * 2 * AWAY * tan * (w / h), y: EYE + (this.horizon - y / h) * 2 * AWAY * tan };
  }
  /** The lights make way for a pointer. Null when it leaves. */
  hover(at: { x: number; y: number } | null) {
    this.push = at ? 1 : 0;
    if (!at) return;
    const p = this.toWorld(at.x, at.y);
    this.u.uHand.value.x = p.x;
    this.u.uHand.value.y = p.y;
  }
  tap(x: number, y: number) {
    const p = this.toWorld(x, y);
    this.u.uRing.value.set(p.x, p.y, 0, 0);
  }
  turn(by: number) {
    this.spinTo += by;
  }

  // ---- time ------------------------------------------------------------

  private loop = (now: number) => {
    if (this.gone) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000);
    this.last = now;
    if (this.busy || !this.lights) return;
    this.step(dt);
    this.draw();
  };

  private step(real: number) {
    const dt = real * this.pace;
    this.u.uTime.value += this.opts.still && !this.busy ? 0 : dt;
    this.u.uRing.value.w += dt;
    this.spin += (this.spinTo - this.spin) * Math.min(1, dt * 7);
    const hand = this.u.uHand.value;
    hand.z = this.u.uScale.value * 0.17;
    hand.w += (this.push - hand.w) * Math.min(1, dt * 6);
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    this.clock += dt;
    if (this.clock >= SCENE_SECONDS) {
      if (this.playing && this.formations.length > 1) this.go((this.index + 1) % this.formations.length);
    }
    this.onProgress(this.index, Math.min(1, this.clock / SCENE_SECONDS));
  }

  private draw() {
    const u = this.u;
    const f = this.formations[this.index];
    const t = Math.min(1, this.clock / FLIGHT);
    u.uMove.value = t;
    u.uAngle.value = this.spin + (this.opts.still ? 0 : f.solid ? Math.sin(this.clock * 0.8 - 3.1) * 0.65 : Math.sin(this.clock * 0.55) * 0.16);
    u.uNod.value = f.solid ? 0.12 : 0;
    const scale = u.uScale.value;
    const radius = (gap: number) => Math.min(gap * 0.37, 0.021) * scale;
    u.uSizeFrom.value = radius(this.gap.from);
    u.uSizeTo.value = radius(this.gap.to);
    const up = Math.min(1, this.clock / 3) * (0.05 + 0.10 * Math.min(1, this.lights / 1_500));
    const { uWarm: a, uCool: b } = u;
    (this.lake.uniforms.uGlow.value as THREE.Color).setRGB((a.value.r + b.value.r) * up * 0.5, (a.value.g + b.value.g) * up * 0.5, (a.value.b + b.value.b) * up * 0.5);
    this.renderer.render(this.scene, this.camera);
  }

  // ---- film ------------------------------------------------------------

  /** Take over the renderer at another size, one frame at a time. */
  async film(size: number, clear: [number, number], pace: number, shoot: (take: Take) => Promise<void>) {
    const keep = { index: this.index, playing: this.playing };
    this.busy = true;
    this.playing = true;
    try {
      this.pace = pace;
      this.applySize(size, size, 1, clear);
      this.formations = this.script(this.box);
      this.u.uHand.value.w = this.push = 0;
      this.u.uRing.value.w = 99;
      await shoot({
        frame: (dt) => {
          this.step(dt);
          this.draw();
          return this.renderer.domElement;
        },
        jump: (scene) => {
          this.go(scene);
          this.clock = FLIGHT + 0.6;
        },
        launch: () => this.launch(this.lights),
        scenes: this.formations.length,
      });
    } finally {
      this.busy = false;
      this.pace = 1;
      this.playing = keep.playing;
      this.applySize(this.size.w, this.size.h, this.size.dpr, this.clear);
      this.formations = this.script(this.box);
      this.go(Math.min(keep.index, this.formations.length - 1));
      this.last = performance.now();
    }
  }
}
