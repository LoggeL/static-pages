// S07 · Testlauf – Simulation einer erfundenen Schulklasse im Saal (ohne Zahlen als Ergebnis).
// Weltkoordinaten in Metern: Saal 16 × 10, Boden y = 0, x nach rechts, z zum Publikum.
// Wird vom WebGL-Renderer und vom 2D-Fallback gleichermaßen benutzt.

export const HALL = { w: 16, d: 10 };
export const DOOR = { x: -7.7, z: 3.3 };
export const EXIT = { x: 7.7, z: 3.3 };

// Stationen: Vitrinen v0–v4, Rätselkiste, Bank, Platz der Aufsicht
export const ST = {
  v0: { x: 0, z: -0.9, w: 2.2, d: 1.2, big: true },
  v1: { x: -4.9, z: -2.7, w: 1.1, d: 0.8 },
  v2: { x: 3.2, z: -3.0, w: 1.1, d: 0.8 },
  v3: { x: -4.3, z: 1.5, w: 1.1, d: 0.8 },
  v4: { x: 3.7, z: 1.4, w: 1.1, d: 0.8 },
  crate: { x: -0.9, z: 3.0, w: 0.9, d: 0.7 },
  bench: { x: 2.0, z: 3.9, w: 1.9, d: 0.5 },
  aufsicht: { x: 6.6, z: -2.5, w: 0.8, d: 0.8 },
};
export const VITRINES = ['v0', 'v1', 'v2', 'v3', 'v4'];

export const PROTOS = {
  lampe: 'Taschenlampen-Tour',
  raetsel: 'Rätselkiste',
  kurator: 'Klasse kuratiert',
};

// ---------- Zufall (deterministisch) ----------
export function rng(seed = 7) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const L = (to, dwell = 0, o = {}) => ({ to, dwell, ...o });
const G = 5; // Gruppen
const M = 4; // je vier Jugendliche

// ---------- Szenarien ----------
// Jedes Szenario: pre (Vorlauf in s), plan(g, m) → Wege, Gruppen-Tempo, Requisiten, Markierungen.
// tags: { k: 'ok' | 'bad' | 'aufsicht' | 'voice', text, at: Stationsschlüssel | {x,z}, y }
const SCEN = {
  'lampe:base': {
    plan: (g) =>
      [
        [L('v3', 0.9), L('v0', 4.6, { ring: true }), L('exit')],
        [L('v0', 5.0, { ring: true }), L('v4', 0.6), L('exit')],
        [L('v1', 0.8), L('v0', 4.2, { ring: true }), L('exit')],
        [L('v0', 4.8, { ring: true }), L('exit')],
        [L('v3', 0.6), L('v0', 4.2, { ring: true }), L('exit')],
      ][g],
    torches: true,
    hot: { at: 'v0', r: 2.3 },
    tags: [
      { k: 'ok', text: 'bleiben stehen', at: 'v3', y: 2.1 },
      { k: 'bad', text: 'Gedränge', at: 'v0', y: 2.3 },
      { k: 'voice', text: '„Das Glas!“', at: 'aufsicht', y: 2.0 },
    ],
  },
  'lampe:route': {
    pre: 2.8,
    aufsichtView: true,
    plan: (g) =>
      [
        [L('v3', 2.6), L('v1', 2.0), L('exit')],
        [L('v1', 2.6), L('v0', 2.0), L('exit')],
        [L('v0', 2.6), L('v2', 2.0), L('exit')],
        [L('v2', 2.8), L('v4', 2.0), L('exit')],
        [L('v4', 2.6), L('v0', 1.6), L('exit')],
      ][g],
    torches: true,
    dots: ['v0', 'v4', 'v3', 'v1', 'v2'],
    tags: [{ k: 'aufsicht', text: 'Idee der Aufsicht', at: 'aufsicht', y: 2.1 }],
  },
  'lampe:band': {
    pre: 1.2,
    band: true,
    plan: (g) =>
      [
        [L('v3', 1.4), L('v0', 4.4, { ring: true, ringR: 0.85 }), L('exit')],
        [L('v0', 4.8, { ring: true, ringR: 0.85 }), L('v4', 1.2), L('exit')],
        [L('v1', 1.4), L('v0', 4.0, { ring: true, ringR: 0.85 }), L('exit')],
        [L('v0', 4.6, { ring: true, ringR: 0.85 }), L('exit')],
        [L('v3', 1.0), L('v0', 4.0, { ring: true, ringR: 0.85 }), L('exit')],
      ][g],
    torches: true,
    hot: { at: 'v0', r: 3.0 },
    tags: [{ k: 'bad', text: 'Gedränge', at: 'v0', y: 2.3 }],
  },

  'raetsel:base': {
    crate: true,
    plan: (g) =>
      [
        [L('v3', 0.5), L('v1', 0.5), L('crate', 1.0, { crack: true }), L('exit')],
        [L('v1', 1.8), L('v0', 1.4), L('crate', 0.6), L('exit')],
        [L('v3', 1.7), L('v0', 1.2), L('crate', 0.6), L('exit')],
        [L('v0', 1.8), L('crate', 0.6), L('exit')],
        [L('v4', 1.6), L('crate', 0.6), L('exit')],
      ][g],
    fast: 0,
    hot: { at: 'exit', r: 1.4 },
    tags: [
      { k: 'ok', text: 'suchen gezielt', at: 'v1', y: 2.1 },
      { k: 'bad', text: 'früh weg', at: { x: 6.9, z: 3.3 }, y: 1.8 },
    ],
  },
  'raetsel:frage': {
    pre: 2.6,
    aufsichtView: true,
    crate: true,
    question: true,
    plan: (g) =>
      [
        [L('v3', 0.5), L('v1', 0.5), L('crate', 1.0, { crack: true }), L('aufsicht', 2.8, { speed: 2.4 }), L('v2', 2.2, { speed: 1.9 }), L('exit', 0, { speed: 1.9 })],
        [L('v1', 1.8), L('v0', 1.4), L('crate', 0.6), L('aufsicht', 1.6), L('v4', 1.4), L('exit')],
        [L('v3', 1.6), L('v0', 1.2), L('crate', 0.6), L('aufsicht', 1.4), L('v2', 1.2), L('exit')],
        [L('v0', 1.6), L('v4', 1.2), L('crate', 0.6), L('aufsicht', 1.4), L('exit')],
        [L('v4', 1.4), L('v1', 1.4), L('crate', 0.6), L('aufsicht', 1.2), L('exit')],
      ][g],
    fast: 0,
    tags: [{ k: 'aufsicht', text: 'Idee der Aufsicht', at: 'aufsicht', y: 2.1 }],
  },
  'raetsel:zeit': {
    pre: 1.2,
    crate: true,
    lock: true,
    plan: (g) =>
      [
        [L('v3', 0.5), L('v1', 0.5), L('crate', 7.6, { crack: true, fidget: true }), L('exit')],
        [L('v1', 1.8), L('v0', 1.6), L('crate', 2.4, { fidget: true }), L('exit')],
        [L('v3', 1.6), L('v2', 1.4), L('crate', 1.6), L('exit')],
        [L('v0', 1.6), L('v4', 1.4), L('crate', 1.4), L('exit')],
        [L('v4', 1.6), L('v2', 1.2), L('crate', 1.2), L('exit')],
      ][g],
    fast: 0,
    hot: { at: 'crate', r: 1.7 },
    tags: [{ k: 'bad', text: 'Langeweile', at: 'crate', y: 1.7 }],
  },

  'kurator:base': {
    cards: true,
    plan: (g, m, r) => {
      const st = ['v3', 'v1', 'v0', 'v2', 'v4'][g];
      const writer = (g === 1 && (m === 0 || m === 2)) || (g === 3 && m === 1) || (g === 4 && m === 0);
      if (writer) return [L(st, 7.2, { write: 1 }), L('exit')];
      const away = m % 2 ? L('bench', 3.4 + r() * 1.6, { fidget: true }) : L({ x: -6.9 + r() * 0.6, z: -4.2 + r() * 0.4 }, 2.6 + r() * 1.4, { fidget: true });
      return [L(st, 0.5), away, L('exit')];
    },
    hot: { at: 'bench', r: 1.8 },
    tags: [
      { k: 'ok', text: 'Schilder entstehen', at: 'v1', y: 2.1 },
      { k: 'bad', text: 'nichts geschrieben', at: 'bench', y: 1.5 },
    ],
  },
  'kurator:geschichte': {
    pre: 2.4,
    aufsichtView: true,
    cards: true,
    plan: (g, m) => {
      const p = g * 2 + (m >> 1);
      const st = VITRINES[p % 5];
      const k = g * M + m;
      const a = Math.PI * (0.5 + (k % 10) / 9 * 0.62);
      return [
        L('aufsicht', Math.max(1.1, 4.3 - g * 0.8), { a, ringR: k < 10 ? 0.4 : 1.0 }),
        L(st, 3.6, { write: 1, a: Math.PI * 0.5 + (p < 5 ? -0.55 : 0.55) + (m % 2 ? 0.32 : -0.32), single: true }),
        L('exit'),
      ];
    },
    tags: [{ k: 'aufsicht', text: 'Idee der Aufsicht', at: 'aufsicht', y: 2.1 }],
  },
  'kurator:pflicht': {
    pre: 1.0,
    cards: true,
    plan: (g) => {
      const order = ['v3', 'v1', 'v0', 'v2', 'v4'];
      const legs = [];
      for (let i = 0; i < 5; i++) legs.push(L(order[(g + i) % 5], 0.45, { write: 0.22 }));
      legs.push(L('exit'));
      return legs;
    },
    speed: 2.5,
    hot: { at: 'v0', r: 2.2 },
    tags: [{ k: 'bad', text: 'im Vorbeigehen', at: 'v0', y: 2.3 }],
  },
};

export const FIXES = {
  lampe: [
    { key: 'route', mark: 'A', label: 'Aufsicht setzt Lichtpunkte', aufsicht: true },
    { key: 'band', mark: 'B', label: 'Absperrband ums Glas', aufsicht: false },
  ],
  raetsel: [
    { key: 'frage', mark: 'A', label: 'Kiste schickt zur Aufsicht', aufsicht: true },
    { key: 'zeit', mark: 'B', label: 'Kiste mit Zeitschloss', aufsicht: false },
  ],
  kurator: [
    { key: 'geschichte', mark: 'A', label: 'Paare + Geschichte der Aufsicht', aufsicht: true },
    { key: 'pflicht', mark: 'B', label: 'Schreibpflicht für alle', aufsicht: false },
  ],
};

// Sichtbare Zeilen (wenige Wörter), Fehlschlag und Ergebnis qualitativ – keine Zahlen.
export const LINES = {
  fail: {
    lampe: 'Alle drängen sich an <em>dieselbe</em> Vitrine.',
    raetsel: 'Die Schnellsten knacken den Code – und <em>gehen</em>.',
    kurator: 'Manche schreiben viel. <em>Andere</em> gar nichts.',
  },
  done: {
    'lampe:route': 'Jede Gruppe hat <em>ihr</em> Licht.',
    'lampe:band': 'Glas sicher. Das Gedränge <em>bleibt</em>.',
    'raetsel:frage': 'Die Schnellen <em>bleiben</em> – für eine Geschichte.',
    'raetsel:zeit': 'Alle bleiben. Die Schnellen <em>warten</em> nur.',
    'kurator:geschichte': 'Jedes Paar <em>schreibt</em> – nach ihrer Geschichte.',
    'kurator:pflicht': 'Alle schreiben – aber nur das <em>Nötigste</em>.',
  },
  // für Screenreader (ausführlicher)
  sr: {
    'lampe:base': 'Fehlschlag: Die Gruppen bleiben stehen, drängen sich aber alle an der großen Vitrine. Die Aufsicht sorgt sich ums Glas.',
    'raetsel:base': 'Fehlschlag: Die Gruppen suchen gezielt, aber die schnellste Gruppe knackt den Code früh und verlässt den Saal; die anderen folgen.',
    'kurator:base': 'Fehlschlag: Einige schreiben lange an ihren Schildern, andere schreiben gar nichts und sitzen auf der Bank.',
    'lampe:route': 'Nach der Nachbesserung verteilen sich die Gruppen über alle Vitrinen, jede folgt ihrem Lichtpunkt.',
    'lampe:band': 'Nach der Nachbesserung ist das Glas geschützt, aber alle drängen sich weiter an derselben Stelle.',
    'raetsel:frage': 'Nach der Nachbesserung geht die schnelle Gruppe zur Aufsicht, hört eine Geschichte und bleibt im Saal.',
    'raetsel:zeit': 'Nach der Nachbesserung bleiben alle, aber die schnelle Gruppe wartet gelangweilt an der Kiste.',
    'kurator:geschichte': 'Nach der Nachbesserung sammeln sich alle bei der Aufsicht, dann schreibt jedes Paar an seiner Vitrine.',
    'kurator:pflicht': 'Nach der Nachbesserung schreiben alle, aber nur kurz im Vorbeigehen.',
  },
};

export function scenario(proto, fix = 'base') {
  const key = `${proto}:${fix}`;
  const sc = SCEN[key] || SCEN['lampe:base'];
  return { key, proto, fix, pre: 0, speed: 1.95, ...sc };
}

// ---------- Geometrie-Helfer ----------
export function standRadius(stKey, ringR = 0) {
  const s = ST[stKey];
  if (stKey === 'aufsicht') return [1.15 + ringR, 1.15 + ringR];
  return [s.w / 2 + 0.42 + ringR, s.d / 2 + 0.42 + ringR];
}

function obstacles(sc) {
  const list = ['v0', 'v1', 'v2', 'v3', 'v4', 'bench', 'aufsicht'];
  if (sc.crate) list.push('crate');
  const obs = list.map((k) => {
    const s = ST[k];
    const pad = k === 'aufsicht' ? 0.55 : 0.2;
    return { x: s.x, z: s.z, rx: s.w / 2 + pad, rz: s.d / 2 + pad };
  });
  if (sc.band) obs.push({ x: ST.v0.x, z: ST.v0.z, rx: ST.v0.w / 2 + 1.0, rz: ST.v0.d / 2 + 1.0 });
  return obs;
}

// ---------- Heatmap (Bewegungsspuren) ----------
export class Heat {
  constructor(res = 44) {
    this.res = res;
    this.W = HALL.w * res;
    this.H = HALL.d * res;
    const mk = () => {
      const c = document.createElement('canvas');
      c.width = this.W;
      c.height = this.H;
      return c;
    };
    // CPU-Canvas: Upload als WebGL-Textur ohne GPU-Rücklesen (kein ReadPixels-Stau)
    const o2d = { willReadFrequently: true };
    this.cur = mk();
    this.old = mk();
    this.tmp = mk();
    this.out = mk();
    this.cc = this.cur.getContext('2d', o2d);
    this.oc = this.old.getContext('2d', o2d);
    this.tc = this.tmp.getContext('2d', o2d);
    this.xc = this.out.getContext('2d', o2d);
    this.hasOld = false;
    this.oldAlpha = 1;
    const st = document.createElement('canvas');
    st.width = st.height = 64;
    const g = st.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    this.stampImg = st;
    this.clear(true);
  }
  clear(all = false) {
    for (const [c, keep] of [
      [this.cc, false],
      [this.oc, !all],
    ]) {
      if (keep) continue;
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.fillStyle = '#000';
      c.fillRect(0, 0, this.W, this.H);
    }
    if (all) this.hasOld = false;
    this.dirty = true;
  }
  stamp(x, z, r, a) {
    const px = (x + HALL.w / 2) * this.res;
    const pz = (z + HALL.d / 2) * this.res;
    const rp = r * this.res;
    const c = this.cc;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, a);
    c.drawImage(this.stampImg, px - rp, pz - rp, rp * 2, rp * 2);
    this.dirty = true;
  }
  /** aktueller Lauf wird „vorher“ (blaugrau), neuer Lauf beginnt leer */
  commit() {
    this.oc.globalCompositeOperation = 'source-over';
    this.oc.globalAlpha = 1;
    this.oc.drawImage(this.cur, 0, 0);
    this.hasOld = true;
    this.clear(false);
  }
  compose() {
    const { xc, tc, W, H } = this;
    xc.globalCompositeOperation = 'source-over';
    xc.globalAlpha = 1;
    xc.fillStyle = '#000';
    xc.fillRect(0, 0, W, H);
    const tint = (src, color, alpha) => {
      tc.globalCompositeOperation = 'source-over';
      tc.globalAlpha = 1;
      tc.drawImage(src, 0, 0);
      tc.globalCompositeOperation = 'multiply';
      tc.fillStyle = color;
      tc.fillRect(0, 0, W, H);
      xc.globalCompositeOperation = 'lighter';
      xc.globalAlpha = alpha;
      xc.drawImage(this.tmp, 0, 0);
    };
    if (this.hasOld) tint(this.old, '#7d8fb8', 0.62 * this.oldAlpha);
    tint(this.cur, '#ffe15a', 1);
    // heller Kern dort, wo es sich staut
    xc.globalCompositeOperation = 'lighter';
    xc.globalAlpha = 0.16;
    xc.drawImage(this.cur, 0, 0);
    xc.globalAlpha = 1;
    xc.globalCompositeOperation = 'source-over';
    this.dirty = false;
  }
}

// ---------- Simulation ----------
export class Sim {
  constructor(sc, heat, seed = 11) {
    this.sc = sc;
    this.heat = heat;
    this.r = rng(seed + sc.key.length * 31);
    this.t = -(sc.pre || 0);
    this.obs = obstacles(sc);
    this.flags = { crack: false };
    this.aufsicht = 0;
    this.cards = Object.fromEntries(VITRINES.map((k) => [k, 0]));
    this.agents = [];
    this.over = false;
    for (let g = 0; g < G; g++) {
      for (let m = 0; m < M; m++) {
        const legs = sc.plan(g, m, this.r);
        const speed = (sc.fast === g ? 3.3 : sc.speed) * (0.92 + this.r() * 0.16);
        this.agents.push({
          g,
          m,
          legs,
          li: 0,
          x: DOOR.x,
          z: DOOR.z + (m - 1.5) * 0.25,
          vx: 0,
          vz: 0,
          hx: 1,
          hz: 0,
          t0: g * 0.95 + m * 0.24 + this.r() * 0.18,
          state: 'wait',
          dwell: 0,
          a: 0,
          seed: this.r() * 100,
          speed,
          slot: null,
          lead: m === 0,
        });
      }
    }
  }

  slotFor(ag, leg) {
    if (leg.to === 'exit') return { x: EXIT.x + 0.4, z: EXIT.z + (ag.m - 1.5) * 0.3, cx: EXIT.x, cz: EXIT.z };
    if (typeof leg.to === 'object') return { x: leg.to.x + (ag.m - 1.5) * 0.35, z: leg.to.z + (ag.m % 2) * 0.3, cx: leg.to.x, cz: leg.to.z };
    const s = ST[leg.to];
    const [rx, rz] = standRadius(leg.to, leg.ringR || 0);
    let a;
    if (leg.a != null) a = leg.a;
    else if (leg.ring) a = (ag.g / G) * Math.PI * 2 + 0.35 + (ag.m - 1.5) * 0.3;
    else if (leg.to === 'aufsicht') a = Math.PI * 0.62 + (ag.g - 2) * 0.22 + (ag.m - 1.5) * 0.16;
    else if (leg.to === 'bench') a = (ag.m % 2 ? Math.PI * 0.5 : -Math.PI * 0.5) + (ag.g - 2) * 0.28;
    else a = Math.PI * 0.5 + ((ag.g % 3) - 1) * 0.55 + (ag.m - 1.5) * 0.42;
    // Kreis um die Aufsicht zeigt zum Saal
    if (leg.to === 'aufsicht' && leg.a == null) a = Math.PI * 0.5 + Math.abs(a - Math.PI * 0.5) * 1.0;
    return { x: s.x + Math.cos(a) * rx, z: s.z + Math.sin(a) * rz, cx: s.x, cz: s.z };
  }

  step(dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 50)));
    const h = dt / n;
    for (let i = 0; i < n; i++) this._step(h);
  }

  _step(dt) {
    const sc = this.sc;
    this.t += dt;
    const t = this.t;
    let alive = 0;
    let nearAufsicht = 0;
    for (const ag of this.agents) {
      if (ag.state === 'gone') {
        ag.a = Math.max(0, ag.a - dt * 2.5);
        if (ag.a > 0) alive++;
        continue;
      }
      alive++;
      if (ag.state === 'wait') {
        if (t >= ag.t0) {
          ag.state = 'walk';
          ag.slot = this.slotFor(ag, ag.legs[0]);
        } else continue;
      }
      ag.a = Math.min(1, ag.a + dt * 2.2);
      const leg = ag.legs[ag.li];
      const slot = ag.slot;
      if (ag.state === 'walk') {
        const dx = slot.x - ag.x;
        const dz = slot.z - ag.z;
        const d = Math.hypot(dx, dz) || 1e-6;
        const sp = (leg.speed || ag.speed) * Math.min(1, 0.35 + d / 0.9);
        const wob = Math.sin(t * 2.6 + ag.seed) * 0.22;
        const ux = dx / d;
        const uz = dz / d;
        const tx = (ux - uz * wob) * sp;
        const tz = (uz + ux * wob) * sp;
        const k = 1 - Math.exp(-5 * dt);
        ag.vx += (tx - ag.vx) * k;
        ag.vz += (tz - ag.vz) * k;
        ag.x += ag.vx * dt;
        ag.z += ag.vz * dt;
        const hk = 1 - Math.exp(-6 * dt);
        ag.hx += (ux - ag.hx) * hk;
        ag.hz += (uz - ag.hz) * hk;
        if (leg.to === 'exit' && ag.x > EXIT.x - 0.05) {
          ag.state = 'gone';
          continue;
        }
        if (d < 0.16) {
          ag.state = 'dwell';
          ag.dwell = leg.dwell;
        }
      } else if (ag.state === 'dwell') {
        const fid = leg.fidget ? 0.32 : 0.07;
        const jx = slot.x + Math.sin(t * (leg.fidget ? 1.7 : 0.7) + ag.seed) * fid;
        const jz = slot.z + Math.cos(t * (leg.fidget ? 1.3 : 0.6) + ag.seed * 1.3) * fid * 0.7;
        const k = 1 - Math.exp(-3 * dt);
        ag.x += (jx - ag.x) * k;
        ag.z += (jz - ag.z) * k;
        ag.vx *= 0.9;
        ag.vz *= 0.9;
        const cx = slot.cx - ag.x;
        const cz = slot.cz - ag.z;
        const cl = Math.hypot(cx, cz) || 1;
        const hk = 1 - Math.exp(-5 * dt);
        ag.hx += (cx / cl - ag.hx) * hk;
        ag.hz += (cz / cl - ag.hz) * hk;
        if (leg.write && VITRINES.includes(leg.to)) this.cards[leg.to] = Math.min(1, this.cards[leg.to] + dt * 0.2 * leg.write);
        if (leg.to === 'aufsicht') nearAufsicht++;
        ag.dwell -= dt;
        if (ag.dwell <= 0) {
          if (leg.crack) this.flags.crack = true;
          ag.li++;
          if (ag.li >= ag.legs.length) {
            ag.state = 'gone';
            continue;
          }
          ag.state = 'walk';
          ag.slot = this.slotFor(ag, ag.legs[ag.li]);
        }
      }
    }

    // Abstand halten + Hindernisse + Wände
    const act = this.agents.filter((a) => a.state === 'walk' || a.state === 'dwell');
    for (let i = 0; i < act.length; i++) {
      const a = act[i];
      for (let j = i + 1; j < act.length; j++) {
        const b = act[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        const R = 0.44;
        if (d2 < R * R && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = (R - d) * 0.5;
          const ux = dx / d;
          const uz = dz / d;
          a.x -= ux * push;
          a.z -= uz * push;
          b.x += ux * push;
          b.z += uz * push;
        }
      }
    }
    for (const a of act) {
      for (const o of this.obs) {
        const nx = (a.x - o.x) / o.rx;
        const nz = (a.z - o.z) / o.rz;
        const q = Math.hypot(nx, nz);
        if (q < 1 && q > 1e-6) {
          // hinausschieben, mit leichter Tangente (umrunden statt festkleben)
          const ex = o.x + (nx / q) * o.rx;
          const ez = o.z + (nz / q) * o.rz;
          a.x += (ex - a.x) * 0.6 + (-nz / q) * 0.02;
          a.z += (ez - a.z) * 0.6 + (nx / q) * 0.02;
        }
      }
      const inDoor = Math.abs(a.z - DOOR.z) < 0.9;
      const lim = HALL.w / 2 - 0.25;
      if (!inDoor) a.x = Math.max(-lim, Math.min(lim, a.x));
      a.z = Math.max(-HALL.d / 2 + 0.3, Math.min(HALL.d / 2 - 0.3, a.z));
      // Spuren
      if (this.heat && a.a > 0.2) {
        const dw = a.state === 'dwell';
        this.heat.stamp(a.x, a.z, dw ? 0.55 : 0.3, dt * (dw ? 0.2 : 0.38) * a.a);
      }
    }

    // Aufsicht: wird hell, wenn Menschen bei ihr stehen (oder im Vorlauf ihrer Idee)
    this.aufsicht = Math.min(1, nearAufsicht / 3) * 0.85 + (t < 0 && sc.aufsichtView ? 1 : 0);
    if (sc.fix !== 'base' && FIXES[sc.proto]?.find((f) => f.key === sc.fix)?.aufsicht) this.aufsicht = Math.max(this.aufsicht, 0.45);
    if (t > 0.5 && alive === 0) this.over = true;
    if (t > 40) this.over = true;
  }

  /** Lichtpunkte der Aufsicht (lampe:route) – 0..1 je Station */
  dotLevel(i) {
    const t0 = -(this.sc.pre || 0) + 0.35 + i * 0.3;
    return Math.max(0, Math.min(1, (this.t - t0) / 0.45));
  }
  /** Vorlauf 0..1 (Requisiten erscheinen) */
  get preLevel() {
    const p = this.sc.pre || 0;
    if (!p) return 1;
    return Math.max(0, Math.min(1, (this.t + p) / Math.min(1, p)));
  }

  runToEnd() {
    let guard = 0;
    while (!this.over && guard++ < 3000) this._step(1 / 30);
  }
}

export function posOf(at) {
  if (typeof at === 'object') return at;
  if (at === 'exit') return EXIT;
  return ST[at];
}
