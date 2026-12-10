// Szene: tiefer Himmel (Nebel, Sterne, ferne Planeten, Sternschnuppen) und der Planet aus SDF und Materialkarte.
// Teures wird zwischengespeichert: Himmel je Größe/Thema, Planet je Gelände-Version/Kamera.
import { WORLD, CX, CY, SKY_R, DEFAULT_THEME } from '../config.js';
import { MAT } from '../sim/terrain.js';

const N = WORLD + 1;
const PROFILE_N = 512;
const DETAIL_HALF = 66; // Detailbild deckt CX±66 Zellen ab
const DETAIL_PX = 1536;
const STAR_COUNT = 360;
const FIREFLY_COUNT = 46;
const DECO_STRIDE = 14;
const TAU = Math.PI * 2;

// Deko-Formen (Fragment-Shader)
const GRASS = 0;
const FLOWER = 1;
const PEBBLE = 2;
const CRYSTAL = 3;
const SHELL = 4;
const MUSHROOM = 5;

/* ------------------------------------------------------------------ GLSL ------------------------------------------------------------------ */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
`;

const FULLSCREEN_VS = `${HEAD}
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }
`;

const WORLD_FROM_FRAG = `
uniform vec2 uPx;      // Puffergröße
uniform vec2 uCss;     // Viewport in CSS-Pixeln
uniform vec3 uCam;     // ox, oy, scale
vec2 worldPos(){
  vec2 css = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y) * uCss / uPx;
  return (css - uCam.xy) / uCam.z;
}
`;

const SKY_BAKE_FS = `${HEAD}${NOISE}
uniform vec2 uSize;
uniform vec2 uMargin;
uniform vec3 uSky0, uSky1, uNebula, uAccent, uTeal;
uniform float uSeed, uUnit;
uniform vec4 uBody[3];     // x, y, Radius, Art
uniform vec3 uBodyColor[3];
out vec4 outColor;

float stars(vec2 p, float cell, float chance, float size){
  vec2 g = floor(p / cell), f = p - g * cell;
  float h = hash12(g + uSeed);
  if (h > chance) return 0.;
  vec2 c = hash22(g + 3.1) * (cell - 4.) + 2.;
  float b = hash12(g + 9.7);
  return smoothstep(size * (0.6 + b), 0., length(f - c)) * (0.25 + 0.75 * b * b);
}

void main(){
  vec2 view = uSize - 2. * uMargin;
  vec2 p = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) - uMargin;
  float m = min(view.x, view.y);
  vec2 q = (p - view * .5) / m;

  // Grundverlauf: warm-violett hinter dem Planeten, außen tief nachtblau
  float rad = length(q * vec2(.85, 1.));
  vec3 col = mix(uSky1, uSky0, smoothstep(.1, 1.05, rad + q.y * -.18));
  col = mix(col, uSky0 * .62, smoothstep(.7, 1.5, rad));

  // Nebel: verzerrtes Rauschen entlang eines schrägen Bandes
  vec2 s = q * 2.1 + vec2(uSeed * 7.3, uSeed * 3.1);
  vec2 warp = vec2(fbm(s + 1.7), fbm(s + 8.3));
  float n = fbm(s + 2.4 * warp);
  float ang = uSeed * 6.2831;
  vec2 dir = vec2(cos(ang) * .45 + .3, .9);
  float line = dot(q, normalize(dir));
  float band = exp(-pow((line + (warp.x - .5) * .5) / .36, 2.));
  float band2 = exp(-pow((line - .62) / .3, 2.)) * .6;
  float cloud = smoothstep(.34, .82, n) * (band + band2 + .13);
  vec3 hueA = uNebula;
  vec3 hueB = mix(uNebula, vec3(.95, .38, .72), .55);
  vec3 hueC = mix(uNebula, uTeal, .55);
  vec3 neb = mix(hueA, hueB, smoothstep(.42, .72, fbm(s * .7 + 4.)));
  neb = mix(neb, hueC, smoothstep(.5, .75, fbm(s * .55 + 11.)));
  col += neb * cloud * .68;
  // helle Schlieren und dunkle Staubbahnen
  float wisp = pow(max(0., 1. - abs(fbm(s * 1.6 + 3. * warp) - .5) * 5.), 3.);
  col += mix(neb, vec3(1.), .35) * wisp * cloud * .2;
  float dust = smoothstep(.48, .72, fbm(s * 2.3 + warp * 2. + 20.));
  col *= 1. - dust * band * .38;

  // Sternenstaub
  float st = stars(p, 7. * uUnit, .10 + band * .22, .9 * uUnit) * .55
           + stars(p + 91., 23. * uUnit, .22, 1.35 * uUnit) * .8;
  vec3 tint = mix(vec3(.72, .82, 1.), vec3(1., .9, .72), hash12(floor(p / (23. * uUnit))));
  col += tint * st;
  col += mix(neb, vec3(1.), .5) * stars(p + 40., 3.5 * uUnit, band * .25, .7 * uUnit) * .4;

  // Ferne Planeten
  vec3 L = normalize(vec3(-.6, -.65, .48));
  for (int i = 0; i < 3; i++) {
    vec4 b = uBody[i];
    vec3 bc = uBodyColor[i];
    vec2 d = p - b.xy * view;
    float r = b.z * m;
    float len = length(d);
    float halo = exp(-max(0., len - r) / (r * .38)) * step(r - 1., len);
    col += mix(bc, vec3(.6, .75, 1.), .5) * halo * .2;
    // Ring (Koordinaten gekippt und gestaucht)
    float ringA = 0.; vec3 ringC = vec3(0.); float front = 0.;
    if (b.w > .5 && b.w < 1.5) {
      float ca = cos(-.38), sa = sin(-.38);
      vec2 rq = mat2(ca, -sa, sa, ca) * d;
      float rd = length(rq * vec2(1., 3.4)) / r;
      ringA = smoothstep(1.28, 1.36, rd) * smoothstep(2.12, 1.98, rd) * (.55 + .45 * sin(rd * 23.));
      ringC = mix(bc, vec3(1., .93, .8), .55);
      front = step(0., rq.y);
    }
    col = mix(col, ringC, ringA * .5 * (1. - front));
    float cov = clamp(r - len + .5, 0., 1.);
    if (cov > 0.) {
      vec2 u = d / r;
      float z = sqrt(max(0., 1. - dot(u, u)));
      float diff = dot(vec3(u, z), L);
      float bands = fbm(vec2(u.y * (4. + z) + fbm(u * 3. + float(i)) * 1.6, u.x * .9 + float(i) * 5.));
      vec3 body = bc * (.78 + bands * .55);
      if (b.w > 1.5) { // Kraterkugel
        float cr = fbm(u * 4.5 / (z + .45) + 13.);
        body = bc * (.7 + cr * .6) * (1. - .18 * smoothstep(.56, .6, cr) * smoothstep(.68, .6, cr));
      }
      vec3 lit = body * (.14 + .92 * smoothstep(-.25, .85, diff));
      lit += mix(bc, vec3(.7, .85, 1.), .6) * pow(1. - z, 2.5) * .55 * smoothstep(-.4, .6, diff);
      // Luftperspektive: leicht in den Himmel mischen
      col = mix(col, mix(lit, col, .22), cov);
    }
    col = mix(col, ringC, ringA * .62 * front);
  }

  // sanftes Dithering gegen Farbstufen
  col += (hash12(p + .5) - .5) / 190.;
  outColor = vec4(col, 1.);
}
`;

const SKY_FS = `${HEAD}
uniform sampler2D uSky;
uniform vec2 uSkySize;
uniform vec2 uOffset;      // Parallaxe + Rand in Puffer-Pixeln (GL-Koordinaten)
uniform vec4 uShoot;       // Kopf.xy, Schweifende.xy (GL-Koordinaten)
uniform float uShootAlpha, uDpr;
out vec4 outColor;
void main(){
  vec3 col = texture(uSky, (gl_FragCoord.xy + uOffset) / uSkySize).rgb;
  if (uShootAlpha > 0.) {
    vec2 a = uShoot.zw, b = uShoot.xy, p = gl_FragCoord.xy;
    vec2 ab = b - a;
    float t = clamp(dot(p - a, ab) / dot(ab, ab), 0., 1.);
    float d = length(p - a - ab * t) / uDpr;
    float trail = exp(-d * d / (.35 + t * 1.6)) * t * t;
    float head = exp(-length(p - b) / (uDpr * 3.2));
    col += (vec3(.75, .9, 1.) * trail + vec3(1., .95, .85) * head) * uShootAlpha;
  }
  outColor = vec4(col, 1.);
}
`;

const STAR_VS = `${HEAD}
in vec4 aStar;   // x, y (0..1), Größe, Phase
in vec4 aTint;   // Farbe, Tempo
uniform vec2 uPx, uShift;
uniform float uTime, uDpr;
out vec3 vColor;
out float vBig;
void main(){
  vec2 pos = aStar.xy * uPx + uShift * (.6 + aStar.z * .12);
  pos = mod(pos, uPx);
  float tw = .62 + .38 * sin(uTime * aTint.w + aStar.w);
  tw *= .86 + .14 * sin(uTime * aTint.w * 2.7 + aStar.w * 3.);
  vBig = step(3.6, aStar.z);
  vColor = aTint.rgb * tw * (.55 + .45 * min(1., aStar.z / 3.));
  gl_Position = vec4(pos / uPx * 2. - 1., 0., 1.);
  gl_PointSize = aStar.z * uDpr * (vBig > .5 ? 4.2 : 2.1) * (.85 + .15 * tw);
}
`;

const STAR_FS = `${HEAD}
in vec3 vColor;
in float vBig;
out vec4 outColor;
void main(){
  vec2 c = gl_PointCoord * 2. - 1.;
  float r = length(c);
  float v;
  if (vBig > .5) {
    float core = exp(-r * r * 55.);
    float halo = exp(-r * r * 9.) * .3;
    float cross_ = (exp(-abs(c.x) * 22.) + exp(-abs(c.y) * 22.)) * pow(max(0., 1. - r), 2.) * .75;
    v = core + halo + cross_;
  } else {
    v = exp(-r * r * 9.) + exp(-r * r * 2.6) * .16;
  }
  v *= smoothstep(1., .75, r);
  outColor = vec4(vColor * v, 0.);
}
`;

const PLANET_BAKE_FS = `${HEAD}${NOISE}${WORLD_FROM_FRAG}
uniform sampler2D uSdf, uMatA, uMatB, uGlow, uProfile, uDetail;
uniform vec3 uSoil, uSoilDeep, uRim, uRock, uAccent, uTeal;
out vec4 outColor;

const vec2 C = vec2(${CX}.0, ${CY}.0);
const vec2 LIGHT = vec2(-.6, -.8);

float sdf(vec2 w){ return texture(uSdf, (w + .5) / ${N}.0).r; }

// x: F2-F1 (Fuge), y: Zellzufall, zw: Vektor zur Zellmitte
vec4 voro(vec2 x){
  vec2 i = floor(x), f = fract(x);
  float f1 = 8., f2 = 8., id = 0.; vec2 rel = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    vec2 g = vec2(k, j);
    vec2 r = g + hash22(i + g) * .8 + .1 - f;
    float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; id = hash12(i + g + 7.7); rel = r; }
    else if (d < f2) f2 = d;
  }
  return vec4(sqrt(f2) - sqrt(f1), id, rel);
}

// verstreute runde Körner
float grains(vec2 x, float chance, float size){
  vec2 g = floor(x), f = x - g;
  float h = hash12(g + 5.3);
  if (h > chance) return 0.;
  return smoothstep(size, size * .45, length(f - .25 - hash22(g) * .5)) * (.5 + .5 * fract(h * 17.3));
}

float band(float s, float at){ return smoothstep(at - .22, at + .22, s); }

void main(){
  vec2 w = worldPos();
  float unit = uCss.x / uPx.x / uCam.z;   // Welteinheiten je Pufferpixel
  vec2 uv = (w + .5) / ${N}.0;
  float d = texture(uSdf, uv).r;
  float alpha = clamp(.5 - d / unit, 0., 1.);
  vec2 p = w - C;
  float r = length(p);
  vec2 radial = r > 1e-3 ? p / r : vec2(0., -1.);

  // Atmosphärenschein
  vec4 atm = vec4(0.);
  if (alpha < 1.) {
    float gd = texture(uGlow, uv).r;
    float g = (exp(-gd / 1.7) * .38 + exp(-gd / 7.) * .2) * smoothstep(23., 9., gd);
    g *= .78 + .42 * dot(radial, LIGHT);
    vec3 ac = mix(vec3(.34, .52, 1.), uTeal, .5);
    atm = vec4(ac * g, g * .3);
    float enclosed = smoothstep(.4, .75, texture(uMatB, uv).b);
    if (enclosed > 0.) {
      vec4 cv = voro(w * .33 + 11.);
      vec3 cave = mix(uSoilDeep * .85, uSoil * .55, smoothstep(.25, .8, fbm(w * .14)));
      cave *= (.88 + .24 * cv.y) * (1. - dot(cv.zw, -LIGHT) * .16) * mix(.78, 1., smoothstep(.02, .14, cv.x));
      cave *= .5 + .5 * smoothstep(0., 2.8, d);   // Schatten an den Wänden
      cave += uTeal * .09 * smoothstep(.55, .85, fbm(w * .2 + 7.));
      atm = mix(atm, vec4(cave, 1.), enclosed);
    }
  }
  if (alpha <= 0.) { outColor = atm; return; }

  float a = atan(p.y, p.x);
  float Rs = texture(uProfile, vec2(a / 6.2831853 + .5, .5)).r;
  float depth = max(0., -d);
  // Tief innen springt das Distanzfeld (Aushöhlungen erneuern nur ihr Umfeld, mind. 8 Zellen weit):
  // alle Tiefenverläufe müssen bis dahin gesättigt sein, sonst entsteht eine harte Kante.
  float dcap = min(depth, 8.);
  vec2 g = vec2(sdf(w + vec2(.55, 0.)) - sdf(w - vec2(.55, 0.)), sdf(w + vec2(0., .55)) - sdf(w - vec2(0., .55)));
  vec2 n = normalize(g + radial * 2e-3);
  float up = dot(n, radial);

  // Material: weich gemischt, Grenzen durch Rauschen verbogen
  vec2 jit = vec2(vnoise(w * .55), vnoise(w * .55 + 31.)) - .5 + (vec2(vnoise(w * 1.9), vnoise(w * 1.9 + 9.)) - .5) * .5;
  vec2 muv = (w + .5 + jit * 2.1) / ${N}.0;
  vec4 mA = texture(uMatA, muv);
  vec2 mB = texture(uMatB, muv).rg;
  mA = pow(mA, vec4(3.)); mB = pow(mB, vec2(3.));
  float total = max(1e-4, dot(mA, vec4(1.)) + mB.x + mB.y);
  mA /= total; mB /= total;

  // Erdschichten: Tiefe unter der mittleren Oberfläche, wellig
  float s = Rs - r + (fbm(p * .085 + 3.) - .5) * 8. + sin(a * 9. + fbm(p * .05) * 6.) * .7;
  vec3 c0 = uSoil * 1.12;
  vec3 c1 = mix(uSoil, uSoilDeep, .26) * vec3(1.08, .96, .94);
  vec3 c2 = mix(uSoil, uSoilDeep, .55) * vec3(.92, .96, 1.12);
  vec3 c3 = mix(uSoil, uSoilDeep, .82);
  vec3 c4 = mix(uSoilDeep, uAccent * .55, .3);
  vec3 soil = mix(c0, c1, band(s, 5.5));
  soil = mix(soil, c2, band(s, 13.));
  soil = mix(soil, c3, band(s, 22.5));
  soil = mix(soil, c4, smoothstep(30., 38., s));
  // Schichtfugen: heller Saum unter, Schatten über jeder Grenze
  for (int i = 0; i < 3; i++) {
    float at = i == 0 ? 5.5 : i == 1 ? 13. : 22.5;
    float x = s - at;
    soil += vec3(.07, .055, .06) * exp(-pow((x - .55) / .32, 2.));
    soil *= 1. - .2 * exp(-pow((x + .45) / .55, 2.));
  }
  float speck = vnoise(w * 1.3);
  float speck2 = vnoise(w * .6 + 17.);
  float light = grains(w * 1.25, .3, .3), dark = grains(w * 1.05 + 31.7, .32, .34);
  soil *= .94 + .12 * speck2;
  soil += vec3(.07, .055, .05) * light - vec3(.04) * dark;

  vec4 v = voro(w * .4 + (vec2(vnoise(w * .3), vnoise(w * .3 + 5.)) - .5) * .8);
  float facet = dot(v.zw, -LIGHT);   // Zellfläche: zum Licht hin heller

  // Tief im Inneren zeigt jedes harte Gestein Schichten statt Brocken
  float core = smoothstep(4.5, 7., dcap + (vnoise(w * .27 + 12.) - .5) * 2.);
  vec3 col = soil * mA.x;
  if (mA.y > .002) {
    vec3 rock = uRock * (.86 + .16 * v.y) * (.8 + .36 * vnoise(w * .14 + 2.));
    rock = mix(rock, rock * vec3(1.08, .95, 1.05), smoothstep(.35, .7, vnoise(w * .21 + 7.)));
    rock *= 1. - facet * .24;
    float joint = smoothstep(.02, .16, v.x);
    rock *= mix(.76 + .2 * vnoise(w * .6), 1., joint);
    rock += vec3(.055) * smoothstep(.2, .11, v.x) * joint * step(0., facet);
    rock = mix(rock, rock * .45 + uSoilDeep * .5, smoothstep(5., 28., s));
    rock *= .9 + .12 * speck2 + .1 * speck;
    rock += vec3(.05) * light;
    vec3 strata = mix(soil, soil * .55 + uRock * .26, .5) * mix(.93, 1., joint) * (1. - facet * .07);
    col += mix(rock, strata, core) * mA.y;
  }
  if (mA.z > .002) {
    vec3 sand = mix(vec3(.93, .76, .55), uAccent, .32);
    float rip = sin((r + fbm(w * .22) * 5.) * 2.9);
    sand *= .94 + .075 * smoothstep(.2, .9, rip) - .05 * smoothstep(-.4, -.95, rip);
    sand = mix(sand, mix(sand, uSoil, .62), smoothstep(2.2, 9., s));
    sand = mix(sand, soil, smoothstep(9., 16., s));
    sand += vec3(.14) * grains(w * 1.9 + 3., .4, .24) - vec3(.09) * grains(w * 1.6 + 8., .3, .28);
    col += sand * mA.z;
  }
  if (mA.w > .002) {
    vec3 snow = vec3(.9, .94, 1.);
    vec3 ice = vec3(.56, .69, .93) * (.92 + .14 * v.y) * (1. - facet * .18);
    ice += vec3(.07, .09, .11) * smoothstep(.1, .02, v.x);
    snow = mix(snow, ice, smoothstep(1.8, 4.2, depth + (vnoise(w * .5) - .5) * 2.));
    snow = mix(snow, mix(uRock, vec3(.25, .33, .62), .55) * (.8 + .25 * v.y) * (1. - facet * .2), smoothstep(8., 15., s));
    snow += vec3(.5) * grains(w * 1.7 + 8., .14, .2);
    col += snow * mA.w;
  }
  if (mB.x > .002) {
    vec3 bas = vec3(.19, .15, .25) * (.8 + .4 * v.y) * (1. - facet * .35);
    float crack = smoothstep(.12, .02, v.x);
    float heat = smoothstep(1.2, 5., depth) * smoothstep(.38, .74, fbm(w * .21 + 40.));
    bas *= 1. - crack * .5;
    heat *= 1. - .72 * core;
    bas += vec3(1., .42, .16) * (crack * heat * 1.1 + smoothstep(.3, .0, v.x) * heat * .22);
    vec3 strata = mix(soil, vec3(.36, .27, .44), .32) * 1.1 * mix(.9, 1., 1. - crack) + vec3(1., .42, .16) * crack * heat * .45;
    col += mix(bas, strata, core * .86) * mB.x;
  }
  if (mB.y > .002) {
    vec3 brass = vec3(.74, .54, .25);
    float brushed = vnoise(vec2(r * 4.5, a * 40.));
    brass *= .86 + .26 * brushed;
    brass += vec3(.3, .24, .1) * pow(.5 + .5 * sin((w.x * .8 + w.y * 1.3) * 1.1), 6.);
    vec2 cell = fract(w / 2.6) - .5;
    float rivet = length(cell) * 2.6;
    float deep = smoothstep(.55, .85, depth);
    brass = mix(brass, brass * .55, smoothstep(.46, .34, rivet) * deep);
    brass += vec3(.35, .3, .18) * smoothstep(.24, .1, length(cell * 2.6 + vec2(.09))) * deep;
    col += brass * mB.y;
  }

  // Details (Steine, Wurzeln, Kristalle) unter der Randschicht
  vec2 duv = (w - C + ${DETAIL_HALF}.0) / ${DETAIL_HALF * 2}.0;
  if (duv.x > 0. && duv.x < 1. && duv.y > 0. && duv.y < 1.) {
    vec4 det = textureGrad(uDetail, duv, vec2(unit / ${DETAIL_HALF * 2}.0, 0.), vec2(0., unit / ${DETAIL_HALF * 2}.0));
    float k = smoothstep(.7, 2.1, depth) * (1. - mB.x * (1. - core * .86) - mB.y) * (1. - mA.y * .45 * (1. - core));
    k *= 1. - mA.w * (1. - smoothstep(3.6, 6., depth));   // Schneekappe bleibt sauber
    col = det.rgb * k + col * (1. - det.a * k);
  }

  // Randschicht je nach vorherrschendem Material
  float mSoil = mA.x, mRock = mA.y, mSand = mA.z, mSnow = mA.w;
  float best = max(max(max(mSoil, mRock), max(mSand, mSnow)), max(mB.x, mB.y));
  float wob = vnoise(w * 1.15);
  float scallop = abs(sin(a * 62. + vnoise(w * .6) * 2.4));
  float soft = unit * 1.2;
  if (best == mSoil) {
    float hollow = texture(uMatB, uv).b;
    float upness = smoothstep(.05, .55, up) * (1. - .4 * hollow);
    float th = (1.15 + wob * .85 + scallop * .55) * upness;
    float inGrass = smoothstep(th + soft, th - soft, depth) * step(.05, th);
    float under = smoothstep(th + 1.7, th, depth) * upness;
    col *= 1. - .3 * under * (1. - inGrass);
    vec3 lo = mix(uRim * .52, uSoilDeep, .2);
    vec3 grass = mix(lo, uRim, smoothstep(th, th * .45, depth));
    grass = mix(grass, mix(uRim, vec3(1., 1., .78), .42), smoothstep(.55, .18, depth));
    grass *= .92 + .16 * vnoise(w * 1.4 + 3.);
    grass = mix(grass, grass * vec3(.42, .5, .68), hollow);
    col = mix(col, grass, inGrass);
    col += mix(uSoil, vec3(1.), .35) * .22 * smoothstep(.65, .1, depth) * (1. - upness);
  } else if (best == mSnow) {
    float upness = smoothstep(-.25, .35, up);
    float drip = pow(.5 + .5 * sin(a * 51. + sin(a * 17.) * 2.5), 5.);
    float th = (1.5 + wob * .8 + drip * 1.5) * upness;
    float inCap = smoothstep(th + soft, th - soft, depth) * step(.05, th);
    col *= 1. - .22 * smoothstep(th + 1.2, th, depth) * (1. - inCap) * upness;
    vec3 cap = mix(vec3(.66, .76, .98), vec3(.97, .985, 1.), smoothstep(th, th * .35, depth));
    col = mix(col, cap, inCap);
  } else if (best == mSand) {
    float th = .85 + wob * .5;
    col = mix(col, mix(vec3(1., .91, .7), uAccent, .2), smoothstep(th + soft, th - soft, depth) * smoothstep(-.1, .4, up) * .85);
    col += vec3(.16, .13, .08) * smoothstep(.5, .1, depth);
  } else if (best == mRock) {
    col = mix(col, mix(uRock, vec3(1.), .38), smoothstep(.75, .2, depth) * (.55 + .45 * smoothstep(-.2, .8, up)));
    float moss = smoothstep(.52, .66, vnoise(w * .3 + 21.)) * smoothstep(.55, .85, up);
    float th = (.7 + scallop * .7 + wob * .5) * moss;
    col = mix(col, mix(uRim * .82, uRim, smoothstep(th, 0., depth)), smoothstep(th + soft, th - soft, depth) * step(.05, th));
  } else if (best == mB.x) {
    col *= 1. - .25 * smoothstep(1.4, .5, depth);
    col = mix(col, vec3(.5, .44, .66), smoothstep(.55, .15, depth) * (.5 + .5 * clamp(up, 0., 1.)));
  } else {
    float lit = dot(n, LIGHT);
    col = mix(col, lit > -.1 ? vec3(1., .87, .52) : vec3(.4, .26, .14), smoothstep(.62, .3, depth) * clamp(.4 + abs(lit), 0., 1.));
    col *= 1. - .28 * smoothstep(.2, 0., abs(depth - .78));
  }

  // Ruhe im Inneren: unter der Rinde weniger Kontrast, damit Ziele und Wasser führen
  float inner = smoothstep(3., 8., dcap) * (1. - mB.y);
  vec3 calm = mix(uSoilDeep, uSoil, .22) * .96;
  col = mix(col, calm + (col - calm) * .56, inner);

  // Licht: Kante zur Lichtseite hell, abgewandte dunkel; dazu Kugelschattierung
  float edge = exp(-dcap / 2.6);
  col *= 1. + dot(n, LIGHT) * .24 * edge;
  vec2 q = p / max(Rs, 20.) * .9;
  vec3 N3 = vec3(q, sqrt(max(0., 1. - dot(q, q))));
  float diff = dot(N3, normalize(vec3(LIGHT * .85, .72)));
  float shade = .66 + .46 * smoothstep(-.45, 1., diff);
  col *= mix(shade, 1., edge * .45);
  col = mix(col, col * vec3(.72, .76, 1.18), clamp(-diff * .7 + .08, 0., .6) * (1. - edge * .5));
  // glimmender Planetenkern
  col += uAccent * (.09 * exp(-r * r / 34.) + .035 * exp(-r / 10.)) * (1. - mB.y);

  outColor = vec4(col * alpha, alpha) + atm * (1. - alpha);
}
`;

const PLANET_FS = `${HEAD}${WORLD_FROM_FRAG}
uniform sampler2D uPlanet, uSdf;
uniform vec3 uMoonColor;
uniform vec3 uMoon;     // x, y, Stärke
out vec4 outColor;
float sdf(vec2 w){ return texture(uSdf, (w + .5) / ${N}.0).r; }
void main(){
  vec4 c = texelFetch(uPlanet, ivec2(gl_FragCoord.xy), 0);
  vec2 w = worldPos();
  float d = sdf(w);
  if (d > -2.4 && d < .6) {
    vec2 n = vec2(sdf(w + vec2(.6, 0.)) - sdf(w - vec2(.6, 0.)), sdf(w + vec2(0., .6)) - sdf(w - vec2(0., .6)));
    vec2 to = uMoon.xy - w;
    float dist = length(to);
    float facing = max(0., dot(n / max(1e-4, length(n)), to / max(dist, 1e-3)));
    float rim = smoothstep(-2.4, -.2, d) * smoothstep(.6, -.05, d);
    c.rgb += uMoonColor * rim * facing * facing * exp(-dist / 34.) * uMoon.z * (.25 + .75 * c.a);
  }
  outColor = c;
}
`;

const DECO_VS = `${HEAD}
in vec2 aCorner;
in vec4 aPos;     // Fußpunkt, Normale
in vec4 aShape;   // Breite, Höhe, Art, Phase
in vec3 aColor, aColor2;
uniform vec2 uCss;
uniform vec3 uCam;
uniform vec4 uMoon;   // x, y, Kraft, Radius
uniform float uTime;
out vec2 vLocal;
out vec3 vColor, vColor2;
out float vSway;
flat out int vType;
flat out vec3 vDim;   // Breite, Höhe, Phase
void main(){
  vec2 n = aPos.zw, t = vec2(-n.y, n.x);
  int type = int(aShape.z + .5);
  float width = aShape.x, height = aShape.y, ph = aShape.w;
  vec2 toMoon = uMoon.xy - aPos.xy;
  float dm = max(length(toMoon), 1e-3);
  float pull = uMoon.z * exp(-dm * dm / (uMoon.w * uMoon.w * 1.1));
  float sway = 0.;
  if (type == ${GRASS} || type == ${FLOWER}) {
    sway = sin(uTime * 1.7 + ph * 6.28 + aPos.x * .23) * .13 + sin(uTime * .63 + aPos.y * .19) * .09;
    sway += dot(toMoon / dm, t) * pull * .85;
    sway *= height;
    height *= 1. + max(-.25, dot(toMoon / dm, n) * pull * .45);
  }
  float pad = (type == ${MUSHROOM} || type == ${CRYSTAL}) ? .8 : .22;
  vec2 local = vec2(aCorner.x * (width + 2. * pad), mix(-.45, height + pad, aCorner.y));
  local.x += sign(aCorner.x) * abs(sway);
  vec2 world = aPos.xy + t * local.x + n * local.y;
  vec2 css = world * uCam.z + uCam.xy;
  gl_Position = vec4(css.x / uCss.x * 2. - 1., 1. - css.y / uCss.y * 2., 0., 1.);
  vLocal = local; vColor = aColor; vColor2 = aColor2; vSway = sway; vType = type;
  vDim = vec3(width, height, ph);
}
`;

const DECO_FS = `${HEAD}
uniform float uTime, uUnit;
in vec2 vLocal;
in vec3 vColor, vColor2;
in float vSway;
flat in int vType;
flat in vec3 vDim;
out vec4 outColor;
float cover(float d){ return clamp(.5 - d / uUnit, 0., 1.); }
void main(){
  float W = vDim.x, H = vDim.y, ph = vDim.z;
  vec2 q = vLocal;
  float t = clamp(q.y / H, 0., 1.);
  q.x -= vSway * t * t;
  vec3 col = vColor;
  float a = 0.;
  vec3 glow = vec3(0.);

  if (vType == ${GRASS}) {
    float d = 1e3, tip = 0.;
    for (int k = 0; k < 5; k++) {
      float fk = float(k) - 2.;
      float h = H * (1. - .17 * abs(fk) + .16 * sin(ph * 37. + fk * 5.));
      float u = clamp(q.y / h, 0., 1.);
      float cx = fk * W * .1 + (fk * W * .2 + .13 * sin(ph * 19. + fk * 3.)) * u * u;
      float wd = .14 * (1. - u * .9);
      float dk = max(abs(q.x - cx) - wd, max(q.y - h, -.4 - q.y));
      if (dk < d) { d = dk; tip = u; }
    }
    a = cover(d);
    col = mix(vColor, vColor2, tip);
  } else if (vType == ${FLOWER}) {
    float sx = .1 * sin(t * 3. + ph * 6.);
    float stem = max(abs(q.x - sx) - .065, max(q.y - H, -.4 - q.y));
    vec2 f = q - vec2(.1 * sin(3. + ph * 6.), H);
    float ang = atan(f.y, f.x) + ph * 6. + sin(uTime * .8 + ph * 9.) * .2;
    float petal = length(f) - W * .5 * (.72 + .28 * abs(cos(ang * 2.5)));
    float mid = length(f) - W * .17;
    a = cover(stem);
    col = vColor;
    float ap = cover(petal);
    col = mix(col, mix(vColor2, vec3(1.), .35 * smoothstep(W * .45, 0., length(f))), ap);
    a = max(a, ap);
    col = mix(col, vec3(1., .82, .38), cover(mid));
    glow = vColor2 * exp(-dot(f, f) / (W * W * .5)) * .16;
  } else if (vType == ${PEBBLE}) {
    vec2 e = vec2(q.x / (W * .5), (q.y - H * .25) / (H * .65));
    float d = (length(e) - 1.) * min(W * .5, H * .65);
    a = cover(d);
    float lit = dot(e, vec2(-.45, .75));
    col = mix(vColor, vColor2, smoothstep(-.4, .9, lit));
  } else if (vType == ${CRYSTAL}) {
    float lean = (ph - .5) * .5;
    float x = q.x - q.y * lean;
    float hw = W * .5 * min(1., (H - q.y) / (H * .36));
    float d = max(abs(x) - hw, max(q.y - H, -.35 - q.y));
    a = cover(d);
    col = x < -.04 * W ? vColor2 : x < W * .2 ? mix(vColor, vColor2, .35) : vColor * .72;
    col = mix(col, vec3(1.), cover(max(abs(x + W * .06) - .045, -d - .09)) * .6);
    float pulse = .65 + .35 * sin(uTime * 1.9 + ph * 20.);
    vec2 f = q - vec2(H * .5 * lean, H * .55);
    glow = vColor2 * exp(-dot(f, f) / (H * H * .22)) * .3 * pulse;
    float spark = pow(max(0., sin(uTime * .9 + ph * 43.)), 40.);
    vec2 s = q - vec2(H * lean, H * .92);
    glow += vec3(1.) * spark * (exp(-abs(s.x) * 14. - abs(s.y) * 4.) + exp(-abs(s.y) * 14. - abs(s.x) * 4.));
  } else if (vType == ${SHELL}) {
    vec2 f = vec2(q.x, q.y + .08);
    float ang = atan(f.y, f.x);
    float d = max(length(f) - W * .5 * (.93 + .07 * abs(sin(ang * 6.))), -f.y);
    a = cover(d);
    col = mix(vColor, vColor2, smoothstep(.2, .9, abs(sin(ang * 6.))));
    col = mix(col, vec3(1.), smoothstep(W * .1, W * .5, length(f)) * .25);
  } else {
    float stem = max(abs(q.x) - W * .13 * (1. + .35 * (1. - t)), max(q.y - H * .55, -.35 - q.y));
    vec2 e = vec2(q.x / (W * .55), (q.y - H * .52) / (H * .5));
    float cap = max((length(e) - 1.) * min(W * .55, H * .5), H * .5 - q.y);
    a = cover(stem);
    col = vec3(.95, .9, .82);
    float ac = cover(cap);
    vec3 cc = mix(vColor, vColor2, smoothstep(0., .9, e.y));
    float dots = min(min(length(e - vec2(-.4, .42)), length(e - vec2(.3, .62))), length(e - vec2(.5, .18)));
    cc = mix(cc, vec3(1., .97, .9), smoothstep(.2, .13, dots));
    col = mix(col, cc, ac);
    a = max(a, ac);
    vec2 f = q - vec2(0., H * .6);
    glow = vColor2 * exp(-dot(f, f) / (W * W * .8)) * (.28 + .07 * sin(uTime * 1.3 + ph * 11.));
  }
  // Kanten der Quads nie sichtbar werden lassen
  if (a <= 0. && dot(glow, glow) < 1e-6) discard;
  glow *= smoothstep(-.45, .1, vLocal.y);
  outColor = vec4(col * a + glow, a);
}
`;

const FLY_VS = `${HEAD}
in vec4 aFly;     // Fußpunkt, Normale
in vec4 aParam;   // Höhe, Phase, Tempo, Größe
uniform vec2 uCss;
uniform vec3 uCam;
uniform vec4 uMoon;
uniform float uTime, uDpr;
out float vAlpha;
void main(){
  vec2 n = aFly.zw, t = vec2(-n.y, n.x);
  float ph = aParam.y, sp = aParam.z;
  vec2 w = aFly.xy + n * (aParam.x + sin(uTime * sp * .7 + ph * 2.) * 1.4) + t * (sin(uTime * sp * .4 + ph) * 3.2 + sin(uTime * sp + ph * 3.) * .7);
  vec2 to = uMoon.xy - w;
  w += to / max(length(to), 1e-3) * uMoon.z * 3.5 * exp(-dot(to, to) / (uMoon.w * uMoon.w));
  vec2 css = w * uCam.z + uCam.xy;
  gl_Position = vec4(css.x / uCss.x * 2. - 1., 1. - css.y / uCss.y * 2., 0., 1.);
  vAlpha = pow(.5 + .5 * sin(uTime * sp * 1.6 + ph * 5.), 2.) * .85 + .1;
  gl_PointSize = aParam.w * uCam.z * uDpr * (.75 + .35 * vAlpha);
}
`;

const FLY_FS = `${HEAD}
uniform vec3 uColor;
in float vAlpha;
out vec4 outColor;
void main(){
  vec2 c = gl_PointCoord * 2. - 1.;
  float r2 = dot(c, c);
  float v = (exp(-r2 * 28.) + exp(-r2 * 5.) * .28) * smoothstep(1., .5, r2);
  outColor = vec4(uColor * v * vAlpha, 0.);
}
`;

/* ------------------------------------------------------------- Hilfsfunktionen ------------------------------------------------------------- */

function compile(gl, vsSource, fsSource) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vsSource],
    [gl.FRAGMENT_SHADER, fsSource],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    // Bei verlorenem Kontext nicht werfen: main.js baut nach der Wiederkehr ohnehin alles neu auf.
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(`Szene-Shader: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`Szene-Programm: ${gl.getProgramInfoLog(program)}`);
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveUniform(program, i).name.replace(/\[0\]$/, '');
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, u: uniforms };
}

function rgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const v = parseInt(full, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const css = (c, alpha = 1) =>
  `rgba(${Math.round(Math.min(1, c[0]) * 255)},${Math.round(Math.min(1, c[1]) * 255)},${Math.round(Math.min(1, c[2]) * 255)},${alpha})`;

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Exakte quadratische Distanztransformation (Felzenszwalb) in einer Dimension.
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

// Abstand jedes Knotens zum nächsten festen Knoten, nahe der Oberfläche durch die genaue SDF ersetzt.
function glowDistance(sdf, out) {
  const grid = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) grid[i] = sdf[i] < 0 ? 0 : 1e9;
  const f = new Float64Array(N);
  const d = new Float64Array(N);
  const v = new Int32Array(N);
  const z = new Float64Array(N + 1);
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) f[y] = grid[y * N + x];
    edt1d(f, N, d, v, z);
    for (let y = 0; y < N; y++) grid[y * N + x] = d[y];
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) f[x] = grid[y * N + x];
    edt1d(f, N, d, v, z);
    for (let x = 0; x < N; x++) {
      const s = sdf[y * N + x];
      out[y * N + x] = s < 3 ? Math.max(0, s) : Math.min(60, Math.max(3, Math.sqrt(d[x])));
    }
  }
}

// Materialkarte als Gewichte; Knoten knapp außerhalb übernehmen das Material des tiefsten Nachbarn.
function materialWeights(terrain, a, b) {
  const { sdf, mat } = terrain;
  a.fill(0);
  b.fill(0);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      let m = mat[i];
      if (sdf[i] > 0 && sdf[i] < 4) {
        let best = sdf[i];
        for (let dy = -3; dy <= 3; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= N) continue;
          for (let dx = -3; dx <= 3; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= N) continue;
            const j = yy * N + xx;
            if (sdf[j] < best) {
              best = sdf[j];
              m = mat[j];
            }
          }
        }
      }
      if (m <= MAT.SNOW) a[i * 4 + m] = 255;
      else if (m === MAT.BASALT) b[i * 4] = 255;
      else if (m === MAT.BRASS) b[i * 4 + 1] = 255;
      else a[i * 4] = 255;
      b[i * 4 + 3] = 255;
    }
  }
}

// Hohlräume ohne Verbindung zum All (Flutfüllung vom Weltrand); angrenzendes Gestein zählt mit.
function enclosedNodes(sdf) {
  const open = new Uint8Array(N * N);
  const stack = new Int32Array(N * N);
  let top = 0;
  const visit = (i) => {
    if (open[i] || sdf[i] < 0) return;
    open[i] = 1;
    stack[top++] = i;
  };
  for (let k = 0; k < N; k++) {
    visit(k);
    visit((N - 1) * N + k);
    visit(k * N);
    visit(k * N + N - 1);
  }
  while (top) {
    const i = stack[--top];
    const x = i % N;
    if (x > 0) visit(i - 1);
    if (x < N - 1) visit(i + 1);
    if (i >= N) visit(i - N);
    if (i < N * (N - 1)) visit(i + N);
  }
  const out = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    if (sdf[i] < 0 || open[i]) continue;
    out[i] = 1;
    for (const d of [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1]) if (sdf[i + d] < 0) out[i + d] = 1;
  }
  return out;
}

// Geglätteter Oberflächenradius je Winkel – Bezugshöhe für die Erdschichten.
function surfaceProfile(terrain, out) {
  const raw = new Float32Array(PROFILE_N);
  for (let i = 0; i < PROFILE_N; i++) {
    const angle = ((i + 0.5) / PROFILE_N) * TAU - Math.PI;
    raw[i] = Math.max(12, terrain.surfaceR(angle));
  }
  let src = raw;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(PROFILE_N);
    const k = 9;
    for (let i = 0; i < PROFILE_N; i++) {
      let sum = 0;
      for (let j = -k; j <= k; j++) sum += src[(i + j + PROFILE_N) % PROFILE_N];
      next[i] = sum / (2 * k + 1);
    }
    src = next;
  }
  out.set(src);
}

// Konturstücke der SDF (Marching Squares) – dort sitzt die Deko, exakt auf der Oberfläche.
function contour(sdf, fn) {
  const pts = [];
  const cross = (a, b, x0, y0, x1, y1) => {
    if (a < 0 !== b < 0) {
      const t = a / (a - b);
      pts.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
  };
  for (let y = 0; y < WORLD; y++) {
    for (let x = 0; x < WORLD; x++) {
      const i = y * N + x;
      const a = sdf[i];
      const b = sdf[i + 1];
      const c = sdf[i + N + 1];
      const d = sdf[i + N];
      if (a < 0 === b < 0 && b < 0 === c < 0 && c < 0 === d < 0) continue;
      pts.length = 0;
      cross(a, b, x, y, x + 1, y);
      cross(b, c, x + 1, y, x + 1, y + 1);
      cross(c, d, x + 1, y + 1, x, y + 1);
      cross(d, a, x, y + 1, x, y);
      for (let k = 0; k + 3 < pts.length; k += 4) fn(pts[k], pts[k + 1], pts[k + 2], pts[k + 3]);
    }
  }
}

/* ------------------------------------------------------------ Deko an der Oberfläche ------------------------------------------------------------ */

function buildDeco(terrain, theme, seed, enclosed) {
  const rimC = rgb(theme.rim);
  const rockC = rgb(theme.rock);
  const soilC = rgb(theme.soil);
  const accentC = rgb(theme.accent);
  const white = [1, 1, 1];
  const layers = [[], [], [], []]; // hinten nach vorn
  const spots = [];
  const flowerColors = [
    [1, 0.62, 0.74],
    [1, 0.95, 0.84],
    [0.75, 0.68, 1],
    accentC,
  ];

  const add = (layer, x, y, nx, ny, w, h, type, phase, c1, c2) => {
    layers[layer].push(x, y, nx, ny, w, h, type, phase, c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]);
  };

  contour(terrain.sdf, (x1, y1, x2, y2) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.02) return;
    // Zufall aus der Position: Änderungen am Gelände lassen den Rest der Deko stehen.
    const rng = random(seed ^ (Math.round(x1 * 53) * 73856093) ^ (Math.round(y1 * 53) * 19349663));
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const normal = terrain.normal(mx, my);
    const nx = normal.x;
    const ny = normal.y;
    const r = Math.hypot(mx - CX, my - CY) || 1;
    const up = (nx * (mx - CX) + ny * (my - CY)) / r;
    const mat = terrain.material(mx - nx * 0.9, my - ny * 0.9);
    if (terrain.dist(mx + nx * 1.3, my + ny * 1.3) < 0.4) return; // enge Spalten bleiben frei

    const place = (density, fn) => {
      let count = density * len;
      count = Math.floor(count) + (rng() < count % 1 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const t = rng();
        fn(x1 + (x2 - x1) * t - nx * 0.06, y1 + (y2 - y1) * t - ny * 0.06);
      }
    };
    // Auf Landschaftsflecken statt gleichmäßig verteilen
    const patch = 0.5 + 0.5 * Math.sin(mx * 0.37 + Math.sin(my * 0.23) * 2) * Math.sin(my * 0.31 + 1.7);

    if (up > 0.5 && rng() < len * 0.05) spots.push([mx, my, nx, ny]);

    if (enclosed[Math.round(my + ny) * N + Math.round(mx + nx)]) {
      place(0.12, (x, y) => {
        const c = rng() < 0.6 ? [0.3, 0.82, 0.86] : [0.7, 0.55, 1];
        if (rng() < 0.55) add(2, x, y, nx, ny, 0.6 + rng() * 0.7, 0.7 + rng() * 0.8, MUSHROOM, rng(), c, mix3(c, white, 0.45));
        else add(3, x, y, nx, ny, 0.35 + rng() * 0.3, 0.7 + rng() * 1.1, CRYSTAL, rng(), c, mix3(c, white, 0.5));
      });
    } else if (mat === MAT.SOIL) {
      if (up > 0.35) {
        place(0.35 + patch * 1.0, (x, y) => {
          const tone = rng();
          add(1, x, y, nx, ny, 0.8 + rng() * 0.6, 0.65 + rng() * 0.8 + patch * 0.45, GRASS, rng(),
            scale3(rimC, 0.66 + tone * 0.14), mix3(rimC, [1, 1, 0.72], 0.18 + tone * 0.35));
        });
        place(patch > 0.62 ? 0.34 : 0.035, (x, y) => {
          const color = flowerColors[Math.floor(rng() * flowerColors.length)];
          add(2, x, y, nx, ny, 0.6 + rng() * 0.28, 1.0 + rng() * 0.8, FLOWER, rng(), scale3(rimC, 0.8), color);
        });
        place(patch < 0.22 ? 0.12 : 0.008, (x, y) => {
          const cool = rng() < 0.5;
          const c = cool ? [0.36, 0.8, 0.84] : [0.92, 0.45, 0.46];
          add(2, x, y, nx, ny, 0.75 + rng() * 0.65, 0.8 + rng() * 0.7, MUSHROOM, rng(), c, mix3(c, white, 0.4));
        });
        place(0.06, (x, y) => {
          add(0, x, y, nx, ny, 0.7 + rng() * 0.8, 0.4 + rng() * 0.4, PEBBLE, rng(), mix3(rockC, soilC, 0.4), mix3(rockC, white, 0.35));
        });
      } else if (up > -0.3) {
        place(0.22, (x, y) => {
          add(1, x, y, nx, ny, 0.6, 0.45 + rng() * 0.4, GRASS, rng(), scale3(rimC, 0.5), scale3(rimC, 0.85));
        });
      } else {
        place(0.35, (x, y) => {
          add(1, x, y, nx, ny, 0.55, 0.8 + rng() * 1.4, GRASS, rng(), scale3(soilC, 0.8), mix3(soilC, white, 0.25));
        });
      }
    } else if (mat === MAT.SAND && up > 0.2) {
      place(patch > 0.6 ? 0.3 : 0.04, (x, y) => {
        add(1, x, y, nx, ny, 0.9, 0.7 + rng() * 0.8, GRASS, rng(), [0.64, 0.6, 0.34], [0.94, 0.86, 0.52]);
      });
      place(0.055, (x, y) => {
        const pink = rng() < 0.5;
        add(2, x, y, nx, ny, 0.8 + rng() * 0.4, 0.55, SHELL, rng(),
          pink ? [0.96, 0.64, 0.62] : [0.93, 0.86, 0.74], pink ? [1, 0.82, 0.78] : [1, 0.97, 0.9]);
      });
      place(0.1, (x, y) => {
        add(0, x, y, nx, ny, 0.45 + rng() * 0.6, 0.3 + rng() * 0.3, PEBBLE, rng(), [0.72, 0.56, 0.42], [0.98, 0.88, 0.68]);
      });
    } else if (mat === MAT.SNOW && up > 0.1) {
      place(0.28, (x, y) => {
        add(0, x, y, nx, ny, 1.2 + rng() * 1.4, 0.45 + rng() * 0.45, PEBBLE, rng(), [0.76, 0.84, 1], [1, 1, 1]);
      });
      place(patch > 0.6 ? 0.28 : 0.04, (x, y) => {
        add(3, x, y, nx, ny, 0.35 + rng() * 0.25, 0.7 + rng() * 1.0, CRYSTAL, rng(), [0.52, 0.72, 0.98], [0.82, 0.96, 1]);
      });
    } else if (mat === MAT.ROCK) {
      place(0.22, (x, y) => {
        add(0, x, y, nx, ny, 0.6 + rng() * 1.1, 0.4 + rng() * 0.6, PEBBLE, rng(), scale3(rockC, 0.72), mix3(rockC, white, 0.3));
      });
      if (up > 0.6) {
        place(patch > 0.55 ? 0.45 : 0.04, (x, y) => {
          add(1, x, y, nx, ny, 0.65, 0.4 + rng() * 0.55, GRASS, rng(), scale3(rimC, 0.6), mix3(rimC, white, 0.2));
        });
      }
      place(patch < 0.2 ? 0.2 : 0.012, (x, y) => {
        const violet = rng() < 0.4;
        add(3, x, y, nx, ny, 0.36 + rng() * 0.28, 0.8 + rng() * 1.0, CRYSTAL, rng(),
          violet ? [0.55, 0.42, 0.92] : [0.2, 0.66, 0.76], violet ? [0.82, 0.7, 1] : [0.62, 1, 0.94]);
      });
    } else if (mat === MAT.BASALT) {
      place(0.18, (x, y) => {
        add(0, x, y, nx, ny, 0.6 + rng() * 0.9, 0.45 + rng() * 0.5, PEBBLE, rng(), [0.13, 0.1, 0.18], [0.45, 0.38, 0.58]);
      });
      place(0.07, (x, y) => {
        add(3, x, y, nx, ny, 0.34 + rng() * 0.2, 0.5 + rng() * 0.7, CRYSTAL, rng(), [0.86, 0.28, 0.14], [1, 0.68, 0.28]);
      });
    }
  });

  const flies = [];
  const rng = random(seed + 99);
  for (let i = 0; i < FIREFLY_COUNT && spots.length; i++) {
    const [x, y, nx, ny] = spots[Math.floor(rng() * spots.length)];
    flies.push(x, y, nx, ny, 1.8 + rng() * 7, rng() * TAU, 0.35 + rng() * 0.75, 0.9 + rng() * 0.9);
  }
  const instances = new Float32Array(layers.reduce((sum, l) => sum + l.length, 0));
  let offset = 0;
  for (const layer of layers) {
    instances.set(layer, offset);
    offset += layer.length;
  }
  return { instances, count: instances.length / DECO_STRIDE, flies: new Float32Array(flies), flyCount: flies.length / 8 };
}

/* --------------------------------------------------- Gemalte Details im Inneren (Canvas 2D) --------------------------------------------------- */

function paintDetails(canvas, terrain, theme, seed) {
  const g = canvas.getContext('2d');
  const k = DETAIL_PX / (DETAIL_HALF * 2);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, DETAIL_PX, DETAIL_PX);
  g.setTransform(k, 0, 0, k, -(CX - DETAIL_HALF) * k, -(CY - DETAIL_HALF) * k);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const rng = random(seed + 5);
  const soil = rgb(theme.soil);
  const deep = rgb(theme.soilDeep);
  const rock = rgb(theme.rock);
  const accent = rgb(theme.accent);
  const rim = rgb(theme.rim);
  const white = [1, 1, 1];
  const cream = [1, 0.94, 0.82];
  const inside = (x, y, margin) => terrain.dist(x, y) < -margin;
  const used = [];
  const free = (x, y, r) => used.every((u) => (u[0] - x) ** 2 + (u[1] - y) ** 2 > (u[2] + r) ** 2);
  const claim = (x, y, r) => used.push([x, y, r]);

  const glow = (x, y, r, color, alpha) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, css(color, alpha));
    grad.addColorStop(0.45, css(color, alpha * 0.4));
    grad.addColorStop(1, css(color, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };

  // sechseckige Kristallsäule mit drei sichtbaren Flächen
  const prism = (x, y, angle, len, width, color) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const at = (along, side) => [x + c * along - s * side * width, y + s * along + c * side * width];
    const face = (list, fill) => {
      g.beginPath();
      list.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    const tip = at(len, 0.04);
    const shade = (k) => {
      const grad = g.createLinearGradient(x, y, tip[0], tip[1]);
      grad.addColorStop(0, css(scale3(color, 0.4 * k)));
      grad.addColorStop(1, css(k > 1 ? mix3(color, white, (k - 1) * 1.6) : scale3(color, k)));
      return grad;
    };
    const shoulder = len - width * 1.05;
    face([at(0, -0.5), at(shoulder, -0.5), tip, at(shoulder + width * 0.24, -0.12), at(0, -0.12)], shade(1.38));
    face([at(0, -0.12), at(shoulder + width * 0.24, -0.12), tip, at(shoulder + width * 0.12, 0.24), at(0, 0.24)], shade(1.04));
    face([at(0, 0.24), at(shoulder + width * 0.12, 0.24), tip, at(shoulder, 0.5), at(0, 0.5)], shade(0.7));
    g.strokeStyle = css(mix3(color, white, 0.8), 0.85);
    g.lineWidth = 0.1;
    g.beginPath();
    g.moveTo(...at(0.2, -0.5));
    g.lineTo(...at(shoulder, -0.5));
    g.lineTo(...tip);
    g.lineTo(...at(shoulder + width * 0.24, -0.12));
    g.lineTo(...at(0.3, -0.12));
    g.stroke();
  };

  // Herz des Planeten: eine kleine Geode mit warmem Licht
  if (inside(CX, CY, 9)) {
    g.save();
    g.translate(CX, CY);
    g.scale(0.7, 0.7);
    g.translate(-CX, -CY);
    glow(CX, CY, 11, accent, 0.2);
    g.beginPath();
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * TAU;
      const r = 6.4 + Math.sin(a * 5 + seed) * 0.5 + Math.sin(a * 3) * 0.4;
      g.lineTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r);
    }
    g.closePath();
    const grad = g.createRadialGradient(CX, CY, 0.5, CX, CY, 6.6);
    grad.addColorStop(0, css(mix3(accent, deep, 0.15)));
    grad.addColorStop(0.35, css(mix3(accent, deep, 0.42)));
    grad.addColorStop(0.75, css(mix3(accent, deep, 0.75)));
    grad.addColorStop(1, css(scale3(deep, 0.75)));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = css(mix3(soil, cream, 0.35), 0.9);
    g.lineWidth = 0.55;
    g.stroke();
    g.strokeStyle = css(scale3(deep, 0.6), 0.38);
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(CX, CY, 7.5, 0, TAU);
    g.stroke();
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * TAU + rng() * 0.25;
      const x = CX + Math.cos(a) * 5.9;
      const y = CY + Math.sin(a) * 5.9;
      prism(x, y, a + Math.PI + (rng() - 0.5) * 0.4, 1.7 + rng() * 2, 0.8 + rng() * 0.7,
        mix3(mix3(accent, rng() < 0.5 ? [1, 0.5, 0.62] : white, 0.3), deep, 0.35));
    }
    glow(CX, CY, 2.6, cream, 0.48);
    g.restore();
    claim(CX, CY, 7);
  }

  // Kristallnester
  const crystalColors = [
    [0.3, 0.86, 0.86],
    [0.66, 0.52, 1],
    [1, 0.55, 0.72],
    mix3(accent, white, 0.2),
  ].map((c) => mix3(c, deep, 0.28));
  for (let tries = 0, done = 0; tries < 400 && done < 4; tries++) {
    const a = rng() * TAU;
    const r = 13 + rng() * 24;
    const x = CX + Math.cos(a) * r;
    const y = CY + Math.sin(a) * r;
    if (!inside(x, y, 6) || !free(x, y, 6)) continue;
    const color = crystalColors[done % crystalColors.length];
    const dir = Math.atan2(y - CY, x - CX) + (rng() - 0.5) * 0.8;
    const side = dir + Math.PI / 2;
    const ox = Math.cos(dir);
    const oy = Math.sin(dir);
    g.save();
    g.translate(x, y);
    g.scale(0.78, 0.78);
    g.translate(-x, -y);
    // runde Druse: dunkel in der Mitte, weich auslaufend
    const pocket = g.createRadialGradient(x + ox * 1.4, y + oy * 1.4, 0.4, x + ox * 1.2, y + oy * 1.2, 4.1);
    pocket.addColorStop(0, css(scale3(deep, 0.5), 0.92));
    pocket.addColorStop(0.62, css(scale3(deep, 0.7), 0.7));
    pocket.addColorStop(1, css(deep, 0));
    g.fillStyle = pocket;
    g.beginPath();
    g.arc(x + ox * 1.2, y + oy * 1.2, 4.1, 0, TAU);
    g.fill();
    glow(x + ox * 1.2, y + oy * 1.2, 4, color, 0.16);
    // eine große Säule, daneben kleinere, schräg und unregelmäßig
    const shape = [
      [-0.85, 0.72, 2.7, 1.05],
      [0.9, 0.62, 2.3, 0.95],
      [0.05, 0.05, 4.8, 1.75],
    ];
    for (const [offset, lean, len, width] of shape) {
      const bx = x + Math.cos(side) * offset * (0.9 + rng() * 0.3);
      const by = y + Math.sin(side) * offset * (0.9 + rng() * 0.3);
      const turn = Math.sign(offset) * lean + (rng() - 0.5) * 0.3;
      prism(bx, by, dir + turn, len * (0.75 + rng() * 0.4), width * (0.85 + rng() * 0.3), color);
    }
    // ein Splitter für sich
    prism(x + Math.cos(side) * 3 + ox, y + Math.sin(side) * 3 + oy, dir + 0.4 + rng() * 0.4, 1.3 + rng() * 0.6, 0.6, color);
    // flacher Felssockel vor den Wurzeln der Kristalle
    const stone = mix3(rock, deep, 0.42);
    g.save();
    g.translate(x - ox * 0.45, y - oy * 0.45);
    g.rotate(side);
    const grad = g.createLinearGradient(0, -1.1, 0, 1.1);
    const flip = Math.cos(side + Math.PI / 2 - dir) > 0 ? 1 : -1; // helle Seite zu den Kristallen
    grad.addColorStop(flip > 0 ? 1 : 0, css(mix3(stone, color, 0.26)));
    grad.addColorStop(flip > 0 ? 0 : 1, css(scale3(stone, 0.62)));
    g.fillStyle = grad;
    g.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      const k = 0.78 + rng() * 0.44;
      g.lineTo(Math.cos(a) * 1.85 * k, Math.sin(a) * 0.74 * k);
    }
    g.closePath();
    g.fill();
    g.restore();
    g.restore();
    claim(x, y, 5);
    done++;
  }

  // Fossilien: eine Schneckenspirale und ein Fischgerippe
  const fossil = (draw, size) => {
    for (let tries = 0; tries < 300; tries++) {
      const a = rng() * TAU;
      const r = 17 + rng() * 20;
      const x = CX + Math.cos(a) * r;
      const y = CY + Math.sin(a) * r;
      if (!inside(x, y, size + 3) || !free(x, y, size + 0.5)) continue;
      claim(x, y, size + 0.5);
      g.save();
      g.translate(x, y);
      g.rotate(a + Math.PI / 2 + (rng() - 0.5) * 0.7);
      draw();
      g.restore();
      return;
    }
  };
  const bone = css(mix3(cream, soil, 0.45), 0.42);
  fossil(() => {
    g.fillStyle = css(mix3(soil, cream, 0.18), 0.3);
    g.beginPath();
    g.arc(0, 0, 3, 0, TAU);
    g.fill();
    g.strokeStyle = bone;
    g.lineWidth = 0.34;
    g.beginPath();
    for (let t = 0; t < 15.2; t += 0.2) {
      const r = 0.2 * Math.exp(t * 0.177);
      g.lineTo(Math.cos(t) * r, Math.sin(t) * r);
    }
    g.stroke();
    g.lineWidth = 0.2;
    for (let t = 6; t < 15.2; t += 0.55) {
      const r = 0.2 * Math.exp(t * 0.177);
      const r0 = 0.2 * Math.exp((t - TAU) * 0.177);
      g.beginPath();
      g.moveTo(Math.cos(t) * r0, Math.sin(t) * r0);
      g.lineTo(Math.cos(t + 0.25) * r, Math.sin(t + 0.25) * r);
      g.stroke();
    }
  }, 3);
  fossil(() => {
    g.strokeStyle = bone;
    g.lineWidth = 0.34;
    g.beginPath();
    g.moveTo(-3.2, 0);
    g.quadraticCurveTo(0, -0.4, 2.2, 0);
    g.stroke();
    g.lineWidth = 0.24;
    for (let x = -2.2; x <= 1.2; x += 0.68) {
      const h = 1.25 - Math.abs(x + 0.4) * 0.25;
      g.beginPath();
      g.moveTo(x + 0.45, -h);
      g.quadraticCurveTo(x - 0.15, -h * 0.5, x, -0.25);
      g.quadraticCurveTo(x - 0.15, h * 0.5, x + 0.45, h);
      g.stroke();
    }
    g.fillStyle = bone;
    g.beginPath();
    g.moveTo(2, -1.1);
    g.quadraticCurveTo(4.3, -0.4, 4.2, 0.1);
    g.quadraticCurveTo(3.7, 0.9, 2, 1.1);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(-3, 0);
    g.lineTo(-4.4, -1.2);
    g.lineTo(-3.8, 0);
    g.lineTo(-4.4, 1.2);
    g.closePath();
    g.fill();
    g.fillStyle = css(deep);
    g.beginPath();
    g.arc(3.1, -0.2, 0.36, 0, TAU);
    g.fill();
  }, 4);

  // Wurzeln von der Grasnarbe nach unten
  const root = (x, y, angle, length, width, level) => {
    const step = 0.75;
    let px = x;
    let py = y;
    let a = angle;
    const n = Math.ceil(length / step);
    for (let i = 0; i < n; i++) {
      const inward = Math.atan2(CY - py, CX - px);
      let turn = inward - a;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      a += turn * 0.12 + (rng() - 0.5) * 0.75;
      const nx = px + Math.cos(a) * step;
      const ny = py + Math.sin(a) * step;
      if (i > 1 && !inside(nx, ny, 0.8)) return;
      const w = width * (1 - (i / n) * 0.85);
      g.strokeStyle = css(scale3(deep, 0.7), 0.45);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(px + 0.18, py + 0.22);
      g.lineTo(nx + 0.18, ny + 0.22);
      g.stroke();
      g.strokeStyle = css(mix3(soil, [1, 0.8, 0.56], 0.46), 0.92);
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(nx, ny);
      g.stroke();
      if (level < 2 && i > 1 && rng() < 0.22) {
        root(nx, ny, a + (rng() < 0.5 ? -1 : 1) * (0.6 + rng() * 0.6), length * (0.28 + rng() * 0.25), w * 0.68, level + 1);
      }
      px = nx;
      py = ny;
    }
  };
  for (let i = 0, done = 0; i < 200 && done < 26; i++) {
    const a = rng() * TAU - Math.PI;
    const r = terrain.surfaceR(a);
    if (r < 14) continue;
    const x = CX + Math.cos(a) * (r - 0.9);
    const y = CY + Math.sin(a) * (r - 0.9);
    if (terrain.material(CX + Math.cos(a) * (r - 1.5), CY + Math.sin(a) * (r - 1.5)) !== MAT.SOIL) continue;
    root(x, y, a + Math.PI + (rng() - 0.5) * 0.9, 3.5 + rng() * 7, 0.42 + rng() * 0.38, 0);
    done++;
  }

  // Steine in mehreren Größen
  const stoneBase = [mix3(rock, soil, 0.45), mix3(soil, cream, 0.2), mix3(rock, deep, 0.35), mix3(soil, rim, 0.18)];
  for (let tries = 0, done = 0; tries < 2600 && done < 120; tries++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng()) * 62;
    const x = CX + Math.cos(a) * rr;
    const y = CY + Math.sin(a) * rr;
    const t = rng();
    const size = done < 8 ? 1.3 + t * 0.9 : 0.28 + t * t * 0.8;
    if (!inside(x, y, size + 1.1) || !free(x, y, size + 0.35)) continue;
    claim(x, y, size);
    done++;
    const base = stoneBase[Math.floor(rng() * stoneBase.length)];
    const fade = Math.min(0.55, Math.max(0, (46 - rr) / 60));
    const color = mix3(base, deep, Math.min(0.7, fade + 0.2));
    const tilt = Math.atan2(y - CY, x - CX) + Math.PI / 2 + (rng() - 0.5) * 0.8;
    const squash = 0.62 + rng() * 0.28;
    const pts = [];
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * TAU;
      const r = size * (0.84 + rng() * 0.32);
      const lx = Math.cos(ang) * r;
      const ly = Math.sin(ang) * r * squash;
      pts.push([x + lx * Math.cos(tilt) - ly * Math.sin(tilt), y + lx * Math.sin(tilt) + ly * Math.cos(tilt)]);
    }
    const blob = (dx, dy) => {
      g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        const mx = (p[0] + q[0]) / 2 + dx;
        const my = (p[1] + q[1]) / 2 + dy;
        if (i === 0) {
          const o = pts[pts.length - 1];
          g.moveTo((o[0] + p[0]) / 2 + dx, (o[1] + p[1]) / 2 + dy);
        }
        g.quadraticCurveTo(p[0] + dx, p[1] + dy, mx, my);
      }
      g.closePath();
    };
    blob(size * 0.16, size * 0.24);
    g.fillStyle = css(scale3(deep, 0.55), 0.5);
    g.fill();
    blob(0, 0);
    const grad = g.createLinearGradient(x - size * 0.6, y - size * 0.8, x + size * 0.5, y + size * 0.8);
    grad.addColorStop(0, css(mix3(color, cream, 0.38)));
    grad.addColorStop(0.45, css(color));
    grad.addColorStop(1, css(scale3(color, 0.66)));
    g.fillStyle = grad;
    g.fill();
    if (size > 0.7) {
      g.strokeStyle = css(mix3(color, cream, 0.7), 0.55);
      g.lineWidth = Math.min(0.22, size * 0.14);
      g.beginPath();
      g.arc(x, y, size * 0.55 * squash + 0.1, Math.PI * 1.05, Math.PI * 1.55);
      g.stroke();
    }
  }

  // feine Kiesel und Glitzerkörner
  for (let i = 0; i < 700; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng()) * 60;
    const x = CX + Math.cos(a) * rr;
    const y = CY + Math.sin(a) * rr;
    if (!inside(x, y, 1.6) || !free(x, y, 0.2)) continue;
    const bright = rng();
    g.fillStyle = bright > 0.96 ? css(mix3(accent, white, 0.5), 0.9) : css(mix3(soil, bright > 0.5 ? cream : deep, 0.45), 0.7);
    g.beginPath();
    g.arc(x, y, bright > 0.96 ? 0.16 : 0.1 + rng() * 0.2, 0, TAU);
    g.fill();
  }
}

/* ------------------------------------------------------------------ Renderer ------------------------------------------------------------------ */

export function createSceneRenderer(gl) {
  const skyBake = compile(gl, FULLSCREEN_VS, SKY_BAKE_FS);
  const skyProg = compile(gl, FULLSCREEN_VS, SKY_FS);
  const starProg = compile(gl, STAR_VS, STAR_FS);
  const planetBake = compile(gl, FULLSCREEN_VS, PLANET_BAKE_FS);
  const planetProg = compile(gl, FULLSCREEN_VS, PLANET_FS);
  const decoProg = compile(gl, DECO_VS, DECO_FS);
  const flyProg = compile(gl, FLY_VS, FLY_FS);

  const texture = (filter = gl.LINEAR, wrapS = gl.CLAMP_TO_EDGE) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };

  const tex = {
    sdf: texture(),
    matA: texture(),
    matB: texture(),
    glow: texture(),
    profile: texture(gl.LINEAR, gl.REPEAT),
    detail: texture(gl.LINEAR_MIPMAP_LINEAR),
    sky: texture(),
    planet: texture(),
  };
  const skyFbo = gl.createFramebuffer();
  const planetFbo = gl.createFramebuffer();
  const emptyVao = gl.createVertexArray();

  // Sterne
  const starVao = gl.createVertexArray();
  const starData = new Float32Array(STAR_COUNT * 8);
  {
    const rng = random(4711);
    for (let i = 0; i < STAR_COUNT; i++) {
      const bright = i < 8;
      const size = bright ? 3.7 + rng() * 0.8 : 0.7 + Math.pow(rng(), 3) * 2.6;
      const t = rng();
      // Gold bleibt den Sternsplittern vorbehalten: die großen Sterne sind kühl.
      const tint = bright || t < 0.55 ? [0.82, 0.89, 1] : t < 0.8 ? [1, 0.93, 0.78] : t < 0.9 ? [0.7, 1, 0.96] : [1, 0.76, 0.86];
      starData.set([rng(), rng(), size, rng() * TAU, ...tint, 0.5 + rng() * 2.2], i * 8);
    }
    gl.bindVertexArray(starVao);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, starData, gl.STATIC_DRAW);
    for (const [name, offset] of [
      ['aStar', 0],
      ['aTint', 16],
    ]) {
      const loc = gl.getAttribLocation(starProg.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 32, offset);
    }
  }

  // Deko: ein Viereck, vielfach instanziert
  const decoVao = gl.createVertexArray();
  const cornerBuffer = gl.createBuffer();
  const decoBuffer = gl.createBuffer();
  gl.bindVertexArray(decoVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, 0, 0.5, 0, -0.5, 1, 0.5, 1]), gl.STATIC_DRAW);
  {
    const corner = gl.getAttribLocation(decoProg.program, 'aCorner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, decoBuffer);
    for (const [name, size, offset] of [
      ['aPos', 4, 0],
      ['aShape', 4, 4],
      ['aColor', 3, 8],
      ['aColor2', 3, 11],
    ]) {
      const loc = gl.getAttribLocation(decoProg.program, name);
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, DECO_STRIDE * 4, offset * 4);
      gl.vertexAttribDivisor(loc, 1);
    }
  }

  const flyVao = gl.createVertexArray();
  const flyBuffer = gl.createBuffer();
  gl.bindVertexArray(flyVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, flyBuffer);
  for (const [name, offset] of [
    ['aFly', 0],
    ['aParam', 16],
  ]) {
    const loc = gl.getAttribLocation(flyProg.program, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 32, offset);
  }
  gl.bindVertexArray(null);

  const sdfData = new Float32Array(N * N);
  const glowData = new Float32Array(N * N);
  const matAData = new Uint8Array(N * N * 4);
  const matBData = new Uint8Array(N * N * 4);
  const profileData = new Float32Array(PROFILE_N);
  let enclosed = null;
  let detailCanvas = null;

  let pxW = 1;
  let pxH = 1;
  let terrain = null;
  let theme = { ...DEFAULT_THEME };
  let colors = null;
  let seed = 1;
  let builtVersion = -1;
  let decoCount = 0;
  let flyCount = 0;
  let decoStamp = -1e9;
  let decoDirty = false;
  let bounds = { x0: 0, y0: 0, x1: WORLD, y1: WORLD };
  let skyDirty = true;
  let planetKey = '';
  let skyW = 1;
  let skyH = 1;
  let marginX = 0;
  let marginY = 0;
  let bodies = [];
  let bodyColors = [];
  const parallax = { x: 0, y: 0 };
  let lastTime = 0;

  function readTheme() {
    colors = {
      sky0: rgb(theme.sky[0]),
      sky1: rgb(theme.sky[1]),
      nebula: rgb(theme.nebula),
      soil: rgb(theme.soil),
      soilDeep: rgb(theme.soilDeep),
      rim: rgb(theme.rim),
      rock: rgb(theme.rock),
      accent: rgb(theme.accent),
      teal: rgb(theme.waterShallow),
    };
  }
  readTheme();

  function planBodies() {
    const rng = random(seed + 31);
    const slots = [
      [0.09, 0.2],
      [0.91, 0.76],
      [0.86, 0.11],
      [0.1, 0.86],
    ];
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    const radii = [0.062, 0.034, 0.018];
    const kinds = [1, 0, 2];
    const palette = [
      mix3(colors.nebula, [1, 0.72, 0.6], 0.55),
      mix3(colors.teal, [0.5, 0.5, 0.95], 0.55),
      mix3(colors.accent, [0.7, 0.6, 0.85], 0.5),
    ];
    bodies = [];
    bodyColors = [];
    for (let i = 0; i < 3; i++) {
      bodies.push(slots[i][0] + (rng() - 0.5) * 0.07, slots[i][1] + (rng() - 0.5) * 0.07, radii[i] * (0.85 + rng() * 0.3), kinds[i]);
      bodyColors.push(...palette[(i + Math.floor(rng() * 3)) % 3]);
    }
  }
  planBodies();

  function dataTexture(target, internal, format, type, width, height, data) {
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
  }

  function resetUnpack() {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  }

  function uploadTerrain() {
    builtVersion = terrain.version;
    sdfData.set(terrain.sdf);
    for (let i = 0; i < sdfData.length; i++) sdfData[i] = Math.max(-200, Math.min(200, sdfData[i]));
    materialWeights(terrain, matAData, matBData);
    enclosed = enclosedNodes(terrain.sdf);
    for (let i = 0; i < N * N; i++) matBData[i * 4 + 2] = enclosed[i] * 255;
    glowDistance(terrain.sdf, glowData);
    surfaceProfile(terrain, profileData);
    gl.activeTexture(gl.TEXTURE0);
    resetUnpack();
    dataTexture(tex.sdf, gl.R16F, gl.RED, gl.FLOAT, N, N, sdfData);
    dataTexture(tex.glow, gl.R16F, gl.RED, gl.FLOAT, N, N, glowData);
    dataTexture(tex.matA, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, N, N, matAData);
    dataTexture(tex.matB, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, N, N, matBData);
    dataTexture(tex.profile, gl.R16F, gl.RED, gl.FLOAT, PROFILE_N, 1, profileData);
    let x0 = WORLD;
    let y0 = WORLD;
    let x1 = 0;
    let y1 = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (terrain.sdf[y * N + x] >= 0) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    bounds = x1 >= x0 ? { x0: x0 - 25, y0: y0 - 25, x1: x1 + 25, y1: y1 + 25 } : { x0: CX - 1, y0: CY - 1, x1: CX + 1, y1: CY + 1 };
    decoDirty = true;
    planetKey = '';
  }

  function uploadDeco(time) {
    decoDirty = false;
    decoStamp = time;
    const deco = buildDeco(terrain, theme, seed, enclosed);
    decoCount = deco.count;
    flyCount = deco.flyCount;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, decoBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, deco.instances, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, flyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, deco.flies, gl.STATIC_DRAW);
  }

  function uploadDetails() {
    if (!detailCanvas) {
      detailCanvas = document.createElement('canvas');
      detailCanvas.width = DETAIL_PX;
      detailCanvas.height = DETAIL_PX;
    }
    paintDetails(detailCanvas, terrain, theme, seed);
    gl.activeTexture(gl.TEXTURE0);
    resetUnpack();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.bindTexture(gl.TEXTURE_2D, tex.detail);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, detailCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    resetUnpack();
  }

  function target(fbo, texId, width, height) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texId);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texId, 0);
  }

  function resize(width, height) {
    pxW = Math.max(1, width | 0);
    pxH = Math.max(1, height | 0);
    marginX = Math.ceil(pxW * 0.045);
    marginY = Math.ceil(pxH * 0.045);
    skyW = pxW + marginX * 2;
    skyH = pxH + marginY * 2;
    resetUnpack();
    target(skyFbo, tex.sky, skyW, skyH);
    target(planetFbo, tex.planet, pxW, pxH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    skyDirty = true;
    planetKey = '';
  }

  function setLevel(nextTerrain, nextTheme) {
    terrain = nextTerrain;
    theme = { ...DEFAULT_THEME, ...nextTheme };
    readTheme();
    // Saat aus Gelände und Farben, damit jedes Level seinen eigenen Himmel hat
    let h = 2166136261;
    const text = `${theme.nebula}${theme.soil}${theme.rim}${theme.sky[1]}`;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    for (let i = 0; i < 32; i++) h = Math.imul(h ^ Math.round(terrain.surfaceR((i / 32) * TAU - Math.PI) * 16), 16777619);
    seed = h >>> 0;
    planBodies();
    uploadTerrain();
    uploadDetails();
    decoStamp = -1e9;
    skyDirty = true;
  }

  const bindTex = (unit, texId, location) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texId);
    gl.uniform1i(location, unit);
  };

  function bakeSky() {
    skyDirty = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, skyFbo);
    gl.viewport(0, 0, skyW, skyH);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    const { program, u } = skyBake;
    gl.useProgram(program);
    gl.bindVertexArray(emptyVao);
    gl.uniform2f(u.uSize, skyW, skyH);
    gl.uniform2f(u.uMargin, marginX, marginY);
    gl.uniform3fv(u.uSky0, colors.sky0);
    gl.uniform3fv(u.uSky1, colors.sky1);
    gl.uniform3fv(u.uNebula, colors.nebula);
    gl.uniform3fv(u.uAccent, colors.accent);
    gl.uniform3fv(u.uTeal, colors.teal);
    gl.uniform1f(u.uSeed, (seed % 997) / 997);
    gl.uniform1f(u.uUnit, Math.max(1, Math.min(pxW, pxH) / 800));
    gl.uniform4fv(u.uBody, bodies);
    gl.uniform3fv(u.uBodyColor, bodyColors);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Gerätepixel-Rechteck (GL-Koordinaten), das Planet und Schein umschließt
  function planetRect(camera) {
    const sx = pxW / camera.width;
    const sy = pxH / camera.height;
    const left = Math.max(0, Math.floor((bounds.x0 * camera.scale + camera.ox) * sx));
    const right = Math.min(pxW, Math.ceil((bounds.x1 * camera.scale + camera.ox) * sx));
    const top = Math.max(0, Math.floor((bounds.y0 * camera.scale + camera.oy) * sy));
    const bottom = Math.min(pxH, Math.ceil((bounds.y1 * camera.scale + camera.oy) * sy));
    return [left, pxH - bottom, Math.max(0, right - left), Math.max(0, bottom - top)];
  }

  function setCamera(u, camera) {
    gl.uniform2f(u.uPx, pxW, pxH);
    gl.uniform2f(u.uCss, camera.width, camera.height);
    gl.uniform3f(u.uCam, camera.ox, camera.oy, camera.scale);
  }

  function bakePlanet(camera, rect) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, planetFbo);
    gl.viewport(0, 0, pxW, pxH);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(rect[0], rect[1], rect[2], rect[3]);
    const { program, u } = planetBake;
    gl.useProgram(program);
    gl.bindVertexArray(emptyVao);
    setCamera(u, camera);
    bindTex(0, tex.sdf, u.uSdf);
    bindTex(1, tex.matA, u.uMatA);
    bindTex(2, tex.matB, u.uMatB);
    bindTex(3, tex.glow, u.uGlow);
    bindTex(4, tex.profile, u.uProfile);
    bindTex(5, tex.detail, u.uDetail);
    gl.uniform3fv(u.uSoil, colors.soil);
    gl.uniform3fv(u.uSoilDeep, colors.soilDeep);
    gl.uniform3fv(u.uRim, colors.rim);
    gl.uniform3fv(u.uRock, colors.rock);
    gl.uniform3fv(u.uAccent, colors.accent);
    gl.uniform3fv(u.uTeal, colors.teal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }

  const shoot = [0, 0, 0, 0];
  // Etwa alle neun Sekunden eine Sternschnuppe, rein aus der Zeit abgeleitet
  function shootingStar(time) {
    const period = 8.5;
    const index = Math.floor(time / period);
    const rng = random(index * 7919 + seed);
    const start = index * period + rng() * (period - 1.4);
    const t = (time - start) / 1.1;
    if (t < 0 || t > 1 || rng() < 0.2) return 0;
    const leftward = rng() < 0.5 ? -1 : 1;
    const x = (0.5 - leftward * (0.1 + rng() * 0.38)) * pxW;
    const y = (0.68 + rng() * 0.28) * pxH;
    const angle = 0.25 + rng() * 0.35;
    const reach = Math.min(pxW, pxH) * (0.35 + rng() * 0.25);
    const dx = Math.cos(angle) * leftward;
    const dy = -Math.sin(angle);
    const head = reach * t;
    const tail = Math.max(0, head - reach * 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.1)));
    shoot[0] = x + dx * head;
    shoot[1] = y + dy * head;
    shoot[2] = x + dx * Math.min(tail, head - 1);
    shoot[3] = y + dy * Math.min(tail, head - 1);
    return Math.sin(Math.PI * t) * 0.95;
  }

  function render({ camera, time, framebuffer = null, moon }) {
    if (skyDirty) bakeSky();
    if (terrain) {
      if (terrain.version !== builtVersion) uploadTerrain();
      if (decoDirty && (time - decoStamp > 0.3 || time < decoStamp)) uploadDeco(time);
    }
    const rect = planetRect(camera);
    if (terrain) {
      const key = `${builtVersion}|${camera.scale}|${camera.ox}|${camera.oy}|${camera.width}|${camera.height}|${pxW}|${pxH}|${seed}`;
      if (key !== planetKey) {
        planetKey = key;
        bakePlanet(camera, rect);
      }
    }

    const dt = Math.max(0, Math.min(0.1, time - lastTime));
    lastTime = time;
    const dpr = pxW / camera.width;
    const follow = 1 - Math.exp(-dt * 2.5);
    parallax.x += ((moon ? -(moon.x - CX) / SKY_R : 0) - parallax.x) * follow;
    parallax.y += ((moon ? -(moon.y - CY) / SKY_R : 0) - parallax.y) * follow;
    const reach = Math.min(marginX, marginY) * 0.8;

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, pxW, pxH);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD); // andere Renderer könnten MIN/MAX hinterlassen haben
    gl.colorMask(true, true, true, true);

    // Himmel (deckend)
    let { program, u } = skyProg;
    gl.useProgram(program);
    gl.bindVertexArray(emptyVao);
    bindTex(0, tex.sky, u.uSky);
    gl.uniform2f(u.uSkySize, skyW, skyH);
    gl.uniform2f(u.uOffset, marginX - parallax.x * reach, marginY + parallax.y * reach);
    const shootAlpha = shootingStar(time);
    gl.uniform4fv(u.uShoot, shoot);
    gl.uniform1f(u.uShootAlpha, shootAlpha);
    gl.uniform1f(u.uDpr, dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // funkelnde Sterne (additiv, Alpha bleibt 1)
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    ({ program, u } = starProg);
    gl.useProgram(program);
    gl.bindVertexArray(starVao);
    gl.uniform2f(u.uPx, pxW, pxH);
    gl.uniform2f(u.uShift, parallax.x * reach * 1.5, -parallax.y * reach * 1.5);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uDpr, dpr);
    gl.drawArrays(gl.POINTS, 0, Math.min(STAR_COUNT, Math.max(120, Math.round((camera.width * camera.height) / 3600))));

    if (!terrain) {
      finish();
      return;
    }

    // Planet mit Mondlicht (vorgemischtes Alpha)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(rect[0], rect[1], rect[2], rect[3]);
    ({ program, u } = planetProg);
    gl.useProgram(program);
    gl.bindVertexArray(emptyVao);
    setCamera(u, camera);
    bindTex(0, tex.planet, u.uPlanet);
    bindTex(1, tex.sdf, u.uSdf);
    const frost = moon?.tool === 'frost';
    gl.uniform3fv(u.uMoonColor, frost ? [0.55, 0.85, 1] : moon?.tool === 'cloud' ? [0.82, 0.76, 1] : [1, 0.92, 0.7]);
    gl.uniform3f(u.uMoon, moon ? moon.x : 0, moon ? moon.y : 0, moon ? 0.55 + 0.35 * (moon.power || 0) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);

    // Deko an der Oberfläche
    const force = moon && moon.tool === 'tide' ? (moon.action || 0) * (moon.power || 0) : 0;
    const moonVec = [moon ? moon.x : -999, moon ? moon.y : -999, force, moon?.radius || 20];
    if (decoCount) {
      ({ program, u } = decoProg);
      gl.useProgram(program);
      gl.bindVertexArray(decoVao);
      gl.uniform2f(u.uCss, camera.width, camera.height);
      gl.uniform3f(u.uCam, camera.ox, camera.oy, camera.scale);
      gl.uniform4fv(u.uMoon, moonVec);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uUnit, 1 / (camera.scale * dpr));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, decoCount);
    }

    if (flyCount) {
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      ({ program, u } = flyProg);
      gl.useProgram(program);
      gl.bindVertexArray(flyVao);
      gl.uniform2f(u.uCss, camera.width, camera.height);
      gl.uniform3f(u.uCam, camera.ox, camera.oy, camera.scale);
      gl.uniform4fv(u.uMoon, moonVec);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform3fv(u.uColor, mix3(colors.accent, [1, 1, 0.85], 0.25));
      gl.drawArrays(gl.POINTS, 0, flyCount);
    }
    finish();
  }

  function finish() {
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  return { resize, setLevel, render };
}
