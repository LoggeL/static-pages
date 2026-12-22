import { add, cross, mad, mul, norm, TAU } from '../math.js';

const DIRV = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** A crew member in a vacuum-rated working suit, about 1.8 m. */
export function person(b, c, layer, MAT, o, yaw, seated = false) {
  const X = [Math.cos(yaw), 0, -Math.sin(yaw)], Z = [Math.sin(yaw), 0, Math.cos(yaw)], Y = [0, 1, 0];
  const at = (x, y, z) => mad(mad(mad(o, X, x), Y, y), Z, z), h = seated ? -.42 : 0;
  const limb = (p0, p1, r0, r1) => b.cyl(at(...p0), at(...p1), r0, r1, 6, true, true);
  b.begin(c, layer, MAT.FABRIC);
  b.taper(at(0, .9 + h, 0), X, Y, Z, .17, .11, .56, 1.22, 1.05);
  b.taper(at(0, .84 + h, 0), X, Y, Z, .17, .12, .1, 1, 1);
  for (const s of [-1, 1]) {
    if (seated) { limb([s * .1, .5, 0], [s * .12, .52, -.46], .09, .075); limb([s * .12, .52, -.46], [s * .12, .06, -.42], .075, .055); b.obox(at(s * .12, .05, -.49), X, Y, Z, .055, .045, .13); }
    else { limb([s * .1, .88, 0], [s * .115, .46, -.02], .095, .075); limb([s * .115, .46, -.02], [s * .12, .06, .02], .072, .055); b.obox(at(s * .12, .045, -.05), X, Y, Z, .055, .045, .13); }
    limb([s * .23, 1.4 + h, 0], [s * .29, 1.12 + h, -.05], .065, .052); limb([s * .29, 1.12 + h, -.05], [s * .2, .98 + h, -.3], .05, .04);
  }
  b.begin(c, layer, MAT.STRIPE); b.obox(at(0, 1.24 + h, -.005), X, Y, Z, .185, .05, .128); b.obox(at(0, 1.2 + h, .17), X, Y, Z, .13, .2, .06);
  b.begin(c, layer, MAT.PAINT); b.cyl(at(0, 1.47 + h, 0), at(0, 1.6 + h, 0), .1, .14, 8, false, false); b.cyl(at(0, 1.6 + h, 0), at(0, 1.72 + h, 0), .14, .12, 8, false, false); b.cyl(at(0, 1.72 + h, 0), at(0, 1.79 + h, 0), .12, .05, 8, false);
  b.begin(c, layer, MAT.WINDOW); b.obox(at(0, 1.62 + h, -.105), X, Y, Z, .085, .055, .045);
}

/** Fill one structural cell with floor, walls and whatever belongs in its room. */
export function furnish(g, c) {
  const { b, rand, rooms, room, wall, centre, MAT, INTERIOR: I } = g;
  const [cx, cy, cz] = centre(c);
  if (room[c] < 0) { frameCell(g, c, cx, cy, cz); return; }
  const R = rooms[room[c]], t = R.type;
  const y0 = cy - 1.6, y1 = cy + 1.6, x0 = cx - 2, x1 = cx + 2, z0 = cz - 2, z1 = cz + 2;
  const W = (d) => wall[c * 6 + d];
  const big = t === 'hangar' || t === 'engine' || t === 'reactor';

  // floor and ceiling, with an opening for ladders
  const slab = (y, up, hole) => {
    b.begin(c, I, up ? (t === 'hangar' ? MAT.DECK : MAT.FLOOR) : MAT.MACHINE);
    const Q = (a, e, f, h, k) => (up ? b.quad([a, y, h], [e, y, h], [e, y, f], [a, y, f], k) : b.quad([a, y, f], [e, y, f], [e, y, h], [a, y, h], k));
    if (!hole) { Q(x0, x1, z0, z1, 235); return; }
    Q(x0, x1, z0, cz - .65, 235); Q(x0, x1, cz + .65, z1, 235); Q(x0, cx - .65, cz - .65, cz + .65, 235); Q(cx + .65, x1, cz - .65, cz + .65, 235);
    b.begin(c, I, MAT.HAZARD); for (const s of [-1, 1]) { b.box(cx + s * .7, y + (up ? .03 : -.03), cz, .06, .04, .76); b.box(cx, y + (up ? .03 : -.03), cz + s * .7, .76, .04, .06); }
  };
  if (W(3)) slab(y0 + .08, true, W(3) === 2);
  if (W(2)) slab(y1 - .12, false, W(2) === 2);
  if (W(2) === 2) { b.begin(c, I, MAT.STEEL); for (const s of [-1, 1]) b.box(cx + s * .26, cy + .1, cz + .55, .03, 1.65, .03); for (let i = 0; i < 10; i++) b.box(cx, y0 + .3 + i * .33, cz + .55, .26, .018, .018); }
  if (W(3) === 2) { b.begin(c, I, MAT.STEEL); for (const s of [-1, 1]) b.box(cx + s * .26, y0 + .5, cz + .55, .03, .5, .03); }

  // walls
  const solid = [];
  for (const d of [0, 1, 4, 5]) {
    const w = W(d); if (!w) continue;
    const D = DIRV[d], N = mul(D, -1), T = cross([0, 1, 0], N);
    const P = (u, y, off = .1) => { const o = [cx + D[0] * (2 - off), 0, cz + D[2] * (2 - off)]; return [o[0] + T[0] * u, y, o[2] + T[2] * u]; };
    const quad = (u0, u1, a, e, ao = 225) => b.quad(P(u0, a), P(u1, a), P(u1, e), P(u0, e), ao);
    b.begin(c, I, big ? MAT.MACHINE : MAT.WALL);
    if (w === 2) {
      quad(-2, -.72, y0, y1); quad(.72, 2, y0, y1); quad(-.72, .72, y0 + 2.38, y1);
      b.begin(c, I, big || t === 'magazine' ? MAT.HAZARD : MAT.STEEL);
      for (const s of [-1, 1]) b.obox(P(s * .8, y0 + 1.2, .06), T, [0, 1, 0], N, .09, 1.2, .14);
      b.obox(P(0, y0 + 2.45, .06), T, [0, 1, 0], N, .89, .09, .14);
      b.begin(c, I, MAT.SCREEN); b.obox(P(1.15, y0 + 1.35, .08), T, [0, 1, 0], N, .1, .15, .03);
    } else {
      solid.push({ d, D, N, T, P });
      quad(-2, 2, y0, y1);
      if (t === 'hangar') {
        b.begin(c, I, MAT.STEEL, 6); b.obox(P(-1.9, cy, .15), T, [0, 1, 0], N, .14, 1.6, .22);
        if (W(3)) { b.begin(c, I, MAT.HAZARD); b.obox(P(0, y0 + .5, .16), T, [0, 1, 0], N, 1.8, .06, .05); }
      } else {
        b.begin(c, I, big ? MAT.MACHINE : MAT.WALL);
        for (const s of [-1, 1]) b.plate(P(s * .97 - .9, y0 + .4), P(s * .97 + .9, y0 + .4), P(s * .97 + .9, y1 - .5), P(s * .97 - .9, y1 - .5), N, .05, .03, .04);
        b.begin(c, I, MAT.DARK); b.obox(P(0, y0 + .2, .1), T, [0, 1, 0], N, 2, .12, .05);
      }
    }
  }

  // light fittings and overhead runs
  if (W(2)) {
    const along = t === 'corridor';
    b.begin(c, I, MAT.LAMP);
    if (t === 'hangar') { b.box(cx, y1 - .3, cz, 1.4, .06, .16); } else b.box(cx + (W(2) === 2 ? 1.2 : 0), y1 - .17, cz, along ? .16 : .55, .04, along ? .8 : .18);
    b.begin(c, I, MAT.PIPE); const s = rand.chance(.5) ? 1 : -1;
    for (let i = 0; i < 3; i++) b.cyl([cx + s * (1.45 + i * .16), y1 - .24, z0], [cx + s * (1.45 + i * .16), y1 - .24, z1], .055, .055, 5, false, false);
    b.begin(c, I, MAT.STEEL); b.box(cx - s * 1.35, y1 - .3, cz, .32, .15, 2, false);
  }
  const free = (k = 0) => solid[k % (solid.length || 1)];
  const wallBox = (w, m, u, y, dep, hu, hy, hd, hard = 3) => { b.begin(c, I, m, hard); b.obox(w.P(u, y0 + y, dep), w.T, [0, 1, 0], w.N, hu, hy, hd); };

  switch (t) {
    case 'corridor': {
      for (const w of solid) if (rand.chance(.6)) {
        b.begin(c, I, MAT.STEEL); b.obox(w.P(0, y0 + 1.05, .2), w.T, [0, 1, 0], w.N, 1.9, .025, .025);
        if (rand.chance(.4)) wallBox(w, MAT.MACHINE, rand.range(-1.2, 1.2), 1.6, .2, .25, .32, .1);
        if (rand.chance(.25)) { b.begin(c, I, MAT.STRIPE); const p = w.P(1.5, y0 + .5, .25); b.cyl(p, add(p, [0, .55, 0]), .09, .08, 7); }
      }
      if (rand.chance(.13)) person(b, c, I, MAT, [cx + rand.range(-.6, .6), y0 + .08, cz + rand.range(-1, 1)], rand() * TAU);
      break;
    }
    case 'crew': {
      const w = free();
      if (w) for (const u of [-.95, .95]) {
        for (const h of [.45, 1.35, 2.2]) {
          b.begin(c, I, MAT.STEEL, 2); b.obox(w.P(u, y0 + h, .55), w.T, [0, 1, 0], w.N, .92, .04, .42);
          b.begin(c, I, MAT.FABRIC); b.obox(w.P(u, y0 + h + .1, .55), w.T, [0, 1, 0], w.N, .88, .07, .38); b.obox(w.P(u - .7, y0 + h + .19, .55), w.T, [0, 1, 0], w.N, .15, .04, .28);
        }
        b.begin(c, I, MAT.STEEL); for (const e of [-.94, .94]) b.obox(w.P(u + e, y0 + 1.3, .95), w.T, [0, 1, 0], w.N, .025, 1.25, .025);
      }
      const v = free(1); if (v && v !== w) for (let i = 0; i < 4; i++) wallBox(v, MAT.PAINT2, -1.4 + i * .75, 1.05, .32, .34, 1, .24);
      if (rand.chance(.3)) person(b, c, I, MAT, [cx, y0 + .08, cz], rand() * TAU);
      break;
    }
    case 'mess': {
      b.begin(c, I, MAT.STEEL, 3); b.box(cx, y0 + .78, cz, .5, .035, 1.5); b.box(cx, y0 + .4, cz, .1, .36, .1);
      for (const s of [-1, 1]) for (const e of [-1, 0, 1]) { b.begin(c, I, MAT.FABRIC); b.cyl([cx + s * .9, y0 + .1, cz + e], [cx + s * .9, y0 + .48, cz + e], .07, .22, 8); if (rand.chance(.35)) person(b, c, I, MAT, [cx + s * .92, y0 + .05, cz + e], s > 0 ? Math.PI / 2 : -Math.PI / 2, true); }
      const w = free(); if (w) { wallBox(w, MAT.PAINT2, 0, .5, .4, 1.8, .46, .32); wallBox(w, MAT.MACHINE, -.9, 1.7, .3, .6, .4, .2); wallBox(w, MAT.SCREEN, .9, 1.75, .14, .5, .3, .03); }
      break;
    }
    case 'medbay': {
      b.begin(c, I, MAT.STEEL, 3); b.box(cx, y0 + .45, cz, .25, .36, .6);
      b.begin(c, I, MAT.PAINT); b.box(cx, y0 + .86, cz, .42, .06, 1.05);
      b.begin(c, I, MAT.LAMP); b.cyl([cx, y1 - .75, cz], [cx, y1 - .68, cz], .34, .28, 10);
      const w = free(); if (w) { for (let i = 0; i < 3; i++) wallBox(w, MAT.PAINT, -1.2 + i * 1.2, 1, .3, .55, .95, .2); wallBox(w, MAT.SCREEN, 0, 2.3, .14, .8, .25, .03); }
      if (rand.chance(.5)) person(b, c, I, MAT, [cx + .9, y0 + .08, cz], Math.PI / 2);
      break;
    }
    case 'cargo': {
      for (let i = 0; i < 4; i++) {
        const X = cx + (i % 2 ? .95 : -.95), Z = cz + (i > 1 ? .95 : -.95), n = rand.int(0, 2);
        for (let k = 0; k < n; k++) { b.begin(c, I, rand.pick([MAT.CRATE, MAT.CRATE, MAT.PAINT2, MAT.STRIPE]), 4); const h = .55; b.box(X + rand.range(-.08, .08), y0 + .1 + h + k * 1.12, Z, .78, h, .78); b.begin(c, I, MAT.STEEL); b.box(X, y0 + .1 + h + k * 1.12, Z, .82, .05, .82); }
      }
      break;
    }
    case 'armory': {
      const w = free(), v = free(1);
      if (w) for (let i = 0; i < 7; i++) { b.begin(c, I, MAT.DARK); b.obox(w.P(-1.6 + i * .53, y0 + 1.2, .25), w.T, [0, 1, 0], w.N, .05, .5, .09); }
      if (v && v !== w) wallBox(v, MAT.CRATE, 0, .6, .5, 1.6, .5, .4);
      b.begin(c, I, MAT.STEEL, 3); b.box(cx, y0 + .85, cz, .6, .05, 1.2); b.box(cx, y0 + .4, cz, .5, .4, 1);
      break;
    }
    case 'workshop': {
      const w = free(); if (w) { wallBox(w, MAT.STEEL, 0, .85, .55, 1.8, .06, .45); wallBox(w, MAT.MACHINE, -1, 1.3, .55, .4, .4, .3); wallBox(w, MAT.STRIPE, .7, 1.1, .5, .3, .18, .2); }
      b.begin(c, I, MAT.MACHINE, 6); b.box(cx, y0 + .6, cz, .6, .5, .6); b.cyl([cx, y0 + 1.1, cz], [cx, y0 + 2, cz], .16, .1, 8);
      if (rand.chance(.4)) person(b, c, I, MAT, [cx + 1.1, y0 + .08, cz], Math.PI / 2);
      break;
    }
    case 'life': {
      for (const s of [-1, 1]) for (const e of [-1, 1]) { b.begin(c, I, s * e > 0 ? MAT.PAINT : MAT.PIPE, 6); b.cyl([cx + s, y0 + .2, cz + e], [cx + s, y0 + 2.3, cz + e], .5, .5, 12); b.cyl([cx + s, y0 + 2.3, cz + e], [cx + s, y0 + 2.6, cz + e], .5, .2, 12); }
      b.begin(c, I, MAT.PIPE); b.pipe([[cx - 1, y0 + 2.6, cz - 1], [cx - 1, y0 + 2.8, cz], [cx + 1, y0 + 2.8, cz], [cx + 1, y0 + 2.6, cz + 1]], .08);
      break;
    }
    case 'sensors': {
      for (const s of [-1, 0, 1]) { b.begin(c, I, MAT.DARK, 4); b.box(cx + s * 1.2, y0 + 1.15, cz, .3, 1.05, 1.3); b.begin(c, I, MAT.SCREEN); for (let i = 0; i < 4; i++) b.box(cx + s * 1.2 + .31, y0 + .5 + i * .45, cz, .01, .05, 1.1); }
      break;
    }
    case 'bridge': case 'cic': {
      for (const w of solid) {
        wallBox(w, MAT.DARK, 0, .5, .5, 1.75, .42, .3); b.begin(c, I, MAT.SCREEN, 2);
        const tilt = norm(add([0, 1, 0], mul(w.N, -.5)));
        for (const u of [-1.1, 0, 1.1]) b.obox(w.P(u, y0 + 1.15, .45), w.T, tilt, cross(w.T, tilt), .5, .26, .03);
        b.begin(c, I, MAT.SCREEN); b.obox(w.P(0, y0 + 2.1, .16), w.T, [0, 1, 0], w.N, 1.6, .42, .04);
        const p = w.P(rand.range(-.8, .8), y0 + .08, 1.3), yaw = Math.atan2(w.N[0], w.N[2]);
        b.begin(c, I, MAT.FABRIC); b.obox(add(p, [0, .5, 0]), w.T, [0, 1, 0], w.N, .26, .06, .26); b.obox(add(p, [w.N[0] * .26, .95, w.N[2] * .26]), w.T, [0, 1, 0], w.N, .24, .42, .05);
        person(b, c, I, MAT, p, yaw, true);
      }
      if (!solid.length || rand.chance(.5)) { b.begin(c, I, MAT.DARK, 4); b.cyl([cx, y0 + .1, cz], [cx, y0 + .85, cz], .5, .95, 10); b.begin(c, I, MAT.SCREEN); b.cyl([cx, y0 + .86, cz], [cx, y0 + .89, cz], .85, .85, 10); }
      break;
    }
    case 'magazine': {
      for (const s of [-1, 1]) {
        b.begin(c, I, MAT.STEEL, 4); for (const e of [-1.7, 0, 1.7]) b.box(cx + s * 1.15, cy, cz + e, .05, 1.4, .05);
        for (let k = 0; k < 4; k++) for (const u of [-.3, .3]) { const y = y0 + .45 + k * .72, x = cx + s * 1.15 + u; b.begin(c, I, MAT.STEEL, 8); b.cyl([x, y, cz + 1.6], [x, y, cz - .9], .24, .24, 9); b.begin(c, I, MAT.HAZARD); b.cyl([x, y, cz - .9], [x, y, cz - 1.7], .24, .05, 9, false); }
      }
      break;
    }
    case 'engine': {
      const big2 = W(3) || W(2);
      b.begin(c, I, MAT.STEEL, 24); b.cyl([cx, cy, z0 + .05], [cx, cy, z1 - .05], 1.15, 1.15, 14, true, true);
      b.begin(c, I, MAT.DARK, 10); for (const e of [-1.5, -.5, .5, 1.5]) b.cyl([cx, cy, cz + e - .12], [cx, cy, cz + e + .12], 1.3, 1.3, 14);
      b.begin(c, I, MAT.PIPE, 5); for (let i = 0; i < 3; i++) { const a = rand() * TAU, r = 1.5; b.cyl([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z1], .1, .1, 6, false, false); }
      if (big2) { b.begin(c, I, MAT.HAZARD); b.box(cx - 1.75, y0 + 1.1, cz, .03, .03, 2); b.box(cx - 1.75, y0 + .6, cz, .03, .03, 2); for (const e of [-1.8, 0, 1.8]) b.box(cx - 1.75, y0 + .55, cz + e, .03, .55, .03); }
      if (W(3) && rand.chance(.4)) person(b, c, I, MAT, [cx + 1.6, y0 + .08, cz], rand() * TAU);
      break;
    }
    case 'reactor': {
      const X = R.cells.map(centre); let mx = 0, mz = 0; for (const p of X) { mx += p[0]; mz += p[2]; } mx /= X.length; mz /= X.length;
      const dx = cx - mx, dz = cz - mz;
      if (Math.abs(dx) < 2.1 && Math.abs(dz) < 2.1) {
        const half = Math.abs(dz) > .5 ? 1.6 : 1.55;
        b.begin(c, I, MAT.REACTOR, 30); b.cyl([cx, y0, cz], [cx, y1, cz], half * .62, half * .62, 16, true, true);
        b.begin(c, I, MAT.STEEL, 40); for (const e of [-1.35, -.45, .45, 1.35]) { b.cyl([cx, cy + e - .16, cz], [cx, cy + e + .16, cz], half, half, 18); }
        b.begin(c, I, MAT.DARK, 10); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.box(cx + Math.cos(a) * half, cy, cz + Math.sin(a) * half, .12, 1.6, .12); }
      } else {
        b.begin(c, I, rand.pick([MAT.PAINT, MAT.STEEL, MAT.MACHINE]), 12); b.cyl([cx, y0 + .1, cz], [cx, y1 - .5, cz], .8, .8, 12); b.cyl([cx, y1 - .5, cz], [cx, y1 - .2, cz], .8, .35, 12);
        b.begin(c, I, MAT.PIPE, 5); const D = norm([-dx, 0, -dz]); b.cyl([cx, cy + .6, cz], mad([cx, cy + .6, cz], D, 3), .22, .22, 8); b.cyl([cx, cy - .7, cz], mad([cx, cy - .7, cz], D, 3), .16, .16, 8);
        b.begin(c, I, MAT.SCREEN); const w = free(); if (w) b.obox(w.P(0, y0 + 1.4, .16), w.T, [0, 1, 0], w.N, .7, .4, .04);
        if (W(3) && rand.chance(.35)) person(b, c, I, MAT, [cx + 1.3, y0 + .08, cz + 1.3], rand() * TAU);
      }
      break;
    }
    case 'capacitor': {
      // the bank of the lance: columns of plates through all decks of the room, glowing gaps, bus bars along the ceiling
      const lo = W(3) ? y0 + .1 : y0, hi = W(2) ? y1 - .85 : y1;
      for (const s of [-1, 1]) for (const e of [-1, 1]) {
        const x = cx + s, z = cz + e;
        b.begin(c, I, MAT.PAINT2, 6); b.cyl([x, lo, z], [x, hi, z], .5, .5, 8, false, !!W(2));
        b.begin(c, I, MAT.DARK, 4); for (const y of [.62, 1.7]) b.cyl([x, y0 + y - .22, z], [x, y0 + y + .22, z], .78, .78, 8);
        b.begin(c, I, MAT.REACTOR); b.cyl([x, y0 + 1.11, z], [x, y0 + 1.21, z], .56, .56, 8, false, false);
        if (W(2)) { b.begin(c, I, MAT.STEEL, 2); b.cyl([x, hi, z], [x, hi + .42, z], .2, .14, 6, false, false); }
      }
      if (W(2)) for (const s of [-1, 1]) { b.begin(c, I, MAT.PIPE, 4); b.box(cx + s, y1 - .4, cz, .2, .07, 2); }
      if (W(3)) { b.begin(c, I, MAT.HAZARD); b.box(cx, y0 + .095, cz, .1, .012, 2); }
      const w = free(); if (w && W(3)) { wallBox(w, MAT.MACHINE, 0, 1.2, .2, .5, .7, .12); b.begin(c, I, MAT.SCREEN); b.obox(w.P(0, y0 + 1.5, .34), w.T, [0, 1, 0], w.N, .36, .2, .02); }
      break;
    }
    case 'hangar': {
      if (W(3)) {
        b.begin(c, I, MAT.HAZARD); b.box(cx, y0 + .09, z0 + .1, 2, .012, .06);
        const w = free(); if (w && rand.chance(.5)) { b.begin(c, I, rand.pick([MAT.CRATE, MAT.STRIPE, MAT.MACHINE]), 5); b.obox(w.P(rand.range(-1, 1), y0 + .5, .8), w.T, [0, 1, 0], w.N, .6, .42, .4); }
        if (w && rand.chance(.35)) person(b, c, I, MAT, w.P(0, y0 + .08, 1.5), rand() * TAU);
      }
      break;
    }
    default:
  }
}

/** Space between the pressure hull and the armour: frames, tanks, cable runs. Everything is clipped to the hull. */
function frameCell(g, c, cx, cy, cz) {
  const { b, rand, MAT, INTERIOR: I, inside } = g;
  const run = (p0, p1, pad, make) => {
    let a = -1, e = -1; const N = 10;
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] + (p1[1] - p0[1]) * t, z = p0[2] + (p1[2] - p0[2]) * t;
      if (inside(x + pad, y, z, .5) && inside(x - pad, y, z, .5) && inside(x, y + pad, z, .5) && inside(x, y - pad, z, .5)) { if (a < 0) a = i; e = i; } else if (a >= 0) break;
    }
    if (a < 0 || e - a < 3) return;
    const at = (t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t];
    make(at(a / N), at(e / N));
  };
  const beam = (p0, p1, r, m, hard) => run(p0, p1, r, (q0, q1) => {
    const D = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], l = Math.hypot(...D), Y = [D[0] / l, D[1] / l, D[2] / l];
    const X = norm(cross(Math.abs(Y[1]) > .9 ? [1, 0, 0] : [0, 1, 0], Y)), Z = cross(X, Y), o = [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2, (q0[2] + q1[2]) / 2];
    b.begin(c, I, m, hard);
    b.obox(o, X, Y, Z, r, l / 2, r * .35); b.obox(o, X, Y, Z, r * .3, l / 2, r);
  });
  const pipe = (p0, p1, r, m, hard, seg = 6) => run(p0, p1, r, (q0, q1) => { b.begin(c, I, m, hard); b.cyl(q0, q1, r, r, seg, seg > 6, seg > 6); });
  const s = rand.chance(.5) ? 1 : -1;
  beam([cx + s * 1.4, cy - 1.6, cz - 1.8], [cx + s * 1.4, cy + 1.6, cz - 1.8], .16, MAT.STEEL, 9);
  beam([cx - 2, cy + 1.2 * s, cz - 1.8], [cx + 2, cy + 1.2 * s, cz - 1.8], .14, MAT.STEEL, 9);
  beam([cx - s * 1.2, cy - 1.2 * s, cz - 2], [cx - s * 1.2, cy - 1.2 * s, cz + 2], .15, MAT.STEEL, 9);
  beam([cx - 2 * s, cy - 1.6, cz - 1.8], [cx + 2 * s, cy + 1.6, cz - 1.8], .1, MAT.MACHINE, 4);
  const k = rand();
  if (k < .3) pipe([cx, cy - .3, cz - 1.5], [cx, cy - .3, cz + 1.5], .75, rand.pick([MAT.PAINT2, MAT.PIPE, MAT.MACHINE]), 8, 12);
  else if (k < .62) for (let i = 0; i < 4; i++) { const x = cx + rand.range(-1.4, 1.4), y = cy + rand.range(-1.1, 1.1); pipe([x, y, cz - 2], [x, y, cz + 2], .1, MAT.PIPE, 4); }
  else if (k < .85 && inside(cx, cy, cz, 1.6)) { b.begin(c, I, MAT.MACHINE, 6); b.box(cx, cy, cz, rand.range(.5, 1), rand.range(.4, .8), rand.range(.6, 1.3)); }
}
