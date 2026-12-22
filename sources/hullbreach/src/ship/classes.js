/**
 * Ship classes. Lengths are metres, the bow points to -Z. A hull is a union of
 * lofted volumes; a station is one cross-section:
 * z, W (beam half-width), wt / wb (half-width of roof and keel), yT, yB,
 * s1 / s2 (upper and lower edge of the vertical side).
 * Rooms are given in lattice cells of 4 x 3.2 x 4 m: [from, to] inclusive.
 * vmax m/s, shield: charge of one side, salvo: missiles per order (salvoAI for captains), prefix: hull number,
 * dodge: how hard a captain jinks, priority: metres added to the distance when big ships pick targets.
 * decoys: charges of the decoy launcher, mines: strings of mines, marines: soldiers for boarding and defence.
 * A turret with arc only turns that many degrees to each side of the bow and up or down. A volume with mat: [main, second] is
 * covered in other plates than the usual paint (radiators, containers), armor on a volume is a factor on the armour of the class.
 * station: true marks a body that holds its place; noncombat: true a ship that does not count for the outcome.
 */
import { MAT } from './builder.js';
import { STATIONS } from './stations.js';

const st = (z, W, wt, wb, yT, yB, s1, s2) => ({ z, W, wt, wb, yT, yB, s1, s2 });
const box = (z0, z1, w, y0, y1, ch = 1) => [
  st(z0, w, w - ch, w - ch, y1, y0, y1 - ch, y0 + ch), st(z1, w, w - ch, w - ch, y1, y0, y1 - ch, y0 + ch)];

/**
 * Box that fills lattice cells exactly, for parts that have to come off alone: w and h are half sizes on lattice lines. The walls stand 6 cm outside,
 * which makes the cells rooms, and every edge is bevelled so that no corner of a plate reaches into the next cell and ties the two together.
 */
const snug = (z0, z1, y, w, h) => { const S = (z, o) => st(z, w + o, w + o - .075, w + o - .075, y + h + o, y - h - o, y + h + o - .075, y - h - o + .075); return [S(z0, -.001), S(z0 + .058, .059), S(z1 - .058, .059), S(z1, -.001)]; };

/**
 * Freighter: a spine with six bays. Every container hangs on one lattice cell, the junction at the end of a cross tunnel,
 * so it breaks away alone once that cell is shot. The sizes below keep a free column of cells between spine and cargo.
 */
const FREIGHTER = (() => {
  const { PAINT, PAINT2, STRIPE, STEEL, CRATE, RADIATOR } = MAT, volumes = [], rooms = [];
  // per bay: colours of [upper, lower] container; 'tank' is a pressure tank, null an empty place
  const colours = [[CRATE, PAINT], [STRIPE, CRATE], [PAINT2, 'tank'], [PAINT, PAINT2], ['tank', STRIPE], [CRATE, PAINT]];
  colours.forEach((pair, i) => {
    const k = 5 + i * 5, z = -86 + k * 4;
    volumes.push({ cx: 8, mirror: true, mat: [PAINT2, STEEL], stations: snug(z + 4, z + 8, 0, 6, 1.6) });
    pair.forEach((c, low) => {
      const y = low ? -4.8 : 4.8;
      if (c === 'tank') { const S = (d, q) => st(z + d, 4 * q, 1.7 * q, 1.7 * q, y + 3.2 * q, y - 3.2 * q, y + 1.35 * q, y - 1.35 * q); volumes.push({ cx: 14, mirror: true, mat: [PAINT, STEEL], armor: .6, stations: [S(.2, .55), S(1.8, .96), S(14.2, .96), S(15.8, .55)] }); return; }
      volumes.push({ cx: 14, mirror: true, mat: [c, STEEL], armor: .6, stations: snug(z, z + 16, low ? -4.8 : 4.8, 4, 3.2) });
      for (const x of [[7, 8], [0, 1]]) rooms.push({ type: 'cargo', x, y: low ? [1, 2] : [4, 5], z: [k, k + 3] });
    });
  });
  return {
    id: 'freighter', name: 'Albatros', kind: 'Frachter', seed: 29, n: [9, 8, 43], y0: -11.2, armor: 26, crew: 24,
    text: 'Trägt zwanzig Container an einem langen Rückgrat. Dünne Haut, zwei Nahbereichsgeschütze und kein Platz für mehr.',
    vmax: 70, shield: 700, salvo: 0, prefix: 'FT', priority: -200, noncombat: true,
    accel: 5, turn: 0.12, range: 4000, decoys: 3, marines: 2,
    volumes: [
      { stations: [st(-70, 3.5, 2.9, 2.9, 3.4, -3.4, 2.7, -2.7), st(-20, 3.5, 2.9, 2.9, 3.4, -3.4, 2.7, -2.7), st(20, 3.5, 2.9, 2.9, 3.4, -3.4, 2.7, -2.7), st(58, 3.5, 2.9, 2.9, 3.4, -3.4, 2.7, -2.7)], trench: true },
      { stations: [st(-85, 3.2, 2, 2, 2.6, -3, 1.2, -1.6), st(-81, 5.4, 3.6, 3.6, 4.6, -4.8, 2.4, -2.6), st(-71, 6.2, 4.4, 4.4, 5, -5, 2.8, -2.8), st(-68, 5, 3.6, 3.6, 4.2, -4.2, 2.2, -2.2)] },
      { stations: [st(54, 6, 4, 4, 5.4, -5.4, 3, -3), st(58, 9.6, 7, 6.6, 6.6, -8, 3.6, -5), st(74, 9.8, 7.2, 6.8, 6.6, -8.2, 3.6, -5), st(80, 7.8, 5.8, 5.6, 5, -6.6, 2.6, -4)] },
      { stations: [st(56, 3.2, 2.2, 4.2, 9.4, 5.6, 8.2, 6.4), st(59.5, 5, 3.6, 5.6, 13.6, 5.6, 11.6, 6.8), st(68, 5, 3.6, 5.6, 13.8, 5.6, 11.7, 6.8), st(74, 3.4, 2.4, 4.4, 9.6, 5.6, 8.4, 6.4)], bridge: true },
      ...[[-64, -48], [-44, -8], [-4, 32]].map(([a, e]) => ({ mat: [RADIATOR, STEEL], stations: [st(a, .55, .5, .5, 4.6, 3.2, 4.3, 3.5), st(a + 4, .55, .5, .5, 7.6, 3.2, 7.2, 3.5), st(e - 4, .55, .5, .5, 7.6, 3.2, 7.2, 3.5), st(e, .55, .5, .5, 4.6, 3.2, 4.3, 3.5)] })),
      ...volumes,
    ],
    engines: [{ x: 4.4, y: 1.4, z: 80, r: 2.7 }, { x: -4.4, y: 1.4, z: 80, r: 2.7 }, { x: 4.4, y: -4, z: 79.5, r: 2.3 }, { x: -4.4, y: -4, z: 79.5, r: 2.3 }],
    rooms: [
      { type: 'bridge', x: [4, 4], y: [6, 6], z: [36, 38] }, { type: 'reactor', x: [3, 5], y: [2, 4], z: [37, 38] }, { type: 'engine', x: [3, 5], y: [2, 4], z: [39, 40] },
      { type: 'sensors', x: [4, 4], y: [3, 3], z: [2, 3] }, ...rooms,
    ],
    turrets: [{ t: 'pdc', x: 0, z: -75, side: 'top' }, { t: 'pdc', x: 0, z: 66, side: 'bottom' }],
    vls: [], tubes: [], ammo: { missile: 0, torpedo: 0 },
  };
})();

export const CLASSES = {
  corvette: {
    id: 'corvette', name: 'Falke', kind: 'Korvette', seed: 11, n: [7, 5, 17], y0: -6.4, armor: 46, crew: 34,
    text: 'Schnell und wendig. Flankiert, jagt Jäger und schießt Torpedos aus kurzer Distanz.',
    vmax: 170, shield: 620, salvo: 2, prefix: 'KV', dodge: 1, priority: 900,
    accel: 26, turn: 0.62, range: 1100, decoys: 3, marines: 4,
    volumes: [
      { stations: [st(-34, 1.3, .6, .6, .9, -1.9, .1, -1.1), st(-27, 3.9, 1.9, 1.9, 2.6, -3.7, .9, -1.8), st(-14, 6.6, 3.8, 3.6, 4.1, -5.4, 1.6, -2.6), st(6, 7.4, 4.6, 4.4, 4.9, -5.9, 1.9, -2.8), st(24, 7.2, 4.6, 4.4, 4.9, -5.7, 1.9, -2.8), st(31, 6, 4, 3.8, 4.1, -4.8, 1.4, -2.2)], trench: true },
      { stations: [st(-9, 2.2, 1.6, 2.6, 6.4, 3.6, 5.4, 4.2), st(-5, 3.1, 2.2, 3.4, 8.6, 3.6, 7.2, 4.4), st(6, 3.3, 2.4, 3.6, 8.9, 3.6, 7.4, 4.4), st(13, 2.6, 1.8, 3.2, 6.8, 3.6, 5.6, 4.2)], bridge: true },
      { cx: 9.4, mirror: true, stations: [st(6, 1.6, 1, 1, .7, -2.7, .1, -2.1), st(11, 3, 2, 2, 1.9, -3.9, .9, -2.9), st(27, 3.2, 2.1, 2.1, 2.1, -4.1, 1, -3), st(32, 2.6, 1.8, 1.8, 1.6, -3.6, .7, -2.7)] },
    ],
    engines: [{ x: 0, y: -.6, z: 31, r: 2.5 }, { x: 9.4, y: -1, z: 32, r: 1.9 }, { x: -9.4, y: -1, z: 32, r: 1.9 }],
    rooms: [
      { type: 'engine', x: [2, 4], y: [1, 2], z: [13, 14] }, { type: 'reactor', x: [2, 4], y: [1, 2], z: [10, 11] },
      { type: 'magazine', x: [2, 4], y: [1, 1], z: [6, 7] }, { type: 'bridge', x: [3, 3], y: [3, 4], z: [7, 9] },
      { type: 'sensors', x: [3, 3], y: [1, 1], z: [3, 4] },
    ],
    turrets: [{ t: 'cannon', x: 0, z: -18, side: 'top' }, { t: 'cannon', x: 0, z: -12, side: 'bottom' }, { t: 'cannon', x: 0, z: 18, side: 'top' },
      { t: 'pdc', x: 5.4, z: -4, side: 'top', m: 1 }, { t: 'pdc', x: 9.4, z: 16, side: 'top', m: 1 }, { t: 'pdc', x: 3, z: 20, side: 'bottom', m: 1 }],
    vls: [{ x: 0, z: -9.6, cols: 4, rows: 1, side: 'bottom', dz: 14 }], tubes: [{ x: 2.6, y: -1, z: -29.5, m: 1 }],
    ammo: { missile: 8, torpedo: 6 },
  },

  frigate: {
    id: 'frigate', name: 'Sperber', kind: 'Fregatte', seed: 17, n: [11, 7, 25], y0: -9.6, armor: 58, crew: 72,
    text: 'Wächter des Verbands. Dichte Nahbereichsabwehr, Täuschkörper und Minen, dazu zwei Railguns.',
    vmax: 155, shield: 900, salvo: 3, prefix: 'FR', dodge: .85, priority: 600,
    accel: 22, turn: 0.52, range: 1350, decoys: 6, mines: 5, marines: 8,
    volumes: [
      { stations: [st(-48, 1.2, .6, .7, .1, -2.7, -.5, -1.9), st(-40, 3.3, 1.7, 1.8, 2, -4.5, .4, -2.7), st(-22, 6.7, 3.9, 3.8, 4.3, -6.8, 1.6, -3.6), st(2, 7.9, 4.9, 4.6, 5.1, -7.4, 2, -3.9), st(30, 7.9, 4.9, 4.6, 5.1, -7.2, 2, -3.9), st(40, 6.7, 4.4, 4.2, 4.2, -6.1, 1.5, -3.2)], trench: true },
      { stations: [st(-12, 2.4, 1.6, 3.4, 6.9, 4.1, 5.9, 4.7), st(-6, 3.7, 2.5, 4.5, 10.2, 4.1, 8.4, 5), st(5, 3.9, 2.7, 4.7, 10.7, 4.1, 8.7, 5), st(12, 3.2, 2.2, 4.1, 8, 4.1, 6.8, 4.8)], bridge: true },
      { stations: [st(-14, 6.4, 6, 6, -.5, -2.7, -1.1, -2.1), st(13, 17.2, 16.6, 16.6, -.4, -3, -1.1, -2.3), st(29, 17.2, 16.6, 16.6, -.4, -3, -1.1, -2.3), st(35, 12.4, 11.8, 11.8, -.6, -2.8, -1.2, -2.2)] },
      { cx: 17.8, mirror: true, stations: [st(0, .7, .4, .4, -.7, -2.7, -1.1, -2.3), st(7, 2.3, 1.4, 1.4, 1, -4.4, .1, -3.5), st(32, 2.5, 1.6, 1.6, 1.2, -4.6, .2, -3.6), st(37, 1.9, 1.2, 1.2, .5, -3.9, -.3, -3.1)] },
      { stations: [st(-26, 1.6, 2.2, 1, -5.4, -8, -6.2, -7.2), st(-20, 2.4, 3, 1.5, -5.4, -9.4, -6.4, -8.2), st(-2, 2.4, 3, 1.5, -5.4, -9.4, -6.4, -8.2), st(6, 1.4, 2, .8, -5.4, -7.8, -6.2, -7)] },
    ],
    engines: [{ x: 3.2, y: -1.2, z: 40, r: 2.7 }, { x: -3.2, y: -1.2, z: 40, r: 2.7 }, { x: 17.8, y: -1.7, z: 37, r: 1.6 }, { x: -17.8, y: -1.7, z: 37, r: 1.6 }],
    rooms: [
      { type: 'engine', x: [4, 6], y: [1, 3], z: [20, 21] }, { type: 'reactor', x: [4, 6], y: [1, 3], z: [16, 17] },
      { type: 'magazine', x: [4, 6], y: [1, 1], z: [8, 9] }, { type: 'bridge', x: [5, 5], y: [5, 5], z: [10, 13] },
      { type: 'cic', x: [4, 6], y: [3, 3], z: [10, 12] }, { type: 'sensors', x: [4, 6], y: [2, 2], z: [6, 7] },
    ],
    turrets: [{ t: 'rail', x: 0, z: -23, side: 'top' }, { t: 'rail', x: 0, z: 17, side: 'bottom' }, { t: 'cannon', x: 0, z: 22, side: 'top' },
      { t: 'pdc', x: 3.6, z: -13, side: 'top', m: 1 }, { t: 'pdc', x: 5, z: 14, side: 'top', m: 1 }, { t: 'pdc', x: 3, z: 32, side: 'top', m: 1 }, { t: 'pdc', x: 17.8, z: 11, side: 'top', m: 1 }, { t: 'pdc', x: 17.8, z: 27, side: 'top', m: 1 },
      { t: 'pdc', x: 17.8, z: 19, side: 'bottom', m: 1 }, { t: 'pdc', x: 3.4, z: 30, side: 'bottom', m: 1 }],
    vls: [{ x: 0, z: -35, cols: 2, rows: 3, side: 'top' }, { x: 11.5, z: 21, cols: 3, rows: 1, side: 'top' }, { x: -11.5, z: 21, cols: 3, rows: 1, side: 'top' }], tubes: [{ x: 2.2, y: -1.6, z: -41, m: 1 }],
    ammo: { missile: 14, torpedo: 4 },
  },

  destroyer: {
    id: 'destroyer', name: 'Hellebarde', kind: 'Zerstörer', seed: 23, n: [9, 8, 33], y0: -12.8, armor: 78, crew: 118,
    text: 'Vielseitiges Geleitschiff. Railguns auf Distanz, dichte Nahbereichsabwehr, viele Lenkwaffen.',
    vmax: 130, shield: 1250, salvo: 6, prefix: 'ZR', dodge: .6, priority: 300,
    accel: 17, turn: 0.4, range: 1700, decoys: 5, mines: 3, marines: 12,
    volumes: [
      { stations: [st(-66, 1.6, .8, 1, 0, -4, -.8, -3), st(-56, 4.4, 2.2, 2.4, 2.4, -6, .4, -4), st(-38, 8.6, 5, 5, 4.8, -8.4, 1.8, -5), st(-10, 10.6, 6.6, 6.4, 6.2, -9.6, 2.8, -5.6), st(28, 11, 7, 6.6, 6.4, -9.8, 3, -5.8), st(52, 10.4, 6.8, 6.4, 6.2, -9.2, 2.8, -5.4), st(60, 8.8, 5.8, 5.6, 5, -8, 2, -4.6)], trench: true },
      { stations: [st(-22, 3.4, 2.4, 4.4, 8.6, 5, 7.2, 5.8), st(-16, 4.8, 3.4, 5.6, 11.6, 5, 9.8, 6), st(2, 5.2, 3.6, 6, 12.2, 5, 10.2, 6), st(10, 4.4, 3, 5.4, 9.6, 5, 8, 6), st(26, 4.2, 3, 5.2, 9, 5, 7.6, 6)], bridge: true },
      { cx: 13, mirror: true, stations: [st(18, 1.6, 1, 1, 0, -4.6, -.8, -3.8), st(26, 3.6, 2.4, 2.4, 1.8, -6.4, .4, -5), st(54, 3.8, 2.6, 2.6, 2, -6.6, .5, -5.2), st(62, 3, 2, 2, 1.2, -5.8, 0, -4.6)] },
      { stations: [st(-30, 2, 2.6, 1.2, -7, -11, -8, -10), st(-22, 3, 3.6, 1.8, -7, -12.4, -8, -11), st(6, 3, 3.6, 1.8, -7, -12.4, -8, -11), st(16, 1.8, 2.4, 1, -7, -10.6, -8, -9.6)] },
    ],
    engines: [{ x: 4.3, y: -1.6, z: 60, r: 3.3 }, { x: -4.3, y: -1.6, z: 60, r: 3.3 }, { x: 13, y: -2.3, z: 62, r: 2.6 }, { x: -13, y: -2.3, z: 62, r: 2.6 }],
    rooms: [
      { type: 'engine', x: [2, 6], y: [2, 4], z: [27, 29] }, { type: 'reactor', x: [3, 5], y: [2, 4], z: [22, 24] },
      { type: 'magazine', x: [3, 5], y: [2, 2], z: [8, 10] }, { type: 'magazine', x: [3, 5], y: [2, 2], z: [18, 19] },
      { type: 'bridge', x: [4, 4], y: [6, 6], z: [13, 16] }, { type: 'cic', x: [3, 5], y: [4, 4], z: [13, 15] },
      { type: 'sensors', x: [3, 5], y: [3, 3], z: [5, 6] },
    ],
    turrets: [{ t: 'rail', x: 0, z: -40, side: 'top' }, { t: 'rail', x: 0, z: 40, side: 'top' }, { t: 'rail', x: 0, z: -40, side: 'bottom' },
      { t: 'cannon', x: 0, z: -28, side: 'top' }, { t: 'cannon', x: 0, z: 31, side: 'top' }, { t: 'cannon', x: 6, z: 34, side: 'bottom', m: 1 },
      { t: 'pdc', x: 7.6, z: -24, side: 'top', m: 1 }, { t: 'pdc', x: 8.2, z: 8, side: 'top', m: 1 }, { t: 'pdc', x: 13, z: 40, side: 'top', m: 1 }, { t: 'pdc', x: 6, z: -14, side: 'bottom', m: 1 }, { t: 'pdc', x: 13, z: 40, side: 'bottom', m: 1 }],
    vls: [{ x: 0, z: 19, cols: 4, rows: 4, side: 'top' }, { x: 0, z: -47, cols: 4, rows: 2, side: 'top' }], tubes: [{ x: 3.4, y: -2, z: -57, m: 1 }],
    ammo: { missile: 32, torpedo: 8 },
  },

  lancer: {
    id: 'lancer', name: 'Gungnir', kind: 'Lanzenkreuzer', seed: 43, n: [13, 10, 53], y0: -12.8, armor: 104, crew: 210,
    text: 'Um eine Teilchenlanze herum gebaut. Sie brennt sich durch jeden Rumpf, solange der Bug auf das Ziel zeigt. Die Flanken sind dünn.',
    vmax: 105, shield: 3900, salvo: 6, prefix: 'LK', dodge: .15, priority: 200,
    accel: 12, turn: 0.24, range: 2900, decoys: 4, marines: 18,
    volumes: [
      { stations: [st(-92, 5.8, 5.2, 3.2, -1.9, -6, -2.7, -4.6), st(-86.5, 7.8, 7, 4.4, -.9, -7.8, -2, -5), st(-73, 9.2, 7.4, 5.2, -.7, -9, -1.8, -5.4), st(-68, 10.1, 6.8, 5.8, 3.5, -9.6, 1.4, -5.7), st(30, 10.3, 7, 6, 3.9, -9.8, 1.5, -5.8), st(36, 11.8, 7.8, 6.8, 4.5, -10.4, 1.9, -6.2), st(92, 11.4, 7.6, 6.6, 4.5, -10.2, 1.9, -6.2), st(100, 9.2, 6.4, 5.6, 3.2, -8.6, 1.2, -5.2)], trench: true },
      { stations: [st(-75, 2.8, 1.8, 2, 8.9, 1.6, 7.8, 3), st(-71, 3.7, 2.4, 2.8, 10, 1.6, 8.4, 3.2), st(40, 3.7, 2.4, 2.8, 10, 1.6, 8.4, 3.2), st(46, 3, 2, 2.2, 8.8, 1.6, 7.6, 3)] },
      ...[-67, -54, -41, -28, -15, -2, 11, 24].map((z, i) => ({ stations: [st(z, 4.8, 3, 3.4, 11, 1.4, 9, 2.8), st(z + .9, 5.3, 3.4, 3.8, 11.6, 1.4, 9.4, 2.8), st(z + 4.1, 5.3, 3.4, 3.8, 11.6, 1.4, 9.4, 2.8), st(z + 5, 4.8, 3, 3.4, 11, 1.4, 9, 2.8)], mat: i % 3 === 1 ? [MAT.PAINT2, MAT.STEEL] : undefined })),
      { cx: 9.4, mirror: true, armor: 1.4, stations: [st(-96, .9, .6, .6, -1, -3.6, -1.6, -3), st(-88, 2, 1.3, 1.3, 1.2, -5.8, .2, -4.4), st(-70, 2.4, 1.5, 1.5, 2.8, -7.2, 1.4, -5.4), st(-48, 2.2, 1.4, 1.4, 3, -6.8, 1.6, -5), st(-40, 1.2, .7, .7, 2.2, -5.2, 1.2, -4)] },
      { cx: 13.2, mirror: true, armor: .75, stations: [st(-33, 1.4, .9, .9, .6, -4.6, -.2, -3.8), st(-25, 3.4, 2.4, 2.4, 2.3, -6.8, .8, -5.4), st(14, 3.5, 2.5, 2.5, 2.5, -7, .9, -5.6), st(22, 1.8, 1.2, 1.2, 1, -5.2, .1, -4.2)] },
      ...[38, 54, 70].map((z) => ({ cx: 17.8, mirror: true, mat: [MAT.RADIATOR, MAT.STEEL], armor: .4, stations: [st(z, 6.4, 6.2, 6.2, -1.1, -2.2, -1.4, -1.9), st(z + 1.5, 7.6, 7.4, 7.4, -1, -2.3, -1.4, -1.9), st(z + 11.5, 7.6, 7.4, 7.4, -1, -2.3, -1.4, -1.9), st(z + 13, 6.4, 6.2, 6.2, -1.1, -2.2, -1.4, -1.9)] })),
      { stations: [st(48, 4.4, 3, 5.8, 9.6, 3.8, 8, 5), st(54, 6, 4.4, 6.8, 12.4, 3.8, 10.6, 5.2), st(76, 6, 4.4, 6.8, 12.6, 3.8, 10.8, 5.2), st(84, 4, 3, 5.4, 8.4, 3.8, 7.2, 5)] },
      { stations: [st(53, 3.2, 2.2, 4.2, 15.2, 10.6, 13.8, 11.4), st(57, 4.8, 3.3, 5.3, 18.4, 10.6, 16.2, 11.8), st(68, 4.8, 3.3, 5.3, 18.6, 10.6, 16.3, 11.8), st(74, 3.2, 2.2, 4.2, 15.2, 10.6, 13.8, 11.4)], bridge: true },
      { stations: [st(-46, 3.4, 4.2, 2.2, -8.6, -11.4, -9.4, -10.6), st(-38, 4.6, 5.4, 3, -8.6, -12.7, -9.6, -11.6), st(24, 4.6, 5.4, 3, -8.6, -12.7, -9.6, -11.6), st(32, 3.2, 4, 2, -8.6, -11.2, -9.4, -10.4)] },
    ],
    engines: [{ x: 0, y: -2.6, z: 100, r: 4.6 }, { x: 7.4, y: -1.8, z: 99, r: 2.6 }, { x: -7.4, y: -1.8, z: 99, r: 2.6 }],
    rooms: [
      { type: 'engine', x: [4, 8], y: [1, 4], z: [46, 49] }, { type: 'reactor', x: [4, 8], y: [1, 4], z: [39, 42] },
      { type: 'magazine', x: [5, 7], y: [1, 2], z: [34, 35] }, { type: 'bridge', x: [6, 6], y: [8, 8], z: [40, 43] },
      { type: 'cic', x: [5, 7], y: [2, 2], z: [22, 23] }, { type: 'sensors', x: [5, 7], y: [2, 3], z: [9, 10] },
      { type: 'capacitor', x: [4, 8], y: [1, 3], z: [19, 21] }, { type: 'capacitor', x: [4, 8], y: [1, 3], z: [24, 26] }, { type: 'capacitor', x: [4, 8], y: [1, 3], z: [29, 31] },
    ],
    turrets: [{ t: 'beam', x: 0, z: -83, side: 'top', arc: 9 }, { t: 'cannon', x: 13.2, z: -14, side: 'top', m: 1 }, { t: 'rail', x: 0, z: -56, side: 'bottom' }, { t: 'rail', x: 0, z: 8, side: 'bottom' }, { t: 'cannon', x: 0, z: 60, side: 'bottom' },
      { t: 'pdc', x: 13.2, z: 6, side: 'top', m: 1 }, { t: 'pdc', x: 13.2, z: -4, side: 'bottom', m: 1 }, { t: 'pdc', x: 7, z: 44, side: 'top', m: 1 }, { t: 'pdc', x: 9.4, z: -58, side: 'top', m: 1 }, { t: 'pdc', x: 4.6, z: 82, side: 'bottom', m: 1 }],
    vls: [{ x: 0, z: 90, cols: 6, rows: 2, side: 'top' }], tubes: [{ x: 3, y: -4, z: -92, m: 1 }],
    ammo: { missile: 36, torpedo: 4 },
  },

  cruiser: {
    id: 'cruiser', name: 'Meridian', kind: 'Kreuzer', seed: 37, n: [13, 11, 47], y0: -16, armor: 112, crew: 290,
    text: 'Rückgrat der Flotte. Ausgewogene Batterien, starke Panzerung, kleine Jägerstaffel.',
    vmax: 100, shield: 2200, salvo: 6, prefix: 'KR',
    priority: 0, accel: 11, turn: 0.26, range: 1900, fighters: 6, decoys: 4, marines: 26,
    volumes: [
      { stations: [st(-94, 3, 1.8, 1.6, -.6, -6.6, -1.8, -5), st(-80, 6.4, 3.8, 3.4, 2.6, -8.8, .4, -5.8), st(-56, 11.6, 7.4, 6.6, 5.6, -11.2, 2.4, -6.6), st(-52, 13.4, 8.6, 7.8, 6.6, -12, 2.8, -7), st(-6, 14.6, 9.6, 8.6, 7.4, -12.8, 3.2, -7.4), st(-2, 13, 8.8, 8, 7.4, -12, 3.2, -7), st(34, 13.4, 9, 8, 7.4, -12, 3.2, -7), st(38, 15, 10, 9, 8, -13, 3.4, -7.6), st(76, 14.2, 9.6, 8.6, 7.4, -12.4, 3, -7.2), st(88, 11.4, 7.8, 7, 5.6, -10.4, 2, -6)], trench: true },
      { stations: [st(-34, 5, 3.6, 6.6, 9.4, 6.2, 8.2, 7), st(-28, 7, 5, 8, 12, 6.2, 10.4, 7.2), st(-14, 6.8, 5, 8, 12.4, 6.2, 10.8, 7.2), st(24, 6.6, 5, 7.8, 12, 6.2, 10.4, 7.2), st(34, 4.6, 3.4, 6, 9.4, 6.2, 8.2, 7)] },
      { stations: [st(-20, 3.6, 2.4, 4.2, 14, 11, 12.8, 11.8), st(-15, 5.2, 3.6, 5.6, 16.6, 11, 14.6, 12), st(-4, 5.2, 3.6, 5.6, 16.6, 11, 14.6, 12), st(3, 3.2, 2, 4, 13.6, 11, 12.6, 11.8)], bridge: true },
      { cx: 18.6, mirror: true, stations: [st(28, 2, 1.4, 1.4, -.6, -6.8, -1.6, -5.8), st(38, 4.8, 3.4, 3.4, 2, -9, .4, -7.4), st(80, 5, 3.6, 3.6, 2.2, -9.2, .5, -7.6), st(90, 3.8, 2.6, 2.6, 1, -7.8, -.4, -6.4)] },
      { cx: 17, mirror: true, stations: [st(-46, 1.6, 1.2, 1.2, .6, -5, 0, -4.2), st(-38, 3.6, 2.8, 2.8, 1.8, -6.6, .8, -5.4), st(-14, 3.6, 2.8, 2.8, 1.8, -6.6, .8, -5.4), st(-8, 1.8, 1.2, 1.2, .8, -5.2, 0, -4.4)] },
      { stations: [st(-20, 4.4, 5.4, 3, -11, -15.6, -12, -14.4), st(20, 4.6, 5.6, 3.2, -11, -15.9, -12, -14.6)] },
    ],
    engines: [{ x: 5.6, y: -2.4, z: 88, r: 4.4 }, { x: -5.6, y: -2.4, z: 88, r: 4.4 }, { x: 18.6, y: -3.4, z: 90, r: 3.6 }, { x: -18.6, y: -3.4, z: 90, r: 3.6 }],
    rooms: [
      { type: 'engine', x: [3, 9], y: [2, 5], z: [39, 42] }, { type: 'reactor', x: [4, 8], y: [2, 5], z: [32, 35] },
      { type: 'magazine', x: [4, 8], y: [2, 3], z: [10, 12] }, { type: 'magazine', x: [4, 8], y: [2, 3], z: [27, 29] },
      { type: 'bridge', x: [6, 6], y: [9, 9], z: [19, 22] }, { type: 'cic', x: [5, 7], y: [5, 5], z: [17, 20] },
      { type: 'sensors', x: [5, 7], y: [4, 4], z: [6, 8] },
      { type: 'hangar', x: [4, 8], y: [2, 3], z: [16, 22], mouth: 'bottom' },
    ],
    turrets: [{ t: 'heavy', x: 0, z: -66, side: 'top' }, { t: 'heavy', x: 0, z: -46, side: 'top' }, { t: 'heavy', x: 0, z: 48, side: 'top' }, { t: 'heavy', x: 0, z: 40, side: 'bottom' },
      { t: 'rail', x: 17, z: -27, side: 'top', m: 1 }, { t: 'cannon', x: 11, z: 14, side: 'top', m: 1 }, { t: 'cannon', x: 0, z: -48, side: 'bottom' }, { t: 'cannon', x: 18.6, z: 62, side: 'top', m: 1 },
      { t: 'pdc', x: 11, z: -10, side: 'top', m: 1 }, { t: 'pdc', x: 10.4, z: 28, side: 'top', m: 1 }, { t: 'pdc', x: 18.6, z: 48, side: 'top', m: 1 }, { t: 'pdc', x: 17, z: -30, side: 'bottom', m: 1 }, { t: 'pdc', x: 18.6, z: 60, side: 'bottom', m: 1 }, { t: 'pdc', x: 4.6, z: 12, side: 'top', m: 1 }],
    vls: [{ x: 0, z: 66, cols: 6, rows: 4, side: 'top' }, { x: 0, z: -80, cols: 4, rows: 2, side: 'top' }], tubes: [{ x: 5, y: -3, z: -81, m: 1 }],
    ammo: { missile: 48, torpedo: 10 },
  },

  carrier: {
    id: 'carrier', name: 'Walhall', kind: 'Träger', seed: 53, n: [19, 11, 59], y0: -16, armor: 84, crew: 640,
    text: 'Startet Jäger- und Bomberstaffeln aus zwei durchgehenden Hangars. Hält Abstand und lässt fliegen.',
    vmax: 80, shield: 2300, salvo: 6, salvoAI: 4, prefix: 'TR',
    priority: 0, accel: 8, turn: 0.17, range: 2900, fighters: 28, decoys: 5, marines: 60,
    volumes: [
      { stations: [st(-112, 4, 2.6, 2.4, .4, -7, -1, -5.6), st(-96, 9, 6, 5.4, 4, -10, 1, -6.8), st(-72, 14, 10, 8.6, 6.6, -12.4, 2.6, -7.6), st(20, 15, 11, 9, 7.4, -13, 3, -8), st(88, 15, 11, 9, 7.4, -13, 3, -8), st(106, 12.4, 9, 7.6, 5.8, -11, 2, -6.6)], trench: true },
      { cx: 25.2, mirror: true, stations: [st(-92, 9, 7.8, 7.4, 4.8, -9, 3.4, -7.2), st(-84, 10.4, 9, 8.4, 5.4, -9.8, 3.8, -7.8), st(66, 10.4, 9, 8.4, 5.4, -9.8, 3.8, -7.8), st(80, 8, 6.8, 6.4, 4, -8.2, 2.6, -6.6)], frontMouth: true },
      { cx: 15.5, mirror: true, stations: [st(-64, 3, 3, 3, 3.6, -6.6, 3, -6), st(-34, 3, 3, 3, 3.6, -6.6, 3, -6)] },
      { cx: 15.5, mirror: true, stations: [st(-12, 3, 3, 3, 3.6, -6.6, 3, -6), st(20, 3, 3, 3, 3.6, -6.6, 3, -6)] },
      { cx: 15.5, mirror: true, stations: [st(38, 3, 3, 3, 3.6, -6.6, 3, -6), st(64, 3, 3, 3, 3.6, -6.6, 3, -6)] },
      { stations: [st(14, 6, 4.4, 7.6, 9.4, 6.4, 8.4, 7.2), st(22, 7.4, 5.4, 8.6, 12.4, 6.4, 11, 7.4), st(56, 7.4, 5.4, 8.6, 12.6, 6.4, 11.2, 7.4), st(68, 5, 3.8, 7, 9.6, 6.4, 8.6, 7.2)] },
      { stations: [st(26, 3.8, 2.6, 4.6, 14.4, 11.4, 13.2, 12.2), st(30, 5.3, 3.6, 5.8, 16.7, 11.4, 14.7, 12.4), st(44, 5.3, 3.6, 5.8, 16.7, 11.4, 14.7, 12.4), st(50, 3.6, 2.4, 4.4, 14, 11.4, 13, 12.2)], bridge: true },
    ],
    engines: [{ x: 5.8, y: 0, z: 106, r: 3.6 }, { x: -5.8, y: 0, z: 106, r: 3.6 }, { x: 5.8, y: -6.6, z: 106, r: 3.2 }, { x: -5.8, y: -6.6, z: 106, r: 3.2 }, { x: 25.2, y: -2.2, z: 80, r: 4 }, { x: -25.2, y: -2.2, z: 80, r: 4 }],
    rooms: [
      { type: 'hangar', x: [2, 4], y: [3, 5], z: [6, 44], mouth: 'front' }, { type: 'hangar', x: [14, 16], y: [3, 5], z: [6, 44], mouth: 'front' },
      { type: 'engine', x: [6, 12], y: [2, 5], z: [50, 54] }, { type: 'reactor', x: [7, 11], y: [2, 5], z: [43, 46] },
      { type: 'magazine', x: [7, 11], y: [2, 3], z: [12, 15] }, { type: 'magazine', x: [7, 11], y: [2, 2], z: [24, 27] },
      { type: 'bridge', x: [9, 9], y: [9, 9], z: [37, 40] }, { type: 'cic', x: [8, 10], y: [5, 5], z: [34, 37] },
      { type: 'sensors', x: [8, 10], y: [4, 4], z: [8, 10] },
    ],
    turrets: [{ t: 'cannon', x: 0, z: -82, side: 'top' }, { t: 'cannon', x: 0, z: -66, side: 'bottom' }, { t: 'cannon', x: 0, z: 82, side: 'top' }, { t: 'cannon', x: 0, z: 66, side: 'bottom' }, { t: 'rail', x: 0, z: -50, side: 'top' },
      { t: 'pdc', x: 12, z: -60, side: 'top', m: 1 }, { t: 'pdc', x: 33, z: -60, side: 'top', m: 1 }, { t: 'pdc', x: 33, z: -4, side: 'top', m: 1 }, { t: 'pdc', x: 33, z: 52, side: 'top', m: 1 }, { t: 'pdc', x: 12, z: 6, side: 'top', m: 1 }, { t: 'pdc', x: 12, z: 74, side: 'top', m: 1 },
      { t: 'pdc', x: 30, z: -40, side: 'bottom', m: 1 }, { t: 'pdc', x: 30, z: 40, side: 'bottom', m: 1 }, { t: 'pdc', x: 6, z: 0, side: 'bottom', m: 1 }],
    vls: [{ x: 0, z: -24, cols: 6, rows: 5, side: 'top' }], tubes: [],
    ammo: { missile: 40, torpedo: 0 },
  },

  battleship: {
    id: 'battleship', name: 'Leviathan', kind: 'Schlachtschiff', seed: 71, n: [17, 14, 71], y0: -22.4, armor: 176, crew: 980,
    text: 'Fünf schwere Drillingstürme hinter dicker Panzerung. Langsam, dafür kaum aufzuhalten.',
    vmax: 72, shield: 3500, salvo: 5, salvoAI: 4, prefix: 'SL',
    priority: 0, accel: 6, turn: 0.13, range: 2100, decoys: 5, marines: 80,
    volumes: [
      { stations: [st(-142, 5, 3, 2.6, -3, -11, -4.4, -9), st(-130, 8.6, 5, 4.4, 1, -14, -1.4, -10), st(-100, 15, 9.4, 8, 5.4, -17, 1.2, -10.6), st(-96, 18, 11.4, 9.8, 7, -18.4, 2.2, -11.4), st(-20, 20, 13, 11, 8.4, -19.8, 3, -12), st(-14, 18, 12, 10.4, 8.4, -18.8, 3, -11.4), st(44, 18.4, 12.2, 10.6, 8.4, -19, 3, -11.6), st(50, 20.6, 13.6, 11.6, 9.2, -20.2, 3.4, -12.2), st(118, 19.4, 13, 11, 8.6, -19, 3, -11.6), st(134, 15, 10.4, 8.8, 6.4, -15.6, 1.8, -9.6)], trench: true },
      { stations: [st(-48, 7, 5.2, 9, 11.4, 7, 10, 8), st(-40, 9.4, 7, 10.8, 15, 7, 13, 8.4), st(34, 9.4, 7, 10.8, 15, 7, 13, 8.4), st(46, 6.6, 5, 8.6, 11.4, 7, 10, 8)] },
      { stations: [st(-34, 5, 3.8, 6.6, 17.8, 13.8, 16.4, 14.8), st(-28, 6.8, 5, 7.8, 21.8, 13.8, 19.6, 15.2), st(-8, 6.6, 4.8, 7.6, 21.8, 13.8, 19.6, 15.2), st(2, 4.6, 3.4, 6, 17.6, 13.8, 16.4, 14.8)], bridge: true },
      { stations: [st(12, 4.4, 3.2, 5.4, 17.4, 13.8, 16, 14.8), st(18, 5.4, 4, 6.4, 19, 13.8, 17.4, 14.8), st(28, 4.6, 3.4, 5.6, 17.4, 13.8, 16, 14.8)] },
      { cx: 25.4, mirror: true, stations: [st(54, 2.4, 1.8, 1.8, -1.4, -10.4, -2.6, -9), st(66, 6.2, 4.6, 4.6, 2, -13.6, 0, -11.4), st(122, 6.4, 4.8, 4.8, 2.2, -13.8, 0, -11.6), st(136, 4.8, 3.4, 3.4, .4, -11.8, -1.2, -10)] },
      { cx: 23, mirror: true, stations: [st(-88, 2, 1.4, 1.4, 0, -9, -1, -8), st(-78, 5, 3.8, 3.8, 2.4, -12, .8, -10.2), st(-34, 5, 3.8, 3.8, 2.4, -12, .8, -10.2), st(-24, 2.2, 1.6, 1.6, .4, -9.4, -.6, -8.4)] },
      { stations: [st(-50, 5, 6.4, 3.4, -17.6, -21.6, -18.6, -20.6), st(60, 5.4, 6.8, 3.6, -17.6, -22, -18.6, -20.8)] },
    ],
    engines: [{ x: 7, y: 0, z: 134, r: 4.6 }, { x: -7, y: 0, z: 134, r: 4.6 }, { x: 7, y: -9.4, z: 134, r: 4.4 }, { x: -7, y: -9.4, z: 134, r: 4.4 }, { x: 25.4, y: -5.8, z: 136, r: 4.8 }, { x: -25.4, y: -5.8, z: 136, r: 4.8 }],
    rooms: [
      { type: 'engine', x: [5, 11], y: [2, 7], z: [61, 66] }, { type: 'reactor', x: [6, 10], y: [3, 7], z: [50, 54] },
      { type: 'magazine', x: [6, 10], y: [3, 4], z: [13, 16] }, { type: 'magazine', x: [6, 10], y: [3, 4], z: [21, 24] }, { type: 'magazine', x: [6, 10], y: [3, 4], z: [44, 47] },
      { type: 'bridge', x: [7, 9], y: [12, 12], z: [28, 32] }, { type: 'cic', x: [7, 9], y: [7, 7], z: [27, 31] },
      { type: 'sensors', x: [7, 9], y: [6, 6], z: [8, 10] },
    ],
    turrets: [{ t: 'heavy', x: 0, z: -108, side: 'top' }, { t: 'heavy', x: 0, z: -84, side: 'top' }, { t: 'heavy', x: 0, z: -62, side: 'top' }, { t: 'heavy', x: 0, z: 62, side: 'top' }, { t: 'heavy', x: 0, z: 86, side: 'top' }, { t: 'heavy', x: 0, z: -72, side: 'bottom' }, { t: 'heavy', x: 0, z: 84, side: 'bottom' },
      { t: 'rail', x: 23, z: -56, side: 'top', m: 1 }, { t: 'cannon', x: 14.6, z: -28, side: 'top', m: 1 }, { t: 'cannon', x: 14.6, z: 24, side: 'top', m: 1 }, { t: 'cannon', x: 25.4, z: 94, side: 'top', m: 1 },
      { t: 'pdc', x: 14, z: -44, side: 'top', m: 1 }, { t: 'pdc', x: 14, z: 0, side: 'top', m: 1 }, { t: 'pdc', x: 14, z: 42, side: 'top', m: 1 }, { t: 'pdc', x: 25.4, z: 76, side: 'top', m: 1 }, { t: 'pdc', x: 25.4, z: 112, side: 'top', m: 1 }, { t: 'pdc', x: 23, z: -56, side: 'bottom', m: 1 }, { t: 'pdc', x: 25.4, z: 94, side: 'bottom', m: 1 }, { t: 'pdc', x: 8, z: 8, side: 'bottom', m: 1 }, { t: 'pdc', x: 8, z: 30, side: 'top', m: 1 }],
    vls: [{ x: 0, z: 110, cols: 6, rows: 5, side: 'top' }], tubes: [{ x: 7, y: -6, z: -131, m: 1 }],
    ammo: { missile: 40, torpedo: 12 },
  },
  freighter: FREIGHTER,
};

Object.assign(CLASSES, STATIONS);

/** Selectable by the player, in menu order. CLASSES may hold more (stations, freighters). */
export const ORDER = ['corvette', 'frigate', 'destroyer', 'lancer', 'cruiser', 'carrier', 'battleship'];
export const ROOM_NAMES = {
  corridor: 'Gang', bridge: 'Brücke', cic: 'Gefechtszentrale', reactor: 'Reaktor', engine: 'Maschinenraum', magazine: 'Magazin',
  sensors: 'Sensorik', hangar: 'Hangar', crew: 'Quartier', mess: 'Messe', medbay: 'Lazarett', cargo: 'Laderaum', life: 'Lebenserhaltung', armory: 'Waffenkammer', workshop: 'Werkstatt', capacitor: 'Kondensatoren',
};
