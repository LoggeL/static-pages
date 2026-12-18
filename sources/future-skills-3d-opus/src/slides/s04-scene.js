// S04 · 3D-Bühne: runde Drehbühne, vier Gips-Büsten im Halbkreis um eine Vitrine,
// die Aufsicht etwas abseits am Rand. Kamera wechselt in die Perspektive der Person.
import * as THREE from 'three';
import { PALETTE, torch, bust, pedestal, vitrine, plaster, room, dust, contactShadow, darkMaterial } from '../core/kit.js';

const UP = new THREE.Vector3(0, 1, 0);
const C = new THREE.Vector3(0, 0, -1.2); // Bühnenmitte (Boden)
const STAGE_R = 3.3;
const STAGE_H = 0.14;

// Aufstellung: Winkel (Grad, 0 = hinten), Radius um C, Sockelhöhe, auf der Bühne?, Seite für Schulterblick
const PLACES = {
  schuelerin: { a: -60, r: 2.3, ped: 0.86, onStage: true, side: -1 },
  lehrer: { a: -20, r: 2.3, ped: 1.0, onStage: true, side: -1 },
  direktorin: { a: 22, r: 2.3, ped: 1.0, onStage: true, side: 1 },
  aufsicht: { pos: [3.75, 0, -0.75], ped: 0.92, onStage: false, side: 1 },
};

const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

function vase() {
  const pts = [
    [0, 0], [0.07, 0], [0.075, 0.015], [0.06, 0.03], [0.085, 0.09], [0.13, 0.17], [0.145, 0.24], [0.13, 0.3],
    [0.085, 0.35], [0.055, 0.39], [0.05, 0.42], [0.068, 0.445], [0.07, 0.455], [0.045, 0.455],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 72),
    new THREE.MeshPhysicalMaterial({ color: '#1c2846', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 }),
  );
  body.castShadow = true;
  g.add(body);
  const bandMat = plaster({ roughness: 0.5 });
  for (const [y, r] of [
    [0.2, 0.147],
    [0.235, 0.148],
  ]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0045, 8, 72), bandMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
  return g;
}

function clockFace() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e0d0';
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#2b3550';
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = '#2b3550';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.save();
    g.translate(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100);
    g.rotate(a);
    g.fillRect(-3, -10, 6, i % 3 ? 14 : 22);
    g.restore();
  }
  const hand = (a, len, w) => {
    g.save();
    g.translate(128, 128);
    g.rotate(a);
    g.fillRect(-w / 2, -len, w, len + 12);
    g.restore();
  };
  hand((10.75 / 12) * Math.PI * 2, 62, 9); // 10:45 – die Doppelstunde läuft
  hand((45 / 60) * Math.PI * 2, 92, 6);
  g.beginPath();
  g.arc(128, 128, 8, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * @returns {{ camera, scene, frame, resize, focus, overview, reset, setVisited, project, setHover, dispose }}
 */
export function createScene(ctx, host, { onPick }) {
  const reduced = ctx.reducedMotion;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.Fog(PALETTE.night, 11, 26);
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 60);

  // ---------- Saal ----------
  const hall = room(scene, { w: 16, d: 16, h: 7 });
  const wallMat = darkMaterial(PALETTE.wall, 0.92);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), wallMat);
  front.position.set(0, 3.5, 8);
  front.rotation.y = Math.PI; // nur von innen sichtbar
  hall.add(front);

  // Tür (heller Flur) + Wanduhr an der Vorderwand – sichtbar aus Sicht des Lehrers
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), new THREE.MeshBasicMaterial({ color: '#7d8db3', toneMapped: true }));
  door.position.set(-1.6, 1.3, 7.97);
  door.rotation.y = Math.PI;
  hall.add(door);
  const doorFrame = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 2.72), darkMaterial('#1e2944', 0.5));
  doorFrame.position.set(-1.6, 1.36, 7.985);
  doorFrame.rotation.y = Math.PI;
  hall.add(doorFrame);
  const doorLight = new THREE.PointLight('#8ea0cc', 6, 7, 1.6);
  doorLight.position.set(-1.6, 1.6, 7.2);
  scene.add(doorLight);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.5, 64), new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.06, emissiveMap: null }));
  clock.position.set(-1.6, 3.5, 7.96);
  clock.rotation.y = Math.PI;
  hall.add(clock);

  // Rückwand: hohes Mondfenster (Tiefe, kühles Gegenlicht)
  const winMat = new THREE.MeshBasicMaterial({ color: '#22325a' });
  const winShape = new THREE.Shape();
  winShape.moveTo(-1.05, 0);
  winShape.lineTo(1.05, 0);
  winShape.lineTo(1.05, 3.0);
  winShape.absarc(0, 3.0, 1.05, 0, Math.PI, false);
  winShape.lineTo(-1.05, 0);
  const win = new THREE.Mesh(new THREE.ShapeGeometry(winShape, 48), winMat);
  win.position.set(2.6, 1.6, -7.97);
  hall.add(win);
  const mullMat = darkMaterial('#0d1322', 0.8);
  const mullV = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 4.05), mullMat);
  mullV.position.set(2.6, 1.6 + 2.02, -7.96);
  hall.add(mullV);
  for (const y of [1.0, 2.0, 3.0]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.05), mullMat);
    m.position.set(2.6, 1.6 + y, -7.96);
    hall.add(m);
  }
  // zweites, links: großes dunkles Gemälde mit schmalem Rahmen
  const picFrame = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.9), new THREE.MeshStandardMaterial({ color: '#c9b98f', roughness: 0.35, metalness: 0.6 }));
  picFrame.position.set(-3.6, 2.9, -7.97);
  hall.add(picFrame);
  const canvasP = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 1.72), new THREE.MeshStandardMaterial({ color: '#1a2236', roughness: 0.9 }));
  canvasP.position.set(-3.6, 2.9, -7.965);
  hall.add(canvasP);

  // ---------- Licht ----------
  scene.add(new THREE.HemisphereLight('#4a5f99', '#070a12', 1.1));
  const fill = new THREE.DirectionalLight('#8fa3d6', 0.45);
  fill.position.set(2, 4.5, 9);
  fill.target.position.copy(C);
  scene.add(fill, fill.target);
  const moon = new THREE.DirectionalLight('#9fb6ea', 1.7);
  moon.position.set(3.4, 7.5, -9);
  moon.target.position.copy(C).add(new THREE.Vector3(0, 1, 0));
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.left = -7;
  moon.shadow.camera.right = 7;
  moon.shadow.camera.top = 7;
  moon.shadow.camera.bottom = -7;
  moon.shadow.radius = 4;
  moon.shadow.bias = -0.0006;
  scene.add(moon, moon.target);
  const wash = new THREE.SpotLight('#4b5f96', 40, 0, 0.75, 1, 1.4);
  wash.position.set(0, 6.6, -3.5);
  wash.target.position.set(-0.5, 2, -8);
  scene.add(wash, wash.target);

  // ---------- Drehbühne ----------
  const stage = new THREE.Group();
  stage.position.copy(C);
  scene.add(stage);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(STAGE_R, STAGE_R + 0.06, STAGE_H, 160),
    new THREE.MeshPhysicalMaterial({ color: '#141c31', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 0.6 }),
  );
  disc.position.y = STAGE_H / 2;
  disc.receiveShadow = true;
  disc.castShadow = true;
  stage.add(disc);
  const lineMat = new THREE.MeshBasicMaterial({ color: PALETTE.plaster, transparent: true, opacity: 0.16, depthWrite: false });
  for (const [a, b] of [
    [STAGE_R - 0.16, STAGE_R - 0.145],
    [1.15, 1.16],
  ]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(a, b, 160), lineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = STAGE_H + 0.002;
    stage.add(ring);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(STAGE_R + 0.03, 0.01, 8, 200), new THREE.MeshBasicMaterial({ color: '#cfc8bb', transparent: true, opacity: 0.32 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = STAGE_H;
  stage.add(rim);

  // Vitrine mit Gefäß in der Mitte
  const vit = vitrine({ w: 0.52, h: 0.52, d: 0.52, base: 0.72 });
  vit.position.y = STAGE_H;
  stage.add(vit);
  const vs = vase();
  vs.scale.setScalar(0.85);
  vs.position.y = STAGE_H + 0.72 + 0.02;
  stage.add(vs);
  const vaseTop = C.clone().add(new THREE.Vector3(0, STAGE_H + 0.72 + 0.22, 0));

  // ---------- Büsten ----------
  const people = {};
  const hitTargets = [];
  for (const [key, pl] of Object.entries(PLACES)) {
    const base = new THREE.Vector3();
    if (pl.pos) base.set(...pl.pos);
    else {
      const a = THREE.MathUtils.degToRad(pl.a);
      base.set(C.x + Math.sin(a) * pl.r, 0, C.z - Math.cos(a) * pl.r);
    }
    const floorY = pl.onStage ? STAGE_H : 0;
    const g = new THREE.Group();
    g.position.set(base.x, floorY, base.z);
    const yaw = Math.atan2(C.x - base.x, C.z - base.z);
    g.rotation.y = yaw;
    const ped = pedestal({ h: pl.ped, w: 0.56 });
    g.add(ped);
    const b = bust(key);
    b.position.y = pl.ped;
    g.add(b);
    const cs = contactShadow(0.62, 0.55);
    cs.position.y = 0.003;
    g.add(cs);
    // Lichtring: „schon gehört“
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.43, 0.455, 96),
      new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.006;
    g.add(ring);
    scene.add(g);
    g.updateMatrixWorld(true);
    g.traverse((o) => (o.userData.s04key = key));
    hitTargets.push(g);
    const face = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(face.z, 0, -face.x);
    const head = b.userData.head.getWorldPosition(new THREE.Vector3());
    people[key] = { key, g, bust: b, ring, ringO: 0, face, right, head, side: pl.side, top: floorY + pl.ped, base: g.position.clone() };
  }
  const eyeOf = (p) => p.head.clone().add(new THREE.Vector3(0, 0.04, 0)).addScaledVector(p.face, 0.14);

  const motes = dust(scene, { count: 520, box: [9, 4.2, 7], center: [0.3, 2.2, -1.4], size: 0.022, opacity: 0.45 });

  // ---------- Taschenlampe ----------
  const OV_ORIGIN = new THREE.Vector3(-3.4, 5.6, 4.6);
  const lamp = torch(ctx, {
    scene,
    camera,
    host,
    targets: hitTargets,
    origin: OV_ORIGIN,
    intensity: 70,
    angle: 0.27,
    coneOpacity: 0.34,
    autoSweep: { center: new THREE.Vector3(-0.35, 1.95, -2.75), radius: [1.9, 0.45] },
    plane: { normal: new THREE.Vector3(0, 0, 1), constant: 2.4 },
  });
  lamp.spot.shadow.mapSize.set(1024, 1024);

  // ---------- Kamera-Ansichten ----------
  let aspect = 16 / 9;
  let shiftK = 0.34; // Motiv nach rechts schieben (Platz für das Zitat links)
  const view = (pos, tgt, fov) => ({ pos, tgt, fov });

  const portraitMq = window.matchMedia('(max-aspect-ratio: 1/1)');
  const isPortrait = () => portraitMq.matches || aspect < 1;
  function overviewView() {
    if (isPortrait()) {
      const hf = 46;
      const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hf / 2)) / aspect));
      return view(new THREE.Vector3(1.1, 3.1, 6.9), new THREE.Vector3(0.75, 2.35, -1.7), Math.min(fov, 72));
    }
    const fov = aspect < 1.5 ? 40 : 34;
    return view(new THREE.Vector3(1.45, 2.75, 5.9), new THREE.Vector3(0.6, 1.55, -1.9), fov);
  }

  function shifted(pos, tgt, k) {
    if (!k) return tgt;
    const fwd = tgt.clone().sub(pos).normalize();
    const camRight = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    return tgt.clone().addScaledVector(camRight, -k * pos.distanceTo(tgt));
  }

  function portraitView(key) {
    const p = people[key];
    const s = p.side;
    const pos = p.head.clone().addScaledVector(p.face, 2.9).addScaledVector(p.right, s * 0.95).add(new THREE.Vector3(0, 0.16, 0));
    const tgt = p.head.clone().add(new THREE.Vector3(0, -0.2, 0));
    return view(pos, shifted(pos, tgt, shiftK * 0.42), isPortrait() ? 40 : 26);
  }

  function gazeTarget(key) {
    if (key === 'schuelerin') return vaseTop.clone();
    if (key === 'lehrer') return clock.position.clone().add(new THREE.Vector3(0, -0.6, 0));
    if (key === 'aufsicht') {
      const m = new THREE.Vector3();
      ['schuelerin', 'lehrer', 'direktorin'].forEach((k) => m.add(people[k].head));
      return m.multiplyScalar(1 / 3).add(new THREE.Vector3(0, -0.35, 0));
    }
    return C.clone().add(new THREE.Vector3(isPortrait() ? 0.5 : 1.0, 0.2, -1.0)); // direktorin: Draufsicht auf die ganze Bühne
  }

  function perspectiveView(key) {
    const p = people[key];
    const eye = eyeOf(p);
    const tgt = gazeTarget(key);
    const d = tgt.clone().sub(eye).normalize();
    const right = new THREE.Vector3().crossVectors(d, UP).normalize();
    const s = p.side;
    let pos;
    let fov;
    if (key === 'schuelerin') {
      pos = eye.clone().addScaledVector(d, -1.55).addScaledVector(right, s * 0.85).add(new THREE.Vector3(0, 0.42, 0));
      fov = 30;
    } else if (key === 'lehrer') {
      pos = eye.clone().addScaledVector(d, -0.95).addScaledVector(right, s * 0.42).add(new THREE.Vector3(0, 0.05, 0));
      fov = 44;
    } else if (key === 'aufsicht') {
      pos = eye.clone().addScaledVector(d, -1.6).addScaledVector(right, s * 0.5).add(new THREE.Vector3(0, 0.08, 0));
      fov = 28;
    } else {
      // Draufsicht: der Grundriss des ganzen Hauses
      pos = C.clone().add(new THREE.Vector3(isPortrait() ? 0.5 : 1.0, 8.6, 2.1));
      fov = 42;
    }
    if (isPortrait()) fov = Math.min(80, fov * (aspect < 1 ? 1.45 : 1.15));
    return view(pos, shifted(pos, tgt, isPortrait() ? 0 : shiftK * 0.32), fov);
  }

  // ---------- Kamerafahrt ----------
  const cam = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 34 };
  let tw = null;
  function tweenTo(v, dur, pivot = null, lift = 0) {
    if (reduced) dur = Math.min(dur, 0.35);
    tw = { t: 0, dur, from: { pos: cam.pos.clone(), tgt: cam.tgt.clone(), fov: cam.fov }, to: v, pivot, lift };
  }
  function snap(v) {
    tw = null;
    cam.pos.copy(v.pos);
    cam.tgt.copy(v.tgt);
    cam.fov = v.fov;
  }
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  function stepTween(dt) {
    if (!tw) return;
    tw.t += dt;
    const u = Math.min(1, tw.t / tw.dur);
    const e = easeInOut(u);
    const { from, to, pivot } = tw;
    if (pivot) {
      tmpA.subVectors(from.pos, pivot);
      tmpB.subVectors(to.pos, pivot);
      const la = tmpA.length();
      const lb = tmpB.length();
      tmpA.normalize();
      tmpB.normalize();
      const dot = THREE.MathUtils.clamp(tmpA.dot(tmpB), -1, 1);
      const om = Math.acos(dot);
      let dir;
      if (om < 1e-3) dir = tmpA.clone();
      else {
        const so = Math.sin(om);
        dir = tmpA.clone().multiplyScalar(Math.sin((1 - e) * om) / so).addScaledVector(tmpB, Math.sin(e * om) / so);
      }
      cam.pos.copy(pivot).addScaledVector(dir, THREE.MathUtils.lerp(la, lb, e));
    } else cam.pos.lerpVectors(from.pos, to.pos, e);
    if (tw.lift) cam.pos.y += Math.sin(Math.PI * e) * tw.lift;
    cam.tgt.lerpVectors(from.tgt, to.tgt, e);
    cam.fov = THREE.MathUtils.lerp(from.fov, to.fov, e);
    if (u >= 1) tw = null;
  }

  // ---------- Zustand ----------
  let mode = 'overview';
  let focusKey = null;
  let phase = null; // 'portrait' | 'view'
  let phaseT = 0;
  let hoverKey = null;
  const pointer = new THREE.Vector2();
  const par = new THREE.Vector2();
  const lampWant = { origin: OV_ORIGIN.clone(), intensity: 70, angle: 0.27 };
  const lampAim = new THREE.Vector3();

  function focus(key) {
    const prev = focusKey;
    mode = 'focus';
    focusKey = key;
    phase = 'portrait';
    phaseT = 0;
    const v = portraitView(key);
    if (!prev) tweenTo(v, 1.5, null, 0);
    else tweenTo(v, 1.6, C.clone().add(new THREE.Vector3(0, 1.9, 0)), 0.9);
  }
  function toView() {
    if (mode !== 'focus') return;
    phase = 'view';
    const p = people[focusKey];
    tweenTo(perspectiveView(focusKey), 2.1, p.head.clone(), 0.25);
  }
  function overview(instant = false) {
    const was = mode;
    mode = 'overview';
    focusKey = null;
    phase = null;
    const v = overviewView();
    if (instant || was === 'overview') snap(v);
    else tweenTo(v, 1.6, C.clone().add(new THREE.Vector3(0, 1.9, 0)), 0.8);
  }
  function setVisited(key, on) {
    people[key].ringOn = on;
  }

  // ---------- Eingaben ----------
  const ray = new THREE.Raycaster();
  function keyAt(e) {
    const r = host.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(hitTargets, true)[0];
    return hit ? hit.object.userData.s04key : null;
  }
  const onClick = (e) => {
    const k = keyAt(e);
    if (k) onPick(k);
  };
  let moveQueued = null;
  const onMove = (e) => {
    const r = host.getBoundingClientRect();
    par.set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    if (e.pointerType === 'mouse') moveQueued = e;
  };
  host.addEventListener('click', onClick);
  host.addEventListener('pointermove', onMove);

  // ---------- Frame ----------
  const camPos = new THREE.Vector3();
  const parOff = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  function frame(dt, t) {
    // Engine kann nach dem Folienwechsel ein negatives dt liefern → abfangen
    dt = Math.min(0.1, Math.max(0, dt || 0));
    if (moveQueued) {
      const k = keyAt(moveQueued);
      moveQueued = null;
      hoverKey = k;
      host.style.cursor = k ? 'pointer' : '';
    }
    if (mode === 'focus') {
      phaseT += dt;
      if (phase === 'portrait' && phaseT > (reduced ? 2.4 : 2.7)) toView();
    }
    stepTween(dt);

    // sanfte Parallaxe im Überblick
    const pk = mode === 'overview' && !reduced && !tw ? 1 : 0;
    parOff.x = THREE.MathUtils.damp(parOff.x, par.x * 0.35 * pk, 3, dt);
    parOff.y = THREE.MathUtils.damp(parOff.y, -par.y * 0.18 * pk, 3, dt);
    camPos.copy(cam.pos).add(parOff);
    camera.position.copy(camPos);
    camera.lookAt(cam.tgt);
    if (Math.abs(camera.fov - cam.fov) > 1e-3) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }

    // Lampe führen
    if (mode === 'focus') {
      const p = people[focusKey];
      if (phase === 'portrait') {
        lampWant.origin.copy(p.head).addScaledVector(p.face, 1.9).addScaledVector(p.right, -p.side * 1.9).add(new THREE.Vector3(0, 1.7, 0));
        lampAim.copy(p.head).add(new THREE.Vector3(0, -0.12, 0));
        lampWant.angle = 0.24;
      } else {
        const tgt = focusKey === 'direktorin' ? C.clone().add(new THREE.Vector3(-0.1, 1.0, -1.5)) : gazeTarget(focusKey);
        if (focusKey === 'direktorin') lampWant.origin.copy(C).add(new THREE.Vector3(-1.2, 6.8, 1.6));
        else lampWant.origin.copy(eyeOf(p)).add(new THREE.Vector3(0, 0.5, 0)).addScaledVector(p.face, -0.2);
        lampAim.copy(tgt);
        lampWant.angle = focusKey === 'direktorin' ? 0.42 : focusKey === 'aufsicht' ? 0.3 : focusKey === 'lehrer' ? 0.16 : 0.3;
      }
      lamp.aimAt(lampAim, 1e7);
    } else {
      lampWant.origin.copy(OV_ORIGIN);
      lampWant.angle = 0.27;
    }
    lamp.setOrigin(lampWant.origin);
    // In der Ich-Perspektive kein sichtbarer Kegel direkt vor der Kamera
    lamp.cone.visible = !(mode === 'focus' && phase === 'view');
    lamp.spot.angle = THREE.MathUtils.damp(lamp.spot.angle, lampWant.angle, 3, dt);
    const dist = lamp.spot.position.distanceTo(lamp.aim);
    // Helligkeit über Entfernung ausgleichen
    const gain = mode === 'focus' && phase === 'portrait' ? 2.2 : lampWant.angle > 0.4 ? 3.2 : 4.6;
    lamp.spot.intensity = THREE.MathUtils.damp(lamp.spot.intensity, gain * Math.pow(THREE.MathUtils.clamp(dist, 1.2, 12), 1.6), 4, dt);
    lamp.update(dt);

    // Lichtringe + Gesichter
    for (const p of Object.values(people)) {
      const want = p.ringOn ? (focusKey === p.key ? 1 : 0.55) : 0;
      p.ringO = THREE.MathUtils.damp(p.ringO, want, 4, dt);
      p.ring.material.opacity = p.ringO * (0.75 + (reduced ? 0 : 0.25 * Math.sin(t * 2 + p.base.x)));
      p.ring.visible = p.ringO > 0.01;
    }
    if (!reduced) motes.userData.update(t);
  }

  function resize(w, h) {
    aspect = w / h;
    shiftK = aspect > 1.2 && !portraitMq.matches ? 0.34 : 0;
    if (mode === 'overview') snap(overviewView());
    else if (phase === 'portrait') snap(portraitView(focusKey));
    else if (focusKey) snap(perspectiveView(focusKey));
  }

  // Bildschirmposition (relativ zu host) eines Sockelschilds
  function project(key) {
    const p = people[key];
    v3.copy(p.base).addScaledVector(p.face, 0.29);
    v3.y = p.top * 0.55 + (p.base.y > 0.05 ? STAGE_H * 0.4 : 0);
    v3.project(camera);
    return { x: (v3.x * 0.5 + 0.5), y: (-v3.y * 0.5 + 0.5), vis: v3.z < 1 };
  }

  function lit(key) {
    return lamp.lit(people[key].head);
  }

  snap(overviewView());
  frame(0.016, 0);

  return {
    scene,
    camera,
    lamp,
    people,
    frame,
    resize,
    focus,
    overview,
    setVisited,
    project,
    lit,
    get hover() {
      return hoverKey;
    },
    get mode() {
      return mode;
    },
    get phase() {
      return phase;
    },
    get busy() {
      return !!tw;
    },
    reset() {
      for (const p of Object.values(people)) {
        p.ringOn = false;
        p.ringO = 0;
      }
      overview(true);
      lamp.aimAt(new THREE.Vector3(-0.35, 1.95, -2.75), 0);
    },
    dispose() {
      host.removeEventListener('click', onClick);
      host.removeEventListener('pointermove', onMove);
      lamp.dispose();
    },
  };
}
