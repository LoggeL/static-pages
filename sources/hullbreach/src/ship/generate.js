import { add, clamp, cross, dot, len, lerp, mad, mix, mul, norm, rng, sub, TAU } from '../math.js';
import { GeoBuilder, LAYER, MAT } from './builder.js';
import { CLASSES, ROOM_NAMES } from './classes.js';
import { furnish } from './interior.js';
import { apply, copies, makeShapes } from './shapes.js';
import { elevation, gateOf, openMouth, openWalls, planRooms, shapePanels, windowsOn } from './station-build.js';
import { Kit, furnishStation } from './station-parts.js';
import { STATION_ROOMS } from './stations.js';

Object.assign(ROOM_NAMES, STATION_ROOMS);

export const CELL = [4, 3.2, 4];
export const SUB = 4;
export const TYPE = { NONE: 0, FRAME: 1, ROOM: 2 };
/** Directions: +x -x +y -y +z -z */
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const SPECIAL = new Set(['engine', 'reactor', 'magazine', 'bridge', 'cic', 'sensors', 'hangar']);

const { HULL, GREEBLE, INTERIOR } = LAYER;
const cache = new Map();

function stationAt(vol, z) {
  const s = vol.stations;
  if (z < s[0].z || z > s[s.length - 1].z) return null;
  let i = 0;
  while (i < s.length - 2 && z > s[i + 1].z) i++;
  const a = s[i], b = s[i + 1], t = (z - a.z) / (b.z - a.z || 1);
  return { z, W: lerp(a.W, b.W, t), wt: lerp(a.wt, b.wt, t), wb: lerp(a.wb, b.wb, t), yT: lerp(a.yT, b.yT, t), yB: lerp(a.yB, b.yB, t), s1: lerp(a.s1, b.s1, t), s2: lerp(a.s2, b.s2, t) };
}

function insideVol(vol, x, y, z, m = 0) {
  const s = stationAt(vol, z);
  if (!s || y > s.yT - m || y < s.yB + m) return false;
  let w = s.W;
  if (y > s.s1) w = lerp(s.W, s.wt, (y - s.s1) / (s.yT - s.s1 || 1));
  else if (y < s.s2) w = lerp(s.W, s.wb, (s.s2 - y) / (s.s2 - s.yB || 1));
  return Math.abs(x - vol.cx) < w - m;
}

const ring = (vol, s) => [[s.wt, s.yT], [s.W, s.s1], [s.W, s.s2], [s.wb, s.yB], [-s.wb, s.yB], [-s.W, s.s2], [-s.W, s.s1], [-s.wt, s.yT]]
  .map(([x, y]) => [x + vol.cx, y, s.z]);

/** Order a quad so that it faces away from ref. */
function outward(q, ref) {
  let n = cross(sub(q[2], q[0]), sub(q[3], q[1]));
  const l = len(n); if (l < 1e-6) return null;
  n = mul(n, 1 / l);
  const m = mul(add(add(q[0], q[1]), add(q[2], q[3])), 0.25);
  if (dot(n, sub(m, ref)) < 0) return { q: [q[0], q[3], q[2], q[1]], n: mul(n, -1), m };
  return { q, n, m };
}

const sub4 = (q, u0, u1, v0, v1) => {
  const p = (u, v) => mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v);
  return [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)];
};

/** Berths of a station: { pos, dir, length } in local coordinates, dir is where the bow of a ship points. */
const placeDocks = (list = []) => list.flatMap((d) => copies(d).map((m) => ({ ...d, pos: apply(m, d.pos), dir: apply(m, d.dir) })));

export function buildClass(id) {
  if (cache.has(id)) return cache.get(id);
  const spec = CLASSES[id];
  const rand = rng(spec.seed);
  const [nx, ny, nz] = spec.n;
  const count = nx * ny * nz;
  const org = [-nx * CELL[0] / 2, spec.y0, -nz * CELL[2] / 2];
  // a station is made of free shapes (shapes.js), a ship of lofts along z
  const shapes = spec.shapes ? makeShapes(spec.shapes) : null, vols = [];
  if (shapes) spec.volumes ||= elevation(shapes);
  else for (const v of spec.volumes) {
    vols.push({ ...v, cx: v.cx || 0 });
    if (v.mirror) vols.push({ ...v, cx: -v.cx, flipped: true });
  }
  for (const v of vols) { const S = v.stations, w = Math.max(...S.flatMap((s) => [s.W, s.wt, s.wb])); v.lo = [v.cx - w, Math.min(...S.map((s) => s.yB)), S[0].z]; v.hi = [v.cx + w, Math.max(...S.map((s) => s.yT)), S.at(-1).z]; v.inside = (x, y, z, m) => insideVol(v, x, y, z, m); }
  const solids = shapes || vols, bound = [0, 1, 2].flatMap((i) => [Math.min(...solids.map((v) => v.lo[i])) - 1, Math.max(...solids.map((v) => v.hi[i])) + 1]);
  // which volumes can reach a cell: every question about a point looks at these only
  const near = new Array(count).fill(null);
  for (const v of solids) {
    const r = [0, 1, 2].map((i) => [Math.max(0, Math.floor((v.lo[i] - 1 - org[i]) / CELL[i])), Math.min(spec.n[i] - 1, Math.floor((v.hi[i] + 1 - org[i]) / CELL[i]))]);
    for (let z = r[2][0]; z <= r[2][1]; z++) for (let y = r[1][0]; y <= r[1][1]; y++) for (let x = r[0][0]; x <= r[0][1]; x++) (near[x + nx * (y + ny * z)] ||= []).push(v);
  }
  const inside = (x, y, z, m = 0, skip = null) => {
    if (x < bound[0] || x > bound[1] || y < bound[2] || y > bound[3] || z < bound[4] || z > bound[5]) return false;
    const i = Math.floor((x - org[0]) / CELL[0]), j = Math.floor((y - org[1]) / CELL[1]), k = Math.floor((z - org[2]) / CELL[2]), l = i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? solids : near[i + nx * (j + ny * k)];
    if (l) for (let v = 0; v < l.length; v++) if (l[v] !== skip && l[v].inside(x, y, z, m)) return true; return false;
  };
  const at = (x, y, z) => x + nx * (y + ny * z);
  const xyz = (c) => [c % nx, Math.floor(c / nx) % ny, Math.floor(c / (nx * ny))];
  const centre = (c) => { const [x, y, z] = xyz(c); return [org[0] + (x + .5) * CELL[0], org[1] + (y + .5) * CELL[1], org[2] + (z + .5) * CELL[2]]; };
  const cellAt = (p) => {
    const x = Math.floor((p[0] - org[0]) / CELL[0]), y = Math.floor((p[1] - org[1]) / CELL[1]), z = Math.floor((p[2] - org[2]) / CELL[2]);
    return x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? -1 : at(x, y, z);
  };
  const neighbour = (c, d) => {
    const [x, y, z] = xyz(c), D = DIRS[d], X = x + D[0], Y = y + D[1], Z = z + D[2];
    return X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz ? -1 : at(X, Y, Z);
  };

  // --- lattice -------------------------------------------------------------
  const type = new Uint8Array(count), roomable = new Uint8Array(count);
  for (let c = 0; c < count; c++) {
    if (!near[c]) continue; const p = centre(c); let all = true, some = 0;
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      if (!inside(p[0] + s[0] * 1.9, p[1] + s[1] * 1.52, p[2] + s[2] * 1.96, .12)) all = false;
      if (inside(p[0] + s[0] * 1.3, p[1] + s[1] * 1.05, p[2] + s[2] * 1.3)) some++;
    }
    if (all) roomable[c] = 1;
    if (all || some >= 3 || inside(...p)) type[c] = TYPE.FRAME;
  }

  if (shapes) for (const s of shapes) if (s.sealed) for (let c = 0; c < count; c++) if (roomable[c] && near[c].includes(s)) { const p = centre(c); if (s.inside(...p) && !near[c].some((o) => !o.sealed && o.inside(p[0], p[1], p[2]))) roomable[c] = 0; }

  // --- rooms ---------------------------------------------------------------
  const room = new Int16Array(count).fill(-1);
  const rooms = [];
  const newRoom = (t, cells) => {
    const r = { id: rooms.length, type: t, name: ROOM_NAMES[t], cells, deck: xyz(cells[0])[1] };
    for (const c of cells) { room[c] = r.id; type[c] = TYPE.ROOM; }
    rooms.push(r); return r;
  };
  if (shapes) planRooms({ id, spec, rand, count, n: spec.n, org, CELL, at, xyz, centre, neighbour, roomable, room, newRoom, shapes });
  else {
  for (const s of spec.rooms) {
    const cells = [];
    for (let z = s.z[0]; z <= s.z[1]; z++) for (let y = s.y[0]; y <= s.y[1]; y++) for (let x = s.x[0]; x <= s.x[1]; x++) {
      const c = at(x, y, z); if (roomable[c] && room[c] < 0) cells.push(c);
    }
    if (cells.length) newRoom(s.type, cells).spec = s;
    else console.warn(`${id}: no space for ${s.type} at ${s.z}`);
  }
  const ic = (nx - 1) / 2;
  for (let y = 0; y < ny; y++) {
    let run = [];
    const flush = () => { if (run.length) newRoom('corridor', run); run = []; };
    for (let z = 0; z < nz; z++) {
      const c = at(ic, y, z);
      if (roomable[c] && room[c] < 0) { run.push(c); if (run.length >= 7) flush(); } else flush();
    }
    flush();
  }
  const pool = [];
  for (let y = 0; y < ny; y++) for (const side of [-1, 1]) {
    let z = 0;
    while (z < nz) {
      const L = rand.int(2, 4); const open = new Set();
      for (let k = z; k < Math.min(nz, z + L); k++) for (let x = 0; x < nx; x++) {
        const c = at(x, y, k); if (Math.sign(x - ic) === side && roomable[c] && room[c] < 0) open.add(c);
      }
      while (open.size) {
        const first = open.values().next().value; open.delete(first);
        const band = (c) => Math.floor((Math.abs(xyz(c)[0] - ic) - 1) / 3);
        const cells = [first], b = band(first);
        for (let i = 0; i < cells.length; i++) for (const d of [0, 1, 4, 5]) {
          const n = neighbour(cells[i], d); if (n >= 0 && open.has(n) && band(n) === b) { open.delete(n); cells.push(n); }
        }
        pool.push({ cells, z: (z + L / 2) / nz });
      }
      z += L;
    }
  }
  pool.sort((a, b) => b.cells.length - a.cells.length);
  const must = ['mess', 'medbay', 'life', 'workshop', 'armory'];
  for (const p of pool) {
    let t;
    if (must.length && p.z > .2 && p.z < .85) t = must.shift();
    else if (p.z < .25) t = rand.pick(['cargo', 'crew', 'armory', 'crew']);
    else if (p.z > .72) t = rand.pick(['workshop', 'life', 'cargo', 'crew']);
    else t = rand.pick(['crew', 'crew', 'crew', 'mess', 'medbay', 'cargo', 'workshop']);
    newRoom(t, p.cells);
  }
  }

  // --- walls, doors, ladders -------------------------------------------------
  const wall = new Uint8Array(count * 6);
  const faces = new Map();
  for (let c = 0; c < count; c++) {
    if (room[c] < 0) continue;
    for (let d = 0; d < 6; d++) {
      const n = neighbour(c, d);
      if (n >= 0 && room[n] === room[c]) continue;
      wall[c * 6 + d] = 1;
      if (n >= 0 && room[n] >= 0 && (d === 0 || d === 2 || d === 4)) {
        const key = `${room[c]}:${room[n]}:${d === 2 ? 'v' : 'h'}`;
        if (!faces.has(key)) faces.set(key, { a: room[c], b: room[n], vertical: d === 2, list: [] });
        faces.get(key).list.push([c, d]);
      }
    }
  }
  const doors = [];
  const parent = rooms.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const addDoor = (f, [c, d]) => {
    const n = neighbour(c, d);
    wall[c * 6 + d] = 2; wall[n * 6 + (d ^ 1)] = 2;
    doors.push({ id: doors.length, a: f.a, b: f.b, c, d, kind: f.vertical ? 'hatch' : 'door' });
    parent[find(f.a)] = find(f.b);
  };
  const all = [...faces.values()];
  for (const f of all) {
    const ca = rooms[f.a].type === 'corridor', cb = rooms[f.b].type === 'corridor';
    if (!f.vertical && (ca || cb)) addDoor(f, f.list[Math.floor(f.list.length / 2)]);
    if (f.vertical && ca && cb && (rooms[f.a].id + rooms[f.b].id) % 2 === 0) addDoor(f, f.list[Math.floor(f.list.length / 2)]);
  }
  for (const f of all) if (!f.vertical && find(f.a) !== find(f.b)) addDoor(f, f.list[Math.floor(f.list.length / 2)]);
  const taken = (c) => wall[c * 6 + 2] === 2 || wall[c * 6 + 3] === 2;
  for (const f of all) if (f.vertical && find(f.a) !== find(f.b)) addDoor(f, f.list.find(([c, d]) => !taken(c) && !taken(neighbour(c, d))) || f.list[0]);

  if (shapes) for (const r of rooms) if (r.spec?.gate) openWalls({ DIRS, wall, neighbour, room }, r, gateOf(shapes, r, centre(r.cells[0])));

  // --- fine voxels: hardness for ballistics, seal for air ----------------------
  const VX = nx * SUB, VY = ny * SUB, VZ = nz * SUB;
  const vs = [CELL[0] / SUB, CELL[1] / SUB, CELL[2] / SUB];
  const hard = new Uint8Array(VX * VY * VZ), seal = new Uint8Array(VX * VY * VZ);
  const CITADEL = new Set(['reactor', 'magazine', 'cic', 'engine']);
  for (let c = 0; c < count; c++) {
    if (room[c] < 0) continue;
    const [x, y, z] = xyz(c), h = CITADEL.has(rooms[room[c]].type) ? Math.round(spec.armor * .4) : 13;
    for (let d = 0; d < 6; d++) {
      if (!wall[c * 6 + d]) continue;
      const ax = d >> 1, fix = d & 1 ? 0 : SUB - 1;
      for (let i = 0; i < SUB; i++) for (let j = 0; j < SUB; j++) {
        const o = ax === 0 ? [fix, i, j] : ax === 1 ? [i, fix, j] : [i, j, fix];
        const v = x * SUB + o[0] + VX * (y * SUB + o[1] + VY * (z * SUB + o[2]));
        hard[v] = Math.max(hard[v], h); seal[v] = 1;
      }
    }
  }

  const b = new GeoBuilder(rand), bi = new GeoBuilder(rand);   // outside and inside are separate buffers
  // every armoured triangle leaves its hardness in the voxels it runs through
  for (const src of [b, bi]) src.onTri = (i, j, k, h, layer) => {
    const P = src.pos.a, ax = P[i * 3], ay = P[i * 3 + 1], az = P[i * 3 + 2], bx = P[j * 3] - ax, by = P[j * 3 + 1] - ay, bz = P[j * 3 + 2] - az, cx = P[k * 3] - ax, cy = P[k * 3 + 1] - ay, cz = P[k * 3 + 2] - az, dx = P[k * 3] - P[j * 3], dy = P[k * 3 + 1] - P[j * 3 + 1], dz = P[k * 3 + 2] - P[j * 3 + 2];
    let e = Math.sqrt(Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, dx * dx + dy * dy + dz * dz)) / .55; if (Math.abs(e - Math.round(e)) < 1e-9) e = Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz), Math.hypot(dx, dy, dz)) / .55;
    const n = Math.min(24, Math.max(1, Math.ceil(e))), s = layer === HULL, ox = org[0], oy = org[1], oz = org[2], sx = vs[0], sy = vs[1], sz = vs[2];
    for (let u = 0; u <= n; u++) { const fu = u / n, qx = ax + bx * fu, qy = ay + by * fu, qz = az + bz * fu; for (let v = 0; v <= n - u; v++) {
      const fv = v / n, x = Math.floor((qx + cx * fv - ox) / sx), y = Math.floor((qy + cy * fv - oy) / sy), z = Math.floor((qz + cz * fv - oz) / sz);
      if (x < 0 || y < 0 || z < 0 || x >= VX || y >= VY || z >= VZ) continue; const w = x + VX * (y + VY * z); if (h > hard[w]) hard[w] = h; if (s) seal[w] = 1;
    } }
  };

  // --- hull panels: enumerate first so every touched cell exists ----------------
  const zMin = shapes ? bound[4] + 1 : Math.min(...vols.map((v) => v.stations[0].z)), zMax = shapes ? bound[5] - 1 : Math.max(...vols.map((v) => v.stations.at(-1).z));
  const L = shapes ? Math.max(zMax - zMin, bound[1] - bound[0] - 2) : zMax - zMin;
  const panels = [];
  const touch = (p) => { const c = cellAt(p); if (c >= 0 && type[c] === TYPE.NONE) type[c] = TYPE.FRAME; };
  const pushPanel = (vol, q, ref, info) => {
    const o = outward(q, ref); if (!o) return;
    const area = len(cross(sub(o.q[2], o.q[0]), sub(o.q[3], o.q[1]))) / 2;
    if (area < (shapes ? .05 : .15)) return;
    const c0 = mad(o.m, o.n, .25);
    if (!shapes && inside(c0[0], c0[1], c0[2], .05, vol)) return;
    panels.push({ ...o, vol, ...info });
  };
  if (shapes) shapePanels({ rand, shapes, inside }, pushPanel);
  for (const vol of vols) {
    const S = vol.stations;
    const main = !!vol.trench;
    for (let k = 0; k + 1 < S.length; k++) {
      const r0 = ring(vol, S[k]), r1 = ring(vol, S[k + 1]);
      const dz = S[k + 1].z - S[k].z, nzp = Math.max(1, Math.round(dz / 4));
      const refA = [vol.cx, (S[k].yT + S[k].yB) / 2, S[k].z], refB = [vol.cx, (S[k + 1].yT + S[k + 1].yB) / 2, S[k + 1].z];
      for (let f = 0; f < 8; f++) {
        const g = (f + 1) % 8;
        const q = [r0[f], r1[f], r1[g], r0[g]];
        const w = Math.max(len(sub(r0[f], r0[g])), len(sub(r1[f], r1[g])));
        const ns = Math.max(1, Math.round(w / 3.5));
        for (let r = 0; r < ns; r++) {
          let i = 0;
          while (i < nzp) {
            const zc = S[k].z + (i + .5) / nzp * dz;
            const bayRow = ns >= 3 ? r > 0 && r < ns - 1 : ns === 2 ? r === (f === 1 ? 1 : 0) : false;
            const group = Math.floor((zc - zMin) / 26);
            const bay = main && (f === 1 || f === 5) && bayRow && dz > 8 && zc > zMin + L * .22 && zc < zMax - L * .1 && (group * 7 + spec.seed) % 3 !== 0;
            const span = bay ? 1 : Math.min(nzp - i, rand.pick([1, 1, 2, 2, 3]));
            const p = sub4(q, i / nzp, (i + span) / nzp, r / ns, (r + 1) / ns);
            pushPanel(vol, p, mix(refA, refB, (i + span / 2) / nzp), { face: f, bay, end: false, span });
            i += span;
          }
        }
      }
    }
    for (const end of [0, 1]) {
      const s = S[end ? S.length - 1 : 0], R = ring(vol, s);
      if (vol.frontMouth && !end) continue;
      const ref = [vol.cx, (s.yT + s.yB) / 2, s.z + (end ? -3 : 3)];
      for (const q of [[R[7], R[0], R[1], R[6]], [R[6], R[1], R[2], R[5]], [R[5], R[2], R[3], R[4]]]) {
        const w = Math.max(len(sub(q[0], q[1])), len(sub(q[3], q[2]))), h = len(sub(q[0], q[3]));
        const a = Math.max(1, Math.round(w / 4)), d = Math.max(1, Math.round(h / 3.5));
        for (let i = 0; i < a; i++) for (let j = 0; j < d; j++) pushPanel(vol, sub4(q, i / a, (i + 1) / a, j / d, (j + 1) / d), ref, { face: end ? 9 : 8, bay: false, end: !!end, span: 1 });
      }
    }
  }
  for (const p of panels) for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    const s = sub4(p.q, i / 4, i / 4, j / 4, j / 4)[0]; touch(mad(s, p.n, -.12));
  }
  const nearestCell = (p) => {
    const c = cellAt(p); if (c >= 0 && type[c]) return c;
    let best = -1, bd = 1e9;
    const X = Math.floor((p[0] - org[0]) / CELL[0]), Y = Math.floor((p[1] - org[1]) / CELL[1]), Z = Math.floor((p[2] - org[2]) / CELL[2]);
    for (let z = Math.max(0, Z - 3); z <= Math.min(nz - 1, Z + 3); z++) for (let y = Math.max(0, Y - 3); y <= Math.min(ny - 1, Y + 3); y++) for (let x = Math.max(0, X - 3); x <= Math.min(nx - 1, X + 3); x++) {
      const k = at(x, y, z); if (!type[k]) continue;
      const q = centre(k), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < bd) { bd = d; best = k; }
    }
    return best;
  };

  // structure outside the hull: its cells have to exist before anything looks for the nearest one
  const thin = new Uint8Array(count), bare = new Uint8Array(count), kit = shapes && new Kit({ b, rand, org, CELL, at, n: spec.n, type, thin, cellAt, nearestCell });
  if (shapes) kit.run(spec.parts || []);

  const march = (p, i, s) => { const e = bound[i * 2 + (s > 0 ? 1 : 0)]; let x = (p[i] - e) * s > 0 ? e : p[i]; for (; (x - bound[i * 2 + (s > 0 ? 0 : 1)]) * s > 0; x -= s * .25) { p[i] = x; if (inside(p[0], p[1], p[2])) { for (let k = 0; k < 5; k++) { p[i] = x + s * .05; if (!inside(p[0], p[1], p[2])) break; x += s * .05; } return x; } } return null; };
  const surfaceY = shapes ? (x, z, s, from) => march([x, from ?? s * 1e3, z], 1, s) : (x, z, s) => { for (let y = s > 0 ? 40 : -40; Math.abs(y) < 41; y -= s * .1) if (inside(x, y, z)) return y; return null; };
  const surfaceX = shapes ? (y, z, s) => march([s * 1e3, y, z], 0, s) : (y, z, s) => { for (let x = s * 48; x * s > -1; x -= s * .1) if (inside(x, y, z)) return x; return null; };
  const surfaceZ = shapes ? (x, y, s) => march([x, y, s * 1e3], 2, s) : (x, y, s) => { for (let z = s * 160; Math.abs(z) < 161; z -= s * .1) if (inside(x, y, z)) return z; return null; };

  // --- hull geometry -------------------------------------------------------------
  const stripeAt = zMin + L * .3;
  const mountsFlat = [];
  /** All copies of a turret or launcher entry: [x, z, up, height to look from]. */
  const placesOf = (t) => (shapes ? copies(t).map((m) => { const p = apply(m, [t.x, t.y ?? 0, t.z]), up = (t.side === 'top' ? 1 : -1) * m[4]; return [p[0], p[2], up, t.y === undefined ? undefined : p[1]]; }) : (t.m ? [1, -1] : [1]).map((s) => [t.x * s, t.z, t.side === 'top' ? 1 : -1]));
  for (const t of spec.turrets) for (const [x, z, up] of placesOf(t)) mountsFlat.push([x, z, up > 0 ? 'top' : 'bottom']);
  const clearOf = (p, n) => Math.abs(n[1]) < .5 || !mountsFlat.some(([x, z, side]) => (side === 'top') === (n[1] > 0) && Math.hypot(p[0] - x, p[2] - z) < 8);
  const windowAt = (p, n, w, h) => {
    const c = nearestCell(mad(p, n, -.4)); if (c < 0) return;
    const U = Math.abs(n[2]) > .8 ? [1, 0, 0] : norm(cross([0, 1, 0], n)), V = cross(n, U);
    b.begin(c, GREEBLE, MAT.DARK); b.obox(mad(p, n, .08), U, V, n, w + .1, h + .1, .1);
    b.begin(c, GREEBLE, MAT.WINDOW); const o = mad(p, n, .19);
    b.quad(mad(mad(o, U, -w), V, -h), mad(mad(o, U, w), V, -h), mad(mad(o, U, w), V, h), mad(mad(o, U, -w), V, h));
  };
  const look = shapes && { rand, org, CELL, cellAt, room, rooms, xyz };
  for (const p of panels) {
    const { q, n, m } = p, c = nearestCell(mad(m, n, -.3)), sh = p.shape, A = spec.armor * ((sh || p.vol).armor || 1), wins = sh ? windowsOn(look, p) : null;
    const U = norm(sub(q[1], q[0])), V = cross(n, U);
    const lu = len(sub(q[1], q[0])), lv = len(sub(q[3], q[0]));
    if (p.bay) {
      const back = q.map((v) => mad(v, n, -1.5));
      b.begin(c, HULL, MAT.DARK, A * .7); b.quad(...back);
      b.begin(c, HULL, MAT.DARK, 0);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(q[j], q[i], back[i], back[j], 160); }
      const zd = sh ? U : [0, 0, 1], up = norm(cross(zd, n)), mid = mad(m, n, -.85), half = Math.max(lu, lv) * .5;
      const w = Math.min(lu, lv);
      for (let i = 0; i < 3; i++) {
        const o = mad(mid, up, (i - 1) * w * .28), r = rand.pick([.22, .34, .5]);
        b.begin(c, GREEBLE, rand.pick([MAT.PIPE, MAT.STEEL, MAT.MACHINE]), 12);
        b.cyl(mad(o, zd, -2.05), mad(o, zd, 2.05), r, r, 8, false, false);
        if (r > .3) for (const e of [-1.3, 0, 1.3]) b.cyl(mad(o, zd, e - .1), mad(o, zd, e + .1), r * 1.14, r * 1.14, 8);
      }
      b.begin(c, GREEBLE, MAT.MACHINE, 12);
      for (let i = 0; i < 3; i++) b.obox(mad(mad(mad(m, n, -1.2), zd, rand.range(-1.7, 1.7)), up, rand.range(-.4, .4) * w), up, n, zd, rand.range(.15, .4), rand.range(.15, .5), rand.range(.2, .6));
      if (rand.chance(.6)) { b.begin(c, GREEBLE, MAT.HAZARD); const o = mad(mad(m, n, -.15), up, -w * .3); b.obox(o, up, n, zd, .035, .035, 2); b.obox(mad(o, up, .5), up, n, zd, .035, .035, 2); for (const e of [-1.6, 0, 1.6]) b.obox(mad(mad(o, up, .25), zd, e), up, n, zd, .28, .03, .03); }
    } else if (sh?.glass?.includes(sh.r ? p.row : p.face)) {   // panes in a steel frame
      b.begin(c, HULL, MAT.DARK, A * .35); b.quad(...q.map((v) => mad(v, n, -.1))); const gu = Math.max(1, Math.round(lu / 2)), gv = Math.max(1, Math.round(lv / 2)), draw = b.rand; b.rand = () => { let r; do r = draw(); while (r < .34 || (r * 37 % 1) * (r * 91 % 1) < .3); return r; };   // the shader lights windows by seed, a greenhouse is lit all over
      for (let i = 0; i < gu; i++) for (let j = 0; j < gv; j++) { b.begin(c, GREEBLE, MAT.WINDOW); b.quad(...sub4(q, (i + .05) / gu, (i + .95) / gu, (j + .05) / gv, (j + .95) / gv).map((v) => mad(v, n, .02))); }
      b.end(); b.rand = draw;
      b.begin(c, GREEBLE, MAT.PAINT2, 6); for (const [e, f] of [[q[0], q[1]], [q[1], q[2]]]) { const D = norm(sub(f, e)); b.obox(mix(e, f, .5), D, n, cross(D, n), len(sub(f, e)) / 2, .12, .1, true); }
    } else {
      b.begin(c, HULL, MAT.DARK, A); b.quad(...q.map((v) => mad(v, n, -.1)));
      const own = p.vol.mat, mat = () => (own ? own[rand.chance(.14) ? 1 : 0] : p.end ? rand.pick([MAT.DARK, MAT.PAINT2, MAT.STEEL]) : p.stripe ? MAT.STRIPE : rand.chance(sh?.dark ?? .13) ? MAT.PAINT2 : MAT.PAINT);
      const pl = (u0, u1, v0, v1, h = rand.range(.02, .16)) => { b.begin(c, HULL, mat(), A); return b.plate(...sub4(q, u0, u1, v0, v1), n, h, .045, .07); };
      const k = rand();
      if (lu < 2 || lv < 1.6 || k < .5 || wins || sh?.smooth) pl(0, 1, 0, 1);
      else if (k < .68) { const t = rand.range(.3, .7); pl(0, 1, 0, t); pl(0, 1, t, 1); }
      else if (k < .84) { const t = rand.range(.25, .75); pl(0, t, 0, 1); pl(t, 1, 0, 1); }
      else if (k < .93) { const t = rand.range(.3, .7), s = rand.range(.3, .7); pl(0, t, 0, s); pl(t, 1, 0, s); pl(0, 1, s, 1); }
      else {
        pl(0, .2, 0, 1); pl(.8, 1, 0, 1); pl(.2, .8, 0, .2); pl(.2, .8, .8, 1);
        b.begin(c, GREEBLE, MAT.STEEL, 0);
        for (let i = 0; i < 5; i++) { const o = sub4(q, .5, .5, .27 + i * .115, .27 + i * .115)[0]; b.obox(mad(o, n, -.02), U, norm(add(n, mul(V, .7))), cross(U, norm(add(n, mul(V, .7)))), lu * .28, .02, .14); }
      }
      // surface equipment
      const flat = clearOf(m, n) && lu > 2.5 && lv > 2 && !wins && !sh?.smooth;
      for (let rep = flat ? rand.pick(p.end ? [1, 2, 2] : [0, 0, 1, 1, 2]) : 0; rep > 0; rep--) {
        const o = mad(mad(mad(m, n, .1), U, rand.range(-.25, .25) * lu), V, rand.range(-.25, .25) * lv);
        const kind = rand();
        if (kind < .28) { b.begin(c, GREEBLE, MAT.PAINT2, 8); b.taper(o, U, n, mul(V, -1), rand.range(.5, 1.1), rand.range(.4, .9), rand.range(.3, .8), .8, .75); b.begin(c, GREEBLE, MAT.DARK); b.obox(mad(o, U, .9), U, n, V, .25, .2, .35); }
        else if (kind < .48) { b.begin(c, GREEBLE, MAT.STEEL, 4); b.cyl(o, mad(o, n, .16), .62, .56, 12, false); b.begin(c, GREEBLE, MAT.HAZARD); b.obox(mad(o, n, .2), U, n, V, .3, .04, .05); }
        else if (kind < .72) { const r = rand.range(.07, .14), k2 = rand.int(2, 4); b.begin(c, GREEBLE, MAT.PIPE, 3); for (let i = 0; i < k2; i++) { const s = mad(m, V, (i - k2 / 2) * r * 3.2); b.cyl(mad(mad(s, n, r + .12), U, -lu * .46), mad(mad(s, n, r + .12), U, lu * .46), r, r, 6); } }
        else if (kind < .86) { b.begin(c, GREEBLE, MAT.DARK, 4); b.obox(mad(o, n, .12), U, n, V, .9, .16, .55); b.begin(c, GREEBLE, MAT.STEEL); for (let i = -3; i <= 3; i++) b.obox(mad(mad(o, n, .3), U, i * .24), U, n, V, .05, .05, .5); }
        else { b.begin(c, GREEBLE, MAT.STEEL, 3); b.cyl(o, mad(o, n, .5), .3, .3, 8); b.begin(c, GREEBLE, MAT.PAINT2); b.cyl(mad(o, n, .5), mad(o, n, .95), .5, .22, 10); }
      }
      if (p.vol.bridge && n[1] > .9 && rand.chance(.5)) { const h = rand.range(1.5, 5); b.begin(c, GREEBLE, MAT.STEEL); b.cyl(m, mad(m, n, h), .07, .025, 5); }
      if (wins) for (const [v, vn, w, h] of wins) windowAt(v, vn, w, h);
      if (rand.chance(.05)) { b.begin(c, GREEBLE, MAT.NAV); b.obox(mad(m, n, .16), U, n, V, .1, .06, .1); }
    }
    // inner skin and ribs, only drawn once the hull is open
    const inn = q.map((v) => mad(v, n, p.bay ? -1.62 : -.55));
    bi.begin(c, INTERIOR, MAT.MACHINE); bi.quad(inn[0], inn[3], inn[2], inn[1], 120);
    bi.begin(c, INTERIOR, MAT.STEEL, 0);
    for (const e of [0, 1]) {
      const a0 = mix(inn[0], inn[1], e), a1 = mix(inn[3], inn[2], e);
      const D = sub(a1, a0), l = len(D); if (l < .5) continue;
      bi.obox(mad(mix(a0, a1, .5), n, -.16), norm(D), n, norm(cross(norm(D), n)), l / 2, .17, .09);
    }
  }

  // --- windows ---------------------------------------------------------------------
  const HAB = new Set(['crew', 'mess', 'medbay', 'corridor', 'bridge', 'workshop', 'cic', 'life']);
  for (let c = 0; c < count && !shapes; c++) {
    if (room[c] < 0 || !HAB.has(rooms[room[c]].type)) continue;
    const p = centre(c), y = p[1] + .35;
    for (const s of [-1, 1]) {
      const n = neighbour(c, s > 0 ? 0 : 1); if (n >= 0 && room[n] >= 0) continue;
      const x = surfaceX(y, p[2], s); if (x === null || Math.abs(x - p[0]) > 7) continue;
      const x2 = surfaceX(y + .4, p[2], s), xz = surfaceX(y, p[2] + .8, s); if (x2 === null || xz === null) continue;
      const nn = norm([1 * s, -(x2 - x) / .4 * s * s, -(xz - x) / .8]); if (Math.abs(nn[0]) < .5) continue;
      const big = rooms[room[c]].type === 'bridge';
      for (const o of big ? [-1.4, 0, 1.4] : rand.chance(.7) ? [-.9, .3] : [0]) windowAt([x + (xz - x) / .8 * o, y, p[2] + o], [nn[0] * 1, nn[1], nn[2]], big ? .6 : .32, big ? .42 : .2);
    }
  }
  for (const v of vols) if (v.bridge) {
    const s = v.stations[1], y = lerp(s.s1, s.yT, .35) - .25;
    for (let x = -s.wt * .85; x <= s.wt * .85 + .01; x += s.wt * 1.7 / 5) {
      let z = null; for (let k = v.stations[0].z - 2; k < s.z + 4; k += .05) if (insideVol(v, x, y, k)) { z = k; break; }
      let z2 = null; for (let k = v.stations[0].z - 2; k < s.z + 4; k += .05) if (insideVol(v, x, y + .4, k)) { z2 = k; break; }
      if (z !== null && z2 !== null) windowAt([x, y, z], norm([0, (z2 - z) / .4, -1]), s.wt * .14, .45);
    }
    // sensor mast
    const t = v.stations[2], z0 = lerp(s.z, t.z, .55), top = lerp(s.yT, t.yT, .55), c = nearestCell([0, top - 1, z0]);
    const k = clamp(L / 180, .5, 1.3);
    b.begin(c, GREEBLE, MAT.PAINT2, 10); b.taper([0, top, z0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1.5 * k, 1.9 * k, 3.4 * k, .5, .5);
    b.begin(c, GREEBLE, MAT.DARK, 4); b.box(0, top + 3.7 * k, z0, 2 * k, .16 * k, .5 * k);
    b.begin(c, GREEBLE, MAT.PAINT, 4); b.obox([0, top + 4.8 * k, z0 - .2], [1, 0, 0], norm([0, 1, .15]), norm([0, -.15, 1]), 1.7 * k, .9 * k, .12 * k);
    b.begin(c, GREEBLE, MAT.STEEL); b.cyl([0, top + 3.4 * k, z0], [0, top + 8 * k, z0], .16 * k, .06 * k, 6);
    b.begin(c, GREEBLE, MAT.STEEL); for (const e of [-1, 1]) { b.cyl([e * 1.8 * k, top + 3.6 * k, z0], [e * 1.8 * k, top + 6.4 * k, z0], .06, .03, 5); b.box(e * .7 * k, top + 6.4 * k, z0, .7 * k, .05, .06); }
    b.begin(c, GREEBLE, MAT.NAV); b.box(0, top + 8 * k, z0, .13, .13, .13);
    for (const e of [-1, 1]) { b.begin(c, GREEBLE, MAT.PAINT, 3); b.cyl([e * s.wt * .7, top, z0 + 3 * k], [e * s.wt * .7, top + .9 * k, z0 + 3 * k], .75 * k, .7 * k, 12); b.cyl([e * s.wt * .7, top + .9 * k, z0 + 3 * k], [e * s.wt * .7, top + 1.35 * k, z0 + 3 * k], .7 * k, .25 * k, 12); }
  }

  // --- mounts, launchers, engines, thrusters, hangar mouths ------------------------------
  const RAD = { pdc: 1.05, cannon: 2.5, rail: 3, heavy: 5.2, beam: 5.6 }, A = spec.armor;
  const mounts = [], missiles = [], tubes = [], rcs = [], hangars = [];
  for (const t of spec.turrets) for (const [x, tz, up, from] of placesOf(t)) {
    const y = surfaceY(x, tz, up, from); if (y === null) { console.warn(`${id}: turret off hull`, t); continue; }
    const c = nearestCell([x, y - up * .5, tz]), r = RAD[t.t], lift = t.t === 'pdc' ? .5 : .7;
    b.begin(c, GREEBLE, MAT.PAINT2, A * .8); b.cyl([x, y - up * 1.4, tz], [x, y + up * lift, tz], r * 1.12, r, 20, false);
    b.begin(c, GREEBLE, MAT.DARK); b.cyl([x, y + up * lift * .4, tz], [x, y + up * (lift * .4 + .16), tz], r * 1.15, r * 1.15, 20);
    mounts.push({ type: t.t, pos: [x, y + up * lift, tz], up, cell: c, arc: t.arc });
  }
  if (shapes) for (const g of spec.vls || []) for (const m of copies(g)) for (let i = 0; i < g.cols; i++) for (let j = 0; j < g.rows; j++) {
    const u = (g.side === 'top' ? 1 : -1) * m[4], [x, y0, z] = apply(m, [g.x + (i - (g.cols - 1) / 2) * 1.7, g.y ?? 0, g.z + (j - (g.rows - 1) / 2) * 1.8]), y = surfaceY(x, z, u, g.y === undefined ? undefined : y0); if (y === null) continue;
    const c = nearestCell([x, y - u * .4, z]), X = apply(m, [1, 0, 0]), Z = apply(m, [0, 0, 1]), Y = [0, u, 0];
    b.begin(c, GREEBLE, MAT.DARK, 10); b.obox([x, y + u * .12, z], X, Y, Z, .78, .12, .82); b.begin(c, GREEBLE, (i + j) % 5 === 0 ? MAT.HAZARD : MAT.PAINT2, 10); b.obox([x, y + u * .26, z], X, Y, Z, .62, .05, .66);
    missiles.push({ pos: [x, y + u * .5, z], dir: [0, u, 0], cell: c });
  }
  else for (const g of spec.vls || []) {
    const up = g.side === 'top' ? 1 : -1;
    for (let i = 0; i < g.cols; i++) for (let j = 0; j < g.rows; j++) {
      const x = (i - (g.cols - 1) / 2) * 1.7, z = g.z + (g.dz || 0) + (j - (g.rows - 1) / 2) * 1.8;
      const y = surfaceY(x, z, up); if (y === null) continue;
      const c = nearestCell([x, y - up * .4, z]);
      b.begin(c, GREEBLE, MAT.DARK, 10); b.box(x, y + up * .12, z, .78, .12, .82);
      b.begin(c, GREEBLE, (i + j) % 5 === 0 ? MAT.HAZARD : MAT.PAINT2, 10); b.box(x, y + up * .26, z, .62, .05, .66);
      missiles.push({ pos: [x, y + up * .5, z], dir: [0, up, 0], cell: c });
    }
  }
  for (const t of spec.tubes || []) for (const s of t.m ? [1, -1] : [1]) {
    const x = t.x * s, z = surfaceZ(x, t.y, -1); if (z === null) continue;
    const c = nearestCell([x, t.y, z + .5]);
    b.begin(c, GREEBLE, MAT.STEEL, 20); b.cyl([x, t.y, z + 2.5], [x, t.y, z - .5], 1.05, .95, 16, false, false);
    b.begin(c, GREEBLE, MAT.DARK); b.cyl([x, t.y, z + 1.6], [x, t.y, z - .5], .72, .78, 16, false, false, true); b.cyl([x, t.y, z + 1.7], [x, t.y, z + 1.6], .8, .8, 16);
    b.begin(c, GREEBLE, MAT.STEEL); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, a2 = (i + 1) / 16 * TAU, P = (r, w) => [x + Math.cos(w) * r, t.y + Math.sin(w) * r, z - .5]; b.quad(P(.78, a2), P(.95, a2), P(.95, a), P(.78, a)); }
    tubes.push({ pos: [x, t.y, z - 1], dir: [0, 0, -1], cell: c });
  }
  const engines = spec.engines.map((e) => {
    const c = nearestCell([e.x, e.y, e.z - .6]), r = e.r, P = (z) => [e.x, e.y, e.z + z];
    b.begin(c, GREEBLE, MAT.MACHINE, 40); b.cyl(P(-1.5), P(r * .35), r * 1.02, r * .8, 24, false, false);
    b.begin(c, GREEBLE, MAT.STEEL, 40); b.cyl(P(r * .3), P(r * 1.25), r * .72, r, 28, false, false);
    for (let i = 0; i < 4; i++) { const z = r * (.42 + i * .22), rr = lerp(.76, 1.02, (z / r - .3) / .95) * r; b.begin(c, GREEBLE, MAT.DARK, 10); b.cyl(P(z), P(z + r * .07), rr, rr, 28); }
    b.begin(c, GREEBLE, MAT.NOZZLE); b.cyl(P(r * .02), P(r * 1.25), r * .42, r * .95, 28, true, false, true);
    b.begin(c, GREEBLE, MAT.NOZZLE); b.cyl(P(-.05), P(r * .06), r * .44, r * .44, 20);
    b.begin(c, GREEBLE, MAT.STEEL); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, a2 = (i + 1) / 28 * TAU, Q = (k, w) => [e.x + Math.cos(w) * k, e.y + Math.sin(w) * k, e.z + r * 1.25]; b.quad(Q(r * .95, a), Q(r, a), Q(r, a2), Q(r * .95, a2)); }
    for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU, d = [Math.cos(a), Math.sin(a), 0]; b.begin(c, GREEBLE, MAT.PIPE, 6); b.cyl(mad(P(-.8), d, r * 1.05), mad(P(r * .9), d, r * 1.0), .11 * r / 3 + .05, .08, 6); }
    return { pos: [e.x, e.y, e.z + r * 1.25], r, cell: c };
  });
  const midY = shapes ? 0 : (vols[0].stations[2].s1 + vols[0].stations[2].s2) / 2;
  if (!shapes) for (const f of [.12, .9]) for (const s of [-1, 1]) {
    const z = zMin + L * f, x = surfaceX(midY, z, s); if (x === null) continue;
    const c = nearestCell([x - s * .4, midY, z]);
    b.begin(c, GREEBLE, MAT.PAINT2, 6); b.taper([x - s * .1, midY, z], [0, 1, 0], [s, 0, 0], [0, 0, 1], 1.1, 1.1, .7, .75, .75);
    b.begin(c, GREEBLE, MAT.DARK); for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.cyl([x + s * .3, midY + dy * .6, z + dz * .6], [x + s * .45, midY + dy * 1.25, z + dz * 1.25], .16, .26, 8);
    rcs.push({ pos: [x + s * .6, midY, z], side: s, fore: f < .5, cell: c });
  }
  for (const r of rooms) if (r.type === 'hangar') {
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const c of r.cells) { const p = centre(c); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - CELL[i] / 2); hi[i] = Math.max(hi[i], p[i] + CELL[i] / 2); } }
    r.lo = lo; r.hi = hi;
    if (shapes) { const h = openMouth({ b, nearestCell, clear: (p) => { const c = cellAt(p); if (c >= 0 && room[c] < 0) bare[c] = 1; } }, r, gateOf(shapes, r, centre(r.cells[0])), A); if (r.spec.launch) hangars.push(h); }
    else if (r.spec.mouth === 'front') {
      const vol = vols.find((v) => v.frontMouth && Math.sign(v.cx) === Math.sign(lo[0] + hi[0])), s = vol.stations[0], P = ring(vol, s), z = s.z;
      const x0 = lo[0] + .1, x1 = hi[0] - .1, y0 = lo[1] + .1, y1 = hi[1] - .15;
      const TR = [x1, y1, z], BR = [x1, y0, z], BL = [x0, y0, z], TL = [x0, y1, z];
      const lip = (q, mt, a = A) => { const o = outward(q, [vol.cx, (s.yT + s.yB) / 2, z + 3]); if (!o) return; b.begin(nearestCell(mad(o.m, [0, 0, 1], .4)), HULL, mt, a); b.quad(...o.q); };
      const tri = (p0, p1, p2) => lip([p0, p1, p2, p2], MAT.PAINT2);
      for (const c of [[P[7], P[0], TR, TL], [P[1], P[2], BR, TR], [P[3], P[4], BL, BR], [P[5], P[6], TL, BL]]) for (let i = 0; i < 4; i++) lip(sub4(c, i / 4, (i + 1) / 4, 0, 1), i % 2 ? MAT.PAINT2 : MAT.PAINT);
      tri(P[0], P[1], TR); tri(P[2], P[3], BR); tri(P[4], P[5], BL); tri(P[6], P[7], TL);
      const zi = lo[2] + .02, cT = nearestCell([(x0 + x1) / 2, y1 + .5, z + 1]);
      for (const [p, w, e] of [[[x0, x1], y1, 1], [[x0, x1], y0, -1]]) { b.begin(cT, HULL, MAT.HAZARD, 0); const Q = [[p[0], w, z], [p[1], w, z], [p[1], w, zi], [p[0], w, zi]]; e > 0 ? b.quad(Q[0], Q[1], Q[2], Q[3]) : b.quad(Q[3], Q[2], Q[1], Q[0]); }
      for (const [x, e] of [[x0, -1], [x1, 1]]) { b.begin(cT, HULL, MAT.HAZARD, 0); const Q = [[x, y0, z], [x, y1, z], [x, y1, zi], [x, y0, zi]]; e < 0 ? b.quad(Q[0], Q[1], Q[2], Q[3]) : b.quad(Q[3], Q[2], Q[1], Q[0]); }
      b.begin(cT, GREEBLE, MAT.LAMP); b.box((x0 + x1) / 2, y1 + .12, z - .08, (x1 - x0) / 2 - .6, .09, .06); b.box(x0 - .16, (y0 + y1) / 2, z - .08, .07, (y1 - y0) / 2 - .5, .05); b.box(x1 + .16, (y0 + y1) / 2, z - .08, .07, (y1 - y0) / 2 - .5, .05);
      hangars.push({ room: r.id, pos: [(x0 + x1) / 2, (y0 + y1) / 2, z - 4], inner: [(x0 + x1) / 2, (y0 + y1) / 2 - 1, z + 34], dir: [0, 0, -1], lo, hi });
    } else {
      const x = 0, z = (lo[2] + hi[2]) / 2, y = surfaceY(x, z, -1), c = nearestCell([x, y + .4, z]);
      b.begin(c, GREEBLE, MAT.HAZARD, 10); for (const e of [-1, 1]) { b.box(e * 3.2, y - .1, z, .22, .14, 9); b.box(0, y - .1, z + e * 9, 3.3, .14, .22); }
      b.begin(c, GREEBLE, MAT.DARK, 20); for (const e of [-1, 1]) b.box(e * 1.55, y - .06, z, 1.4, .08, 8.6);
      b.begin(c, GREEBLE, MAT.LAMP); for (const e of [-1, 1]) for (let i = -3; i <= 3; i++) b.box(e * 3.5, y - .2, z + i * 2.6, .08, .06, .4);
      hangars.push({ room: r.id, pos: [x, y - 6, z], inner: [x, y - 3, z], dir: [0, -1, 0], lo, hi });
    }
  }

  // --- interior -----------------------------------------------------------------------------
  const ctx = { b: bi, rand, rooms, room, type, wall, centre, xyz, at, neighbour, cellAt, org, spec, MAT, INTERIOR, inside };
  for (let c = 0; c < count; c++) if (type[c] && !thin[c] && !bare[c]) { if (shapes && furnishStation(ctx, c)) continue; furnish(ctx, c); }

  const geo = b.finish(count), geoIn = bi.finish(count);

  // --- derived data ---------------------------------------------------------------------------
  const mass = new Float32Array(count), cellHard = new Float32Array(count);
  for (let z = 0; z < VZ; z++) for (let y = 0; y < VY; y++) for (let x = 0; x < VX; x++) {
    const h = hard[x + VX * (y + VY * z)]; if (h) cellHard[at(x >> 2, y >> 2, z >> 2)] += h;
  }
  let total = 0;
  for (let c = 0; c < count; c++) if (type[c]) {
    const t = room[c] >= 0 ? rooms[room[c]].type : null;
    mass[c] = (t === 'reactor' || t === 'engine' ? 38e3 : t === 'magazine' ? 30e3 : t === 'hangar' ? 5e3 : 11e3) + cellHard[c] * 6; if (thin[c]) mass[c] = 700 + cellHard[c] * 4; total += mass[c];
    if (cellHard[c] < 40) cellHard[c] = thin[c] ? 24 : 40;
  }
  // every frame cell shows the lights of the nearest room
  const litBy = room.slice(); let front = [];
  for (let c = 0; c < count; c++) if (room[c] >= 0) front.push(c);
  while (front.length) { const next = []; for (const c of front) for (let d = 0; d < 6; d++) { const n = neighbour(c, d); if (n >= 0 && type[n] && litBy[n] < 0) { litBy[n] = litBy[c]; next.push(n); } } front = next; }
  for (const r of rooms) { r.volume = r.cells.length * CELL[0] * CELL[1] * CELL[2] * .85; r.centre = mul(r.cells.map(centre).reduce(add), 1 / r.cells.length); }
  let radius = 0;
  const cells = [];
  for (let c = 0; c < count; c++) if (type[c]) { cells.push(c); radius = Math.max(radius, len(centre(c)) + 3.5); }

  // where the hull number goes: the smoothest stretch of the outer flank, found by sampling the painted plating
  function markRect() {
    const h = clamp(L * .027, 1.9, 6), w = h * 4.2, NZ = Math.ceil(L) + 2, NY = Math.ceil(ny * CELL[1]) + 2, X = new Float32Array(NZ * NY), P = geo.position, N = geo.normal, I = geo.index, y0 = org[1];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2]; if (N[a * 4] < 100 || geo.aux[a * 4 + 3] > 1) continue;
      const ez = Math.max(Math.abs(P[a * 3 + 2] - P[b * 3 + 2]), Math.abs(P[a * 3 + 2] - P[c * 3 + 2])), ey = Math.max(Math.abs(P[a * 3 + 1] - P[b * 3 + 1]), Math.abs(P[a * 3 + 1] - P[c * 3 + 1])), n = Math.min(10, Math.ceil(Math.max(ez, ey) * 1.6) + 1);
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, r = v / n, q = 1 - s - r, at = (k) => P[a * 3 + k] * q + P[b * 3 + k] * s + P[c * 3 + k] * r, k = Math.floor(at(2) - zMin) + NZ * Math.floor(at(1) - y0), x = at(0); if (k >= 0 && k < X.length && x > X[k]) X[k] = x; }
    }
    let best = -1e9, out = [0, 0, 0, 0]; const W = Math.ceil(w), H = Math.ceil(h);
    for (let z = Math.floor(L * .07); z < L * .8 - W; z++) for (let y = 0; y < NY - H; y++) {
      const z0 = zMin + z; if (z0 < stripeAt + 7 && z0 + W > stripeAt - 5) continue; let sum = 0, sq = 0, hit = 0;
      for (let i = 0; i < W; i++) for (let k = 0; k < H; k++) { const x = X[z + i + NZ * (y + k)]; if (x > 0) { hit++; sum += x; sq += x * x; } }
      if (hit < W * H * .8) continue; const m = sum / hit, dev = Math.sqrt(Math.max(0, sq / hit - m * m)), score = hit / (W * H) * 6 - dev * 5 + m * .35 - z / L * 5; if (score > best) { best = score; out = [z0, z0 + w, y0 + y, y0 + y + h]; }
    }
    return out;
  }
  const cls = {
    id, spec, name: spec.name, kind: spec.kind, n: [nx, ny, nz], org, count, cells, type, room, rooms, doors, wall, litBy, mass, totalMass: total, cellHard,
    hard, seal, vdim: [VX, VY, VZ], vs, geo, geoIn, mounts, missiles, tubes, engines, rcs, hangars, radius, length: L, zMin, zMax, band: shapes ? spec.band || [1, 0, 1, 0] : [stripeAt - 3, stripeAt + 3, stripeAt + 4.2, stripeAt + 5], mark: shapes ? spec.mark || [1, 0, 1, 0] : markRect(),
    docks: shapes ? placeDocks(spec.docks) : [], thin: shapes ? thin : null, flares: kit?.flares || [],
    at, xyz, centre, cellAt, neighbour, surfaceX, surfaceY, surfaceZ, inside,
  };
  cache.set(id, cls);
  return cls;
}
