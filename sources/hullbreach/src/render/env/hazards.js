import { rng } from '../../math.js';

/**
 * What the surroundings do to a battle, as plain numbers in world coordinates (metres, seconds, m/s, m/s2). Runs in Node and knows nothing of three;
 * positions and unit directions are { x, y, z }. `env.hazards` hands out the list of a map, the simulation builds its forces from it and the sky draws the
 * same numbers. Geometry and timing are fixed here because they are visible; damage is up to src/sim/hazards.js.
 *
 * Events in time carry first, every (start to start), warn (announced this long before) and lasts. Each event uses the next entry of `lanes` or `from`
 * in turn: event n uses entry n % length. The simulation reports them as `hazard` { type, phase: 'warn' | 'on' | 'off', t, n } and the game hands that to
 * env.react('hazard', e). `age` below is the time since 'on'.
 *
 * air      height h = dot(p, up). Thin air starts at h = top and is at its full strength at h = deep; airDepth(h, p) gives 0..1. pull: weight at full depth.
 * stream   layer: dust between y - half and y + half, pelts what flies faster than `fast`. The boulder stream runs through a lane { pos, dir } of radius r:
 *          boulder(h, n, i, age, out) writes the place of boulder i into out and returns its radius, the picture uses the same formula.
 *          A boulder that broke on something is reported with env.react('boulder', { i, pos, r }) and disappears.
 * storm    clouds [{ pos, r }] of charged gas; inGas(h, p) gives 0..1. Bolts jump from the edge of a cloud to a ship at most `reach` away from it.
 * derelict hulks of the map blow up; blast radius = r * hull length. lava: rocks with heat >= hot burn within rock radius * near[0] + near[1] metres,
 *          and one of them bursts per event (pick a rock, report it as `rock` in the event): fragments reach rock radius * burst[0] + burst[1].
 * hole     pull = mu / d2 towards pos. disc: heat between inner and outer, |distance from its plane| < half * d. tide: stretching damages hulls inside.
 *          Nothing leaves the horizon.
 * jets     wind: direction of the tail, everywhere. streaks [{ pos, half, r }]: dense gas along the wind that hides ships. Gusts and geysers run through a
 *          lane { pos, dir, geyser } of radius r with a head that travels at `speed`: inGust(h, n, age, p) gives 0..1; push: acceleration inside.
 * flare    from [{ dir }]: unit direction to the star that flares. A front runs away from it: inFlare(h, n, age, p) is 0 before the front and falls from 1 to 0
 *          over `burn` seconds behind it. Whatever stands between a ship and the star casts a shadow.
 */
const P = (x, y, z) => ({ x, y, z }), D = (x, y, z) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; };
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Way of the gas on the comet map: away from the star. */
export const WIND = D(-0.66, -0.31, 0.685);
/** Distance of the hole from the middle of the battle in Schwarzschild radii, and the disc in the same unit. */
export const HOLE = { rs: 12000 / 34, inner: 2.7, outer: 13.5 };
const holeDir = D(-0.37, 0.125, -0.92);

export const HAZARDS = {
  orbit: [{ type: 'air', up: D(0.20, 0.955, 0.22), top: -1150, deep: -2900, pull: 9 }],

  rings: [{
    type: 'stream', layer: { y: -640, half: 470, fast: 80 }, first: 55, every: 150, warn: 12, lasts: 74, r: 330, speed: 150, reach: 4200, length: 2700, count: 72, sizes: [9, 46], seed: 207,
    lanes: [{ pos: P(60, -60, -40), dir: D(0.30, -0.35, 0.88) }, { pos: P(0, -470, 760), dir: D(-1, 0.02, 0.12) }, { pos: P(0, -40, -60), dir: D(0.34, 0.36, 0.87) }, { pos: P(-100, -450, -820), dir: D(1, 0.03, 0.10) }],
  }],

  nebula: [{
    type: 'storm', first: 20, every: 13, reach: 700,
    clouds: [{ pos: P(-120, -90, -60), r: 520 }, { pos: P(-1500, -260, -420), r: 640 }, { pos: P(1650, 250, 420), r: 700 }, { pos: P(620, -560, -1020), r: 480 }, { pos: P(-560, 720, 700), r: 380 }, { pos: P(-2500, 420, 1500), r: 820 }, { pos: P(3000, -200, -2300), r: 900 }],
  }],

  graveyard: [{ type: 'derelict', r: 1.6 }, { type: 'lava', hot: 0.35, near: [1.45, 130], burst: [2.4, 220], first: 30, every: 34, warn: 8, lasts: 5 }],

  blackhole: [{ type: 'hole', pos: P(holeDir.x * 12000, holeDir.y * 12000, holeDir.z * 12000), horizon: HOLE.rs, mu: 1.4e8, tide: HOLE.rs * 7.5, disc: { axis: discAxis(), inner: HOLE.rs * HOLE.inner, outer: HOLE.rs * HOLE.outer, half: 0.05 } }],

  comet: [{
    type: 'jets', wind: WIND, first: 35, every: 48, warn: 8, lasts: 15, r: 430, speed: 900, reach: 4500, length: 5200, push: 11,
    lanes: [{ pos: P(0, 0, 0), dir: WIND }, { pos: P(-60, 40, -120), dir: D(-0.35, -0.47, 0.81), geyser: true }, { pos: P(-720, 600, 0), dir: WIND }, { pos: P(60, -60, 120), dir: D(-0.42, 0.42, 0.80), geyser: true }],
    streaks: [{ pos: P(-80, 330, -480), half: 1500, r: 230 }, { pos: P(260, -430, 420), half: 1300, r: 210 }, { pos: P(1900, 200, 300), half: 1900, r: 300 }, { pos: P(-2000, -260, -200), half: 1800, r: 280 }],
  }],

  binary: [{ type: 'flare', first: 50, every: 90, warn: 10, lasts: 16, speed: 900, reach: 4800, burn: 5, from: [{ dir: D(-0.506, 0.20, -0.84) }, { dir: D(0.625, 0.315, -0.715), hot: true }] }],
};

/** Axis of the accretion disc: seen 9 degrees above its plane from the battle and leaning a little. */
function discAxis() {
  const h = holeDir, a = D(-h.x * h.y, 1 - h.y * h.y, -h.z * h.y), c = Math.cos(0.17), s = Math.sin(0.17), v = P(a.x * c - h.x * s, a.y * c - h.y * s, a.z * c - h.z * s), k = dot(h, v), C = Math.cos(0.30), S = Math.sin(0.30);
  return D(v.x * C + (h.y * v.z - h.z * v.y) * S + h.x * k * (1 - C), v.y * C + (h.z * v.x - h.x * v.z) * S + h.y * k * (1 - C), v.z * C + (h.x * v.y - h.y * v.x) * S + h.z * k * (1 - C));
}

export const airDepth = (h, p) => clamp((h.top - dot(p, h.up)) / (h.top - h.deep));

export function inGas(h, p) { let k = 0; for (const c of h.clouds) { const d = Math.hypot(p.x - c.pos.x, p.y - c.pos.y, p.z - c.pos.z) / c.r; if (d < 1) k = Math.max(k, 1 - smooth(0.55, 1, d)); } return k; }

/** Two directions across a lane. */
export function across(d, u, w) { const l = Math.hypot(d.x, d.z) || 1; u.x = l === 1 && !d.x && !d.z ? 1 : d.z / l; u.y = 0; u.z = -d.x / l; w.x = d.y * u.z - d.z * u.y; w.y = d.z * u.x - d.x * u.z; w.z = d.x * u.y - d.y * u.x; }

/** Boulders of a stream: [offset along u, offset along w, lag in metres, radius] each. The same for every event, only the lane changes. */
export function boulders(h) {
  if (h.table) return h.table;
  const r = rng(h.seed), t = h.table = new Float32Array(h.count * 4);
  for (let i = 0; i < h.count; i++) { const a = r.range(0, 6.2832), d = Math.sqrt(r()) * (h.r - 40), size = h.sizes[0] * (h.sizes[1] / h.sizes[0]) ** (r() ** 1.8); t.set([Math.cos(a) * d, Math.sin(a) * d, r() ** 1.3 * h.length, size], i * 4); }
  return t;
}
const U = P(0, 0, 0), W = P(0, 0, 0);
export function boulder(h, n, i, age, out) {
  const t = boulders(h), l = h.lanes[n % h.lanes.length], k = i * 4, s = h.speed * age - h.reach - t[k + 2], d = l.dir; across(d, U, W);
  out.x = l.pos.x + d.x * s + U.x * t[k] + W.x * t[k + 1]; out.y = l.pos.y + d.y * s + U.y * t[k] + W.y * t[k + 1]; out.z = l.pos.z + d.z * s + U.z * t[k] + W.z * t[k + 1];
  return t[k + 3];
}

/** Distance of a point from the middle of a lane and its way along it. */
export function onLane(l, p, out) { const x = p.x - l.pos.x, y = p.y - l.pos.y, z = p.z - l.pos.z, s = x * l.dir.x + y * l.dir.y + z * l.dir.z; out.s = s; out.d = Math.sqrt(Math.max(0, x * x + y * y + z * z - s * s)); return out; }
const L = { s: 0, d: 0 };
export function inGust(h, n, age, p) {
  onLane(h.lanes[n % h.lanes.length], p, L); const back = h.speed * age - h.reach - L.s;
  return back < 0 || back > h.length ? 0 : (1 - smooth(0.6, 1, L.d / h.r)) * smooth(0, 300, back) * (1 - smooth(h.length * 0.6, h.length, back));
}
export function inStreak(h, p) { let k = 0; for (const c of h.streaks) { const x = p.x - c.pos.x, y = p.y - c.pos.y, z = p.z - c.pos.z, s = x * h.wind.x + y * h.wind.y + z * h.wind.z, d = Math.sqrt(Math.max(0, x * x + y * y + z * z - s * s)); if (d < c.r && Math.abs(s) < c.half) k = Math.max(k, (1 - smooth(0.6, 1, d / c.r)) * (1 - smooth(0.7, 1, Math.abs(s) / c.half))); } return k; }

export function inFlare(h, n, age, p) { const back = h.speed * age - h.reach + dot(p, h.from[n % h.from.length].dir); return back < 0 ? 0 : clamp(1 - back / (h.speed * h.burn)); }
