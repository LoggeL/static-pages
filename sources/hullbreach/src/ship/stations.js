/**
 * Stations: same format as CLASSES in classes.js plus what the generator needs. Shapes, rooms, corridors, turrets and parts are
 * described in docs/stations.md. All lengths in metres; the lattice has cells of 4 x 3.2 x 4 m and at most 65535 of them.
 */
import { sec } from './shapes.js';

export const STATION_ROOMS = { tank: 'Treibstofftank', garden: 'Gewächshaus', shop: 'Ladenzeile' };

const fixed = { station: true, engines: [], turn: 0, accel: 0, vmax: 0, tubes: [] };

export const STATIONS = {
  bastion: {
    ...fixed, id: 'bastion', name: 'Ehrenfels', kind: 'Verteidigungsstation', seed: 131, n: [53, 23, 53], y0: -36.8, armor: 190, crew: 860, marines: 60,
    text: 'Sternförmige Festung mit schweren Türmen auf allen Seiten, dichter Nahbereichsabwehr und zwölf Jägern. Wer sie nehmen will, muss erst den Schild brechen.',
    shield: 7200, salvo: 8, salvoAI: 6, prefix: 'EF', priority: -200, range: 3600, fighters: 12,
    shapes: [
      { name: 'zitadelle', axis: 'y', sides: 8, r: [[-14.3, 23], [-10.4, 30.2], [-4.4, 31], [-2.6, 31], [10.4, 30.2], [14.3, 23]], windows: .5, bays: .16, stripe: [2], armor: 1.1 },
      { name: 'oberbau', axis: 'y', sides: 8, r: [[13, 21.4], [18.6, 20.6], [21, 15.5]], windows: .8 },
      { name: 'turm', axis: 'y', sides: 12, r: [[20, 12.4], [23, 9.2], [26.8, 8.8], [28, 12.8], [33.1, 12.8], [34.7, 9.6]], windows: 1 },
      { name: 'arm', turn: 4, axis: 'x', sec: [sec(24, 13, 11.4, -11.4, 3), sec(38, 10.08, 8.08, -8.08, 2.4), sec(70, 10.08, 8.08, -8.08, 2.4)], windows: .5, bays: .3 },
      { name: 'kopf', turn: 4, axis: 'x', sec: [sec(64, 10.4, 8.6, -8.6, 2.6), sec(71, 17.6, 9.8, -9.8, 3.4), sec(74, 18.1, 10, -10, 3.4), sec(75.6, 18.1, 10, -10, 3.4), sec(88, 16.4, 9.8, -9.8, 3.4), sec(105.4, 4, 6.4, -6.4, 2.4)], stripe: [2], armor: 1.25, windows: .12, dark: .3 },
      { name: 'schulter', turn: 4, phase: 45, axis: 'x', sec: [sec(22, 8, 6.6, -6.6, 2), sec(44, 7.4, 6.4, -6.4, 2), sec(49, 10.6, 8.2, -8.2, 2.6), sec(58, 10, 8, -8, 2.6), sec(66, 4, 5, -5, 2)], windows: .35, bays: .2 },
      { name: 'flugdeck', axis: 'z', mouth: true, sec: [sec(-50, 16.6, -14.9, -29.2, 2.4), sec(-44, 17.4, -14.2, -29.8, 2.4), sec(16, 17.4, -14.2, -29.8, 2.4), sec(28, 11, -13.8, -25, 2.4)], windows: .3, bays: .25 },
      { name: 'platte', turn: 4, mirror: 'z', axis: 'x', at: [53, 0, 14.6], sec: [sec(-14, .7, 4.6, -6.4, .3), sec(-10, .8, 6.6, -6.6, .3), sec(10, .8, 6.6, -6.6, .3), sec(13, .7, 6.4, -4.6, .3)], armor: 1.4, dark: .7, smooth: true, windows: 0 },
    ],
    rooms: [
      { type: 'reactor', box: [-10, 10, -8, 8, -10, 10] }, { type: 'hangar', box: [-14, 14, -27.2, -17.6, -42, 18], gate: 'flugdeck', launch: true, runway: 9 },
      { type: 'bridge', name: 'Kommandostand', box: [-10, 10, 27.2, 33.6, -10, 10] }, { type: 'cic', box: [-10, 10, 14.4, 17.6, -10, 10] },
      { type: 'magazine', box: [42, 54, -4.8, 1.6, 2, 10], turn: 4 }, { type: 'magazine', box: [74, 86, -4.8, 1.6, -10, -2], turn: 4 }, { type: 'sensors', box: [88, 98, -1.6, 4.8, -6, 6], turn: 4, only: [0, 2] },
    ],
    corridors: [
      { path: [[-34, 0], [34, 0]], y: [-11, 20] }, { path: [[0, -34], [0, 34]], y: [-11, 20] }, { path: [[24, 0], [100, 0]], y: [-10, 10], turn: 4 }, { path: [[14, 14], [46, 46]], y: [-8, 8], turn: 4 }, { path: [[0, -10], [0, 10]], y: [18, 34] },
      { path: [[14, 14], [-14, 14], [-14, -14], [14, -14], [14, 14]], y: [-11, 11] }, { path: [[0, -40], [0, 24]], y: [-17, -14] },
    ],
    mix: ['crew', 'crew', 'crew', 'mess', 'armory', 'cargo', 'workshop', 'life'], must: ['mess', 'medbay', 'life', 'workshop', 'armory', 'medbay', 'mess', 'life', 'workshop'], roomSize: [8, 18],
    turrets: [
      { t: 'heavy', x: 81, z: 0, side: 'top', turn: 4 }, { t: 'heavy', x: 81, z: 0, side: 'bottom', turn: 4 }, { t: 'rail', x: 57, z: 0, side: 'top', turn: 4 }, { t: 'rail', x: 57, z: 0, side: 'bottom', turn: 4, only: [0, 1, 2] },
      { t: 'cannon', x: 54, z: 0, side: 'top', turn: 4, phase: 45 }, { t: 'cannon', x: 54, z: 0, side: 'bottom', turn: 4, phase: 45 }, { t: 'cannon', x: 17.4, z: 0, side: 'top', y: 24, turn: 4, phase: 45 }, { t: 'heavy', x: 0, z: -28, side: 'bottom' }, { t: 'cannon', x: 9, z: 12, side: 'bottom', mirror: 'x' }, { t: 'beam', x: 0, z: 0, side: 'top' }, { t: 'beam', x: 0, z: -6, side: 'bottom' },
      { t: 'pdc', x: 42, z: 6, side: 'top', turn: 4, mirror: 'z' }, { t: 'pdc', x: 73, z: 12, side: 'top', turn: 4, mirror: 'z' }, { t: 'pdc', x: 73, z: 12, side: 'bottom', turn: 4, mirror: 'z' }, { t: 'pdc', x: 36, z: 0, side: 'bottom', turn: 4, phase: 45 }, { t: 'pdc', x: 13, z: -40, side: 'bottom', mirror: 'x' }, { t: 'pdc', x: 95, z: 0, side: 'top', turn: 4 }, { t: 'pdc', x: 95, z: 0, side: 'bottom', turn: 4 },
    ],
    vls: [{ x: 39, z: 0, cols: 4, rows: 4, side: 'top', turn: 4, phase: 45 }],
    ammo: { missile: 96, torpedo: 0, heavy: 1400, cannon: 2600, rail: 480, pdc: 40000 },
    parts: [
      { part: 'mast', at: [100.4, 6, 0], h: 15, turn: 4, only: [1, 3] }, { part: 'dish', at: [100, 6, 0], dir: [.6, .8, 0], r: 4.2, turn: 4, only: [0, 2] },
      { part: 'truss', from: [44, 0, 10], to: [44, 0, 14.6], w: 2.4, turn: 4, mirror: 'z' }, { part: 'truss', from: [62, 0, 10], to: [62, 0, 14.6], w: 2.4, turn: 4, mirror: 'z' },
      { part: 'pipes', path: [[32, 9.6, 0], [50, 9.6, 0]], r: .55, count: 4, side: [0, 0, 1], inn: [0, -1, 0], turn: 4 }, { part: 'radiator', at: [44, -8, 0], dir: [0, -1, 0], side: [1, 0, 0], length: 15, half: 7, turn: 4, only: [0, 2, 3] },
    ],
  },

  dock: {
    ...fixed, id: 'dock', name: 'Helgoland', kind: 'Werftstation', seed: 211, n: [35, 23, 80], y0: -28.8, armor: 84, crew: 540, marines: 30,
    text: 'Zwei offene Liegeplätze unter Kränen und Flutlicht. Eigene Schiffe werden hier geflickt und neu munitioniert.',
    shield: 3200, salvo: 4, prefix: 'HL', priority: 300, range: 2200, service: { repair: 1, rearm: 1, radius: 420 },
    docks: [{ pos: [42.5, -4.5, 0], dir: [0, 0, -1], length: 196, mirror: 'x' }],
    shapes: [
      { name: 'rueckgrat', axis: 'z', sec: [sec(-112, 10.08, 6.48, -6.48, 1.8), sec(112, 10.08, 6.48, -6.48, 1.8)], windows: .55, bays: .25 },
      { name: 'verwaltung', axis: 'z', sec: [sec(-157, 9, 9.7, -9.7, 3), sec(-150, 14.4, 13, -13, 3.4), sec(-116, 14.4, 13, -13, 3.4), sec(-108, 10.4, 9, -9, 3)], windows: .9, bays: .12 },
      { name: 'leitstand', axis: 'y', at: [0, 0, -132], sides: 8, r: [[12, 9.4], [15, 7.2], [30.4, 6.4], [32, 10.4], [38.6, 10.4], [40.4, 7.6]], windows: 1, stripe: [2] },
      { name: 'werkstatt', axis: '-z', mouth: true, sec: [sec(-158, 17, 14, -14, 3), sec(-152, 18.4, 15.4, -15.4, 3), sec(-118, 18.4, 15.4, -15.4, 3), sec(-106, 11, 9, -9, 3)], windows: .35, bays: .22, stripe: [0] },
      { name: 'halle', axis: '-x', mirror: 'x', at: [0, 0, -38], mouth: true, sec: [sec(-15.4, 17, 8, -8, 1.6), sec(-3, 17, 8, -8, 1.6)], windows: 0 }, { name: 'halle', axis: '-x', mirror: 'x', at: [0, 0, 38], mouth: true, sec: [sec(-15.4, 17, 8, -8, 1.6), sec(-3, 17, 8, -8, 1.6)], windows: 0 },
      { name: 'querarm', axis: 'x', mirror: 'xz', at: [0, 0, 110], sec: [sec(8, 6.08, 4.88, -4.88, 1.4), sec(58, 6.08, 4.88, -4.88, 1.4), sec(60, 8.6, 7.4, -7.4, 2.2), sec(69, 8.2, 7, -7, 2.2)], windows: .6, bays: .2, stripe: [2] },
      { name: 'eckturm', axis: 'y', mirror: 'xz', at: [66, 0, 108], sec: [sec(-28.6, 3.4, 5.2, -5.2, 1.2), sec(28.6, 3.4, 5.2, -5.2, 1.2)], windows: 0, dark: .4 },
      { name: 'pylon', axis: 'y', mirror: 'z', at: [0, 0, 90], sec: [sec(-28.6, 9, 1.9, -1.9, .6), sec(28.6, 9, 1.9, -1.9, .6)], windows: 0, dark: .4 }, { name: 'pylon', axis: 'y', mirror: 'z', at: [0, 0, 18], sec: [sec(-28.6, 9, 1.9, -1.9, .6), sec(28.6, 9, 1.9, -1.9, .6)], windows: 0, dark: .4 },
      { name: 'depot', axis: 'z', sec: [sec(-14, 8, -5.6, -15, 2), sec(-10, 10.08, -5.4, -16.08, 2), sec(10, 10.08, -5.4, -16.08, 2), sec(14, 8, -5.6, -15, 2)], windows: .2, armor: 1.5, stripe: [1] },
    ],
    rooms: [
      { type: 'reactor', box: [-10, 10, -6.4, 6.4, 124, 140] }, { type: 'hangar', name: 'Schlepperhalle', box: [-14, 14, -6.4, 6.4, 142, 154], gate: 'werkstatt' }, { type: 'hangar', name: 'Montagehalle', box: [4, 11, -6.4, 6.4, -53, -23], mirror: 'xz', gate: 'halle' },
      { type: 'bridge', name: 'Leitstand', box: [-10, 10, 32, 38.4, -142, -122] }, { type: 'cic', name: 'Werftleitung', box: [-10, 10, 9.6, 12.8, -146, -122] }, { type: 'sensors', box: [-6, 6, 22.4, 25.6, -138, -126] },
      { type: 'magazine', box: [-10, 10, -16, -9.6, -10, -1] }, { type: 'magazine', box: [-10, 10, -16, -9.6, 1, 10] },
      { type: 'workshop', box: [18, 38, -4.8, 4.8, 104, 116], mirror: 'xz' }, { type: 'workshop', box: [-18, 18, -14.4, -8, 112, 148] }, { type: 'cargo', box: [-18, 18, 8, 14.4, 112, 148] },
    ],
    corridors: [
      { path: [[0, -156], [0, 156]], y: [-6.4, 6.4] }, { path: [[0, -150], [0, -112]], y: [-13, 13] }, { path: [[0, 112], [0, 150]], y: [-15, 15] }, { path: [[8, 110], [66, 110]], y: [-5, 5], mirror: 'xz' }, { path: [[0, -138], [0, -126]], y: [12, 40] }, { path: [[0, -12], [0, 12]], y: [-16, -6] },
    ],
    mix: ['workshop', 'workshop', 'cargo', 'cargo', 'crew', 'life', 'armory'], zones: [{ in: 'verwaltung', mix: ['crew', 'crew', 'crew', 'mess', 'medbay', 'life', 'cargo'] }], must: ['mess', 'medbay', 'life', 'armory', 'life', 'medbay'], roomSize: [6, 14],
    turrets: [
      { t: 'cannon', x: 0, z: -150, side: 'bottom' }, { t: 'cannon', x: 0, z: 134, side: 'bottom' }, { t: 'cannon', x: 0, z: 130, side: 'top' }, { t: 'cannon', x: 64.4, z: 110, side: 'top', y: 40, mirror: 'x' },
      { t: 'pdc', x: 12, z: 146, side: 'top', mirror: 'x' }, { t: 'pdc', x: 9, z: -147, side: 'top', mirror: 'x', y: 20 }, { t: 'pdc', x: 66, z: -108, side: 'top', mirror: 'xz' }, { t: 'pdc', x: 66, z: 108, side: 'bottom', mirror: 'xz' }, { t: 'pdc', x: 0, z: 0, side: 'bottom' }, { t: 'pdc', x: 7, z: 90, side: 'top', mirror: 'xz' },
    ],
    vls: [{ x: 0, z: 148, cols: 6, rows: 2, side: 'top' }], ammo: { missile: 24, torpedo: 0, cannon: 1200, pdc: 26000 },
    parts: [
      // portals over the berths, rails for the cranes, outer legs
      { part: 'truss', from: [7, 27.2, 90], to: [68, 27.2, 90], w: 3.4, h: 3, mirror: 'xyz' }, { part: 'truss', from: [7, 27.2, 18], to: [68, 27.2, 18], w: 3.4, h: 3, mirror: 'xyz' }, { part: 'truss', from: [7, 27.2, 54], to: [68, 27.2, 54], w: 3.4, h: 3, mirror: 'xz' },
      { part: 'truss', from: [68, 27.2, -106], to: [68, 27.2, 106], w: 3, h: 2.8, mirror: 'xy' }, { part: 'truss', from: [8, 27.2, -92], to: [8, 27.2, 92], w: 3, h: 2.8, mirror: 'x' },
      { part: 'crane', from: [9, 23.6, -34], to: [67, 23.6, -34], t: .52, drop: 6, mirror: 'x' }, { part: 'crane', from: [9, 23.6, 66], to: [67, 23.6, 66], t: .3, drop: 9 }, { part: 'crane', from: [-9, 23.6, 74], to: [-67, 23.6, 74], t: .7, drop: 5 },
      { part: 'clamp', from: [10, -3, -66], to: [17.9, -3, -66], mirror: 'xz' }, { part: 'clamp', from: [10, -3, 0], to: [17.9, -3, 0], mirror: 'x' }, { part: 'clamp', from: [42.5, -27, 18], to: [42.5, -21.6, 18], mirror: 'xz' }, { part: 'clamp', from: [42.5, -27, 90], to: [42.5, -17.6, 90], mirror: 'xz', k: .8 },
      { part: 'strip', from: [10.4, 5.4, -100], to: [10.4, 5.4, -58], dir: [1, .1, 0], mirror: 'xz' }, { part: 'strip', from: [10.4, -5.4, -100], to: [10.4, -5.4, -58], dir: [1, -.1, 0], mirror: 'xz' }, { part: 'strip', from: [12, 25.2, 18], to: [64, 25.2, 18], dir: [0, -1, 0], mirror: 'xz' }, { part: 'strip', from: [12, 25.2, 90], to: [64, 25.2, 90], dir: [0, -1, 0], mirror: 'xz' }, { part: 'strip', from: [12, -25.2, 90], to: [64, -25.2, 90], dir: [0, 1, 0], mirror: 'xz' }, { part: 'strip', from: [12, -25.2, 18], to: [64, -25.2, 18], dir: [0, 1, 0], mirror: 'xz' },
      { part: 'containers', at: [0, 6.5, -62], U: [0, 0, 1], V: [1, 0, 0], N: [0, 1, 0], n: [7, 6, 2] }, { part: 'containers', at: [0, 6.5, 58], U: [0, 0, 1], V: [1, 0, 0], N: [0, 1, 0], n: [5, 6, 3] },
      { part: 'radiator', at: [18, 6, 134], dir: [1, 0, 0], side: [0, 0, 1], length: 44, half: 12, mirror: 'x' }, { part: 'mast', at: [0, 40, -132], h: 14 }, { part: 'dish', at: [6, 12.6, -148], dir: [.5, .7, -.5], r: 5 }, { part: 'dish', at: [-14, 2, -140], dir: [-1, .3, 0], r: 4 },
      { part: 'pipes', path: [[8, -7.6, -100], [8, -7.6, -18]], r: .45, count: 3, side: [1, 0, 0], inn: [0, 1, 0], mirror: 'xz' }, { part: 'port', at: [0, 0, -156.6], dir: [0, 0, -1], r: 3 },
    ],
  },

  habitat: {
    ...fixed, id: 'habitat', name: 'Neu-Elbe', kind: 'Wohnring', seed: 307, n: [71, 13, 71], y0: -20.8, armor: 40, crew: 2400, marines: 24, noncombat: true,
    text: 'Ein Ring voller Wohnungen, Gärten und Läden für 2400 Menschen. Kaum bewaffnet und auf Schutz angewiesen.',
    shield: 2600, salvo: 0, prefix: 'NE', priority: 900, range: 1200,
    shapes: [
      { name: 'nabe', axis: 'y', sides: 12, r: [[-16.4, 15], [-13, 21.6], [-6.2, 22.4], [-4.6, 22.4], [9.8, 21.6], [12.8, 18]], windows: .95, stripe: [2] },
      { name: 'kuppel', axis: 'y', sides: 12, r: [[12, 16.4], [15.6, 15.4], [18.6, 11.4], [20.6, 5]], windows: 0, glass: [0, 1, 2] },
      { name: 'ring', R: 127, sides: 24, sec: [sec(0, 8, 6.4, -6.4, 2.4, 1.6)], windows: 1, bays: .06, tilt: .8 },
      { name: 'speiche', turn: 4, axis: 'x', sec: [sec(18, 6.08, 4.88, -4.88, 1.2), sec(122, 6.08, 4.88, -4.88, 1.2)], windows: .8, bays: .12 },
      { name: 'viertel', turn: 4, axis: 'z', at: [128, 0, 0], sec: [sec(-24, 8.4, 7, -7, 2), sec(-18.1, 10.08, 11.28, -8.08, 2.6), sec(18.1, 10.08, 11.28, -8.08, 2.6), sec(24, 8.4, 7, -7, 2)], windows: 1, stripe: [0, 2] },
      { name: 'spindel', axis: 'y', sides: 12, r: [[-20.7, 7], [-19, 8.4], [-15, 9]], windows: 0, dark: .6 },
    ],
    rooms: [
      { type: 'reactor', box: [-6, 6, -14.4, -4.8, -6, 6] }, { type: 'garden', name: 'Kuppelgarten', box: [-14, 14, 8, 17.6, -14, 14] }, { type: 'shop', name: 'Marktplatz', box: [-10, 10, 1.6, 8, -10, 10] },
      { type: 'bridge', name: 'Leitstelle', box: [-6, 6, -4.8, -1.6, -18, -10] }, { type: 'cic', name: 'Hafenmeisterei', box: [-6, 6, -4.8, -1.6, 10, 18] }, { type: 'medbay', name: 'Krankenhaus', box: [10, 18, -4.8, 1.6, -8, 8] }, { type: 'life', box: [-18, -10, -11.2, 1.6, -8, 8] },
      { type: 'magazine', box: [-6, 6, -14.4, -11.2, 10, 14] }, { type: 'garden', name: 'Gewächshaus', box: [118, 138, 4.8, 11.2, -18, 18], turn: 4 }, { type: 'shop', box: [118, 124, -4.8, -1.6, -14, 14], turn: 4 },
    ],
    corridors: [
      { ring: { R: 127, sides: 24 }, y: [-7, 7] }, { path: [[18, 0], [118, 0]], y: [-5, 5], turn: 4 }, { path: [[-20, 0], [20, 0]], y: [-13, 13] }, { path: [[0, -20], [0, 20]], y: [-13, 13] }, { path: [[127, -24], [127, 24]], y: [-10, 11], turn: 4 },
    ],
    mix: ['crew', 'crew', 'crew', 'crew', 'crew', 'mess', 'shop', 'garden', 'medbay', 'life', 'workshop', 'cargo'], zones: [{ in: 'speiche', mix: ['crew', 'crew', 'mess', 'garden', 'shop'] }], must: ['mess', 'medbay', 'workshop', 'shop', 'garden', 'mess'], roomSize: [6, 14],
    turrets: [{ t: 'pdc', x: 128, z: 15, side: 'top', turn: 4, mirror: 'z' }, { t: 'pdc', x: 128, z: 12, side: 'bottom', turn: 4 }, { t: 'pdc', x: 19.6, z: 0, side: 'top', y: 14, turn: 4, phase: 45 }, { t: 'pdc', x: 17, z: 0, side: 'bottom', turn: 4, phase: 45 }],
    vls: [], ammo: { missile: 0, torpedo: 0, pdc: 30000 },
    parts: [
      { part: 'truss', from: [20, 0, 0], to: [120, 0, 0], w: 3, h: 2.6, turn: 4, phase: 45 }, { part: 'pipes', path: [[22, 2, 0], [119, 2, 0]], r: .35, count: 2, side: [0, 0, 1], turn: 4, phase: 45 },
      { part: 'solar', at: [48, 0, 5.8], dir: [0, 0, 1], side: [1, 0, 0], length: 28, half: 12, turn: 4, mirror: 'z', start: 4 }, { part: 'solar', at: [82, 0, 5.8], dir: [0, 0, 1], side: [1, 0, 0], length: 36, half: 12, turn: 4, mirror: 'z', start: 4 },
      { part: 'port', at: [137.8, 0, 0], dir: [1, 0, 0], r: 3, l: 3, turn: 4 }, { part: 'port', at: [0, -20.2, 0], dir: [0, -1, 0], r: 4.4, l: 4 }, { part: 'mast', at: [0, 20.4, 0], h: 24, w: 1.8 }, { part: 'dish', at: [128, 11, 0], dir: [.5, .85, 0], r: 4.4, turn: 4, only: [0, 2] },
    ],
  },

  refinery: {
    ...fixed, id: 'refinery', name: 'Kolm', kind: 'Raffinerie', seed: 401, n: [31, 29, 67], y0: -46.4, armor: 46, crew: 320, marines: 16, noncombat: true,
    text: 'Kocht Treibstoff aus Eis und Gas. Reißt ein Tank auf, geht oft der nächste gleich mit hoch.',
    shield: 2600, salvo: 0, prefix: 'KM', priority: 600, range: 1500, docks: [{ pos: [0, -36, -34], dir: [0, 0, -1], length: 180 }],
    shapes: [
      { name: 'strang', axis: 'z', sec: [sec(-104, 10.08, 4.88, -4.88, 1.6), sec(60, 10.08, 4.88, -4.88, 1.6)], windows: .4, dark: .3 },
      { name: 'kopf', axis: 'z', sec: [sec(-133, 10, 8, -8, 3), sec(-126, 14.08, 11.28, -11.28, 3), sec(-106, 14.08, 11.28, -11.28, 3), sec(-99, 10.4, 5.6, -5.6, 2)], windows: .9, stripe: [1] },
      { name: 'warte', axis: 'y', at: [0, 0, -116], sides: 8, r: [[10, 8.4], [13, 6.8], [25.8, 6.4], [27.2, 10.4], [33.7, 10.4], [35.4, 7.4]], windows: 1 },
      ...[-74, -34].map((z) => ({ name: 'kugel', axis: 'y', mirror: 'x', at: [35, 0, z], sides: 16, r: [[-17, 3], [-15, 8], [-10.6, 13.3], [-3.6, 16.6], [3.6, 16.6], [10.6, 13.3], [15, 8], [17, 3]], windows: 0, stripe: [3], plate: 6, smooth: true })),
      ...[-74, -34].map((z) => ({ name: 'stutzen', axis: 'x', mirror: 'x', at: [0, 0, z], sec: [sec(8, 6.08, 4.88, -4.88, 1.4), sec(24, 6.08, 4.88, -4.88, 1.4)], windows: .3 })),
      { name: 'zylinder', axis: 'z', mirror: 'x', at: [30, 0, 20], sides: 14, r: [[-26, 5], [-24, 9.4], [-20, 12.4], [-15, 12.4], [-11, 12.4], [11, 12.4], [15, 12.4], [20, 12.4], [24, 9.4], [26, 5]], windows: 0, stripe: [3, 5], smooth: true, plate: 6 },
      { name: 'stutzen', axis: 'x', mirror: 'x', at: [0, 0, 18], sec: [sec(8, 6.08, 4.88, -4.88, 1.4), sec(24, 6.08, 4.88, -4.88, 1.4)], windows: .3 },
      { name: 'anlage', axis: 'z', sec: [sec(50, 16, 10, -8, 3), sec(56, 22.08, 14.48, -11.28, 3), sec(94, 22.08, 14.48, -11.28, 3), sec(101, 16, 9, -7, 3)], windows: .4, bays: .3, stripe: [0] },
      { name: 'kolonne', axis: 'y', mirror: 'x', at: [13, 0, 63], sides: 12, r: [[13, 5], [15, 4.2], [38, 4.2], [40, 3.2], [41.4, 1.4]], windows: 0, sealed: true, smooth: true }, { name: 'kolonne', axis: 'y', mirror: 'x', at: [12, 0, 78], sides: 12, r: [[13, 4.4], [15, 3.4], [29, 3.4], [30.6, 2.4], [31.6, 1.1]], windows: 0, sealed: true, smooth: true },
      { name: 'kolonne', axis: 'y', at: [0, 0, 70], sides: 12, r: [[13, 3.4], [44, 2.8], [45.6, 1.2]], windows: 0, sealed: true, dark: .7 },
    ],
    rooms: [
      { type: 'tank', name: 'Kugeltank', in: 'kugel' }, { type: 'tank', in: 'zylinder' },
      { type: 'reactor', box: [-6, 6, -8, 1.6, 58, 70] }, { type: 'bridge', name: 'Leitwarte', box: [-10, 10, 27.2, 33.6, -126, -106] }, { type: 'cic', name: 'Betriebsleitung', box: [-10, 10, 4.8, 8, -128, -118] }, { type: 'sensors', box: [-6, 6, 17.6, 20.8, -122, -110] },
      { type: 'workshop', name: 'Crackanlage', box: [6, 22, -8, 4.8, 58, 72], mirror: 'x' }, { type: 'workshop', name: 'Pumpenhalle', box: [2, 10, -4.8, 1.6, -62, -46], mirror: 'x' }, { type: 'workshop', name: 'Pumpenhalle', box: [2, 10, -4.8, 1.6, -14, 2], mirror: 'x' }, { type: 'magazine', box: [-10, 10, -11.2, -4.8, -112, -106] },
    ],
    corridors: [
      { path: [[0, -132], [0, 98]], y: [-5, 5] }, { path: [[0, -128], [0, -104]], y: [-11, 11] }, { path: [[-12, -116], [12, -116]], y: [-11, 11] }, { path: [[0, -122], [0, -110]], y: [11, 34] },
      ...[-74, -34, 18].map((z) => ({ path: [[6, z], [22, z]], y: [-5, 5], mirror: 'x' })), { path: [[0, 54], [0, 96]], y: [-11, 14] }, { path: [[-20, 76], [20, 76]], y: [-11, 14] },
    ],
    mix: ['workshop', 'workshop', 'cargo', 'life', 'cargo', 'crew'], zones: [{ in: 'kopf', mix: ['crew', 'crew', 'mess', 'crew', 'medbay', 'life'] }], must: ['mess', 'medbay', 'life', 'armory', 'life'], roomSize: [6, 14],
    turrets: [
      { t: 'cannon', x: 0, z: 88, side: 'bottom' }, { t: 'cannon', x: 0, z: -128, side: 'top' }, { t: 'pdc', x: 35, z: -74, side: 'top', mirror: 'x' }, { t: 'pdc', x: 35, z: -34, side: 'bottom', mirror: 'x' }, { t: 'pdc', x: 30, z: 34, side: 'top', mirror: 'x' }, { t: 'pdc', x: 30, z: 6, side: 'bottom', mirror: 'x' },
      { t: 'pdc', x: 19, z: 92, side: 'top', mirror: 'x' }, { t: 'pdc', x: 10, z: -122, side: 'bottom', mirror: 'x' }, { t: 'pdc', x: 0, z: -116, side: 'top' },
    ],
    vls: [], ammo: { missile: 0, torpedo: 0, cannon: 400, pdc: 22000 },
    parts: [
      ...[-74, -34].flatMap((z) => [
        { part: 'gallery', at: [35, 0, z], r: 16.7, mirror: 'x' }, { part: 'truss', from: [9, 4, z - 10], to: [24, 9.6, z - 5], w: 1.6, h: 1.6, mirror: 'xy' }, { part: 'truss', from: [9, 4, z + 10], to: [24, 9.6, z + 5], w: 1.6, h: 1.6, mirror: 'xy' },
        { part: 'pipes', path: [[7, 6.2, z - 3], [13, 6.2, z - 3], [13, 19, z - 3], [35, 19, z - 3], [35, 16.6, z - 3]], r: .55, count: 2, side: [0, 0, 1], inn: [0, -1, 0], mirror: 'x' }, { part: 'pipes', path: [[7, -6.2, z + 3], [13, -6.2, z + 3], [13, -19, z + 3], [35, -19, z + 3], [35, -16.6, z + 3]], r: .55, count: 2, side: [0, 0, 1], inn: [0, 1, 0], mirror: 'x' },
      ]),
      { part: 'truss', from: [35, 0, -57.5], to: [35, 0, -50.5], w: 3.4, h: 3.4, mirror: 'x' }, { part: 'truss', from: [34, 0, -18], to: [32, 0, -5], w: 3, h: 3, mirror: 'x' }, { part: 'truss', from: [31, 6, 44], to: [21, 6, 58], w: 2.4, h: 2.4, mirror: 'x' },
      { part: 'pipes', path: [[4.6, 5.9, -97], [4.6, 5.9, 51]], r: .8, count: 3, side: [1, 0, 0], inn: [0, -1, 0], mirror: 'x' }, { part: 'pipes', path: [[4.6, -5.9, -97], [4.6, -5.9, 51]], r: .8, count: 3, side: [1, 0, 0], inn: [0, 1, 0], mirror: 'x' },
      { part: 'pipes', path: [[30, 13.6, -2], [30, 13.6, 40], [30, 13.6, 47], [18, 13.6, 47], [18, 13.6, 56]], r: .6, count: 2, side: [1, 0, 0], inn: [0, -1, 0], mirror: 'x' },
      { part: 'pipes', path: [[13, 26, 67], [13, 26, 74.6]], r: .7, count: 2, side: [1, 0, 0], inn: [0, 1, 0], mirror: 'x' }, { part: 'pipes', path: [[8.8, 36, 63], [0, 36, 63], [0, 36, 67.2]], r: .6, count: 2, side: [0, 1, 0], inn: [0, 0, 1], mirror: 'x' },
      { part: 'gallery', at: [13, 21.2, 63], r: 4.2, w: 1.2, mirror: 'x' }, { part: 'gallery', at: [13, 30.8, 63], r: 4.2, w: 1.2, mirror: 'x' }, { part: 'gallery', at: [13, 37.2, 63], r: 4.2, w: 1.2, mirror: 'x' }, { part: 'gallery', at: [12, 24.4, 78], r: 3.4, w: 1.2, mirror: 'x' }, { part: 'gallery', at: [0, 34, 70], r: 3, w: 1.2 }, { part: 'gallery', at: [0, 42, 70], r: 2.9, w: 1.2 },
      { part: 'vessel', from: [26.4, -4, 60], to: [26.4, -4, 88], r: 3.4, tie: [-7, 0, 0], mirror: 'x' }, { part: 'vessel', from: [26.4, 5, 62], to: [26.4, 5, 86], r: 3, tie: [-7, 0, 0], mat: 'STEEL', mirror: 'x' }, { part: 'vessel', from: [4, 17.6, 86], to: [16, 17.6, 86], r: 2.2, foot: 1.2, tie: [0, -5, 0], mirror: 'x', mat: 'PAINT2' }, { part: 'vessel', from: [4, 17.6, 92], to: [14, 17.6, 92], r: 1.8, foot: 1.6, tie: [0, -5, 0], mirror: 'x' },
      { part: 'radiator', at: [20, -9, 76], dir: [1, -.25, 0], side: [0, 0, 1], length: 38, half: 16, mirror: 'x' },
      { part: 'truss', from: [0, 10, 97], to: [0, 37, 126], w: 3.6, h: 3.6 }, { part: 'tube', from: [0, 9, 98.5], to: [0, 38.6, 127.6], r: .9, mat: 'PIPE' }, { part: 'flare', at: [0, 39.4, 128.6], dir: [0, .68, .73], r: 2.4 },
      { part: 'truss', from: [0, -4, -70], to: [0, -19, -70], w: 3, h: 3 }, { part: 'truss', from: [0, -4, 0], to: [0, -19, 0], w: 3, h: 3 }, { part: 'truss', from: [0, -19, -74], to: [0, -19, 4], w: 3.4, h: 2 }, { part: 'strip', from: [2.4, -20.4, -72], to: [2.4, -20.4, 2], dir: [0, -1, 0], mirror: 'x' },
      { part: 'port', at: [0, -20, -34], dir: [0, -1, 0], r: 2.6, l: 4 }, { part: 'port', at: [0, 0, -132.6], dir: [0, 0, -1], r: 3 }, { part: 'dish', at: [9, 11, -109], dir: [.6, .7, -.3], r: 4.4 }, { part: 'mast', at: [0, 35.2, -116], h: 16 }, { part: 'lamp', at: [0, 14, 99], dir: [0, .7, .7], w: 1.6, h: .4 },
    ],
  },
};
export const STATION_ORDER = Object.keys(STATIONS);
