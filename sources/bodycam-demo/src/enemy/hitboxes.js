// Trefferzonen als Kapseln an den Knochen. Positionen in Weltkoordinaten, je Gegner und Frame bei Bedarf.
import * as THREE from 'three';
import { B } from './rig.js';
import { rayCapsule, closestOnSegment } from './math.js';

const V = () => new THREE.Vector3();

// [zone, knochenA, offsetA, knochenB, offsetB, radius, seite]
// Offsets in Ruhekoordinaten des Knochens (x links, y oben, z vorn).
const DEFS = [
  ['head', B.head, [0, 0.055, 0.02], B.head, [0, 0.125, 0.025], 0.112, 0],
  ['head', B.neck, [0, 0.01, 0], B.head, [0, 0.02, 0.01], 0.07, 0],
  ['torso', B.hips, [0, -0.04, 0], B.spine, [0, 0.02, 0], 0.158, 0],
  ['torso', B.spine, [0, 0, 0.01], B.chest, [0, 0.06, 0.015], 0.165, 0],
  ['torso', B.chest, [-0.085, 0.06, 0.01], B.chest, [0.085, 0.06, 0.01], 0.16, 0],
  ['torso', B.upperarmL, [-0.07, -0.02, 0], B.upperarmR, [0.07, -0.02, 0], 0.105, 0],
  ['arm', B.upperarmL, null, B.forearmL, null, 0.068, 1],
  ['arm', B.forearmL, null, B.handL, null, 0.053, 1],
  ['arm', B.handL, null, B.handL, 'tip', 0.05, 1],
  ['arm', B.upperarmR, null, B.forearmR, null, 0.068, -1],
  ['arm', B.forearmR, null, B.handR, null, 0.053, -1],
  ['arm', B.handR, null, B.handR, 'tip', 0.05, -1],
  ['leg', B.thighL, null, B.shinL, null, 0.098, 1],
  ['leg', B.shinL, null, B.footL, null, 0.073, 1],
  ['leg', B.footL, null, B.toeL, null, 0.062, 1],
  ['leg', B.thighR, null, B.shinR, null, 0.098, -1],
  ['leg', B.shinR, null, B.footR, null, 0.073, -1],
  ['leg', B.footR, null, B.toeR, null, 0.062, -1],
];

export class Hitboxes {
  constructor(rig) {
    this.rig = rig;
    this.caps = DEFS.map(d => ({ zone: d[0], side: d[6], radius: d[5], a: V(), b: V(), def: d }));
    this.center = V();
    this.bound = 1.4;
    this.stamp = -1;
  }

  update(pose, groupPos, qBody, stamp) {
    if (stamp === this.stamp) return this;
    this.stamp = stamp;
    const rig = this.rig;
    const point = (bone, off, out) => {
      if (off === 'tip') {
        const fore = bone === B.handL ? B.forearmL : B.forearmR;
        out.copy(rig.restPos[bone]).sub(rig.restPos[fore]).setLength(0.085).applyQuaternion(pose.D[bone]);
      } else if (off) out.set(off[0], off[1], off[2]).applyQuaternion(pose.D[bone]);
      else out.set(0, 0, 0);
      return out.add(pose.P[bone]).applyQuaternion(qBody).add(groupPos);
    };
    for (const c of this.caps) {
      const d = c.def;
      point(d[1], d[2], c.a);
      point(d[3], d[4], c.b);
    }
    this.center.set(0, 0, 0).add(this.caps[3].a).add(this.caps[2].a).multiplyScalar(0.5);
    let r = 0;
    for (const c of this.caps) r = Math.max(r, c.a.distanceTo(this.center) + c.radius, c.b.distanceTo(this.center) + c.radius);
    this.bound = r;
    return this;
  }

  // Nächster Treffer entlang des Strahls (dir normiert).
  raycast(origin, dir, maxDist) {
    const ox = this.center.x - origin.x, oy = this.center.y - origin.y, oz = this.center.z - origin.z;
    const along = ox * dir.x + oy * dir.y + oz * dir.z;
    const off2 = ox * ox + oy * oy + oz * oz - along * along;
    if (off2 > this.bound * this.bound || along < -this.bound || along > maxDist + this.bound) return null;
    let best = null, bt = maxDist;
    for (const c of this.caps) {
      const t = rayCapsule(origin, dir, c.a, c.b, c.radius);
      if (t >= 0 && t <= bt) { bt = t; best = c; }
    }
    if (!best) return null;
    const point = V().copy(dir).multiplyScalar(bt).add(origin);
    const near = closestOnSegment(point, best.a, best.b, V());
    const normal = V().copy(point).sub(near).normalize();
    return { zone: best.zone, side: best.side, point, normal, distance: bt };
  }
}
