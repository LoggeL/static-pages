// Wasser-Renderer: Screen-Space-Fluid für die 2D-Partikelflüssigkeit von MONDFLUT.
// Ablauf je Bild:
//   1. Alle Partikel weich in ein Feld splatten (R Wasser, G Schaum, B Eis, A Tempo).
//   2. Feld glätten.
//   3. Zwei grobe Ebenen für Tiefe, Leuchten und Füllen kleiner Löcher.
//   4. Komposition in Bildschirmauflösung (Brechung, Farbe, Kaustiken, Saum, Glanz, Eis).
//   5. Einzelne Tropfen, Gischt und Schaumblasen als scharfe Sprites darüber.
import { CX, CY, WORLD, MAX_PARTICLES, PARTICLE_SPACING, DEFAULT_THEME } from '../config.js';
import { measureBall } from './ball.js';

const GRID = WORLD + 1; // Knoten je Kante im Distanzfeld des Geländes
const STRIDE = 7; // x, y, vx, vy, Schaum, Eis, Gedehntheit
const SPLAT_RADIUS = 1.1; // Zellen
const ICE_RADIUS = 1.05;
const NOISE_SIZE = 256;
const BUBBLE_MAX = 600;
const CELL = GRID * 4; // Versatz einer Gitterzeile im Schaumgitter (Masse, Schaum, u, v)

// ---------------------------------------------------------------- Shader

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float GRID = ${GRID}.0;
const vec2 CENTER = vec2(${CX}.0, ${CY}.0);
`;

const SPLAT_VS = `${HEAD}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aMotion;
layout(location = 2) in vec2 aExtra;
layout(location = 3) in float aSheet; // > 0 gedehnter Schleier, < 0 fallender Regen
uniform vec4 uToClip;
uniform vec2 uRadius;
uniform vec2 uAmp;
out vec2 vLocal;
flat out vec4 vWeight;
void main() {
  bool ice = aExtra.y > 0.5;
  vec2 v = ice ? vec2(0.0) : aMotion.zw;
  float speed = length(v);
  vec2 dir = speed > 0.01 ? v / speed : vec2(1.0, 0.0);
  // Schnelle Partikel in Flugrichtung strecken: aus Perlen werden Strahlen.
  float stretch = 1.0 + clamp((speed - 6.0) / 28.0, 0.0, 0.9);
  // Auseinandergezogenes Wasser bekäme sonst ein Punktraster: größerer Kern, gut doppelte Deckung.
  float sheet = ice ? 0.0 : max(aSheet, 0.0);
  float rain = ice ? 0.0 : max(-aSheet, 0.0); // Regen bleibt Tropfen, wird also keine Wassersäule
  float R = (ice ? uRadius.y : uRadius.x) * (1.0 + 0.8 * sheet) * (1.0 - 0.3 * rain);
  vec2 world = aMotion.xy + dir * (aCorner.x * R * stretch) + vec2(-dir.y, dir.x) * (aCorner.y * R);
  vLocal = aCorner;
  float a = (ice ? uAmp.y : uAmp.x) / sqrt(stretch) * (1.0 - 0.3 * sheet) * (1.0 - 0.72 * rain);
  vWeight = ice ? vec4(0.0, 0.0, a, 0.0) : vec4(a, a * aExtra.x, 0.0, a * min(speed / 40.0, 1.0));
  gl_Position = vec4(world * uToClip.xy + uToClip.zw, 0.0, 1.0);
}`;

const SPLAT_FS = `${HEAD}
in vec2 vLocal;
flat in vec4 vWeight;
uniform float uStore;
out vec4 outColor;
void main() {
  float q = 1.0 - dot(vLocal, vLocal);
  if (q <= 0.0) discard;
  outColor = vWeight * (q * q * q * uStore);
}`;

const FULL_VS = `${HEAD}
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const BLUR_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uStep;
out vec4 outColor;
void main() {
  vec4 c = texture(uSrc, vUv) * 0.2270270270;
  c += (texture(uSrc, vUv + uStep * 1.3846153846) + texture(uSrc, vUv - uStep * 1.3846153846)) * 0.3162162162;
  c += (texture(uSrc, vUv + uStep * 3.2307692308) + texture(uSrc, vUv - uStep * 3.2307692308)) * 0.0702702703;
  outColor = c;
}`;

// Erste grobe Ebene: R = Füllung inklusive Gelände (für die Tiefe), G = Wasser, B = Eis.
const WIDE_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uSrc;
uniform sampler2D uSdf;
uniform vec2 uTexel;
uniform vec4 uToWorld;
uniform float uNorm;
out vec4 outColor;
void main() {
  vec4 s = texture(uSrc, vUv + uTexel * vec2(-1.0, -1.0)) + texture(uSrc, vUv + uTexel * vec2(1.0, -1.0))
         + texture(uSrc, vUv + uTexel * vec2(-1.0, 1.0)) + texture(uSrc, vUv + uTexel * vec2(1.0, 1.0));
  s *= 0.25 * uNorm;
  vec2 world = vUv * uToWorld.xy + uToWorld.zw;
  float solid = 1.0 - smoothstep(-0.5, 0.8, textureLod(uSdf, (world + 0.5) / GRID, 0.0).r);
  float water = min(s.r, 1.0);
  float ice = min(s.b, 1.0);
  outColor = vec4(max(max(water, ice), solid), water, ice, 1.0);
}`;

const DOWN_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  outColor = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-0.5, -0.5)) + texture(uSrc, vUv + uTexel * vec2(0.5, -0.5))
                   + texture(uSrc, vUv + uTexel * vec2(-0.5, 0.5)) + texture(uSrc, vUv + uTexel * vec2(0.5, 0.5)));
}`;

const COMPOSITE_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uBg, uField, uWide1, uWide2, uSdf, uNoise;
uniform vec2 uCanvas;     // Gerätepixel
uniform vec4 uToWorld;    // Welt = vUv * xy + zw
uniform vec2 uTexel;      // ein Feldtexel in UV
uniform vec2 uTexel1;     // ein Texel der groben Ebene in UV
uniform float uPx;        // Gerätepixel je Zelle
uniform float uFieldPx;   // Gerätepixel je Feldtexel
uniform float uUnstore;
uniform float uTime;
uniform vec3 uShallow, uDeep, uFoamColor;
uniform vec4 uMoon;       // x, y, Wirkstärke, Radius
uniform vec4 uBall;       // Wasserkugel am Mond: x, y, Radius, Stärke
uniform vec4 uRain;       // Regensäule: Mond x, y, Stärke
out vec4 outColor;

const float T_WATER = 0.26;
const float T_ICE = 0.30;
const vec3 MOONLIGHT = vec3(1.0, 0.93, 0.76);

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Rauschtextur mit passender Mip-Stufe: tile = Kantenlänge einer Kachel in Zellen.
vec4 noiseAt(vec2 uv, float tile) {
  return textureLod(uNoise, uv, max(0.0, log2(${NOISE_SIZE}.0 / (tile * uPx))));
}

void main() {
  vec3 bg = textureLod(uBg, vUv, 0.0).rgb;
  vec4 f = texture(uField, vUv) * uUnstore;
  vec4 w1 = texture(uWide1, vUv);
  vec4 w2 = texture(uWide2, vUv);
  float glowW = w1.g * 0.35 + w2.g * 0.65;
  float glowI = w1.b * 0.35 + w2.b * 0.65;
  vec2 world = vUv * uToWorld.xy + uToWorld.zw;
  vec2 bp = (world - uBall.xy) / uBall.z; // Ort relativ zur Kugel, 1 = Rand
  float br = length(bp);
  // weiter Lichtschein um die Kugel
  float aura = uBall.w * exp(-max(br - 1.0, 0.0) * 3.2) * (1.0 - smoothstep(1.5, 2.1, br));
  if (max(f.r, f.b) < 0.012 && max(glowW, glowI) < 0.006) {
    outColor = vec4(1.0 - (1.0 - bg) * (1.0 - uShallow * aura * 0.30), 1.0);
    return;
  }

  float sd = textureLod(uSdf, (world + 0.5) / GRID, 0.0).r;
  float open = smoothstep(-0.3, 0.08, sd); // nie sichtbar im Gestein
  vec2 radial = world - CENTER;
  float radius = max(length(radial), 0.001);
  radial /= radius;

  // Sanftes Leuchten rund um Wasser und Eis, auch auf Planet und Himmel.
  vec3 glow = uShallow * (glowW * glowW * 0.30 + glowW * 0.07) + vec3(0.55, 0.78, 1.0) * glowI * glowI * 0.22;
  glow += uShallow * aura * 0.30;
  glow *= mix(0.25, 1.0, smoothstep(-1.2, 0.6, sd)); // am Gestein nur gedämpft
  vec3 col = 1.0 - (1.0 - bg) * (1.0 - glow);

  float boost = 1.0 + 0.9 * (1.0 - smoothstep(0.0, 1.35, sd)); // Spalt zum Gelände schließen
  float d0 = f.r * boost;
  float holes = smoothstep(0.82, 0.95, w1.g); // winzige Hohlräume im Inneren füllen
  vec2 toMoon = uMoon.xy - world;
  vec3 L = normalize(vec3(toMoon, 15.0));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float moonD2 = dot(toMoon, toMoon);

  if (d0 > 0.04 || holes > 0.0) {
    float l = texture(uField, vUv - vec2(uTexel.x, 0.0)).r;
    float r = texture(uField, vUv + vec2(uTexel.x, 0.0)).r;
    float b = texture(uField, vUv - vec2(0.0, uTexel.y)).r;
    float t = texture(uField, vUv + vec2(0.0, uTexel.y)).r;
    // Gradient je Gerätepixel in Weltachsen (y nach unten)
    vec2 grad = vec2(r - l, b - t) * (0.5 * uUnstore * boost / uFieldPx);
    float gl = length(grad);
    float dist = (d0 - T_WATER) / max(gl, 0.007); // Abstand zur Oberfläche in Pixeln
    float cover = max(clamp(dist * 0.85 + 0.5, 0.0, 1.0), holes) * open;
    vec2 outward = gl > 0.0001 ? -grad / gl : radial;

    // Feiner Lichtschein direkt über der Oberfläche
    float halo = exp(min(dist, 0.0) / (0.55 * uPx)) * smoothstep(0.04, 0.22, d0) * open;
    col += uShallow * halo * 0.30 * (1.0 - cover);

    if (cover > 0.001) {
      float inside = max(dist, 0.0) / uPx; // Zellen unter der Oberfläche (nahe am Rand)
      float wl = texture(uWide1, vUv - vec2(uTexel1.x, 0.0)).g;
      float wr = texture(uWide1, vUv + vec2(uTexel1.x, 0.0)).g;
      float wb = texture(uWide1, vUv - vec2(0.0, uTexel1.y)).g;
      float wt = texture(uWide1, vUv + vec2(0.0, uTexel1.y)).g;
      vec2 broad = vec2(wl - wr, wt - wb); // zeigt grob nach außen
      float edge = exp(-inside / 0.7);

      vec2 q = world / 17.0;
      float n1 = noiseAt(q + uTime * vec2(0.022, 0.009), 17.0).g;
      float n2 = noiseAt(q * 1.37 - uTime * vec2(0.017, 0.021) + 0.31, 12.4).g;
      vec2 ripple = vec2(n1 - n2, n1 + n2 - 1.0) * 1.5;
      vec3 N = normalize(vec3(outward * edge * 1.5 + broad * 1.3 + ripple * 0.55, 1.0));

      // Tiefe aus den groben Ebenen; Gelände zählt mit, damit der Meeresgrund dunkel bleibt.
      float wet = min(w1.r * 0.45 + w2.r * 0.55, (w1.g * 0.45 + w2.g * 0.55) * 1.8);
      float depth = smoothstep(0.44, 0.98, wet);
      float band = 1.0 - smoothstep(0.5, 0.97, w1.g * 0.7 + w2.g * 0.3); // heller Streifen unter der Oberfläche

      // Brechung
      vec2 off = (-outward * edge * 1.2 + ripple * 0.5 - broad * 0.6) * uPx;
      vec3 refr = textureLod(uBg, vUv + vec2(off.x, -off.y) / uCanvas, 0.0).rgb;

      // Auch die Tiefe bleibt türkisblau, damit sich das Meer von Nachthimmel und Gestein abhebt.
      vec3 body = mix(mix(uShallow, uDeep, 0.26), mix(uDeep, uShallow, 0.24), smoothstep(0.0, 0.6, depth));
      body = mix(body, mix(uDeep, uShallow, 0.07) * 0.92 + vec3(0.0, 0.012, 0.035), smoothstep(0.55, 1.0, depth));
      vec3 through = refr * mix(vec3(0.55, 1.0, 1.0), vec3(0.12, 0.45, 0.68), depth);
      vec3 water = mix(through, body, mix(0.66, 0.94, depth));

      water += uShallow * (band * band * 0.17 + exp(-inside / 1.1) * 0.16);
      // dem Mond zugewandte Flanken sind heller: gibt Kugeln und Wellen Volumen
      float up0 = clamp(dot(outward, radial), 0.0, 1.0);
      float lit = clamp(dot(broad, normalize(toMoon + vec2(0.0, 0.001))) * 1.5, 0.0, 1.0);
      water += mix(uShallow, MOONLIGHT, 0.3) * lit * 0.20;

      // Lichtschächte, die vom Himmel in die Tiefe fallen
      float ang = atan(radial.y, radial.x) * 0.15915494;
      float shaft = noiseAt(vec2(ang * 7.0 + uTime * 0.004, uTime * 0.011 + radius / 70.0), 40.0).g
                  * noiseAt(vec2(ang * 13.0 - uTime * 0.006, 0.37 + uTime * 0.007 - radius / 45.0), 22.0).g;
      water += uShallow * smoothstep(0.22, 0.50, shaft) * 0.09 * (1.0 - depth * 0.65);

      // Kaustiken: zwei gegeneinander treibende Zellnetze
      vec2 qc = world / 19.0;
      vec2 warp = (vec2(n1, n2) - 0.5) * 0.16;
      float c1 = noiseAt(qc + warp + uTime * vec2(0.016, 0.010), 19.0).r;
      float c2 = noiseAt(qc * 1.23 - warp - uTime * vec2(0.012, 0.018) + 0.43, 15.4).r;
      float cau = pow(clamp(min(c1, c2) * 1.55, 0.0, 1.0), 4.0);
      water += mix(uShallow, vec3(0.92, 1.0, 0.94), 0.3) * cau * mix(0.55, 0.11, depth);

      // Leuchtplankton: winzige Lichtpunkte, die langsam durch die Tiefe treiben
      if (depth > 0.25) {
        vec2 pc = vec2(ang * 120.0 + uTime * 0.12, radius / 2.6);
        vec2 cell = floor(pc);
        float h = hash12(vec2(mod(cell.x, 120.0), cell.y));
        if (h > 0.74) {
          vec2 spot = 0.25 + 0.5 * vec2(fract(h * 37.0), fract(h * 71.0));
          vec2 dp = (pc - cell - spot) * vec2(radius * 0.05236, 2.6); // in Zellen
          float tw = 0.5 + 0.5 * sin(uTime * (0.7 + fract(h * 13.0)) + h * 80.0);
          float dotSize = max(0.2, 1.1 / uPx);
          water += mix(uShallow, uFoamColor, 0.4) * exp(-dot(dp, dp) / (dotSize * dotSize)) * tw * 0.5 * smoothstep(0.25, 0.8, depth);
        }
      }

      // Glitzerbahn unter dem Mond
      vec2 moonDir = normalize(uMoon.xy - CENTER + vec2(0.0, 0.001));
      float tang = (radial.x * moonDir.y - radial.y * moonDir.x) * radius;
      // nicht direkt am Mond, damit eine mitgeführte Wasserkugel ruhig bleibt
      float lane = exp(-tang * tang / 34.0) * smoothstep(0.0, 0.4, dot(radial, moonDir)) * smoothstep(90.0, 340.0, moonD2);
      if (lane > 0.01) {
        // schmale, quer liegende Lichtstriche, die auf den Wellen tanzen
        float s1 = noiseAt(vec2(ang * 11.0 + uTime * 0.035, radius / 3.4 + uTime * 0.045), 3.4).g;
        float s2 = noiseAt(vec2(ang * 13.0 - uTime * 0.045, radius / 2.9 - uTime * 0.035 + 0.5), 2.9).g;
        float glint = smoothstep(0.31, 0.45, s1 * s2);
        // nur dicht unter einer nach oben zeigenden Oberfläche größerer Wasserflächen
        float top = smoothstep(0.04, 0.22, dot(broad, radial)) * smoothstep(0.2, 0.55, w2.g);
        water += MOONLIGHT * lane * glint * max(top, exp(-inside / 1.2) * 0.5 * up0) * 0.75;
      }

      // Mondschein auf dem Wasser, stärker während der Mond wirkt
      water += mix(MOONLIGHT, uShallow, 0.5) * exp(-moonD2 / (uMoon.w * uMoon.w * 0.55)) * (0.035 + 0.09 * abs(uMoon.z)) * (1.0 - 0.8 * uBall.w);

      // Heller Strich, wo Wasser auf Boden liegt: trennt es auch von dunklem Gestein
      water = mix(water, uShallow * 0.95, (1.0 - smoothstep(0.1, 0.75, sd)) * 0.5);

      // Die Wasserkugel am Mond: eine leuchtende, gläserne Perle
      float inBall = uBall.w * (1.0 - smoothstep(1.12, 1.45, br));
      if (inBall > 0.001) {
        vec2 dirB = br > 0.001 ? bp / br : vec2(0.0, -1.0);
        vec3 sn = vec3(bp * 0.96, sqrt(max(0.0, 1.0 - min(br * br, 1.0) * 0.92)));
        float diff = clamp(dot(normalize(sn), normalize(vec3(-0.45, -0.7, 0.55))) * 0.5 + 0.5, 0.0, 1.0);
        vec3 orb = mix(mix(uShallow, uDeep, 0.72), uShallow * 0.96, diff * diff);
        // dichter, heller Saum wie bei Glas
        float fres = smoothstep(0.5, 1.02, br);
        orb = mix(orb, mix(uShallow, vec3(0.92, 1.0, 0.97), 0.35), fres * fres * 0.8);
        // kreisende Lichtfäden im Inneren
        float turn = atan(bp.y, bp.x) * 0.15915494;
        float s1 = noiseAt(vec2(turn * 2.0 + br * 0.55 - uTime * 0.16, br * 0.6 - uTime * 0.05), 9.0).g;
        float s2 = noiseAt(vec2(turn * 3.0 - br * 0.8 + uTime * 0.11, br * 0.9 + 0.4), 7.0).g;
        float thread = pow(clamp(1.0 - abs(s1 - s2) * 4.5, 0.0, 1.0), 3.0);
        orb += mix(uShallow, vec3(1.0), 0.5) * (thread * 0.34 * smoothstep(0.15, 0.55, br) + cau * 0.4);
        water = mix(water, orb, inBall * 0.9);
        // Glanzsichel oben links, Punktglanz darunter, Gegenlicht unten rechts
        float lead = dot(dirB, vec2(-0.6, -0.8));
        float crescent = smoothstep(0.55, 0.68, br) * (1.0 - smoothstep(0.74, 0.86, br)) * smoothstep(0.55, 0.96, lead);
        float spot = 1.0 - smoothstep(0.055, 0.1, length(bp - vec2(-0.69, -0.18)));
        float back = smoothstep(0.66, 0.84, br) * (1.0 - smoothstep(0.86, 0.98, br)) * smoothstep(0.72, 1.0, -lead);
        water += vec3(0.95, 1.0, 0.98) * (crescent * 0.85 + spot * 0.9) * inBall;
        water += mix(uShallow, vec3(1.0), 0.45) * back * 0.55 * inBall;
      }

      // Heller Oberflächensaum (nicht am Gestein und nicht am Eis)
      float rimPx = max(0.36 * uPx, 1.4) * (1.0 + 0.7 * inBall);
      float contact = smoothstep(0.25, 1.1, sd) * (1.0 - smoothstep(0.04, 0.2, f.b));
      float mass = mix(0.6, 1.0, smoothstep(0.08, 0.35, w1.g));
      float rim = (1.0 - smoothstep(0.35 * rimPx, 1.6 * rimPx, dist)) * contact * mass;
      float up = clamp(dot(outward, radial) * 0.5 + 0.5, 0.0, 1.0);
      float facing = max(dot(outward, normalize(toMoon + vec2(0.0, 0.001))), 0.0);
      vec3 rimColor = mix(mix(uShallow, uFoamColor, 0.62), mix(uFoamColor, MOONLIGHT, 0.5), facing * facing);
      water = mix(water, rimColor, rim * (0.38 + 0.58 * up));

      // Glanzlicht in Richtung Mond
      float spec = pow(max(dot(N, H), 0.0), 38.0) * (0.22 + 0.78 * exp(-moonD2 / 1500.0));
      spec *= smoothstep(0.2, 0.75, length(N.xy)); // nur auf geneigter Oberfläche, nie flächig
      water += MOONLIGHT * spec * 0.85;

      // Gischt: weiche, treibende Flocken mit feiner Bläschenkörnung
      float fz = clamp(f.g / max(f.r, 0.06), 0.0, 1.0);
      if (fz > 0.03) {
        vec2 stir = (vec2(n1, n2) - 0.5) * 0.35;
        float clumpA = noiseAt(world / 7.0 + stir + uTime * vec2(0.035, -0.02), 7.0).g;
        float clumpB = noiseAt(world / 3.3 - stir - uTime * vec2(0.03, 0.045) + 0.2, 3.3).g;
        float grain = 1.0 - smoothstep(0.02, 0.28, noiseAt(world / 3.9 + stir + 0.61, 3.9).b);
        float clump = smoothstep(0.64 - 0.28 * fz, 0.82 - 0.24 * fz, clumpA * 0.55 + clumpB * 0.45);
        float mask = smoothstep(0.08, 0.7, fz) * clump * (0.72 + 0.28 * grain) * (0.55 + 0.45 * band);
        mask = clamp(mask + rim * fz, 0.0, 1.0);
        water = mix(water, uFoamColor, mask * 0.85);
      }
      float aer = clamp(f.a / max(f.r, 0.06), 0.0, 1.0);
      water = mix(water, uShallow * 1.08, aer * 0.14 * (1.0 - depth * 0.6));

      col = mix(col, water, cover);
    }
    // Dünne, auseinandergezogene Schleier: durchscheinend füllen statt einzelner Punkte
    float veil = smoothstep(0.05, 0.2, w1.g) * smoothstep(0.004, 0.07, d0) * open;
    vec2 under = normalize(CENTER - uRain.xy + vec2(0.0, 0.001));
    vec2 rel = world - uRain.xy;
    veil *= 1.0 - uRain.z * step(0.0, dot(rel, under)) * (1.0 - smoothstep(7.0, 10.0, abs(rel.x * under.y - rel.y * under.x)));
    if (veil > 0.0) {
      float cov = d0 > 0.04 ? clamp((d0 - T_WATER) / 0.06 + 0.5, 0.0, 1.0) : 0.0;
      col = mix(col, uShallow * 0.74 + uDeep * 0.2, veil * (1.0 - cov) * 0.34);
    }
  }

  float ib = f.b * boost;
  if (ib > 0.05) {
    float l = texture(uField, vUv - vec2(uTexel.x, 0.0)).b;
    float r = texture(uField, vUv + vec2(uTexel.x, 0.0)).b;
    float b = texture(uField, vUv - vec2(0.0, uTexel.y)).b;
    float t = texture(uField, vUv + vec2(0.0, uTexel.y)).b;
    vec2 grad = vec2(r - l, b - t) * (0.5 * uUnstore * boost / uFieldPx);
    float gl = length(grad);
    vec4 facet = noiseAt(world / 15.0, 15.0); // b = Abstand zur Facettenkante, a = Zellwert
    float detail = smoothstep(3.5, 9.0, uPx); // Feinheiten nur, wenn sie auch auflösbar sind
    float jag = (facet.a - 0.5) * 0.17 * smoothstep(0.05, 0.25, ib); // kantiger Umriss
    float dist = (ib + jag - T_ICE) / max(gl, 0.007);
    float cover = clamp(dist * 0.9 + 0.5, 0.0, 1.0) * open;

    float halo = exp(min(dist, 0.0) / (0.7 * uPx)) * smoothstep(0.05, 0.22, ib) * open;
    col += vec3(0.55, 0.80, 1.0) * halo * 0.22 * (1.0 - cover);

    if (cover > 0.001) {
      vec2 outward = gl > 0.0001 ? -grad / gl : radial;
      float ca = facet.a * 43.0;
      vec3 fn = normalize(vec3(cos(ca), sin(ca), 1.25));
      float lit = clamp(dot(fn, L), 0.0, 1.0);
      vec3 ice = mix(vec3(0.34, 0.60, 0.86), vec3(0.84, 0.96, 1.0), fract(facet.a * 7.31) * 0.55 + lit * 0.45);
      ice += MOONLIGHT * pow(max(dot(fn, H), 0.0), 22.0) * 0.42;
      float vein = 1.0 - smoothstep(0.015, 0.075, facet.b);
      ice = mix(ice, vec3(0.93, 0.99, 1.0), vein * (0.25 + 0.35 * detail));
      vec4 fine = noiseAt(world / 4.6 + 0.17, 4.6);
      ice += ((fine.a - 0.5) * 0.09 + (1.0 - smoothstep(0.01, 0.06, fine.b)) * 0.10) * detail;
      // schräge Lichtstreifen wie auf blankem Eis
      float stripe = sin((world.x - world.y) * 0.85 + (facet.a - 0.5) * 2.5);
      float thin = sin((world.x - world.y) * 0.85 + (facet.a - 0.5) * 2.5 - 1.1);
      ice += vec3(0.9, 0.97, 1.0) * (smoothstep(0.82, 0.98, stripe) * 0.22 + smoothstep(0.975, 0.998, thin) * 0.3);
      // leicht durchscheinend
      vec3 behind = textureLod(uBg, vUv + fn.xy * uPx * 1.4 / uCanvas, 0.0).rgb;
      ice = mix(behind * vec3(0.6, 0.85, 1.0) + vec3(0.05, 0.10, 0.16), ice, 0.86);
      // Reifrand
      float irim = 1.0 - smoothstep(0.14 * uPx, 0.55 * uPx, dist);
      float up = clamp(dot(outward, radial) * 0.5 + 0.5, 0.0, 1.0);
      ice = mix(ice, vec3(0.95, 1.0, 1.0), irim * (0.55 + 0.45 * up));
      col = mix(col, ice, cover);

      // Funkelsterne
      vec2 id = floor(world / 2.6);
      float h = hash12(id);
      if (h > 0.45) {
        vec2 c = (id + 0.3 + 0.4 * vec2(fract(h * 17.0), fract(h * 31.0))) * 2.6;
        vec2 dp = world - c;
        float star = max(0.0, 1.0 - length(dp * vec2(1.0, 5.5))) + max(0.0, 1.0 - length(dp * vec2(5.5, 1.0)));
        float tw = pow(max(0.0, sin(uTime * 1.7 + h * 61.0)), 18.0);
        col += vec3(0.95, 0.98, 1.0) * star * tw * cover;
      }
    }
  }

  col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0; // gegen Farbstufen
  outColor = vec4(col, 1.0);
}`;

const SPRITE_VS = `${HEAD}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aMotion;
layout(location = 2) in vec2 aExtra;
layout(location = 3) in float aSheet;
uniform sampler2D uField;
uniform sampler2D uSdf;
uniform vec4 uToClip;
uniform vec4 uMoon;
uniform float uPx;
uniform float uUnstore;
// Tropfen: aMotion = Ort und Tempo, aExtra = (Schaum, 0 Wasser | 1 Eis); einzelnes Eis wird ein Kristall
// Blase:   aMotion = (Ort, Radius, 0), aExtra = (Deckkraft, 2)
out vec2 vLocal;       // Zellen, x entlang der Flugrichtung
flat out vec4 vShape;  // halbe Länge, Radius, Deckkraft, Art
flat out vec3 vLight;  // Richtung zum Mond (lokal), Schaumanteil
void main() {
  vShape = vec4(0.0);
  vLight = vec3(0.0);
  vLocal = vec2(0.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // verworfen
  bool bubble = aExtra.y > 1.5;
  bool ice = aExtra.y > 0.5 && !bubble;
  vec2 p = aMotion.xy;
  vec2 clip = p * uToClip.xy + uToClip.zw;
  if (abs(clip.x) > 1.05 || abs(clip.y) > 1.05) return;
  float sd = textureLod(uSdf, (p + 0.5) / GRID, 0.0).r;
  if (sd < -0.1) return;
  vec4 field = textureLod(uField, clip * 0.5 + 0.5, 0.0) * uUnstore;
  float dens = (ice ? field.b : field.r) * (1.0 + 0.9 * (1.0 - smoothstep(0.0, 1.35, sd)));

  // Bewusst nichts aus gl_InstanceID ableiten: die Simulation sortiert ihre Partikel laufend um.
  float halfLen = 0.0;
  float radius;
  float alpha;
  float kind = 0.0;
  float foam = 0.0;
  vec2 dir = vec2(1.0, 0.0);
  vec2 center = p;
  if (bubble) {
    kind = 1.0;
    radius = max(aMotion.z, 1.1 / uPx);
    alpha = aExtra.x * smoothstep(0.3, 0.6, dens); // nur im Wasser
  } else if (ice) {
    kind = 2.0;
    radius = max(0.46, 1.8 / uPx);
    alpha = 1.0 - smoothstep(0.24, 0.42, dens);
  } else {
    alpha = (1.0 - smoothstep(0.23, 0.38, dens)) * (1.0 - 0.85 * max(aSheet, 0.0)); // weich: nichts springt oder flackert
    float rain = max(-aSheet, 0.0);
    alpha = max(alpha, rain * 0.72 * (1.0 - smoothstep(0.55, 0.8, dens)));
    kind = rain * 0.4; // unter 0.5 bleibt es ein Tropfen
    vec2 v = aMotion.zw;
    float speed = length(v);
    dir = speed > 0.5 ? v / speed : normalize(p - CENTER + vec2(0.0, 0.001));
    radius = max(0.33 + 0.6 * clamp(dens - 0.18, 0.0, 0.2), 1.4 / uPx);
    halfLen = min(max(speed - 4.0, 0.0) * 0.022, 0.8) * (1.0 + 1.6 * rain);
    radius = max(radius * (1.0 - 0.5 * rain), 0.8 / uPx); // Regen: feine, lange Fäden
    center = p - dir * halfLen;
    foam = aExtra.x;
  }
  if (alpha < 0.01) return;
  float pad = radius * (bubble ? 1.0 : 2.2) + 2.0 / uPx; // Platz für den Lichtschein
  vec2 local = aCorner * vec2(halfLen + pad, pad);
  vec2 side = vec2(-dir.y, dir.x);
  vec2 world = center + dir * local.x + side * local.y;
  vec2 toMoon = normalize(uMoon.xy - p + vec2(0.0, 0.001));
  vLocal = local;
  vShape = vec4(halfLen, radius, alpha, kind);
  vLight = vec3(dot(toMoon, dir), dot(toMoon, side), foam);
  gl_Position = vec4(world * uToClip.xy + uToClip.zw, 0.0, 1.0);
}`;

const SPRITE_FS = `${HEAD}
in vec2 vLocal;
flat in vec4 vShape;
flat in vec3 vLight;
uniform float uPx;
uniform vec3 uShallow, uDeep, uFoamColor;
out vec4 outColor; // vormultipliziert
void main() {
  float halfLen = vShape.x;
  float radius = vShape.y;
  float alpha = vShape.z;
  if (vShape.w < 0.5) {
    // Tropfen: Kapsel mit spitz zulaufendem Schweif
    float along = halfLen > 0.0 ? clamp((vLocal.x + halfLen) / (2.0 * halfLen), 0.0, 1.0) : 1.0;
    float r = radius * mix(1.0, mix(0.4, 1.0, along), min(halfLen * 3.0, 1.0));
    float d = length(vec2(max(abs(vLocal.x) - halfLen, 0.0), vLocal.y)) - r;
    float cov = clamp(0.5 - d * uPx, 0.0, 1.0);
    vec3 c = mix(mix(uShallow, uDeep, 0.12), uFoamColor, clamp(smoothstep(-0.65 * r, 0.0, d) * 0.55 + vLight.z * 0.55, 0.0, 1.0));
    vec2 hp = vLocal - vec2(halfLen, 0.0) - vLight.xy * r * 0.40;
    float rain = vShape.w * 2.5;
    float spec = clamp(1.4 - length(hp) / (r * 0.38), 0.0, 1.0) * (1.0 - rain);
    c = mix(c, vec3(1.0, 0.98, 0.90), spec);
    c = mix(c, mix(uShallow, uFoamColor, 0.5 * along), rain);
    float fade = mix(1.0, mix(0.15, 1.0, along * along), min(halfLen * 3.0, 1.0));
    float a = cov * alpha * fade * 0.96;
    float halo = exp(-max(d, 0.0) / (radius * 0.7)) * 0.20 * alpha * fade * (1.0 - 0.8 * rain);
    float window = 1.0 - smoothstep(radius, radius * 2.2, d + radius);
    outColor = vec4(c * a + uShallow * halo * window * (1.0 - a), a);
  } else if (vShape.w > 1.5) {
    // Eiskristall: kleines Sechseck mit hellem Rand
    vec2 q = abs(vLocal);
    float d = max(q.x * 0.866 + q.y * 0.5, q.y) - radius;
    float cov = clamp(0.5 - d * uPx, 0.0, 1.0);
    vec3 c = mix(vec3(0.58, 0.80, 0.96), vec3(0.95, 1.0, 1.0), smoothstep(-0.55 * radius, 0.0, d));
    c = mix(c, vec3(1.0), clamp(1.3 - length(vLocal - vLight.xy * radius * 0.35) / (radius * 0.35), 0.0, 1.0));
    float a = cov * alpha;
    float halo = exp(-max(d, 0.0) / (radius * 0.7)) * 0.18 * alpha * (1.0 - smoothstep(radius, radius * 2.2, length(vLocal)));
    outColor = vec4(c * a + vec3(0.55, 0.80, 1.0) * halo * (1.0 - a), a);
  } else {
    // Schaumblase
    float d = length(vLocal) - radius;
    float ring = clamp(1.0 - abs(d * uPx + 0.7), 0.0, 1.0);
    float core = clamp(0.5 - d * uPx, 0.0, 1.0);
    float spec = clamp(1.3 - length(vLocal - vLight.xy * radius * 0.4) / (radius * 0.4), 0.0, 1.0);
    float a = clamp(core * 0.20 + ring * 0.62 + spec * core * 0.8, 0.0, 1.0) * alpha;
    outColor = vec4(uFoamColor * a, a);
  }
}`;

// ---------------------------------------------------------------- Hilfen

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(`Wasser-Shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

// Baut ein Programm und sammelt alle Uniform-Orte unter ihrem Namen.
function createProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`Wasser-Programm: ${gl.getProgramInfoLog(program)}`);
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, u: uniforms };
}

// Kachelbare Rauschtextur: R = Abstand zum Zellkern, G = Wertrauschen, B = Abstand zur Zellkante, A = Zellwert.
function buildNoise(size) {
  let seed = 0x2f6e2b1;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const CELLS = 8;
  const points = Array.from({ length: CELLS * CELLS }, () => ({ x: 0.1 + random() * 0.8, y: 0.1 + random() * 0.8, v: random() }));
  const octaves = [8, 16, 32].map((n) => ({ n, values: Float32Array.from({ length: n * n }, random) }));
  const valueNoise = ({ n, values }, u, v) => {
    const x = u * n;
    const y = v * n;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let fx = x - ix;
    let fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => values[((j + n) % n) * n + ((i + n) % n)];
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const v = py / size;
      const cx = u * CELLS;
      const cy = v * CELLS;
      const ix = Math.floor(cx);
      const iy = Math.floor(cy);
      let f1 = 9;
      let f2 = 9;
      let value = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const p = points[((iy + j + CELLS) % CELLS) * CELLS + ((ix + i + CELLS) % CELLS)];
          const d = Math.hypot(ix + i + p.x - cx, iy + j + p.y - cy);
          if (d < f1) {
            f2 = f1;
            f1 = d;
            value = p.v;
          } else if (d < f2) f2 = d;
        }
      }
      const fbm = valueNoise(octaves[0], u, v) * 0.6 + valueNoise(octaves[1], u, v) * 0.28 + valueNoise(octaves[2], u, v) * 0.12;
      const k = (py * size + px) * 4;
      data[k] = Math.min(255, f1 * 255);
      data[k + 1] = fbm * 255;
      data[k + 2] = Math.min(255, (f2 - f1) * 255);
      data[k + 3] = value * 255;
    }
  }
  return data;
}

function parseColor(value, fallback) {
  const match = /^#?([0-9a-f]{6})$/i.exec(value || '') || /^#?([0-9a-f]{6})$/i.exec(fallback);
  const n = parseInt(match[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// ---------------------------------------------------------------- Renderer

export function createWaterRenderer(gl) {
  // Ohne Float-Rendering wird das Feld in 8 Bit mit halber Skala gespeichert.
  let useFloat = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

  const programs = {
    splat: createProgram(gl, SPLAT_VS, SPLAT_FS),
    blur: createProgram(gl, FULL_VS, BLUR_FS),
    wide: createProgram(gl, FULL_VS, WIDE_FS),
    down: createProgram(gl, FULL_VS, DOWN_FS),
    composite: createProgram(gl, FULL_VS, COMPOSITE_FS),
    sprite: createProgram(gl, SPRITE_VS, SPRITE_FS),
  };

  // Partikel und Blasen als Instanzen eines Vierecks
  const particleData = new Float32Array(MAX_PARTICLES * STRIDE);
  const bubbleData = new Float32Array(BUBBLE_MAX * STRIDE);
  const cornerBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  function createInstances(data) {
    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE * 4, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, STRIDE * 4, 16);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, STRIDE * 4, 24);
    gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
    return { buffer, vao, data };
  }

  const particles = createInstances(particleData);
  const bubbleInstances = createInstances(bubbleData);
  const emptyVao = gl.createVertexArray();

  // Schaum lebt in einem groben Weltgitter und wird mit der Strömung mitgeführt.
  // So ist er unabhängig von Partikelindizes, die die Simulation frei umsortiert.
  let grid = new Float32Array(GRID * GRID * 4);
  let gridNext = new Float32Array(GRID * GRID * 4);
  const bubbleX = new Float32Array(BUBBLE_MAX);
  const bubbleY = new Float32Array(BUBBLE_MAX);
  const bubbleR = new Float32Array(BUBBLE_MAX);
  const bubbleAge = new Float32Array(BUBBLE_MAX);
  const bubbleLife = new Float32Array(BUBBLE_MAX);
  let bubbleCount = 0;
  let lastTime = null;
  let lastSim = null;
  // geglättete Wasserkugel; Mittelpunkt relativ zum Mond
  const ball = { dx: 0, dy: 0, r: 8, strength: 0 };
  // Regensäule unter dem Mond: dort bleiben fallende Partikel einzelne Tropfen
  const rain = { x: CX, y: CY, ux: 0, uy: -1, strength: 0 };
  let ballTime = 0;

  function updateBall(sim, moon, mx, my, time) {
    const dt = Math.max(0, Math.min(0.1, time - ballTime));
    ballTime = time;
    const seen = measureBall(sim, moon || { x: mx, y: my, action: 0 });
    const k = 1 - Math.exp(-dt * 9);
    if (seen.strength > 0) {
      ball.dx += (seen.x - mx - ball.dx) * k;
      ball.dy += (seen.y - my - ball.dy) * k;
      ball.r += (seen.r - ball.r) * k;
    }
    ball.strength += (seen.strength - ball.strength) * (1 - Math.exp(-dt * 6));
  }

  function resetFoam() {
    grid.fill(0);
    gridNext.fill(0);
    bubbleCount = 0;
    lastTime = null;
    ball.strength = 0;
    rain.strength = 0;
  }

  function resetUnpack() {
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  }

  function createTexture(minFilter, wrap) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return texture;
  }

  resetUnpack();
  const noiseTexture = createTexture(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildNoise(NOISE_SIZE));
  gl.generateMipmap(gl.TEXTURE_2D);

  const blackTexture = createTexture(gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([7, 11, 31, 255]));

  // Distanzfeld des Geländes
  const sdfTexture = createTexture(gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([100]));
  const sdfData = new Float32Array(GRID * GRID);
  let terrain = null;
  let sdfVersion = -1;

  function uploadTerrain() {
    const source = terrain.sdf;
    for (let i = 0; i < sdfData.length; i++) sdfData[i] = Math.max(-30, Math.min(30, source[i]));
    resetUnpack();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sdfTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, GRID, GRID, 0, gl.RED, gl.FLOAT, sdfData);
    sdfVersion = terrain.version;
  }

  // Render-Ziele
  let canvasW = 0;
  let canvasH = 0;
  let targets = null;

  function createTarget(width, height) {
    const texture = createTexture(gl.LINEAR, gl.CLAMP_TO_EDGE);
    if (useFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, framebuffer, width, height };
  }

  function freeTargets() {
    if (!targets) return;
    for (const target of Object.values(targets)) {
      if (!target.texture) continue;
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    }
    targets = null;
  }

  function ensureTargets(width, height) {
    if (targets && targets.field.width === width && targets.field.height === height) return;
    freeTargets();
    resetUnpack();
    let field = createTarget(width, height);
    if (useFloat && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteTexture(field.texture);
      gl.deleteFramebuffer(field.framebuffer);
      useFloat = false;
      field = createTarget(width, height);
    }
    const w1 = Math.max(4, Math.ceil(width / 4));
    const h1 = Math.max(4, Math.ceil(height / 4));
    const w2 = Math.max(4, Math.ceil(w1 / 2));
    const h2 = Math.max(4, Math.ceil(h1 / 2));
    targets = {
      field,
      fieldTemp: createTarget(width, height),
      wide1: createTarget(w1, h1),
      wide1Temp: createTarget(w1, h1),
      wide2: createTarget(w2, h2),
      wide2Temp: createTarget(w2, h2),
    };
  }

  // Farben
  let shallow;
  let deep;
  let foamColor;

  function setTheme(theme = DEFAULT_THEME) {
    shallow = parseColor(theme.waterShallow, DEFAULT_THEME.waterShallow);
    deep = parseColor(theme.waterDeep, DEFAULT_THEME.waterDeep);
    foamColor = parseColor(theme.foam, DEFAULT_THEME.foam);
  }
  setTheme(DEFAULT_THEME);

  const clampCell = (v) => (v > 0 ? (v < WORLD - 0.001 ? v : WORLD - 0.001) : 0);

  function upload(instances, n) {
    gl.bindBuffer(gl.ARRAY_BUFFER, instances.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, instances.data.byteLength, gl.DYNAMIC_DRAW);
    if (n > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances.data, 0, n * STRIDE);
  }

  // Kopiert die Partikel in den Instanzpuffer und führt den Schaum nach.
  function updateParticles(sim, time) {
    if (sim !== lastSim) {
      resetFoam();
      lastSim = sim;
    }
    const n = Math.min(sim.count, MAX_PARTICLES);
    let dt = lastTime === null ? 0 : time - lastTime;
    dt = dt > 0 ? Math.min(dt, 0.1) : 0;
    lastTime = time;
    const advance = dt > 0; // ohne Zeitfortschritt wird nur abgelesen
    const decay = Math.exp(-dt / 1.1);
    const old = grid;
    const next = gridNext;
    if (advance) next.fill(0);
    const { x, y, vx, vy, state } = sim;

    for (let i = 0; i < n; i++) {
      const px = x[i];
      const py = y[i];
      const u = vx[i];
      const v = vy[i];
      const ice = state[i] === 1;
      let foam = 0;
      let sheet = 0;
      if (!ice) {
        // Fällt es gerade aus der Wolke?
        let drop = 0;
        if (rain.strength > 0.01) {
          const rx = px - rain.x;
          const ry = py - rain.y;
          const below = -(rx * rain.ux + ry * rain.uy);
          const side = Math.abs(rx * rain.uy - ry * rain.ux);
          if (below > -2 && side < 10) {
            const fall = -(u * (px - CX) + v * (py - CY)) / (Math.hypot(px - CX, py - CY) || 1);
            drop = rain.strength * Math.max(0, Math.min(1, (fall - 9) / 6, (10 - side) / 3));
          }
        }
        // Zurückverfolgen: wo war dieses Wasser im letzten Bild?
        let gx = clampCell(px - u * dt);
        let gy = clampCell(py - v * dt);
        let ix = gx | 0;
        let iy = gy | 0;
        let fx = gx - ix;
        let fy = gy - iy;
        let a = (iy * GRID + ix) * 4;
        let b = a + CELL;
        let w00 = (1 - fx) * (1 - fy);
        let w10 = fx * (1 - fy);
        let w01 = (1 - fx) * fy;
        let w11 = fx * fy;
        const mass = old[a] * w00 + old[a + 4] * w10 + old[b] * w01 + old[b + 4] * w11;
        // Nachbarn im Umkreis von etwa zwei Zellen: einzeln < 3, Schleier und Fäden 4–14, Meer > 20
        const nx = Math.min(WORLD - 1, Math.max(1, (gx + 0.5) | 0));
        const ny = Math.min(WORLD - 1, Math.max(1, (gy + 0.5) | 0));
        let around = 0;
        for (let row = (ny - 1) * CELL; row <= (ny + 1) * CELL; row += CELL) {
          around += old[row + (nx - 1) * 4] + old[row + nx * 4] + old[row + (nx + 1) * 4];
        }
        sheet = drop > 0.05 ? -drop : Math.max(0, Math.min(1, (around - 1.9) / 2.2, (22 - around) / 8));
        if (mass > 1e-4) {
          foam = (old[a + 1] * w00 + old[a + 5] * w10 + old[b + 1] * w01 + old[b + 5] * w11) / mass;
        }
        if (advance) {
          foam *= decay;
          if (mass > 0.25) {
            const du = u - (old[a + 2] * w00 + old[a + 6] * w10 + old[b + 2] * w01 + old[b + 6] * w11) / mass;
            const dv = v - (old[a + 3] * w00 + old[a + 7] * w10 + old[b + 3] * w01 + old[b + 7] * w11) / mass;
            const jolt2 = du * du + dv * dv;
            if (jolt2 > 100) foam = Math.max(foam, (Math.sqrt(jolt2) - 10) / 18); // Aufprall, Verwirbelung
          }
          const speed2 = u * u + v * v;
          if (speed2 > 1156) foam = Math.max(foam, (Math.sqrt(speed2) - 34) / 80); // Fahrtwind
          if (foam > 1) foam = 1;
          // An der neuen Position ablegen
          gx = clampCell(px);
          gy = clampCell(py);
          ix = gx | 0;
          iy = gy | 0;
          fx = gx - ix;
          fy = gy - iy;
          a = (iy * GRID + ix) * 4;
          b = a + CELL;
          w00 = (1 - fx) * (1 - fy);
          w10 = fx * (1 - fy);
          w01 = (1 - fx) * fy;
          w11 = fx * fy;
          next[a] += w00;
          next[a + 1] += w00 * foam;
          next[a + 2] += w00 * u;
          next[a + 3] += w00 * v;
          next[a + 4] += w10;
          next[a + 5] += w10 * foam;
          next[a + 6] += w10 * u;
          next[a + 7] += w10 * v;
          next[b] += w01;
          next[b + 1] += w01 * foam;
          next[b + 2] += w01 * u;
          next[b + 3] += w01 * v;
          next[b + 4] += w11;
          next[b + 5] += w11 * foam;
          next[b + 6] += w11 * u;
          next[b + 7] += w11 * v;
          if (foam > 0.4 && bubbleCount < BUBBLE_MAX && Math.random() < foam * dt * 0.3) {
            const k = bubbleCount++;
            const size = Math.random();
            bubbleX[k] = px + Math.random() - 0.5;
            bubbleY[k] = py + Math.random() - 0.5;
            bubbleR[k] = 0.14 + 0.34 * size * size;
            bubbleAge[k] = 0;
            bubbleLife[k] = 0.5 + Math.random() * 0.9;
          }
        }
      }
      const k = i * STRIDE;
      particleData[k] = px;
      particleData[k + 1] = py;
      particleData[k + 2] = u;
      particleData[k + 3] = v;
      particleData[k + 4] = foam;
      particleData[k + 5] = ice ? 1 : 0;
      particleData[k + 6] = sheet;
    }
    if (advance) {
      grid = next;
      gridNext = old;
      updateBubbles(dt);
    }
    upload(particles, n);
    upload(bubbleInstances, bubbleCount);
    return n;
  }

  // Blasen treiben mit der Strömung, steigen ein wenig auf und vergehen.
  function updateBubbles(dt) {
    for (let k = bubbleCount - 1; k >= 0; k--) {
      let age = bubbleAge[k] + dt;
      const a = ((clampCell(bubbleY[k]) + 0.5) | 0) * CELL + ((clampCell(bubbleX[k]) + 0.5) | 0) * 4;
      const mass = grid[a];
      if (mass > 0.2) {
        const dx = bubbleX[k] - CX;
        const dy = bubbleY[k] - CY;
        const rise = 0.8 / (Math.hypot(dx, dy) || 1);
        bubbleX[k] += (grid[a + 2] / mass + dx * rise) * dt;
        bubbleY[k] += (grid[a + 3] / mass + dy * rise) * dt;
      } else {
        age += dt * 4; // ausserhalb des Wassers rasch weg
      }
      if (age >= bubbleLife[k]) {
        const last = --bubbleCount;
        bubbleX[k] = bubbleX[last];
        bubbleY[k] = bubbleY[last];
        bubbleR[k] = bubbleR[last];
        bubbleAge[k] = bubbleAge[last];
        bubbleLife[k] = bubbleLife[last];
        continue;
      }
      bubbleAge[k] = age;
    }
    for (let k = 0; k < bubbleCount; k++) {
      const o = k * STRIDE;
      bubbleData[o] = bubbleX[k];
      bubbleData[o + 1] = bubbleY[k];
      bubbleData[o + 2] = bubbleR[k];
      bubbleData[o + 3] = 0;
      bubbleData[o + 4] = Math.min(1, bubbleAge[k] / 0.12, (bubbleLife[k] - bubbleAge[k]) / 0.3);
      bubbleData[o + 5] = 2;
      bubbleData[o + 6] = 0;
    }
  }

  function bindTexture(unit, texture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  function drawTo(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
  }

  // Separabler Gauß: target -> temp -> target.
  function blur(target, temp, scale) {
    const { program, u } = programs.blur;
    gl.useProgram(program);
    gl.uniform1i(u.uSrc, 0);
    drawTo(temp);
    bindTexture(0, target.texture);
    gl.uniform2f(u.uStep, scale / target.width, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawTo(target);
    bindTexture(0, temp.texture);
    gl.uniform2f(u.uStep, 0, scale / target.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resize(pxW, pxH) {
    canvasW = Math.max(1, Math.round(pxW));
    canvasH = Math.max(1, Math.round(pxH));
  }

  function render({ sim, camera, time = 0, background, moon }) {
    const width = canvasW || gl.drawingBufferWidth;
    const height = canvasH || gl.drawingBufferHeight;
    if (terrain && terrain.version !== sdfVersion) uploadTerrain();

    // Maßstäbe: Das Feld hat etwa halbe Auflösung, aber nie zu wenige Texel je Zelle.
    const dprX = width / camera.width;
    const px = camera.scale * dprX; // Gerätepixel je Zelle
    const wanted = Math.min(4.5, Math.max(3, px * 0.5));
    const factor = Math.max(1 / 8, Math.min(1, Math.round((wanted / px) * 16) / 16));
    ensureTargets(Math.max(8, Math.round(width * factor)), Math.max(8, Math.round(height * factor)));
    const { field, fieldTemp, wide1, wide1Temp, wide2, wide2Temp } = targets;
    const perCell = (px * field.width) / width; // Feldtexel je Zelle
    const store = useFloat ? 1 : 0.5;

    const toClip = [
      (2 * camera.scale) / camera.width,
      (-2 * camera.scale) / camera.height,
      (2 * camera.ox) / camera.width - 1,
      1 - (2 * camera.oy) / camera.height,
    ];
    // Welt = uv * xy + zw (uv mit Ursprung unten links)
    const toWorld = [
      camera.width / camera.scale,
      -camera.height / camera.scale,
      -camera.ox / camera.scale,
      (camera.height - camera.oy) / camera.scale,
    ];
    const moonX = moon ? moon.x : CX;
    const moonY = moon ? moon.y : CY - 70;
    const moonPower = moon ? (moon.action || 0) * (moon.power ?? 1) : 0;
    const moonRadius = moon?.radius || 20;

    // Regen klingt nach dem Loslassen kurz nach, die letzten Tropfen fallen ja noch.
    const raining = moon?.tool === 'cloud' && moon.action < 0 && moon.cloud > 0;
    const frame = Math.max(0, Math.min(0.1, time - (lastTime ?? time)));
    rain.strength = raining ? 1 : Math.max(0, rain.strength - frame / 0.9);
    if (raining) {
      const r = Math.hypot(moonX - CX, moonY - CY) || 1;
      Object.assign(rain, { x: moonX, y: moonY, ux: (moonX - CX) / r, uy: (moonY - CY) / r });
    }
    const count = sim ? updateParticles(sim, time) : 0;
    updateBall(sim, moon, moonX, moonY, time);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.colorMask(true, true, true, true);
    for (let unit = 0; unit <= 5; unit++) gl.bindSampler(unit, null);

    // 1. Splatten
    const radius = Math.max(SPLAT_RADIUS, 3 / perCell);
    const iceRadius = Math.max(ICE_RADIUS, 3 / perCell);
    const amplitude = (r) => (4 * PARTICLE_SPACING ** 2) / (Math.PI * r * r); // ruhendes Wasser = 1
    drawTo(field);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (count > 0) {
      const { program, u } = programs.splat;
      gl.useProgram(program);
      gl.uniform4fv(u.uToClip, toClip);
      gl.uniform2f(u.uRadius, radius, iceRadius);
      gl.uniform2f(u.uAmp, amplitude(radius), amplitude(iceRadius));
      gl.uniform1f(u.uStore, store);
      gl.bindVertexArray(particles.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }

    // 2. Glätten (etwa 0,36 Zellen Standardabweichung)
    gl.disable(gl.BLEND);
    gl.bindVertexArray(emptyVao);
    blur(field, fieldTemp, Math.min(1.4, Math.max(0.5, (0.36 * perCell) / 1.69)));

    // 3. Grobe Ebenen
    {
      const { program, u } = programs.wide;
      gl.useProgram(program);
      drawTo(wide1);
      bindTexture(0, field.texture);
      bindTexture(4, sdfTexture);
      gl.uniform1i(u.uSrc, 0);
      gl.uniform1i(u.uSdf, 4);
      gl.uniform2f(u.uTexel, 1 / field.width, 1 / field.height);
      gl.uniform4fv(u.uToWorld, toWorld);
      gl.uniform1f(u.uNorm, 1 / (store * 0.7));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    blur(wide1, wide1Temp, 1);
    {
      const { program, u } = programs.down;
      gl.useProgram(program);
      drawTo(wide2);
      bindTexture(0, wide1.texture);
      gl.uniform1i(u.uSrc, 0);
      gl.uniform2f(u.uTexel, 1 / wide1.width, 1 / wide1.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    blur(wide2, wide2Temp, 1.25);

    // 4. Komposition
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    bindTexture(0, background || blackTexture);
    bindTexture(1, field.texture);
    bindTexture(2, wide1.texture);
    bindTexture(3, wide2.texture);
    bindTexture(4, sdfTexture);
    bindTexture(5, noiseTexture);
    {
      const { program, u } = programs.composite;
      gl.useProgram(program);
      gl.uniform1i(u.uBg, 0);
      gl.uniform1i(u.uField, 1);
      gl.uniform1i(u.uWide1, 2);
      gl.uniform1i(u.uWide2, 3);
      gl.uniform1i(u.uSdf, 4);
      gl.uniform1i(u.uNoise, 5);
      gl.uniform2f(u.uCanvas, width, height);
      gl.uniform4fv(u.uToWorld, toWorld);
      gl.uniform2f(u.uTexel, 1 / field.width, 1 / field.height);
      gl.uniform2f(u.uTexel1, 1 / wide1.width, 1 / wide1.height);
      gl.uniform1f(u.uPx, px);
      gl.uniform1f(u.uFieldPx, width / field.width);
      gl.uniform1f(u.uUnstore, 1 / store);
      gl.uniform1f(u.uTime, time % 3600);
      gl.uniform3fv(u.uShallow, shallow);
      gl.uniform3fv(u.uDeep, deep);
      gl.uniform3fv(u.uFoamColor, foamColor);
      gl.uniform4f(u.uMoon, moonX, moonY, moonPower, moonRadius);
      gl.uniform4f(u.uBall, moonX + ball.dx, moonY + ball.dy, ball.r, ball.strength);
      gl.uniform4f(u.uRain, rain.x, rain.y, rain.strength, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 5. Tropfen und Schaumblasen
    if (count > 0) {
      const { program, u } = programs.sprite;
      gl.useProgram(program);
      gl.uniform1i(u.uField, 1);
      gl.uniform1i(u.uSdf, 4);
      gl.uniform4fv(u.uToClip, toClip);
      gl.uniform4f(u.uMoon, moonX, moonY, moonPower, moonRadius);
      gl.uniform1f(u.uPx, px);
      gl.uniform1f(u.uUnstore, 1 / store);
      gl.uniform3fv(u.uShallow, shallow);
      gl.uniform3fv(u.uDeep, deep);
      gl.uniform3fv(u.uFoamColor, foamColor);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(particles.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      if (bubbleCount > 0) {
        gl.bindVertexArray(bubbleInstances.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, bubbleCount);
      }
      gl.disable(gl.BLEND);
    }

    gl.bindVertexArray(null);
    for (let unit = 5; unit >= 0; unit--) bindTexture(unit, null);
  }

  return {
    resize,
    setTheme,
    setTerrain(next) {
      terrain = next;
      sdfVersion = -1;
      resetFoam();
      if (terrain) uploadTerrain();
    },
    render,
  };
}
