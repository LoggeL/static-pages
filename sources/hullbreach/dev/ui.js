/** UI test page: mock battle, mock menu. window.scene(name, ship) switches, window.READY is set when the first picture stands. */
import * as UIMod from '../src/ui/index.js';
import { analyse } from '../src/ui/deckplan.js';
import { CLASSES, ORDER, ROOM_NAMES } from '../src/ship/classes.js';
import { buildClass } from '../src/ship/generate.js';
import { MAPS, MAP_ORDER } from '../src/maps.js';
import { rng } from '../src/math.js';
import battle from '../docs/design/battle.png';
import select from '../docs/design/select.png';

const app = document.getElementById('app');
const back = document.createElement('canvas'); app.append(back);
const log = window.CALLS = [];
const call = (name) => (...a) => { log.push([name, ...a]); };
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });

let kind = 'battle', ship = null, view = null, running = true;
const SHIFT = { mass: { corvette: 2900, destroyer: 14800, cruiser: 46200, carrier: 118000, battleship: 214000 } };
const ARMS = {
  corvette: [[3, 'Kanone 120 mm'], [6, 'Nahbereichsabwehr 30 mm'], [4, 'Raketensilo'], [2, 'Torpedorohr']],
  destroyer: [[3, 'Railgun'], [4, 'Kanone 120 mm'], [10, 'Nahbereichsabwehr 30 mm'], [24, 'Raketensilo'], [2, 'Torpedorohr']],
  cruiser: [[4, 'Drillingsturm 280 mm'], [2, 'Railgun'], [5, 'Kanone 120 mm'], [12, 'Nahbereichsabwehr 30 mm'], [32, 'Raketensilo'], [2, 'Torpedorohr']],
  carrier: [[1, 'Railgun'], [4, 'Kanone 120 mm'], [18, 'Nahbereichsabwehr 30 mm'], [30, 'Raketensilo']],
  battleship: [[7, 'Drillingsturm 280 mm'], [2, 'Railgun'], [6, 'Kanone 120 mm'], [18, 'Nahbereichsabwehr 30 mm'], [30, 'Raketensilo'], [2, 'Torpedorohr']],
};

const ui = window.ui = new UIMod.UI(app, {
  classes: CLASSES, order: ORDER, roomNames: ROOM_NAMES, maps: MAPS, mapOrder: MAP_ORDER,
  on: {
    selectShip(id) { log.push(['selectShip', id]); const c = buildClass(id); ui?.setShipInfo?.({ mass: SHIFT.mass[id], crew: CLASSES[id].crew, accel: CLASSES[id].accel, rooms: c.rooms.length, cells: c.type.reduce((n, t) => n + (t ? 1 : 0), 0), tris: 812000, weapons: ARMS[id], fighters: CLASSES[id].fighters || 0 }); },
    cutaway: call('cutaway'), start: call('start'), resume: call('resume'), quit: call('quit'), again: call('again'), setting: call('setting'), damageView: call('damageView'),
    room(id, action) { log.push(['room', id, action]); const r = ship.rooms.find((q) => q.id === id); r.vent = !r.vent; ship.planVersion++; },
  },
});

/** A damaged ship: a bite out of the flank, falling pressure around it, two or three burning rooms. */
function mockShip(id, wounds = 1) {
  const c = buildClass(id), [nx, ny, nz] = c.n, r = rng(9), alive = new Uint8Array(nx * ny * nz).fill(1);
  const rooms = c.rooms.map((q) => ({ id: q.id, type: q.type, name: q.name, p: q.type === 'hangar' ? 0 : 101, fire: 0, hp: 1, breach: 0, lost: false, crew: r.int(0, 5), vent: false }));
  const m = analyse(c);
  for (let w = 0; w < wounds; w++) {
    const cz = nz * (w ? 0.76 : 0.36), cy = (m.y0 + m.y1) / 2 + (w ? 0 : 0.6), cx = w ? nx * 0.2 : nx * 0.92, R = nx * (w ? 0.24 : 0.52);
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = x + nx * (y + ny * z), d = Math.hypot(x - cx, (y - cy) * 1.5, (z - cz) * 0.85) + r.range(-0.8, 0.8);
      if (d < R) alive[i] = 0;
      const q = c.room[i];
      if (q < 0) continue;
      const room = rooms[q];
      if (d < R) { room.breach += 2.2; room.p = 0; room.hp = Math.min(room.hp, 0.3); room.crew = 0; } else if (d < R + 1.6) room.p = Math.min(room.p, r.range(2, 18)); else if (d < R + 3) room.p = Math.min(room.p, r.range(25, 75)); else if (d < R + 4.6) room.p = Math.min(room.p, r.range(81, 94));
    }
  }
  const lit = rooms.filter((q) => q.p > 20 && q.type !== 'corridor');
  for (const k of [0.2, 0.5, 0.83]) { const q = lit[Math.floor(lit.length * k)]; if (q && wounds) { q.fire = 0.25 + k * 0.6; q.p = Math.min(q.p, 88); q.hp = 0.7; } }
  if (wounds) lit[Math.floor(lit.length * 0.83)].vent = true;
  return {
    name: CLASSES[id].name, kind: CLASSES[id].kind, classId: id, hull: 0.72, air: 0.64, crew: Math.round(CLASSES[id].crew * 0.91), crewMax: CLASSES[id].crew, power: 0.88, speed: 184, throttle: 0.6, assist: true,
    heading: 72, engines: 0.75, reactor: 0.93, countdown: null, breaches: 7, fires: 3, repairing: 2, plan: { n: c.n, room: c.room, type: c.type }, alive, planVersion: 1, rooms,
  };
}

const NAMES = ['Woronesch', 'Kaltenberg', 'Tigris', 'Obsidian', 'Aurora', 'Sturmvogel'];
function mockView(mode, id) {
  ship = mockShip(id); const W = innerWidth, H = innerHeight, fly = CLASSES[id].fighters;
  const contacts = [
    { id: 1, kind: 'capital', side: 1, name: 'Woronesch', targeted: true, rel: [900, 420, -2900], sx: 0.7, sy: 0.27 },
    { id: 2, kind: 'capital', side: 1, name: 'Obsidian', rel: [2600, -300, -3600], sx: 0.865, sy: 0.42 },
    { id: 3, kind: 'capital', side: 1, name: 'Tigris', rel: [-4200, 700, 1200], off: [-0.6, 0.1] },
    { id: 4, kind: 'capital', side: 0, name: 'Aurora', rel: [-700, 60, -900], sx: 0.36, sy: 0.33 },
    { id: 5, kind: 'capital', side: 0, name: 'Sturmvogel', rel: [900, -80, 700], off: [0.7, 0.3] },
    { id: 20, kind: 'torpedo', side: 1, name: '', rel: [600, 100, -1500], sx: 0.6, sy: 0.52 },
    { id: 21, kind: 'missile', side: 1, name: '', rel: [700, 300, -2100], sx: 0.64, sy: 0.45 },
    { id: 22, kind: 'missile', side: 1, name: '', rel: [-1500, 300, 900], off: [-0.5, -0.6] },
    { id: 23, kind: 'missile', side: 0, name: '', rel: [300, 100, -900], sx: 0.56, sy: 0.41 },
  ];
  for (let i = 0; i < 9; i++) contacts.push({ id: 40 + i, kind: 'fighter', side: i % 3 === 0 ? 0 : 1, name: 'Jäger', rel: [300 + i * 130, 200 - i * 60, -1500 - i * 190], sx: 0.47 + (i % 4) * 0.055, sy: 0.24 + ((i * 7) % 5) * 0.045 });
  view = {
    mode, time: 0, width: W, height: H, fps: 60, ship,
    weapons: [
      { key: '1', name: 'Drillingstürme 280 mm', selected: mode === 'ship', ammo: 18, ammoMax: 27, ready: 0.4, count: 4, alive: 3, auto: false },
      { key: '2', name: 'Railguns', selected: false, ammo: 96, ammoMax: 120, ready: 1, count: 2, alive: 2, auto: false },
      { key: '3', name: 'Kanonen 120 mm', selected: false, ammo: 0, ammoMax: 400, ready: 1, count: 5, alive: 4, auto: false },
      { key: '4', name: 'Nahbereichsabwehr', selected: false, ammo: 3420, ammoMax: 4000, ready: 1, count: 12, alive: 9, auto: true },
      { key: 'G', name: 'Raketen', selected: false, ammo: 10, ammoMax: 48, ready: 0.7, count: 1, alive: 1, auto: false },
      { key: 'H', name: 'Torpedos', selected: false, ammo: 4, ammoMax: 10, ready: 1, count: 2, alive: 0, auto: false },
    ],
    wing: fly ? { stock: 2, out: 4, order: 'attack', orderName: 'Ziel angreifen' } : null,
    target: { name: 'Woronesch', kind: 'Träger', side: 1, dist: 3060, closing: 78, hull: 0.31, air: 0.22, status: 'Rumpf gebrochen', x: 0, y: 0, r: 74, onScreen: true, lead: { x: 0, y: 0, visible: true }, lock: 0.64 },
    contacts, reticle: { x: W / 2, y: H / 2, blocked: false, inRange: true, spread: 0.018 },
    fleet: { friends: 5, friendsMax: 6, foes: 3, foesMax: 6, kills: 2 }, walk: null, craft: null,
  };
  if (mode === 'fighter') {
    view.craft = { name: 'Abfangjäger', hull: 0.83, speed: 312, throttle: 0.8 }; view.reticle.spread = 0.012; view.reticle.inRange = false; view.target.lock = 1;
    view.weapons = [{ key: '1', name: 'Bordkanone', selected: true, ammo: 640, ammoMax: 900, ready: 1, count: 1, alive: 1, auto: false }, { key: 'G', name: 'Raketen', selected: false, ammo: 2, ammoMax: 4, ready: 1, count: 1, alive: 1, auto: false }];
  }
  if (mode === 'walk') { const r = ship.rooms.find((q) => q.type === 'cic') || ship.rooms[3]; view.walk = { room: r.name, roomId: r.id, deck: 4, pressure: 38, oxygen: 0.46, prompt: 'E öffnet die Tür' }; }
  if (mode === 'spectate') { view.target = null; ship.hull = 0; }
}

function step(dt) {
  if (!view) return;
  const W = innerWidth, H = innerHeight, t = view.time += dt;
  view.width = W; view.height = H; view.reticle.x = W / 2; view.reticle.y = H / 2;
  for (const c of view.contacts) {
    c.dist = Math.hypot(...c.rel) - (c.kind === 'missile' || c.kind === 'torpedo' ? (t * 60) % 500 : 0);
    if (c.off) { c.onScreen = false; c.x = W / 2 + c.off[0] * W * 2; c.y = H / 2 + c.off[1] * H * 2; } else { c.onScreen = true; c.x = (c.sx + Math.sin(t * 0.7 + c.id) * 0.004) * W; c.y = (c.sy + Math.cos(t * 0.5 + c.id) * 0.004) * H; }
  }
  const g = view.target, a = view.contacts[0];
  if (g) { g.x = a.x; g.y = a.y; g.dist = a.dist; g.r = 0.082 * H; g.lead.x = a.x - W * 0.055; g.lead.y = a.y + H * 0.02; }
  ship.heading = 72 + Math.sin(t * 0.3) * 6;
}

function shipShape(id, cut) {
  const c = back.getContext('2d'), W = back.width = innerWidth, H = back.height = innerHeight; c.fillStyle = '#06080b'; c.fillRect(0, 0, W, H);
  const i = pics.select, s = Math.max(W / i.width, H / i.height), w = i.width * s, x = (W - w) / 2, y = (H - i.height * s) / 2;
  c.drawImage(i, x, y, w, i.height * s);
  c.fillStyle = '#090b0e';
  // The reference has its own lettering baked in: cover it.
  for (const [a, b, d, e] of [[0, 0, 640, 60], [0, 60, 345, 310], [1290, 0, 1672, 270], [860, 110, 945, 150], [895, 215, 1010, 245], [1098, 260, 1262, 290], [1385, 290, 1500, 316], [55, 770, 145, 800], [300, 790, 398, 822], [700, 775, 805, 806], [820, 735, 960, 766], [950, 718, 1065, 748], [430, 355, 540, 382], [630, 345, 690, 370], [0, 840, 1672, 941]]) c.fillRect(x + a * s, y + b * s, (d - a) * s, (e - b) * s);
  labelMap = (px, py) => [x + px * s, y + py * s]; return cut + id;
}
let labelMap = (x, y) => [x, y];
const ANCHORS = [['bridge', 'Brücke', 810, 185], ['cic', 'Gefechtszentrale', 833, 296], ['h', 'Hangar', 1027, 428], ['deck', 'Flugdeck', 1360, 348], ['crew', 'Quartier', 479, 418], ['crew2', 'Quartier', 411, 405], ['mess', 'Messe', 640, 404], ['eng', 'Maschinenraum', 190, 673], ['rea', 'Reaktor', 436, 680], ['mag', 'Magazin', 659, 664], ['cor', 'Gang', 759, 593], ['life', 'Lebenserhaltung', 906, 626], ['med', 'Lazarett', 735, 520], ['work', 'Werkstatt', 1100, 600], ['cargo', 'Laderaum', 1290, 560]];

const pics = {};
function backdrop(crop) {
  const c = back.getContext('2d'), W = back.width = innerWidth, H = back.height = innerHeight, i = pics.battle;
  const [x, y, w, h] = crop, s = Math.max(W / w, H / h); c.drawImage(i, x, y, w, h, (W - w * s) / 2, (H - h * s) / 2, w * s, h * s);
  if (kind === 'bright') { c.fillStyle = 'rgba(255,240,215,.72)'; c.fillRect(0, 0, W, H); }
}

const SCENES = {
  menu() { kind = 'menu'; view = null; shipShape('carrier', 0.5); ui.showMenu(); const s = document.querySelectorAll('.hb-ships button'); s[ORDER.indexOf(arg || 'carrier')].click(); },
  settings() { SCENES.menu(); document.querySelectorAll('.hb-menu-head button')[0].click(); },
  controls() { SCENES.menu(); document.querySelectorAll('.hb-menu-head button')[1].click(); },
  loading() { view = null; ui.choice.ship = arg || 'cruiser'; ui.showLoading(0.62, 'Rumpfplatten und Räume werden gebaut'); },
  battle(mode = 'ship') {
    kind = kind === 'bright' ? kind : 'battle'; backdrop([560, 235, 1010, 545]); mockView(mode, arg || 'cruiser'); ui.showMenu(); ui.showBattle(); step(0.016); ui.update(view, 0.016);
    ui.message('Aurora meldet schwere Treffer', 'info'); ui.message('Brand im Magazin auf Deck 6', 'warn'); ui.message('Werkstatt hat Druck verloren', 'crit'); ui.message('Woronesch bricht auseinander', 'good'); ui.message('Leck abgedichtet', 'info');
  },
  bright() { kind = 'bright'; SCENES.battle(); kind = 'battle'; },
  fighter() { SCENES.battle('fighter'); }, walk() { SCENES.battle('walk'); }, spectate() { SCENES.battle('spectate'); },
  notarget() { SCENES.battle(); view.target = null; view.contacts[0].targeted = false; view.reticle.inRange = false; },
  friend() { SCENES.battle(); Object.assign(view.target, { side: 0, name: 'Aurora', kind: 'Zerstörer', status: 'Einsatzbereit', hull: 0.9, air: 0.97, closing: -12, lock: 0 }); view.contacts[0].side = 0; view.contacts[0].name = 'Aurora'; view.contacts[3].name = 'Kaltenberg'; view.target.lead.visible = false; },
  blocked() { SCENES.battle(); view.reticle.blocked = true; },
  critical() { SCENES.battle(); Object.assign(ship, { countdown: 23, hull: 0.18, air: 0.21, power: 0.12, crew: 84, assist: false, throttle: -0.4 }); ui.damageFrom(0.7, 0.9); ui.damageFrom(-1.9, 0.4); freezeHits = true; },
  damage() { SCENES.battle(); ui.toggleDamage(true); },
  pause() { SCENES.battle(); ui.showPause(); },
  end() { SCENES.battle(); ui.showEnd({ won: true, time: 754, kills: 4, losses: 1, hits: 312, shots: 1240, crewLost: 26, breaches: 7, damage: 184, ship: ship.name }); view = null; },
  lost() { SCENES.battle(); ship.hull = 0; ui.showEnd({ won: false, time: 431, kills: 1, losses: 5, hits: 80, shots: 640, crewLost: 290, breaches: 22, damage: 1312, ship: ship.name }); view = null; },
};
let arg = null, freezeHits = false;
window.scene = (name, id = null) => { arg = id; freezeHits = false; SCENES[name](); };
window.pauseMock = (on) => { running = !on; };
window.view = () => view;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (running) {
    if (view) { step(dt); if (freezeHits) for (const q of ui.markers.hits) if (q.t > 0) q.t = 1.2; const t0 = performance.now(); ui.update(view, dt); window.COST = (window.COST ?? 0) * 0.95 + (performance.now() - t0) * 0.05; } else if (ui.screen === 'menu') ui.setLabels(ANCHORS.map(([id, text, x, y]) => { const [a, b] = labelMap(x, y); return { id, text, x: a, y: b, visible: true }; }));
  }
  requestAnimationFrame(frame);
}
Promise.all([load(battle), load(select)]).then(([a, b]) => { pics.battle = a; pics.select = b; window.scene('menu'); requestAnimationFrame(frame); window.READY = true; });
