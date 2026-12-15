// Gemeinsame Materialien für 2,5D, 3D und Scan. UVs aller Geometrien sind in Metern; das
// Material setzt `repeat` passend zur Kachelgröße. Texturen entstehen erst beim ersten get().
import * as THREE from 'three';
import { PALETTE as P } from '../../ui/palette.js';
import { generateTexture } from './textures.js';

// map: Texturart aus textures.js; color tönt die Textur; flat: Ersatzfarbe ohne DOM.
// macro: [Frequenz 1/m, Stärke, Zweitton] – weltweite Fleckigkeit gegen sichtbare Kachelung.
const DEFS = {
  plaster: { map: 'plaster', color: '#e0d4bd', flat: P.plaster, normal: 0.9, macro: [0.45, 0.028, '#f9f3ea'] },
  plasterInner: { map: 'plaster', color: '#f3eee2', flat: '#f3f0e8', normal: 0.4 },
  stonePlinth: { map: 'ashlar', flat: P.plinth, macro: [0.5, 0.09, '#ece0d6'] },
  sandstone: { map: 'sandstone', flat: P.sandstone, macro: [1.7, 0.11, '#efe2d8'] },
  roofTile: { map: 'clay', flat: P.roof, macro: [0.9, 0.1, '#e6dbd4'] },
  roofRidge: { map: 'clay', color: '#dccac2', flat: P.roofDark, macro: [1.3, 0.1] },
  roofWood: { map: 'wood', color: '#b7a08c', flat: P.wood },
  windowFrame: { color: '#ebe7dc', flat: P.frame, roughness: 0.42 },
  doorWood: { map: 'woodV', color: '#c2a188', flat: P.wood, roughness: 0.85 },
  zinc: { map: 'zinc', color: '#98a1a6', flat: P.zinc, metalness: 0.6 },
  steel: { color: '#414a48', flat: '#3c4543', metalness: 0.65, roughness: 0.42 },
  concrete: { map: 'screed', color: '#cbc7bd', flat: '#c7c3ba' },
  wallCut: { color: P.wallCut, flat: P.wallCut, roughness: 1 },
  floorWood: { map: 'planks', flat: P.woodLight },
  floorTile: { map: 'floorTile', flat: P.tile },
  floorScreed: { map: 'screed', color: '#d8d3c8', flat: '#cfcac0' },
  stairWood: { map: 'wood', color: '#dccab7', flat: P.wood },
  fabric: { map: 'fabric', color: '#9aada2', flat: '#a9b7ac' },
  fabricAccent: { map: 'fabric', color: '#c4754e', flat: '#c97f5b' },
  kitchenFront: { color: '#e5e0d2', flat: '#e7e2d6', roughness: 0.38 },
  kitchenTop: { map: 'speckle', color: '#565c59', flat: '#4a4f4c' },
  ceramic: { color: '#f3f4f1', flat: '#f7f7f4', roughness: 0.14 },
  appliance: { color: '#c2c7c9', flat: '#cfd3d4', metalness: 0.75, roughness: 0.34 },
  wood: { map: 'wood', flat: P.woodLight, roughness: 0.95 },
  water: { color: P.water, flat: P.water, roughness: 0.45, emissive: 0.3 },
  power: { color: P.power, flat: P.power, roughness: 0.45, emissive: 0.3 },
  sewer: { color: P.sewer, flat: P.sewer, roughness: 0.55, emissive: 0.25 },
  grass: { map: 'grass', flat: P.lawn, normal: 0.8, macro: [0.42, 0.13, '#eeeacb'] },
  soil: { map: 'soil', flat: P.soil, macro: [0.6, 0.12] },
  paving: { map: 'paving', flat: P.paving, macro: [0.45, 0.09, '#ece6db'] },
  gravel: { map: 'gravel', flat: P.gravel, macro: [0.5, 0.08] },
  asphalt: { map: 'asphalt', flat: P.asphalt, macro: [0.3, 0.08] },
  // Nachbarn treten zurück: wenig Sättigung, wenig Relief
  neighbor: { map: 'plaster', color: '#dbd7ce', flat: P.neighbor, normal: 0.4, macro: [0.35, 0.08] },
  neighborRoof: { map: 'roofNeutral', color: '#a8968d', flat: P.neighborRoof, normal: 0.6, macro: [0.4, 0.09] },
  foliage: { map: 'foliage', flat: '#7d9a5f', macro: [0.9, 0.4, '#e4e0a8'] },
  bark: { map: 'bark', flat: '#7a604a' },
  fence: { map: 'fence', color: '#c3bfb8', flat: '#8a8175', roughness: 1.4 },
  manhole: { map: 'speckle', color: '#6c6f6f', flat: '#55595a', metalness: 0.55, roughness: 1.6 },
};

export const MATERIAL_NAMES = [...Object.keys(DEFS), 'glass'];

// ---------------------------------------------------------------------------
// Shader-Zusätze
// ---------------------------------------------------------------------------
const WORLD_VERTEX = /* glsl */`
  {
    vec4 gsPos = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      gsPos = batchingMatrix * gsPos;
    #endif
    #ifdef USE_INSTANCING
      gsPos = instanceMatrix * gsPos;
    #endif
    vGsWorld = (modelMatrix * gsPos).xyz;
  }`;

function withWorldPosition(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGsWorld;')
    .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_VERTEX}`);
}

// Langwellige Helligkeits- und Farbunterschiede in Weltkoordinaten (nicht kachelnd)
function addMacro(material, [frequency, strength, tint = '#ffffff']) {
  const uniforms = {
    gsMacro: { value: new THREE.Vector2(frequency, strength) },
    gsTint: { value: new THREE.Color(tint) },
  };
  hook(material, 'gs-macro', (shader) => {
    withWorldPosition(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vGsWorld;
        uniform vec2 gsMacro;
        uniform vec3 gsTint;
        float gsHash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.11, 0.37, 0.73));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float gsNoise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(gsHash(i), gsHash(i + vec3(1, 0, 0)), f.x), mix(gsHash(i + vec3(0, 1, 0)), gsHash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(gsHash(i + vec3(0, 0, 1)), gsHash(i + vec3(1, 0, 1)), f.x), mix(gsHash(i + vec3(0, 1, 1)), gsHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        {
          vec3 gsP = vGsWorld * gsMacro.x;
          float gsA = gsNoise(gsP) * 0.66 + gsNoise(gsP * 2.9 + 17.0) * 0.34;
          float gsB = gsNoise(gsP * 0.7 + 41.0);
          diffuseColor.rgb *= 1.0 + (gsA - 0.5) * 2.0 * gsMacro.y;
          diffuseColor.rgb *= mix(vec3(1.0), gsTint, smoothstep(0.45, 0.8, gsB));
        }`);
  });
}

// Glas: Spiegelung zum Horizont hin gekippt (von oben gesehen spiegelte sonst nur der Boden)
// und leicht gewellt, damit jede Scheibe einen Verlauf bekommt – auch orthografisch.
function glassHook(shader) {
  withWorldPosition(shader);
  const chunk = THREE.ShaderChunk.envmap_physical_pars_fragment
    .replace(
      'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
      /* glsl */`reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
      vec3 gsWave = sin(vec3(
        vGsWorld.x * 2.1 + vGsWorld.y * 1.3,
        vGsWorld.y * 1.9 - vGsWorld.z * 0.8,
        vGsWorld.z * 2.3 + vGsWorld.x * 0.9));
      reflectVec.y = abs(reflectVec.y) * 0.42 + 0.03;
      reflectVec = normalize(reflectVec + gsWave * vec3(0.12, 0.1, 0.12));`,
    )
    .replace('return envMapColor.rgb * envMapIntensity;', 'return envMapColor.rgb * envMapIntensity * 0.95;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGsWorld;')
    .replace('#include <envmap_physical_pars_fragment>', chunk);
}

// Hook merken, damit auch geklonte Materialien ihn behalten
function hook(material, key, fn) {
  material.onBeforeCompile = fn;
  material.customProgramCacheKey = () => key;
  material.clone = function clone() {
    const copy = new this.constructor().copy(this);
    hook(copy, key, fn);
    return copy;
  };
}

function createGlass() {
  const glass = new THREE.MeshPhysicalMaterial({
    name: 'glass',
    color: '#1f333b',
    roughness: 0.03,
    metalness: 0,
    ior: 1.85,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    // Spiegelung voll addieren, nur der Durchblick wird gedämpft
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  hook(glass, 'gs-glass', glassHook);
  return glass;
}

export function createMaterials({ anisotropy = 8, quality = 'high' } = {}) {
  const hasDom = typeof document !== 'undefined';
  const cache = new Map();
  const textures = new Map(); // Texturart → { map, normalMap, roughnessMap }

  function toTexture({ data, width, height }, tile, srgb) {
    const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    t.repeat.set(1 / tile[0], 1 / tile[1]);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  function textureSet(kind) {
    let set = textures.get(kind);
    if (!set) {
      const raw = generateTexture(kind);
      set = {
        map: toTexture(raw.albedo, raw.tile, true),
        normalMap: toTexture(raw.normal, raw.tile, false),
        roughnessMap: toTexture(raw.roughness, raw.tile, false),
      };
      textures.set(kind, set);
    }
    return set;
  }

  function create(name) {
    if (name === 'glass') {
      return hasDom ? createGlass() : new THREE.MeshStandardMaterial({ name, color: P.glass, transparent: true, opacity: 0.35 });
    }
    const def = DEFS[name];
    if (!def) {
      console.warn(`Unbekanntes Material: ${name}`);
      return new THREE.MeshStandardMaterial({ name, color: '#ff00ff' });
    }
    if (!hasDom) return new THREE.MeshStandardMaterial({ name, color: def.flat, roughness: 0.85 });

    // Ohne Instanz-Ziegel (geringe Qualität) zeigt die Dachfläche die Deckung als Textur
    const kind = quality === 'low' && name === 'roofTile' ? 'roofPattern' : def.map;
    const material = new THREE.MeshStandardMaterial({
      name,
      color: def.color ?? '#ffffff',
      roughness: def.roughness ?? (kind ? 1 : 0.85),
      metalness: def.metalness ?? 0,
    });
    if (def.emissive) {
      material.emissive.set(def.color);
      material.emissiveIntensity = def.emissive;
    }
    if (kind) {
      const set = textureSet(kind);
      material.map = set.map;
      material.normalMap = set.normalMap;
      material.roughnessMap = set.roughnessMap; // mit roughness multipliziert
      material.normalScale.setScalar(def.normal ?? 1);
    }
    if (def.macro) addMacro(material, def.macro);
    return material;
  }

  return {
    get(name) {
      let material = cache.get(name);
      if (!material) {
        material = create(name);
        cache.set(name, material);
      }
      return material;
    },
    dispose() {
      cache.forEach((m) => m.dispose());
      cache.clear();
      textures.forEach((set) => Object.values(set).forEach((t) => t.dispose()));
      textures.clear();
    },
  };
}
