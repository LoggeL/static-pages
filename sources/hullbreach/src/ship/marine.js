import { add, mad, mul, rng } from '../math.js';
import { GeoBuilder, LAYER, MAT } from './builder.js';

/**
 * Marines and armed crew as parts that are put together per frame: body with arms and weapon, one leg used twice, and the
 * carbine in the player's hands. Origin of the bodies between the feet, of the leg at the hip, facing -z, about 1.85 m.
 */
export const HIP = .9;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], I = LAYER.INTERIOR;

/** Short carbine along -z, grip at the origin. */
function gun(b, o, k = 1, dir = [0, 0, -1], up = [0, 1, 0]) {
  const side = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]], back = mul(dir, -1), at = (x, y, z) => add(o, add(add(mul(side, x * k), mul(up, y * k)), mul(back, z * k)));
  const box = (m, x, y, z, hx, hy, hz) => { b.begin(0, I, m); b.obox(at(x, y, z), side, up, back, hx * k, hy * k, hz * k); };
  box(MAT.DARK, 0, .055, -.06, .021, .036, .17); box(MAT.STEEL, 0, .062, -.31, .016, .02, .1); box(MAT.DARK, 0, .01, .17, .014, .036, .1); box(MAT.DARK, 0, -.05, .015, .014, .06, .022); box(MAT.PAINT2, 0, -.045, -.12, .013, .07, .026); box(MAT.DARK, 0, .105, -.04, .012, .012, .06); box(MAT.SCREEN, 0, .107, .023, .009, .009, .003);
  b.begin(0, I, MAT.STEEL); b.cyl(at(0, .062, -.4), at(0, .062, -.53), .0095 * k, .0095 * k, 8, false, true); b.begin(0, I, MAT.DARK); b.cyl(at(0, .062, -.5), at(0, .062, -.57), .015 * k, .015 * k, 8);
}

function torso(b, pose) {
  const limb = (m, p0, p1, r0, r1) => { b.begin(0, I, m); b.cyl(p0, p1, r0, r1, 7, true, true); };
  b.begin(0, I, MAT.FABRIC); b.taper([0, .9, 0], X, Y, Z, .165, .11, .56, 1.2, 1.05); b.taper([0, .82, 0], X, Y, Z, .165, .12, .1, 1, 1);
  // chest and shoulder plates, belt, air tank
  b.begin(0, I, MAT.PAINT); b.taper([0, 1.13, -.03], X, Y, Z, .175, .125, .3, 1.06, .8); b.begin(0, I, MAT.DARK); b.obox([0, .95, 0], X, Y, Z, .18, .035, .13); for (const s of [-1, 1]) b.obox([s * .1, .96, -.14], X, Y, Z, .05, .05, .03);
  b.begin(0, I, MAT.STRIPE); b.obox([0, 1.27, -.142], X, Y, Z, .1, .022, .02); b.begin(0, I, MAT.DARK); b.cyl([-.07, 1.02, .19], [-.07, 1.38, .19], .06, .055, 8); b.cyl([.07, 1.02, .19], [.07, 1.38, .19], .06, .055, 8);
  // arms: aiming, carried across the chest, or hanging
  const arm = { aim: [[[-.24, 1.4, 0], [-.27, 1.17, -.15], [-.05, 1.29, -.45]], [[.24, 1.4, 0], [.27, 1.16, -.06], [.09, 1.3, -.24]]], ready: [[[-.24, 1.4, 0], [-.29, 1.13, -.08], [-.1, 1.12, -.32]], [[.24, 1.4, 0], [.3, 1.13, -.04], [.14, 1.03, -.23]]], rest: [[[-.24, 1.4, 0], [-.31, 1.13, .01], [-.29, .88, -.06]], [[.24, 1.4, 0], [.31, 1.13, .01], [.29, .88, -.06]]] }[pose];
  for (const [s, e, h] of arm) { limb(MAT.FABRIC, s, e, .067, .055); limb(MAT.FABRIC, e, h, .054, .043); b.begin(0, I, MAT.DARK); b.obox(h, X, Y, Z, .038, .038, .045); const m = mad(s, Y, .015); b.begin(0, I, MAT.PAINT); b.obox(m, X, Y, Z, .078, .062, .088); }
  // helmet with visor
  b.begin(0, I, MAT.FABRIC); b.cyl([0, 1.45, 0], [0, 1.55, 0], .075, .075, 8, false, false); b.begin(0, I, MAT.PAINT); b.cyl([0, 1.52, 0], [0, 1.62, 0], .105, .142, 10, true, false); b.cyl([0, 1.62, 0], [0, 1.74, 0], .142, .125, 10, false, false); b.cyl([0, 1.74, 0], [0, 1.82, 0], .125, .045, 10, false);
  b.begin(0, I, MAT.STRIPE); b.obox([0, 1.8, .01], X, Y, Z, .016, .02, .1); b.begin(0, I, MAT.WINDOW); b.obox([0, 1.645, -.108], X, Y, Z, .088, .046, .042);
  if (pose === 'aim') gun(b, [.075, 1.33, -.25], 1.15); else if (pose === 'ready') { const d = [-.78, .22, -.585]; gun(b, [.13, 1.07, -.25], 1.15, d, [.17, .97, .14]); }
}

function leg(b) {
  const limb = (p0, p1, r0, r1) => b.cyl(p0, p1, r0, r1, 7, true, true); b.begin(0, I, MAT.FABRIC); limb([0, .02, 0], [0, -.43, -.02], .092, .074); limb([0, -.43, -.02], [0, -.84, .02], .07, .055);
  b.begin(0, I, MAT.PAINT); b.obox([0, -.44, -.075], X, Y, Z, .058, .08, .03); b.obox([0, -.64, -.055], X, Y, Z, .05, .13, .028); b.begin(0, I, MAT.DARK); b.obox([0, -.855, -.045], X, Y, Z, .055, .045, .135);
}

const cache = {};
/** aim, ready, rest: bodies. leg: one leg. carbine: what the player holds, with gloves and forearms, eye at the origin. */
export function buildMarine(part) {
  if (cache[part]) return cache[part]; const b = new GeoBuilder(rng(907 + part.length * 31)); if (part === 'leg') leg(b);
  else if (part === 'carbine') {
    const o = [.115, -.165, -.45]; gun(b, o, .95); const arm = (m, p0, p1, r0, r1) => { b.begin(0, I, m); b.cyl(p0, p1, r0, r1, 9, true, true); };
    arm(MAT.FABRIC, [.3, -.42, -.1], [.145, -.235, -.4], .056, .04); arm(MAT.FABRIC, [-.2, -.42, -.22], [.06, -.2, -.6], .056, .038); b.begin(0, I, MAT.DARK); b.obox([.118, -.22, -.435], X, Y, Z, .03, .042, .036); b.obox([.1, -.155, -.63], X, Y, Z, .034, .026, .046); b.begin(0, I, MAT.STRIPE); b.cyl([.176, -.272, -.34], [.166, -.26, -.36], .0455, .0445, 9, false, false);
  } else torso(b, part);
  return cache[part] = b.finish(1);
}
