/** A door has two independent joints. The first is the hinge; the second
 * lifts the entire opened assembly out. Glass and mirrors travel with it. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { FreePart } from '../../sandbox/parts';
import { doorFrontPanel, doorRearPanel } from './body';
import type { CarMaterials } from './materials';
import { group, span, view } from './part-util';
import { beltEdgeY, ghX, skinPoint, skinTop } from './shape';
import { inset, type Poly } from './surface';
import { Batch, place, rod, tubeGeo, vec } from './util';

type Side = 1 | -1;

function required(car: THREE.Group, name: string): THREE.Object3D {
  const part = car.getObjectByName(name);
  if (!part) throw new Error('Missing cabin assembly ' + name);
  return part;
}

/** Fold the edge of the painted outer panel all the way around the door,
 * returning to the smaller inner stamping. The lip follows the wheel arch. */
function doorReturn(s: Side, front: boolean): THREE.BufferGeometry {
  const panel = front ? doorFrontPanel : doorRearPanel;
  const edge = inset(panel.filter(([u, y], i) => !i || u !== panel[i - 1][0] || y !== panel[i - 1][1]), 0.0045);
  const coords: number[] = [];
  const tris: number[] = [];
  const centre = front ? 0.221 : -0.693;
  for (let i = 0; i < edge.length; i++) {
    const [z0, y0] = edge[i];
    const [z1, y1] = edge[(i + 1) % edge.length];
    const steps = Math.ceil(Math.hypot(z1 - z0, y1 - y0) / 0.014);
    for (let k = 0; k < steps; k++) {
      const z = z0 + (z1 - z0) * k / steps;
      const y = Math.min(skinTop(z) - 0.001, y0 + (y1 - y0) * k / steps);
      const x = skinPoint(z, y, new THREE.Vector3()).x;
      const zi = centre + (z - centre) * (front && z > centre ? 0.833 : 0.875);
      const yi = 0.643 + (y - 0.643) * 0.89;
      coords.push(s * (x - 0.0007), y, z, s * 0.799, yi, zi);
    }
  }
  const count = coords.length / 3;
  for (let i = 0; i < count; i += 2) {
    const j = (i + 2) % count;
    tris.push(i, j, j + 1, i, j + 1, i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  geometry.setIndex(tris);
  geometry.computeVertexNormals();
  return geometry;
}

const frontCard: Poly = [
  [0.74, 0.93], [0.75, 0.81], [0.775, 0.56], [0.766, 0.365],
  [0.745, 0.337], [-0.189, 0.345], [-0.244, 0.832], [-0.27, 0.962],
];
const rearCard: Poly = [
  [-0.423, 0.973], [-0.327, 0.347], [-0.772, 0.358], [-1.297, 0.985],
];

/** Door return, lining, pull, switch pack and speaker, in the coordinates
 * of the original sheet metal so they never slip when the hinge moves. */
function doorTrim(root: THREE.Group, m: CarMaterials, s: Side, front: boolean): void {
  const profile = front ? frontCard : rearCard;
  const panel = (x: number, depth: number, r: number): THREE.BufferGeometry => {
    const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(-s * z, y)));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 2,
    });
    return g.rotateY(s * Math.PI / 2).translate(s * x, 0, 0);
  };
  const b = new Batch();
  b.add(m.innerPaint, panel(0.784, 0.031, 0.009), doorReturn(s, front));
  b.add(m.interior, panel(0.768, 0.018, 0.004));
  const gasket = [...profile, profile[0]].map(([z, y]) => vec(s * 0.798, y, z));
  for (let i = 0; i + 1 < gasket.length; i++) b.add(m.blackTrim, rod(gasket[i], gasket[i + 1], 0.005, 6));

  const z = front ? 0.171 : -0.717;
  const up = front ? 0 : 0.03;
  const pad = (w: number, h: number, d: number, r: number, x: number, y: number, dz: number) =>
    place(new RoundedBoxGeometry(w, h, d, 1, r), s * x, y + up, z + dz);
  b.add(m.blackTrim, pad(0.051, 0.057, front ? 0.592 : 0.47, 0.023, 0.745, 0.685, 0.01));
  b.add(m.seat, pad(0.019, 0.125, front ? 0.63 : 0.484, 0.009, 0.761, 0.795, 0.04));
  b.add(m.blackGloss, pad(0.016, 0.056, 0.16, 0.008, 0.75, 0.815, 0.184));
  b.add(m.chrome, pad(0.01, 0.014, 0.106, 0.005, 0.738, 0.827, 0.19));
  b.add(m.blackTrim, tubeGeo([
    vec(s * 0.738, 0.699 + up, z - 0.05), vec(s * 0.727, 0.749 + up, z),
    vec(s * 0.741, 0.786 + up, z + 0.113),
  ], 0.014, 10, 8));
  for (let i = 0; i < (front && s === 1 ? 4 : 1); i++) {
    b.add(m.blackGloss, pad(0.016, 0.007, 0.029, 0.002, 0.733 + 0.018 * (i % 2), 0.715, 0.165 + 0.034 * Math.floor(i / 2)));
  }
  const speaker = front ? 0.57 : -0.531;
  b.add(m.blackTrim, rod(vec(s * 0.76, 0.497, speaker), vec(s * 0.77, 0.497, speaker), 0.083, 32));
  for (const r of [0.038, 0.052, 0.066]) {
    b.add(m.interior, new THREE.TorusGeometry(r, 0.002, 5, 28).rotateY(Math.PI / 2).translate(s * 0.759, 0.497, speaker));
  }
  b.into(root, 'car.doorTrim');
}

/** Slide along the curved window guides. Only the section above the waist
 * rail is rendered. The little quarter light behind the rear glass stays up. */
function movableWindow(
  glass: THREE.Mesh, s: Side, front: boolean, corner: string, label: string,
): FreePart {
  const g = glass.geometry;
  const position = g.getAttribute('position');
  const rest = new Float32Array(position.array);
  glass.userData.restPositions = () => rest;
  const waist = Array.from({ length: position.count }, (_, i) => beltEdgeY(position.getZ(i)) + 0.009);
  const z = front ? 0.073 : -0.816;
  const anchor = vec(s * ghX(z, 1.157), 1.157, z);
  glass.castShadow = false;
  return {
    id: 'car.window' + corner,
    object: glass,
    anchor,
    view: view(s, 0.18, front ? 0.58 : -0.45, 1.22),
    duration: 0.92,
    hideWhenRemoved: false,
    pose(t) {
      // The rear wheel housing limits how far the rear pane can travel.
      const dy = (front ? 0.34 : 0.272) * t;
      for (let i = 0; i < position.count; i++) {
        const y = t > 0 ? Math.max(waist[i], rest[i * 3 + 1] - dy) : rest[i * 3 + 1];
        const z0 = rest[i * 3 + 2];
        const z1 = front ? Math.max(z0, -0.271 - 0.234 * Math.max(0, y - 1.009))
          : Math.max(z0, -1.087 - 0.105 * Math.max(0, y - 1.04));
        const x = t > 0 ? s * (ghX(z1, y) - 0.0065) : rest[i * 3];
        position.setXYZ(i, x, y, t > 0 ? z1 : z0);
      }
      position.needsUpdate = true;
      g.computeBoundingSphere();
      g.computeBoundingBox();
      const y = Math.max(beltEdgeY(z) + 0.022, 1.157 - dy);
      anchor.set(s * (ghX(z, y) - 0.0065), y, z);
    },
    free: { label: 'Seitenscheibe ' + label, zone: 'body', hinge: true },
  };
}

function sideDoor(car: THREE.Group, m: CarMaterials, s: Side, front: boolean): FreePart[] {
  const side = s > 0 ? 'L' : 'R';
  const corner = (front ? 'F' : 'R') + side;
  const label = (front ? 'vorn ' : 'hinten ') + (s > 0 ? 'links' : 'rechts');
  const id = 'car.door' + corner;
  const carrierId = 'car.doorCarrier' + corner;
  const hinge = front ? vec(s * 0.844, 0.64, 0.812) : vec(s * 0.861, 0.64, -0.337);
  const axis = vec(s * -0.076, 1, front ? -0.109 : -0.159).normalize();
  const carrier = group(carrierId, hinge.x, hinge.y, hinge.z);
  const door = group(id);
  const skin = group('car.doorSkin' + corner, -hinge.x, -hinge.y, -hinge.z);
  car.add(carrier);
  carrier.add(door);
  door.add(skin);
  const end = front ? 'Front' : 'Rear';
  for (const prefix of ['door' + end, 'upperDoor' + end, 'windowFrame' + end, 'doorHandle' + end]) {
    skin.add(required(car, prefix + '.' + side));
  }
  const glass = required(car, 'glass' + end + 'Door.' + side) as THREE.Mesh;
  skin.add(glass);
  doorTrim(skin, m, s, front);

  // The carrier owns the hinge knuckles as well as the detachable door.
  const plates = new Batch();
  for (const y of [-0.166, 0.153]) {
    const p = axis.clone().multiplyScalar(y);
    plates.add(m.darkSteel, rod(p.clone().addScaledVector(axis, -0.029), p.clone().addScaledVector(axis, 0.029), 0.012, 10));
    plates.add(m.zinc, place(new THREE.BoxGeometry(0.047, 0.043, 0.038), p.x - s * 0.022, p.y, p.z));
  }
  plates.into(carrier, 'car.doorHinge');
  const parts: FreePart[] = [
    {
      id, object: door, hideWhenRemoved: false, duration: front ? 0.52 : 0.76,
      anchor: vec(s * 0.888, 0.764, front ? 0.285 : -0.809).sub(hinge),
      view: view(s, 0.26, front ? 0.64 : -0.52, 1.96),
      pose(t) {
        // With the car between the lift posts a front door stops at the
        // first detent. A rear door swings back into the open aisle.
        door.quaternion.setFromAxisAngle(axis, -s * (front ? 0.225 : 0.984) * t);
        door.position.set(s * t * (front ? 0.036 : 0.027), front ? t * 0.005 : 0, (front ? -0.013 : -0.036) * t);
      },
      free: {
        label: 'Tür ' + label, zone: 'body', hinge: true,
        detail: front ? 'Die Säule der Hebebühne begrenzt den Öffnungswinkel. Für mehr Platz die Tür aushängen.' : 'Die kleine Scheibe hinter dem Fenstersteg bleibt fest im Rahmen.',
      },
    },
    {
      id: carrierId, object: carrier, duration: 1.31,
      anchor: axis.clone().multiplyScalar(front ? 0.153 : -0.166).add(vec(s * 0.008, 0, 0)),
      view: view(s, 0.5, front ? 0.75 : 1.65, 1.95),
      pose(t) {
        carrier.position.copy(hinge);
        if (front) {
          // Unseat the hinge, turn the door parallel to the rocker and
          // carry it around the front of the post, never through it.
          const parallel = span(t, 0, 0.44);
          carrier.quaternion.setFromAxisAngle(axis, s * 0.186 * parallel);
          carrier.position.x += s * (0.162 * parallel + 0.347 * span(t, 0.82, 1));
          carrier.position.y += 0.051 * span(t, 0.08, 0.46);
          carrier.position.z += 0.856 * span(t, 0.44, 0.83);
        } else {
          carrier.position.x += s * 0.194 * span(t, 0.08, 0.84);
          carrier.position.y += 0.063 * span(t, 0.12, 0.54);
          carrier.position.z -= 0.276 * span(t, 0.25, 1);
        }
      },
      free: {
        label: 'Tür mit Scharnieren ' + label, zone: 'body', needs: [id],
        detail: 'Tür und Fensterrahmen verlassen das Auto als Einheit.',
      },
    },
    movableWindow(glass, s, front, corner, label),
  ];
  if (front) {
    const mirror = required(car, 'car.mirror.' + side);
    skin.add(mirror, required(car, 'mirrorCorner.' + side));
    parts.push({
      id: 'car.mirror' + side, object: mirror, anchor: vec(s * 0.918, 1.04, 0.62),
      view: view(s, 0.34, 0.53, 0.69), removeOffset: vec(s * 0.245, 0.057, 0),
      free: { label: 'Außenspiegel ' + (s > 0 ? 'links' : 'rechts'), zone: 'body' },
    });
  } else skin.add(required(car, 'glassQuarter.' + side));
  return parts;
}

/** All mounted coordinates and child groups are built before registration. */
export function freeDoors(m: CarMaterials, car: THREE.Group): FreePart[] {
  const parts: FreePart[] = [];
  for (const s of [1, -1] as const) {
    parts.push(...sideDoor(car, m, s, true), ...sideDoor(car, m, s, false));
    const side = s > 0 ? 'L' : 'R';
    const name = s > 0 ? 'Fahrersitz' : 'Beifahrersitz';
    const headId = 'car.headrestF' + side;
    const head = required(car, headId);
    const headHome = head.position.clone();
    const seatId = 'car.seatF' + side;
    const seat = required(car, seatId);
    const seatHome = seat.position.clone();
    const rear = 'car.backrestR' + side;
    const backrest = required(car, rear);
    parts.push(
      {
        id: headId, object: head, anchor: vec(0, 0.019, 0.043),
        view: view(s, 0.145, 0.87, 0.71), duration: 0.82,
        pose(t) {
          head.position.copy(headHome);
          head.position.y += 0.084 * span(t, 0, 0.4);
          head.position.z += 0.211 * span(t, 0.12, 0.79);
          head.position.x += s * 0.105 * span(t, 0.62, 1);
          head.rotation.x = 0.59 * span(t, 0.53, 1);
        },
        free: { label: 'Kopfstütze ' + name, zone: 'cabin', needs: ['car.doorF' + side] },
      },
      {
        id: seatId, object: seat, anchor: vec(0, 0.24, -0.05),
        view: view(s, 0.27, 0.69, 1.7), duration: 1.16,
        pose(t) {
          // Slide the runner forward to clear the B pillar before lifting
          // it over the sill into the narrow gap in front of the lift post.
          seat.position.copy(seatHome);
          seat.position.z += 0.245 * span(t, 0, 0.447);
          seat.position.y += 0.095 * span(t, 0.181, 0.51);
          seat.position.x += s * 0.529 * span(t, 0.389, 1);
        },
        free: { label: name, zone: 'cabin', needs: [headId, 'car.doorCarrierF' + side] },
      },
      {
        id: rear, object: backrest, anchor: vec(0, 0.249, -0.029), hideWhenRemoved: false,
        view: view(s, 0.38, 0.18, 1.48), duration: 0.81,
        pose(t) { backrest.rotation.x = 1.75 * t; },
        free: {
          label: 'Rücksitzlehne ' + (s > 0 ? 'links' : 'rechts'), zone: 'cabin', hinge: true,
          detail: 'Die geteilte Lehne vergrößert den Laderaum auf dieser Seite.',
        },
      },
    );
  }
  parts.push(
    {
      id: 'car.steeringWheel', object: required(car, 'car.steeringWheel'), anchor: vec(0, 0, -0.025),
      view: view(0.32, 0.39, -1, 0.477), removeOffset: vec(0.045, 0.087, -0.155),
      free: { label: 'Lenkrad', zone: 'cabin', needs: ['car.doorFL'] },
    },
    {
      id: 'car.shiftKnob', object: required(car, 'car.shiftKnob'), anchor: vec(0, 0.025, 0),
      view: view(-0.49, 0.68, -0.65, 0.367), removeOffset: vec(0, 0.115, -0.027),
      free: { label: 'Schaltknauf', zone: 'cabin' },
    },
    {
      id: 'car.radio', object: required(car, 'car.radio'), anchor: vec(0, 0, -0.018),
      view: view(-0.4, 0.16, -1, 0.429), removeOffset: vec(0, 0.017, -0.217),
      free: { label: 'Radio mit Display', zone: 'cabin' },
    },
    {
      id: 'car.parcelShelf', object: required(car, 'car.parcelShelf'), anchor: vec(0, 0.012, -0.136),
      view: view(0.28, 0.24, -1, 1.59), removeOffset: vec(0, 0.029, -0.593),
      free: { label: 'Hutablage', zone: 'cabin', needs: ['car.tailgate'] },
    },
  );
  return parts;
}
