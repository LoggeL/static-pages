// Aus HOUSE_SPEC abgeleitete Geometrie: Wandachsen, Öffnungen in absoluten Höhen, Dachebenen.
// Hier stehen keine eigenen Hausmaße, nur Umrechnungen.

export const SIDE_NAMES = { south: 'dautengasse', north: 'garten', east: 'hof', west: 'grenze' };

export function createLayout(spec) {
  const { length: L, width: W, wallExt: T } = spec.footprint;
  const h = spec.heights;
  const halfL = L / 2;
  const halfW = W / 2;
  const pitch = spec.roof.pitchRad;
  const tan = Math.tan(pitch);
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);

  // Wandkoordinaten (s entlang der Wand wie u bzw. v in spec.js, y Höhe, t von außen nach innen)
  const mk = (side, map, sDir, tDir) => ({
    side,
    map,
    sDir,
    tDir,
    out: [-tDir[0], 0, -tDir[2]],
  });
  const frames = {
    south: mk('south', (s, y, t) => [-halfL + t, y, s - halfW], [0, 0, 1], [1, 0, 0]),
    north: mk('north', (s, y, t) => [halfL - t, y, s - halfW], [0, 0, 1], [-1, 0, 0]),
    east: mk('east', (s, y, t) => [s - halfL, y, halfW - t], [1, 0, 0], [0, 0, -1]),
    west: mk('west', (s, y, t) => [s - halfL, y, -halfW + t], [1, 0, 0], [0, 0, 1]),
  };

  const floors = {
    eg: { base: spec.levels.eg.yFloor, top: spec.levels.og.yFloor, walls: spec.levels.eg.walls },
    og: { base: spec.levels.og.yFloor, top: h.eaveWallY, walls: spec.levels.og.walls },
  };

  // Spannweite der Außenwand in s (lange Wände übernehmen die Ecken)
  const span = (floor, side) => {
    const w = floors[floor].walls.find((x) => x.ext && x.side === side);
    return w.axis === 'u' ? [w.u0, w.u1] : [w.v0, w.v1];
  };

  const openings = [];
  for (const floor of ['eg', 'og']) {
    const yFloor = spec.levels[floor].yFloor;
    for (const o of spec.levels[floor].openings) {
      if (!o.side) continue;
      const y0 = +(yFloor + o.sillY).toFixed(4);
      openings.push({ ...o, level: floor, y0, y1: +(y0 + o.height).toFixed(4) });
    }
  }
  for (const o of spec.roof.gableOpenings) {
    openings.push({ ...o, level: 'dach', y0: o.absSillY, y1: +(o.absSillY + o.height).toFixed(4) });
  }

  // Lokale Box je Öffnung (lichtes Maß, Tiefe = Wandstärke), für userData und Tests
  const openingBoxes = openings.map((o) => {
    const a = frames[o.side].map(o.s0, o.y0, 0);
    const b = frames[o.side].map(o.s1, o.y1, T);
    return {
      id: o.id,
      level: o.level,
      side: o.side,
      min: a.map((v, i) => +Math.min(v, b[i]).toFixed(4)),
      max: a.map((v, i) => +Math.max(v, b[i]).toFixed(4)),
    };
  });

  return {
    spec,
    L,
    W,
    T,
    halfL,
    halfW,
    tan,
    cos,
    sin,
    frames,
    floors,
    span,
    openings,
    openingBoxes,
    // Außenfläche der Dachhaut und Unterkante des Dachaufbaus über der Querachse z
    roofTop: (z) => h.ridgeTopY - Math.abs(z) * tan,
    roofUnder: (z) => h.ridgeWallY - Math.abs(z) * tan,
  };
}
