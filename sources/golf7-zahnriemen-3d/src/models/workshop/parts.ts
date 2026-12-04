/** Clickable workshop parts: the two drain pans (world) and the fender cover (car mounted). */
import * as THREE from 'three';
import { mesh } from '../../core/geometry';
import type { Materials } from '../../core/materials';
import type { PartHandle } from '../../core/types';
import { bake, box, canvasTexture, cyl, FONT, paint, pipe, rbox, roundedRect } from './util';

/** A rounded rectangular ring (or plate) lying flat, extruded upward from y. */
function slab(
  w: number,
  d: number,
  radius: number,
  wall: number,
  y: number,
  height: number,
  material: THREE.Material,
): THREE.Mesh {
  const shape = roundedRect(w, d, radius) as THREE.Shape;
  if (wall > 0) {
    shape.holes.push(roundedRect(w - wall * 2, d - wall * 2, Math.max(0.004, radius - wall), new THREE.Path()));
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 8 });
  geometry.rotateX(-Math.PI / 2);
  const m = mesh(geometry, material);
  m.position.y = y;
  return m;
}

function surface(w: number, d: number, radius: number, material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.ShapeGeometry(roundedRect(w, d, radius) as THREE.Shape, 8);
  geometry.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geometry, material);
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------------------

export interface DrainPan {
  part: PartHandle;
  /** 0..1 */
  setFill(level: number): void;
}

export function oilDrainPan(materials: Materials): DrainPan {
  const object = new THREE.Group();
  object.name = 'workshop.oilDrainPan';
  const W = 0.34;
  const D = 0.48;
  const shell = new THREE.Group();
  const plastic = paint(0x2b3038, 0.46, 0.15);
  const rim = paint(0xc2362a, 0.38, 0.15);
  const liner = paint(0xaeb4bb, 0.42, 0.75);

  shell.add(slab(W, D, 0.055, 0, 0.038, 0.012, plastic));
  shell.add(slab(W, D, 0.055, 0.014, 0.05, 0.088, plastic));
  shell.add(slab(W + 0.014, D + 0.014, 0.062, 0.024, 0.136, 0.012, rim));
  const floor = surface(W - 0.028, D - 0.028, 0.04, liner);
  floor.position.y = 0.0515;
  shell.add(floor);
  // stiffening ribs and level marks on the liner
  for (const x of [-0.08, 0, 0.08]) shell.add(box([0.012, 0.004, D - 0.1], [x, 0.053, 0], liner));
  for (let i = 1; i <= 3; i++) {
    shell.add(box([0.022, 0.002, 0.004], [-W / 2 + 0.0165, 0.052 + i * 0.022, 0.12], materials.whitePlastic));
  }
  // castors
  for (const x of [-0.13, 0.13]) {
    for (const z of [-0.19, 0.19]) {
      shell.add(cyl(0.018, 0.02, [x, 0.018, z], materials.rubber, 'x', 14));
      shell.add(box([0.03, 0.012, 0.03], [x, 0.036, z], materials.zinc));
    }
  }
  // emptying spout with cap and a pull handle, both away from the car centre
  shell.add(cyl(0.017, 0.035, [-0.11, 0.095, D / 2 + 0.012], plastic, 'z', 14));
  shell.add(cyl(0.021, 0.018, [-0.11, 0.095, D / 2 + 0.034], rim, 'z', 14));
  shell.add(
    pipe(
      [
        [0.0, 0.11, D / 2],
        [0.02, 0.12, D / 2 + 0.045],
        [0.1, 0.12, D / 2 + 0.045],
        [0.12, 0.11, D / 2],
      ],
      0.008,
      materials.chrome,
      24,
    ),
  );
  object.add(bake(shell, 'oilDrainPan.shell'));

  const oil = new THREE.MeshPhysicalMaterial({
    color: 0x140c04,
    roughness: 0.035,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  });
  const level = surface(W - 0.028, D - 0.028, 0.04, oil);
  level.name = 'oilDrainPan.oil';
  level.visible = false;
  object.add(level);

  object.position.set(-0.2, 0, 1.36);
  return {
    part: {
      id: 'workshop.oilDrainPan',
      object,
      removeOffset: new THREE.Vector3(-0.92, 0, 0.46),
      anchor: new THREE.Vector3(0, 0.148, 0),
      view: { dir: new THREE.Vector3(-0.68, 0.7, 0.22).normalize(), distance: 1.05 },
    },
    setFill(value) {
      const v = THREE.MathUtils.clamp(value, 0, 1);
      level.visible = v > 0.002;
      level.position.y = 0.058 + v * 0.074;
    },
  };
}

export interface CoolantPan {
  part: PartHandle;
  /** 0..1 of what the tub holds. */
  setFill(level: number): void;
  setFlow(on: boolean): void;
  update(dt: number, time: number): void;
}

export function coolantPan(materials: Materials): CoolantPan {
  const object = new THREE.Group();
  object.name = 'workshop.coolantPan';
  const W = 0.25;
  const D = 0.4;
  const H = 0.165;
  const tub = new THREE.MeshStandardMaterial({
    color: 0xdfe8ee,
    roughness: 0.22,
    metalness: 0,
    transparent: true,
    // not lower than 0.45: the game's picking treats such surfaces as air
    opacity: 0.46,
    depthWrite: false,
  });
  const rim = paint(0x2b6cc0, 0.4, 0.15);

  const shell = new THREE.Group();
  shell.add(slab(W, D, 0.045, 0, 0, 0.012, rim));
  shell.add(slab(W + 0.014, D + 0.014, 0.052, 0.018, H, 0.012, rim));
  const marks = canvasTexture(256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#1c2430';
    c.font = `700 22px ${FONT}`;
    for (let i = 1; i <= 4; i++) {
      const y = h - (i / 5) * h;
      c.fillRect(30, y, 70, 3);
      c.fillText(`${i * 2} l`, 112, y + 8);
    }
  });
  const scale = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, H - 0.02),
    new THREE.MeshBasicMaterial({ map: marks, transparent: true, depthWrite: false }),
  );
  scale.rotation.y = -Math.PI / 2;
  scale.position.set(-W / 2 - 0.0015, H / 2 + 0.006, 0);
  object.add(bake(shell, 'coolantPan.base'), scale);

  const walls = slab(W, D, 0.045, 0.007, 0.012, H - 0.012, tub);
  walls.castShadow = false;
  walls.renderOrder = 2;
  object.add(walls);

  // coolant body, scaled to the level
  const body = slab(W - 0.018, D - 0.018, 0.038, 0, 0, 1, materials.coolant);
  body.name = 'coolantPan.coolant';
  body.castShadow = false;
  body.position.y = 0.0125;
  body.visible = false;
  object.add(body);

  object.position.set(-0.525, 0, 1.36);
  const home = object.position.clone();
  const offset = new THREE.Vector3(-0.86, 0, -0.14);

  let flowing = false;
  let level = 0;
  const apply = (): void => {
    body.visible = level > 0.001;
    body.scale.y = Math.max(0.001, level * (H - 0.03));
  };
  apply();

  return {
    part: {
      id: 'workshop.coolantPan',
      object,
      removeOffset: offset,
      pose(t) {
        object.position.copy(home).addScaledVector(offset, t);
      },
      anchor: new THREE.Vector3(0, H + 0.012, 0),
      view: { dir: new THREE.Vector3(-0.7, 0.68, -0.22).normalize(), distance: 1.0 },
    },
    setFill(value) {
      level = THREE.MathUtils.clamp(value, 0, 1);
      apply();
    },
    setFlow(on) {
      flowing = on;
    },
    update(_dt, time) {
      if (body.visible) body.position.y = 0.0125 + (flowing ? Math.sin(time * 17) * 0.0006 : 0);
    },
  };
}

// ---------------------------------------------------------------------------
// Fender cover
// ---------------------------------------------------------------------------

/**
 * Shape of the right front fender under the cover, sampled from the body at a few stations. Kept as
 * a local copy so that this module does not depend on the internals of the car module.
 * Columns: z, top height at |x| = 0.684 / 0.74 / 0.82 / 0.866, height of the side crease,
 * half width of the side below the crease / at the crease / on the shoulder.
 */
const FENDER: number[][] = [
  [0.95, 0.975, 0.967, 0.946, 0.929, 0.853, 0.896, 0.884, 0.866],
  [1.1, 0.963, 0.955, 0.934, 0.917, 0.851, 0.896, 0.884, 0.866],
  [1.25, 0.951, 0.943, 0.922, 0.905, 0.847, 0.899, 0.883, 0.866],
  [1.4, 0.934, 0.926, 0.905, 0.888, 0.842, 0.897, 0.88, 0.863],
  [1.55, 0.912, 0.904, 0.883, 0.866, 0.83, 0.89, 0.877, 0.859],
  [1.65, 0.892, 0.884, 0.864, 0.846, 0.818, 0.888, 0.875, 0.857],
  [1.75, 0.867, 0.859, 0.838, 0.821, 0.806, 0.887, 0.874, 0.856],
];
const Z0 = 0.99;
const Z1 = 1.74;
const CENTRE = new THREE.Vector3(-0.82, 0.919, 1.365);

/** Cross section of the cover at z, engine bay edge first (car space x, y). */
function coverSection(z: number): THREE.CatmullRomCurve3 {
  let i = 0;
  while (i < FENDER.length - 2 && z > FENDER[i + 1][0]) i++;
  const t = (z - FENDER[i][0]) / (FENDER[i + 1][0] - FENDER[i][0]);
  const [, top684, top74, top82, top866, crease, below, atCrease, shoulder] = FENDER[i].map((value, k) =>
    THREE.MathUtils.lerp(value, FENDER[i + 1][k], t),
  );
  const points: [number, number][] = [
    [-0.684, top684 + 0.003],
    [-0.71, (top684 + top74) / 2 + 0.01],
    [-0.74, top74 + 0.009],
    [-0.82, top82 + 0.01],
    [-0.866, top866 + 0.012],
    [-(shoulder + 0.017), Math.min(crease + 0.05, top866 - 0.006)],
    [-(atCrease + 0.016), crease],
    [-(below + 0.014), crease - 0.092],
  ];
  return new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    'centripetal',
  );
}

export function fenderCover(materials: Materials): PartHandle {
  const sections = new Map<number, THREE.CatmullRomCurve3>();
  const point = (u: number, v: number, out = new THREE.Vector3()): THREE.Vector3 => {
    const z = THREE.MathUtils.lerp(Z0, Z1, v);
    let section = sections.get(v);
    if (!section) sections.set(v, (section = coverSection(z)));
    section.getPointAt(u, out);
    const hang = THREE.MathUtils.smoothstep(u, 0.62, 1);
    out.x -= hang * (0.005 + 0.006 * Math.sin(v * Math.PI * 7 + 0.6));
    out.y -= hang * 0.018 * Math.sin(v * Math.PI);
    out.z = z;
    return out.sub(CENTRE);
  };

  const NU = 36;
  const NV = 44;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= NU; i++) {
    for (let k = 0; k <= NV; k++) {
      point(i / NU, k / NV, p);
      positions.push(p.x, p.y, p.z);
      uvs.push(k / NV, 1 - i / NU);
    }
  }
  for (let i = 0; i < NU; i++) {
    for (let k = 0; k < NV; k++) {
      const a = i * (NV + 1) + k;
      const b = a + NV + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const map = canvasTexture(768, 512, (c, w, h) => {
    c.fillStyle = '#333945';
    c.fillRect(0, 0, w, h);
    // quilting
    c.strokeStyle = 'rgba(0,0,0,0.38)';
    c.lineWidth = 4;
    for (let x = -h; x < w + h; x += 62) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + h, h);
      c.moveTo(x + h, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    c.setLineDash([7, 9]);
    c.strokeStyle = 'rgba(205,215,230,0.35)';
    c.lineWidth = 2;
    for (let x = -h + 5; x < w + h; x += 62) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + h, h);
      c.stroke();
    }
    c.setLineDash([]);
    // printed band on the hanging part
    c.fillStyle = '#1a1d23';
    c.fillRect(0, h * 0.72, w, h * 0.17);
    c.fillStyle = '#c22f26';
    c.fillRect(0, h * 0.72, w, h * 0.022);
    c.fillStyle = '#e9ecf2';
    c.font = `800 ${h * 0.082}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('SCHRAUBERHALLE', w / 2, h * 0.815);
  });
  const fabric = new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0, side: THREE.DoubleSide });

  const object = new THREE.Group();
  object.name = 'workshop.fenderCover';
  object.add(mesh(geometry, fabric));

  // bound edge all round
  const edge: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) edge.push(point(i / 14, 0));
  for (let i = 1; i <= 20; i++) edge.push(point(1, i / 20));
  for (let i = 1; i <= 14; i++) edge.push(point(1 - i / 14, 1));
  for (let i = 1; i < 20; i++) edge.push(point(0, 1 - i / 20));
  const curve = new THREE.CatmullRomCurve3(edge, true, 'centripetal');
  object.add(mesh(new THREE.TubeGeometry(curve, 220, 0.0042, 8, true), paint(0xb0261f, 0.6, 0)));
  // two magnets that hold it on the metal
  for (const v of [0.14, 0.86]) {
    const spot = point(0.36, v);
    const magnet = rbox([0.045, 0.007, 0.065], [spot.x, spot.y + 0.004, spot.z], materials.blackPlastic, 0.003, 1);
    magnet.rotation.set(0.1, 0, 0.24);
    object.add(magnet);
  }

  object.position.copy(CENTRE);
  return {
    id: 'workshop.fenderCover',
    object,
    removeOffset: new THREE.Vector3(-0.42, 0.34, 0),
    anchor: new THREE.Vector3(),
    view: { dir: new THREE.Vector3(-0.7, 0.68, 0.22).normalize(), distance: 1.15 },
  };
}
