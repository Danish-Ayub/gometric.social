import { FAN, FRONT_ROW } from "./crowd.ts";
import { HAIRS, INK, RED, SHIRTS, SKINS, SKY, TAPE, TAPE_DARK, TROUSERS } from "./palette.ts";

const vec3 = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => (v / 255).toFixed(4);
  return `vec3(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
};
const pick = (name: string, colors: string[]) =>
  `vec3 ${name}(float h) { int i = int(h * ${colors.length}.0);\n${colors
    .map((c, i) => `if (i == ${i}) return ${vec3(c)};`)
    .join("\n")}\nreturn ${vec3(colors[0])}; }`;

const COMMON = /* glsl */ `
precision highp float;
#define FAN ${FAN.toFixed(6)}
#define FRONT ${FRONT_ROW.toFixed(1)}
const vec2 SUN = vec2(0.95, -0.42);   // how far a 1 m tall thing throws its shadow
const vec3 TAPE = ${vec3(TAPE)};
const vec3 SHADE = ${vec3(TAPE_DARK)};
const vec3 SKY = ${vec3(SKY)};
const vec3 INK = ${vec3(INK)};
const vec3 RED = ${vec3(RED)};
uniform float uFog;
vec3 fogged(vec3 c, float d) { return mix(c, SKY, 1.0 - exp(-pow(d / uFog, 1.6))); }
float rnd(float s, float k) { return fract(sin(s * 91.345 + k * 47.853) * 43758.5453); }
`;

const COLORS = [pick("shirt", SHIRTS), pick("trouser", TROUSERS), pick("skin", SKINS), pick("hair", HAIRS)].join("\n");

const CROWD_MOTION = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uCheer;
float popIn(float id) { return clamp((uReveal - id) / max(1.0, uReveal * 0.03), 0.0, 1.0); }
float hop(float seed) {
  float speed = 7.0 + rnd(seed, 3.0) * 3.0;
  return abs(sin(uTime * speed + seed * 60.0)) * (0.10 + 0.28 * rnd(seed, 4.0)) * uCheer;
}
`;

/** Full 3D people: the ones close enough to have arms. */
export const personVertex = /* glsl */ `
${COMMON}
${COLORS}
${CROWD_MOTION}
attribute float part;            // 0 trousers, 1 shirt, 2 skin, 3 hair, 4/5 arms, 6 ink
attribute vec4 place;            // x, z, seed, index
uniform float uShadow;
uniform float uYou;
uniform float uLift;             // floor height, for whoever is on stage
uniform float uBow;
uniform float uSolo;             // 1 when you're in shot, 0 when we're looking over your head
varying vec3 vColor;
varying vec3 vNormal2;
varying float vDist;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

void main() {
  float seed = place.z;
  vec3 p = position;
  vec3 n = normal;
  bool prop = part > 5.5;

  if (!prop) {
    bool arm = part > 3.5;
    if (arm) {
      float side = part < 4.5 ? -1.0 : 1.0;
      float waver = step(0.86, rnd(seed, 7.0)) * step(0.0, side) * (1.0 - uYou);
      float up = max(waver, uCheer * step(0.18, rnd(seed, 8.0)) * (1.0 - uYou));
      up = max(up, uYou * uSolo * uCheer * (1.0 - uBow));
      float a = up * (2.75 + 0.25 * sin(uTime * 8.0 + seed * 40.0));
      vec3 pivot = vec3(side * 0.225, 1.36, 0.0);
      p -= pivot;
      p.yz = rot(-a) * p.yz;
      n.yz = rot(-a) * n.yz;
      float splay = side * up * (0.22 + 0.18 * sin(uTime * 6.0 + seed * 25.0));
      p.xy = rot(-splay) * p.xy;
      p += pivot;
    }
    if (p.y > 0.8 && uYou > 0.5) {
      float b = uBow * 1.15;
      p.y -= 0.8; p.yz = rot(-b) * p.yz; n.yz = rot(-b) * n.yz; p.y += 0.8;
    }
    float tall = uYou > 0.5 ? 1.05 : 0.9 + 0.2 * rnd(seed, 1.0);
    p *= tall;
    p.x += sin(uTime * (0.8 + seed) + seed * 50.0) * 0.025 * p.y;
    if (uYou < 0.5) { p.y += hop(seed); p *= popIn(place.w); }
    p.y += uLift;
  }

  // face the stage
  float yaw = uYou > 0.5 ? 3.14159265 : atan(-place.x, -place.y) + (rnd(seed, 2.0) - 0.5) * 0.35;
  if (prop) yaw = 0.0;
  float c = cos(yaw), s = sin(yaw);
  p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z);
  n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
  p.xz += place.xy;

  if (uShadow > 0.5) { p.xz += SUN * p.y; p.y = 0.0; }

  float t = part;
  vColor = t < 0.5 ? trouser(rnd(seed, 11.0)) : t < 1.5 || abs(t - 4.0) < 0.1 || abs(t - 5.0) < 0.1 ? shirt(rnd(seed, 12.0))
         : t < 2.5 || (t > 3.5 && t < 5.5) ? skin(rnd(seed, 13.0)) : t < 3.5 ? hair(rnd(seed, 14.0)) : INK;
  if (uYou > 0.5 && (abs(t - 1.0) < 0.1 || abs(t - 4.0) < 0.1 || abs(t - 5.0) < 0.1)) vColor = RED;
  vNormal2 = n;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

export const personFragment = /* glsl */ `
${COMMON}
uniform float uShadow;
varying vec3 vColor;
varying vec3 vNormal2;
varying float vDist;
void main() {
  if (uShadow > 0.5) { gl_FragColor = vec4(fogged(SHADE, vDist), 1.0); return; }
  vec3 n = normalize(vNormal2);
  float key = max(dot(n, normalize(vec3(-0.95, 1.1, 0.42))), 0.0);
  float bounce = max(-n.y, 0.0);
  vec3 c = vColor * (0.62 + 0.5 * key) + TAPE * (0.05 + 0.12 * bounce);
  gl_FragColor = vec4(fogged(c, vDist), 1.0);
}`;

/** Everyone further back: a flat cut-out that foreshortens as the camera climbs. */
export const cutoutVertex = /* glsl */ `
${COMMON}
${COLORS}
${CROWD_MOTION}
attribute vec4 place;
uniform float uShadow;
uniform float uPixel;            // metres per pixel at 1 m distance
varying vec2 vQ;
varying float vCosE;
varying float vDist;
varying float vSmall;
varying vec3 vShirt;
varying vec3 vTrouser;
varying vec3 vHead;
void main() {
  float seed = place.z;
  float grow = popIn(place.w);
  float tall = (0.9 + 0.2 * rnd(seed, 1.0)) * grow;
  vec3 base = vec3(place.x, 0.0, place.y);
  vec3 toCam = cameraPosition - base;
  float d = length(toCam);
  float sinE = clamp(toCam.y / d, 0.0, 1.0);
  float cosE = sqrt(1.0 - sinE * sinE);
  float px = d * uPixel;
  vec3 world;
  if (uShadow > 0.5) {
    vec2 along = normalize(SUN);
    vec2 across = vec2(-along.y, along.x);
    float w = max(0.2, px * 0.5) * grow;
    vec2 g = place.xy + SUN * 1.62 * tall * (position.y + 0.5) + across * position.x * 2.0 * w;
    world = vec3(g.x, 0.0, g.y);
    vQ = position.xy;
  } else {
    vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
    vec3 up = normalize(cross(toCam / d, right));
    float h = 1.72 * cosE + 0.34 * sinE;
    float w = max(0.3 * grow, px * 0.6);
    float half_ = max(0.5 * h * tall + 0.1 * grow, px * 0.6);
    vec3 mid = base + vec3(0.0, hop(seed) + 0.86 * tall, 0.0);
    vec2 q = vec2(position.x * 2.0 * w, position.y * 2.0 * half_);
    world = mid + right * q.x + up * q.y;
    vQ = vec2(q.x, q.y) / max(tall, 0.01);
  }
  vCosE = cosE;
  vSmall = smoothstep(0.10, 0.35, px);
  vShirt = shirt(rnd(seed, 12.0));
  vTrouser = trouser(rnd(seed, 11.0));
  // faces look at the stage; from behind or above you mostly see hair
  float front = dot(normalize(toCam.xz + 1e-5), normalize(-place.xy));
  vHead = mix(hair(rnd(seed, 14.0)), skin(rnd(seed, 13.0)), step(0.1, front) * step(sinE, 0.75));
  vDist = d;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

export const cutoutFragment = /* glsl */ `
${COMMON}
uniform float uShadow;
varying vec2 vQ;
varying float vCosE;
varying float vDist;
varying float vSmall;
varying vec3 vShirt;
varying vec3 vTrouser;
varying vec3 vHead;
float capsule(vec2 p, float a, float b, float r) { p.y -= clamp(p.y, a, b); return length(p) - r; }
void main() {
  if (uShadow > 0.5) {
    if (abs(vQ.x) > 0.5 * (1.0 - pow(abs(vQ.y) * 2.0, 6.0))) discard;
    gl_FragColor = vec4(fogged(SHADE, vDist), 1.0);
    return;
  }
  float head = length(vQ - vec2(0.0, 0.72 * vCosE + 0.02)) - 0.135;
  float torso = capsule(vQ, -0.02 * vCosE, 0.42 * vCosE, 0.21);
  float legs = capsule(vQ, -0.76 * vCosE, 0.0, 0.13);
  vec3 c;
  if (head < 0.0) c = vHead;
  else if (torso < 0.0) c = vShirt * (vQ.x < 0.02 ? 1.0 : 0.84);
  else if (legs < 0.0) c = vTrouser;
  else if (vSmall > 0.5) c = vShirt;
  else discard;
  gl_FragColor = vec4(fogged(c, vDist), 1.0);
}`;

/**
 * Sky, ground, painted grid, tape measure, and (past the cut-outs) the rest of
 * the crowd, in one full-screen pass. Ray-casting the ground keeps it exact
 * from 1 m to 70 km.
 */
export const groundVertex = /* glsl */ `
varying vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

export const groundFragment = /* glsl */ `
${COMMON}
${COLORS}
uniform mat4 uInvView;
uniform mat4 uInvProj;
uniform vec3 uEye;
uniform float uPixel;
uniform float uInner;            // where the shader takes over from the cut-outs
uniform float uDepth;            // back of the crowd
uniform float uMajor;            // metres between numbered marks
varying vec2 vNdc;

float line(float v, float step_, float halfWidth, float px) {
  float d = abs(fract(v / step_ + 0.5) - 0.5) * step_;
  float w = clamp(halfWidth, px * 0.5, px * 1.3);
  return (1.0 - smoothstep(w - px * 0.5, w + px * 0.5, d)) * min(1.0, halfWidth / (px * 0.5) + 0.25)
       * (1.0 - smoothstep(0.12, 0.4, px / step_));
}
float grid(vec2 p, float s, float hw, vec2 px) { return max(line(p.x, s, hw, px.x), line(p.y, s, hw, px.y)); }
float cell(vec2 p, float k) { p = fract(p * vec2(0.1031, 0.1030) + k * 0.071); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cell(i, 1.), cell(i + vec2(1, 0), 1.), f.x), mix(cell(i + vec2(0, 1), 1.), cell(i + 1.0, 1.), f.x), f.y);
}

void main() {
  vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(mat3(uInvView) * (v.xyz / v.w));
  if (dir.y > -1e-5) { gl_FragColor = vec4(SKY, 1.0); return; }
  float t = -uEye.y / dir.y;
  vec2 p = uEye.xz + dir.xz * t;
  float px = t * uPixel;                       // footprint across the view
  float pl = px / max(-dir.y, 0.02);           // footprint along it
  float foot = mix(px, pl, 0.6);

  vec2 h_ = normalize(abs(dir.xz) + 1e-6);
  vec2 axis = vec2(h_.x * pl + h_.y * px, h_.y * pl + h_.x * px);   // footprint per world axis

  vec3 c = TAPE;
  float g = 0.20 * grid(p, 1.0, 0.012, axis) + 0.30 * grid(p, 10.0, 0.05, axis)
          + 0.32 * grid(p, 100.0, 0.5, axis) + 0.34 * grid(p, 1000.0, 5.0, axis) + 0.34 * grid(p, 10000.0, 50.0, axis);
  c = mix(c, SHADE, min(g * 1.6, 0.75));

  float r = length(p);
  float a = atan(p.x, -p.y);

  if (abs(a) < FAN * 0.5 && r > uInner && r < uDepth) {
    vec2 q = p / 0.7071;
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5 - (vec2(cell(id, 2.0), cell(id, 3.0)) - 0.5) * 0.4;
    float h = cell(id, 5.0);
    vec3 who = shirt(h);
    float body = 1.0 - smoothstep(0.24, 0.34, length(f));
    float shade = 1.0 - smoothstep(0.2, 0.5, abs(f.y + f.x * 0.44) + max(0.0, -f.x));
    vec3 near = mix(mix(TAPE, SHADE, shade), who, body);
    near = mix(near, hair(cell(id, 6.0)), 1.0 - smoothstep(0.12, 0.18, length(f)));
    float patch_ = soft(p / 9.0) * 0.5 + soft(p / 60.0) * 0.3 + soft(p / 700.0) * 0.2;
    vec3 far = mix(vec3(0.33, 0.30, 0.25), vec3(0.62, 0.54, 0.36), patch_);
    float fleck = cell(floor(p / max(foot * 1.5, 0.7)), 9.0);
    far = mix(far * (0.82 + 0.3 * fleck), shirt(fract(fleck * 7.31)), 0.26);
    c = mix(near, far, smoothstep(0.12, 0.45, foot));
  }

  // tape measure along the right-hand edge of the crowd
  vec2 e = vec2(sin(FAN * 0.5), -cos(FAN * 0.5));
  float u = dot(p, e);
  float w = dot(p, vec2(-e.y, e.x)) - uMajor * 0.06 - 0.5;
  float end = uDepth;
  float unit = uMajor / 10.0;
  if (u > -px && u < end + px && w > -px) {
    float hw = uMajor * 0.006;
    float mark = 0.0;
    float major = (1.0 - smoothstep(hw, hw + px, abs(fract(u / uMajor + 0.5) - 0.5) * uMajor)) * step(w, uMajor * 0.30);
    float mid = (1.0 - smoothstep(hw, hw + px, abs(fract(u / uMajor) - 0.5) * uMajor)) * step(w, uMajor * 0.20);
    float minor = (1.0 - smoothstep(hw * 0.7, hw * 0.7 + px, abs(fract(u / unit + 0.5) - 0.5) * unit)) * step(w, uMajor * 0.12);
    mark = max(max(major, mid), minor);
    float spine = 1.0 - smoothstep(hw, hw + px, abs(w));
    c = mix(c, INK, max(mark, spine));
  }
  // red line: the back row
  float hr = max(uMajor * 0.010, px * 0.8);
  float back = 1.0 - smoothstep(hr, hr + px, abs(u - end));
  if (w > -px && w < uMajor * 0.55) c = mix(c, RED, back);

  gl_FragColor = vec4(fogged(c, t), 1.0);
}`;

