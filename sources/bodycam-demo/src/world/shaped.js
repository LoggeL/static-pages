// Gegenstände, an denen man vorbeisehen kann (Auto unter der Plane, Regale, Tische, Stühle): Kugeln und Blicke
// treffen dort die sichtbaren Dreiecke statt der groben Kollisionsbox. Laufen und Wegsuche behalten die Box.
import * as THREE from "three";

// [x, z] wie die Aufstellorte in blender/level/furnish.py und yard.py
const SHAPED = [
  [8.4, 4.4],                                                          // Auto
  [6.95, -11.82], [9.8, -11.82],                                        // Stahlregale in der Werkstatt
  [13.25, -3.95], [13.25, -5.0], [1.75, -9.52], [4.85, -9.52],          // Metallregale
  [-4.35, -8.75], [-4.3, -7.95], [-5.15, -9.0], [-3.55, -9.45],         // Küchentisch mit Stühlen
  [0.62, -4.78], [2.3, -0.65], [3.05, -11.05], [-2.35, 1.25],           // Stühle
  [-6.25, -2.55], [2.3, 1.15],                                          // Schaukelstühle
  [10.65, -3.5], [6.45, -7.5], [12.95, -11.2], [12.15, -11.75],         // Wagen, Kompressor, Generator
];
const SLACK = 0.05;

/** Gedrehte Box als Ebenen mit Außennormale, damit man „liegt darin“ prüfen kann. */
function asVolume(geometry) {
  const pos = geometry.attributes.position, index = geometry.index;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox, center = box.getCenter(new THREE.Vector3());
  const planes = [];
  const tri = new THREE.Triangle();
  for (let i = 0; i < (index ? index.count : pos.count); i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
    tri.set(
      new THREE.Vector3().fromBufferAttribute(pos, a),
      new THREE.Vector3().fromBufferAttribute(pos, b),
      new THREE.Vector3().fromBufferAttribute(pos, c),
    );
    const plane = tri.getPlane(new THREE.Plane());
    if (plane.distanceToPoint(center) > 0) plane.negate();
    planes.push(plane);
  }
  return { box: box.clone().expandByScalar(SLACK), center, planes };
}

const inside = (volume, p) => volume.box.containsPoint(p) && volume.planes.every((q) => q.distanceToPoint(p) <= SLACK);

/** Sichtbare Dreiecke, die ganz in der Box liegen (ohne den Boden darunter). */
function harvest(volume, meshes) {
  const out = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const floor = volume.box.min.y + SLACK + 0.04;
  const bounds = new THREE.Box3();
  for (const mesh of meshes) {
    if (!bounds.setFromObject(mesh).intersectsBox(volume.box)) continue;
    const pos = mesh.geometry.attributes.position, index = mesh.geometry.index, m = mesh.matrixWorld;
    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const ia = index ? index.getX(i) : i;
      if (!inside(volume, a.fromBufferAttribute(pos, ia).applyMatrix4(m))) continue;
      if (!inside(volume, b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1).applyMatrix4(m))) continue;
      if (!inside(volume, c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2).applyMatrix4(m))) continue;
      if (Math.max(a.y, b.y, c.y) < floor) continue;
      out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }
  return out;
}

/** parts: Kollisionsteile {geometry, surface, pane}; meshes: sichtbare Meshes. Gibt die Teile für Strahlen zurück. */
export function shapedParts(parts, meshes) {
  const boxes = parts.filter((p) => p.surface !== "glass").map((part) => {
    part.geometry.computeBoundingBox();
    const b = part.geometry.boundingBox;
    return { part, x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, w: b.max.x - b.min.x, d: b.max.z - b.min.z, top: b.max.y };
  }).filter((b) => Math.min(b.w, b.d) > 0.25 && Math.max(b.w, b.d) < 5.5 && b.top > 0.25);

  const swap = new Map();
  for (const [x, z] of SHAPED) {
    let best = null, bd = 0.45;
    for (const b of boxes) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bd && !swap.has(b.part)) { bd = d; best = b; }
    }
    if (!best) { console.warn("Keine Kollisionsbox bei", x, z); continue; }
    const triangles = harvest(asVolume(best.part.geometry), meshes);
    if (triangles.length < 9 * 12) { console.warn("Keine sichtbare Form bei", x, z); continue; }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(triangles, 3));
    swap.set(best.part, { geometry, surface: best.part.surface });
  }
  return parts.map((p) => swap.get(p) ?? p);
}
