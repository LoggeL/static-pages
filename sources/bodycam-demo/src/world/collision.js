// Statische Kollision als BVH: Kapsel, Kugel, Strahl.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const SURFACES = ["concrete", "wood", "plaster", "tile", "metal", "glass", "dirt", "grass", "gravel", "fabric"];

const _ray = new THREE.Ray();
const _seg = new THREE.Line3();
const _box = new THREE.Box3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _n = new THREE.Vector3();

export class Collision {
  /** parts: [{geometry (Weltkoordinaten), surface, pane}] */
  constructor(parts) {
    const geos = parts.map(({ geometry, surface, pane = -1 }) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      const n = g.attributes.position.count;
      const out = new THREE.BufferGeometry();
      out.setAttribute("position", new THREE.BufferAttribute(new Float32Array(g.attributes.position.array.slice(0, n * 3)), 3));
      out.setAttribute("surf", new THREE.BufferAttribute(new Uint8Array(n).fill(Math.max(0, SURFACES.indexOf(surface))), 1));
      out.setAttribute("pane", new THREE.BufferAttribute(new Int16Array(n).fill(pane), 1));
      g.dispose();
      return out;
    });
    this.geometry = mergeGeometries(geos, false);
    this.bvh = new MeshBVH(this.geometry, { maxLeafTris: 6 });
    this.surf = this.geometry.attributes.surf.array;
    this.pane = this.geometry.attributes.pane.array;
    this.brokenPanes = new Set();
  }

  /** Erster Treffer; zerbrochene Scheiben (und auf Wunsch Glas überhaupt) werden durchlaufen. */
  raycast(origin, dir, maxDist = 100, { ignoreGlass = false } = {}) {
    _ray.origin.copy(origin);
    _ray.direction.copy(dir);
    let travelled = 0;
    for (let i = 0; i < 6; i++) {
      const hit = this.bvh.raycastFirst(_ray, THREE.DoubleSide);
      if (!hit || travelled + hit.distance > maxDist) return null;
      const a = hit.face.a;
      const pane = this.pane[a];
      if (this.surf[a] === 5 && (ignoreGlass || (pane >= 0 && this.brokenPanes.has(pane)))) {
        travelled += hit.distance + 0.01;
        _ray.origin.copy(hit.point).addScaledVector(dir, 0.01);
        continue;
      }
      const normal = hit.face.normal.clone();
      if (normal.dot(dir) > 0) normal.negate();
      return { point: hit.point.clone(), normal, distance: travelled + hit.distance, surface: SURFACES[this.surf[a]], pane };
    }
    return null;
  }

  /** Schiebt eine Kapsel (Segment start..end) aus der Geometrie. Gibt die Verschiebung zurück. */
  pushCapsule(start, end, radius, out = new THREE.Vector3()) {
    _seg.start.copy(start);
    _seg.end.copy(end);
    _box.makeEmpty().expandByPoint(start).expandByPoint(end).expandByScalar(radius + 0.02);
    this.bvh.shapecast({
      intersectsBounds: (box) => box.intersectsBox(_box),
      intersectsTriangle: (tri, index) => {
        const vi = this.geometry.index.getX(index * 3);
        const pane = this.pane[vi];
        if (pane >= 0 && this.brokenPanes.has(pane)) return false;
        const d = tri.closestPointToSegment(_seg, _p1, _p2);
        if (d < radius) {
          const depth = radius - d;
          if (d > 1e-5) _n.subVectors(_p2, _p1).divideScalar(d);
          else tri.getNormal(_n);
          _seg.start.addScaledVector(_n, depth);
          _seg.end.addScaledVector(_n, depth);
        }
        return false;
      },
    });
    return out.subVectors(_seg.start, start);
  }
}
