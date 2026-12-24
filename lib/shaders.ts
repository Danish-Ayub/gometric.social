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
uniform vec2 uSun;               // compass direction of the glow on the horizon
uniform vec4 uBack;              // standing at the back: cos and sin of our bearing, crowd depth (0 = no), patch radius
vec3 sky(vec3 dir) {
  float up = clamp(dir.y, 0.0, 1.0);
  float toward = max(dot(normalize(dir.xz + 1e-6), uSun), 0.0);
  float glow = pow(toward, 5.0) * exp(-up * 3.4);
  vec3 c = mix(SKY, vec3(1.0, 0.79, 0.13), smoothstep(0.02, 0.75, up));
  return mix(c, vec3(1.0, 0.955, 0.74), glow * 0.85);
}
vec3 fogged(vec3 c, float d) { return mix(c, SKY, 1.0 - exp(-pow(d / uFog, 1.6))); }
float rnd(float s, float k) { return fract(sin(s * 91.345 + k * 47.853) * 43758.5453); }
`;

const COLORS = [pick("shirt", SHIRTS), pick("trouser", TROUSERS), pick("skin", SKINS), pick("hair", HAIRS)].join("\n");

const CROWD_MOTION = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uCheer;
/** Places are measured from the stage, or in from the back row when that is where we're standing. */
vec2 spot(vec2 p) {
  if (uBack.z <= 0.0) return p;
  float r = uBack.z - p.y;
  float h = p.x / uBack.z;
  float s = sin(h * 0.5);
  vec2 q = vec2(r * sin(h), -r + 2.0 * r * s * s);
  return vec2(uBack.x * q.x - uBack.y * q.y, uBack.y * q.x + uBack.x * q.y);
}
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
attribute float part;            // see personParts()
attribute vec4 place;            // x, z, seed, index
uniform float uShadow;
uniform float uYou;
uniform float uLift;             // floor height, for whoever is on stage
uniform float uBow;
uniform float uSolo;             // 1 when you're in shot, 0 when we're looking over your head
varying vec3 vColor;
varying vec3 vNormal2;
varying float vDist;
varying vec3 vBody;              // where on the body, before any posing
varying vec3 vHair;
varying vec3 vLook;              // is a face, shirt pattern, glasses or beard

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

void main() {
  float seed = place.z;
  vec3 p = position;
  vec3 n = normal;
  float style = uYou > 0.5 ? 0.5 : rnd(seed, 21.0);
  bool isHair = part > 2.5 && part < 3.5;
  bool cap = style > 0.08 && style < 0.2;
  if (isHair && style > 0.5 && style < 0.6) p = vec3(0.0, 1.62, -0.01) + (p - vec3(0.0, 1.62, -0.01)) * 1.3;   // afro
  if (isHair && style < 0.08) p = mix(vec3(0.0, 1.58, 0.0), p, 0.6);                    // bald
  if (isHair && style > 0.66 && p.y < 1.63 && p.z < 0.05) p.y -= 0.12 + 0.16 * rnd(seed, 22.0); // long
  bool waves = rnd(seed, 7.0) > 0.86 && uYou < 0.5;
  bool worn = part < 5.3 || part > 10.5 || (part > 7.5 && part < 8.5)                    // shoes and neck: everyone
           || (part < 5.5 && waves && rnd(seed, 25.0) < 0.55)                            // phone
           || (part > 8.5 && part < 9.5 && style > 0.6 && style < 0.72)                   // bun
           || (part > 9.5 && part < 10.5 && cap);                                         // peak
  if (!worn) p = vec3(0.0, 1.5, 0.0);
  vBody = position;
  vLook = vec3(part > 1.5 && part < 2.5 ? 1.0 : 0.0, part > 0.5 && part < 1.5 && uYou < 0.5 ? rnd(seed, 23.0) : 0.5, rnd(seed, 26.0));

  {
    bool arm = part > 3.5 && part < 5.5;
    if (arm) {
      float side = part < 4.5 ? -1.0 : 1.0;
      float waver = (waves ? 1.0 : 0.0) * step(0.0, side);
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
  vec2 at = uYou > 0.5 ? place.xy : spot(place.xy);
  float yaw = uYou > 0.5 ? 3.14159265 : atan(-at.x, -at.y) + (rnd(seed, 2.0) - 0.5) * 0.35;
  float c = cos(yaw), s = sin(yaw);
  p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z);
  n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
  p.xz += at;

  if (uShadow > 0.5) { p.xz += SUN * p.y; p.y = 0.0; }

  float t = part;
  vHair = hair(rnd(seed, 14.0));
  if (t > 5.3 && t < 5.5) vColor = INK;
  else if (t > 7.5 && t < 8.5) vColor = mix(INK, vec3(0.96, 0.94, 0.88), step(0.55, rnd(seed, 27.0)));
  else if (t > 8.5 && t < 9.5) vColor = vHair;
  else if (t > 9.5 && t < 10.5) vColor = shirt(rnd(seed, 24.0)) * 0.86;
  else if (t > 10.5) vColor = skin(rnd(seed, 13.0)) * 0.86;
  else vColor = t < 0.5 ? trouser(rnd(seed, 11.0)) : t < 1.5 || abs(t - 4.0) < 0.1 || abs(t - 5.0) < 0.1 ? shirt(rnd(seed, 12.0))
         : t < 2.5 || (t > 3.5 && t < 5.5) ? skin(rnd(seed, 13.0)) : t < 3.5 ? (cap ? shirt(rnd(seed, 24.0)) : vHair) : INK;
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
varying vec3 vBody;
varying vec3 vHair;
varying vec3 vLook;
uniform float uCheer;
void main() {
  if (uShadow > 0.5) { gl_FragColor = vec4(fogged(SHADE, vDist), 1.0); return; }
  vec3 n = normalize(vNormal2);
  float key = max(dot(n, normalize(vec3(-0.95, 1.1, 0.42))), 0.0);
  float bounce = max(-n.y, 0.0);
  vec3 base = vColor;
  vec3 other = mix(vec3(1.0, 0.99, 0.96), INK, step(1.8, dot(base, vec3(1.0))));
  float pattern = vLook.y;
  if (pattern > 0.84 && fract(vBody.y * 7.5) > 0.55) base = other;                                  // stripes
  if (pattern < 0.14 && vBody.z > 0.0 && abs(vBody.x) < 0.02 + 0.07 * smoothstep(0.95, 1.42, vBody.y)) base = other; // open jacket
  if (pattern > 0.14 && pattern < 0.25 && vBody.y > 1.14 && vBody.y < 1.26) base = other;           // chest band
  if (vLook.x > 0.5 && vBody.z > 0.015) {
    vec2 f = vBody.xy - vec2(0.0, 1.587);
    float w = max(fwidth(f.x), fwidth(f.y)) * 0.8 + 1e-5;
    vec2 e = vec2(abs(f.x) - 0.045, f.y);
    base = mix(base, base * vec3(1.05, 0.72, 0.68), 0.55 * (1.0 - smoothstep(0.008, 0.026, length(e - vec2(0.026, -0.036)))));
    bool beard = vLook.z > 0.86;
    if (beard) base = mix(base, vHair, 1.0 - smoothstep(-w, w, f.y + 0.03 - abs(f.x) * 0.42));
    vec2 m = f - vec2(0.0, -0.034);
    vec3 lips = beard ? vec3(0.93, 0.72, 0.6) : INK;
    float below = 1.0 - smoothstep(-w, w, m.y + 0.012);
    float grin = max(1.0 - smoothstep(-w, w, abs(length(m) - 0.036) - 0.0045), uCheer * (1.0 - smoothstep(-w, w, length(m) - 0.038)));
    base = mix(base, lips, grin * below);
    base = mix(base, INK, 1.0 - smoothstep(-w, w, length(e * vec2(1.0, 0.72)) - 0.0145));             // eyes
    if (vLook.z < 0.16) {                                                                             // glasses
      float rim = min(abs(length(e) - 0.031) - 0.0045, max(abs(f.y) - 0.004, abs(f.x) - 0.016));
      base = mix(base, INK, 1.0 - smoothstep(-w, w, rim));
    }
  }
  float rim = pow(1.0 - abs(n.z), 3.0) * max(n.y + 0.35, 0.0);
  vec3 c = base * (0.60 + 0.54 * key) + TAPE * (0.04 + 0.12 * bounce) + vec3(1.0, 0.9, 0.6) * rim * 0.12;
  c *= mix(0.62, 1.0, smoothstep(0.1, 1.25, vBody.y));   // bodies shade each other's legs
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
  vec2 at = spot(place.xy);
  vec3 base = vec3(at.x, 0.0, at.y);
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
    vec2 g = at + SUN * 1.62 * tall * (position.y + 0.5) + across * position.x * 2.0 * w;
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
  float front = dot(normalize(toCam.xz + 1e-5), normalize(-at));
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
  if (dir.y > -1e-5) { gl_FragColor = vec4(sky(dir), 1.0); return; }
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

  if (abs(a) < FAN * 0.5 && r > uInner && r < uDepth && (uBack.z <= 0.0 || distance(p, vec2(uBack.y, -uBack.x) * uBack.z) > uBack.w)) {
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

  vec3 haze = sky(vec3(dir.x, 0.0, dir.z));
  gl_FragColor = vec4(mix(c, haze, 1.0 - exp(-pow(t / uFog, 1.6))), 1.0);
}`;


/** The number, as a sign behind the crowd: one texture stacked into a solid. */
export const signVertex = /* glsl */ `
${COMMON}
attribute float layer;
uniform vec4 uBox;               // width, height, z, thickness
uniform float uPull;            // brings far-away signs nearer without changing how they look, so depth stays precise
uniform float uRaise;            // clear of the heads in front
uniform float uShadow;
varying vec2 vUv;
varying float vLayer;
varying float vDist;
void main() {
  vUv = uv;
  vLayer = layer;
  vec3 p = vec3(position.x * uBox.x, (position.y + 0.5) * uBox.y + uRaise, uBox.z - layer * uBox.w);
  if (uShadow > 0.5) { p.xz += SUN * p.y; p.y = 0.0; }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz);
  mv.xyz *= uPull;
  gl_Position = projectionMatrix * mv;
}`;
export const signFragment = /* glsl */ `
${COMMON}
uniform sampler2D uText;
uniform float uShadow;
varying vec2 vUv;
varying float vLayer;
varying float vDist;
void main() {
  float a = texture2D(uText, vUv).a;
  if (uShadow > 0.5) { if (a < 0.5) discard; gl_FragColor = vec4(fogged(SHADE, vDist), 1.0); return; }
  float w = fwidth(a);
  a = clamp((a - 0.5) / max(w, 1e-4) + 0.5, 0.0, 1.0);
  if (a < 0.02) discard;
  // the edge is chiselled: green holds the distance in from the outline
  vec2 e = 1.5 / vec2(textureSize(uText, 0));
  vec2 slope = vec2(texture2D(uText, vUv - vec2(e.x, 0.0)).g - texture2D(uText, vUv + vec2(e.x, 0.0)).g,
                    texture2D(uText, vUv - vec2(0.0, e.y)).g - texture2D(uText, vUv + vec2(0.0, e.y)).g);
  float lit = dot(slope, normalize(vec2(-0.6, 0.8)));
  vec3 face = RED * (0.92 + 0.12 * vUv.y) * (1.0 + 1.5 * min(lit, 0.0)) + vec3(1.0, 0.62, 0.42) * max(lit, 0.0) * 1.1;
  vec3 side = vec3(0.50, 0.05, 0.04) * (1.0 - 0.35 * vLayer);
  gl_FragColor = vec4(fogged(vLayer < 0.001 ? face : side, vDist * 0.5), a);
}`;

/** Confetti for whoever just took a bow. */
export const confettiVertex = /* glsl */ `
${COMMON}
${COLORS}
attribute vec4 place;            // four random numbers
uniform vec4 uDrop;              // spread, height, piece size, seconds since the bow
uniform float uTime;
varying vec3 vColor;
void main() {
  float t = uDrop.w - place.w * 1.6;
  float fall = t * (0.20 + 0.16 * place.z);
  float live = step(0.0, t) * step(fall, 1.0);
  vec3 c = vec3((place.x - 0.5) * uDrop.x, uDrop.y * (1.0 - fall), -7.0 - place.y * uDrop.x * 0.75);
  c.xz += vec2(sin(uTime * 1.7 + place.z * 40.0), cos(uTime * 1.3 + place.x * 40.0)) * uDrop.z * 2.5;
  bool ribbon = place.w < 0.2;
  float a = uTime * (3.0 + 5.0 * place.z) + place.x * 30.0;
  float curl = position.x * 13.0 + uTime * 4.0;
  vec3 q = (ribbon ? vec3(position.x * 3.6, position.y + sin(curl) * 0.55, cos(curl) * 0.55) : vec3(position.x, position.y * cos(a), position.y * sin(a))) * uDrop.z * live;
  q.xz = mat2(cos(a * 0.4), sin(a * 0.4), -sin(a * 0.4), cos(a * 0.4)) * q.xz;
  vColor = place.y < 0.3 ? RED : place.y < 0.6 ? vec3(1.0, 0.99, 0.96) : shirt(place.z);
  vColor *= 0.8 + 0.2 * abs(cos(ribbon ? curl : a));
  gl_Position = projectionMatrix * viewMatrix * vec4(c + q, 1.0);
}`;
export const confettiFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main() { gl_FragColor = vec4(vColor, 1.0); }`;

/** Posts and rails holding the sign up. */
export const frameVertex = /* glsl */ `
${COMMON}
attribute vec4 beam;             // x, y, width (-1: a post, -2: its footing); in sign units
uniform vec4 uBox;
uniform float uPull;            // brings far-away signs nearer without changing how they look, so depth stays precise
uniform float uRaise;
uniform float uShadow;
varying vec3 vColor;
varying float vDist;
void main() {
  float thin = max(uBox.y * 0.035, 0.07);
  float top = uRaise + uBox.y * 0.82;
  bool post = beam.z < 0.0;
  vec3 size = post ? vec3(thin, top, thin) : vec3(beam.z * uBox.x, thin, thin);
  vec3 mid = post ? vec3(beam.x * uBox.x, top * 0.5, 0.0) : vec3(0.0, uRaise + beam.y * uBox.y, 0.0);
  if (beam.z < -1.5) { size = thin * vec3(4.5, 2.4, 7.0); mid = vec3(beam.x * uBox.x, thin * 1.2, 0.0); }
  vec3 p = mid + position * size + vec3(0.0, 0.0, uBox.z - uBox.w - thin * (post ? 1.5 : 0.5));
  if (uShadow > 0.5) { p.xz += SUN * p.y; p.y = 0.0; }
  vColor = INK * (1.0 + 1.6 * max(normal.y, 0.0) + 0.9 * max(-normal.x, 0.0));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz) * 0.6;
  mv.xyz *= uPull;
  gl_Position = projectionMatrix * mv;
}`;
export const frameFragment = /* glsl */ `
${COMMON}
uniform float uShadow;
varying vec3 vColor;
varying float vDist;
void main() { gl_FragColor = vec4(fogged(uShadow > 0.5 ? SHADE : vColor, vDist), 1.0); }`;

/** Solid things at real size: the stage, and whatever stands beside the crowd for scale. */
export const modelVertex = /* glsl */ `
${COMMON}
attribute vec3 tint;
uniform vec4 uAt;                // x, z, turn, how much of it has popped up
uniform float uShadow;
varying vec3 vColor;
varying vec3 vNormal2;
varying float vDist;
void main() {
  float c = cos(uAt.z), s = sin(uAt.z);
  mat2 turn = mat2(c, -s, s, c);
  vec3 p = position * uAt.w;
  p.xz = turn * p.xz + uAt.xy;
  vNormal2 = vec3(0.0, normal.y, 0.0);
  vNormal2.xz = turn * normal.xz;
  if (uShadow > 0.5) { p.xz += SUN * p.y; p.y = 0.0; }
  vColor = tint;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
export const modelFragment = /* glsl */ `
${COMMON}
uniform float uShadow;
varying vec3 vColor;
varying vec3 vNormal2;
varying float vDist;
void main() {
  if (uShadow > 0.5) { gl_FragColor = vec4(mix(SHADE / TAPE, vec3(1.0), 1.0 - exp(-pow(vDist / uFog, 1.6))), 1.0); return; }
  vec3 n = normalize(vNormal2) * (gl_FrontFacing ? 1.0 : -1.0);
  float key = max(dot(n, normalize(vec3(-0.75, 1.1, 0.75))), 0.0);
  vec3 c = vColor * (0.56 + 0.56 * key) + TAPE * (0.03 + 0.12 * max(-n.y, 0.0));
  gl_FragColor = vec4(fogged(c, vDist * 0.8), 1.0);
}`;
