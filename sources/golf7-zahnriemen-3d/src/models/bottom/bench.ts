/** Small service table beside the car (world space): the oil pan and the new flange are prepared here. */
import * as THREE from 'three';
import { bake, box, cyl, label, rbox, torus, type Kit } from './kit';

export const TABLE = { x: -1.9, z: 0, top: 0.85 } as const;
/** Where the bench copies go (world space). */
export const BENCH_SUMP_AT = new THREE.Vector3(TABLE.x + 0.25, 0.68, -0.23 - 1.36);
export const BENCH_FLANGE_AT = new THREE.Vector3(TABLE.x, TABLE.top + 0.0285, 0.29);

export function buildTable(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const { x, z, top } = TABLE;
  const w = 0.72;
  const d = 1.12;
  const frame = new THREE.MeshStandardMaterial({ color: 0x1f5a8e, roughness: 0.42, metalness: 0.45 });
  const mat = new THREE.MeshStandardMaterial({ color: 0x33383f, roughness: 0.9, metalness: 0 });
  const wood = new THREE.MeshStandardMaterial({ color: 0xa57a4b, roughness: 0.75, metalness: 0 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x8c3a30, roughness: 0.97, metalness: 0 });

  g.add(rbox([w, 0.035, d], [x, top - 0.024, z], kit.steel, 0.008));
  g.add(rbox([w - 0.05, 0.007, d - 0.05], [x, top - 0.0035, z], mat, 0.003));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = x + sx * (w / 2 - 0.035);
      const pz = z + sz * (d / 2 - 0.035);
      g.add(box([0.035, top - 0.115, 0.035], [px, (top - 0.115) / 2 + 0.075, pz], frame));
      g.add(cyl(0.04, 0.028, [px, 0.04, pz], kit.rubber, 'x', 18));
      g.add(box([0.034, 0.012, 0.05], [px, 0.082, pz], kit.darkSteel));
    }
    // rails
    g.add(box([0.025, 0.045, d - 0.07], [x + sx * (w / 2 - 0.035), top - 0.065, z], frame));
    g.add(box([w - 0.07, 0.045, 0.025], [x, top - 0.065, z + sx * (d / 2 - 0.035)], frame));
  }
  // lower shelf
  g.add(rbox([w - 0.05, 0.02, d - 0.05], [x, 0.27, z], frame, 0.006));
  // handle
  g.add(cyl(0.013, w - 0.08, [x, top - 0.04, z + d / 2 + 0.05], kit.black, 'x', 14));
  for (const sx of [-1, 1]) g.add(box([0.016, 0.016, 0.06], [x + sx * (w / 2 - 0.05), top - 0.04, z + d / 2 + 0.02], kit.steel));

  // wooden blocks that keep the oil pan level
  const bx = BENCH_SUMP_AT.x;
  const bz = BENCH_SUMP_AT.z;
  g.add(rbox([0.03, 0.039, 0.24], [bx - 0.43, top + 0.0195, bz + 1.36], wood, 0.003));
  g.add(rbox([0.03, 0.024, 0.24], [bx - 0.29, top + 0.012, bz + 1.36], wood, 0.003));

  // on the shelf: gasket remover, brake cleaner, paper roll
  const can = (px: number, pz: number, colour: number, text: string): void => {
    const paint = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.35, metalness: 0.4 });
    g.add(cyl(0.034, 0.2, [px, 0.38, pz], paint, 'y', 24));
    g.add(cyl(0.016, 0.02, [px, 0.49, pz], kit.black, 'y', 14));
    const l = label([text], '#ffffff', 0.056, 0.022, 44);
    l.rotation.y = -Math.PI / 2;
    l.position.set(px - 0.0345, 0.39, pz);
    g.add(l);
  };
  can(x - 0.18, z - 0.35, 0xb3261e, 'Entferner');
  can(x - 0.14, z - 0.25, 0x1d4f9e, 'Reiniger');
  g.add(cyl(0.085, 0.23, [x - 0.1, 0.366, z + 0.3], kit.shared.whitePlastic, 'x', 28));
  g.add(cyl(0.025, 0.234, [x - 0.1, 0.366, z + 0.3], wood, 'x', 18));

  // folded rag and a magnetic tray at the edge of the top
  const rag = rbox([0.15, 0.016, 0.11], [x + 0.2, top + 0.008, z + 0.01], cloth, 0.007, 2);
  rag.rotation.y = 0.4;
  g.add(rag);
  const fold = rbox([0.09, 0.012, 0.08], [x + 0.21, top + 0.019, z + 0.0], cloth, 0.006, 2);
  fold.rotation.y = 0.1;
  g.add(fold);
  g.add(cyl(0.07, 0.008, [x - 0.24, top + 0.004, z + 0.46], kit.shared.chrome, 'y', 30));
  g.add(torus(0.07, 0.005, [x - 0.24, top + 0.01, z + 0.46], kit.shared.chrome, 'y', 8, 40));
  return bake(g);
}
