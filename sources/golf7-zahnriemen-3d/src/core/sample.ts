/**
 * Tiny fixture (parts + procedure) that exercises every interaction type, for developing the game
 * engine and the UI before the real content exists. Open the game with ?fixture=1.
 */
import * as THREE from 'three';
import { discZ, mesh, pointZ } from './geometry';
import type { BuildModule, PartDef, PartHandle, Procedure } from './types';

const ids = ['fx.cover', 'fx.bolt1', 'fx.bolt2', 'fx.bolt3', 'fx.plug', 'fx.pulley1', 'fx.pulley2', 'fx.pulley3'];

export const SAMPLE_PARTS: PartDef[] = ids.map((id, i) => ({
  id,
  module: 'timing',
  label: ['Abdeckung', 'Schraube 1', 'Schraube 2', 'Schraube 3', 'Ablassschraube', 'Rad KW', 'Rad NW', 'Rad HDP'][i],
  kind: id.includes('bolt') ? 'bolt' : id.includes('pulley') ? 'pulley' : 'cover',
  initial: 'mounted',
}));

export const buildSample: BuildModule = ({ materials }) => {
  const car = new THREE.Group();
  const side = new THREE.Vector3(-1, 0, 0);
  const parts: PartHandle[] = ids.map((id, i) => {
    let object: THREE.Object3D;
    const position = new THREE.Vector3();
    if (id === 'fx.cover') {
      object = mesh(new THREE.BoxGeometry(0.03, 0.3, 0.3), materials.blackPlastic);
      position.set(-0.6, 0.62, 1.36);
    } else if (id.includes('bolt')) {
      const g = discZ(0.014, 0.03, materials.zinc, 6);
      pointZ(g, side);
      object = g;
      position.set(-0.625, 0.52 + i * 0.07, 1.46);
    } else if (id === 'fx.plug') {
      object = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8), materials.brass);
      position.set(-0.2, 0.22, 1.36);
    } else {
      const g = discZ(0.055, 0.025, materials.steel);
      pointZ(g, side);
      object = g;
      position.set(-0.55, 0.42 + (i - 5) * 0.14, 1.36 + (i === 6 ? 0.08 : -0.04));
    }
    object.position.copy(position);
    car.add(object);
    return {
      id,
      object,
      removeOffset: id === 'fx.plug' ? new THREE.Vector3(0, -0.2, 0) : new THREE.Vector3(-0.3, 0, 0),
      anchor: new THREE.Vector3(),
      view: { dir: id === 'fx.plug' ? new THREE.Vector3(-0.6, -0.8, 0.1) : new THREE.Vector3(-1, 0.25, 0.2), distance: 0.9 },
    };
  });
  return { id: 'timing', car, parts };
};

export const SAMPLE_PROCEDURE: Procedure = {
  vehicle: { name: 'VW Golf VII 1.6 TDI', engine: 'EA288 CLHA', note: 'Beispieldaten' },
  phases: [
    { id: 'a', title: 'Vorbereiten' },
    { id: 'b', title: 'Prüfen' },
  ],
  tools: [
    { id: 'hand', name: 'Hand', short: 'Hand', icon: 'M7 11V5a2 2 0 014 0v6m0-1a2 2 0 014 0v2m0-1a2 2 0 014 0v4a6 6 0 01-6 6h-2a6 6 0 01-5-3l-2-4a2 2 0 013-2l2 2', description: 'Greifen und Abnehmen' },
    { id: 'ratchet', name: 'Knarre', short: 'Knarre', icon: 'M4 20l9-9m2-6a4 4 0 100 8 4 4 0 000-8z', description: 'Schrauben lösen' },
    { id: 'torqueWrench', name: 'Drehmomentschlüssel', short: 'Drehmoment', icon: 'M3 21l10-10m1-1l7-7M14 4l6 6', description: 'Anziehen mit Vorgabe' },
    { id: 'crankSocket', name: 'Kurbelwelle drehen', short: 'KW drehen', icon: 'M20 12a8 8 0 11-3-6m3-2v5h-5', description: 'Motor durchdrehen' },
  ],
  sources: [{ id: 'sample', title: 'Beispiel' }],
  blockedBy: { 'fx.pulley1': ['fx.cover'], 'fx.cover': ['fx.bolt1', 'fx.bolt2', 'fx.bolt3'] },
  steps: [
    {
      id: 's1',
      phase: 'a',
      title: 'Abdeckung ausbauen',
      summary: 'Drei Schrauben lösen und die Abdeckung abnehmen.',
      why: 'Sonst ist der Riementrieb nicht zugänglich.',
      warnings: ['Nur bei kaltem Motor arbeiten.'],
      specs: [{ label: 'Anzugsmoment', value: '8 Nm' }],
      lift: 'down',
      tasks: [
        { id: 's1.bolts', label: 'Schrauben lösen', tool: 'ratchet', targets: ['fx.bolt1', 'fx.bolt2', 'fx.bolt3'], each: 'remove', interaction: { type: 'click' } },
        { id: 's1.cover', label: 'Abdeckung abnehmen', tool: 'hand', targets: ['fx.cover'], each: 'remove', interaction: { type: 'click' } },
        { id: 's1.quiz', label: 'Verständnisfrage', tool: 'hand', targets: [], each: 'use', interaction: { type: 'choice', question: 'Wann wird der Riemen gewechselt?', options: ['Bei kaltem Motor', 'Bei laufendem Motor'], correct: 0, explain: 'Immer bei stehendem, kaltem Motor.' } },
      ],
    },
    {
      id: 's2',
      phase: 'b',
      title: 'Drehen, spannen, anziehen',
      summary: 'Alle Minispiele.',
      why: 'Testdaten.',
      lift: 'up',
      tasks: [
        { id: 's2.drain', label: 'Öl ablassen', tool: 'ratchet', targets: ['fx.plug'], each: 'remove', interaction: { type: 'hold', seconds: 2, label: 'Öl läuft ab', flow: 'oilFlow' }, then: [{ do: 'effect', effect: 'oilPanFill', to: 1, seconds: 2 }] },
        { id: 's2.route', label: 'Riemen auflegen: KW, NW, HDP', tool: 'hand', targets: ['fx.pulley1', 'fx.pulley2', 'fx.pulley3'], each: 'use', ordered: true, interaction: { type: 'route', drives: 'timingBeltProgress' } },
        { id: 's2.crank', label: 'Zwei Umdrehungen drehen', tool: 'crankSocket', targets: ['fx.pulley1'], each: 'use', interaction: { type: 'crank', turns: 2 } },
        { id: 's2.tension', label: 'Spanner einstellen', tool: 'ratchet', targets: ['fx.pulley2'], each: 'use', interaction: { type: 'tension' } },
        { id: 's2.torque', label: 'Mit 20 Nm + 45° anziehen', tool: 'torqueWrench', targets: ['fx.pulley2'], each: 'use', interaction: { type: 'torque', nm: 20, degrees: 45 } },
        { id: 's2.angle', label: '90° weiterdrehen', tool: 'torqueWrench', targets: ['fx.pulley3'], each: 'use', interaction: { type: 'angle', degrees: 90 } },
        { id: 's2.cover', label: 'Abdeckung montieren', tool: 'hand', targets: ['fx.cover'], each: 'install', condition: 'new', interaction: { type: 'click' } },
      ],
    },
  ],
};
