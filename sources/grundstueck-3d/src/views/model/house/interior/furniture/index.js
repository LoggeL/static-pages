// Baut jedes Möbelstück aus spec.levels[*].furniture in seinem Grundrissrechteck auf.
import { frameFor } from './frame.js';
import { kitchen, kitchenSink, kitchenHob, kitchenTall } from './kitchen.js';
import { wc, sink, shower } from './bath.js';
import { sofa, bench, table, bed } from './living.js';
import { appliance, cabinet, shelf } from './storage.js';

// Blickrichtung der Front (vom Möbel in den Raum), wo sie sich nicht aus der nächsten Wand ergibt
const FRONT = {
  eg_wm: '+v', eg_wp: '+v', eg_regal: '-v', eg_gard: '-v', og_g_box: '+v', og_bad_sch: '+v', og_lowb: '-v', og_desk: '+u',
};
// Spiegel nur an Innenwänden ohne Fenster
const MIRROR = new Set(['eg_wc_sink', 'og_wc_sink', 'og_bad_wb2']);

// Rückwand = Rechteckkante mit dem kleinsten Abstand zu einer Wand
function frontFromWalls(f, level, spec) {
  const { length: L, width: W, wallExt: t } = spec.footprint;
  const walls = [
    { u0: 0, v0: 0, u1: L, v1: t }, { u0: 0, v0: W - t, u1: L, v1: W },
    { u0: 0, v0: 0, u1: t, v1: W }, { u0: L - t, v0: 0, u1: L, v1: W },
    ...level.walls.filter((w) => !w.ext),
  ];
  const overlaps = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0.05;
  const gap = { '+u': Infinity, '-u': Infinity, '+v': Infinity, '-v': Infinity };
  for (const w of walls) {
    if (overlaps(f.v0, f.v1, w.v0, w.v1)) {
      if (w.u1 <= f.u0 + 0.02) gap['+u'] = Math.min(gap['+u'], f.u0 - w.u1);
      if (w.u0 >= f.u1 - 0.02) gap['-u'] = Math.min(gap['-u'], w.u0 - f.u1);
    }
    if (overlaps(f.u0, f.u1, w.u0, w.u1)) {
      if (w.v1 <= f.v0 + 0.02) gap['+v'] = Math.min(gap['+v'], f.v0 - w.v1);
      if (w.v0 >= f.v1 - 0.02) gap['-v'] = Math.min(gap['-v'], w.v0 - f.v1);
    }
  }
  return Object.entries(gap).sort((a, b) => a[1] - b[1])[0][0];
}

export function frontOf(f, level, spec) {
  return FRONT[f.id] || frontFromWalls(f, level, spec);
}

export function buildFurniture(builder, spec) {
  for (const key of ['eg', 'og']) {
    const level = spec.levels[key];
    const floor = level.yFloor;
    const part = builder.at(key, 'furn');
    const high = builder.at(key, 'furnHigh'); // wandmontiert über der Schnitthöhe
    for (const f of level.furniture) {
      const isBench = f.id.startsWith('og_bank');
      if (f.kind === 'sofa') (isBench ? bench : sofa)(part, f, floor, level.furniture.filter((o) => o.id.startsWith('og_bank') === isBench));
      else if (f.kind === 'shower') shower(part, f, floor);
      else {
        const fr = frameFor(part, f, frontOf(f, level, spec), floor);
        const ctx = { mirror: MIRROR.has(f.id), high: frameFor(high, f, frontOf(f, level, spec), floor) };
        if (f.kind === 'kitchen') kitchen(fr, f);
        else if (f.kind === 'kitchen-sink') kitchenSink(fr, f);
        else if (f.kind === 'kitchen-hob') kitchenHob(fr, f);
        else if (f.kind === 'kitchen-tall') kitchenTall(fr, f);
        else if (f.kind === 'wc') wc(fr, f);
        else if (f.kind === 'sink') sink(fr, f, ctx);
        else if (f.kind === 'table') table(fr, f);
        else if (f.kind === 'bed-desk') bed(fr, f);
        else if (f.kind === 'appliance') appliance(fr, f);
        else if (f.kind === 'cabinet') cabinet(fr, f);
        else if (f.kind === 'shelf') shelf(fr, f);
        else fr.box('kitchenFront', 0, fr.W, 0, fr.D, 0, f.h, 0.02); // unbekannte Art sichtbar lassen
      }
    }
  }
}
