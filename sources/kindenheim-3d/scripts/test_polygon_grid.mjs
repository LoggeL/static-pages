// Run with Node 24: node scripts/test_polygon_grid.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rasterizePolygon } from '../src/polygonGrid.ts';

// Old per-cell ray test and nearest segment projection, independent of the scanlines.
// Keep the sign of zero to distinguish a boundary classified inside from one outside.
function reference(poly, x, z, pad) {
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j];
    const [bx, bz] = poly[i];
    if ((bz > z) !== (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz + 1e-12) + bx) inside = !inside;
    const dx = bx - ax, dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
    const ex = x - (ax + dx * t), ez = z - (az + dz * t);
    best = Math.min(best, ex * ex + ez * ez);
  }
  if (!inside && best > pad * pad) return NaN;
  return inside ? Math.min(pad, Math.sqrt(best)) : -Math.sqrt(best);
}

function check(id, poly, half, step, pad) {
  const dim = 2 * half / step;
  const bounds = axis => {
    const coords = poly.map(p => p[axis]);
    return [Math.max(0, Math.floor((half + Math.min(...coords) - pad) / step) - 1),
            Math.min(dim - 1, Math.ceil((half + Math.max(...coords) + pad) / step) + 1)];
  };
  const [x0, x1] = bounds(0), [z0, z1] = bounds(1);
  const width = Math.max(0, x1 - x0 + 1);
  const actual = new Float64Array(width * Math.max(0, z1 - z0 + 1)).fill(NaN);
  const label = `${id}, step=${step}, pad=${pad}`;
  rasterizePolygon(poly, half, step, dim, pad, (index, x, z, inside, d2) => {
    const ix = index % dim, iz = Math.floor(index / dim);
    assert.ok(ix >= x0 && ix <= x1 && iz >= z0 && iz <= z1, label);
    assert.equal(x, (ix + 0.5) * step - half, label);
    assert.equal(z, (iz + 0.5) * step - half, label);
    const i = (iz - z0) * width + ix - x0;
    assert.ok(Number.isNaN(actual[i]) && d2 >= 0, label);
    actual[i] = inside ? Math.min(pad, Math.sqrt(d2)) : -Math.sqrt(d2);
  });
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      const x = (ix + 0.5) * step - half, z = (iz + 0.5) * step - half;
      const expected = reference(poly, x, z, pad);
      const got = actual[(iz - z0) * width + ix - x0];
      if (!Object.is(got, expected)) assert.equal(got, expected, `${label} at (${x}, ${z})`);
    }
  }
}

const cases = {
  concave: [[-8, -8], [7, -8], [7, 7], [3, 7], [3, -3], [-3, -3], [-3, 7], [-8, 7]],
  repeatedVertex: [[-4.5, 0.5], [0.5, 4.5], [0.5, 4.5], [4.5, 0.5], [0.5, -4.5], [-4.5, 0.5]],
  clipped: [[-20, -8], [-15, 19], [21, 12], [0, -20]],
  outside: [[20, 20], [20, 30], [30, 30]],
};
for (const [id, poly] of Object.entries(cases)) {
  for (const step of [1, 2]) {
    for (const pad of [0, 0.3, 0.5, 1.5, 2.2, 3, 4]) check(id, poly, 16, step, pad);
  }
}

const data = new URL('../../../public/kindenheim-3d/data/', import.meta.url);
const { fields } = JSON.parse(readFileSync(new URL('osm/fields_layout.json', data)));
const { mapSizeM } = JSON.parse(readFileSync(new URL('meta.json', data)));
assert.ok(fields.length > 0 && mapSizeM > 0);
for (const { id, points } of fields) {
  check(id, points, mapSizeM / 2, 1, 4);
  check(id, points, mapSizeM / 2, 2, 0.5);
}
console.log(`Polygon grid matched the reference for ${fields.length} fields and all boundary cases.`);
