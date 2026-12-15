// Gelände und Umgebung für 2,5D und 3D (siehe ARCHITECTURE.md), alles in Weltkoordinaten.
import * as THREE from 'three';
import { deriveLayout } from './layout.js';
import { createHeightfield } from './heightfield.js';
import { gridLines } from './geometry.js';
import { createTerrain, createStudio } from './terrain.js';
import { createBuildings } from './buildings.js';
import { createVegetation, createHardscape } from './vegetation.js';
import { createLines } from './lines.js';
import { createOcclusion } from './occlusion.js';

export function createSiteModel({ cfg, ground, placement, spec, materials, quality = 'high' }) {
  const low = quality === 'low';
  const layout = deriveLayout({ cfg, placement, spec });
  const { patch, dense } = layout;
  // Am Haus immer fein, sonst weicht das Netz neben den Wänden vom Messraster ab
  const fine = 0.25, coarse = low ? 1.6 : 1;
  const xs = gridLines(patch.x0, patch.x1, dense.x0, dense.x1, fine, coarse);
  const zs = gridLines(patch.z0, patch.z1, dense.z0, dense.z1, fine, coarse);
  const own = [layout.p213, layout.p214, layout.p215];
  const { height, min, max } = createHeightfield({ ground, patch, own, pads: layout.pads, xs, zs });
  // Umriss des Hauses mit Dachüberstand und Außentreppe: davor darf nichts die Sicht nehmen
  const env = spec.footprint.envelope3DLocal;
  const occlusion = createOcclusion([[env.minX, env.minZ], [env.maxX, env.minZ], [env.maxX, env.maxZ], [env.minX, env.maxZ],
    ...spec.entrance.side.exteriorFootprintLocal].map(([x, z]) => placement.transform.toWorldXZ(x, z)));

  const terrain = createTerrain({ layout, height, minY: min, xs, zs, materials, corners: placement.cornersXZ });
  const studio = createStudio({ layout, height, xs, zs, spec, placement });
  const buildings = createBuildings({ cfg, patch, height, xs, zs, materials, occlusion });
  const vegetation = createVegetation({ layout, height, materials, quality, occlusion });
  const hardscape = createHardscape({ layout, height, materials });
  let corridor = placement.sewer?.corridorActive_m ?? cfg.sewer.corridor_m;
  const lines = createLines({ cfg, layout, height, xs, zs, materials, corridor });

  const group = new THREE.Group();
  group.name = 'grundstueck';
  const surroundings = new THREE.Group();
  surroundings.name = 'umgebung';
  surroundings.add(terrain.group, hardscape.group, buildings.group, vegetation.group, ...Object.values(lines.groups));
  studio.group.visible = false;
  group.add(surroundings, studio.group);

  const siteBounds = new THREE.Box3(
    new THREE.Vector3(patch.x0 - 0.25, terrain.baseY, patch.z0 - 0.25),
    new THREE.Vector3(patch.x1 + 0.25, Math.max(max + 6, placement.terrain.ridgeWorldY), patch.z1 + 0.25),
  );
  const setCorridor = (m) => {
    if (m === corridor || !Number.isFinite(m)) return;
    corridor = m;
    lines.setCorridor(m);
  };

  return {
    group,
    apply(state = {}) {
      if (state.scope) {
        surroundings.visible = state.scope !== 'house';
        studio.group.visible = state.scope === 'house';
      }
      const show = (node, value) => { if (value !== undefined) node.visible = !!value; };
      show(buildings.group, state.neighbors);
      show(vegetation.group, state.vegetation);
      show(lines.groups.bounds, state.bounds);
      show(lines.groups.sewer, state.sewer);
      show(lines.groups.baugrenze, state.baugrenze);
      if (state.house !== undefined) {
        terrain.lid.visible = studio.lid.visible = !state.house;
        lines.setHouseShown(!!state.house);
      }
      if (state.corridor !== undefined) setCorridor(state.corridor);
    },
    setCorridor,
    setViewDirection(dx, dz) {
      buildings.setViewDirection(dx, dz);
      vegetation.setViewDirection(dx, dz);
    },
    groundHeight: (x, z) => height(x, z),
    getBounds: () => siteBounds.clone(),
    dispose() {
      for (const part of [terrain, studio, buildings, vegetation, hardscape, lines]) part.dispose();
      group.removeFromParent();
    },
  };
}
