/** Sandbox hardware behind each wheel. The right-front road wheel and its five
 * fasteners keep their original definitions for the guided timing-belt job. */
import * as THREE from 'three';
import { CAR } from '../../core/layout';
import type { FreePart } from '../../sandbox/parts';
import type { CarMaterials } from './materials';
import { span, view } from './part-util';
import { wheelParts, type Corner } from './parts-wheel';
import { vec } from './util';
import { atCorner, buildBrake } from './wheels';

const corners: Record<Corner, string> = {
  FR: 'vorn rechts',
  FL: 'vorn links',
  RR: 'hinten rechts',
  RL: 'hinten links',
};

export function freeWheels(
  m: CarMaterials,
  car: THREE.Group,
  world: THREE.Group,
  lift: () => number,
): FreePart[] {
  const handles: FreePart[] = [];
  for (const corner of Object.keys(corners) as Corner[]) {
    const front = corner.startsWith('F');
    const side = corner.endsWith('L') ? 1 : -1;
    const where = corners[corner];
    const id = (name: string): string => 'car.' + name + corner;
    if (corner !== 'FR') {
      const [wheel, ...bolts] = wheelParts(m, car, world, lift, corner);
      handles.push({
        ...wheel,
        free: {
          label: (front ? 'Vorderrad' : 'Hinterrad') + (side < 0 ? ' rechts' : ' links'),
          zone: 'wheels', needs: bolts.map(b => b.id),
          detail: 'Felge und Reifen werden zusammen von der Radnabe abgezogen.',
        },
      });
      bolts.forEach((bolt, i) => handles.push({
        ...bolt,
        free: { label: 'Radschraube ' + (i + 1) + ' ' + where, zone: 'wheels', kind: 'bolt', tool: 'ratchet' },
      }));
    }

    const b = buildBrake(m, front, side);
    atCorner(b.root, side, front ? CAR.frontAxleZ : CAR.rearAxleZ);
    car.add(b.root);
    const outer = view(side, 0.13, 0.16, 0.68);
    const rear = view(side, 0.10, -0.12, 0.55);
    const cheek = b.r - 0.021;
    const bind = (part: FreePart): void => {
      part.object.name = part.id;
      handles.push(part);
    };
    // A caliper straddles both faces of the rotor. Lift it clear of the rim
    // of the disc before pulling it outwards. Reverse the path on refit.
    const slide = (part: THREE.Group) => (t: number): void => {
      part.position.set(side * 0.087 * span(t, 0, 0.55), 0, 0.17 * span(t, 0.55, 1));
    };
    if (b.spring) {
      bind({
        id: id('padSpring'), object: b.spring, anchor: vec(-cheek + 0.006, 0, -0.005), view: rear,
        removeOffset: vec(0, 0, 0.11),
        free: { label: 'Haltefeder ' + where, zone: 'wheels', needs: [id('wheel')],
          detail: 'Der Federbügel liegt unter Vorspannung außen am Bremssattel an.' },
      });
    }
    bind({
      id: id('caliper'), object: b.caliper, anchor: vec(-cheek, 0, -0.014), view: rear,
      pose: slide(b.caliper), duration: 0.94,
      free: { label: 'Bremssattel ' + where, zone: 'wheels', needs: [id(b.spring ? 'padSpring' : 'wheel')],
        detail: 'Der Bremssattel drückt die Beläge von beiden Seiten gegen die Scheibe.' },
    });
    bind({
      id: id('brakePads'), object: b.pads, anchor: vec(-cheek, 0, -0.028), view: rear,
      pose: slide(b.pads), duration: 0.84,
      free: { label: 'Bremsbeläge ' + where, zone: 'wheels', needs: [id('caliper')],
        detail: 'Ein Belag sitzt vor der Bremsscheibe, der zweite dahinter.' },
    });
    bind({
      id: id('brakeCarrier'), object: b.carrier,
      anchor: vec(-cheek * Math.cos(0.59), cheek * Math.sin(0.59), -0.022), view: rear,
      pose: slide(b.carrier), duration: 0.9,
      free: { label: 'Bremssattelträger ' + where, zone: 'wheels', needs: [id('brakePads')],
        detail: 'Der Träger führt die Beläge und nimmt die Kräfte beim Bremsen auf.' },
    });
    bind({
      id: id('discScrew'), object: b.screw, anchor: vec(0, 0, 0.0004), view: view(side, 0.09, 0.1, 0.39),
      removeOffset: vec(0, 0, 0.064), spinAxis: vec(0, 0, 1),
      free: { label: 'Halteschraube Bremsscheibe ' + where, zone: 'wheels', kind: 'bolt', tool: 'torx',
        needs: [id('wheel')], detail: 'Die kleine Schraube hält die Bremsscheibe bei abgenommenem Rad in Position.' },
    });
    bind({
      id: id('brakeDisc'), object: b.disc, anchor: vec(cheek * -side, 0, -0.038), view: outer,
      removeOffset: vec(0, 0, 0.20), duration: 0.84,
      free: { label: 'Bremsscheibe ' + where, zone: 'wheels', needs: [id('brakeCarrier'), id('discScrew')],
        detail: front ? 'Die beiden Reibringe der Vorderscheibe sind durch Kühlkanäle getrennt.'
          : 'An der Hinterachse sitzt im Modell eine massive Scheibe.' },
    });
    bind({
      id: id('dustShield'), object: b.shield, anchor: vec(cheek, 0, (front ? -0.064 : -0.049) - 0.0105), view: outer,
      removeOffset: vec(0, 0, 0.215),
      free: { label: 'Spritzblech ' + where, zone: 'wheels', kind: 'cover', needs: [id('brakeDisc')],
        detail: 'Das Blech hinter der Bremsscheibe hält Spritzwasser und Schmutz ab.' },
    });
    bind({
      id: id('hubNut'), object: b.centreBolt, anchor: vec(0, 0, 0.015), view: outer,
      removeOffset: vec(0, 0, 0.108), spinAxis: vec(0, 0, 1),
      free: { label: 'Zentralschraube ' + where, zone: 'wheels', kind: 'bolt', tool: 'ratchet',
        needs: [id('wheel')], detail: 'Die zentrale Schraube sitzt in der Mitte des Lochkreises.' },
    });
    bind({
      id: id('hub'), object: b.axle, anchor: vec(0.041, 0, -0.008), view: outer,
      removeOffset: vec(0, 0, 0.192), duration: 0.87,
      free: { label: 'Radnabe ' + where, zone: 'wheels', needs: [id('brakeDisc'), id('hubNut')],
        detail: 'In den fünf Bohrungen der Nabe greifen die Radschrauben.' },
    });
  }
  return handles;
}
