/** Clickable workshop parts: the two drain pans (world) and the fender cover (car mounted). */
import * as THREE from 'three';
import { mesh } from '../../core/geometry';
import { onSkin, skinTop, topY, tornadoY, uAtZ } from '../car/shape';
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

const Z0 = 0.99;
const Z1 = 1.74;
const CENTRE = new THREE.Vector3(-0.82, 0.919, 1.365);

/** Drape over the actual wing and bridge its sharp styling line. Keep the inner hem
 * on the painted lip, out of the way of the two vertical engine mount bolts. */
function coverSection(z: number): THREE.CatmullRomCurve3 {
  const edgeY = skinTop(uAtZ(z, topY(0.82, z)));
  const edgeX = onSkin(uAtZ(z, edgeY), edgeY).x;
  const crease = tornadoY(z);
  const surface = (y: number): number => onSkin(uAtZ(z, y), y).x;
  const inner = 0.775;
  const points: [number, number][] = [
    [inner, topY(inner, z) + 0.006],
    [edgeX + 0.002, edgeY + 0.006],
    [surface(edgeY - 0.008) + 0.005, edgeY - 0.004],
    [surface(edgeY - 0.024) + 0.007, edgeY - 0.022],
    [surface(edgeY - 0.045) + 0.008, edgeY - 0.044],
    [surface(crease) + 0.002, crease + 0.031],
    [surface(crease) + 0.01, crease],
    [surface(crease - 0.032) + 0.01, crease - 0.032],
    [surface(crease - 0.068) + 0.012, crease - 0.068],
  ];
  return new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(-x, y, 0)), false, 'centripetal');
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
    out.y -= hang * 0.006 * Math.sin(v * Math.PI);
    out.z = z;
    return out.sub(CENTRE);
  };

  const NU = 36;
  const NV = 50;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= NU; i++) {
    for (let k = 0; k <= NV; k++) {
      const u = i / NU;
      const v = k / NV;
      point(u, v, p);
      // Low padded diamonds pick up the work light along the seams.
      const quilt = 0.0014 * Math.abs(Math.sin(Math.PI * (768 * v + 512 * u) / 62) * Math.sin(Math.PI * (768 * v - 512 * u) / 62));
      const fold = THREE.MathUtils.smoothstep(u, 0.1, 0.5);
      positions.push(p.x - fold * quilt, p.y + (1 - fold) * quilt, p.z);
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
    c.fillStyle = '#303844';
    c.fillRect(0, 0, w, h);
    // quilting
    c.strokeStyle = 'rgba(0,0,0,0.38)';
    c.lineWidth = 3;
    for (let x = -62 * 9; x < w + h; x += 62) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + h, h);
      c.moveTo(x, 0);
      c.lineTo(x - h, h);
      c.stroke();
    }
    c.setLineDash([5, 6]);
    c.strokeStyle = 'rgba(205,215,230,0.35)';
    c.lineWidth = 1.5;
    for (let x = -62 * 9 + 3; x < w + h; x += 62) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + h, h);
      c.moveTo(x, 0);
      c.lineTo(x - h, h);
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
  for (const v of [0.09, 0.85]) {
    const spot = point(0.078, v);
    const tx = point(0.035, v).sub(point(0.12, v)).normalize();
    const normal = point(0.078, v + 0.025).sub(point(0.078, v - 0.025)).cross(tx).normalize();
    const magnet = rbox([0.028, 0.007, 0.063], [0, 0, 0], materials.blackPlastic, 0.003, 1);
    magnet.position.copy(spot).addScaledVector(normal, 0.0038);
    magnet.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tx, normal, tx.clone().cross(normal)));
    object.add(magnet);
  }

  object.position.copy(CENTRE);
  return {
    id: 'workshop.fenderCover',
    object,
    pose(t) {
      // Peel the magnetic hem off first, then carry the free edge past the wing.
      object.position.copy(CENTRE);
      object.position.x -= 0.39 * t;
      object.position.y += 0.29 * t + 0.045 * Math.sin(t * Math.PI);
      object.rotation.z = -0.5 * t;
      object.rotation.x = 0.1 * Math.sin(t * Math.PI);
    },
    anchor: point(0.46, 0.5),
    view: { dir: new THREE.Vector3(-0.7, 0.68, 0.22).normalize(), distance: 1.15 },
  };
}
