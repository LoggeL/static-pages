// Geschossdecken mit Schichtaufbau, Bodenbeläge je Raum, Deckenunterseiten und Lochkanten.

const EPS = 1e-4;
// Fliesen in Nass-, Technik- und Eingangsräumen, sonst Dielen.
const TILE_ROOMS = new Set(['eg_hwr', 'eg_wc', 'eg_eingang', 'eg_diele', 'og_bad', 'og_wc']);

export const innerRect = (spec) => {
  const { length: L, width: W, wallExt: t } = spec.footprint;
  return { u0: t, v0: t, u1: L - t, v1: W - t };
};

const inside = (r, u, v) => u > r.u0 + EPS && u < r.u1 - EPS && v > r.v0 + EPS && v < r.v1 - EPS;

// Rechteck minus ein Loch als höchstens vier Rechtecke
function minus(r, h) {
  if (!h) return [r];
  const u0 = Math.max(r.u0, h.u0);
  const u1 = Math.min(r.u1, h.u1);
  const v0 = Math.max(r.v0, h.v0);
  const v1 = Math.min(r.v1, h.v1);
  return [
    { u0: r.u0, v0: r.v0, u1: u0, v1: r.v1 },
    { u0: u1, v0: r.v0, u1: r.u1, v1: r.v1 },
    { u0, v0: r.v0, u1, v1: v0 },
    { u0, v0: v1, u1, v1: r.v1 },
  ].filter((q) => q.u1 - q.u0 > 0.005 && q.v1 - q.v0 > 0.005);
}

// Raster aus allen Raum-, Wand-, Tür- und Lochkanten; jede Zelle bekommt genau einen Belag.
export function floorCells(spec, level) {
  const inner = innerRect(spec);
  const hole = level.slabOpening;
  const walls = level.walls.filter((w) => !w.ext);
  const doors = level.openings.filter((o) => o.kind === 'interior-door');
  const us = new Set([inner.u0, inner.u1]);
  const vs = new Set([inner.v0, inner.v1]);
  const addRect = (u0, v0, u1, v1) => {
    [u0, u1].forEach((u) => u > inner.u0 && u < inner.u1 && us.add(+u.toFixed(4)));
    [v0, v1].forEach((v) => v > inner.v0 && v < inner.v1 && vs.add(+v.toFixed(4)));
  };
  level.rooms.forEach((room) => room.rects.forEach((r) => addRect(...r)));
  walls.forEach((w) => addRect(w.u0, w.v0, w.u1, w.v1));
  addRect(hole.u0, hole.v0, hole.u1, hole.v1);
  for (const o of doors) {
    const w = walls.find((x) => x.id === o.wallId);
    if (!w) continue;
    if (w.axis === 'u') addRect(o.s0, w.v0, o.s1, w.v1);
    else addRect(w.u0, o.s0, w.u1, o.s1);
  }
  const U = [...us].sort((a, b) => a - b);
  const V = [...vs].sort((a, b) => a - b);

  const roomFinish = (u, v) => {
    const room = level.rooms.find((r) => !r.isOpening && r.rects.some(([u0, v0, u1, v1]) => inside({ u0, v0, u1, v1 }, u, v)));
    return room ? (TILE_ROOMS.has(room.id) ? 'floorTile' : 'floorWood') : null;
  };
  // Türschwelle: liegt auf einer Seite ein Dielenraum, läuft die Diele bis an die Fliese durch.
  const doorFinish = (w, o, u, v) => {
    const half = (w.axis === 'u' ? w.v1 - w.v0 : w.u1 - w.u0) / 2 + 0.03;
    const mid = w.axis === 'u' ? (w.v0 + w.v1) / 2 : (w.u0 + w.u1) / 2;
    const sides = [-half, half].map((d) => (w.axis === 'u' ? roomFinish(u, mid + d) : roomFinish(mid + d, v)));
    return sides.includes('floorWood') || !sides.includes('floorTile') ? 'floorWood' : 'floorTile';
  };

  const cells = [];
  for (let i = 0; i + 1 < U.length; i++) {
    for (let j = 0; j + 1 < V.length; j++) {
      const c = { u0: U[i], v0: V[j], u1: U[i + 1], v1: V[j + 1], i, j };
      if (c.u1 - c.u0 < 0.004 || c.v1 - c.v0 < 0.004) continue;
      const u = (c.u0 + c.u1) / 2;
      const v = (c.v0 + c.v1) / 2;
      if (inside(hole, u, v)) continue;
      const wall = walls.find((w) => inside(w, u, v));
      if (wall) {
        const door = doors.find((o) => o.wallId === wall.id && (wall.axis === 'u' ? u > o.s0 && u < o.s1 : v > o.s0 && v < o.s1));
        if (!door) continue; // unter der Wand
        c.mat = doorFinish(wall, door, u, v);
      } else c.mat = roomFinish(u, v) || 'floorWood'; // offene Durchgänge gehören zum großen Raum
      cells.push(c);
    }
  }
  return cells;
}

// Schmale Übergangsschienen dort, wo Fliese auf Diele stößt
function transitions(part, cells, y) {
  const byKey = new Map(cells.map((c) => [`${c.i}:${c.j}`, c]));
  for (const c of cells) {
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const n = byKey.get(`${c.i + di}:${c.j + dj}`);
      if (!n || n.mat === c.mat) continue;
      if (di) part.box('zinc', c.u1 - 0.012, c.v0, c.u1 + 0.012, c.v1, y - 0.002, y + 0.004);
      else part.box('zinc', c.u0, c.v1 - 0.012, c.u1, c.v1 + 0.012, y - 0.002, y + 0.004);
    }
  }
}

// Schichten einer Decke von unten nach oben: [Material, von, bis]
function slab(part, rects, layers) {
  for (const r of rects) {
    for (const [mat, y0, y1] of layers) part.box(mat, r.u0, r.v0, r.u1, r.v1, y0, y1);
  }
}

export function buildShell(builder, spec) {
  const inner = innerRect(spec);
  const shrunk = { u0: inner.u0 + 0.002, v0: inner.v0 + 0.002, u1: inner.u1 - 0.002, v1: inner.v1 - 0.002 };
  const h = spec.heights;
  const { eg, og } = spec.levels;

  // EG-Bodenplatte mit Aussparung für den Split-Level-Eingang (Loch 4 mm größer als die Schachtwände)
  const pit = eg.slabOpening;
  const egPart = builder.at('eg', 'floor');
  slab(egPart, minus(shrunk, { u0: pit.u0 - 0.004, v0: pit.v0 - 0.004, u1: pit.u1 + 0.004, v1: pit.v1 + 0.004 }), [
    ['concrete', -h.floorSlabEg, -0.075],
    ['floorScreed', -0.075, -0.003],
  ]);

  // Decke zwischen EG und OG: Putzuntersicht, Beton, Estrich
  const stair = og.slabOpening;
  const ogPart = builder.at('og', 'floor');
  slab(ogPart, minus(shrunk, stair), [
    ['plasterInner', h.egClear, h.egClear + 0.016],
    ['concrete', h.egClear + 0.016, h.okffOg - 0.075],
    ['floorScreed', h.okffOg - 0.075, h.okffOg - 0.003],
  ]);
  // Verputzte Stirnseiten am Treppenloch
  ogPart.box('plasterInner', stair.u0, stair.v0, stair.u0 + 0.008, Math.min(stair.v1, inner.v1), h.egClear, h.okffOg - 0.004);
  ogPart.box('plasterInner', stair.u0 + 0.008, stair.v0, Math.min(stair.u1, inner.u1), stair.v0 + 0.008, h.egClear, h.okffOg - 0.004);

  // Decke über dem OG (nur im Gesamtmodell sichtbar)
  slab(builder.at('og', 'roofCeil'), [shrunk], [
    ['plasterInner', og.yCeiling, og.yCeiling + 0.016],
    ['concrete', og.yCeiling + 0.016, h.eaveWallY - 0.04],
    ['floorScreed', h.eaveWallY - 0.04, h.eaveWallY - 0.004],
  ]);

  for (const [key, level] of [['eg', eg], ['og', og]]) {
    const part = builder.at(key, 'floor');
    const cells = floorCells(spec, level);
    cells.forEach((c) => part.quad(c.mat, c.u0, c.v0, c.u1, c.v1, level.yFloor));
    transitions(part, cells, level.yFloor);
  }

  // Austritte der Außentüren mit Schwelle 0,00: Belag bis zur Türebene in die Laibung ziehen
  const depth = spec.footprint.wallExt / 2;
  const reveal = builder.at('eg', 'floor');
  const y = eg.yFloor - 0.004;
  for (const o of eg.openings) {
    if (o.kind !== 'door' || Math.abs(o.sillY) > 0.01) continue;
    if (o.side === 'east') reveal.quad('floorTile', o.s0, inner.v1, o.s1, inner.v1 + depth, y);
    if (o.side === 'north') reveal.quad('floorWood', inner.u1, o.s0, inner.u1 + depth, o.s1, y);
  }
}
