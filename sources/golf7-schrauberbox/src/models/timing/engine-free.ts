/** Disassemblable power-unit details, all built in car coordinates. */
import * as THREE from 'three';
import { ENGINE } from '../../core/layout';
import type { PartHandle } from '../../core/types';
import { hardware } from '../car/engine-part';
import { CAM } from './dims';
import type { Mats } from './mats';
import { circle, extrudeG, rad, ringShape, roundPoly, Sculpt, span, threadG, type V3 } from './util';

export function movingParts(root: THREE.Group, parts: PartHandle[]) {
  return (
    shape: Sculpt | THREE.Group, id: string, label: string, seat: V3,
    options?: Parameters<typeof hardware>[4],
  ) => {
    const node = shape instanceof Sculpt ? shape.group(id + '.mesh') : shape;
    root.add(node);
    const part = hardware(node, id, label, seat, options);
    parts.push(part);
    return part;
  };
}

export type Attach = ReturnType<typeof movingParts>;

/** A hollow box, a pleated paper insert with a flexible seal, and six captive seats. */
export function airFilterBox(m: Mats, attach: Attach): string[] {
  const box = new Sculpt();
  box.slab([0.284, 0.632, 1.332], [0.604, 0.651, 1.617], m.plastic, 0.008);
  for (const x of [0.29, 0.598]) box.box(0.012, 0.142, 0.285, m.plastic, [x, 0.707, 1.4745], 0.005);
  for (const z of [1.338, 1.611]) box.box(0.302, 0.142, 0.012, m.plastic, [0.444, 0.707, z], 0.003);
  for (let i = 0; i < 7; i++) box.box(0.006, 0.008, 0.23, m.intake, [0.32 + 0.04 * i, 0.652, 1.474], 0.002);
  const lip = roundPoly([[0.226, -1.314], [0.621, -1.314], [0.621, -1.634], [0.226, -1.634]], 0.019);
  lip.holes.push(roundPoly([[0.295, -1.343], [0.592, -1.343], [0.592, -1.605], [0.295, -1.605]], 0.012));
  box.add(extrudeG(lip, 0.768, 0.785, 0.002).rotateX(-Math.PI / 2), m.connector);
  attach(box, 'car.airbox', 'Luftfilterkasten', [0.443, 0.782, 1.618], {
    needs: ['car.airFilter', 'car.airSnorkel'], look: [0.09, 1, 0.3, 0.83],
    pull: [0, 0.25, 0], carry: [-0.08, 0.12, 0.11], duration: 0.92,
  });

  // One zig-zag profile, extruded along z. Even viewed edge-on the pleats have real depth.
  const profile: [number, number][] = [];
  for (let i = 0; i < 77; i++) profile.push([0.307 + 0.0036 * i, i % 2 ? 0.787 : 0.729]);
  const paper = new THREE.Shape();
  paper.moveTo(...profile[0]);
  for (const point of profile.slice(1)) paper.lineTo(...point);
  for (const [x, y] of profile.reverse()) paper.lineTo(x, y - 0.012);
  paper.closePath();
  const element = new Sculpt();
  const cream = new THREE.MeshStandardMaterial({ color: 0xead8ac, roughness: 0.95 });
  element.add(extrudeG(paper, 1.349, 1.599, 0), cream);
  for (const x of [0.303, 0.584]) element.box(0.007, 0.073, 0.251, cream, [x, 0.752, 1.474], 0.002);
  for (const z of [1.351, 1.597]) element.box(0.281, 0.07, 0.004, cream, [0.443, 0.752, z], 0.001);
  const edge = roundPoly([[0.285, -1.334], [0.600, -1.334], [0.600, -1.614], [0.285, -1.614]], 0.014);
  edge.holes.push(roundPoly([[0.305, -1.355], [0.582, -1.355], [0.582, -1.594], [0.305, -1.594]], 0.008));
  element.add(extrudeG(edge, 0.784, 0.798, 0.002).rotateX(-Math.PI / 2), m.orange);
  for (const z of [1.417, 1.531]) element.box(0.281, 0.004, 0.003, cream, [0.443, 0.788, z], 0.001);
  attach(element, 'car.airFilter', 'Luftfiltereinsatz', [0.443, 0.787, 1.474], {
    needs: ['car.airboxLid'], look: [0.03, 1, 0.46, 0.68],
    pull: [0, 0.17, 0], carry: [-0.093, 0.09, 0.13], turn: [0.15, 0, 0.2],
    detail: 'Die tiefen Papierfalten vergrößern die Fläche des Filters.',
  });

  const fasteners: string[] = [];
  for (const z of [1.343, 1.475, 1.601]) {
    for (const x of [0.231, 0.616]) {
      const i = fasteners.length + 1;
      const id = 'car.airboxScrew' + i;
      const bolt = new Sculpt();
      bolt.add(threadG(0.0024, 0.044, 0.0023).rotateX(-Math.PI / 2), m.darkSteel, { at: [x, 0.844, z] });
      bolt.cyl(0.0065, 0.004, m.zinc, [x, 0.846, z], 'y', 16);
      bolt.cyl(0.003, 0.001, m.screwRecess, [x, 0.848, z], 'y', 6);
      attach(bolt, id, 'Schraube des Luftfilterdeckels ' + i, [x, 0.848, z], {
        kind: 'bolt', tool: 'torx', pull: [0, 0.115, 0], look: [x > 0.4 ? 0.17 : -0.17, 1, 0.19, 0.45],
      });
      fasteners.push(id);
    }
  }
  return fasteners;
}

const camUpdates = new WeakMap<THREE.Group, (radians: number) => void>();

/** Called on the same crank signal as the belt, including manual turns and coastdown. */
export function setCamAngle(engine: THREE.Group, degrees: number): void {
  let update = camUpdates.get(engine);
  if (!update) {
    // The timing module drives the complete engine, while the two rotors live in its casting group.
    const castings = engine.children.find(c => c.name === 'engine.static');
    if (castings) update = camUpdates.get(castings as THREE.Group);
    if (!update) return;
    camUpdates.set(engine, update);
  }
  update(rad(degrees) / 2);
}

function gear(m: Mats, shaft: Sculpt, shift: number): void {
  const shape = new THREE.Shape();
  const count = 36;
  // 112 mm shaft spacing in this model. Opposite wheels are offset by half a tooth.
  for (let i = 0; i < count; i++) {
    for (const [d, r] of [[0, 0.0536], [0.12, 0.0536], [0.26, 0.0578], [0.51, 0.0578], [0.65, 0.0536]]) {
      const a = (i + d + shift) * Math.PI * 2 / count;
      const u = r * Math.cos(a);
      const v = r * Math.sin(a);
      if (i || d) shape.lineTo(u, v);
      else shape.moveTo(u, v);
    }
  }
  shape.closePath();
  shape.holes.push(circle(0.012, 0, 0, true));
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7;
    shape.holes.push(circle(0.008, 0.034 * Math.cos(a), 0.034 * Math.sin(a), true));
  }
  shaft.add(extrudeG(shape, -0.43, -0.419, 0.00055, 5).rotateY(Math.PI / 2), m.sinter);
  shaft.cyl(0.018, 0.015, m.darkSteel, [-0.425, 0, 0], 'x', 22);
}

/**
 * The gear-side shaft shares its axis with the actual belt wheel. A second shaft
 * counterrotates through the spur gears. Both turn inside the removable carrier.
 */
export function camBed(
  root: THREE.Group, m: Mats, attach: Attach, head: Sculpt, cylinders: number[],
): void {
  const y = ENGINE.crankY + CAM.y;
  const z = ENGINE.crankZ + CAM.x;
  const walls = roundPoly([[-0.46, -1.19], [0.02, -1.19], [0.02, -1.47], [-0.46, -1.47]], 0.016);
  walls.holes.push(roundPoly([[-0.442, -1.208], [-0.004, -1.208], [-0.004, -1.451], [-0.442, -1.451]], 0.008));
  head.add(extrudeG(walls, 0.705, 0.848, 0.004).rotateX(-Math.PI / 2), m.head);
  head.slab([-0.419, 0.706, 1.205], [0.002, 0.732, 1.452], m.castDark, 0.004);
  for (const x of cylinders) {
    const sleeve = extrudeG(ringShape(0.0145, 0.0105), 0.732, 0.835, 0.00055);
    head.add(sleeve.rotateX(-Math.PI / 2), m.cast, { at: [x, 0, 1.335] });
    head.cyl(0.0105, 0.001, m.screwRecess, [x, 0.732, 1.335], 'y');
  }
  // Bearing caps are kept together with two longitudinal ribs for handling as one carrier.
  const bridge = new Sculpt();
  const journal = new THREE.Shape();
  journal.absarc(0, 0, 0.019, 0, Math.PI, false);
  journal.absarc(0, 0, 0.0105, Math.PI, 0, true);
  journal.closePath();
  for (const z0 of [1.218, 1.44]) bridge.box(0.388, 0.016, 0.012, m.castDark, [-0.225, y + 0.013, z0], 0.003);
  for (const x of [-0.405, -0.318, -0.228, -0.138, -0.046]) {
    for (const row of [z, z + 0.112]) {
      head.box(0.019, 0.021, 0.069, m.cast, [x, y - 0.0225, row], 0.003);
      head.cyl(0.012, 0.018, m.zinc, [x, y - 0.012, row - 0.028], 'y');
      const bearing = extrudeG(journal, x - 0.008, x + 0.008, 0.00055).rotateY(Math.PI / 2);
      head.add(bearing.clone().rotateX(Math.PI), m.cast, { at: [0, y, row] });
      bridge.add(bearing, m.machined, { at: [0, y, row] });
    }
    bridge.box(0.017, 0.013, 0.223, m.machined, [x, y + 0.017, 1.329], 0.003);
    for (const pt of [1.228, 1.32, 1.426]) {
      bridge.cyl(0.009, 0.025, m.cast, [x, y + 0.01, pt], 'y', 18);
      bridge.cyl(0.005, 0.006, m.zinc, [x, y + 0.026, pt], 'y', 6);
    }
  }
  attach(bridge, 'car.camBridge', 'Nockenwellenlagerrahmen', [-0.228, y + 0.024, 1.327], {
    needs: ['car.camCover'], look: [0.23, 1, 0.41, 0.78], pull: [0, 0.22, 0],
    detail: 'Fünf Lagerstellen halten beide Nockenwellen in Position.',
  });

  const rotors: THREE.Group[] = [];
  for (let row = 0; row < 2; row++) {
    const shaft = new Sculpt();
    const cz = z + row * 0.112;
    shaft.cyl(0.01, 0.432, m.steel, [-0.222, 0, 0], 'x', 24);
    gear(m, shaft, row * 0.5 - 0.385);
    // Opposed lobe pairs point at matching tappets. Relative phase follows cylinder order.
    cylinders.forEach((x, i) => {
      const angle = [0, Math.PI * 1.5, Math.PI / 2, Math.PI][i] + row * 0.6;
      for (const dx of [-0.017, 0.017]) {
        const cam = roundPoly([[-0.014, -0.007], [-0.008, -0.015], [0.008, -0.015], [0.014, -0.007],
          [0.013, 0.004], [0.005, 0.021], [-0.005, 0.021], [-0.013, 0.004]], 0.006);
        shaft.add(extrudeG(cam, x + dx - 0.0058, x + dx + 0.0058, 0.0008, 5).rotateY(Math.PI / 2).rotateX(angle), m.polished);
        head.cyl(0.009, 0.011, m.sinterDark, [x + dx, 0.737, cz], 'y');
      }
    });
    const spin = shaft.group('camRotor' + row);
    spin.position.set(0, y, cz);
    rotors.push(spin);
    const assembly = new THREE.Group();
    assembly.add(spin);
    const handle = attach(assembly, row ? 'car.camshaftMate' : 'car.camshaft', row ? 'Zweite Nockenwelle' : 'Nockenwelle am Zahnriemen', [-0.213, y + 0.014, cz], {
      needs: row ? ['car.camBridge'] : ['car.camBridge', 'timing.camSprocket'],
      look: [0.03, 1, 0.27, 0.61], pull: [0, 0.23, 0], carry: [0, 0.11, 0.14], turn: [0, 0.16, 0.14],
      detail: row ? 'Das Zahnradpaar kehrt die Drehrichtung der zweiten Welle um.' : 'Bei zwei Kurbelwellenumdrehungen dreht sich diese Welle einmal.',
    });
    const home = handle.object.position.clone();
    if (row === 0) {
      // The fuel hoses are parked across the head when the timing wheel comes off.
      // Clear the rim with the gear, slide beneath the hoses, then lift out.
      handle.duration = 1.12;
      handle.pose = t => {
        handle.object.position.copy(home);
        const slide = span(t, 0.35, 0.74);
        handle.object.position.y += 0.155 * span(t, 0.035, 0.44) + 0.104 * span(t, 0.68, 1);
        handle.object.position.x -= 0.15 * slide;
        handle.object.position.z += 0.118 * slide - 0.006 * span(t, 0, 0.065);
        handle.object.rotation.set(0, 0.13 * slide, -0.075 * slide);
      };
    } else {
      const lift = handle.pose!;
      handle.pose = t => {
        lift(span(t, 0.045, 1));
        handle.object.position.z += 0.005 * span(t, 0, 0.065);
      };
    }
  }
  camUpdates.set(root, angle => {
    rotors[0].rotation.x = angle;
    rotors[1].rotation.x = -angle;
  });
}
