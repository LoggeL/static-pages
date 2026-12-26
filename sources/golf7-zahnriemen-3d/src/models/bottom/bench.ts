/** Stationary service cart and selectable timing-belt kit, in world space. */
import * as THREE from 'three';
import { drawDrive } from '../workshop/drivePrint';
import { FONT, sign } from '../workshop/util';
import { bake, box, cyl, label, rbox, torus, type Kit } from './kit';

export const TABLE = { x: -1.9, z: 0, top: 0.85 } as const;
/** Where the bench copies go (world space). */
export const BENCH_SUMP_AT = new THREE.Vector3(TABLE.x + 0.25, 0.68, -0.23 - 1.36);
export const BENCH_FLANGE_AT = new THREE.Vector3(TABLE.x, TABLE.top + 0.0285, 0.29);

/** The lid faces the player at the front of the cart. Keep this separate from the
 * table so only the carton is outlined when checking parts. */
export function buildTimingKit(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: 0x19314c, roughness: 0.63 });
  const w = 0.462;
  const d = 0.339;
  g.add(rbox([w - 0.006, 0.072, d - 0.006], [0, 0.036, 0], kit.shared.whitePlastic, 0.003));
  g.add(rbox([w, 0.06, d], [0, 0.064, 0], navy, 0.003));
  const top = sign(w - 0.005, d - 0.005, (c, width, height) => {
    c.fillStyle = '#19314c';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#ffb536';
    c.fillRect(0, 0, width, height * 0.035);
    c.font = `800 ${height * 0.066}px ${FONT}`;
    c.fillText('EA288', width * 0.06, height * 0.155);
    c.fillStyle = '#f2f6fc';
    c.font = `900 ${height * 0.09}px ${FONT}`;
    c.fillText('ZAHNRIEMEN-', width * 0.055, height * 0.315, width * 0.54);
    c.fillText('SATZ', width * 0.055, height * 0.425);
    c.font = `600 ${height * 0.044}px ${FONT}`;
    c.fillText('Spannrolle und Umlenkrollen', width * 0.06, height * 0.71);
    c.fillText('Befestigungsteile', width * 0.06, height * 0.775);
    drawDrive(c, width * 0.77, height * 0.765, height * 1.28, true);
    c.fillRect(0, height * 0.87, width, height * 0.13);
    c.fillStyle = '#192e47';
    c.font = `800 ${height * 0.054}px ${FONT}`;
    c.fillText('1.6 TDI   /   CLHA', width * 0.06, height * 0.955);
    for (let i = 0; i < 36; i++) c.fillRect(width * (0.65 + i * 0.008), height * 0.89, width * (i % 3 ? 0.003 : 0.006), height * 0.09);
  }, 1650);
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.0944;
  const side = sign(w - 0.005, 0.054, (c, width, height) => {
    c.fillStyle = '#19314c';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#f2f6fc';
    c.font = `800 ${height * 0.56}px ${FONT}`;
    c.fillText('ZAHNRIEMENSATZ', width * 0.04, height * 0.7);
    c.fillStyle = '#ffb536';
    c.font = `800 ${height * 0.38}px ${FONT}`;
    c.fillText('EA288', width * 0.787, height * 0.65);
  }, 1450);
  side.position.set(0, 0.064, d / 2 + 0.0004);
  g.add(top, side);
  const carton = bake(g);
  carton.rotation.y = -0.165;
  carton.position.set(TABLE.x - 0.035, TABLE.top, TABLE.z - 0.234);
  return carton;
}

/** Foam-lined tray with the pair of locking pins and hex key. */
function pinTray(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  g.add(rbox([0.284, 0.027, 0.154], [0, 0.0135, 0], kit.shared.toolBlue, 0.009));
  g.add(rbox([0.273, 0.009, 0.143], [0, 0.027, 0], kit.rubber, 0.004));
  for (const z of [-0.043, 0]) {
    g.add(cyl(0.004, 0.089, [-0.072, 0.04, z], kit.steel, 'x', 12));
    g.add(cyl(0.0085, 0.065, [0.002, 0.04, z], kit.zinc, 'x', 12));
    for (let i = 0; i < 4; i++) g.add(cyl(0.009, 0.003, [0.007 + i * 0.006, 0.04, z], kit.darkSteel, 'x', 12));
    g.add(torus(0.014, 0.0025, [0.047, 0.04, z], kit.shared.toolRed, 'y', 6, 16));
  }
  g.add(cyl(0.004, 0.22, [-0.007, 0.0355, 0.046], kit.zinc, 'x', 6));
  g.add(cyl(0.004, 0.064, [0.103, 0.0355, 0.017], kit.zinc, 'z', 6));
  return g;
}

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
      g.add(cyl(0.04, 0.028, [px, 0.04, pz], kit.rubber, 'x', 16));
      g.add(cyl(0.01, 0.05, [px, 0.04, pz], kit.zinc, 'x', 8));
      for (const side of [-1, 1]) g.add(box([0.005, 0.055, 0.026], [px + side * 0.018, 0.058, pz], kit.steel));
      g.add(box([0.05, 0.012, 0.05], [px, 0.086, pz], kit.darkSteel));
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

  const tray = pinTray(kit);
  tray.rotation.y = -0.11;
  tray.position.set(x - 0.1, top, z + 0.1);
  g.add(tray);

  // General cleaning supplies on the lower shelf.
  const can = (px: number, pz: number, colour: number, text: string): void => {
    const paint = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.35, metalness: 0.4 });
    g.add(cyl(0.034, 0.2, [px, 0.38, pz], paint, 'y', 24));
    for (const y of [0.285, 0.473]) g.add(cyl(0.035, 0.005, [px, y, pz], kit.zinc, 'y', 20));
    g.add(cyl(0.016, 0.02, [px, 0.49, pz], kit.black, 'y', 14));
    const l = label([text], '#ffffff', 0.056, 0.022, 44);
    l.rotation.y = -Math.PI / 2;
    l.position.set(px - 0.0345, 0.39, pz);
    g.add(l);
  };
  can(x - 0.18, z - 0.35, 0xb3261e, 'Glas');
  can(x - 0.14, z - 0.25, 0x1d4f9e, 'Reiniger');
  g.add(cyl(0.085, 0.23, [x - 0.1, 0.365, z + 0.3], kit.shared.whitePlastic, 'x', 28));
  g.add(cyl(0.025, 0.234, [x - 0.1, 0.365, z + 0.3], wood, 'x', 18));

  // folded rag and a magnetic tray at the edge of the top
  const rag = rbox([0.15, 0.016, 0.11], [x + 0.2, top + 0.008, z + 0.115], cloth, 0.007, 2);
  rag.rotation.y = 0.4;
  g.add(rag);
  const fold = rbox([0.09, 0.012, 0.08], [x + 0.21, top + 0.019, z + 0.105], cloth, 0.006, 2);
  fold.rotation.y = 0.1;
  g.add(fold);
  g.add(cyl(0.07, 0.008, [x - 0.24, top + 0.004, z + 0.46], kit.steel, 'y', 30));
  g.add(torus(0.07, 0.005, [x - 0.24, top + 0.01, z + 0.46], kit.shared.chrome, 'y', 8, 40));
  return bake(g);
}
