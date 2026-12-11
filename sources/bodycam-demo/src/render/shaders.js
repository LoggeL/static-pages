// Shader der Bodycam-Bildkette. Alle Pässe arbeiten auf einem Vollbild-Dreieck.
export const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Welt mit Rotations-Bewegungsunschärfe + Waffe darüber (premultiplied).
export const COMPOSITE = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tWorld, tViewmodel;
uniform float uForeground;
uniform mat3 uDeltaRot;      // aktuelle Blickrichtung -> vorige
uniform vec2 uTan;           // tan(halber Bildwinkel) x/y
uniform float uShutter;      // Belichtungszeit / Frame-Zeit
uniform float uMaxBlur;      // in UV
uniform int uSamples;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = vec3(ndc * uTan, -1.0);
  vec3 prev = uDeltaRot * dir;
  vec2 prevNdc = prev.xy / (-prev.z) / uTan;
  vec2 vel = (ndc - prevNdc) * 0.5 * uShutter;
  float len = length(vel);
  if (len > uMaxBlur) vel *= uMaxBlur / len;
  vec3 col;
  if (len < 0.0006) {
    col = texture2D(tWorld, vUv).rgb;
  } else {
    col = vec3(0.0);
    float j = hash(gl_FragCoord.xy) - 0.5;
    for (int i = 0; i < 16; i++) {
      if (i >= uSamples) break;
      float t = (float(i) + 0.5 + j) / float(uSamples) - 0.5;
      col += texture2D(tWorld, vUv - vel * t).rgb;
    }
    col /= float(uSamples);
  }
  vec4 vm = texture2D(tViewmodel, vUv) * uForeground;
  gl_FragColor = vec4(col * (1.0 - vm.a) + vm.rgb, 1.0);
}
`;

// Verkleinern mit 13-Punkt-Filter (flimmerfrei).
export const DOWN = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  vec2 t = uTexel;
  vec3 a = texture2D(tSrc, vUv + t * vec2(-2, 2)).rgb, b = texture2D(tSrc, vUv + t * vec2(0, 2)).rgb;
  vec3 c = texture2D(tSrc, vUv + t * vec2(2, 2)).rgb, d = texture2D(tSrc, vUv + t * vec2(-2, 0)).rgb;
  vec3 e = texture2D(tSrc, vUv).rgb, f = texture2D(tSrc, vUv + t * vec2(2, 0)).rgb;
  vec3 g = texture2D(tSrc, vUv + t * vec2(-2, -2)).rgb, h = texture2D(tSrc, vUv + t * vec2(0, -2)).rgb;
  vec3 i = texture2D(tSrc, vUv + t * vec2(2, -2)).rgb, j = texture2D(tSrc, vUv + t * vec2(-1, 1)).rgb;
  vec3 k = texture2D(tSrc, vUv + t * vec2(1, 1)).rgb, l = texture2D(tSrc, vUv + t * vec2(-1, -1)).rgb;
  vec3 m = texture2D(tSrc, vUv + t * vec2(1, -1)).rgb;
  vec3 o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  gl_FragColor = vec4(max(o, vec3(0.0)), 1.0);
}
`;

export const UP = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec2 t = uTexel;
  vec3 o = texture2D(tSrc, vUv).rgb * 4.0;
  o += (texture2D(tSrc, vUv + vec2(-t.x, 0)).rgb + texture2D(tSrc, vUv + vec2(t.x, 0)).rgb
      + texture2D(tSrc, vUv + vec2(0, -t.y)).rgb + texture2D(tSrc, vUv + vec2(0, t.y)).rgb) * 2.0;
  o += texture2D(tSrc, vUv + t).rgb + texture2D(tSrc, vUv - t).rgb
     + texture2D(tSrc, vUv + vec2(t.x, -t.y)).rgb + texture2D(tSrc, vUv + vec2(-t.x, t.y)).rgb;
  gl_FragColor = vec4(o / 16.0 * uGain, 1.0);
}
`;

// Nur helle Anteile (relativ zur Belichtung) ins Bloom.
export const BRIGHT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc, tExposure;
uniform float uThreshold;
void main() {
  float ex = exp2(texture2D(tExposure, vec2(0.5)).r);
  vec3 c = min(texture2D(tSrc, vUv).rgb * ex, vec3(24.0));
  float l = max(c.r, max(c.g, c.b));
  c *= smoothstep(uThreshold * 0.6, uThreshold * 1.6, l);
  gl_FragColor = vec4(c / ex, 1.0);
}
`;

// Mittlere log2-Helligkeit, mittenbetont (kleines Ziel, 4x4 Abtastungen je Pixel).
export const LUMA = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uCell;
void main() {
  float sum = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 o = (vec2(float(x), float(y)) + 0.5) / 4.0 - 0.5;
    vec3 c = texture2D(tSrc, vUv + o * uCell).rgb;
    sum += log2(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.001, 32.0));
  }
  vec2 d = (vUv - 0.5) * vec2(1.6, 1.9);
  float w = 0.25 + exp(-dot(d, d) * 1.6);
  gl_FragColor = vec4(sum / 16.0 * w, w, 0.0, 1.0);
}
`;

// Belichtungs-Anpassung als Feder (mit leichtem Überschwingen wie bei echten Kameras).
export const ADAPT = /* glsl */ `
precision highp float;
uniform sampler2D tLuma, tPrev;
uniform float uDt, uKey, uMin, uMax, uReset, uBias;
const int W = 32, H = 18;
void main() {
  vec2 acc = vec2(0.0);
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++)
    acc += texture2D(tLuma, (vec2(float(x), float(y)) + 0.5) / vec2(float(W), float(H))).rg;
  float avg = acc.x / max(acc.y, 1e-4);
  // nur teilweise ausgleichen: dunkle Räume sollen dunkel wirken, helle hell
  float target = clamp((log2(uKey) - avg) * 0.82 + uBias, uMin, uMax);
  vec4 prev = texture2D(tPrev, vec2(0.5));
  float ev = prev.r, vel = prev.g;
  if (uReset > 0.5) { ev = target; vel = 0.0; }
  else {
    float omega = target < ev ? 6.5 : 3.2;   // ins Helle schneller als ins Dunkle
    float zeta = 0.62;
    float h = uDt / 4.0;
    for (int i = 0; i < 4; i++) {
      vel += (omega * omega * (target - ev) - 2.0 * zeta * omega * vel) * h;
      ev += vel * h;
    }
  }
  gl_FragColor = vec4(ev, vel, target, 1.0);
}
`;

// Linse, Sensor, Codec: das eigentliche Bodycam-Bild.
export const FINAL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene, tBloom, tBlur, tExposure, tOsd, tDirt, tLens;
uniform vec2 uRes, uSrcRes;
uniform float uTime, uBloom, uK1, uK2, uCA, uMask, uSharpen, uNoise, uBlocks;
uniform float uAngVel, uYawVel, uDamage, uStress, uDeath, uFade, uFlash, uSat, uWarm, uExposureBoost;
uniform vec2 uDamageDir;

float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 filmic(vec3 x) {
  // ACES-Näherung (Narkowicz), auf Mittelgrau abgestimmt
  x *= 0.9;
  vec3 y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return clamp(y, 0.0, 1.0);
}
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

// Quelle mit tonnenförmiger Verzeichnung: d in [-1,1] auf der Breite
vec2 lensUv(vec2 uv, float scaleK) {
  vec2 d = uv * 2.0 - 1.0;
  vec2 p = d * uRes / max(uRes.x, uRes.y);
  float r2 = dot(p, p);
  float f = (1.0 + uK1 * scaleK * r2 + uK2 * scaleK * r2 * r2) / (1.0 + uK1 + uK2);
  return d * f * 0.5 + 0.5;
}

vec3 sceneAt(vec2 uv) { return texture2D(tScene, uv).rgb; }

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / uRes.y;
  vec2 px = uv * uRes;

  // Rolling-Shutter-Scherung bei schnellen Schwenks
  uv.x += (uv.y - 0.5) * clamp(uYawVel, -8.0, 8.0) * 0.0032;
  // Zittern bei Treffern
  float jitter = uDamage * uDamage;
  if (jitter > 0.01) {
    float row = floor(uv.y * 38.0);
    uv.x += (hash(vec2(row, floor(uTime * 30.0))) - 0.5) * 0.035 * jitter;
  }
  // Tod: das Bild reißt zeilenweise
  if (uDeath > 0.001) {
    float row = floor(uv.y * 28.0);
    float tear = step(1.0 - uDeath * 0.45, hash(vec2(row, floor(uTime * 18.0))));
    uv.x += tear * (hash(vec2(row * 3.7, floor(uTime * 18.0))) - 0.5) * 0.16 * uDeath;
  }

  // Kompressionsblöcke in dunklen, bewegten Bereichen
  vec2 s = lensUv(uv, 1.0);
  float blockPx = max(8.0, floor(uRes.y / 1080.0 * 22.0));
  vec2 blockUv = lensUv((floor(px / blockPx) + 0.5) * blockPx / uRes, 1.0);
  float ex = exp2(texture2D(tExposure, vec2(0.5)).r) * uExposureBoost;
  float blockLum = luma(sceneAt(blockUv)) * ex;
  float blockAmt = uBlocks * (1.0 - smoothstep(0.012, 0.07, blockLum)) * smoothstep(0.45, 2.2, uAngVel);
  blockAmt = clamp(blockAmt + uDamage * 0.55 * step(0.9, hash(floor(px / blockPx) + floor(uTime * 24.0))), 0.0, 0.85);
  s = mix(s, blockUv, step(0.5, blockAmt) * step(0.4, hash(floor(px / blockPx) * 3.1 + floor(uTime * 12.0))));

  // Chromatische Aberration (radial, am Rand ~1,5 px)
  vec2 cd = (s - 0.5);
  vec2 radial = 2.0 * cd * uRes / max(uRes.x, uRes.y);
  float rn2 = dot(radial, radial);
  float ca = uCA * rn2 + uDamage * 0.004;
  vec3 col;
  col.r = sceneAt(0.5 + cd * (1.0 + 0.0016 * ca)).r;
  col.g = sceneAt(s).g;
  col.b = sceneAt(0.5 + cd * (1.0 - 0.0018 * ca)).b;

  // Überschärfung der Kamera-Elektronik (Halo begrenzt)
  vec2 t = 1.25 / uSrcRes;
  vec3 blur = (sceneAt(s + vec2(t.x, 0)) + sceneAt(s - vec2(t.x, 0)) + sceneAt(s + vec2(0, t.y)) + sceneAt(s - vec2(0, t.y))) * 0.25;
  vec3 sharp = (col - blur) * uSharpen;
  col += clamp(sharp, -col * 0.18, col * 0.22 + 0.002);

  if (blockAmt > 0.01) col = mix(col, sceneAt(blockUv), blockAmt);

  // Bloom und Linsenschleier
  vec3 bloom = texture2D(tBloom, s).rgb;
  col = col + bloom * uBloom;

  col *= ex;
  // Blut auf der Linse: unscharf, dunkelrot, bricht das Bild
  vec4 drop = texture2D(tLens, uv);
  if (drop.a > 0.01) {
    vec3 behind = texture2D(tBlur, s + (drop.a - 0.5) * 0.012).rgb * ex;
    col = mix(col, behind * vec3(0.55, 0.07, 0.05) + vec3(0.012, 0.0008, 0.0005), clamp(drop.a, 0.0, 0.92));
    // nasser Glanz an der Tropfenkante
    float edge = clamp(drop.a - texture2D(tLens, uv + vec2(-2.0, 3.0) / uRes).a, 0.0, 1.0);
    col += edge * edge * 0.09;
  }
  // leichte Überstrahlung heller Bereiche über die Scheibe
  col += bloom * ex * 0.02 * texture2D(tDirt, uv).r * 6.0;

  col = filmic(col);
  // Tonwert: Schwarz säuft ab, Weiß clippt hart
  col = clamp((col - 0.006) / (0.965 - 0.006), 0.0, 1.0);

  float l = luma(col);
  col = mix(vec3(l), col, uSat);
  col *= mix(vec3(1.0), vec3(0.98, 1.012, 0.975), uWarm * (1.0 - smoothstep(0.5, 1.0, l))); // olivgrauer Stich
  // Tunnelblick bei Stress
  vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
  float rq = length(q);
  col *= 1.0 - uStress * 0.34 * smoothstep(0.34, 0.95, rq);
  col = mix(col, vec3(luma(col)), uStress * 0.18);

  // Schaden: roter Blitz, aus Trefferrichtung stärker
  if (uDamage > 0.001) {
    float side = clamp(dot(normalize(q + 1e-5), uDamageDir) * 0.5 + 0.5, 0.0, 1.0);
    float a = uDamage * (0.55 + 0.75 * side * smoothstep(0.1, 0.8, rq));
    vec3 red = vec3(luma(col) * 1.35, luma(col) * 0.22, luma(col) * 0.2) + vec3(0.07, 0.0, 0.0);
    col = mix(col, red, clamp(a, 0.0, 0.92));
  }

  vec3 srgb = toSrgb(col);

  // Sensorrauschen (im Dunkeln stärker, 30 Hz)
  float frame = floor(uTime * 30.0);
  vec2 np = floor(px / max(1.0, uRes.y / 900.0));
  float n = hash(np + frame * 17.13) + hash(np * 1.7 + frame * 9.71) - 1.0;
  float sl = luma(srgb);
  float sigma = mix(mix(0.045, 0.016, smoothstep(0.02, 0.35, sl)), 0.006, smoothstep(0.45, 0.9, sl)) * uNoise;
  srgb += n * sigma;
  vec3 cn = vec3(hash(np * 0.5 + frame), hash(np * 0.5 + frame + 3.1), hash(np * 0.5 + frame + 7.7)) - 0.5;
  srgb += cn * sigma * 0.55 * (1.0 - smoothstep(0.1, 0.5, sl));

  // Elliptische Linsenmaske mit orange-braunem Saum
  if (uMask > 0.5) {
    vec2 mp = (vUv - 0.5) * uRes;
    float rho = length(vec2(mp.x / (0.5375 * uRes.x), mp.y / (0.7335 * uRes.y)));
    vec3 rim = vec3(smoothstep(1.058, 0.948, rho), smoothstep(1.046, 0.952, rho), smoothstep(1.034, 0.958, rho));
    float inner = mix(1.0, 0.9, smoothstep(0.3, 0.93, rho));
    vec3 outside = toSrgb(filmic(texture2D(tBlur, vUv).rgb * ex)) * 0.12 + vec3(0.012, 0.013, 0.014);
    srgb = mix(outside, srgb * inner, rim);
  } else {
    vec2 v = vUv - 0.5;
    srgb *= 1.0 - 0.32 * smoothstep(0.35, 0.78, length(v * vec2(1.05, 0.95)));
  }

  // Tod: Farbe weg, Signal bricht zu dunklem Rauschen zusammen
  if (uDeath > 0.001) {
    float d = smoothstep(0.0, 1.0, uDeath);
    float grain = hash(floor(px / 2.0) + frame * 3.1);
    float band = step(0.94, hash(vec2(floor(vUv.y * 22.0), floor(uTime * 12.0))));
    vec3 grey = vec3(luma(srgb) * 0.8);
    vec3 dead = vec3(0.03 + grain * 0.07 + band * grain * 0.16);
    srgb = mix(srgb, mix(grey, dead, smoothstep(0.55, 1.0, d)), d);
  }

  srgb = mix(srgb, vec3(1.0), uFlash);

  // Einblendung der Aufnahme-Daten, wie die Linse gewölbt und mit Farbsaum
  vec2 ou = vUv * 2.0 - 1.0;
  vec2 stampPos = ou * uRes / max(uRes.x, uRes.y);
  float or2 = dot(stampPos, stampPos);
  ou *= 1.0 + 0.045 * (or2 - 0.8);
  ou = ou * 0.5 + 0.5;
  vec2 oca = vec2(min(0.75, min(uRes.x, uRes.y) / 1200.0) / uRes.x, 0.0);
  vec4 o = texture2D(tOsd, ou);
  vec4 oR = texture2D(tOsd, ou + oca), oB = texture2D(tOsd, ou - oca);
  vec3 ocol = vec3(oR.r * oR.a, o.g * o.a, oB.b * oB.a);
  float oa = max(o.a, max(oR.a, oB.a) * 0.6);
  srgb = (srgb * (1.0 - oa) + ocol) * uFade;

  gl_FragColor = vec4(srgb + (hash(px + uTime) - 0.5) / 255.0, 1.0);
}
`;
