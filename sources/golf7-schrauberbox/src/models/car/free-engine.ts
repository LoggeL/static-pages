/** Service items on the body side of the engine bay. The power unit has its own moving groups. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { FreePart } from '../../sandbox/parts';
import { BATTERY } from './bay';
import { hardware } from './engine-part';
import type { CarMaterials } from './materials';
import { group, Hose, span, view } from './part-util';
import { add, Batch, canvasTexture, vec } from './util';

const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 1, r);

function positiveLead(m: CarMaterials, car: THREE.Group): FreePart {
  const part = group('car.batteryPositive');
  const end = group('positiveTerminal');
  part.add(end);
  car.add(part);
  const clip = new Batch();
  clip.add(m.zinc, new THREE.TorusGeometry(0.013, 0.0045, 8, 24, Math.PI * 1.86).rotateX(Math.PI / 2));
  clip.add(m.zinc, box(0.023, 0.009, 0.013, 0.002).translate(-0.02, 0, 0));
  clip.add(m.darkSteel, new THREE.CylinderGeometry(0.006, 0.006, 0.011, 6).translate(-0.02, 0.006, 0));
  clip.into(end, 'positiveClamp');
  const lead = new Hose(part, m.redPlastic, 0.009, 14);
  const anchor = vec(0, 0, 0);
  const axis = BATTERY.positive;
  return {
    id: 'car.batteryPositive', object: part, anchor, view: view(0.1, 0.87, 0.5, 0.42),
    free: {
      zone: 'engine', label: 'Plusklemme der Batterie', tool: 'spanner',
      needs: ['car.positiveCover', 'car.batteryClamp'],
    },
    hideWhenRemoved: false,
    pose(t) {
      // Lift over the post before bending the short lead to the inside of the tray.
      const k = span(t, 0.3, 1);
      end.position.set(axis.x - 0.092 * k, axis.y + 0.01 + 0.04 * span(t, 0, 0.4) - 0.054 * k, axis.z + 0.024 * k);
      end.rotation.y = Math.PI * 0.74 * k;
      anchor.copy(end.position).add(vec(-0.02, 0.012, 0).applyEuler(end.rotation));
      const lug = end.position.clone().add(vec(-0.024, 0, 0).applyEuler(end.rotation));
      lead.set([lug, vec(0.293 - k * 0.034, lug.y + 0.002, 0.961), vec(0.28, 0.858, 0.995)]);
    },
  };
}

/** A carrier with two banks of blade fuses and three plug-in relays. */
function fusePanel(m: CarMaterials, car: THREE.Group, boxRoot: THREE.Group): FreePart[] {
  const parts: FreePart[] = [];
  const tray = new Batch();
  tray.add(m.bayBlack, box(0.102, 0.01, 0.181, 0.003).translate(0.665, 0.789, 1.14));
  for (let i = 0; i < 3; i++) {
    const z = 1.084 + i * 0.055;
    const relay = group('relay');
    car.add(relay);
    const block = new Batch();
    block.add(i === 1 ? m.batteryTop : m.blackPlastic, box(0.036, 0.027, 0.041, 0.003).translate(0.638, 0.808, z));
    block.add(m.blackTrim, box(0.037, 0.004, 0.042, 0.001).translate(0.638, 0.796, z));
    for (const x of [0.628, 0.648]) {
      for (const dz of [-0.011, 0.011]) {
        block.add(m.brass, new THREE.BoxGeometry(0.002, 0.014, 0.006).translate(x, 0.79, z + dz));
        tray.add(m.gap, new THREE.BoxGeometry(0.003, 0.002, 0.008).translate(x, 0.794, z + dz));
      }
    }
    block.into(relay, 'relayBody');
    const ink = canvasTexture(96, 64, (ctx) => {
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d9d8cd';
      ctx.fillText('R' + (i + 1), 48, 41);
    });
    const text = add(relay, new THREE.PlaneGeometry(0.03, 0.02), new THREE.MeshStandardMaterial({ map: ink, alphaTest: 0.5 }));
    text.rotation.x = -Math.PI / 2;
    text.position.set(0.638, 0.82165, z);
    parts.push(hardware(relay, 'car.relay' + (i + 1), 'Relais R' + (i + 1), [0.638, 0.821, z], {
      needs: ['car.fuseBoxLid'], pull: [0, 0.045, 0], look: [-0.13, 1, 0.28, 0.32],
    }));
  }
  const colours = [m.redPlastic, m.bluePlastic, m.yellowPlastic, m.greenPlastic];
  for (let i = 0; i < 2; i++) {
    const x = 0.675 + i * 0.025;
    const strip = group('fuseStrip');
    car.add(strip);
    const bank = new Batch();
    bank.add(m.blackPlastic, box(0.022, 0.011, 0.167, 0.002).translate(x, 0.799, 1.14));
    for (let j = 0; j < 11; j++) {
      const z = 1.065 + j * 0.015;
      const plastic = colours[(j * 3 + i + Math.floor(j / 3)) % colours.length];
      bank.add(plastic, box(0.018, 0.013, 0.008, 0.001).translate(x, 0.81, z));
      bank.add(plastic, box(0.019, 0.002, 0.009, 0.001).translate(x, 0.817, z));
      for (const dx of [-0.005, 0.005]) {
        bank.add(m.zinc, new THREE.BoxGeometry(0.0023, 0.001, 0.0032).translate(x + dx, 0.818, z));
        bank.add(m.brass, new THREE.BoxGeometry(0.002, 0.009, 0.004).translate(x + dx, 0.79, z));
      }
      tray.add(m.gap, new THREE.BoxGeometry(0.016, 0.002, 0.006).translate(x, 0.794, z));
    }
    bank.into(strip, 'bladeFuses');
    parts.push(hardware(strip, 'car.fuseStrip' + (i + 1), 'Sicherungsleiste ' + (i + 1), [x, 0.818, 1.14], {
      needs: ['car.fuseBoxLid'], pull: [0, 0.048, 0], look: [-0.1, 1, 0.26, 0.36],
    }));
  }
  tray.into(boxRoot, 'relaySockets');
  return parts;
}

export function freeEngine(m: CarMaterials, car: THREE.Group): FreePart[] {
  const get = (name: string) => car.getObjectByName('bay.' + name) as THREE.Group;
  const fuseBox = get('fuseBox');
  const inserts = fusePanel(m, car, fuseBox);
  const battery = hardware(get('battery'), 'car.battery', 'Starterbatterie', [0.44, 0.868, 1.004], {
    needs: ['car.batteryPositive', 'car.batteryClamp', 'car.batteryRetainer'],
    look: [0.12, 1, 0.74, 0.77], duration: 1.19,
    detail: 'Unter dem Gehäuse sitzt der Batterieträger.',
  });
  const start = battery.object.position.clone();
  battery.pose = t => {
    // At the rear of the bay the open bonnet slopes over the posts. Clear the
    // tray, tilt the handle toward the nose and carry the battery out in front.
    const tip = span(t, 0.18, 0.6);
    const carry = span(t, 0.4, 1);
    const clear = span(t, 0.544, 0.721);
    battery.object.position.copy(start);
    battery.object.position.x += 0.013 * clear;
    battery.object.position.y += 0.092 * span(t, 0, 0.38) + 0.272 * carry + 0.06 * clear;
    battery.object.position.z += 0.068 * tip + 0.284 * carry;
    battery.object.rotation.x = (tip - carry) * 0.223;
  };

  const foot = group('holdDown');
  car.add(foot);
  const clamp = new Batch();
  clamp.add(m.zinc, box(0.061, 0.008, 0.025, 0.002).translate(0.454, 0.675, 1.111));
  clamp.add(m.darkSteel, new THREE.CylinderGeometry(0.009, 0.009, 0.012, 6).translate(0.454, 0.685, 1.111));
  clamp.add(m.darkSteel, new THREE.CylinderGeometry(0.0038, 0.0038, 0.026, 10).translate(0.454, 0.66, 1.111));
  clamp.into(foot, 'clamp');
  const radiator = get('radiator');
  for (const id of ['hoseSpigot', 'spigotRing']) {
    const end = car.getObjectByName(id);
    if (end) radiator.add(end);
  }

  return [
    hardware(get('positiveCover'), 'car.positiveCover', 'Rote Polkappe', [0.35, 0.906, 0.955], {
      kind: 'cover', pull: [0, 0.049, 0], carry: [-0.022, 0.032, 0.086], look: [0.17, 1, 0.48, 0.49],
    }),
    positiveLead(m, car),
    hardware(foot, 'car.batteryRetainer', 'Batteriehalter mit Schraube', [0.454, 0.691, 1.111], {
      tool: 'ratchet', pull: [0, 0.06, 0], carry: [0.035, 0.12, 0.049],
      needs: ['car.batteryPositive'], look: [0.04, 0.97, 0.11, 0.49],
    }),
    battery,
    hardware(get('fuseBoxLid'), 'car.fuseBoxLid', 'Deckel des Sicherungskastens', [0.665, 0.848, 1.14], {
      kind: 'cover', look: [-0.11, 1, 0.55, 0.51], carry: [-0.09, 0.062, 0.081],
      detail: 'Unter dem Deckel stecken zwei Sicherungsleisten und drei Relais.',
    }),
    ...inserts,
    hardware(fuseBox, 'car.fuseBox', 'Sicherungskasten', [0.665, 0.794, 1.14], {
      needs: [...inserts.map(p => p.id), 'car.batteryPositive'], pull: [-0.014, 0.18, 0.006], carry: [-0.085, 0.09, 0.11],
      look: [-0.15, 1, 0.47, 0.55],
    }),
    hardware(get('airDuct'), 'car.airDuct', 'Frischluftsammler', [0, 0.805, 1.824], {
      look: [0, 0.94, 0.79, 1.3], pull: [0, 0.11, 0], carry: [0.024, 0.13, 0.17],
      detail: 'Der breite Kanal führt Luft vom Kühlergrill zum Luftfilter.',
    }),
    hardware(get('upperHose'), 'car.upperHose', 'Oberer Kühlerschlauch', [0.196, 0.769, 1.602], {
      needs: ['car.airDuct', 'car.airSnorkel', 'car.engineCover'], look: [0.06, 1, 0.34, 0.85],
      pull: [0.009, 0.108, 0], carry: [0, 0.18, 0.09],
    }),
    hardware(get('fanLoom'), 'car.fanLoom', 'Kabelsatz der Kühlerlüfter', [-0.062, 0.724, 1.748], {
      needs: ['car.airDuct'], look: [0.1, 1, 0.29, 0.89], pull: [0, 0.23, -0.035],
    }),
    hardware(get('fanPack'), 'car.fanPack', 'Lüfterrahmen mit beiden Lüftern', [-0.04, 0.677, 1.832], {
      needs: ['car.fanLoom', 'car.upperHose'], look: [0.04, 1, 0.11, 1.08],
      duration: 1.25, pull: [0, 0.51, 0], carry: [0, 0.12, 0.2],
    }),
    hardware(radiator, 'car.radiator', 'Motorkühler', [-0.04, 0.683, 1.862], {
      needs: ['car.fanPack', 'car.coolantHose'], look: [-0.07, 1, 0.16, 1.14],
      duration: 1.34, pull: [0, 0.56, -0.002], carry: [0.038, 0.19, 0.21],
    }),
    hardware(get('condenser'), 'car.condenser', 'Kondensator der Klimaanlage', [-0.04, 0.665, 1.9], {
      needs: ['car.radiator'], look: [0.08, 1, 0.16, 1.07], pull: [0, 0.51, -0.026],
      duration: 1.24, carry: [-0.037, 0.16, 0.18],
    }),
  ];
}
