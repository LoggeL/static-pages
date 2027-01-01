/** Stand 208. The vertex streams and GLSL are taken from Jonny's Kindenheim viewer. */
import * as THREE from 'three';
import drillUrl from './atlas/drills.json?url';
import type { QualityLevel } from './renderQuality';
import info from './jonny/scene.json';
import waterVertex from './jonny/water.vert.glsl?raw';
import waterFragment from './jonny/water.frag.glsl?raw';
import soilCommon from './jonny/soil.common.glsl?raw';
import soilFragment from './jonny/soil.frag.glsl?raw';
import concrete from './jonny/concrete.frag.glsl?raw';
import type { LightingSystem } from './lighting';
import type { TerrainSystem } from './terrain';

const binaries = import.meta.glob<string>('./jonny/*.bin', { query: '?url', import: 'default', eager: true });
type Row = [string, [number, number, number], number, string, string, string, number | null, number | null];
const materials = info.materials as unknown as Record<number, Row>;
const [dx, dy, dz] = info.offset;
const grid = info.size / 2 + 1;
const detail: Record<string, number[]> = info.detail;
const textures: Record<string, number[]> = info.textures;
const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function bytes(name: string, compressed = true) {
  const res = await fetch(binaries['./jonny/' + name + '.bin']);
  if (!res.ok || !res.body) throw new Error('Modellpaket ' + name + ' fehlt (' + res.status + ')');
  if (!compressed) return res.arrayBuffer();
  return new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}

export async function loadLand() {
  const data = await bytes('land');
  if (data.byteLength !== grid * grid * 6) throw new Error('Höhenraster unvollständig');
  const heights = Float32Array.from(new Uint16Array(data, 0, grid * grid), (h) => (h * 360) / 65535 + dy);
  const cells = new THREE.DataTexture(new Uint8Array(data, 2 * grid * grid), grid, grid);
  cells.needsUpdate = true;
  return { heights, cells, grid };
}

// The original renderer packs images with independent WebP headers. Decode in
// small batches so that phones don't have to open 158 images simultaneously.
async function surfaceMaps() {
  const buffer = await bytes('surfaces', false);
  const maps = new Map<string, THREE.Texture>();
  const normalKeys = new Set(Object.values(materials).map((row) => row[5]));
  const keys = Object.keys(textures);
  async function decode() {
    while (keys.length) {
      const key = keys.pop()!;
      const [start, size] = textures[key];
      const blob = new Blob([new Uint8Array(buffer, start, size)], { type: 'image/webp' });
      let image: THREE.Texture;
      if (typeof createImageBitmap === 'function') {
        const bitmap = await createImageBitmap(blob, {
          imageOrientation: 'flipY',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        });
        image = new THREE.Texture(bitmap);
        image.flipY = false;
      } else {
        const url = URL.createObjectURL(blob);
        try {
          image = await new THREE.TextureLoader().loadAsync(url);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      image.name = key;
      image.wrapS = image.wrapT = THREE.RepeatWrapping;
      image.anisotropy = 4;
      image.colorSpace = normalKeys.has(key) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      image.needsUpdate = true;
      maps.set(key, image);
    }
  }
  await Promise.all(Array.from({ length: 6 }, decode));
  return maps;
}

// The viewer uses hemisphere lighting, the tractor renderer uses a PMREM sky.
// Supply the same hemisphere irradiance to Phong/Lambert only. PBR and the
// tractor already sample the sky, so adding a second scene light would wash them out.
const skyLight = new THREE.Color(),
  groundLight = new THREE.Color();
const nightSky = new THREE.Color(0.485, 0.62, 0.94);
const nightHaze = new THREE.Color(0.019, 0.032, 0.064),
  nightZenith = new THREE.Color(0.003, 0.006, 0.02);
const groundTint = new THREE.Color(0xa39c89);
function hemisphere(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.khSky = { value: skyLight };
  shader.uniforms.khGround = { value: groundLight };
  shader.fragmentShader =
    'uniform vec3 khSky, khGround;\n' +
    shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      'irradiance += mix(khGround, khSky, .5 + .5 * dot(geometryNormal, viewMatrix[1].xyz));\n#include <lights_fragment_end>'
    );
}

// Port of sownTile() for the single 2 km surface. The source rows are aligned
// to the original map origin so the tramlines continue across tile boundaries.
async function sownMap() {
  const res = await fetch(drillUrl);
  if (!res.ok) throw new Error('Feldmuster fehlen (' + res.status + ')');
  const drills: [number, number, [number, number][][]][] = await res.json();
  const ink: Record<number, string> = {
    6: '#738337',
    7: '#c6a75d',
    8: '#a48b31',
    9: '#c4a559',
    10: '#80803b',
    12: '#517734',
    13: '#8c8a25',
    17: '#c7a86e',
  };
  const canvas = document.createElement('canvas');
  const scale = matchMedia('(pointer:coarse)').matches ? 1 : 2;
  canvas.width = canvas.height = info.size * scale;
  const ctx = canvas.getContext('2d')!;
  const half = info.size / 2;
  ctx.setTransform(scale, 0, 0, scale, half * scale, half * scale);
  for (const [deg, code, rings] of drills) {
    ctx.save();
    ctx.beginPath();
    for (const path of rings) {
      ctx.moveTo(...path[0]);
      for (const v of path) ctx.lineTo(...v);
      ctx.closePath();
    }
    ctx.strokeStyle = ctx.fillStyle = ink[code] ?? '#7c853c';
    ctx.fill('evenodd');
    ctx.lineWidth = 0.28;
    ctx.stroke();
    if (code > 6) {
      ctx.clip('evenodd');
      const a = (deg * Math.PI) / 180,
        u = Math.sin(a),
        v = Math.cos(a);
      const [x, z] = rings[0][0];
      const r = Math.ceil(Math.max(...rings[0].map(([px, pz]) => Math.hypot(px - x, pz))) + 6);
      ctx.translate(x, z);
      ctx.rotate(Math.atan2(v, u));
      const phase = ((x - dx) * v - (z - dz) * u) % 6;
      ctx.beginPath();
      for (let j = -Math.ceil(r / 6); j <= Math.ceil(r / 6); j++) {
        const h = j * 6 + phase;
        ctx.moveTo(-r, h);
        ctx.lineTo(r, h);
      }
      ctx.strokeStyle = 'rgba(33,41,12,.135)';
      ctx.lineWidth = 0.36;
      ctx.stroke();
    }
    ctx.restore();
  }
  const drillMap = new THREE.CanvasTexture(canvas);
  drillMap.flipY = false;
  drillMap.premultiplyAlpha = true;
  return drillMap;
}

// Share vertex positions and normals across all 64 tiles. Independent index
// buffers let the renderer skip most of the two million terrain triangles.
function tileLand(map: TerrainSystem, ground: THREE.Material) {
  const source = map.mesh.geometry,
    position = source.getAttribute('position');
  const index = source.getIndex()!.array;
  const stride = grid - 1,
    tile = stride / 8;
  if (position.count !== grid * grid) throw new Error('Unerwartete Größe des Geländerasters');
  for (let z = 0; z < stride; z += tile)
    for (let x = 0; x < stride; x += tile) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', position);
      geometry.setAttribute('normal', source.getAttribute('normal'));
      const triangles = new Uint32Array(6 * tile * tile);
      let min = Infinity,
        max = -Infinity;
      for (let i = 0; i <= tile; i++) {
        const a = (z + i) * grid + x;
        for (let v = a; v <= a + tile; v++) {
          const y = position.getY(v);
          min = Math.min(min, y);
          max = Math.max(max, y);
        }
        if (i < tile) {
          const at = ((z + i) * stride + x) * 6;
          triangles.set(index.subarray(at, at + tile * 6), i * tile * 6);
        }
      }
      geometry.setIndex(new THREE.BufferAttribute(triangles, 1));
      const a = z * grid + x,
        b = a + tile * grid + tile;
      geometry.boundingBox = new THREE.Box3(
        new THREE.Vector3(position.getX(a), min, position.getZ(a)),
        new THREE.Vector3(position.getX(b), max, position.getZ(b))
      );
      geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
      if (!x && !z) {
        map.mesh.geometry = geometry;
        map.mesh.material = ground;
      } else {
        const mesh = new THREE.Mesh(geometry, ground);
        mesh.name = 'KindenheimTerrain/' + x + '/' + z;
        mesh.receiveShadow = true;
        map.mesh.add(mesh);
      }
    }
  source.dispose();
}

async function soil(cells: THREE.DataTexture) {
  const [pixels, drillMap] = await Promise.all([bytes('ground'), sownMap()]);
  const terrainAtlas = new THREE.DataArrayTexture(new Uint8Array(pixels), 512, 512, 15);
  terrainAtlas.wrapS = terrainAtlas.wrapT = THREE.RepeatWrapping;
  terrainAtlas.magFilter = THREE.LinearFilter;
  terrainAtlas.minFilter = THREE.LinearMipmapLinearFilter;
  terrainAtlas.generateMipmaps = true;
  terrainAtlas.anisotropy = 4;
  terrainAtlas.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial({ name: 'KH208 · Boden' });
  const origin = new THREE.Vector2(-info.size / 2 - dx + 2, -info.size / 2 - dz + 2);
  mat.onBeforeCompile = (shader) => {
    hemisphere(shader);
    Object.assign(shader.uniforms, {
      terrainAtlas: { value: terrainAtlas },
      cells: { value: cells },
      drillMap: { value: drillMap },
      origin: { value: origin },
      showCrops: { value: 1 },
    });
    shader.vertexShader =
      'varying vec2 worldXZ;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n worldXZ = position.xz - vec2(' + dx + '.0, ' + dz + '.0);'
      );
    shader.fragmentShader = soilCommon + '\n' + shader.fragmentShader.replace('#include <map_fragment>', soilFragment);
  };
  mat.customProgramCacheKey = () => 'soil39';
  return mat;
}

const rippleTime = { value: 0 },
  mistDepth = { value: 0.001 };
const sun = new THREE.Vector3(),
  haze = new THREE.Color(),
  zenith = new THREE.Color();

function waterSurface(id: number) {
  return new THREE.ShaderMaterial({
    name: id === 74 ? 'Bachlauf' : 'Teich',
    side: THREE.DoubleSide,
    uniforms: {
      hz: { value: haze },
      zen: { value: zenith },
      toSun: { value: sun },
      tick: rippleTime,
      pond: { value: id === 74 ? 0 : 1 },
      pool: { value: id >= 292 ? 1 : 0 },
      mist: mistDepth,
    },
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
  });
}

// Adapt motor29.js material() to the game's renderer. Retain Jonny's albedo,
// mineral exposure, tangent-space reconstruction and anti-aliased paving joints.
function materialFactory(maps: Map<string, THREE.Texture>) {
  const cache = new Map<string, THREE.Material>();
  return (id: number, kind: number) => {
    const key = id + ':' + (kind >= 6 ? kind : kind === 2 && id === 287 ? 'concrete' : 'm');
    const old = cache.get(key);
    if (old) return old;
    if (id === 74 || id === 75 || (id >= 292 && id <= 294)) {
      const m = waterSurface(id);
      cache.set(key, m);
      return m;
    }
    const [name, rgb, opacity, tx, mode, nt, rough, exposure] = materials[id];
    const alpha = mode === 'cutout',
      glass = mode === 'blend',
      leaf = kind >= 6 && kind !== 11;
    const options = {
      name,
      color: new THREE.Color(...rgb),
      map: tx ? maps.get(tx)! : null,
      vertexColors: rough === null,
      side: alpha || glass || leaf || id === 148 || id === 2014 ? THREE.DoubleSide : THREE.FrontSide,
      transparent: glass,
      opacity,
      alphaTest: alpha ? (kind >= 6 || id === 109 ? 0.195 : 0.32) : 0,
      depthWrite: !glass,
    };
    const normal = { normalMap: nt ? maps.get(nt)! : null, normalScale: new THREE.Vector2(0.61, 0.61) };
    if (exposure !== null) options.color.multiplyScalar(exposure);
    const m =
      rough !== null
        ? new THREE.MeshStandardMaterial({ ...options, ...normal, roughness: rough, metalness: 0 })
        : nt && !leaf
          ? new THREE.MeshPhongMaterial({ ...options, ...normal, shininess: 14, specular: 0x151515 })
          : new THREE.MeshLambertMaterial(options);
    if (alpha) m.forceSinglePass = true;
    const slab = kind === 2 && id === 287;
    m.customProgramCacheKey = () => ['kh208', !!nt, leaf, slab, rough !== null].join(':');
    m.onBeforeCompile = (shader) => {
      if (rough === null) hemisphere(shader);
      if (nt && !leaf)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          THREE.ShaderChunk.normal_fragment_maps.replace(
            'mapN.xy *= normalScale;',
            'mapN.z=sqrt(max(.03,1.-dot(mapN.xy,mapN.xy)));mapN.xy *= normalScale;'
          )
        );
      if (slab) shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', concrete);
      if (rough !== null)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n diffuseColor.rgb=clamp(diffuseColor.rgb,vec3(0.),vec3(1.));'
        );
    };
    cache.set(key, m);
    return m;
  };
}

type RecordInfo = [number, number, number, number, number, number];

// Planar bytes and delta coding keep adjacent positions and triangle indices
// compact without any runtime dependency on a second engine or model converter.
function unpack(src: Uint8Array, start: number, n: number, count: number) {
  const pos = new Float32Array(3 * n),
    uv = new Float32Array(2 * n);
  const normal = new Int8Array(3 * n),
    color = new Uint8Array(3 * n);
  const index = n < 65536 ? new Uint16Array(count) : new Uint32Array(count);
  const lane = (at: number, stride: number) =>
    src[at] | (src[at + stride] << 8) | (src[at + 2 * stride] << 16) | (src[at + 3 * stride] << 24);
  let x = 0,
    y = 0,
    z = 0,
    u = 0,
    v = 0;
  for (let i = 0; i < n; i++) {
    const a = start + i;
    x += lane(a, n);
    y += lane(a + 4 * n, n);
    z += lane(a + 8 * n, n);
    u += lane(a + 12 * n, n);
    v += lane(a + 16 * n, n);
    pos[3 * i] = x * 0.001 + dx;
    pos[3 * i + 1] = y * 0.001 + dy;
    pos[3 * i + 2] = z * 0.001 + dz;
    uv[2 * i] = u / 16384;
    uv[2 * i + 1] = v / 16384;
    for (let k = 0; k < 3; k++) {
      normal[3 * i + k] = src[a + (20 + k) * n];
      color[3 * i + k] = src[a + (23 + k) * n];
    }
  }
  for (let i = 0, last = 0; i < count; i++) {
    last += lane(start + 26 * n + i, count);
    index[i] = last;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

export async function loadWorld(scene: THREE.Scene, cells: THREE.DataTexture, onLoad: (name: string) => void) {
  const buildings = new THREE.Group(),
    roads = new THREE.Group();
  buildings.name = 'Jonnys Modelle · Stand 208';
  roads.name = 'Jonnys Wege und Gewässer';
  const base = info.packs.filter((name) => !detail[name]);
  const [images, ground, first] = await Promise.all([surfaceMaps(), soil(cells), bytes(base[0])]);
  const material = materialFactory(images);
  const loaded = new Set<string>(),
    waiting = new Set<string>();
  const objects: { mesh: THREE.Mesh; range: number; pack: string }[] = [];
  let triangles = 0;
  async function add(name: string, initial?: ArrayBuffer) {
    const buf = initial ?? (await bytes(name));
    const length = new DataView(buf).getUint32(0, true);
    const records: RecordInfo[] = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, length)));
    const src = new Uint8Array(buf);
    let at = 4 + length;
    for (const [tile, kind, range, mid, n, count] of records) {
      const geo = unpack(src, at, n, count);
      at += 26 * n + 4 * count;
      const mesh = new THREE.Mesh(geo, material(mid, kind));
      mesh.name = 'KH208/' + tile + '/' + kind + '/' + mid;
      mesh.userData = { mid, kind, tile, pack: name };
      mesh.castShadow = kind <= 1 && !mesh.material.transparent;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.visible = !detail[name];
      (kind === 2 || kind === 3 || kind === 11 ? roads : buildings).add(mesh);
      objects.push({ mesh, range, pack: name });
      triangles += count / 3;
    }
    if (at !== buf.byteLength) throw new Error('Modellpaket unvollständig ' + name);
    loaded.add(name);
  }
  let complete = 0;
  async function loadCore(initial?: ArrayBuffer) {
    while (base.length) {
      const name = base.shift()!;
      await add(name, initial);
      initial = undefined;
      onLoad('Jonnys Modelle · ' + ++complete + ' Pakete geladen');
      await nextFrame();
    }
  }
  await Promise.all([loadCore(first), loadCore(), loadCore()]);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let countdown = 0,
    refresh = false,
    nearby = 230;
  const setQuality = (level: QualityLevel) => {
    nearby = { low: 90, medium: 160, high: 230, ultra: 340 }[level];
    countdown = 0;
  };
  const last = new THREE.Vector3(1e6, 0, 0);
  const near = (tile: number, p: THREE.Vector3) => {
    const x = (tile % 64) * 256 - 8192 + dx,
      z = Math.floor(tile / 64) * 256 - 8192 + dz;
    return Math.hypot(Math.max(0, Math.abs(p.x - x - 128) - 128), Math.max(0, Math.abs(p.z - z - 128) - 128));
  };
  const failed = new Set<string>();
  function update(camera: THREE.Camera, light: LightingSystem, dt: number) {
    const p = camera.position;
    if (!motion.matches) rippleTime.value += dt;
    sun.subVectors(light.sunLight.position, light.sunLight.target.position).normalize();
    const a = Math.max(0, sun.y),
      dusk = light.nightFactor;
    const power = THREE.MathUtils.lerp(1.46 * (0.56 + 0.44 * a), 0.245, dusk);
    skyLight
      .setRGB(0.86 + 0.06 * a, 0.92 + 0.03 * a, 1.015)
      .lerp(nightSky, dusk)
      .multiplyScalar(power);
    groundLight.copy(groundTint).multiplyScalar(power);
    haze.setRGB(0.64 + 0.17 * a, 0.69 + 0.13 * a, 0.75 + 0.124 * a).lerp(nightHaze, dusk);
    zenith.setRGB(0.099 + 0.036 * a, 0.191 + 0.157 * a, 0.31 + 0.34 * a).lerp(nightZenith, dusk);
    if (refresh && !waiting.size) {
      refresh = false;
      light.shadows.refreshCasters(scene);
    }
    countdown -= dt;
    if (countdown > 0 && last.distanceToSquared(p) < 16) return;
    last.copy(p);
    countdown = 0.25;
    for (const { mesh, range } of objects) {
      const b = mesh.geometry.boundingSphere!;
      const limit = range ? Math.min(nearby, range) : Math.max(640, p.y * 2.7);
      mesh.visible = b.center.distanceToSquared(p) < (limit + b.radius) ** 2;
    }
    const candidates = Object.entries(detail)
      .filter(([name]) => !loaded.has(name) && !waiting.has(name) && !failed.has(name))
      .map(([name, tiles]) => ({ name, d: Math.min(...tiles.map((t) => near(t, p))) }))
      .filter((q) => q.d < nearby && p.y < 460)
      .sort((a, b) => a.d - b.d);
    for (const { name } of candidates.slice(0, Math.max(0, 2 - waiting.size))) {
      waiting.add(name);
      void add(name)
        .then(() => {
          refresh = true;
          countdown = 0;
        })
        .catch((err) => {
          failed.add(name);
          console.warn(err);
        })
        .finally(() => waiting.delete(name));
    }
  }
  return {
    roads,
    buildings,
    update,
    setQuality,
    apply(map: TerrainSystem) {
      tileLand(map, ground);
    },
    status: () => ({
      triangles,
      materials: Object.keys(materials).length + 5,
      textures: images.size,
      loaded: loaded.size,
      pending: waiting.size,
      failed: [...failed],
    }),
  };
}
