// S05 · 3D: sechs Räume auf einem Ring, Lichtkegel fährt von Station zu Station,
// Rücksprünge als leuchtende Bögen über den Innenhof.
import * as THREE from 'three';
import { PALETTE, plaster, darkMaterial, pedestal, vitrine, bust, torch, dust, damp, contactShadow, label3D } from '../core/kit.js';
import { PHASES, ANGLES, RING_R, LAST, PROTO_DEFAULT } from './s05-data.js';

const W = 2.9; // Raumbreite (tangential)
const D = 2.5; // Raumtiefe (radial)
const H = 0.95; // Wandhöhe
const T = 0.07; // Wandstärke
const ACC = new THREE.Color(PALETTE.light);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dirOf = (a) => V(Math.sin(a), 0, Math.cos(a));
const roomPos = (i) => dirOf(ANGLES[i]).multiplyScalar(RING_R);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function radialTexture(inner = 'rgba(255,231,163,1)', outer = 'rgba(255,231,163,0)', size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.35)'));
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadowed(m) {
  m.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return m;
}

// ---------- Exponate je Raum (lokal: Boden y=0, offene Seite +z) ----------
function exQuestion(mat) {
  const g = new THREE.Group();
  const ped = pedestal({ h: 0.22, w: 0.7 });
  g.add(ped);
  const pts = [];
  const cx = 0;
  const cy = 1.12;
  const r = 0.24;
  for (let k = 0; k <= 26; k++) {
    const a = THREE.MathUtils.lerp(Math.PI * 0.95, -Math.PI * 0.42, k / 26);
    pts.push(V(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.05, 0));
  }
  pts.push(V(0.06, 0.8, 0), V(0.0, 0.7, 0), V(0, 0.6, 0));
  const curve = new THREE.CatmullRomCurve3(pts);
  const spin = new THREE.Group();
  g.add(spin);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.055, 18), mat);
  spin.add(tube);
  for (const p of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 12), mat);
    cap.position.copy(p);
    spin.add(cap);
  }
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), mat);
  dot.position.set(0, 0.38, 0);
  spin.add(dot);
  g.userData.spin = spin;
  return shadowed(g);
}

function footprintGeo() {
  const s = new THREE.Shape();
  s.absellipse(0, 0.03, 0.045, 0.075, 0, Math.PI * 2);
  const h = new THREE.Shape();
  h.absellipse(0, -0.085, 0.034, 0.04, 0, Math.PI * 2);
  const geo = new THREE.ShapeGeometry([s, h], 12);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function exObserve() {
  const g = new THREE.Group();
  const geo = footprintGeo();
  const prints = [];
  const n = 11;
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1);
    // Spur führt von vorn rechts zur Aufsicht in der Ecke
    const x = THREE.MathUtils.lerp(1.05, -0.5, u) + Math.sin(u * 5) * 0.08;
    const z = THREE.MathUtils.lerp(0.95, -0.45, u) + Math.sin(u * 3.2) * 0.2;
    const side = k % 2 ? 1 : -1;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false }));
    const heading = Math.atan2(-0.5 - 1.05, -0.45 - 0.95);
    m.rotation.y = -heading - Math.PI / 2 + Math.cos(u * 5) * 0.2;
    m.position.set(x + side * 0.07 * Math.cos(heading), 0.071, z - side * 0.07 * Math.sin(heading));
    m.renderOrder = 2;
    g.add(m);
    prints.push(m);
  }
  // Die Aufsicht: stand die ganze Zeit da (Bezug S03)
  const ped = pedestal({ h: 0.42, w: 0.5 });
  ped.position.set(-0.95, 0, -0.75);
  g.add(ped);
  const b = bust('aufsicht', { scale: 0.62 });
  b.position.set(-0.95, 0.42, -0.75);
  b.rotation.y = 0.55;
  g.add(b);
  g.userData.prints = prints;
  return shadowed(g);
}

function exPerspective() {
  const g = new THREE.Group();
  const keys = ['schuelerin', 'lehrer', 'aufsicht', 'direktorin'];
  const focus = V(0, 0, 0.35);
  keys.forEach((k, j) => {
    const a = THREE.MathUtils.lerp(-1.15, 1.15, j / 3) + Math.PI;
    const p = V(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.72 + 0.25);
    const ped = pedestal({ h: 0.34, w: 0.38 });
    ped.position.copy(p);
    g.add(ped);
    const b = bust(k, { scale: 0.5 });
    b.position.set(p.x, 0.34, p.z);
    b.lookAt(focus.x, 0.34, focus.z);
    g.add(b);
  });
  const ringMat = new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0.85, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, 10, 90), ringMat);
  ring.position.set(0, 1.0, 0.3);
  ring.rotation.x = -Math.PI / 2.4;
  g.add(ring);
  const mark = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.006, 8, 64), ringMat);
  mark.position.copy(ring.position);
  mark.rotation.copy(ring.rotation);
  g.add(mark);
  g.userData.ring = ring;
  g.userData.mark = mark;
  return shadowed(g);
}

function exIdeas() {
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 0.04), darkMaterial('#1f2943', 0.8));
  board.position.set(0, 0.95, -D / 2 + 0.1);
  g.add(board);
  const noteGeo = new THREE.PlaneGeometry(0.19, 0.19);
  const notes = [];
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const picked = new Set([4, 9, 15]);
  for (let k = 0; k < 20; k++) {
    const col = k % 7;
    const row = Math.floor(k / 7);
    const hot = picked.has(k);
    const m = new THREE.Mesh(
      noteGeo,
      hot
        ? new THREE.MeshStandardMaterial({ color: PALETTE.light, emissive: PALETTE.light, emissiveIntensity: 0.55, roughness: 0.7 })
        : plaster({ tone: rnd() * 0.25, roughness: 0.9 }),
    );
    m.position.set(-0.86 + col * 0.29 + (rnd() - 0.5) * 0.06, 1.25 - row * 0.29 + (rnd() - 0.5) * 0.05, -D / 2 + 0.13);
    m.rotation.z = (rnd() - 0.5) * 0.22;
    g.add(m);
    notes.push(m);
  }
  // ein paar Ideen „fliegen“ noch im Raum
  const flyers = [];
  for (let k = 0; k < 5; k++) {
    const m = new THREE.Mesh(noteGeo, plaster({ tone: 0.1 + rnd() * 0.2, roughness: 0.9 }));
    m.material.side = THREE.DoubleSide;
    m.position.set(-0.8 + k * 0.4, 0.55 + rnd() * 0.5, 0.1 + rnd() * 0.6);
    m.rotation.set(-0.3 + rnd() * 0.4, rnd() * 1.2 - 0.6, rnd() * 0.6 - 0.3);
    m.userData.base = m.position.clone();
    m.userData.ph = rnd() * 6;
    g.add(m);
    flyers.push(m);
  }
  g.userData.flyers = flyers;
  return shadowed(g);
}

function protoModel(key, mat) {
  const g = new THREE.Group();
  const card = plaster({ tone: 0.55, roughness: 0.95 });
  if (key === 'raetsel') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.24), card);
    base.position.y = 0.09;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 24, 1, false, 0, Math.PI), card);
    lid.rotation.z = Math.PI / 2;
    lid.rotation.y = Math.PI / 2;
    lid.position.y = 0.18;
    lid.rotation.x = 0;
    const lock = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), new THREE.MeshBasicMaterial({ color: PALETTE.light, toneMapped: false }));
    lock.position.set(0, 0.15, 0.125);
    g.add(base, lid, lock);
  } else if (key === 'kurator') {
    for (let k = 0; k < 3; k++) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.012), k === 1 ? new THREE.MeshStandardMaterial({ color: PALETTE.light, emissive: PALETTE.light, emissiveIntensity: 0.4 }) : card);
      sign.position.set(-0.24 + k * 0.24, 0.17, 0);
      sign.rotation.x = -0.35;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), mat);
      leg.position.set(-0.24 + k * 0.24, 0.06, -0.03);
      g.add(sign, leg);
    }
  } else {
    // Taschenlampe aus Pappe
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 24), card);
    body.rotation.z = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.048, 0.1, 24), card);
    head.rotation.z = Math.PI / 2;
    head.position.x = 0.2;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), new THREE.MeshBasicMaterial({ color: PALETTE.light, toneMapped: false }));
    lens.rotation.y = Math.PI / 2;
    lens.position.x = 0.251;
    const beamGeo = new THREE.ConeGeometry(0.16, 0.42, 32, 1, true);
    beamGeo.rotateZ(Math.PI / 2);
    beamGeo.translate(0.25 + 0.21, 0, 0);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const grp = new THREE.Group();
    grp.add(body, head, lens, beam);
    grp.position.y = 0.05;
    grp.rotation.y = 0.5;
    g.add(grp);
  }
  return shadowed(g);
}

function exPrototype(mat) {
  const g = new THREE.Group();
  const wood = plaster({ tone: 0.35, roughness: 0.9 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.75), wood);
  top.position.y = 0.55;
  g.add(top);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 10), darkMaterial('#2a3350', 0.6));
      leg.position.set(sx * 0.65, 0.275, sz * 0.3);
      g.add(leg);
    }
  // Material: Rolle, Bögen
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 20), plaster({ tone: 0.15 }));
  roll.rotation.set(0, 0.5, Math.PI / 2);
  roll.position.set(-0.48, 0.63, -0.18);
  g.add(roll);
  for (let k = 0; k < 3; k++) {
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.004, 0.22), plaster({ tone: 0.05 + k * 0.1 }));
    sheet.position.set(0.45 + k * 0.03, 0.583 + k * 0.004, 0.16 - k * 0.02);
    sheet.rotation.y = -0.2 + k * 0.25;
    g.add(sheet);
  }
  const slot = new THREE.Group();
  slot.position.set(-0.02, 0.58, 0.02);
  slot.scale.setScalar(1.7);
  g.add(slot);
  const cs = contactShadow(0.95, 0.55);
  g.add(cs);
  g.userData.slot = slot;
  g.userData.setProto = (key) => {
    slot.clear();
    slot.add(protoModel(key, mat));
  };
  g.userData.setProto(PROTO_DEFAULT);
  return shadowed(g);
}

function exTest(mat) {
  const g = new THREE.Group();
  const v = vitrine({ w: 0.62, h: 0.42, d: 0.46, base: 0.55 });
  v.position.set(0, 0, -0.25);
  g.add(v);
  const inner = new THREE.Group();
  inner.position.set(0, 0.56, -0.25);
  inner.scale.setScalar(1.05);
  g.add(inner);
  const kidMat = plaster({ tone: 0.04, roughness: 0.8 });
  const kids = [];
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = THREE.MathUtils.lerp(-1.25, 1.25, k / (n - 1));
    const r = 0.85 + (k % 2) * 0.22;
    const kid = new THREE.Group();
    const s = 0.86 + ((k * 37) % 5) * 0.04;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.36, 6, 16), kidMat);
    body.position.y = 0.3;
    body.scale.set(1, 1, 0.75);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), kidMat);
    head.position.y = 0.65;
    kid.add(body, head);
    if (k % 3 === 0) {
      // Rucksack
      const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.12, 4, 10), kidMat);
      bag.position.set(0, 0.38, -0.1);
      bag.scale.set(1.2, 1, 0.7);
      kid.add(bag);
    }
    if (k === 2) {
      // Kapuze (wie die Schülerin)
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12, Math.PI * 0.85, Math.PI * 1.3, 0, Math.PI * 0.62), kidMat);
      hood.position.y = 0.655;
      kid.add(hood);
    }
    kid.scale.setScalar(s);
    kid.position.set(Math.sin(a) * r, 0, -0.25 + Math.cos(a) * r);
    kid.lookAt(0, 0, -0.25);
    g.add(kid);
    kids.push(kid);
  }
  g.userData.inner = inner;
  g.userData.kids = kids;
  g.userData.setProto = (key) => {
    inner.clear();
    inner.add(protoModel(key, mat));
  };
  g.userData.setProto(PROTO_DEFAULT);
  return shadowed(g);
}

// ---------- Raum ----------
function buildRoom(i, mats) {
  const g = new THREE.Group();
  const a = ANGLES[i];
  g.position.copy(roomPos(i));
  g.rotation.y = a;
  g.userData.index = i;

  const plate = new THREE.Mesh(new THREE.BoxGeometry(W, 0.06, D), mats.plate);
  plate.position.y = 0.03;
  plate.receiveShadow = true;
  g.add(plate);

  const wall = (w, x, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, T), mats.wall);
    m.position.set(x, H / 2, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.018, T + 0.012), mats.cap);
    cap.position.set(x, H + 0.009, z);
    cap.rotation.y = ry;
    g.add(cap);
  };
  // Rückwand (zum Innenhof) – Seitenwände mit Durchgang – kurze Stirnwände vorn
  wall(W, 0, -D / 2);
  const gap = 0.9;
  const seg = (D - gap) / 2;
  for (const sx of [-1, 1]) {
    wall(seg, (sx * W) / 2, -D / 2 + seg / 2, Math.PI / 2);
    wall(seg, (sx * W) / 2, D / 2 - seg / 2, Math.PI / 2);
    wall(0.42, sx * (W / 2 - 0.21), D / 2);
  }

  // Lichtpfütze (besucht/aktiv)
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.25, D * 1.25), mats.pool.clone());
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.064;
  pool.renderOrder = 1;
  g.add(pool);

  // Rahmen am Boden (aktiv / Ziel / Hover)
  const sh = new THREE.Shape();
  const ow = W / 2 + 0.16;
  const od = D / 2 + 0.16;
  sh.moveTo(-ow, -od);
  sh.lineTo(ow, -od);
  sh.lineTo(ow, od);
  sh.lineTo(-ow, od);
  sh.lineTo(-ow, -od);
  const hole = new THREE.Path();
  const iw = ow - 0.035;
  const id = od - 0.035;
  hole.moveTo(-iw, -id);
  hole.lineTo(-iw, id);
  hole.lineTo(iw, id);
  hole.lineTo(iw, -id);
  hole.lineTo(-iw, -id);
  sh.holes.push(hole);
  const rimGeo = new THREE.ShapeGeometry(sh);
  rimGeo.rotateX(-Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false }));
  rim.position.y = 0.012;
  g.add(rim);

  // Nummer im Boden
  const num = label3D(String(i + 1).padStart(2, '0'), { w: 1.25, size: 230, font: 'display', color: '#ffffff', align: 'center', pad: 10 });
  num.material.color.set(PALETTE.dust);
  num.material.opacity = 0.9;
  num.rotation.x = -Math.PI / 2;
  num.position.set(-W / 2 + 0.5, 0.066, D / 2 - 0.36);
  num.renderOrder = 3;
  g.add(num);

  // Trefferfläche
  const hit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 1.6, D + 0.3), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.8;
  hit.userData.index = i;
  g.add(hit);

  let ex;
  if (i === 0) ex = exQuestion(mats.plaster);
  else if (i === 1) ex = exObserve();
  else if (i === 2) ex = exPerspective();
  else if (i === 3) ex = exIdeas();
  else if (i === 4) ex = exPrototype(mats.metal);
  else ex = exTest(mats.metal);
  g.add(ex);

  const focusLocal = [V(0, 0.75, 0), V(-0.1, 0.15, 0.05), V(0, 0.5, 0.15), V(0, 0.9, -0.6), V(0, 0.6, 0), V(0, 0.5, -0.15)][i];
  return { group: g, plate, pool, rim, num, hit, ex, focusLocal, vis: { rim: 0, pool: 0 } };
}

// ---------- Bogen (Rücksprung) ----------
// Hoch über den Hof und seitlich ausgebeult – so bleibt der Bogen aus jeder Kamerarichtung ein Bogen.
function arcCurve(from, to, lift = 0) {
  const pa = roomPos(from).add(V(0, 1.1, 0));
  const pb = roomPos(to).add(V(0, 1.1, 0));
  const chord = pa.distanceTo(pb);
  const mid = pa.clone().add(pb).multiplyScalar(0.5).multiplyScalar(0.45);
  const side = V().subVectors(pb, pa).setY(0).normalize().cross(V(0, 1, 0));
  const c = pa.clone().add(pb).setY(0);
  if (c.lengthSq() > 0.5 && side.dot(c) > 0) side.negate(); // zum Hof hin ausbeulen, nie zur Kamera
  mid.addScaledVector(side, chord * (0.3 + lift * 0.15));
  mid.y = 2.0 + chord * 0.16 + lift * 0.8;
  return new THREE.CubicBezierCurve3(pa, pa.clone().lerp(mid, 0.66).setY(mid.y * 1.05), pb.clone().lerp(mid, 0.66).setY(mid.y * 1.05), pb);
}

function buildArc(from, to, lift, mats) {
  const pb = roomPos(to).add(V(0, 1.1, 0));
  const curve = arcCurve(from, to, lift);
  const SEG = 120;
  const core = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.035, 8), mats.arcCore.clone());
  const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.12, 10), mats.arcGlow.clone());
  core.renderOrder = 6;
  glow.renderOrder = 7;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 20), mats.arcCore.clone());
  const tan = curve.getTangent(1);
  head.position.copy(pb).addScaledVector(tan, -0.08);
  head.quaternion.setFromUnitVectors(V(0, 1, 0), tan);
  head.visible = false;
  const foot = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 40), mats.arcCore.clone());
  foot.rotation.x = -Math.PI / 2;
  foot.position.copy(roomPos(to)).setY(0.075);
  foot.visible = false;
  const g = new THREE.Group();
  g.add(core, glow, head, foot);
  const full = core.geometry.index.count;
  const fullG = glow.geometry.index.count;
  const setP = (p) => {
    const q = THREE.MathUtils.clamp(p, 0, 1);
    core.geometry.setDrawRange(0, Math.floor((full * q) / 6) * 6);
    glow.geometry.setDrawRange(0, Math.floor((fullG * q) / 6) * 6);
    head.visible = q >= 0.999;
    foot.visible = q >= 0.999;
  };
  setP(0);
  return { group: g, curve, core, glow, head, foot, setP, p: 0, age: 0, from, to };
}

function buildGhost(from, to, mats) {
  const curve = arcCurve(from, to, 0);
  const pts = curve.getPoints(60);
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(geo, mats.ghost);
  line.computeLineDistances();
  return line;
}

// ---------- Szene ----------
export function createScene(ctx, host, { onPick }) {
  const RM = ctx.reducedMotion;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.night, 15, 34);
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 90);

  const mats = {
    plate: new THREE.MeshPhysicalMaterial({ color: '#131b2e', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.4 }),
    wall: darkMaterial('#2a3552', 0.85),
    cap: plaster({ roughness: 0.6 }),
    plaster: plaster({ tone: 0.04 }),
    metal: new THREE.MeshStandardMaterial({ color: '#9aa3b5', roughness: 0.35, metalness: 0.8 }),
    pool: new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,225,140,1)'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    arcCore: new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 1, toneMapped: false }),
    arcGlow: new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    ghost: new THREE.LineDashedMaterial({ color: PALETTE.light, dashSize: 0.16, gapSize: 0.12, transparent: true, opacity: 0.75, toneMapped: false }),
    dot: new THREE.MeshBasicMaterial({ color: PALETTE.dust, transparent: true, opacity: 0.35, toneMapped: false }),
  };

  // Boden
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(40, 96),
    new THREE.MeshPhysicalMaterial({ color: PALETTE.floor, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35, envMapIntensity: 0.12 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Innenhof: feiner Kreis, kleiner Sockel in der Mitte
  const court = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.08, 128), new THREE.MeshBasicMaterial({ color: PALETTE.dust, transparent: true, opacity: 0.22, toneMapped: false }));
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.004;
  scene.add(court);

  // Licht
  scene.add(new THREE.HemisphereLight('#7f8fc4', '#04060c', 0.95));
  const moon = new THREE.DirectionalLight('#a9b8ff', 1.1);
  moon.position.set(-6, 12, -5);
  scene.add(moon);
  const lamp = torch(ctx, {
    scene,
    camera,
    host,
    intensity: 260,
    angle: 0.3,
    penumbra: 0.6,
    coneOpacity: 0.13,
    autoSweep: false,
    plane: { normal: V(0, 1, 0), constant: 0 },
    origin: V(0, 7, 8),
  });
  const sparkLight = new THREE.PointLight(PALETTE.light, 0, 7, 2);
  scene.add(sparkLight);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,236,150,1)', 'rgba(255,225,90,0)'), color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  spark.scale.setScalar(0.9);
  spark.visible = false;
  scene.add(spark);
  const motes = dust(scene, { count: 220, box: [3.2, 2.6, 3.2], center: [0, 1.4, 0], size: 0.03, opacity: 0.5 });

  // Räume
  const rooms = PHASES.map((_, i) => buildRoom(i, mats));
  rooms.forEach((r) => scene.add(r.group));
  const hits = rooms.map((r) => r.hit);

  // Weg (Punkte auf dem Ring, nur vorwärts 01→06)
  const dotGeo = new THREE.CircleGeometry(0.045, 14);
  dotGeo.rotateX(-Math.PI / 2);
  const paths = [];
  for (let i = 0; i < LAST; i++) {
    const a0 = ANGLES[i];
    let a1 = ANGLES[i + 1];
    const da = wrap(a1 - a0);
    const dots = [];
    const N = 9;
    for (let k = 0; k < N; k++) {
      const u = 0.28 + (0.44 * k) / (N - 1);
      const a = a0 + da * u;
      const m = new THREE.Mesh(dotGeo, mats.dot.clone());
      m.position.set(Math.sin(a) * RING_R, 0.006, Math.cos(a) * RING_R);
      scene.add(m);
      dots.push(m);
    }
    paths.push(dots);
  }

  // Bögen
  const arcs = [];
  const arcGroup = new THREE.Group();
  scene.add(arcGroup);
  let ghost = null;
  let travel = null; // { arc, t }

  // Zustand
  const st = {
    cur: 0,
    visited: new Set([0]),
    targets: false,
    hover: -1,
    az: ANGLES[0],
    azT: ANGLES[0],
    zoom: 1,
    zoomT: 1,
    lastPointer: -1e9,
    portrait: false,
    w: 1600,
    h: 900,
  };

  const tmp = V();
  const look = V();
  const camPos = V();
  function rig() {
    const z = st.zoom;
    const d = dirOf(st.az);
    const dist = st.portrait ? RING_R + 10.5 : RING_R + 9.8;
    const hgt = st.portrait ? 14 : 11.2;
    camPos.copy(d).multiplyScalar(THREE.MathUtils.lerp(17, dist, z));
    camPos.y = THREE.MathUtils.lerp(21, hgt, z);
    look.copy(d).multiplyScalar(THREE.MathUtils.lerp(0, RING_R * (st.portrait ? 0.12 : 0.26), z));
    look.y = THREE.MathUtils.lerp(0, 0.35, z);
    camera.position.copy(camPos);
    camera.lookAt(look);
  }

  function focusWorld(i, out = V()) {
    const r = rooms[i];
    return out.copy(r.focusLocal).applyMatrix4(r.group.matrixWorld);
  }
  function torchOrigin(i, out = V()) {
    const d = dirOf(ANGLES[i]);
    return out.copy(d).multiplyScalar(RING_R + 1.6).setY(7.6);
  }

  // Pointer: Hover + Klick (Rauminteraktion)
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickAt = (e) => {
    const r = host.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(hits, false)[0];
    return h ? h.object.userData.index : -1;
  };
  let down = null;
  const onMove = (e) => {
    st.lastPointer = performance.now();
    const i = pickAt(e);
    if (i !== st.hover) setHover(i);
  };
  const onDown = (e) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 10) return;
    const i = pickAt(e);
    if (i >= 0) onPick(i);
  };
  const onLeave = () => setHover(-1);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointerleave', onLeave);

  function setHover(i) {
    st.hover = i;
    host.style.cursor = i >= 0 ? 'pointer' : '';
    if (ghost) {
      scene.remove(ghost);
      ghost.geometry.dispose();
      ghost = null;
    }
    if (st.targets && i >= 0 && i < st.cur) {
      ghost = buildGhost(st.cur, i, mats);
      scene.add(ghost);
    }
  }

  function refreshPaths() {
    paths.forEach((dots, i) => {
      const on = st.visited.has(i) && st.visited.has(i + 1);
      dots.forEach((m) => {
        m.material.color.set(on ? PALETTE.light : PALETTE.dust);
        m.material.opacity = on ? 0.85 : 0.3;
      });
    });
  }

  function addArc(from, to) {
    const same = arcs.filter((a) => a.from === from && a.to === to).length;
    const arc = buildArc(from, to, same * 0.45, mats);
    arcs.forEach((a) => (a.age += 1));
    arcs.push(arc);
    arcGroup.add(arc.group);
    if (RM) {
      arc.p = 1;
      arc.setP(1);
    } else travel = { arc, t: 0 };
    return arc;
  }

  function go(i, { from = st.cur, back = false, instant = false } = {}) {
    if (back && from !== i) addArc(from, i);
    st.cur = i;
    st.azT = st.az + wrap(ANGLES[i] - st.az);
    if (instant) {
      st.az = st.azT;
      lamp.setOrigin(torchOrigin(i, tmp));
      lamp.spot.position.copy(tmp);
      lamp.aimAt(focusWorld(i, V()), 0);
    }
    if (st.hover >= 0) setHover(st.hover);
  }

  function setVisited(set) {
    st.visited = new Set(set);
    refreshPaths();
  }

  function setTargets(on) {
    st.targets = on;
    if (!on && ghost) setHover(st.hover);
  }

  function setProto(key) {
    rooms[4].ex.userData.setProto(key);
    rooms[5].ex.userData.setProto(key);
  }

  function clearArcs() {
    arcs.splice(0).forEach((a) => {
      arcGroup.remove(a.group);
      a.group.traverse((o) => o.geometry?.dispose());
    });
    travel = null;
    spark.visible = false;
    sparkLight.intensity = 0;
  }

  const proj = V();
  function anchor() {
    const r = rooms[st.cur];
    proj.copy(r.group.position).setY(H + 0.55).project(camera);
    return { x: (proj.x * 0.5 + 0.5) * st.w, y: (-proj.y * 0.5 + 0.5) * st.h, z: proj.z };
  }

  function frame(dt, t) {
    // Kamera
    const kCam = RM ? 14 : travel ? 1.5 : 2.3;
    st.az = damp(st.az, st.azT, kCam, dt);
    st.zoom = damp(st.zoom, st.zoomT, RM ? 14 : 2.4, dt);
    rig();

    // Bogen zeichnen + Funke
    if (travel) {
      travel.t += dt;
      const p = Math.min(1, travel.t / 1.5);
      const e = 1 - Math.pow(1 - p, 3);
      travel.arc.p = e;
      travel.arc.setP(e);
      const pt = travel.arc.curve.getPoint(e);
      spark.visible = true;
      spark.position.copy(pt);
      sparkLight.position.copy(pt);
      sparkLight.intensity = 9 * Math.sin(Math.PI * Math.min(1, p * 1.05));
      if (p >= 1) {
        travel = null;
        spark.visible = false;
        sparkLight.intensity = 0;
      }
    }
    arcs.forEach((a) => {
      const recent = a === arcs[arcs.length - 1];
      const tgt = recent ? 1 : 0.42;
      a.core.material.opacity = damp(a.core.material.opacity, tgt, 3, dt);
      a.head.material.opacity = a.core.material.opacity;
      a.foot.material.opacity = a.core.material.opacity * 0.8;
      a.glow.material.opacity = damp(a.glow.material.opacity, recent ? 0.22 : 0.07, 3, dt);
    });

    // Lichtkegel: folgt Pointer nur über einem Raum, sonst der aktiven Station
    const pointerActive = st.hover >= 0 && performance.now() - st.lastPointer < 2500;
    lamp.setOrigin(torchOrigin(st.cur, tmp));
    if (!pointerActive) {
      const f = focusWorld(st.cur, V());
      if (!RM) {
        const d = dirOf(ANGLES[st.cur]);
        const tx = V(d.z, 0, -d.x);
        f.addScaledVector(tx, Math.sin(t * 0.45) * 0.35).addScaledVector(d, Math.cos(t * 0.3) * 0.18);
      }
      lamp.aimAt(f, 0);
    }
    lamp.update(dt);
    motes.position.lerp(V(rooms[st.cur].group.position.x, 0, rooms[st.cur].group.position.z), 1 - Math.exp(-3 * dt));
    if (!RM) motes.userData.update(t);

    // Räume: Rahmen, Lichtpfützen, Nummern
    const pulse = RM ? 0.7 : 0.55 + 0.45 * Math.sin(t * 3.2);
    rooms.forEach((r, i) => {
      const active = i === st.cur;
      const visited = st.visited.has(i);
      const target = st.targets && i < st.cur;
      let rim = active ? 0.95 : target ? 0.25 + 0.55 * pulse : visited ? 0.22 : 0.05;
      if (st.hover === i && !active) rim = Math.max(rim, 0.85);
      r.vis.rim = damp(r.vis.rim, rim, 6, dt);
      r.rim.material.opacity = r.vis.rim;
      const pool = active ? 0.28 : visited ? 0.16 : 0;
      r.vis.pool = damp(r.vis.pool, pool, 3, dt);
      r.pool.material.opacity = r.vis.pool;
      r.num.material.color.set(active ? PALETTE.light : visited ? PALETTE.plaster : PALETTE.dust);
    });

    // Exponate: kleine Lebenszeichen
    const ex = rooms.map((r) => r.ex);
    if (!RM) {
      ex[0].userData.spin.rotation.y = Math.sin(t * 0.5) * 0.45;
      ex[2].userData.ring.rotation.z = t * 0.4;
      ex[2].userData.mark.rotation.z = -t * 0.6;
      ex[3].userData.flyers.forEach((m) => {
        m.position.y = m.userData.base.y + Math.sin(t * 1.1 + m.userData.ph) * 0.06;
        m.rotation.z = Math.sin(t * 0.7 + m.userData.ph) * 0.25;
      });
    }
    // Spuren leuchten nur im Lichtkegel
    ex[1].userData.prints.forEach((m) => {
      const l = lamp.lit(m);
      m.material.opacity = 0.07 + 0.85 * l * l;
    });
  }

  function resize(w, h) {
    st.w = w;
    st.h = h;
    st.portrait = h > w * 0.9;
    camera.fov = st.portrait ? 44 : 36;
    if (!st.portrait && w > 0) {
      // Bildmitte nach rechts schieben: links liegen Titel und Raumplan
      camera.setViewOffset(w, h, -w * 0.16, h * 0.02, w, h);
    } else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  function enter() {
    if (!RM) {
      st.zoom = 0.25;
      st.az = st.azT + 0.5;
    }
    st.zoomT = 1;
    st.lastPointer = -1e9;
    setHover(-1);
    lamp.setEnabled(true);
  }
  function leave() {
    setHover(-1);
  }
  function reset() {
    clearArcs();
    st.visited = new Set([0]);
    st.targets = false;
    refreshPaths();
    go(0, { instant: true });
  }

  scene.updateMatrixWorld(true);
  refreshPaths();
  go(0, { instant: true });
  rig();

  return { scene, camera, frame, resize, go, setVisited, setTargets, setProto, reset, enter, leave, anchor, clearArcs, get state() { return st; } };
}
