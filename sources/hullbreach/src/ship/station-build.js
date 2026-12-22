import { add, cross, dot, len, mad, mix, mul, norm, sub } from '../math.js';
import { LAYER, MAT } from './builder.js';
import { apply, copies, outline, trace } from './shapes.js';

const { HULL, GREEBLE } = LAYER;
const HAB = new Set(['crew', 'mess', 'medbay', 'corridor', 'bridge', 'workshop', 'cic', 'life', 'garden', 'shop']);
const sub4 = (q, u0, u1, v0, v1) => { const p = (u, v) => mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v); return [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]; };

/** Axis-aligned box [x0, x1, y0, y1, z0, z1] after a placement matrix. */
const placed = (m, b) => { const p = apply(m, [b[0], b[2], b[4]]), q = apply(m, [b[1], b[3], b[5]]); return [0, 1, 2].flatMap((i) => [Math.min(p[i], q[i]), Math.max(p[i], q[i])]); };
const within = (b, p) => p[0] > b[0] && p[0] < b[1] && p[1] > b[2] && p[1] < b[3] && p[2] > b[4] && p[2] < b[5];

/**
 * Rooms of a station. Special rooms come from the data (box in metres, or `in`: everything inside a named shape), corridors follow
 * given lines (path [[x, z], ...] or ring { R, sides }) on every deck between y[0] and y[1], and what is left is divided into
 * quarters, stores and workshops of a handy size. Cells without a way to the rest never become rooms.
 */
export function planRooms(k) {
  const { id, spec, rand, count, n: [, ny], org, CELL, at, xyz, centre, neighbour, roomable, room, newRoom, shapes, n } = k;
  const spread = (from, ok, dirs) => { const seen = new Set([from]), l = [from]; for (let i = 0; i < l.length; i++) for (const d of dirs) { const c = neighbour(l[i], d); if (c >= 0 && !seen.has(c) && ok(c)) { seen.add(c); l.push(c); } } return l; };
  const parts = (cells, dirs) => { const left = new Set(cells), out = []; while (left.size) { const g = spread(left.values().next().value, (c) => left.has(c), dirs); for (const c of g) left.delete(c); out.push(g); } return out.sort((a, b) => b.length - a.length); };
  const ALL = [0, 1, 2, 3, 4, 5], FLAT = [0, 1, 4, 5];
  { const l = []; for (let c = 0; c < count; c++) if (roomable[c]) l.push(c); const g = parts(l, ALL); for (const x of g.slice(1)) for (const c of x) roomable[c] = 0; const lost = g.slice(1).filter((x) => x.length > 6).map((x) => `${x.length} bei ${centre(x[0]).map(Math.round)}`); if (lost.length) console.warn(`${id}: ohne Verbindung: ${lost.join('; ')}`); }
  const free = (c) => roomable[c] && room[c] < 0;
  for (const s of spec.rooms) {
    const zones = s.in ? shapes.filter((h) => h.name === s.in && (!s.only || s.only.includes(h.copy))).map((h) => (p) => h.inside(p[0], p[1], p[2]) && (!s.y || (p[1] > s.y[0] && p[1] < s.y[1]))) : copies(s).map((m) => { const b = placed(m, s.box); return (p) => within(b, p); });
    for (const z of zones) { const l = []; for (let c = 0; c < count; c++) if (free(c) && z(centre(c))) l.push(c); const g = parts(l, ALL)[0]; if (g) { const r = newRoom(s.type, g); r.spec = s; if (s.name) r.name = s.name; } else console.warn(`${id}: kein Platz für ${s.type} ${s.box || s.in}`); }
  }
  for (const s of spec.corridors) for (const m of copies(s)) {
    let line = s.path; if (s.ring) line = Array.from({ length: s.ring.sides + 1 }, (_, i) => { const a = (i - .5) / s.ring.sides * Math.PI * 2, r = s.ring.R / Math.cos(Math.PI / s.ring.sides); return [Math.cos(a) * r, Math.sin(a) * r]; });
    for (let y = 0; y < ny; y++) {
      const Y = org[1] + (y + .5) * CELL[1]; if (Y < s.y[0] || Y > s.y[1]) continue;
      let run = []; const flush = () => { if (run.length) newRoom('corridor', run); run = []; }; let last = -1;
      for (let i = 0; i + 1 < line.length; i++) {
        const a = apply(m, [line[i][0], Y, line[i][1]]), b = apply(m, [line[i + 1][0], Y, line[i + 1][1]]);
        trace(a, b, org, CELL, (cx, cy, cz) => { if (cx < 0 || cz < 0 || cx >= n[0] || cz >= n[2]) return; const c = at(cx, cy, cz); if (c === last) return; last = c; if (free(c) && !run.includes(c)) { run.push(c); if (run.length >= 8) flush(); } else flush(); });
      }
      flush();
    }
  }
  // the rest: cut every deck into pieces of handy size
  const pool = [], owner = new Int32Array(count).fill(-1), big = spec.roomSize || [6, 12];
  const cut = (cells) => {
    let x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1; const P = cells.map(xyz); for (const [x, , z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const dx = x1 - x0 + 1, dz = z1 - z0 + 1; if (cells.length <= rand.int(big[0], big[1]) && Math.max(dx, dz) <= 6) { pool.push(cells); return; }
    const ax = dx > dz || (dx === dz && rand.chance(.5)) ? 0 : 2, l = ax ? dz : dx, k0 = (ax ? z0 : x0) + Math.max(1, Math.min(l - 1, Math.round(l * rand.range(.4, .6)))), A = [], B = []; cells.forEach((c, i) => (P[i][ax] < k0 ? A : B).push(c));
    for (const g of [A, B]) for (const q of parts(g, FLAT)) cut(q);
  };
  for (let y = 0; y < ny; y++) { const l = []; for (let z = 0; z < n[2]; z++) for (let x = 0; x < n[0]; x++) { const c = at(x, y, z); if (free(c)) l.push(c); } for (const g of parts(l, FLAT)) cut(g); }
  pool.forEach((p, i) => { for (const c of p) owner[c] = i; });
  for (let i = 0; i < pool.length; i++) if (pool[i].length < 3) { let best = -1; for (const c of pool[i]) for (const d of FLAT) { const o = neighbour(c, d), j = o >= 0 ? owner[o] : -1; if (j >= 0 && j !== i && (best < 0 || pool[j].length < pool[best].length)) best = j; } if (best >= 0 && pool[best].length < 14) { for (const c of pool[i]) owner[c] = best; pool[best].push(...pool[i]); pool[i] = []; } }
  const must = [...(spec.must || ['mess', 'medbay', 'life', 'workshop', 'armory'])], zones = (spec.zones || []).map((z) => ({ mix: z.mix, tests: z.in ? shapes.filter((h) => h.name === z.in).map((h) => (p) => h.inside(p[0], p[1], p[2])) : copies(z).map((m) => { const b = placed(m, z.box); return (p) => within(b, p); }) }));
  for (const p of pool.filter((x) => x.length).sort((a, b) => b.length - a.length)) {
    const q = centre(p[p.length >> 1]), z = zones.find((x) => x.tests.some((t) => t(q))); newRoom(must.length && !z ? must.shift() : rand.pick(z ? z.mix : spec.mix), p);
  }
}

/** Cut all faces of all shapes into plates. Where volumes meet, plates are cut smaller until none leaves a gap. */
export function shapePanels(k, push) {
  const { rand, shapes, inside } = k;
  /** Share of a plate that is buried in another volume: 0 nothing, 1 partly, 2 all of it. */
  const buried = (s, q, n) => { let i = 0; for (const [u, v] of SPOTS) { const p = sub4(q, u, u, v, v)[0]; if (inside(p[0] + n[0] * .25, p[1] + n[1] * .25, p[2] + n[2] * .25, .05, s)) i++; } return i === 0 ? 0 : i === SPOTS.length ? 2 : 1; };
  const lay = (s, q, ref, info, n) => {
    const b = buried(s, q, n); if (b === 2) return; const lu = len(sub(q[1], q[0])), lv = len(sub(q[3], q[0]));
    if (!b || Math.max(lu, lv) < 1.7) { push(s, q, ref, info); return; }
    const small = { ...info, bay: false, span: 1, part: true }, U = lu > lv; lay(s, U ? sub4(q, 0, .5, 0, 1) : sub4(q, 0, 1, 0, .5), ref, small, n); lay(s, U ? sub4(q, .5, 1, 0, 1) : sub4(q, 0, 1, .5, 1), ref, small, n);
  };
  for (const s of shapes) for (const f of s.faces) {
    const { q } = f, lu = Math.max(len(sub(q[1], q[0])), len(sub(q[2], q[3]))), lv = Math.max(len(sub(q[3], q[0])), len(sub(q[2], q[1]))); if (lu < .05 || lv < .05) continue;
    let n = cross(sub(q[2], q[0]), sub(q[3], q[1])); if (len(n) < 1e-6) continue; n = norm(n); if (dot(n, sub(mul(add(add(q[0], q[1]), add(q[2], q[3])), .25), f.ref)) < 0) n = mul(n, -1);
    const nu = Math.max(1, Math.round(lu / (s.plate || 4))), nv = Math.max(1, Math.round(lv / 3.5)), side = !f.end, stripe = s.stripe && side && s.stripe.includes(f.row), can = s.bays && side && !stripe && nv > 1 && lu > 7;
    for (let r = 0; r < nv; r++) for (let i = 0; i < nu;) {
      const bay = can && (nv < 3 || (r > 0 && r < nv - 1)) && i > 0 && i < nu - 1 && rand.chance(s.bays), span = bay ? 1 : Math.min(nu - i, s.r ? 1 : rand.pick([1, 1, 2, 2, 3]));
      lay(s, sub4(q, i / nu, (i + span) / nu, r / nv, (r + 1) / nv), f.ref, { face: f.f, row: f.row, bay, end: false, span, stripe, shape: s }, n); i += span;
    }
  }
}
const SPOTS = [[.02, .02], [.5, .02], [.98, .02], [.02, .5], [.5, .5], [.98, .5], [.02, .98], [.5, .98], [.98, .98]];

/** Rows of windows for a plate: positions on the plate with a lived-in room behind them. */
export function windowsOn(k, p) {
  const { rand, org, CELL, cellAt, room, rooms, xyz } = k, { n, m, q, shape } = p, dens = shape.windows ?? .55; if (p.bay || Math.abs(n[1]) > (shape.tilt ?? .6) || !dens) return null;
  const T = norm(cross([0, 1, 0], n)), B = cross(n, T), ys = q.map((v) => v[1]), out = []; if (len(sub(q[1], q[0])) < 1.4 && len(sub(q[3], q[0])) < 1.4) return null;
  const edge = q.map((v, i) => { const e = norm(sub(q[(i + 1) % 4], v)); return [v, cross(n, e)]; }), hold = (v, r) => edge.every(([o, i]) => dot(sub(v, o), i) > r), S = q.map((v) => dot(v, T)), s0 = Math.min(...S), s1 = Math.max(...S), pm = dot(m, T);
  for (let d = Math.floor((Math.min(...ys) - org[1]) / CELL[1]); org[1] + d * CELL[1] < Math.max(...ys); d++) {
    const y = org[1] + (d + .5) * CELL[1] + .35, base = mad(m, B, (y - m[1]) / B[1]), pat = rand();
    for (let i = Math.ceil(s0 / 1.6); i * 1.6 < s1; i++) {
      const v = mad(base, T, i * 1.6 - pm), big = rand.chance(.06); if (!hold(v, .5)) continue; let r = -1; for (const e of [1.2, 2.6, 4, 5.2]) { const c = cellAt(mad(v, n, -e)); if (c >= 0 && room[c] >= 0) { if (xyz(c)[1] === d) r = room[c]; break; } }
      if (r < 0 || !HAB.has(rooms[r].type)) continue; const t = rooms[r].type; if (t !== 'bridge' && (pat > dens + .3 || (pat > dens && i % 3 !== 0) || (t === 'corridor' && i % 2))) continue;
      out.push([v, n, t === 'bridge' ? .66 : t === 'garden' || t === 'shop' || big ? .62 : .34, t === 'bridge' || t === 'garden' ? .5 : big ? .34 : .22]);
    }
  }
  return out.length ? out : null;
}

/** Gate of a room: the volume whose open end it lies behind. */
export const gateOf = (shapes, r, p) => shapes.find((v) => v.mouth && v.name === r.spec.gate && v.inside(p[0], p[1], p[2]));
/** No wall towards an open gate. */
export function openWalls(k, r, shape) {
  const { DIRS, wall, neighbour, room } = k, d = DIRS.findIndex((D) => dot(D, shape.W) < -.9); for (const c of r.cells) { const n = neighbour(c, d); if (n < 0 || room[n] < 0) wall[c * 6 + d] = 0; }
}

/** Open gate of a hangar or a hall in the low end of a loft (mouth: true): frame, painted tunnel and lamps. */
export function openMouth(k, r, shape, A) {
  const { b, nearestCell, clear } = k, { U, V, W, o, P } = shape, s = shape.sec[0], w = s.z, R = outline(s).map(([u, v]) => P(u, v, w)), L = (p) => [U, V, W].map((a) => dot(sub(p, o), a));
  const a = L(r.lo), c = L(r.hi), x0 = Math.min(a[0], c[0]) + .1, x1 = Math.max(a[0], c[0]) - .1, y0 = Math.min(a[1], c[1]) + .1, y1 = Math.max(a[1], c[1]) - .15, zi = Math.min(a[2], c[2]) + .02, zo = Math.max(a[2], c[2]);
  const TR = P(x1, y1, w), BR = P(x1, y0, w), BL = P(x0, y0, w), TL = P(x0, y1, w), ref = P(0, (s.yT + s.yB) / 2, w + 3);
  const face = (q, to, mt, h, layer = HULL) => { let nn = cross(sub(q[2], q[0]), sub(q[3], q[1])); if (len(nn) < 1e-5) return; const m = mul(add(add(q[0], q[1]), add(q[2], q[3])), .25); if (dot(nn, sub(to, m)) < 0) q = [q[0], q[3], q[2], q[1]]; nn = norm(nn); b.begin(nearestCell(mad(m, W, .5)), layer, mt, h); b.quad(...q); };
  const front = P(0, (y0 + y1) / 2, w - 20), mid = P((x0 + x1) / 2, (y0 + y1) / 2, (w + zi) / 2); void ref;
  for (const [i, q] of [[R[7], R[0], TR, TL], [R[1], R[2], BR, TR], [R[3], R[4], BL, BR], [R[5], R[6], TL, BL]].entries()) for (let j = 0; j < 6; j++) face(sub4(q, j / 6, (j + 1) / 6, 0, 1), front, (i + j) % 2 ? MAT.PAINT2 : MAT.PAINT, A);
  for (const t of [[R[0], R[1], TR], [R[2], R[3], BR], [R[4], R[5], BL], [R[6], R[7], TL]]) face([t[0], t[1], t[2], t[2]], front, MAT.PAINT2, A);
  for (const [p, q, m] of [[TL, TR, MAT.PAINT2], [TR, BR, MAT.HAZARD], [BR, BL, MAT.DECK], [BL, TL, MAT.HAZARD]]) face([p, q, mad(q, W, zi - w), mad(p, W, zi - w)], mid, m, A * .5);
  for (const [u, v, hu, hv] of [[(x0 + x1) / 2, y1 + .2, (x1 - x0) / 2 - .6, .1], [x0 - .22, (y0 + y1) / 2, .08, (y1 - y0) / 2 - .5], [x1 + .22, (y0 + y1) / 2, .08, (y1 - y0) / 2 - .5]]) { b.begin(nearestCell(P(u, v, w + 1)), GREEBLE, MAT.LAMP); b.obox(P(u, v, w - .1), U, V, W, hu, hv, .07); }
  for (const u of [x0, x1]) { b.begin(nearestCell(P(u, y0, w + 1)), GREEBLE, MAT.HAZARD, 12); b.obox(P(u + Math.sign(u - (x0 + x1) / 2) * .5, (y0 + y1) / 2, w - .12), U, V, W, .16, (y1 - y0) / 2 + .4, .14); }
  // nothing stands in the tunnel between gate and hall
  for (let u = x0 + 1; u < x1; u += 2) for (let v = y0 + 1; v < y1; v += 1.6) for (let z = w + 1; z < zi; z += 2) clear(P(u, v, z));
  // places for parked craft: two or more lanes, noses towards the gate
  const wide = x1 - x0, lanes = Math.max(1, Math.floor(wide / 13)), park = [], yaw = Math.atan2(W[0], W[2]); for (let z = zi + (r.spec.runway ?? 12); z < zo - 6; z += 16) for (let i = 0; i < lanes; i++) park.push({ pos: P((x0 + x1) / 2 + (i - (lanes - 1) / 2) * wide / lanes, y0, z), yaw });
  return { room: r.id, pos: P((x0 + x1) / 2, (y0 + y1) / 2, w - 4), inner: P((x0 + x1) / 2, (y0 + y1) / 2 - 1, w + 16), dir: mul(W, -1), lo: r.lo, hi: r.hi, park };
}

/** Outer shape in the format of the ships, for drawings of the side view. */
export const elevation = (shapes) => shapes.map((s) => ({ cx: (s.lo[0] + s.hi[0]) / 2, stations: [0, .5, 1].map((t) => ({ z: s.lo[2] + (s.hi[2] - s.lo[2]) * t, W: (s.hi[0] - s.lo[0]) / 2, wt: 1, wb: 1, yT: s.hi[1], yB: s.lo[1], s1: s.hi[1] - 1, s2: s.lo[1] + 1 })) }));
