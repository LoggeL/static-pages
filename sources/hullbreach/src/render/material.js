import * as THREE from 'three';
import { hullTile, noiseTile } from './textures.js';

/** Per material slot: linear rgb, metalness | roughness, emission, detail strength, wear. Order follows MAT in builder.js. */
const C = (hex) => new THREE.Color(hex);
const slots = (paint, paint2, stripe) => [
  [paint, .12, .52, 0, 1, 1], [paint2, .25, .5, 0, 1, 1], [stripe, .1, .5, 0, .9, 1], ['#2b2d30', .65, .55, 0, .9, .4], ['#8b8d8f', .9, .36, 0, .7, .5],
  ['#0c1014', .3, .12, 5, 0, 0], ['#40100c', .1, .3, 30, 0, 0], ['#a9a698', .05, .6, 0, .35, .5], ['#54575a', .55, .55, 0, .6, .9], ['#4a4e50', .7, .48, 0, .8, .6],
  ['#081014', .1, .2, 2.2, 0, 0], ['#d8d4c8', .1, .4, 9, 0, 0], ['#203040', .3, .3, 7, 0, 0], ['#8d9296', 0, .85, 0, .15, .4],
  ['#c98a1c', .1, .55, 0, .3, 1], ['#77706a', .8, .4, 0, .3, .5], ['#202225', .4, .7, 0, .6, .2], ['#3c4043', .35, .72, 0, .7, .8], ['#2a2422', .85, .42, 1, .3, 0], ['#7d6f4e', .1, .7, 0, .5, 1],
];
const FACTIONS = [slots('#a7a9a6', '#777b7c', '#c8551a'), slots('#6d716a', '#4c504c', '#9c241c')];
const palA = [], palB = [];
for (const f of FACTIONS) for (const [hex, m, r, e, d, w] of f) { const c = C(hex); palA.push(new THREE.Vector4(c.r, c.g, c.b, m)); palB.push(new THREE.Vector4(r, e, d, w)); }

export const shared = { uTime: { value: 0 }, uTile: { value: null }, uNoise: { value: null }, uPalA: { value: palA }, uPalB: { value: palB } };
function ensureTextures() {
  if (shared.uTile.value) return;
  shared.uTile.value = hullTile(); shared.uNoise.value = noiseTile();
}

const VARY = /* glsl */`
varying vec3 vLoc; varying vec3 vLocN; varying vec2 vUvm; flat varying vec4 vAux; flat varying vec4 vLit; flat varying vec2 vSeedDet;
`;

/** Hulls read the compact vertices of pack.js: one uvec4 per vertex, everything that a whole piece shares comes from a texture. */
const VERT_HEAD = /* glsl */`
${VARY}
uniform float uTime;
#ifdef HULL
attribute uvec4 aV; uniform highp usampler2D uPiece; uniform sampler2D uLit; uniform highp sampler2D uLoose; uniform vec3 uOrg; uniform vec3 uDim;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
vec4 h41(float p){ vec4 a = fract(vec4(p)*vec4(.1031,.1030,.0973,.1099)*733.1); a += dot(a, a.wzxy+33.33); return fract((a.xxyz+a.yzzw)*a.zywx); }
#ifdef LOOSE
/** A cell that was torn off: its pieces fly apart without any work on the processor. slot: row of its data in uLoose */
void looseTransform(int c, vec3 pc, float seed, int slot, inout vec3 p, inout vec3 n){
  ivec2 at = ivec2((slot & 63)*4, slot >> 6);
  vec4 s0 = texelFetch(uLoose, at, 0), s1 = texelFetch(uLoose, at + ivec2(1, 0), 0), s2 = texelFetch(uLoose, at + ivec2(2, 0), 0), s3 = texelFetch(uLoose, at + ivec2(3, 0), 0);
  float t = uTime - s0.x, life = s0.y;
  vSeedDet.y = 1. + t;
  if (t > life) { p = vec3(0.); return; }
  vec4 h = h41(seed + float(c)*.0137), k = h41(seed*3.7 + .31);
  vec3 ci = vec3(mod(float(c), uDim.x), mod(floor(float(c)/uDim.x), uDim.y), floor(float(c)/(uDim.x*uDim.y)));
  vec3 cc = uOrg + (ci + .5)*vec3(4.,3.2,4.);
  vec3 ax = normalize(h.xyz - .5 + vec3(1e-3));
  float ang = (h.w - .5)*2.*s3.w*t, sa = sin(ang), ca = cos(ang);
  vec3 r = p - pc; r *= 1. - smoothstep(life - 6., life, t);
  r = r*ca + cross(ax, r)*sa + ax*dot(ax, r)*(1. - ca);
  n = n*ca + cross(ax, n)*sa + ax*dot(ax, n)*(1. - ca);
  vec3 away = normalize(pc - cc + (k.xyz - .5)*1.6)*s0.z*(.15 + k.w*k.w*1.6);
  p = (s1.xyz - modelMatrix[3].xyz) + qrot(s2, pc + r + away*t) + s3.xyz*t;      // the mesh of the loose cells is never rotated
  n = qrot(s2, n);
}
#endif
#else
attribute vec4 aPiece; attribute vec4 aAux;
#endif
`;

const VERT_SETUP = /* glsl */`
#ifdef HULL
  uint pid = aV.w & 0xffffffu; uvec4 PK = texelFetch(uPiece, ivec2(int(pid & 2047u), int(pid >> 11)), 0);
  ivec3 pcI = ivec3(PK.xyz) >> 11, off = ivec3(int(aV.x << 16) >> 16, int(aV.x) >> 16, int(aV.y << 16) >> 16) << int((PK.z >> 3) & 3u);
  vec3 cp = vec3(pcI + off)*.001, cn = vec3(float(int(aV.y << 8) >> 24), float(int(aV.y) >> 24), 0.)/127.;
  cn.z = 1. - abs(cn.x) - abs(cn.y); if (cn.z < 0.) cn.xy = (1. - abs(cn.yx))*vec2(cn.x < 0. ? -1. : 1., cn.y < 0. ? -1. : 1.); cn = normalize(cn);
  int cell = int(PK.w & 0xffffffu); float seed = float((PK.y & 2047u) << 5 | (PK.w >> 24) & 31u)/65535.;
  vLoc = cp; vLocN = cn; vUvm = vec2(ivec2(int(aV.z << 16) >> 16, int(aV.z) >> 16))*.0025;
  vAux = vec4(float(aV.w >> 24), float(PK.z & 1u), float(PK.x & 255u), float((PK.z >> 5) & 63u)); vSeedDet = vec2(seed, 0.);
  vec4 lit = texelFetch(uLit, ivec2(cell & 1023, cell >> 10), 0);
#ifdef LOOSE
  vLit = vec4(0.);
  if (lit.a < .9) cp = vec3(0.); else { ivec3 sl = ivec3(lit.rgb*255. + .5); looseTransform(cell, vec3(pcI)*.001, seed, sl.x | sl.y << 8 | sl.z << 16, cp, cn); }
#else
  vLit = lit*vec4(2., 1., 2., 1.); if (lit.a > .9) cp = vec3(0.);      // torn off: ranges run across such cells, here they vanish
#endif
#else
  vec3 cp = position, cn = normal.xyz; vLoc = position; vLocN = normal; vUvm = uv; vAux = aAux;
  vSeedDet = vec2(aPiece.w, 0.);
  vLit = vec4(1., 0., 0., 0.);
  #ifdef USE_INSTANCING
  vLit = aState;
  #endif
#endif
`;

const FRAG_HEAD = /* glsl */`
${VARY}
uniform float uTime; uniform sampler2D uTile, uNoise; uniform vec4 uPalA[40]; uniform vec4 uPalB[40];
float hsh(float p){ p = fract(p*.1031); p *= p + 33.33; p *= p + p; return fract(p); }
#ifdef HULL
precision highp sampler3D;
uniform sampler3D uDmg; uniform vec3 uOrg, uDim; uniform vec4 uCut, uBand, uMark; uniform sampler2D uMarkTex; uniform float uFaction, uThrottle, uCutMode;
float tear(vec3 p){ return texture2D(uNoise, p.xy*.071 + p.z*.053).a*.4 + texture2D(uNoise, p.zy*.083 - p.x*.037).a*.35 + texture2D(uNoise, p.xz*.21 + p.y*.19).a*.25; }
/** x: how far gone the metal is here (>= 1 is a hole), y: heat */
vec2 wreck(vec3 p){
  vec2 d = texture(uDmg, (p - uOrg)/(uDim*vec3(4.,3.2,4.))).rg;
  float n = tear(p) - .5;
  return vec2((d.r + n*1.25*(1. - smoothstep(.86, 1., d.r))*smoothstep(.02,.2,d.r))/.74, d.g);
}
#endif
vec3 glow(float t){ return vec3(1., .22 + .6*t*t, .03 + .5*t*t*t)*t*t; }
`;

/** Only the TORN variant can have holes, the others never discard and keep early depth tests. vLit.w marks cells near damage. */
const FRAG_CUT = /* glsl */`
#ifdef TORN
  vec2 wk = vec2(0.);
  if (uCutMode > .5 && dot(vLoc, uCut.xyz) > uCut.w) discard;
  if (vLit.w > .1) { wk = wreck(vLoc); if (wk.x >= 1.) discard; }
#endif
`;

const FRAG_SURFACE = /* glsl */`
  int slot = int(vAux.w + .5);
#ifdef HULL
  int fac = int(uFaction + .5);
#else
  int fac = int(vLit.z + .5);
#endif
  vec4 pa = uPalA[slot + fac*20], pb = uPalB[slot + fac*20];
  bool inner = vAux.y > .5;
  float scale = inner ? .25 : .0833;
  vec4 tl = texture2D(uTile, vUvm*scale);
  vec4 n0 = texture2D(uNoise, vUvm*.021), n1 = texture2D(uNoise, vUvm*vec2(.034,.11) + vSeedDet.x*7.);
  vec3 sBase = pa.rgb*(.82 + .36*vAux.z/255.);
  float sMetal = pa.a, sRough = pb.x + (tl.b - .5)*.5*pb.z;
#ifdef HULL
  if (slot < 2) {
    float lz = vLoc.z;
    if ((lz > uBand.x && lz < uBand.y) || (lz > uBand.z && lz < uBand.w)) sBase = uPalA[2 + fac*20].rgb*(.85 + .3*vAux.z/255.);
    if (abs(vLocN.x) > .6 && lz > uMark.x && lz < uMark.y && vLoc.y > uMark.z && vLoc.y < uMark.w) {
      float u = (lz - uMark.x)/(uMark.y - uMark.x); if (vLocN.x > 0.) u = 1. - u;
      float mk = texture2D(uMarkTex, vec2(u, (vLoc.y - uMark.z)/(uMark.w - uMark.z))).r*smoothstep(.12, .4, n0.r + n0.b*.3);
      sBase = mix(sBase, fac == 0 ? vec3(.035,.04,.045) : vec3(.55,.54,.5), mk*.9);
    }
  }
#endif
  float grime = smoothstep(.5, .95, n0.r*.85 + n1.g*.22)*pb.w;
  sBase *= 1. - .42*grime; sRough += .16*grime;
  float cav = tl.a*pb.z;
  sBase *= 1. - .55*smoothstep(.8, 1., cav);
  float wear = smoothstep(.62, .95, cav*.55 + n0.b*.55)*pb.w*(1. - smoothstep(.85, 1., cav));
  sBase = mix(sBase, vec3(.42,.41,.39), wear*.65); sMetal = mix(sMetal, .85, wear*.7); sRough = mix(sRough, .38, wear*.6);
  vec3 sEmis = vec3(0.);
  if (slot == 14) { float st = step(.5, fract((vUvm.x + vUvm.y)*1.6)); sBase = mix(sBase, vec3(.02), st*.9); }
  if (slot == 8) { vec2 gr = abs(fract(vUvm*8.) - .5); float fw = fwidth(vUvm.x)*8.; float g = smoothstep(.36 - fw, .36 + fw, max(gr.x, gr.y)); sBase *= mix(.5, 1.15, mix(g, .5, clamp(fw*2.,0.,1.))); }
  float power = vLit.x, red = vLit.y;
  float flick = .75 + .25*sin(uTime*23. + vSeedDet.x*40.)*sin(uTime*7.3 + vSeedDet.x*17.);
  vec3 lampCol = mix(vec3(1.,.80,.56), vec3(1.,.10,.05), red);
  if (slot == 5) { float on = step(.34, vSeedDet.x); sEmis = vec3(1.,.72,.40)*pb.y*on*min(power, 1.)*(.2 + .8*fract(vSeedDet.x*37.)*fract(vSeedDet.x*91.))*(.7 + .3*n1.r); }
  else if (slot == 11) sEmis = lampCol*pb.y*power;
  else if (slot == 10) {
    // plots, tables and status fields
    float sd = vSeedDet.x; vec2 u = vUvm*vec2(2.2, 3.4), id = floor(u), f = fract(u); float r0 = hsh(id.x*7.1 + id.y*31.7 + sd*53.);
    vec3 col = sd > .74 ? vec3(1.,.58,.2) : vec3(.45,.74,.95); float v = .05;
    float fr = step(.05, f.x)*step(f.x, .95)*step(.07, f.y)*step(f.y, .93); 
    if (r0 < .38) { float ln = floor(f.y*7.); v += .75*step(.35, fract(f.y*7.))*step(f.x, .25 + .65*hsh(ln + r0*77.))*step(.1, f.x); }
    else if (r0 < .7) { float w = .5 + .22*sin(f.x*9. + r0*40. + uTime*.8) + .1*sin(f.x*31. + r0*9.); v += 1.1*(1. - smoothstep(.0, .07, abs(f.y - w))) + .14*step(f.y, w); }
    else { float b = floor(f.x*8.); v += .8*step(f.y, hsh(b + r0*91. + floor(uTime*1.5)*.01))*step(.2, fract(f.x*8.)); }
    sEmis = col*mix(.03, v, fr)*pb.y*min(power, 1.);
  } else if (slot == 12) { float b = .6 + .4*sin(vLoc.y*3. - uTime*5.); sEmis = vec3(.36,.72,1.)*pb.y*b*power; }
  else if (slot == 6) { float bl = step(.86, fract(uTime*.7 + vSeedDet.x)); vec3 col = vLoc.x > 2. ? vec3(.1,1.,.35) : vLoc.x < -2. ? vec3(1.,.08,.05) : vec3(1.); sEmis = col*pb.y*(.12 + bl)*(vSeedDet.y > 0. ? 0. : 1.); }
#ifdef HULL
  else if (slot == 18) sEmis = vec3(.55,.75,1.)*uThrottle*7.*(vSeedDet.y > 0. ? 0. : 1.) + vec3(1.,.3,.08)*.12;
#ifdef TORN
  // torn metal: soot, bare edge, glow
  float dv = wk.x;
  float soot = smoothstep(.06, .6, dv);
  sBase = mix(sBase, vec3(.018,.016,.015), soot*.86); sRough = mix(sRough, .82, soot); sEmis *= 1. - soot;
  float lip = smoothstep(.7, .97, dv);
  sBase = mix(sBase, vec3(.2,.185,.17), lip*.6); sMetal = mix(sMetal, .9, lip*.7);
  sEmis += glow(clamp(wk.y*1.1*(.2 + .8*smoothstep(.55, 1., dv)), 0., 1.))*smoothstep(.62, 1., dv + (tl.a - .3)*.12)*5.;
#endif
#ifdef LOOSE
  { float ht = exp(-(vSeedDet.y - 1.)*.35)*(.2 + .8*vSeedDet.x); sBase *= .5; sEmis += glow(ht)*smoothstep(.62,1., texture2D(uNoise, vUvm*.09).a + ht*.22)*2.5; }
#else
  if (inner) {
    // each cell carries its own ceiling lamp, evaluated analytically
    vec3 f = (fract((vLoc - uOrg)/vec3(4.,3.2,4.)) - .5)*vec3(4.,3.2,4.);
    vec3 L = vec3(-f.x, 1.5 - f.y, -f.z*.75); float d2 = dot(L, L);
    vec3 nn = normalize(vLocN);
    float dif = max(dot(nn, L)/sqrt(d2 + .02), 0.)/(d2*.55 + .7);
    float amb = .10 + .05*nn.y; vec3 corner = smoothstep(vec3(0.), vec3(.55), vec3(2.,1.6,2.) - abs(f));
    float occ = mix(.55, 1., min(corner.y, 1.))*mix(.7, 1., corner.x*corner.z);
    sEmis += sBase*lampCol*power*(dif*3.4 + amb*2.4)*occ*(1. - .6*sMetal*.5);
    if (vLit.z > 0.) sEmis += sBase*vec3(1.,.36,.07)*vLit.z*flick*(1.6 - f.y*.45)*2.2 + vec3(1.,.3,.05)*vLit.z*flick*.03;
  }
#endif
#else
  else if (slot == 18) sEmis = vec3(.55,.75,1.)*vLit.y*7. + vec3(1.,.3,.08)*.1;
#endif
  diffuseColor.rgb = sBase;
`;

const FRAG_NORMAL = /* glsl */`
{
  vec2 tn = (tl.rg*2. - 1.)*pb.z*1.25;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUvm), s1 = dFdy(vUvm);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p*s0.x + q0p*s1.x, B = q1p*s0.y + q0p*s1.y; float det = max(dot(T,T), dot(B,B));
  float inv = det == 0. ? 0. : inversesqrt(det);
  normal = normalize(normal + (T*inv*tn.x + B*inv*tn.y));
}
`;

function patch(shader, uniforms, depth) {
  Object.assign(shader.uniforms, shared, uniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`);
  if (depth) {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `${VERT_SETUP}\nvec3 transformed = cp;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}`).replace('#include <clipping_planes_fragment>', FRAG_CUT);
    return;
  }
  shader.vertexShader = shader.vertexShader
    .replace('#include <beginnormal_vertex>', `${VERT_SETUP}\nvec3 objectNormal = cn;`)
    .replace('#include <begin_vertex>', 'vec3 transformed = cp;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
    .replace('#include <clipping_planes_fragment>', FRAG_CUT)
    .replace('#include <color_fragment>', FRAG_SURFACE)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sRough, .08, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(sMetal, 0., 1.);')
    .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = sEmis;')
    .replace('#include <aomap_fragment>', `
      float ao = vAux.x/255.*(1. - .35*smoothstep(.8, 1., cav)); if (inner) ao *= .22;
      reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*(inner ? .5 : 1.);`);
}

/**
 * Materials of one hull, each { main, depth }: solid for intact plating, torn for blocks with damage or a cut, loose for cells that fly apart.
 * All hulls share the programs. uniforms: uPiece uLit uLoose uDmg uOrg uDim uCut uCutMode uFaction uThrottle uBand uMark uMarkTex
 */
export function hullMaterials(uniforms) {
  ensureTextures(); const out = {};
  for (const kind of ['solid', 'torn', 'loose']) {
    const defines = { HULL: 1, ...(kind === 'solid' ? {} : { [kind.toUpperCase()]: 1 }) };
    const main = new THREE.MeshStandardMaterial({ color: 0xffffff }); main.defines = { ...main.defines, ...defines };
    main.onBeforeCompile = (s) => patch(s, uniforms, false); main.customProgramCacheKey = () => `hull-${kind}`;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.defines = { ...defines, DEPTH: 1 };
    depth.onBeforeCompile = (s) => patch(s, uniforms, true); depth.customProgramCacheKey = () => `hull-depth-${kind}`;
    out[kind] = { main, depth };
  }
  return out;
}

/** Craft, turrets, missiles. Instanced meshes carry aState = (power, throttle, side, -). */
export function createPropMaterial({ instanced = true } = {}) {
  ensureTextures();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    patch(s, {}, false);
    if (instanced) s.vertexShader = s.vertexShader.replace('attribute vec4 aPiece;', 'attribute vec4 aState; attribute vec4 aPiece;');
  };
  m.customProgramCacheKey = () => `prop${instanced ? 'i' : ''}`;
  return m;
}

/** Geometry of a small model from GeoBuilder.finish(1). */
export function geometryOf(data) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(data.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(data.normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
  g.setAttribute('aPiece', new THREE.BufferAttribute(data.piece, 4)); g.setAttribute('aAux', new THREE.BufferAttribute(data.aux, 4));
  g.setIndex(new THREE.BufferAttribute(data.index, 1)); g.computeBoundingSphere();
  return g;
}
