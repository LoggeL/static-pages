import * as THREE from 'three';
import type { TerrainSystem } from './terrain';
import type { BuildingRecord } from './types';

const skylines = new WeakMap<BuildingRecord[], THREE.DataTexture>();

/**
 * A coarse skyline for the glass. Rasterise existing footprints once at 2 m/texel.
 * R8 stores metres above ground in eighths. No cube cameras or extra render passes.
 */
export function skyline(buildings: BuildingRecord[], sizeM: number): THREE.DataTexture {
  const prior = skylines.get(buildings);
  if (prior) return prior;
  const size = 1024;
  const pixels = new Uint8Array(size * size);
  const toPixel = (m: number) => (m / sizeM + 0.5) * size - 0.5;
  function paint(outline: BuildingRecord['footprint'], height: number) {
    if (!outline?.length) return;
    const value = Math.min(255, Math.round(height * 8));
    const points = outline.map(([x, z]) => [toPixel(x), toPixel(z)]);
    const rows = points.map((p) => p[1]);
    const end = Math.min(size, Math.max(...rows));
    const cuts: number[] = [];
    for (let y = Math.max(0, Math.ceil(Math.min(...rows))); y < end; y++) {
      cuts.length = 0;
      let a = points[points.length - 1];
      for (const b of points) {
        if ((a[1] > y) !== (b[1] > y)) cuts.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
        a = b;
      }
      cuts.sort((a, b) => a - b);
      for (let i = 1; i < cuts.length; i += 2) {
        for (let x = Math.max(0, Math.ceil(cuts[i - 1])); x < Math.min(size, cuts[i]); x++) {
          const index = y * size + x;
          pixels[index] = Math.max(pixels[index], value);
        }
      }
    }
  }
  for (const b of buildings) {
    paint(b.footprint, (b.wallHeightM ?? 4) + (b.roofHeightM ?? 0) * 0.6);
    if (b.tower?.footprint) paint(b.tower.footprint, b.tower.totalHeightM ?? 26);
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  skylines.set(buildings, texture);
  return texture;
}

// A small mip-filtered noise tile. Each octave samples at a different scale,
// including metre-scale stains and centimetre-scale chips without distant shimmer.
function mineralNoise(): THREE.DataTexture {
  const pixels = new Uint8Array(256 * 256);
  let seed = 24987;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const texture = new THREE.DataTexture(pixels, 256, 256, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const COMMON = /* glsl */ `
varying vec3 vKvWorld;
varying float vKvAbove;
uniform float kvMapScale;
uniform sampler2D kvSkyline;
float kvHeight(vec2 p) { return textureLod(kvSkyline, p * kvMapScale + 0.5, 0.0).r * 31.875; }
`;

const VERTEX = /* glsl */ `
  vKvWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
  vec2 kvUV = vKvWorld.xz * kvMapScale + 0.5;
  kvUV += (0.5 - kvUV) / vec2(textureSize(kvGround, 0));
  vKvAbove = vKvWorld.y - textureLod(kvGround, kvUV, 0.0).r;
`;

const NOISE = /* glsl */ `
uniform sampler2D kvGrain;
float kvNoise(vec2 p) { return texture2D(kvGrain, (p + 0.5) / 256.0).r; }
`;

// Preserve the aerial tint in vertex colours. Only remove the repeating low
// frequencies of the source scans so that broad soot and lichen patches can vary.
const ROOF = /* glsl */ `
#ifdef USE_MAP
  vec4 kvTile = texture2D(map, vMapUv);
  float kvTop = log2(float(textureSize(map, 0).x));
  vec3 kvLow = textureLod(map, vMapUv, kvTop - 2.0).rgb;
  vec3 kvMean = textureLod(map, vMapUv, kvTop).rgb;
  kvTile.rgb *= clamp(kvMean / max(kvLow, vec3(0.004)), vec3(0.55), vec3(1.8));
  diffuseColor *= kvTile;
#endif
{
  vec2 p = vKvWorld.xz;
  float wear = kvNoise(p * 0.25) * 0.45 + kvNoise(p * 0.84 + 17.3) * 0.32 + kvNoise(p * 3.4 + 5.1) * 0.23;
  float moss = smoothstep(0.55, 0.83, wear + 0.21 * (kvNoise(p * 9.0) - 0.5));
  diffuseColor.rgb *= 1.03 - 0.34 * (wear - 0.5);
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, lum * vec3(0.84, 0.91, 0.73), 0.43 * moss);
}
`;

// Follow the plane of the wall, including oblique façades. Material colour
// and the Blender-authored shadow gradient along the eaves remain intact.
const WALL = /* glsl */ `
{
  vec3 n = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  vec2 p = vec2(dot(vKvWorld.xz, vec2(n.z, -n.x)), vKvWorld.y);
  float patchTone = kvNoise(p * 0.78) * 0.56 + kvNoise(p * 2.8) * 0.28 + kvNoise(p * 11.6) * 0.16;
  float runoff = kvNoise(p * vec2(6.7, 0.79) + 21.3);
  float grit = kvNoise(p * 42.6);
  float damp = 1.0 - smoothstep(0.08, 1.85, vKvAbove + 0.47 * (patchTone - 0.5) + 0.12 * (runoff - 0.5));
  // The ochre and rose render in the old centre shows more exposed grain
  // than the pale plaster on the newer streets.
  float patina = smoothstep(0.12, 0.42, diffuseColor.r - diffuseColor.b);
  float stain = smoothstep(0.62, 0.9, patchTone * 0.47 + runoff * 0.16 + grit * 0.37 + damp * 0.075 + patina * 0.05);
  float contact = 1.0 - smoothstep(-0.02, 0.43, vKvAbove);
  vec2 outside = vKvWorld.xz + n.xz * 2.6;
  vec2 along = vec2(n.z, -n.x) * 2.5;
  float corner = smoothstep(0.0, 5.5, max(kvHeight(outside + along), kvHeight(outside - along)) - vKvAbove);
  float age = 0.23 * (patchTone - 0.5) + (0.082 + 0.1 * patina) * (grit - 0.5) + stain * (0.24 + 0.18 * patina);
  diffuseColor.rgb *= (1.0 - age) * (1.0 - 0.29 * contact - 0.105 * corner);
  diffuseColor.rgb *= 1.0 - damp * vec3(0.09, 0.12, 0.17) * (0.55 + runoff);
}
`;

// Mask with the authored roughness atlas (glass 0.09, frames >= 0.34). Estimate
// occlusion towards the reflected sky using the local roofline. Tint the existing
// PBR reflection so it follows weather, nightfall and interior light switches.
const GLASS = /* glsl */ `
{
  float pane = 1.0 - smoothstep(0.13, 0.29, roughnessFactor);
  vec3 eye = normalize(vViewPosition);
  vec3 r = inverseTransformDirection(reflect(-eye, nonPerturbedNormal), viewMatrix);
  vec2 dir = r.xz / max(0.25, length(r.xz));
  float pitch = r.y / max(0.25, length(r.xz));
  float horizon = -0.5;
  for (int i = 0; i < 5; i++) {
    float distM = 5.0 + float(i) * 4.5;
    horizon = max(horizon, (kvHeight(vKvWorld.xz + dir * distM) - vKvAbove) / distM);
  }
  float sky = smoothstep(horizon - 0.055, horizon + 0.055, pitch);
  vec3 reflected = mix(vec3(0.80, 0.73, 0.65), vec3(1.35, 1.43, 1.50), sky);
  reflectedLight.indirectSpecular *= mix(vec3(1.0), reflected, pane);
#ifdef USE_MAP
  vec2 atlas = vMapUv * 4.0;
  vec2 uv = fract(atlas);
  vec3 n = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  vec2 slope = vec2(dot(r.xz, vec2(n.z, -n.x)), -r.y) / max(0.34, dot(eye, nonPerturbedNormal));
  vec2 back = uv + slope * vec2(0.145, 0.105);
  vec2 nearEdge = min(back, 1.0 - back);
  float reveal = smoothstep(-0.04, 0.09, min(nearEdge.x, nearEdge.y));
  float seed = fract(dot(floor(atlas), vec2(0.631, 0.317)) + 0.27);
  float drawn = smoothstep(0.18, 0.75, kvNoise(vKvWorld.xz * 0.24 + floor(atlas) + 4.3));
  float hem = smoothstep(0.39 + 0.24 * seed, 0.42 + 0.24 * seed, back.y + 0.012 * abs(sin(back.x * 17.0)));
  float fabric = mix(0.67, 1.0, sin(back.x * 70.0) * 0.5 + 0.5);
  float curtain = mix(hem * drawn, 1.0, smoothstep(0.27, 0.42, abs(back.x - 0.5))) * fabric;
  float fade = 1.0 - smoothstep(12.0, 35.0, length(vViewPosition));
  float room = (0.66 + 0.88 * reveal + curtain * reveal * (2.1 + seed * 5.2)) * (0.8 + 0.33 * seed);
  reflectedLight.indirectDiffuse *= mix(1.0, room, fade * pane);
  reflectedLight.directDiffuse *= mix(1.0, room, fade * pane);
#endif
}
`;

export function facadeMaterials(terrain: TerrainSystem, buildings: BuildingRecord[]) {
  const heights = new Uint16Array(terrain.heightmap.length);
  for (let i = 0; i < heights.length; i++) heights[i] = THREE.DataUtils.toHalfFloat(terrain.heightmap[i]);
  const ground = new THREE.DataTexture(heights, terrain.gridSize, terrain.gridSize, THREE.RedFormat, THREE.HalfFloatType);
  ground.minFilter = ground.magFilter = THREE.LinearFilter;
  ground.needsUpdate = true;
  const uniforms = {
    kvMapScale: { value: 1 / terrain.mapSizeM },
    kvSkyline: { value: skyline(buildings, terrain.mapSizeM) },
    kvGrain: { value: mineralNoise() },
    kvGround: { value: ground },
  };
  return (mat: THREE.MeshStandardMaterial) => {
    const roof = /^(Pfalz_Roof_|Rathaus_Roof_|Kirche_Roof_|Kirche_Spire_Slate|Weingut_Clay_Roof|Winzerhof_Clay_Roof)/.test(mat.name);
    const glass = /^(Pfalz_Window_Glass|\w+_Glass_(Window|Door|Dark))/.test(mat.name);
    const wall = /Plaster|Sandstone|Rubble_Stone|Plinth_Tile|Pfalz_Brick|Rathaus_Render|Pfalz_Concrete/.test(mat.name);
    if (!roof && !wall && !glass) return;
    if (roof && !mat.map) throw new Error(`[buildings] missing albedo map on roof "${mat.name}"`);
    const anchor = roof ? '#include <map_fragment>' : glass ? '#include <aomap_fragment>' : '#include <normal_fragment_maps>';
    const patch = roof ? ROOF : anchor + (glass ? GLASS : WALL);
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      const vertex = '#include <worldpos_vertex>';
      if (!shader.vertexShader.includes(vertex) || !shader.fragmentShader.includes(anchor)) {
        throw new Error(`[buildings] missing Three shader chunk on ${mat.name}`);
      }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + COMMON + '\nuniform sampler2D kvGround;')
        .replace(vertex, vertex + VERTEX);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + COMMON + NOISE)
        .replace(anchor, patch);
    };
    mat.customProgramCacheKey = () => roof ? 'kv-roof-v2' : glass ? 'kv-glass-v2' : 'kv-wall-v2';
  };
}
