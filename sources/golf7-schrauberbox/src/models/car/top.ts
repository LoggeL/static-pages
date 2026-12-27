/**
 * The top surface of the nose (hood, fender tops, cowl panel). It is one height field, so the cut
 * panels always line up and the hood can never be lumpy.
 */
import * as THREE from 'three';
import { clamp, range, table, unique } from './math';
import { hoodCreaseX, topEdge, topY } from './shape';
import { tessellate, type P2, type Poly } from './surface';

const REAR_Z = 0.56;

interface TopDomain {
  /** side part: columns z, x from 0 to width(z) */
  zColumns: number[];
  width: (z: number) => number;
  zSplit: number;
  /** nose part: columns x, z from zSplit to front(x) */
  xColumns: number[];
  front: (x: number) => number;
}

const domain: TopDomain = (() => {
  const edge = topEdge().map((e) => e.p);
  const pts = edge.filter((p) => p.z > REAR_Z - 0.08);
  // where the outline turns from running forward to running across
  let split = pts.length - 1;
  for (let i = 0; i + 1 < pts.length; i++) {
    if (pts[i].z > 1.6 && Math.abs(pts[i + 1].x - pts[i].x) > Math.abs(pts[i + 1].z - pts[i].z)) {
      split = i;
      break;
    }
  }
  const side = pts.slice(0, split + 1);
  const nose = pts.slice(split).reverse(); // x ascending
  const zSplit = side[side.length - 1].z;
  const width = table(
    side.map((p) => p.z),
    side.map((p) => p.x),
  );
  const nx: number[] = [];
  const nz: number[] = [];
  for (const p of nose) {
    const x = Math.max(0, p.x);
    if (nx.length && x <= nx[nx.length - 1] + 1e-5) continue;
    nx.push(x);
    nz.push(p.z);
  }
  const zColumns = unique([...side.map((p) => p.z).filter((z) => z > REAR_Z), ...range(REAR_Z, zSplit, 0.075)], 0.012);
  const xColumns = unique([...nx.filter((x) => x > 0.002), 0, ...range(0, nx[nx.length - 1], 0.05)], 0.004);
  xColumns[xColumns.length - 1] = nx[nx.length - 1];
  return { zColumns, width, zSplit, xColumns, front: table(nx, nz) };
})();

export const topFront = (x: number): number => domain.front(Math.abs(x));

function sideRows(z: number): number[] {
  const xe = domain.width(z);
  const xl = hoodCreaseX(z);
  const bounds = [0];
  for (const b of [xl - 0.1, xl, xl + 0.028]) bounds.push(clamp(b, bounds[bounds.length - 1], xe));
  bounds.push(xe);
  const counts = [6, 2, 2, 5];
  const rows = [0];
  for (let i = 0; i < counts.length; i++) {
    for (let k = 1; k <= counts[i]; k++) rows.push(bounds[i] + ((bounds[i + 1] - bounds[i]) * k) / counts[i]);
  }
  return rows;
}

export interface TopPanelOptions {
  /** polygons in (z, x) */
  only?: Poly[];
  holes?: Poly[];
  offset?: number;
  /** half the grid, for faces that are only seen in passing */
  coarse?: boolean;
}

const swap = (poly: Poly): Poly => poly.map(([z, x]) => [x, z] as P2);

/** One half (x >= 0) of a panel of the top surface. */
export function topPanel(o: TopPanelOptions): THREE.BufferGeometry[] {
  const thin = (values: number[]): number[] =>
    o.coarse ? values.filter((_, i) => i % 2 === 0 || i === values.length - 1) : values;
  const a = tessellate({
    columns: thin(domain.zColumns),
    rows: (z) => thin(sideRows(z)),
    point: (z, x, out) => out.set(x, topY(x, z), z),
    sign: 1,
    only: o.only,
    holes: o.holes,
    offset: o.offset,
  });
  const b = tessellate({
    columns: thin(domain.xColumns),
    rows: (x) => {
      const front = Math.max(domain.zSplit, domain.front(x));
      return range(0, 1, o.coarse ? 1 / 4 : 1 / 7).map((t) => domain.zSplit + (front - domain.zSplit) * Math.sin((t * Math.PI) / 2));
    },
    point: (x, z, out) => out.set(x, topY(x, z), z),
    sign: -1,
    only: o.only?.map(swap),
    holes: o.holes?.map(swap),
    offset: o.offset,
  });
  return [a, b];
}
