import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { getTextureBudgetLevel, replaceTextureImage } from './sharedAssets';
import { resolveAssetUrl } from './url';

// Dev builds and individual work-in-progress models can use the original GLBs.
// Production preloads four independent files while WebGL is initialising.
type Pack = Map<string, Uint8Array<ArrayBuffer>>;
const urls = new Map(Array.from(document.querySelectorAll<HTMLMetaElement>('meta[data-model-pack]'),
  (el) => [el.dataset.modelPack!, el.content]));
const pending = new Map<string, Promise<Pack>>();
let failedImages = false;
const sources = new Map<string, Promise<THREE.Texture>>();
const imageKeys = new WeakMap<THREE.Source, string>();
const draco = new DRACOLoader().setDecoderPath(resolveAssetUrl('assets/models/village/draco/'));
const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);

async function fetchPack(url: string): Promise<Pack> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const data = await response.arrayBuffer();
  const start = 4 + new DataView(data).getUint32(0, true);
  const index: Record<string, [number, number]> = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, start - 4)));
  // Share the backing buffer. Copy only entries when needed by the decoder.
  const pack: Pack = new Map();
  for (const [key, [pos, length]] of Object.entries(index)) {
    if (pos < 0 || length <= 0 || start + pos + length > data.byteLength) throw new Error(`${url}: invalid entry ${key}`);
    pack.set(key, new Uint8Array(data, start + pos, length));
  }
  return pack;
}

export function startModelLoading(includeVillage = true): void {
  draco.preload();
  // A custom texture benchmark must see the unmodified source pixels.
  const params = new URLSearchParams(location.search);
  if (params.get('texBudget') === 'off' || params.has('texCaps')) return;
  for (const name of ['world', 'village', 'tractor', 'textures']) {
    if (!includeVillage && name === 'village') continue;
    const url = urls.get(name);
    if (!url) continue;
    pending.set(name, fetchPack(url).catch((err) => {
      if (name === 'textures') failedImages = true;
      // A stale HTML file at a CDN edge can still reference last release's packs.
      console.warn(`[models] Falling back to original GLBs for ${name}`, err);
      return new Map();
    }));
  }
}

function decode(bytes: Uint8Array<ArrayBuffer>): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([bytes]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

// Share decoded pixels across GLBs, while GLTFLoader still sets each sampler,
// name, UV transform and colour space on its own Texture.
loader.register((parser: GLTFParser) => {
  const loadSource = parser.loadImageSource.bind(parser);
  const loadTexture = parser.loadTextureImage.bind(parser);
  const image = (index: number) => parser.json.images[index] as { uri?: string; name?: string };
  parser.loadImageSource = async (index, imageLoader) => {
    const uri = image(index).uri;
    if (!uri || uri.startsWith('data:')) return loadSource(index, imageLoader);
    const key = uri.startsWith('shared/') ? uri.slice(7) : null;
    const url = key ?? THREE.LoaderUtils.resolveURL(uri, parser.options.path);
    let source = sources.get(url);
    if (!source) {
      source = key ? (async () => {
        const bytes = (await pending.get('textures'))?.get(key);
        if (!bytes) throw new Error(`Missing model texture ${key}`);
        const texture = new THREE.Texture(await decode(bytes));
        imageKeys.set(texture.source, key);
        return texture;
      })() : loadSource(index, imageLoader);
      sources.set(url, source);
    }
    return (await source).clone();
  };
  // GLTFLoader normally converts a failed image to a missing material map.
  parser.loadTextureImage = async (texture, index, imageLoader) => {
    const result = await loadTexture(texture, index, imageLoader);
    if (!result) throw new Error(`Cannot decode model texture ${image(index).name ?? image(index).uri ?? index}`);
    return result;
  };
  return { name: 'KindenheimSharedImages' };
});

export async function loadModel(url: string): Promise<GLTF> {
  const path = url.split('assets/models/').pop()!;
  const group = path.startsWith('village/village_') ? 'village' : path.startsWith('tractor/') ? 'tractor' : 'world';
  const model = (await pending.get(group))?.get(path);
  if (!model || failedImages) return loader.loadAsync(url);
  // Start geometry decoding while the texture pack is still on the wire.
  // Only the image handler above needs to wait for it.
  try {
    return await loader.parseAsync(model.slice().buffer, '');
  } catch (error) {
    console.warn('[models] Loading original ' + path, error);
    return loader.loadAsync(url);
  }
}

/** Drop compressed source bytes and the decoder workers after the last GLB. */
export function finishModelLoading(): void {
  pending.clear();
  sources.clear();
  draco.dispose();
}

/** Higher mip levels are optional. A weak connection must never stop the driving loop. */
export async function streamModelDetails(textures: THREE.Texture[]): Promise<void> {
  const level = getTextureBudgetLevel();
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (level === 'low' || connection?.saveData || !urls.size) return;
  const byKey = new Map<string, THREE.Texture[]>();
  for (const texture of textures) {
    const key = imageKeys.get(texture.source);
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key)!.push(texture);
  }
  if (!byKey.size) return;
  const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  const tiers = ['detail'];
  if (level !== 'medium') tiers.push('fine');
  if (level === 'ultra') tiers.push('ultra');
  for (const tier of tiers) {
    const url = urls.get(tier);
    if (!url) continue;
    try {
      const pack = await fetchPack(url);
      for (const [key, bytes] of pack) {
        const users = byKey.get(key);
        if (!users) continue;
        const bitmap = await decode(bytes);
        // Upload at most one higher-resolution source per frame.
        await frame();
        replaceTextureImage(users, bitmap);
      }
    } catch (err) {
      console.warn(`[models] Keeping the initial textures for ${tier}`, err);
    }
  }
}
