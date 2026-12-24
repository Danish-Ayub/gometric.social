const NOISE = /* glsl */ `
float cell(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + 1.0), f.x), f.y);
}
float rough(vec2 p) { return soft(p) * 0.52 + soft(p * 2.1 + 7.0) * 0.27 + soft(p * 4.3 + 3.0) * 0.14 + soft(p * 8.9) * 0.07; }`;

export const skyVertex = /* glsl */ `
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

/** Dusk, two ridges and a town on the far shore. Painted once; alpha holds the stars (upper half) and open air. */
export const skyFragment = /* glsl */ `
${NOISE}
varying vec2 vAt;
uniform vec2 uTan;               // half the view, as tangents
uniform float uTop;              // height of the painted strip, as a tangent
uniform float uPixel;            // one pixel, as a tangent

vec4 sky(vec2 d) {
  float e = d.y;
  float sunk = exp(-(d.x + 0.22) * (d.x + 0.22) * 2.2);
  vec3 c = mix(vec3(0.40, 0.44, 0.46), vec3(0.98, 0.64, 0.40), sunk * 0.9);
  c = mix(c, vec3(0.62, 0.55, 0.50), smoothstep(0.02, 0.09, e) * 0.7);
  c = mix(c, vec3(0.165, 0.335, 0.420), smoothstep(0.03, 0.18, e));
  c = mix(c, vec3(0.055, 0.140, 0.235), smoothstep(0.11, 0.33, e));
  c = mix(c, vec3(0.020, 0.055, 0.115), smoothstep(0.27, 0.62, e));
  // thin cloud, lit from below the horizon
  float cloud = smoothstep(0.52, 0.80, rough(vec2(d.x * 2.4, e * 17.0 + d.x * 0.8)));
  c += cloud * mix(vec3(0.24, 0.09, 0.05), vec3(0.03, 0.05, 0.07), smoothstep(0.04, 0.22, e)) * (1.0 - smoothstep(0.16, 0.34, e));
  // stars
  vec2 g = d * 95.0;
  vec2 id = floor(g);
  float h = cell(id + 3.0);
  vec2 off = fract(g) - vec2(0.25 + 0.5 * cell(id + 11.0), 0.25 + 0.5 * cell(id + 29.0));
  float star = step(0.90, h) * (1.0 - smoothstep(0.02, 0.05 + uPixel * 95.0, length(off)));
  star *= smoothstep(0.14, 0.42, e) * (0.25 + 0.75 * cell(id + 5.0));
  // ridges
  float soften = uPixel * 1.2 + 0.0004;
  float back = 0.022 + 0.085 * rough(vec2(d.x * 2.3 + 4.0, 1.0));
  c = mix(c, mix(vec3(0.17, 0.26, 0.32), vec3(0.34, 0.28, 0.27), sunk * 0.55), 1.0 - smoothstep(-soften, soften, e - back));
  float front = 0.004 + 0.052 * rough(vec2(d.x * 3.7 + 21.0, 5.0)) + 0.0022 * cell(vec2(floor(d.x * 420.0), 2.0));
  vec3 land = mix(vec3(0.060, 0.115, 0.150), vec3(0.030, 0.066, 0.094), smoothstep(0.0, 0.03, e));
  // windows on the shore
  vec2 w = vec2(d.x * 190.0, e * 330.0);
  vec2 wid = floor(w);
  float town = smoothstep(0.50, 0.74, soft(vec2(d.x * 5.0 + 1.0, 3.0)));
  float lit = step(0.80, cell(wid + 17.0)) * town * step(wid.y, 1.0 + 3.0 * cell(vec2(wid.x, 8.0)) * town) * step(0.0, wid.y);
  float pane = 1.0 - smoothstep(0.16, 0.30 + uPixel * 190.0, length((fract(w) - 0.5) * vec2(1.0, 0.7)));
  land += lit * pane * mix(vec3(1.0, 0.66, 0.30), vec3(1.0, 0.86, 0.62), cell(wid)) * 0.9;
  float open = smoothstep(-soften, soften, e - back);                 // where there is air rather than hill
  return vec4(mix(c, land, 1.0 - smoothstep(-soften, soften, e - front)), 0.5 * open + 0.5 * star);
}

void main() { gl_FragColor = sky(vec2(vAt.x * uTan.x * 1.1, (vAt.y * 0.5 + 0.5) * uTop)); }`;

/** Every frame: the painted sky, the light the show throws into it, and the lake that mirrors both. */
export const lakeFragment = /* glsl */ `
${NOISE}
varying vec2 vAt;
uniform sampler2D uSky;
uniform vec2 uTan;
uniform float uTop;
uniform float uHorizon;          // where the horizon sits, -1..1
uniform float uTime;
uniform float uPixel;
uniform vec3 uGlow;
uniform vec2 uGlowAt;            // direction of the show, as tangents

vec3 look(vec2 d, float stars) {
  vec4 s = texture2D(uSky, vec2(d.x / (uTan.x * 1.1) * 0.5 + 0.5, d.y / uTop));
  vec2 q = (d - uGlowAt) * vec2(1.0, 1.7);
  float twinkle = 0.6 + 0.4 * sin(uTime * 1.7 + cell(floor(d * 95.0)) * 90.0);
  return s.rgb + uGlow * exp(-dot(q, q) * 9.0) * min(1.0, s.a * 2.0) + max(0.0, s.a - 0.5) * 2.0 * twinkle * stars;
}

void main() {
  vec2 d = vec2(vAt.x * uTan.x, (vAt.y - uHorizon) * uTan.y);
  vec3 c;
  if (d.y >= 0.0) c = look(d, 1.0);
  else {
    float t = 2.0 / max(-d.y, 1e-4);                    // distance over the water
    vec2 p = vec2(d.x * t, t);
    float calm = 1.0 / (1.0 + t * 0.02);
    vec2 wave = vec2(soft(p * vec2(0.55, 0.30) + vec2(uTime * 0.25, uTime * 0.5)), soft(p * vec2(1.1, 0.9) + vec2(-uTime * 0.3, uTime * 0.8))) - 0.5;
    wave += (soft(p * vec2(1.9, 3.3) - uTime * 0.9) - 0.5) * 0.5 * calm;
    vec2 r = vec2(d.x + wave.x * 0.05 * (0.3 + calm), abs(-d.y + wave.y * (0.035 + 0.10 * -d.y)) + 0.001);
    float low = clamp(-d.y * 3.2, 0.0, 1.0);
    c = look(r, 0.3) * mix(0.80, 0.44, low) + vec3(0.004, 0.014, 0.022);
    c = mix(c, vec3(0.03, 0.06, 0.08), (1.0 - smoothstep(0.0, uPixel * 2.0 + 0.0012, -d.y)) * 0.7);   // waterline
  }
  c += (cell(gl_FragCoord.xy) - 0.5) / 160.0;   // no banding
  gl_FragColor = vec4(c, 1.0);
}`;

/** Shared with the CPU (see Show.freeze): how far along its flight a light is. */
export const SPREAD = 0.5;

export const lightVertex = /* glsl */ `
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec4 aFromColour;      // brightness 0 means "use the show's colours"
attribute vec4 aToColour;
attribute vec2 aWhen;            // delay, seed
uniform float uMove;
uniform float uAngle;
uniform float uNod;
uniform vec3 uCentre;
uniform float uScale;
uniform float uSizeFrom;         // radius of a light, metres
uniform float uSizeTo;
uniform float uDots;             // pixels per metre, at 1 m
uniform float uTime;
uniform float uMirror;
uniform vec3 uWarm;
uniform vec3 uCool;
uniform vec4 uHand;              // where the pointer is, and how hard it pushes
uniform vec4 uRing;              // a tap: centre, age
varying vec3 vColour;
varying float vBig;

vec3 paint(vec4 own, vec3 p) {
  float t = clamp(0.5 - p.y * 1.7 + p.x * 0.22, 0.0, 1.0);
  float sweep = pow(0.5 + 0.5 * sin(p.x * 2.6 - uTime * 1.5 + p.y), 6.0);
  vec3 ours = mix(uWarm, uCool, smoothstep(0.0, 1.0, t)) * (0.80 + 0.40 * sweep);
  return own.a > 0.0 ? own.rgb * own.a * 1.12 : ours;
}

void main() {
  float seed = aWhen.y;
  float p = clamp(uMove * ${(1 + SPREAD).toFixed(2)} - aWhen.x * ${SPREAD.toFixed(2)}, 0.0, 1.0);
  float e = p * p * p * (p * (p * 6.0 - 15.0) + 10.0);
  float c = cos(uAngle), s = sin(uAngle);
  vec3 to = vec3(c * aTo.x + s * aTo.z, aTo.y, c * aTo.z - s * aTo.x);
  to.yz = vec2(to.y * cos(uNod) - to.z * sin(uNod), to.z * cos(uNod) + to.y * sin(uNod));
  vec3 at = mix(aFrom, to, e);
  float air = sin(e * 3.14159);
  at += air * vec3(sin(seed * 51.0) * 0.07, sin(seed * 83.0) * 0.06, sin(seed * 117.0) * 0.42);

  vec3 w = uCentre + at * uScale;
  w += vec3(sin(uTime * 1.3 + seed * 60.0), cos(uTime * 1.1 + seed * 47.0), 0.0) * 0.035;   // nobody hovers perfectly still
  vec2 away = w.xy - uHand.xy;
  float near = exp(-dot(away, away) / (uHand.z * uHand.z));
  w += vec3(normalize(away + 1e-4) * near * uHand.w * uHand.z * 0.75, near * uHand.w * uHand.z * 0.6);
  vec2 out_ = w.xy - uRing.xy;
  float r = length(out_);
  float front = r - uRing.w * uScale * 1.5;
  float hit = exp(-front * front / (uScale * uScale * 0.02)) * exp(-uRing.w * 1.6);
  w += vec3(out_ / max(r, 0.01), 0.8) * hit * uScale * 0.13;
  w.y = max(w.y, 0.06);

  float size = mix(uSizeFrom, uSizeTo, e);
  vColour = mix(paint(aFromColour, aFrom), paint(aToColour, aTo), e) * (1.0 + 0.35 * air + hit * 1.5);
  if (uMirror > 0.5) w.y *= -0.5;                         // foreshortened, so it lands on the water you can see
  vec4 mv = viewMatrix * vec4(w, 1.0);
  float px = uDots * size / -mv.z;
  vBig = smoothstep(0.9, 3.0, px);
  vColour *= mix(0.75, 1.0, smoothstep(0.4, 1.0, px));
  gl_Position = projectionMatrix * mv;
  if (uMirror > 0.5) {
    float deep = -w.y;
    gl_Position.x += sin(deep * 2.3 + uTime * 2.1 + seed * 3.0) * 0.0035 * min(deep, 9.0) * gl_Position.w * projectionMatrix[0][0] * 0.4;
    vColour *= 0.42 * (0.35 + 0.65 * smoothstep(-0.5, 0.7, sin(deep * 5.0 - uTime * 2.4 + w.x * 0.7))) * exp(-deep * 0.035);
    px = min(px * 1.5, 5.0 * uDots / 1400.0);
  }
  gl_PointSize = max(px, 0.95) * 7.0;
}`;

export const lightFragment = /* glsl */ `
uniform float uMirror;
varying vec3 vColour;
varying float vBig;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 7.0;
  if (uMirror > 0.5) { q.x *= 2.6; if (abs(q.x) > 3.0) discard; }
  float d = length(q);
  float body = 1.0 - smoothstep(0.55, 1.15, d);
  float halo = exp(-d * d * 0.55) * 0.22 + max(0.0, 1.0 - d * 0.286) * 0.05;
  vec3 c = vColour * (body + halo) + vec3(1.0, 0.97, 0.9) * dot(vColour, vec3(0.33)) * (1.0 - smoothstep(0.0, 0.8, d)) * 0.22 * vBig * (1.0 - uMirror);
  gl_FragColor = vec4(c, body * (1.0 - uMirror) * 0.9);   // solid in the middle, pure glow around it
}`;
