// node tests/levels.play.mjs [Levelnummern…]
// Spielt jedes Level mit einem einfachen Mond-Roboter in der echten Partie durch (ohne DOM, ohne Audio).
// Beweist, dass jedes Ziel erreichbar ist; die Spielzeiten dienen als Anhalt für „par“.
import { LEVELS } from '../src/game/levels.js';
import { createSession } from '../src/game/session.js';
import { polar, angleOf, radiusOf } from '../src/sim/terrain.js';

const DT = 1 / 60;
const deg = (a) => (a * 180) / Math.PI;

function bot(index) {
  const s = createSession(LEVELS[index]);
  let d = -90;
  let r = 70;
  const api = {
    s,
    won: () => s.world.isWon(),
    lost: () => s.world.failReason(),
    all: (type) => s.world.entities.filter((e) => e.type === type),
    // Mond in `seconds` auf kürzestem Weg nach (toDeg, toR); action 1 = Primär, -1 = Gegenaktion.
    go(seconds, toDeg, toR, action = 0) {
      const steps = Math.max(1, Math.round(seconds / DT));
      const d0 = d;
      const r0 = r;
      const delta = ((((toDeg - d0) % 360) + 540) % 360) - 180;
      for (let i = 1; i <= steps; i++) {
        d = d0 + (delta * i) / steps;
        r = r0 + (toR - r0) * (i / steps);
        const t = polar((d * Math.PI) / 180, r);
        s.step({ tx: t.x, ty: t.y, primary: action === 1, secondary: action === -1 });
      }
    },
    tool: (name) => s.moon.selectTool(name),
    // Wasserkugel mit den Gezeiten holen und über dem Ziel fallen lassen.
    carry(fromDeg, fromR, toDeg, toR, { high = 66, travel = 2.5, drop = 2 } = {}) {
      api.tool('tide');
      api.go(1.0, fromDeg, fromR + 12);
      api.go(2.2, fromDeg, fromR, 1);
      api.go(0.8, fromDeg, high, 1);
      api.go(travel, toDeg, high, 1);
      api.go(0.8, toDeg, toR, 1);
      api.go(drop, toDeg, toR + 14);
    },
    // Wolke am Meer füllen und über dem Ziel abregnen.
    rain(fromDeg, fromR, toDeg, toR, { high = 68 } = {}) {
      api.tool('cloud');
      api.go(1.0, fromDeg, fromR + 10);
      api.go(1.2, fromDeg - 10, fromR, 1);
      api.go(1.8, fromDeg + 14, fromR, 1);
      api.go(0.8, fromDeg, high);
      api.go(2.0, toDeg, high);
      api.go(0.8, toDeg, toR);
      api.go(3.2, toDeg, toR, -1);
      api.go(1.0, toDeg, high);
    },
  };
  return api;
}

// Boot oder Wal mit den Gezeiten Richtung Hafen ziehen.
function tow(b, body, harbor, { step, lift, tries }) {
  b.tool('tide');
  for (let i = 0; i < tries && !b.won(); i++) {
    const d = deg(body.angle);
    b.go(1.2, d - 10, body.r + lift + 6);
    b.go(1.0, d - 3, body.r + lift, 1);
    const next = Math.min(harbor, d + step);
    b.go(3.0, next, 55, 1);
    b.go(2.0, next, 70);
  }
}

const PLANS = [
  (b) => {
    for (const target of [-39, 3, -39, 3]) if (!b.won()) b.carry(100, 52, target, 53, { high: 63 });
  },
  (b) => {
    for (let i = 0; i < 4 && !b.won(); i++) b.carry(70, 46, -92, 59, { high: 68, travel: 3.5, drop: 6 });
  },
  (b) => {
    b.carry(100, 50, -91, 62, { travel: 3.5 });
    b.rain(100, 49, 200, 58);
    b.carry(100, 50, -31, 57, { travel: 3, drop: 6 });
    for (let i = 0; i < 3 && !b.won(); i++) {
      b.rain(100, 49, -91, 66);
      b.carry(100, 50, -31, 57, { travel: 3, drop: 6 });
    }
  },
  (b) => {
    for (let i = 0; i < 3; i++) b.rain(90, 44, -128, 60);
    tow(b, b.all('boat')[0], 78, { step: 50, lift: 7, tries: 8 });
  },
  (b) => {
    b.rain(80, 44, -90, 66); // erst ins Leck: Frau Rübsams Keller
    b.go(5, -90, 70);
    for (let i = 0; i < 3 && !b.won(); i++) {
      b.tool('cloud');
      b.go(1.0, 80, 55);
      b.go(1.2, 70, 44, 1);
      b.go(1.8, 95, 44, 1);
      b.go(0.8, 80, 68);
      b.go(2.0, -90, 66);
      b.go(1.2, -90, 66, -1);
      b.tool('frost');
      b.go(0.5, -81, 56);
      b.go(1.2, -81, 52, 1); // Stöpsel
      b.tool('cloud');
      b.go(0.4, -90, 66);
      b.go(2.5, -90, 66, -1);
      b.carry(90, 44, -90, 62, { travel: 3, high: 70, drop: 4 });
    }
  },
  (b) => {
    b.rain(60, 44, -62, 56);
    b.rain(80, 44, -62, 56);
    b.rain(80, 44, -135, 60);
    b.rain(90, 44, -135, 60);
    tow(b, b.all('whale')[0], 80, { step: 45, lift: 8, tries: 10 });
  },
  (b) => {
    const drinkers = () => b.all('drinker').filter((e) => !e.done);
    for (let i = 0; i < 8 && drinkers().length; i++) {
      const e = drinkers()[0];
      const d = deg(angleOf(e.x, e.y));
      b.tool('tide');
      b.go(1.0, 90, 60);
      b.go(2.2, 90, 49, 1);
      b.go(0.8, 90, 66, 1);
      b.go(2.0, d - 35, 66, 1);
      b.go(0.7, d - 5, e.r + 8, 1);
      b.go(1.5, d + 30, 70);
    }
    for (let i = 0; i < 8 && !b.won(); i++) {
      const vent = b.all('vent').find((v) => !v.done);
      const target = vent ?? drinkers()[0];
      b.carry(90, 49, deg(target.angle), vent ? vent.r + 10 : radiusOf(target.x, target.y) + 6, { travel: 3 });
    }
  },
  (b) => {
    const wyrm = b.all('wyrm')[0];
    for (let i = 0; i < 24 && !b.won() && !b.lost(); i++) {
      const sea = [90, -30, 210][i % 3];
      b.tool('tide');
      b.go(0.8, sea, 56);
      b.go(2.0, sea, 44, 1);
      b.go(0.6, sea, 62, 1);
      const head = wyrm.segments[0];
      const target = deg(angleOf(head.x, head.y)) + wyrm.dir * 40; // dem Wurm entgegen
      b.go(0.8, target, 64, 1);
      b.go(1.8, target, 67, 1);
      b.go(0.6, target, 70);
    }
  },
];

const chosen = process.argv.slice(2).map(Number);
let failed = 0;
for (let i = 0; i < LEVELS.length; i++) {
  if (chosen.length && !chosen.includes(i + 1)) continue;
  const b = bot(i);
  PLANS[i](b);
  const goals = b.s.world.goals().map((g) => `${g.key} ${g.done ? 'ok' : g.detail}`).join(', ');
  const shards = b.s.world.shards();
  if (!b.won()) failed++;
  console.log(
    `${b.won() ? 'geschafft' : 'OFFEN    '} ${i + 1} ${LEVELS[i].id.padEnd(15)} ${b.s.time.toFixed(0).padStart(3)} s (par ${LEVELS[i].par}) ` +
      `Splitter ${shards.found}/${shards.total}, Wasser ${b.s.sim.totalWater()} | ${goals}${b.lost() ? ` | ${b.lost()}` : ''}`,
  );
}
process.exitCode = failed ? 1 : 0;
