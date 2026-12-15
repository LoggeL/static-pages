// Außenhülle des Hauses: Wände mit Öffnungen, Fenster, Türen, Gewände, Sockel, Dach, Rinnen,
// Außentreppen und Geländer. Alles in Haus-lokalen Koordinaten, abgeleitet aus HOUSE_SPEC.
import * as THREE from 'three';
import { CUT_HEIGHT, SIDES } from '../constants.js';
import { createBuilder, disposeGroup } from './builder.js';
import { createLayout, SIDE_NAMES } from './layout.js';
import { buildWall } from './walls.js';
import { buildOpening } from './openings.js';
import { buildRoof, buildDownpipe } from './roof.js';
import { buildPlinth, buildAccess, plinthMarks } from './base.js';

const DEFAULT_GROUND = () => -1.95;
// Stirnseiten einer Wand: an welche Nachbarwand stoßen s-Anfang und s-Ende?
const NEIGHBORS = { south: ['west', 'east'], north: ['west', 'east'], east: ['south', 'north'], west: ['south', 'north'] };

export function createExterior({ spec, materials, quality = 'high' }) {
  const layout = createLayout(spec);
  const detail = quality !== 'low';
  const group = new THREE.Group();
  group.name = 'haus-aussen';
  group.userData.openings = layout.openingBoxes;

  const named = (name, parent = group) => {
    const g = new THREE.Group();
    g.name = name;
    parent.add(g);
    return g;
  };
  const opsOf = (level, side) => layout.openings.filter((o) => o.level === level && o.side === side);
  // Alle Geschosse teilen die Wand an denselben Stellen, so passen die Stöße zwischen ihnen.
  // An der Grenzwand zusätzlich im Raster des Sockels, der dort bündig anschließt.
  const seamsOf = (side) => [
    ...layout.openings.filter((o) => o.side === side).flatMap((o) => [o.s0, o.s1]),
    ...(side === 'west' ? plinthMarks(0, layout.L) : []),
  ];
  // Alle vier Wände eines Geschosses teilen dieselben Höhen, damit die Ecken dicht sind.
  const levelsOf = (floor) => layout.openings.filter((o) => o.level === floor).flatMap((o) => [o.y0, o.y1]);

  // Jede Wand je Geschoss; Varianten (voll, geschnitten, offene Stirnseite) entstehen bei Bedarf.
  const walls = [];
  for (const side of SIDES) {
    for (const floor of ['eg', 'og']) {
      const holder = named(`wand-${SIDE_NAMES[side]}-${floor}`);
      const ops = opsOf(floor, side);
      holder.userData = { side, level: floor, openingIds: ops.map((o) => o.id) };
      walls.push({ side, floor, ops, holder, variants: new Map(), shown: null });
    }
  }

  function wallVariant(wall, { clip, openTop, openStart, openEnd }) {
    const key = [clip, openTop, openStart, openEnd].join('|');
    let variant = wall.variants.get(key);
    if (variant) return variant;
    const { base, top } = layout.floors[wall.floor];
    const long = wall.side === 'east' || wall.side === 'west';
    let [s0, s1] = layout.span(wall.floor, wall.side);
    // Fehlt eine lange Wand, behält die Giebelwand ihre Ecke, damit keine Gewände überstehen.
    if (!long && openStart) s0 = 0;
    if (!long && openEnd) s1 = layout.W;
    const frame = layout.frames[wall.side];
    const b = createBuilder();
    buildWall(b, frame, {
      s0,
      s1,
      bottom: base,
      top,
      clip,
      holes: wall.ops,
      seams: long ? [layout.T, layout.L - layout.T, ...seamsOf(wall.side)] : seamsOf(wall.side),
      inner: long ? [openStart ? s0 : layout.T, openEnd ? s1 : layout.L - layout.T] : null,
      levels: levelsOf(wall.floor),
      thickness: layout.T,
      // Die Stirnflächen der langen Wände sind Teil der Giebelansicht; fehlt der Giebel, sind es Schnitte.
      endStart: openStart ? 'wallCut' : long ? 'plaster' : null,
      endEnd: openEnd ? 'wallCut' : long ? 'plaster' : null,
      topMat: openTop ? 'wallCut' : null,
    });
    for (const o of wall.ops) buildOpening(b, frame, o, clip, detail);
    variant = b.build(materials, named(wall.holder.name, wall.holder));
    wall.variants.set(key, variant);
    return variant;
  }

  // Giebeldreiecke mit je einem Fenster
  const gables = ['south', 'north'].map((side) => {
    const holder = named(`giebel-${SIDE_NAMES[side]}`);
    const ops = opsOf('dach', side);
    holder.userData = { side, level: 'dach', openingIds: ops.map((o) => o.id) };
    const b = createBuilder();
    const eave = spec.heights.eaveWallY;
    buildWall(b, layout.frames[side], {
      s0: 0,
      s1: layout.W,
      seams: [layout.halfW, layout.T, layout.W - layout.T, ...seamsOf(side)],
      bottom: eave,
      top: (s) => layout.roofUnder(s - layout.halfW),
      holes: ops,
      thickness: layout.T,
    });
    for (const o of ops) buildOpening(b, layout.frames[side], o, Infinity, detail);
    b.build(materials, holder);
    return holder;
  });

  const roof = buildRoof({ layout, materials, quality });
  group.add(roof);

  // Geländeabhängige Teile
  let ground = DEFAULT_GROUND;
  let grounded = [];
  let downpipe = null;
  function rebuildGrounded() {
    grounded.forEach(disposeGroup);
    downpipe = buildDownpipe({ layout, materials, ground });
    grounded = [buildPlinth({ layout, materials, ground }), buildAccess({ layout, materials, ground, quality }), downpipe];
    group.add(...grounded);
  }

  let state = { level: 'full', hiddenSides: new Set() };

  function apply({ level = state.level, hiddenSides = state.hiddenSides } = {}) {
    state = { level, hiddenSides };
    const cutaway = level === 'cutaway';
    const hidden = cutaway ? hiddenSides : new Set();
    for (const wall of walls) {
      const visible = !hidden.has(wall.side) && !(level === 'eg' && wall.floor === 'og');
      wall.holder.visible = visible;
      if (!visible) continue;
      const clip = level === wall.floor ? layout.floors[wall.floor].base + CUT_HEIGHT : Infinity;
      const [a, c] = NEIGHBORS[wall.side];
      const next = wallVariant(wall, {
        clip,
        openTop: cutaway && wall.floor === 'og',
        openStart: hidden.has(a),
        openEnd: hidden.has(c),
      });
      if (wall.shown && wall.shown !== next) wall.shown.visible = false;
      next.visible = true;
      wall.shown = next;
    }
    const full = level === 'full';
    for (const g of gables) g.visible = full;
    roof.visible = full;
    downpipe.visible = full;
  }

  rebuildGrounded();
  apply();

  return {
    group,
    apply,
    setGround(fn) {
      ground = fn
        ? (x, z) => {
          const y = fn(x, z);
          return Number.isFinite(y) ? y : -1.95;
        }
        : DEFAULT_GROUND;
      rebuildGrounded();
      apply();
    },
    dispose() {
      disposeGroup(group);
    },
  };
}
