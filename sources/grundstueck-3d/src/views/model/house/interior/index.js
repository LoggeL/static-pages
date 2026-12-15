// Innenausbau: Böden, Decken, Innenwände und -türen, Innentreppen, Möbel und Leitungen
// in Haus-lokalen Koordinaten. Alle Maße kommen aus spec (siehe ARCHITECTURE.md).
import * as THREE from 'three';
import { createBuilder } from './builder.js';
import { buildShell } from './shell.js';
import { buildWalls } from './walls.js';
import { buildStairs } from './stairs.js';
import { buildFurniture } from './furniture/index.js';
import { buildServices } from './services.js';

// Wenige Sonderfälle leiten sich von Materialien der Fabrik ab (Kopien, das Original bleibt unberührt).
const VARIANTS = {
  darkGlass: ['steel', { color: '#171c1d', roughness: 0.12, metalness: 0.4, map: null, roughnessMap: null, normalMap: null }],
  mirror: ['zinc', { color: '#dfe8ea', roughness: 0.04, metalness: 1, map: null, roughnessMap: null, normalMap: null }],
  lamp: ['ceramic', { color: '#fff4d6', emissive: '#ffcf7a', emissiveIntensity: 0.9 }],
};
const SERVICE_LAYERS = new Set(['svc-water', 'svc-power']);
const FLAT = new Set(['floorWood', 'floorTile', 'mirror', 'darkGlass']);

export function createInterior({ spec, materials, quality = 'high', serviceDesign = null }) {
  const group = new THREE.Group();
  group.name = 'haus-innen';
  const own = [];
  const cache = new Map();

  function resolve(name) {
    const variant = VARIANTS[name];
    if (!variant) return materials.get(name);
    if (!cache.has(name)) {
      const [base, props] = variant;
      const m = materials.get(base).clone();
      for (const [key, value] of Object.entries(props)) {
        if (m[key]?.isColor) m[key].set(value);
        else if (key in m) m[key] = value;
      }
      cache.set(name, m);
      own.push(m);
    }
    return cache.get(name);
  }

  const { length, width } = spec.footprint;
  const builder = createBuilder({ length, width, low: quality === 'low' });
  buildShell(builder, spec);
  buildWalls(builder, spec);
  buildStairs(builder, spec);
  buildFurniture(builder, spec);
  buildServices(builder, spec, serviceDesign);
  const meshes = builder.finalize(resolve, group);

  // Flächen und Kleinteile, deren Schatten man nicht sieht, sparen den Schattendurchgang
  const casts = (m) => m.castShadow && !SERVICE_LAYERS.has(m.userData.layer) && !FLAT.has(m.userData.material);
  meshes.forEach((m) => { m.userData.casts = casts(m); });

  // Leitungen zusätzlich schwach durchscheinend, damit Trassen in Wänden und Decken lesbar bleiben
  const ghosts = new Map();
  // nur Rohre und Kabel, nicht die Fittinge und Leuchten
  for (const mesh of meshes.filter((m) => SERVICE_LAYERS.has(m.userData.layer) && ['water', 'power'].includes(m.userData.material))) {
    const key = mesh.userData.material;
    if (!ghosts.has(key)) {
      const m = resolve(key).clone();
      Object.assign(m, { transparent: true, opacity: 0.2, depthTest: false, depthWrite: false });
      ghosts.set(key, m);
      own.push(m);
    }
    const ghost = new THREE.Mesh(mesh.geometry, ghosts.get(key));
    ghost.name = `${mesh.name}:durchschein`;
    ghost.userData = { ...mesh.userData, ghost: true };
    ghost.renderOrder = 20;
    ghost.raycast = () => {}; // nicht anmessbar
    group.add(ghost);
  }

  function apply({ level = 'full', furniture = true, services = {} } = {}) {
    const cut = (storey) => level === storey; // 'eg' bzw. 'og' schneidet die Wände dieses Geschosses
    for (const mesh of group.children) {
      const { level: storey, layer } = mesh.userData;
      let visible = !(level === 'eg' && storey === 'og');
      // Wände und U-Treppe gibt es in voller Höhe und geschnitten
      if (layer === 'walls' || layer === 'stairFull') visible &&= !cut(storey);
      else if (layer === 'wallsCut' || layer === 'stairCut') visible &&= cut(storey);
      else if (layer === 'roofCeil') visible &&= level === 'full';
      // EG-Möbel liegen in der OG-Ansicht unsichtbar unter der Decke
      else if (layer === 'furn') visible &&= !!furniture && !(level === 'og' && storey === 'eg');
      else if (layer === 'furnHigh') visible &&= !!furniture && !cut(storey) && !(level === 'og' && storey === 'eg');
      // wie im 2D-Grundriss zeigt das OG nur seine eigenen Leitungen
      else if (SERVICE_LAYERS.has(layer)) visible &&= !!services[layer.slice(4)] && !(level === 'og' && storey !== 'og');
      mesh.visible = visible;
      // Im geschlossenen Haus wirft der Innenausbau keine sichtbaren Schatten
      mesh.castShadow = level !== 'full' && mesh.userData.casts;
    }
  }
  apply();

  return {
    group,
    apply,
    dispose() {
      new Set(group.children.map((m) => m.geometry)).forEach((g) => g.dispose());
      own.forEach((m) => m.dispose());
      group.clear();
      group.removeFromParent();
    },
  };
}
