// Laden mit Fortschritt; alle Pfade relativ zu assets/, mit Versionsmarke gegen alten Browser-Cache.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/** Ein zweiter und dritter Versuch, falls im Funknetz eine Anfrage abbricht. */
async function retry(make, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await make(); }
    catch (e) {
      if (i >= tries || /\b404\b/.test(e?.message ?? "")) throw e;
      await new Promise((r) => setTimeout(r, 500 * i));
    }
  }
}

export class Assets {
  constructor(base = "./assets/", version = "", onProgress = null) {
    this.base = base;
    this.version = version;
    this.manager = new THREE.LoadingManager();
    this.onProgress = onProgress;
    this.done = 0;
    this.started = 0;
    const draco = new DRACOLoader(this.manager);
    draco.setDecoderPath("./vendor/draco/");
    this.gltfLoader = new GLTFLoader(this.manager);
    this.gltfLoader.setDRACOLoader(draco);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.textureLoader = new THREE.TextureLoader(this.manager);
    this.cache = new Map();
  }
  url(path) { return this.base + path + (this.version ? `?v=${this.version}` : ""); }
  track(promise) {
    this.started++;
    const report = () => { this.done++; this.onProgress?.(this.done / Math.max(1, this.started)); };
    return promise.then((v) => { report(); return v; }, (e) => { report(); throw e; });
  }
  once(key, make) {
    if (!this.cache.has(key)) {
      const p = this.track(retry(make)).catch((e) => { this.cache.delete(key); throw e; });
      this.cache.set(key, p);
    }
    return this.cache.get(key);
  }
  /** Szenengraphen werden beim Aufbau zerlegt, darum nicht wiederverwenden. */
  release(path) { this.cache.delete(path); }
  json(path) {
    return this.once(path, async () => {
      const r = await fetch(this.url(path));
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
      return r.json();
    });
  }
  gltf(path) { return this.once(path, () => this.gltfLoader.loadAsync(this.url(path))); }
  texture(path) { return this.once(path, () => this.textureLoader.loadAsync(this.url(path))); }
}
