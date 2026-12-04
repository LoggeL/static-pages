/** Oil pan (also used for the bench copy), insulation shell, G266 plug, residue and sealant bead. */
import * as THREE from 'three';
import { mesh } from '../../core/geometry';
import { DRAIN, GEARBOX_BOLTS, PAN, SENSOR, SUMP_BOLTS } from './dims';
import {
  bake,
  box,
  boltShape,
  cyl,
  fixedBolt,
  label,
  planRect,
  planXZ,
  plateY,
  rbox,
  rng,
  roundedRect,
  torus,
  type Kit,
  type V3,
} from './kit';

const smooth = (t: number): number => {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Height of the outer floor of the pan along the crank axis. */
export function floorAt(x: number): number {
  if (x <= -0.362) return 0.215;
  if (x < -0.326) return THREE.MathUtils.lerp(0.215, 0.2, smooth((x + 0.362) / 0.036));
  if (x <= -0.142) return 0.2;
  if (x < -0.104) return THREE.MathUtils.lerp(0.2, 0.318, smooth((x + 0.142) / 0.038));
  return 0.318;
}

const TOP = 0.3432;
const WALL_Z0 = 1.2385;
const WALL_Z1 = 1.4815;

/** Cross section (z, y) at position x, `t` = inset for the inner skin. */
function section(x: number, t: number, round: number): THREE.Vector2[] {
  const floor = Math.min(floorAt(x) + t + round, TOP - 0.008);
  const z0 = WALL_Z0 + t + round;
  const z1 = WALL_Z1 - t - round;
  const depth = TOP - floor;
  const taper = 0.014 * Math.min(1, depth / 0.12);
  const r = Math.min(0.022, depth * 0.55);
  const pts: THREE.Vector2[] = [];
  const line = (az: number, ay: number, bz: number, by: number, n: number): void => {
    for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(az + ((bz - az) * i) / n, ay + ((by - ay) * i) / n));
  };
  const arc = (cz: number, cy: number, from: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const a = from + (Math.PI / 2) * (i / n);
      pts.push(new THREE.Vector2(cz + r * Math.cos(a), cy + r * Math.sin(a)));
    }
  };
  line(z0, TOP, z0 + taper, floor + r, 3);
  arc(z0 + taper + r, floor + r, Math.PI, 6);
  line(z0 + taper + r, floor, z1 - taper - r, floor, 4);
  arc(z1 - taper - r, floor + r, Math.PI * 1.5, 6);
  line(z1 - taper, floor + r, z1, TOP, 3);
  pts.push(new THREE.Vector2(z1, TOP));
  return pts;
}

/** One skin of the pan: lofted trough plus the two end walls. */
function panSkin(t: number): THREE.BufferGeometry {
  const x0 = PAN.wallX0 + t;
  const x1 = PAN.wallX1 - t;
  const stations = [
    x0, x0 + 0.003, x0 + 0.01, -0.45, -0.4, -0.362, -0.353, -0.344, -0.335, -0.326, -0.29, -0.25, -0.2, -0.17, -0.142,
    -0.133, -0.123, -0.113, -0.104, -0.08, -0.055, x1 - 0.01, x1 - 0.003, x1,
  ];
  const roundAt = (x: number): number => {
    const edge = Math.min(x - x0, x1 - x);
    if (edge >= 0.01) return 0;
    const k = 1 - edge / 0.01;
    return 0.007 * k * k;
  };
  const sections = stations.map((x) => section(x, t, roundAt(x)));
  const n = sections[0].length;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  stations.forEach((x, i) => {
    let arcLength = 0;
    sections[i].forEach((p, j) => {
      if (j) arcLength += p.distanceTo(sections[i][j - 1]);
      position.push(x, p.y, p.x);
      uv.push(x * 3.2, arcLength * 3.2);
    });
  });
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      const b = a + n;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const trough = new THREE.BufferGeometry();
  trough.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  trough.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  trough.setIndex(index);
  trough.computeVertexNormals();

  // end walls
  const capPos: number[] = [];
  const capNormal: number[] = [];
  const capUv: number[] = [];
  for (const end of [0, stations.length - 1]) {
    const contour = sections[end];
    const faces = THREE.ShapeUtils.triangulateShape(contour.slice(), []);
    for (const face of faces) {
      const tri = end === 0 ? face : [face[0], face[2], face[1]];
      for (const k of tri) {
        const p = contour[k];
        capPos.push(stations[end], p.y, p.x);
        capNormal.push(end === 0 ? -1 : 1, 0, 0);
        capUv.push(p.x * 3.2, p.y * 3.2);
      }
    }
  }
  const flat = trough.toNonIndexed();
  const merged = new THREE.BufferGeometry();
  const join = (name: string, extra: number[], size: number): void => {
    const a = flat.getAttribute(name).array as Float32Array;
    const out = new Float32Array(a.length + extra.length);
    out.set(a);
    out.set(extra, a.length);
    merged.setAttribute(name, new THREE.BufferAttribute(out, size));
  };
  join('position', capPos, 3);
  join('normal', capNormal, 3);
  join('uv', capUv, 2);
  return merged;
}

/** The pan itself in car coordinates (without drain plug). Baked: share its geometry for copies. */
export function buildPan(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(panSkin(0), kit.panAluDouble));
  g.add(mesh(panSkin(PAN.wall), kit.panInside));

  // ---- sealing flange ------------------------------------------------------
  const { outer, inner } = PAN;
  const ring = (y: number, height: number, material: THREE.Material, grow: number): void => {
    const shape = planRect(
      outer.x0 + grow,
      outer.x1 - grow,
      outer.z0 + grow,
      outer.z1 - grow,
      0.014,
      new THREE.Shape(),
    ) as THREE.Shape;
    shape.holes.push(planRect(inner.x0, inner.x1, inner.z0, inner.z1, 0.016, new THREE.Path()));
    g.add(plateY(shape, y, height, material, 0.0006));
  };
  ring(PAN.ringY, 0.0072, kit.panAlu, 0);
  ring(0.3492, 0.0009, kit.face, 0.0015);
  for (const [x, z] of SUMP_BOLTS) {
    g.add(cyl(0.0122, 0.0072, [x, PAN.ringY + 0.0036, z], kit.panAlu, 'y', 18));
    g.add(cyl(0.011, 0.0008, [x, 0.34975, z], kit.face, 'y', 18));
    g.add(cyl(0.0042, 0.0006, [x, 0.35012, z], kit.hole, 'y', 12));
    // spot face under the bolt head
    g.add(cyl(0.0098, 0.0006, [x, PAN.ringY - 0.0001, z], kit.face, 'y', 18));
  }

  // ---- ribs ----------------------------------------------------------------
  const rib = (size: V3, pos: V3, rx = 0): void => {
    const m = rbox(size, pos, kit.panAlu, 0.0018, 1);
    m.rotation.x = rx;
    g.add(m);
  };
  // cooling fins under the deep part
  for (const z of [1.318, 1.346, 1.374, 1.402]) rib([0.17, 0.0075, 0.0045], [-0.236, 0.1972, z]);
  rib([0.006, 0.007, 0.15], [-0.318, 0.1975, 1.36]);
  rib([0.006, 0.007, 0.1], [-0.145, 0.1975, 1.372]);
  // belt end floor
  for (const z of [1.285, 1.335, 1.385, 1.435]) rib([0.105, 0.006, 0.0045], [-0.43, 0.2128, z]);
  // side walls: vertical ribs from the bolt lugs down
  for (const [wall, sign] of [
    [WALL_Z0, -1],
    [WALL_Z1, 1],
  ]) {
    for (const x of [-0.45, -0.375, -0.29, -0.205, -0.12]) {
      const floor = floorAt(x);
      const h = TOP - floor - 0.022;
      const taper = 0.014 * Math.min(1, (TOP - floor) / 0.12);
      rib([0.007, h, 0.007], [x, TOP - h / 2, wall - sign * (taper * 0.4)], sign * Math.atan2(taper, h));
    }
    // long stiffening rib below the flange
    rib([0.45, 0.005, 0.006], [-0.262, 0.325, wall - sign * 0.0005]);
  }
  // ribs under the shallow gearbox end
  for (const z of [1.29, 1.36, 1.43]) rib([0.075, 0.006, 0.006], [-0.067, 0.3165, z]);

  // ---- drain boss ----------------------------------------------------------
  g.add(cyl(0.0185, 0.0095, [DRAIN.x, DRAIN.y + 0.0048, DRAIN.z], kit.panAlu, 'y', 26, 0.023));
  g.add(cyl(0.0135, 0.0008, [DRAIN.x, DRAIN.y - 0.0001, DRAIN.z], kit.face, 'y', 26));
  g.add(cyl(0.0078, 0.0008, [DRAIN.x, DRAIN.y - 0.0005, DRAIN.z], kit.hole, 'y', 20));
  g.add(torus(0.0078, 0.0009, [DRAIN.x, DRAIN.y - 0.0007, DRAIN.z], kit.darkSteel));
  g.add(cyl(0.014, 0.004, [DRAIN.x, 0.207, DRAIN.z], kit.panInside, 'y', 20));

  // ---- G266 sender (stays in the pan) --------------------------------------
  const tri = new THREE.Shape();
  const corners = [90, 210, 330].map((d) => {
    const a = THREE.MathUtils.degToRad(d);
    return new THREE.Vector2(0.03 * Math.cos(a), 0.03 * Math.sin(a));
  });
  corners.forEach((c, i) => {
    const next = corners[(i + 1) % 3];
    const p = c.clone().lerp(next, 0.16);
    const q = c.clone().lerp(next, 0.84);
    if (i === 0) tri.moveTo(p.x, p.y);
    else tri.lineTo(p.x, p.y);
    tri.lineTo(q.x, q.y);
    tri.quadraticCurveTo(next.x, next.y, next.clone().lerp(corners[(i + 2) % 3], 0.16).x, next.clone().lerp(corners[(i + 2) % 3], 0.16).y);
  });
  const flange = plateY(tri, 0.1955, 0.005, kit.sensorBody, 0.0008);
  flange.position.set(SENSOR.x, 0, SENSOR.z);
  g.add(flange);
  const screw = boltShape(0.0068, 0, 'torx');
  for (const c of corners) {
    g.add(fixedBolt(screw, kit.zinc, kit.recess, [SENSOR.x + c.x * 0.74, 0.1955, SENSOR.z - c.y * 0.74], [0, -1, 0]));
  }
  g.add(cyl(0.015, 0.008, [SENSOR.x, 0.1915, SENSOR.z], kit.sensorBody, 'y', 22));
  g.add(rbox([0.02, 0.013, 0.026], [SENSOR.x, 0.1875, SENSOR.z - 0.017], kit.sensorBody, 0.003));
  // float tube inside the pan
  g.add(cyl(0.011, 0.042, [SENSOR.x, 0.227, SENSOR.z + 0.004], kit.sensorBody, 'y', 16));
  g.add(torus(0.0115, 0.0016, [SENSOR.x, 0.236, SENSOR.z + 0.004], kit.sheet));

  // ---- gearbox end ---------------------------------------------------------
  for (const b of GEARBOX_BOLTS) {
    g.add(cyl(0.0128, 0.029, [b.x + 0.0145, b.y, b.z], kit.panAlu, 'x', 20));
    g.add(cyl(0.0115, 0.0008, [b.x - 0.0002, b.y, b.z], kit.face, 'x', 20));
    g.add(cyl(0.0045, 0.0006, [b.x - 0.0008, b.y, b.z], kit.hole, 'x', 12));
    g.add(box([0.044, TOP - b.y, 0.008], [-0.006, (TOP + b.y) / 2, b.z], kit.panAlu));
  }
  g.add(rbox([0.01, 0.034, 0.215], [0.011, 0.327, 1.36], kit.panAlu, 0.003));

  // maker's mark cast into the floor
  const mark = label(['AlSi9Cu3', '04L 103 603'], 'rgba(40,40,40,0.75)', 0.07, 0.03, 40);
  mark.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
  mark.position.set(-0.43, 0.2146, 1.31);
  g.add(mark);

  return bake(g);
}

// ---------------------------------------------------------------------------
// Insulation shell
// ---------------------------------------------------------------------------

export function buildInsulation(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const x0 = -0.372;
  const x1 = -0.113;
  const z0 = 1.2415;
  const z1 = 1.4785;
  const nx0 = SENSOR.x - 0.036;
  const nx1 = SENSOR.x + 0.036;
  const floor = planXZ([
    [x0, z0],
    [nx0, z0],
    [nx0, SENSOR.z + 0.012],
    [nx0 + 0.016, SENSOR.z + 0.034],
    [nx1 - 0.016, SENSOR.z + 0.034],
    [nx1, SENSOR.z + 0.012],
    [nx1, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ]);
  const hole = new THREE.Path();
  hole.absarc(DRAIN.x, -DRAIN.z, 0.03, 0, Math.PI * 2, true);
  floor.holes.push(hole);
  g.add(plateY(floor, 0.1894, 0.0042, kit.felt, 0.0012, 24));
  // rolled collar around the drain opening
  g.add(torus(0.0305, 0.0026, [DRAIN.x, 0.1912, DRAIN.z], kit.felt, 'y', 8, 36));

  // side walls
  g.add(rbox([x1 - x0, 0.082, 0.004], [(x0 + x1) / 2, 0.2318, z1 + 0.0004], kit.felt, 0.0018));
  g.add(rbox([nx0 - x0, 0.082, 0.004], [(x0 + nx0) / 2, 0.2318, z0 - 0.0004], kit.felt, 0.0018));
  g.add(rbox([x1 - nx1, 0.082, 0.004], [(nx1 + x1) / 2, 0.2318, z0 - 0.0004], kit.felt, 0.0018));
  g.add(rbox([0.004, 0.03, z1 - z0], [x0, 0.2055, (z0 + z1) / 2], kit.felt, 0.0018));
  g.add(rbox([0.004, 0.106, z1 - z0], [x1 + 0.0012, 0.243, (z0 + z1) / 2], kit.felt, 0.0018));

  // pressed beads and a foil patch on the side toward the exhaust
  for (const z of [1.345, 1.372]) g.add(rbox([0.15, 0.0028, 0.013], [-0.262, 0.1888, z], kit.felt, 0.0014));
  g.add(rbox([0.06, 0.0012, 0.07], [-0.325, 0.1888, 1.42], kit.foil, 0.0005));
  const tag = label(['04L 103 925', 'Dämmung'], 'rgba(230,230,230,0.85)', 0.062, 0.026, 40);
  tag.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
  tag.position.set(-0.322, 0.1886, 1.305);
  g.add(tag);

  // four push clips
  const clips: [number, number][] = [
    [-0.345, 1.275],
    [-0.35, 1.455],
    [-0.14, 1.452],
    [-0.135, 1.345],
  ];
  for (const [x, z] of clips) {
    g.add(cyl(0.0125, 0.0028, [x, 0.188, z], kit.clip, 'y', 20));
    g.add(cyl(0.006, 0.0036, [x, 0.1862, z], kit.clip, 'y', 14));
    g.add(box([0.008, 0.0005, 0.0016], [x, 0.1842, z], kit.recess));
  }
  return bake(g);
}

// ---------------------------------------------------------------------------
// G266 plug with its cable
// ---------------------------------------------------------------------------

export interface SensorPlug {
  object: THREE.Group;
  pose(t: number): void;
  anchor: THREE.Vector3;
}

export function buildSensorPlug(kit: Kit): SensorPlug {
  const object = new THREE.Group();
  const home = new THREE.Vector3(SENSOR.x, 0.1875, SENSOR.z - 0.04);
  const plug = new THREE.Group();
  plug.add(rbox([0.025, 0.019, 0.024], [0, 0, 0], kit.plugBody, 0.004));
  plug.add(rbox([0.029, 0.022, 0.007], [0, 0, 0.011], kit.plugBody, 0.002));
  plug.add(rbox([0.011, 0.005, 0.017], [0, -0.011, 0.003], kit.plugLatch, 0.0015));
  plug.add(rbox([0.015, 0.0035, 0.005], [0, -0.0135, -0.004], kit.plugLatch, 0.001));
  plug.add(cyl(0.0082, 0.016, [0, 0, -0.018], kit.black, 'z', 16));
  plug.add(torus(0.0085, 0.0013, [0, 0, -0.014], kit.rubber, 'z', 6, 18));
  const baked = bake(plug);
  baked.position.copy(home);
  object.add(baked);

  const clip = new THREE.Vector3(-0.135, 0.355, 1.19);
  const cableMaterial = kit.hose;
  const cable = mesh(new THREE.BufferGeometry(), cableMaterial);
  object.add(cable);
  const tail = new THREE.Vector3();
  let last = -1;
  const rebuild = (): void => {
    tail.set(0, 0, -0.026).applyQuaternion(baked.quaternion).add(baked.position);
    const mid1 = tail.clone().add(new THREE.Vector3(0.002, 0, -0.025).applyQuaternion(baked.quaternion));
    const mid2 = tail.clone().lerp(clip, 0.6);
    mid2.y -= 0.025;
    mid2.z -= 0.012;
    const curve = new THREE.CatmullRomCurve3([tail.clone(), mid1, mid2, clip], false, 'centripetal');
    cable.geometry.dispose();
    cable.geometry = new THREE.TubeGeometry(curve, 24, 0.0052, 8, false);
  };
  // fixed clip on the block
  object.add(box([0.018, 0.012, 0.012], [clip.x, clip.y + 0.002, clip.z], kit.black));

  const pose = (t: number): void => {
    if (t === last) return;
    last = t;
    const pull = smooth(t / 0.4);
    const hang = smooth((t - 0.4) / 0.6);
    baked.position.set(home.x + 0.015 * hang, home.y + 0.045 * hang, home.z - 0.024 * pull - 0.052 * hang);
    baked.rotation.set(-0.85 * hang, -0.25 * hang, 0);
    rebuild();
  };
  pose(0);
  return { object, pose, anchor: home.clone().add(new THREE.Vector3(0, -0.012, 0)) };
}

// ---------------------------------------------------------------------------
// Sealant: residue lumps and the new bead
// ---------------------------------------------------------------------------

/** Closed path around the sealing face, running inside the bolt holes. */
export function sealPath(y: number): THREE.Vector3[] {
  const rect = roundedRect(-0.4965, -0.0245, 1.235, 1.485, 0.022);
  return rect.getSpacedPoints(120).slice(0, -1).map((p) => new THREE.Vector3(p.x, y, p.y));
}

export interface Lump {
  position: THREE.Vector3;
  scale: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

export function lumpsAlong(points: THREE.Vector3[], count: number, up: THREE.Vector3, size: number, seed: number): Lump[] {
  const random = rng(seed);
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const basis = new THREE.Matrix4();
  return Array.from({ length: count }, (_, i) => {
    const u = (i + 0.15 + random() * 0.5) / count;
    const position = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
    position.addScaledVector(side, (random() - 0.5) * size * 0.7);
    const along = new THREE.Vector3().crossVectors(up, side).normalize();
    basis.makeBasis(along, up, new THREE.Vector3().crossVectors(along, up));
    return {
      position,
      quaternion: new THREE.Quaternion().setFromRotationMatrix(basis),
      scale: new THREE.Vector3(size * (0.85 + random() * 1.3), size * (0.22 + random() * 0.18), size * (0.45 + random() * 0.4)),
    };
  });
}

export interface Residue {
  mesh: THREE.InstancedMesh;
  /** 0 = all lumps present, 1 = scraped clean. */
  scrape(t: number): void;
}

export function buildResidue(lumps: Lump[], material: THREE.Material): Residue {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const random = rng(99);
  const p = geometry.getAttribute('position');
  const jitter = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let k = jitter.get(key);
    if (k === undefined) jitter.set(key, (k = 0.7 + random() * 0.6));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  const instanced = new THREE.InstancedMesh(geometry, material, lumps.length);
  instanced.receiveShadow = true;
  instanced.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const scrape = (t: number): void => {
    lumps.forEach((l, i) => {
      const gone = THREE.MathUtils.clamp(t * (lumps.length + 3) - i, 0, 3) / 3;
      scale.copy(l.scale).multiplyScalar(Math.max(0.0001, 1 - gone));
      instanced.setMatrixAt(i, matrix.compose(l.position, l.quaternion, scale));
    });
    instanced.instanceMatrix.needsUpdate = true;
  };
  scrape(0);
  instanced.computeBoundingSphere();
  return { mesh: instanced, scrape };
}

export interface Bead {
  object: THREE.Group;
  set(progress: number): void;
}

/** A red sealant bead that is drawn progressively along `points`. */
export function buildBead(points: THREE.Vector3[], closed: boolean, radius: number, material: THREE.Material): Bead {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const segments = 260;
  const radial = 8;
  const geometry = new THREE.TubeGeometry(curve, segments, radius, radial, closed);
  const strip = mesh(geometry, material);
  const tipGeometry = new THREE.SphereGeometry(radius * 1.12, 10, 8);
  const tip = mesh(tipGeometry, material);
  const start = mesh(tipGeometry, material);
  start.position.copy(curve.getPointAt(0));
  const object = new THREE.Group();
  object.add(strip, tip, start);
  const set = (progress: number): void => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const shown = Math.round(p * segments);
    geometry.setDrawRange(0, shown * radial * 6);
    object.visible = p > 0.001;
    tip.position.copy(curve.getPointAt(closed && p >= 1 ? 0 : p));
  };
  set(0);
  return { object, set };
}
