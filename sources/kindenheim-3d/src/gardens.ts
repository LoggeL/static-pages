import gardenUrl from './atlas/garden.json?url';
import { classic, inFarm } from './farm';
import type { VegetationLayout } from './scenery';
import { YARD } from './boxingLocation';

type Gardens = {
  plants: [number, number, number, number][];
  edges: [number, number, number, number, string, number][];
  hedges: [[number, number][], number, number, number][];
};

export async function loadGardens(): Promise<Gardens> {
  if (classic) return { edges: [], hedges: [], plants: [] };
  const response = await fetch(gardenUrl);
  if (!response.ok) throw new Error('Dorfgrün fehlt (' + response.status + ')');
  return response.json();
}

// A spatial hash keeps the second planting survey out of existing crowns and hedgerows.
class Spacing {
  private buckets = new Map<number, [number, number, number][]>();
  add(x: number, z: number, radius: number) {
    const k = Math.floor(x / 5) * 1024 + Math.floor(z / 5);
    const bucket = this.buckets.get(k) ?? [];
    bucket.push([x, z, radius]);
    this.buckets.set(k, bucket);
  }
  clear(x: number, z: number, radius: number) {
    const k = Math.floor(x / 5) * 1024 + Math.floor(z / 5);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const entries = this.buckets.get(k + i * 1024 + j);
        if (entries?.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r + radius) ** 2)) return false;
      }
    return true;
  }
}

export function addGardens(
  data: Gardens,
  layout: VegetationLayout,
  clear: (x: number, z: number, r: number) => boolean
) {
  if (classic) return;
  const occupied = new Spacing();
  const free = (x: number, z: number, r: number) =>
    !inFarm(x, z) && Math.hypot(x - YARD.x, z - YARD.z) > 8 + r && clear(x, z, r);
  const markLine = (a: number, b: number, x: number, z: number, r: number) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(a - x, b - z)));
    for (let j = 0; j <= steps; j++) occupied.add(a + ((x - a) * j) / steps, b + ((z - b) * j) / steps, r);
  };
  layout.trees = layout.trees.filter((t) => !inFarm(t.x, t.z));
  layout.shrubs = layout.shrubs.filter((t) => !inFarm(t.x, t.z));
  for (const t of layout.trees) occupied.add(t.x, t.z, Math.min(2.4, t.crownRadiusM * 0.65));
  for (const h of layout.hedges) {
    for (let j = 1; j < h.points.length; j++) markLine(...h.points[j - 1], ...h.points[j], Math.min(2, h.widthM * 0.5));
  }
  // The actual wall and fence meshes come from the original render tiles.
  for (const [x0, z0, x1, z1] of data.edges) markLine(x0, z0, x1, z1, 0.35);
  let lines = 0,
    trees = 0,
    bushes = 0;
  for (const [points, widthM, heightM, wild] of data.hedges) {
    // Leave gaps where a line crosses a lane, existing wall or a building.
    let placed = false;
    for (let j = 1; j < points.length; j++) {
      const [x, z] = points[j - 1],
        [u, v] = points[j],
        distance = Math.hypot(u - x, v - z);
      const steps = Math.max(1, Math.ceil(distance / 1.2));
      const at = (t: number): [number, number] => [x + ((u - x) * t) / steps, z + ((v - z) * t) / steps];
      let start = -1;
      for (let i = 0; i <= steps; i++) {
        const p = at(i),
          ok = free(...p, widthM * 0.55) && occupied.clear(...p, 0.28);
        if (ok && start === -1) start = i;
        if (start >= 0 && (!ok || i === steps)) {
          const end = ok ? i : i - 1;
          if (((end - start) * distance) / steps > 0.8) {
            const a = at(start),
              d = at(end);
            layout.hedges.push({ points: [a, d], widthM, heightM, kind: wild ? 'wild' : 'clipped', conf: 0.96 });
            markLine(...a, ...d, widthM / 2);
            placed = true;
          }
          start = -1;
        }
      }
    }
    if (placed) lines++;
  }
  for (const shrub of layout.shrubs) occupied.add(shrub.x, shrub.z, Math.min(1.5, shrub.radiusM * 0.7));
  for (const [x, z, k, h] of data.plants) {
    const tree = k < 40;
    const radius = tree ? Math.min(1.8, h * 0.39) : Math.max(0.4, Math.min(0.95, h * 0.71));
    if (!free(x, z, radius) || !occupied.clear(x, z, radius)) continue;
    occupied.add(x, z, radius);
    if (tree) {
      layout.trees.push({
        x,
        z,
        crownRadiusM: radius,
        heightM: h,
        kind: k < 13 ? 'fruit' : 'broadleaf',
        zone: 'garden',
        conf: 0.94,
        hue: 0,
      });
      trees++;
    } else {
      layout.shrubs.push({ x, z, radiusM: radius, heightM: h, conf: 0.9 });
      bushes++;
    }
  }
  return { lines, trees, bushes };
}
