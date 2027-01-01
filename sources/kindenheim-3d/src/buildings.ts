import * as THREE from 'three';
import { facadeMaterials } from './facadeMaterials';
import { loadModel } from './modelLoader';
import type { TerrainSystem } from './terrain';
import type { BuildingRecord, LandmarkManifest, LandmarkManifestEntry, TimeOfDayPreset, VillageManifest } from './types';
import { dedupeModelTextures } from './sharedAssets';

export interface LoadedLandmarkInfo {
  key: string;
  name: string;
  position: THREE.Vector3;
  rotationY: number;
  size: THREE.Vector3;
  object: THREE.Object3D;
}

export interface BuildingLoadResult {
  group: THREE.Group;
  landmarks: Map<string, LoadedLandmarkInfo>;
  landmarkCount: number;
  villageChunkCount: number;
  /** Time-of-day contract (see .gfx/BRIEF.md): fades the lit village windows in at dusk. */
  setTimeOfDay: (preset: TimeOfDayPreset, nightFactor: number) => void;
  /**
   * Quality contract (.gfx/review/FIXROUND.md). The village chunks carry their small facade furniture
   * (shutters, gutters, downpipes, gate frames, ivy leaf cards, weathering decals) in separate
   * `*_detail` meshes: `low` hides them, `medium` keeps them but out of the shadow pass.
   */
  setQuality: (level: BuildingQualityLevel) => void;
}

export type BuildingQualityLevel = 'low' | 'medium' | 'high' | 'ultra';

/**
 * Village windows that glow at night are exported as separate materials named
 * `…_Glass_Lit_A|B|C` (same atlas textures as the unlit `…_Window_Glass`, plus an emissive map).
 * Each group switches on at a different point of the dusk ramp and has its own brightness and
 * colour temperature, so the village lights up house by house instead of all at once.
 */
const LIT_WINDOW_GROUPS: Record<string, { on: number; full: number; intensity: number; tint: [number, number, number] }> = {
  A: { on: 0.22, full: 0.62, intensity: 2.6, tint: [1.0, 0.86, 0.66] },
  B: { on: 0.38, full: 0.8, intensity: 1.7, tint: [1.0, 0.74, 0.5] },
  C: { on: 0.55, full: 0.95, intensity: 1.15, tint: [0.92, 0.9, 1.0] },
};
const LIT_WINDOW_RE = /Glass_Lit_([A-C])/;

interface LitWindowMaterial {
  material: THREE.MeshStandardMaterial;
  group: keyof typeof LIT_WINDOW_GROUPS;
}

/**
 * Generic post-load pass for every Blender-built GLB that goes through this loader (village chunks
 * AND hero landmarks): shadows, facade shading and texture filtering. Materials are trusted to be correct PBR as
 * authored (no forced roughness / env intensity), so the lighting pass can treat everything alike.
 */
function tuneLoadedModelMaterials(
  root: THREE.Object3D,
  maxAnisotropy: number,
  applyFacade: ReturnType<typeof facadeMaterials>,
  litOut?: LitWindowMaterial[]
): void {
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    // Everything casts, the window panes included: houses are hollow shells whose window openings are real
    // holes, so the glass is what keeps low sun from shining in one side and out the other.
    // Alpha-blended decals (weathering stains) are the one exception - a stain throws no shadow.
    const isDecalOnly = mats.length > 0 && mats.every((m) => m && /Decal/i.test(m.name));
    obj.castShadow = !isDecalOnly;
    obj.receiveShadow = true;
    if (isDecalOnly) obj.renderOrder = 2;

    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      applyFacade(mat);
      if (/Decal/i.test(mat.name)) {
        // coplanar-ish overlays 8 mm in front of the plaster: never write depth, pull towards the camera
        mat.transparent = true;
        mat.depthWrite = false;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = -2;
        mat.polygonOffsetUnits = -4;
      }
      if (mat.map) mat.map.anisotropy = Math.min(8, maxAnisotropy);
      if (mat.normalMap) mat.normalMap.anisotropy = Math.min(8, maxAnisotropy);
      if (mat.roughnessMap) mat.roughnessMap.anisotropy = Math.min(4, maxAnisotropy);
      if (mat.emissiveMap) mat.emissiveMap.anisotropy = Math.min(8, maxAnisotropy);

      const lit = litOut ? LIT_WINDOW_RE.exec(mat.name) : null;
      if (lit && litOut) {
        const group = lit[1] as keyof typeof LIT_WINDOW_GROUPS;
        const cfg = LIT_WINDOW_GROUPS[group];
        mat.emissive.setRGB(cfg.tint[0], cfg.tint[1], cfg.tint[2]);
        mat.emissiveIntensity = 0; // daylight: identical to the unlit glass
        litOut.push({ material: mat, group });
      }
    }
  });
}

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'target' in err) return 'network / decode error (see the browser console for the request)';
  return String(err);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function resolveLandmarkPosition(entry: LandmarkManifestEntry, terrain: TerrainSystem): THREE.Vector3 {
  let x = 0;
  let z = 0;
  let rawY: number | undefined;

  if (Array.isArray(entry.position) && entry.position.length >= 3) {
    x = entry.position[0];
    rawY = entry.position[1];
    z = entry.position[2];
  } else if (Array.isArray(entry.center) && entry.center.length >= 2) {
    x = entry.center[0];
    z = entry.center[1];
    rawY = entry.baseElevationM;
  }

  const terrainY = terrain.getTerrainHeight(x, z);
  let y = terrainY;

  if (typeof rawY === 'number' && Number.isFinite(rawY)) {
    // Use manifest baseElevationM when it's in relative terrain space (within 6m of terrain sample).
    // Guard against absolute NHN elevation if rawY is close to terrainY + minElevationM.
    if (Math.abs(rawY - terrainY) <= 6.0) {
      y = rawY;
    } else if (Math.abs(rawY - terrain.meta.minElevationM - terrainY) <= 6.0) {
      y = rawY - terrain.meta.minElevationM;
    }
  }

  return new THREE.Vector3(x, y, z);
}

/** Night multiplier for landmark `Emissive` / `Lamp` materials (authored dim so they stay dark by day). */
const LANDMARK_NIGHT_GLOW_GAIN = 7;

export async function loadAllBuildings(
  landmarksManifest: LandmarkManifest | null,
  villageManifest: VillageManifest | null,
  terrain: TerrainSystem,
  maxAnisotropy: number,
  onSubProgress?: (done: number, total: number, label: string) => void,
  buildings: BuildingRecord[] = [],
  includeVillage = true
): Promise<BuildingLoadResult> {
  const group = new THREE.Group();
  group.name = 'KindenheimBuildings';

  const landmarksGroup = new THREE.Group();
  landmarksGroup.name = 'HeroLandmarks';
  group.add(landmarksGroup);

  const villageGroup = new THREE.Group();
  villageGroup.name = 'VillageChunks';
  group.add(villageGroup);

  const applyFacade = facadeMaterials(terrain, buildings);
  const litWindows: LitWindowMaterial[] = [];
  const villageDetailMeshes: THREE.Mesh[] = [];
  // Hero landmarks author their night-glow materials (leaded glass, clock dials, lanterns) dim, with
  // `Emissive` / `Lamp` in the name; they are ramped up with nightFactor in setTimeOfDay below.
  const landmarkGlow: { material: THREE.MeshStandardMaterial; dayIntensity: number }[] = [];
  // Dev hook for the village builder: `?villageDir=_wip` loads work-in-progress chunks from a sub-folder.
  const wipDir = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('villageDir') : null;
  const landmarks = new Map<string, LoadedLandmarkInfo>();

  // Both manifests are required data: a missing one must stop the load with a clear message.
  if (!landmarksManifest) throw new Error('[buildings] landmarks manifest missing (assets/models/landmarks/manifest.json did not load)');
  if (!villageManifest) throw new Error('[buildings] village manifest missing (assets/models/village/manifest.json did not load)');
  const landmarkEntries = landmarksManifest.landmarks;
  const chunkEntries = villageManifest.chunks;
  if (!Array.isArray(chunkEntries) || chunkEntries.length === 0) {
    throw new Error('[buildings] village manifest lists no chunks - the village cannot be built');
  }
  if (!Array.isArray(landmarkEntries)) throw new Error('[buildings] landmarks manifest has no "landmarks" array');
  const totalJobs = landmarkEntries.length + (includeVillage ? chunkEntries.length : 0);
  let finishedJobs = 0;
  let loadFailed = false;
  let landmarkCount = 0;
  let villageChunkCount = 0;

  const landmarkTasks = landmarkEntries.map(async (entry, idx) => {
    const url = entry.glbPath;
    if (!url) throw new Error(`[buildings] landmark #${idx} (${entry.key ?? entry.id ?? '?'}) has no glbPath in the landmarks manifest`);
    try {
      const gltf = await loadModel(url);
      const model = gltf.scene;
      dedupeModelTextures(model);
      tuneLoadedModelMaterials(model, maxAnisotropy, applyFacade);
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          if (!std || !std.isMeshStandardMaterial || !/Emissive|Lamp/i.test(std.name)) continue;
          if (landmarkGlow.some((g) => g.material === std)) continue;
          landmarkGlow.push({ material: std, dayIntensity: std.emissiveIntensity });
        }
      });

      const pos = resolveLandmarkPosition(entry, terrain);
      const rotY = entry.rotationRad ?? entry.rotationY ?? 0;

      model.position.copy(pos);
      model.rotation.y = rotY;
      if (typeof entry.scale === 'number') {
        model.scale.setScalar(entry.scale);
      } else if (Array.isArray(entry.scale) && entry.scale.length === 3) {
        model.scale.set(entry.scale[0], entry.scale[1], entry.scale[2]);
      }

      const key = (entry.key ?? entry.id ?? `landmark_${idx}`).toLowerCase();
      const name = entry.name ?? entry.key ?? `Wahrzeichen ${idx + 1}`;
      model.name = `Landmark_${key}`;
      model.userData = { landmarkKey: key, name, osmId: entry.osmId, osmIds: entry.osmIds };

      landmarksGroup.add(model);
      model.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);

      landmarks.set(key, {
        key,
        name,
        position: pos,
        rotationY: rotY,
        size,
        object: model,
      });
      landmarkCount++;
    } catch (err) {
      loadFailed = true;
      throw new Error(`[buildings] Failed to load landmark ${url}: ${describeError(err)}`, { cause: err });
    } finally {
      finishedJobs++;
      // After the first failure no more progress: the load is lost and the error is what the player must see.
      if (!loadFailed) onSubProgress?.(finishedJobs, totalJobs, `Lade Wahrzeichen (${finishedJobs}/${totalJobs})…`);
    }
  });

  const villageTasks = (includeVillage ? chunkEntries : []).map(async (chunk, idx) => {
    let url = chunk.glbPath;
    if (!url) throw new Error(`[buildings] village chunk #${idx} has no glbPath in the village manifest`);
    if (wipDir && /^[\w-]+$/.test(wipDir)) url = url.replace(/\/(village_[^/]+\.glb)$/, `/${wipDir}/$1`);
    try {
      const gltf = await loadModel(url);
      const model = gltf.scene;
      dedupeModelTextures(model);
      tuneLoadedModelMaterials(model, maxAnisotropy, applyFacade, litWindows);
      // `<chunk>_detail` node = small facade furniture; its meshes are the quality lever (see setQuality)
      model.traverse((obj) => {
        if (!/_detail$/.test(obj.name)) return;
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) villageDetailMeshes.push(child as THREE.Mesh);
        });
      });
      model.name = chunk.name ? `Village_${chunk.name}` : `VillageChunk_${idx}`;
      villageGroup.add(model);
      villageChunkCount++;
    } catch (err) {
      loadFailed = true;
      throw new Error(`[buildings] Failed to load village chunk ${url}: ${describeError(err)}`, { cause: err });
    } finally {
      finishedJobs++;
      if (!loadFailed) onSubProgress?.(finishedJobs, totalJobs, `Lade Ortskern-Gebäude (${finishedJobs}/${totalJobs})…`);
    }
  });

  // Every job is waited for (no decoder disposed under a running parse) and every failure is reported, not
  // only the first one.
  const settled = await Promise.allSettled([...landmarkTasks, ...villageTasks]);
  const failures = settled.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []));
  if (failures.length > 0) {
    const lines = failures.map((reason) => `- ${reason instanceof Error ? reason.message : String(reason)}`);
    throw new AggregateError(
      failures,
      `${failures.length} von ${totalJobs} Gebäudemodellen konnten nicht geladen werden:\n${lines.join('\n')}`
    );
  }

  const detailCastsShadow = villageDetailMeshes.map((m) => m.castShadow);
  const setQuality = (level: BuildingQualityLevel): void => {
    villageDetailMeshes.forEach((mesh, i) => {
      mesh.visible = level !== 'low';
      mesh.castShadow = detailCastsShadow[i] && (level === 'high' || level === 'ultra');
    });
  };

  // The same material name exists once per chunk GLB; all of them follow the same ramp.
  const setTimeOfDay = (_preset: TimeOfDayPreset, nightFactor: number): void => {
    const n = Number.isFinite(nightFactor) ? Math.min(1, Math.max(0, nightFactor)) : 0;
    for (const { material, group: g } of litWindows) {
      const cfg = LIT_WINDOW_GROUPS[g];
      material.emissiveIntensity = cfg.intensity * smoothstep(cfg.on, cfg.full, n);
    }
    for (const { material, dayIntensity } of landmarkGlow) {
      material.emissiveIntensity = dayIntensity * (1 + LANDMARK_NIGHT_GLOW_GAIN * n);
    }
  };

  return {
    group,
    landmarks,
    landmarkCount,
    villageChunkCount,
    setTimeOfDay,
    setQuality,
  };
}
