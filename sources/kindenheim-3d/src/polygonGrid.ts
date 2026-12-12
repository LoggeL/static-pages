/**
 * Sample cell centres using even/odd scanline fill. Only compute segment distances
 * inside the requested border band. The crop map clips at 4 m and occupancy only
 * needs to know whether the distance is <= padding, even for zero padding.
 */
export function rasterizePolygon(
  poly: [number, number][], half: number, step: number, dim: number, padding: number,
  visit: (index: number, x: number, z: number, inside: boolean, distanceSq: number) => void
): void {
  if (poly.length < 3) return;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const first = (v: number) => Math.max(0, Math.floor((v - padding + half) / step));
  const last = (v: number) => Math.min(dim - 1, Math.floor((v + padding + half) / step));
  const x0 = first(minX), x1 = last(maxX), z0 = first(minZ), z1 = last(maxZ);
  if (x1 < x0 || z1 < z0) return;
  const row = new Float64Array(x1 - x0 + 1);
  const hits: number[] = [];
  const radiusSq = padding * padding;
  for (let iz = z0; iz <= z1; iz++) {
    const z = (iz + 0.5) * step - half;
    row.fill(Infinity);
    hits.length = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j];
      const [bx, bz] = poly[i];
      if (z < Math.min(az, bz) - padding || z > Math.max(az, bz) + padding) continue;
      if ((bz > z) !== (az > z)) hits.push(((ax - bx) * (z - bz)) / (az - bz + 1e-12) + bx);
      const dx = bx - ax, dz = bz - az;
      const lenSq = dx * dx + dz * dz;
      const end = last(Math.max(ax, bx));
      for (let ix = first(Math.min(ax, bx)); ix <= end; ix++) {
        const x = (ix + 0.5) * step - half;
        const t = lenSq > 1e-8 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
        const ex = x - (ax + dx * t), ez = z - (az + dz * t);
        row[ix - x0] = Math.min(row[ix - x0], ex * ex + ez * ez);
      }
    }
    hits.sort((a, b) => a - b);
    let next = 0;
    for (let ix = x0; ix <= x1; ix++) {
      const x = (ix + 0.5) * step - half;
      while (next < hits.length && hits[next] <= x) next++;
      const inside = (next & 1) !== 0;
      const distanceSq = row[ix - x0];
      if (inside || distanceSq <= radiusSq) visit(iz * dim + ix, x, z, inside, distanceSq);
    }
  }
}

/**
 * Fast 2m-cell spatial occupancy grid so vines, trees, streetlamps, and hay bales
 * never clip into buildings or roads.
 */
export class ExclusionGrid {
  private readonly cellSize = 2.0;
  private readonly halfMap: number;
  private readonly dim: number;
  private readonly cells: Uint8Array;

  constructor(mapSizeM: number) {
    this.halfMap = mapSizeM * 0.5;
    this.dim = Math.ceil(mapSizeM / this.cellSize);
    this.cells = new Uint8Array(this.dim * this.dim);
  }

  private toIdx(x: number, z: number): number {
    const gx = Math.floor((x + this.halfMap) / this.cellSize);
    const gz = Math.floor((z + this.halfMap) / this.cellSize);
    if (gx < 0 || gx >= this.dim || gz < 0 || gz >= this.dim) return -1;
    return gz * this.dim + gx;
  }

  public markCircle(x: number, z: number, radiusM: number, flag: number): void {
    const rCells = Math.ceil(radiusM / this.cellSize);
    const cx = Math.floor((x + this.halfMap) / this.cellSize);
    const cz = Math.floor((z + this.halfMap) / this.cellSize);
    const r2 = radiusM * radiusM;

    for (let dz = -rCells; dz <= rCells; dz++) {
      const gz = cz + dz;
      if (gz < 0 || gz >= this.dim) continue;
      for (let dx = -rCells; dx <= rCells; dx++) {
        const gx = cx + dx;
        if (gx < 0 || gx >= this.dim) continue;
        const wx = (gx + 0.5) * this.cellSize - this.halfMap;
        const wz = (gz + 0.5) * this.cellSize - this.halfMap;
        if ((wx - x) * (wx - x) + (wz - z) * (wz - z) <= r2) {
          this.cells[gz * this.dim + gx] |= flag;
        }
      }
    }
  }

  public markPolygon(pts: [number, number][], padM: number, flag: number): void {
    rasterizePolygon(pts, this.halfMap, this.cellSize, this.dim, padM, (index) => {
      this.cells[index] |= flag;
    });
  }

  public markPolyline(pts: [number, number][], halfWidthM: number, flag: number): void {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.ceil(dist / Math.max(1.5, halfWidthM * 0.6)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        this.markCircle(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, halfWidthM, flag);
      }
    }
  }

  public isBlocked(x: number, z: number, mask = 3): boolean {
    const idx = this.toIdx(x, z);
    if (idx < 0) return true;
    return (this.cells[idx] & mask) !== 0;
  }
}
