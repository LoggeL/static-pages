// Positionsbasierter Ragdoll (Verlet) auf den Skelettgelenken: starre Becken- und Brustkörper, Längen-,
// Winkel- und Abstandsgrenzen, Selbst- und Weltkollision, danach Einschlafen (kein Zittern).
// Die Knochendrehungen werden schrittweise aus der Todes-Pose fortgeschrieben, dadurch kein Sprung und
// kein Verdrehen.
import * as THREE from 'three';
import { B, PARENT, Pose } from './rig.js';
import { clamp } from './math.js';

const V = () => new THREE.Vector3();
const Qn = () => new THREE.Quaternion();

// Partikel: Name, Radius, Masse
const PARTS = [
  ['pelvis', 0.12, 12], ['spine', 0.12, 10], ['chest', 0.135, 14], ['neck', 0.07, 3], ['headBase', 0.075, 2], ['headTop', 0.1, 4],
  ['shL', 0.085, 4], ['elL', 0.05, 2], ['wrL', 0.04, 1.2], ['haL', 0.032, 0.5],
  ['shR', 0.085, 4], ['elR', 0.05, 2], ['wrR', 0.04, 1.2], ['haR', 0.032, 0.5],
  ['hipL', 0.1, 6], ['knL', 0.065, 4], ['anL', 0.055, 2.5], ['toL', 0.035, 0.8],
  ['hipR', 0.1, 6], ['knR', 0.065, 4], ['anR', 0.055, 2.5], ['toR', 0.035, 0.8],
];
export const J = Object.fromEntries(PARTS.map((p, i) => [p[0], i]));
const N = PARTS.length;
const JOINT_BONE = {
  pelvis: B.hips, spine: B.spine, chest: B.chest, neck: B.neck, headBase: B.head,
  shL: B.upperarmL, elL: B.forearmL, wrL: B.handL, shR: B.upperarmR, elR: B.forearmR, wrR: B.handR,
  hipL: B.thighL, knL: B.shinL, anL: B.footL, toL: B.toeL, hipR: B.thighR, knR: B.shinR, anR: B.footR, toR: B.toeR,
};

// [a, b, steifigkeit, minFaktor, maxFaktor]  (min/max relativ zur Ruhelänge)
const LINKS = [
  // Knochen
  ['pelvis', 'spine'], ['spine', 'chest'], ['chest', 'neck'], ['neck', 'headBase'], ['headBase', 'headTop'],
  ['shL', 'elL'], ['elL', 'wrL'], ['wrL', 'haL'], ['shR', 'elR'], ['elR', 'wrR'], ['wrR', 'haR'],
  ['hipL', 'knL'], ['knL', 'anL'], ['anL', 'toL'], ['hipR', 'knR'], ['knR', 'anR'], ['anR', 'toR'],
  // Becken starr
  ['pelvis', 'hipL'], ['pelvis', 'hipR'], ['hipL', 'hipR'], ['spine', 'hipL'], ['spine', 'hipR'],
  // Brustkorb starr
  ['chest', 'shL'], ['chest', 'shR'], ['neck', 'shL'], ['neck', 'shR'], ['shL', 'shR'], ['spine', 'shL', 0.5], ['spine', 'shR', 0.5],
  // Rumpfbeugung und -drehung
  ['pelvis', 'chest', 0.8, 0.92, 1.0], ['pelvis', 'neck', 0.5, 0.86, 1.01],
  ['hipL', 'shL', 0.35, 0.9, 1.06], ['hipR', 'shR', 0.35, 0.9, 1.06], ['hipL', 'shR', 0.35, 0.92, 1.06], ['hipR', 'shL', 0.35, 0.92, 1.06],
  // Kopf nicht abknicken
  ['chest', 'headBase', 0.8, 0.88, 1.02], ['chest', 'headTop', 0.4, 0.84, 1.05],
];
// Mindestabstände (Selbstkollision), Meter
const APART = [
  ['knL', 'knR', 0.13], ['anL', 'anR', 0.1], ['toL', 'toR', 0.08], ['knL', 'anR', 0.1], ['knR', 'anL', 0.1],
  ['elL', 'chest', 0.2], ['elR', 'chest', 0.2], ['elL', 'spine', 0.17], ['elR', 'spine', 0.17],
  ['wrL', 'chest', 0.18], ['wrR', 'chest', 0.18], ['wrL', 'pelvis', 0.15], ['wrR', 'pelvis', 0.15],
  ['wrL', 'spine', 0.16], ['wrR', 'spine', 0.16], ['headTop', 'shL', 0.15], ['headTop', 'shR', 0.15],
  ['knL', 'chest', 0.22], ['knR', 'chest', 0.22], ['anL', 'pelvis', 0.2], ['anR', 'pelvis', 0.2], ['elL', 'elR', 0.1], ['wrL', 'wrR', 0.07],
];
// Kollisionsproben mitten auf langen Knochen
const MIDS = [
  ['hipL', 'knL', 0.075], ['knL', 'anL', 0.055], ['hipR', 'knR', 0.075], ['knR', 'anR', 0.055],
  ['shL', 'elL', 0.05], ['elL', 'wrL', 0.042], ['shR', 'elR', 0.05], ['elR', 'wrR', 0.042],
  ['pelvis', 'spine', 0.12], ['spine', 'chest', 0.13], ['chest', 'headBase', 0.09],
];

// Rumpf mit Weste und Rucksack ist je nach Lage unterschiedlich dick: [Teil, Grund, Rückenlage, Bauchlage] in Metern.
// Gemessen am Modell: hinter Becken/Brust 0,20/0,235, davor 0,15/0,21.
const THICK = [
  ['pelvis', 0.12, 0.2, 0.145], ['spine', 0.12, 0.215, 0.18], ['chest', 0.135, 0.225, 0.195],
  ['headBase', 0.075, 0.13, 0.1], ['headTop', 0.1, 0.13, 0.11],
];

const G = -9.81;
const STEP = 1 / 120;
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), qa = Qn(), qb = Qn(), qc = Qn();

// Verlet-Schritt mit Kollision für eine Punktmenge
function collidePoint(world, x, prev, r, friction) {
  a5.copy(x);
  let n = world.collideSphere(x, r);
  const gy = world.groundHeight(x.x, x.z, x.y + 0.25);
  if (gy != null && x.y - r < gy) {
    x.y = gy + r;
    if (!n) n = a4.set(0, 1, 0);
  }
  if (!n) return false;
  const vx = a5.x - prev.x, vy = a5.y - prev.y, vz = a5.z - prev.z;
  const vn = vx * n.x + vy * n.y + vz * n.z;
  const keep = 1 - friction;
  prev.set(
    x.x - (vx - n.x * vn) * keep - n.x * Math.max(vn, 0) * 0.1,
    x.y - (vy - n.y * vn) * keep - n.y * Math.max(vn, 0) * 0.1,
    x.z - (vz - n.z * vn) * keep - n.z * Math.max(vn, 0) * 0.1,
  );
  return true;
}

function antiTunnel(world, x, prev, r) {
  const d = a1.copy(x).sub(prev);
  const len = d.length();
  if (len < r * 0.8) return;
  d.divideScalar(len);
  const hit = world.raycast(prev, d, len + r * 0.5);
  if (hit) {
    x.copy(hit.point).addScaledVector(hit.normal, r * 1.02);
    prev.copy(x);
  }
}

function frameFrom(side, up, out) {
  a1.copy(up).normalize();
  a2.copy(side).addScaledVector(a1, -side.dot(a1)).normalize();
  a3.crossVectors(a2, a1); // vorwärts
  _m.makeBasis(a2, a1, a3);
  return out.setFromRotationMatrix(_m);
}
const _m = new THREE.Matrix4();

export class Ragdoll {
  constructor(rig, world) {
    this.rig = rig;
    this.world = world;
    this.x = Array.from({ length: N }, V);
    this.prev = Array.from({ length: N }, V);
    this.frame = Array.from({ length: N }, V);
    this.r = PARTS.map(p => p[1]);
    this.im = PARTS.map(p => 1 / p[2]);
    this.pose = new Pose();
    this.asleep = false;
    this.age = 0;
    this.calm = 0;
    this.acc = 0;
    this.peak = 0;
    this.landed = false;
    this.onLand = null;
    this.links = null;
  }

  // world-Positionen der Partikel aus einer Pose
  static joints(rig, pose, groupPos, qBody, out) {
    for (const [name, bone] of Object.entries(JOINT_BONE)) out[J[name]].copy(pose.P[bone]);
    for (const [name, hand, fore] of [['haL', B.handL, B.forearmL], ['haR', B.handR, B.forearmR]]) {
      out[J[name]].copy(rig.restPos[hand]).sub(rig.restPos[fore]).setLength(0.09).applyQuaternion(pose.D[hand]).add(pose.P[hand]);
    }
    out[J.headTop].copy(rig.headTop).setY(rig.headTop.y * 0.8).applyQuaternion(pose.D[B.head]).add(pose.P[B.head]);
    for (const p of out) p.applyQuaternion(qBody).add(groupPos);
    return out;
  }

  // vel: Vector3[] Geschwindigkeiten je Partikel (m/s)
  start(pose, groupPos, bodyYaw, velocities) {
    const rig = this.rig;
    this.groupPos = groupPos.clone();
    this.qBody = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), bodyYaw);
    this.qInv = this.qBody.clone().invert();
    this.pose.copy(pose);
    Ragdoll.joints(rig, pose, groupPos, this.qBody, this.x);
    for (let i = 0; i < N; i++) this.prev[i].copy(this.x[i]).addScaledVector(velocities[i], -STEP);
    // Ruhelängen aus der Bindepose (nicht aus der Todes-Pose), damit nichts gestreckt bleibt.
    const rest = Array.from({ length: N }, V);
    const restPose = new Pose();
    restPose.P[B.hips].copy(rig.restPos[B.hips]);
    restPose.fk(rig);
    Ragdoll.joints(rig, restPose, new THREE.Vector3(), new THREE.Quaternion(), rest);
    this.links = LINKS.map(([a, b, k = 1, min = 1, max = 1]) => {
      const L = rest[J[a]].distanceTo(rest[J[b]]);
      return { i: J[a], j: J[b], k, min: L * min, max: L * max };
    });
    this.len = (a, b) => rest[J[a]].distanceTo(rest[J[b]]);
    this.legs = ['L', 'R'].map(s => ({
      hip: J['hip' + s], kn: J['kn' + s], an: J['an' + s], toe: J['to' + s], side: s === 'L' ? 1 : -1,
      a: this.len('hip' + s, 'kn' + s), b: this.len('kn' + s, 'an' + s),
    }));
    this.arms = ['L', 'R'].map(s => ({
      sh: J['sh' + s], el: J['el' + s], wr: J['wr' + s], side: s === 'L' ? 1 : -1,
      a: this.len('sh' + s, 'el' + s), b: this.len('el' + s, 'wr' + s),
    }));
    // Ellbogen/Knie nicht in sich zusammenklappen
    for (const l of this.legs) this.links.push({ i: l.hip, j: l.an, k: 0.6, min: (l.a + l.b) * 0.42, max: (l.a + l.b) * 1.0 });
    for (const l of this.arms) this.links.push({ i: l.sh, j: l.wr, k: 0.6, min: (l.a + l.b) * 0.3, max: (l.a + l.b) * 1.0 });
    // Fuß- und Handgelenk: Winkel zum Unterschenkel/Unterarm begrenzen (über den Abstand zum nächsten Gelenk)
    for (const side of ['L', 'R']) {
      const kn = rest[J['kn' + side]], an = rest[J['an' + side]], to = rest[J['to' + side]];
      const a = kn.distanceTo(an), b = an.distanceTo(to);
      const bend = V().copy(an).sub(kn).angleTo(V().copy(to).sub(an)); // Ruhewinkel Schienbein/Fuß
      const span = phi => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(phi));
      this.links.push({ i: J['kn' + side], j: J['to' + side], k: 0.6, min: span(bend + 0.35), max: span(Math.max(0, bend - 0.75)) });
      const c = this.len('el' + side, 'wr' + side), d = this.len('wr' + side, 'ha' + side);
      this.links.push({ i: J['el' + side], j: J['ha' + side], k: 0.5, min: Math.sqrt(c * c + d * d + 2 * c * d * Math.cos(1.15)), max: c + d });
    }
    this.apart = APART.map(([a, b, d]) => ({ i: J[a], j: J[b], d: Math.min(d, this.x[J[a]].distanceTo(this.x[J[b]]) + 0.02) }));
    this.apartFull = APART.map(([, , d]) => d);
    this.mids = MIDS.map(([a, b, r]) => ({ i: J[a], j: J[b], r }));
    // Referenz für die fortlaufende Orientierung
    this.prevFrames = { hips: this.pelvisFrame(Qn()), chest: this.chestFrame(Qn()) };
  }

  pelvisFrame(out) {
    const x = this.x;
    return frameFrom(V().copy(x[J.hipL]).sub(x[J.hipR]), V().copy(x[J.spine]).sub(x[J.pelvis]), out);
  }
  chestFrame(out) {
    const x = this.x;
    return frameFrom(V().copy(x[J.shL]).sub(x[J.shR]), V().copy(x[J.neck]).sub(x[J.chest]), out);
  }

  impulse(index, dv) { this.prev[index].addScaledVector(dv, -STEP); this.wake(); }

  wake() { this.asleep = false; this.calm = 0; this.age = Math.min(this.age, 3); }

  link(i, j, k, min, max) {
    const a = this.x[i], b = this.x[j];
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    const target = d < min ? min : d > max ? max : d;
    if (target === d) return;
    const wa = this.im[i], wb = this.im[j];
    const f = ((d - target) / d / (wa + wb)) * k;
    a.x += dx * f * wa; a.y += dy * f * wa; a.z += dz * f * wa;
    b.x -= dx * f * wb; b.y -= dy * f * wb; b.z -= dz * f * wb;
  }

  // Verschiebt Partikel um corr*w und die Gegenpartikel gemeinsam entgegen (Impulserhaltung).
  shift(i, corr, w, others) {
    // Gelenkanschlag unelastisch: reine Lagekorrektur (kein neuer Schwung), und die Geschwindigkeit in den
    // Anschlag hinein wird geschluckt. Sonst pumpt eine nicht erfüllbare Grenze Energie in den Körper.
    const len = corr.length();
    if (len < 1e-7) return;
    const nx = corr.x / len, ny = corr.y / len, nz = corr.z / len;
    this.stop(i, corr, w, nx, ny, nz);
    for (const o of others) this.stop(o, corr, -w / others.length, -nx, -ny, -nz);
  }

  stop(i, corr, w, nx, ny, nz) {
    const x = this.x[i], p = this.prev[i];
    x.addScaledVector(corr, w);
    p.addScaledVector(corr, w);
    const vn = (x.x - p.x) * nx + (x.y - p.y) * ny + (x.z - p.z) * nz;
    if (vn < 0) { p.x += nx * vn * 0.5; p.y += ny * vn * 0.5; p.z += nz * vn * 0.5; }
  }

  limits() {
    const x = this.x;
    // Becken- und Brustachsen
    const px = V().copy(x[J.hipL]).sub(x[J.hipR]).normalize();
    const py = V().copy(x[J.spine]).sub(x[J.pelvis]);
    py.addScaledVector(px, -py.dot(px)).normalize();
    const pz = V().crossVectors(px, py);
    const cx = V().copy(x[J.shL]).sub(x[J.shR]).normalize();
    const cy = V().copy(x[J.neck]).sub(x[J.chest]);
    cy.addScaledVector(cx, -cy.dot(cx)).normalize();
    const cz = V().crossVectors(cx, cy);
    const pelvisSet = [J.pelvis, J.hipL, J.hipR], chestSet = [J.chest, J.shL, J.shR];

    for (const l of this.legs) {
      // Hüftkegel
      const t = a1.copy(x[l.kn]).sub(x[l.hip]).normalize();
      const lx = t.dot(px) * l.side, ly = t.dot(py), lz = t.dot(pz);
      let flex = Math.atan2(lz, -ly), abd = Math.asin(clamp(lx, -1, 1));
      const f2 = clamp(flex, -0.4, 1.75), a2c = clamp(abd, -0.28, 0.7);
      if (Math.abs(f2 - flex) > 0.01 || Math.abs(a2c - abd) > 0.01) {
        const target = V().set(0, 0, 0)
          .addScaledVector(px, Math.sin(a2c) * l.side)
          .addScaledVector(py, -Math.cos(a2c) * Math.cos(f2))
          .addScaledVector(pz, Math.cos(a2c) * Math.sin(f2));
        const corr = target.multiplyScalar(l.a).add(x[l.hip]).sub(x[l.kn]);
        this.shift(l.kn, corr, 0.3, pelvisSet);
      }
      // Knie: knickt nur nach vorn. Die Beugeebene darf mit der Hüftdrehung kippen (nach außen weit,
      // nach innen wenig), sonst bleiben die Knie bei Liegenden wie aufgestellt stehen.
      const down = V().copy(py).negate();
      const dir = V().copy(x[l.kn]).sub(x[l.hip]).normalize();
      qa.setFromUnitVectors(down, dir);
      const fwd = V().copy(pz).applyQuaternion(qa), axis = V().copy(px).applyQuaternion(qa);
      const m = V().copy(x[l.an]).sub(x[l.hip]).multiplyScalar(-l.a / (l.a + l.b)).add(x[l.kn]).sub(x[l.hip]);
      const mf = m.dot(fwd), ms = m.dot(axis) * l.side; // ms > 0: nach außen
      // Über den Winkel begrenzen (Auslenkung bleibt), sonst reißt die Grenze ein weit gekipptes Knie zurück.
      const bend = Math.hypot(mf, ms);
      let nf = mf, ns = ms;
      if (bend < 0.04) ns = clamp(ms, -0.03, 0.035);
      else {
        const th = Math.atan2(ms, mf), ok = clamp(th, -0.45, 1.1);
        if (ok !== th) { nf = Math.cos(ok) * bend; ns = Math.sin(ok) * bend; }
      }
      nf = Math.max(nf, 0.012);
      if (nf !== mf || ns !== ms) {
        const corr = fwd.multiplyScalar((nf - mf) * 0.8).addScaledVector(axis, (ns - ms) * 0.6 * l.side);
        this.shift(l.kn, corr, 0.65, [l.hip, l.an]);
      }
    }

    // Füße zeigen zur Kniescheibe hin, nie nach hinten
    for (const l of this.legs) {
      const thigh = V().copy(x[l.kn]).sub(x[l.hip]).normalize(), shin = V().copy(x[l.an]).sub(x[l.kn]).normalize();
      const fwd = V().copy(pz).applyQuaternion(qa.setFromUnitVectors(V().copy(py).negate(), thigh));
      fwd.applyQuaternion(qa.setFromUnitVectors(thigh, shin));
      const foot = V().copy(x[l.toe]).sub(x[l.an]);
      const len = foot.length() || 1, along = foot.dot(fwd) / len;
      if (along < 0.45) this.shift(l.toe, fwd.multiplyScalar((0.45 - along) * len * 0.7), 0.7, [l.an]);
    }

    for (const l of this.arms) {
      // Schulterkegel: nicht weit hinter den Rücken, nicht quer durch die Brust
      const u = a1.copy(x[l.el]).sub(x[l.sh]).normalize();
      let lx = u.dot(cx) * l.side;
      const ly = u.dot(cy);
      let lz = u.dot(cz);
      const nz = Math.max(lz, -0.55), nx = Math.max(lx, nz > 0.5 ? -0.55 : -0.3), ny = Math.min(ly, 0.85);
      if (nz !== lz || nx !== lx || ny !== ly) {
        const target = V().set(0, 0, 0).addScaledVector(cx, nx * l.side).addScaledVector(cy, ny).addScaledVector(cz, nz).normalize();
        const corr = target.multiplyScalar(l.a).add(x[l.sh]).sub(x[l.el]);
        this.shift(l.el, corr, 0.3, chestSet);
      }
      // Ellbogen nicht überstrecken
      const down = V().copy(cy).negate();
      const dir = V().copy(x[l.el]).sub(x[l.sh]).normalize();
      qa.setFromUnitVectors(down, dir);
      const fwd = V().copy(cz).applyQuaternion(qa);
      const m = V().copy(x[l.wr]).sub(x[l.sh]).multiplyScalar(-l.a / (l.a + l.b)).add(x[l.el]).sub(x[l.sh]);
      const mf = m.dot(fwd);
      if (mf > 0.07) this.shift(l.el, fwd.multiplyScalar((0.07 - mf) * 0.4), 0.6, [l.sh, l.wr]);
    }

    // Hals und Kopf
    for (const [from, to, max] of [[J.neck, J.headBase, 0.65], [J.headBase, J.headTop, 0.9]]) {
      const d = a1.copy(x[to]).sub(x[from]);
      const len = d.length();
      d.divideScalar(len || 1);
      const ang = Math.acos(clamp(d.dot(cy), -1, 1));
      if (ang > max) {
        const axis = V().crossVectors(cy, d).normalize();
        const target = V().copy(cy).applyAxisAngle(axis, max).multiplyScalar(len).add(x[from]);
        this.shift(to, target.sub(x[to]), 0.4, [J.chest, from]);
      }
    }
  }

  // Radien des Rumpfs der Lage anpassen (langsam, damit nichts weggeschleudert wird).
  thickness(h) {
    const x = this.x;
    // Höhe der Blickrichtung (quer x hoch): +1 = liegt auf dem Rücken, -1 = auf dem Bauch
    const faceY = (l, r, a, b) => a3.crossVectors(a1.copy(x[l]).sub(x[r]), a2.copy(x[b]).sub(x[a])).normalize().y;
    const pel = faceY(J.hipL, J.hipR, J.pelvis, J.spine), che = faceY(J.shL, J.shR, J.chest, J.neck);
    for (const [name, base, back, front] of THICK) {
      const f = clamp((name === 'pelvis' ? pel : che) * 1.3, -1, 1);
      const target = f > 0 ? base + (back - base) * f : base + (front - base) * -f;
      const i = J[name];
      this.r[i] += clamp(target - this.r[i], -0.5 * h, 0.5 * h);
    }
  }

  step(h) {
    const x = this.x, prev = this.prev, world = this.world;
    this.thickness(h);
    // nach dem Aufschlag mehr Dämpfung (der Körper federt und schlackert nicht nach)
    const damping = (this.age < 1.6 ? 0.995 : this.age < 4.5 ? 0.98 : 0.94) * (this.landed ? 0.992 : 1);
    for (let i = 0; i < N; i++) {
      const p = x[i], o = prev[i];
      let vx = (p.x - o.x) * damping, vy = (p.y - o.y) * damping, vz = (p.z - o.z) * damping;
      const sp = Math.hypot(vx, vy, vz), max = 8 * h;
      if (sp > max) { vx *= max / sp; vy *= max / sp; vz *= max / sp; }
      o.copy(p);
      p.x += vx; p.y += vy + G * h * h; p.z += vz;
    }
    for (let it = 0; it < 7; it++) {
      for (const l of this.links) this.link(l.i, l.j, l.k, l.min, l.max);
      if (it === 1 || it === 4) {
        this.limits();
        for (let k = 0; k < this.apart.length; k++) {
          const a = this.apart[k];
          a.d = Math.min(this.apartFull[k], a.d + h * 0.3);
          this.link(a.i, a.j, 0.5, a.d, Infinity);
        }
      }
    }
    for (let i = 0; i < N; i++) {
      antiTunnel(world, x[i], prev[i], this.r[i]);
      collidePoint(world, x[i], prev[i], this.r[i], i === J.toL || i === J.toR || i === J.anL || i === J.anR ? 0.3 : 0.22);
    }
    for (const m of this.mids) {
      const mid = a2.copy(x[m.i]).add(x[m.j]).multiplyScalar(0.5);
      const before = a3.copy(mid);
      if (world.collideSphere(mid, m.r)) {
        mid.sub(before);
        x[m.i].add(mid); x[m.j].add(mid);
        prev[m.i].lerp(x[m.i], 0.15); prev[m.j].lerp(x[m.j], 0.15);
      }
    }
    for (let it = 0; it < 2; it++) for (const l of this.links) if (l.k >= 0.8) this.link(l.i, l.j, 1, l.min, l.max);
    for (let i = 0; i < N; i++) {
      const gy = world.groundHeight(x[i].x, x[i].z, x[i].y + 0.25);
      if (gy != null && x[i].y < gy + this.r[i] * 0.88) x[i].y = gy + this.r[i] * 0.88;
    }
    this.age += h;
  }

  update(dt) {
    if (this.asleep) return false;
    this.acc = Math.min(this.acc + dt, 0.1);
    let steps = 0;
    while (this.acc >= STEP) {
      for (let i = 0; i < N; i++) this.frame[i].copy(this.x[i]);
      this.step(STEP);
      this.acc -= STEP;
      steps++;
      let move = 0;
      for (let i = 0; i < N; i++) move = Math.max(move, this.x[i].distanceToSquared(this.frame[i]));
      const speed = Math.sqrt(move) / STEP;
      this.speed = speed;
      this.calm = speed < 0.16 && this.age > 1.2 ? this.calm + STEP : 0;
      // Aufschlag des Rumpfs melden
      const vy = (this.x[J.chest].y - this.frame[J.chest].y) / STEP;
      if (vy < this.peak) this.peak = vy;
      else if (!this.landed && this.peak < -1.1 && vy > this.peak * 0.4) {
        this.landed = true;
        this.onLand?.(this.x[J.chest]);
      }
      if (this.calm > 0.45 || this.age > 6.5) { this.asleep = true; this.acc = 0; break; }
    }
    if (steps) this.updatePose();
    return steps > 0;
  }

  updatePose() {
    const x = this.x, pose = this.pose, D = pose.D, rig = this.rig, qInv = this.qInv;
    const prevD = this.prevD || (this.prevD = Array.from({ length: D.length }, Qn));
    for (let i = 0; i < D.length; i++) prevD[i].copy(D[i]);

    // Starre Körper: Änderung des Rahmens seit dem letzten Mal anwenden
    const rigid = (bone, key, now) => {
      qb.copy(this.prevFrames[key]).invert().premultiply(now); // Weltdrehung seit zuletzt
      qc.copy(qInv).multiply(qb).multiply(this.qBody); // in den Modellraum
      D[bone].copy(qc).multiply(prevD[bone]).normalize();
      this.prevFrames[key].copy(now);
    };
    rigid(B.hips, 'hips', this.pelvisFrame(this._pf || (this._pf = Qn())));
    rigid(B.chest, 'chest', this.chestFrame(this._cf || (this._cf = Qn())));
    // Wirbelsäule: Mitte zwischen Becken und Brust, dann so geschwenkt, dass der Brustknochen auf dem Partikel liegt.
    D[B.spine].copy(D[B.hips]).slerp(D[B.chest], 0.5);
    const restSpine = V().copy(rig.restPos[B.chest]).sub(rig.restPos[B.spine]).normalize().applyQuaternion(D[B.spine]);
    const spineNow = V().copy(x[J.chest]).sub(x[J.spine]).applyQuaternion(qInv).normalize();
    D[B.spine].premultiply(qb.setFromUnitVectors(restSpine, spineNow)).normalize();

    // Gliedmaßen: mit dem Elternknochen mitdrehen, dann auf die neue Richtung schwenken
    const carry = bone => {
      const p = PARENT[bone];
      qa.copy(prevD[p]).invert().premultiply(D[p]);
      D[bone].copy(qa).multiply(prevD[bone]);
    };
    const aim = (bone, from, to, restDir) => {
      carry(bone);
      const cur = V().copy(restDir).applyQuaternion(D[bone]).normalize();
      const want = V().copy(x[to]).sub(x[from]).applyQuaternion(qInv).normalize();
      D[bone].premultiply(qa.setFromUnitVectors(cur, want)).normalize();
    };
    const R = rig.restPos;
    const dir = (a, b) => V().copy(R[b]).sub(R[a]).normalize();
    this.rest || (this.rest = {
      neck: dir(B.neck, B.head), head: V().copy(rig.headTop).setY(rig.headTop.y * 0.8).normalize(),
      uaL: dir(B.upperarmL, B.forearmL), faL: dir(B.forearmL, B.handL), uaR: dir(B.upperarmR, B.forearmR), faR: dir(B.forearmR, B.handR),
      thL: dir(B.thighL, B.shinL), shL: dir(B.shinL, B.footL), thR: dir(B.thighR, B.shinR), shR: dir(B.shinR, B.footR),
      ftL: dir(B.footL, B.toeL), ftR: dir(B.footR, B.toeR),
    });
    const r = this.rest;
    aim(B.neck, J.neck, J.headBase, r.neck);
    aim(B.head, J.headBase, J.headTop, r.head);
    // Schlüsselbeine auf die Schulter-Partikel schwenken
    const chestAt = V().copy(x[J.chest]).sub(this.groupPos).applyQuaternion(qInv);
    for (const [clav, upper, p] of [[B.shoulderL, B.upperarmL, J.shL], [B.shoulderR, B.upperarmR, J.shR]]) {
      carry(clav);
      const base = V().copy(R[clav]).sub(R[B.chest]).applyQuaternion(D[B.chest]).add(chestAt);
      const cur = V().copy(R[upper]).sub(R[clav]).normalize().applyQuaternion(D[clav]);
      const want = V().copy(x[p]).sub(this.groupPos).applyQuaternion(qInv).sub(base).normalize();
      D[clav].premultiply(qa.setFromUnitVectors(cur, want)).normalize();
    }
    aim(B.upperarmL, J.shL, J.elL, r.uaL); aim(B.forearmL, J.elL, J.wrL, r.faL); aim(B.handL, J.wrL, J.haL, r.faL);
    aim(B.upperarmR, J.shR, J.elR, r.uaR); aim(B.forearmR, J.elR, J.wrR, r.faR); aim(B.handR, J.wrR, J.haR, r.faR);
    aim(B.thighL, J.hipL, J.knL, r.thL); aim(B.shinL, J.knL, J.anL, r.shL); aim(B.footL, J.anL, J.toL, r.ftL); carry(B.toeL);
    aim(B.thighR, J.hipR, J.knR, r.thR); aim(B.shinR, J.knR, J.anR, r.shR); aim(B.footR, J.anR, J.toR, r.ftR); carry(B.toeR);

    pose.P[B.hips].copy(x[J.pelvis]).sub(this.groupPos).applyQuaternion(qInv);
    pose.fk(rig, B.spine);
  }
}

// Fallende Waffe: starrer Körper aus wenigen Punkten.
export class DroppedWeapon {
  constructor(world, localPoints) {
    this.world = world;
    this.local = localPoints; // [Griff, Mündung, Schaft, Magazinboden, Visier]
    this.x = localPoints.map(V);
    this.prev = localPoints.map(V);
    this.pos = V();
    this.q = Qn();
    this.asleep = true;
    this.links = [];
    for (let i = 0; i < localPoints.length; i++) {
      for (let j = i + 1; j < localPoints.length; j++) this.links.push([i, j, localPoints[i].distanceTo(localPoints[j])]);
    }
    const [, muzzle, butt, mag, sight] = localPoints;
    this.invLocal = frameFrom(V().copy(muzzle).sub(butt), V().copy(sight).sub(mag), Qn()).invert();
    this.onHit = null;
  }

  start(pos, q, vel, spin) {
    this.age = 0; this.calm = 0; this.acc = 0; this.asleep = false; this.hit = false;
    this.pos.copy(pos);
    this.q.copy(q);
    const centre = V().set(0, 0, -0.1).applyQuaternion(q).add(pos);
    for (let i = 0; i < this.local.length; i++) {
      this.x[i].copy(this.local[i]).applyQuaternion(q).add(pos);
      const v = V().copy(this.x[i]).sub(centre);
      v.crossVectors(spin, v).add(vel);
      this.prev[i].copy(this.x[i]).addScaledVector(v, -STEP);
    }
  }

  update(dt) {
    if (this.asleep) return;
    this.acc = Math.min(this.acc + dt, 0.1);
    const x = this.x, prev = this.prev;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      let move = 0;
      for (let i = 0; i < x.length; i++) {
        const p = x[i], o = prev[i];
        const k = this.age < 2 ? 0.998 : 0.95;
        const vx = (p.x - o.x) * k, vy = (p.y - o.y) * k, vz = (p.z - o.z) * k;
        o.copy(p);
        p.x += vx; p.y += vy + G * STEP * STEP; p.z += vz;
      }
      for (let it = 0; it < 5; it++) {
        for (const [i, j, L] of this.links) {
          const a = x[i], b = x[j];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const f = ((d - L) / d) * 0.5;
          a.x += dx * f; a.y += dy * f; a.z += dz * f;
          b.x -= dx * f; b.y -= dy * f; b.z -= dz * f;
        }
      }
      for (let i = 0; i < x.length; i++) {
        antiTunnel(this.world, x[i], prev[i], 0.025);
        const vy = x[i].y - prev[i].y;
        const touched = collidePoint(this.world, x[i], prev[i], 0.025, 0.2);
        if (touched && !this.hit && vy / STEP < -1.5) { this.hit = true; this.onHit?.(x[i]); }
        move = Math.max(move, x[i].distanceToSquared(prev[i]));
      }
      this.age += STEP;
      this.calm = Math.sqrt(move) / STEP < 0.12 && this.age > 0.6 ? this.calm + STEP : 0;
      if (this.calm > 0.3 || this.age > 4) { this.asleep = true; break; }
    }
    const [, muzzle, butt, mag, sight] = x;
    frameFrom(V().copy(muzzle).sub(butt), V().copy(sight).sub(mag), this.q).multiply(this.invLocal);
    this.pos.copy(this.local[0]).applyQuaternion(this.q).negate().add(x[0]);
  }
}
