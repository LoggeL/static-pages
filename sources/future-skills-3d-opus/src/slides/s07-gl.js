// S07 · WebGL-Ansicht: der Saal als Gipsmodell, die Klasse als Figuren mit Lichtpunkt,
// Lichtspuren auf dem Boden, die Aufsicht in der hinteren Ecke.
import * as THREE from 'three';
import { PALETTE, plaster, darkMaterial, room, vitrine, pedestal, bust, torch, contactShadow } from '../core/kit.js';
import { HALL, DOOR, EXIT, ST, VITRINES, posOf, standRadius } from './s07-sim.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function glowTexture(inner = 0.0, soft = 0.5) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(Math.max(0.01, inner), 'rgba(255,255,255,0.9)');
  grd.addColorStop(soft, 'rgba(255,255,255,0.25)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lathe(profile, mat, seg = 48) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function createGLView(ctx, stage, heat) {
  const host = document.createElement('div');
  host.className = 'gl-host s07__gl';
  stage.appendChild(host);

  const reduced = ctx.reducedMotion;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 160);
  const glow = glowTexture(0.05, 0.42);
  const add = (o) => (scene.add(o), o);
  const light = new THREE.Color(PALETTE.light);
  const warm = new THREE.Color(PALETTE.lightWarm);

  // ---------- Saal (Modell) ----------
  const WALL_H = 2.3;
  const hall = room(scene, { w: HALL.w, d: HALL.d, h: WALL_H, floorColor: '#222b40' });
  const floor = hall.userData.floor;
  const slab = add(new THREE.Mesh(new THREE.BoxGeometry(HALL.w + 0.5, 0.8, HALL.d + 0.5), darkMaterial('#0a0f1c', 0.7)));
  slab.position.set(0, -0.401, 0.0);
  slab.receiveShadow = true;
  const capMat = plaster({ roughness: 0.85 });
  const cap = (w, d, x, z) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), capMat));
    m.position.set(x, WALL_H + 0.035, z);
    m.castShadow = true;
  };
  cap(HALL.w + 0.44, 0.22, 0, -HALL.d / 2 - 0.11);
  cap(0.22, HALL.d + 0.22, -HALL.w / 2 - 0.11, 0);
  cap(0.22, HALL.d + 0.22, HALL.w / 2 + 0.11, 0);
  const lip = add(new THREE.Mesh(new THREE.BoxGeometry(HALL.w + 0.5, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: '#59606f' })));
  lip.position.set(0, 0.0, HALL.d / 2 + 0.25);

  // Türen mit Flurlicht
  const spillMat = new THREE.MeshBasicMaterial({ map: glow, color: warm, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (const [p, sgn] of [
    [DOOR, -1],
    [EXIT, 1],
  ]) {
    const door = add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), new THREE.MeshBasicMaterial({ color: '#1d2235' })));
    door.position.set((sgn * HALL.w) / 2 - sgn * 0.012, 1.0, p.z);
    door.rotation.y = -sgn * Math.PI / 2;
    const glowDoor = add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), new THREE.MeshBasicMaterial({ map: glow, color: warm, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })));
    glowDoor.position.copy(door.position).x -= sgn * 0.01;
    glowDoor.rotation.y = door.rotation.y;
    const lintel = add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 1.7), capMat));
    lintel.position.set((sgn * HALL.w) / 2 - sgn * 0.04, 2.05, p.z);
    const spill = add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.0), spillMat));
    spill.rotation.x = -Math.PI / 2;
    spill.position.set((sgn * HALL.w) / 2 - sgn * 0.9, 0.012, p.z);
  }

  // Bilder an der Rückwand
  const frameMat = plaster({ roughness: 0.6, tone: 0.1 });
  [-6.5, -2.1, 1.5, 4.6].forEach((x, i) => {
    const w = i % 2 ? 1.0 : 1.4;
    const f = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.85, 0.05), frameMat));
    f.position.set(x, 1.45, -HALL.d / 2 + 0.04);
    const inner = add(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, 0.71), new THREE.MeshStandardMaterial({ color: ['#1b2440', '#24223a', '#1a2a36', '#262a3c'][i], roughness: 0.9 })));
    inner.position.set(x, 1.45, -HALL.d / 2 + 0.07);
  });

  // ---------- Vitrinen + Exponate ----------
  const exMat = plaster({ tone: 0.06 });
  const exhibits = {
    v0: () => {
      const g = new THREE.Group();
      const amph = lathe([[0, 0], [0.09, 0], [0.1, 0.03], [0.06, 0.06], [0.16, 0.2], [0.19, 0.32], [0.15, 0.45], [0.07, 0.52], [0.06, 0.6], [0.09, 0.63], [0, 0.63]], exMat);
      g.add(amph);
      for (const sx of [-0.62, 0.62]) {
        const b = lathe([[0, 0], [0.07, 0], [0.12, 0.05], [0.16, 0.11], [0.155, 0.12], [0, 0.04]], exMat);
        b.position.x = sx;
        g.add(b);
      }
      return g;
    },
    v1: () => {
      const g = new THREE.Group();
      g.add(lathe([[0, 0], [0.08, 0], [0.03, 0.04], [0.02, 0.18], [0, 0.18]], exMat));
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 24), exMat);
      s.position.y = 0.3;
      s.castShadow = true;
      g.add(s);
      return g;
    },
    v2: () => lathe([[0, 0], [0.08, 0], [0.12, 0.08], [0.14, 0.2], [0.08, 0.36], [0.1, 0.42], [0, 0.42]], exMat),
    v3: () => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 48), exMat);
      m.rotation.x = Math.PI / 2 - 0.25;
      m.position.y = 0.24;
      m.castShadow = true;
      const g = new THREE.Group();
      g.add(m);
      return g;
    },
    v4: () => lathe([[0, 0], [0.07, 0], [0.05, 0.1], [0.06, 0.34], [0.1, 0.46], [0.03, 0.5], [0, 0.5]], exMat),
  };
  const vit = {};
  for (const k of VITRINES) {
    const s = ST[k];
    const base = s.big ? 0.8 : 0.88;
    const v = vitrine({ w: s.w - 0.12, h: s.big ? 0.74 : 0.62, d: s.d - 0.12, base });
    v.position.set(s.x, 0, s.z);
    v.children.forEach((c) => {
      if (c.isMesh && c.geometry?.parameters?.height === 0.02) c.visible = false;
    });
    const ex = exhibits[k]();
    ex.position.y = base;
    v.add(ex);
    const sh = contactShadow(Math.max(s.w, s.d) * 0.8, 0.6);
    v.add(sh);
    add(v);
    vit[k] = v;
    const sp = new THREE.SpotLight(warm, s.big ? 150 : 100, 0, s.big ? 0.4 : 0.34, 0.85, 1.6);
    sp.position.set(s.x, 6.4, s.z + 1.3);
    sp.target.position.set(s.x, 0.9, s.z);
    if (s.big) {
      sp.castShadow = true;
      sp.shadow.mapSize.set(1024, 1024);
      sp.shadow.bias = -0.0004;
    }
    add(sp);
    add(sp.target);
  }

  // Bank
  const bench = new THREE.Group();
  {
    const s = ST.bench;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.08, s.d), plaster({ tone: 0.15, roughness: 0.8 }));
    seat.position.y = 0.44;
    seat.castShadow = true;
    seat.receiveShadow = true;
    bench.add(seat);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, s.d * 0.8), darkMaterial('#1b2540', 0.5));
      leg.position.set((sx * s.w) / 2.6, 0.2, 0);
      leg.castShadow = true;
      bench.add(leg);
    }
    bench.position.set(s.x, 0, s.z);
    add(bench);
  }

  // ---------- Die Aufsicht ----------
  const aufs = new THREE.Group();
  const ap = ST.aufsicht;
  const aped = pedestal({ h: 0.3, w: 0.95, dark: true });
  aufs.add(aped);
  const abust = bust('aufsicht', { scale: 1.3 });
  abust.position.y = 0.3;
  aufs.add(abust);
  aufs.position.set(ap.x, 0, ap.z);
  aufs.rotation.y = Math.atan2(-1 - ap.x, 1.2 - ap.z);
  add(aufs);
  aufs.add(contactShadow(0.9, 0.6));
  const aHead = V(ap.x, 0.3 + 0.85 * 1.3, ap.z);
  const aSpot = new THREE.SpotLight(light, 0, 0, 0.3, 0.55, 1.6);
  aSpot.position.set(ap.x - 1.6, 6.2, ap.z + 2.4);
  aSpot.target.position.copy(aHead);
  aSpot.castShadow = true;
  aSpot.shadow.mapSize.set(512, 512);
  add(aSpot);
  add(aSpot.target);
  const aRim = new THREE.PointLight(warm, 0, 3.2, 2);
  aRim.position.set(ap.x - 0.9, 1.7, ap.z + 0.9);
  add(aRim);

  // ---------- Requisiten der Prototypen ----------
  const accentAdd = (opacity = 1) => new THREE.MeshBasicMaterial({ color: light, map: glow, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  // Rätselkiste
  const crate = new THREE.Group();
  const crateLid = new THREE.Group();
  let crateGlow;
  let lock;
  let question;
  {
    const s = ST.crate;
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.5, s.d), darkMaterial('#1c2542', 0.55));
    body.position.y = 0.25;
    body.castShadow = true;
    body.receiveShadow = true;
    crate.add(body);
    for (const sx of [-0.28, 0.28]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, s.d + 0.02), capMat);
      band.position.set(sx, 0.25, 0);
      crate.add(band);
    }
    const lid = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.04, 0.08, s.d + 0.04), darkMaterial('#26304f', 0.5));
    lid.position.set(0, 0.04, s.d / 2 + 0.02);
    lid.castShadow = true;
    crateLid.add(lid);
    crateLid.position.set(0, 0.5, -s.d / 2 - 0.02);
    crate.add(crateLid);
    crateGlow = new THREE.Mesh(new THREE.PlaneGeometry(s.w * 1.8, s.d * 2.2), accentAdd(0));
    crateGlow.rotation.x = -Math.PI / 2;
    crateGlow.position.y = 0.51;
    crate.add(crateGlow);
    lock = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 12, 40), new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 0.9, roughness: 0.3 }));
    lock.position.set(0, 0.3, s.d / 2 + 0.03);
    crate.add(lock);
    // Karte mit Frage an die Aufsicht
    const qc = document.createElement('canvas');
    qc.width = 256;
    qc.height = 160;
    const qg = qc.getContext('2d');
    qg.fillStyle = '#efe7d6';
    qg.fillRect(0, 0, 256, 160);
    qg.fillStyle = '#1a1405';
    qg.font = "italic 120px 'Instrument Serif', Georgia, serif";
    qg.textAlign = 'center';
    qg.textBaseline = 'middle';
    qg.fillText('?', 128, 88);
    const qt = new THREE.CanvasTexture(qc);
    qt.colorSpace = THREE.SRGBColorSpace;
    question = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.31), new THREE.MeshBasicMaterial({ map: qt, toneMapped: false, side: THREE.DoubleSide }));
    question.position.set(0, 0.9, 0);
    crate.add(question);
    crate.position.set(s.x, 0, s.z);
    crate.rotation.y = 0.15;
    add(crate);
  }
  const crateLight = new THREE.PointLight(light, 0, 3.5, 2);
  crateLight.position.set(ST.crate.x, 1.0, ST.crate.z);
  add(crateLight);

  // Tablett mit Gruppenlampen am Eingang (Prototyp „lampe“, nur vor dem Test)
  const tray = new THREE.Group();
  {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.5), plaster({ tone: 0.12 }));
    top.position.y = 0.8;
    top.castShadow = true;
    tray.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.8, 12), darkMaterial('#1b2540', 0.5));
    leg.position.y = 0.4;
    tray.add(leg);
    const lm = new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 0.7, roughness: 0.35 });
    for (let i = 0; i < 5; i++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.32, 14), lm);
      l.rotation.z = Math.PI / 2;
      l.rotation.y = 0.15 * (i - 2);
      l.position.set(0, 0.87, -0.18 + i * 0.09);
      l.castShadow = true;
      tray.add(l);
    }
    const g = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.4), new THREE.MeshBasicMaterial({ map: glow, color: light, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    g.rotation.x = -Math.PI / 2;
    g.position.y = 0.015;
    tray.add(g);
    tray.position.set(DOOR.x + 1.3, 0, DOOR.z + 1.15);
    add(tray);
  }

  // Schilder (kuratieren)
  const cards = {};
  for (const k of VITRINES) {
    const s = ST[k];
    const g = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), darkMaterial('#2a3350', 0.5));
    stick.position.y = 0.31;
    g.add(stick);
    const mat = new THREE.MeshStandardMaterial({ color: '#e8e0d0', roughness: 0.6, emissive: light, emissiveIntensity: 0 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.02), mat);
    plate.position.y = 0.66;
    plate.rotation.x = -0.6;
    plate.castShadow = true;
    g.add(plate);
    g.position.set(s.x + s.w / 2 + 0.2, 0, s.z + s.d / 2 + 0.15);
    add(g);
    cards[k] = { g, mat };
  }

  // Lichtpunkte der Aufsicht (Route)
  const dots = VITRINES.map(() => {
    const m = add(new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), accentAdd(0.9)));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.02;
    m.renderOrder = 3;
    return m;
  });

  // Absperrband
  const band = new THREE.Group();
  {
    const s = ST.v0;
    const rx = s.w / 2 + 0.95;
    const rz = s.d / 2 + 0.95;
    const pts = [];
    const n = 12;
    const postMat = new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 0.85, roughness: 0.3 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const z = Math.sin(a) * rz;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 10), postMat);
      post.position.set(x, 0.43, z);
      post.castShadow = true;
      band.add(post);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 20), postMat);
      foot.position.set(x, 0.015, z);
      band.add(foot);
    }
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const sag = 0.06 * Math.abs(Math.sin((a * n) / 2));
      pts.push(V(Math.cos(a) * rx, 0.82 - sag, Math.sin(a) * rz));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, 0.022, 6, true), new THREE.MeshStandardMaterial({ color: '#d9d2c3', roughness: 0.5 }));
    band.add(tube);
    band.position.set(s.x, 0, s.z);
    add(band);
  }

  // Markierungsring (Fehlschlag) + Ring der Aufsicht
  const ringMat = () => new THREE.MeshBasicMaterial({ color: light, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const hotRing = add(new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 96), ringMat()));
  hotRing.rotation.x = -Math.PI / 2;
  hotRing.position.y = 0.03;
  const aRing = add(new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 96), ringMat()));
  aRing.rotation.x = -Math.PI / 2;
  aRing.position.set(ap.x, 0.03, ap.z);
  aRing.scale.setScalar(1.15);

  // ---------- Lichtspuren ----------
  const heatTex = new THREE.CanvasTexture(heat.out);
  heatTex.colorSpace = THREE.SRGBColorSpace;
  const heatPlane = add(
    new THREE.Mesh(new THREE.PlaneGeometry(HALL.w, HALL.d), new THREE.MeshBasicMaterial({ map: heatTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })),
  );
  heatPlane.rotation.x = -Math.PI / 2;
  heatPlane.position.y = 0.016;
  heatPlane.renderOrder = 2;

  // ---------- Die Klasse ----------
  const N = 20;
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#d6cdbb', roughness: 0.7, envMapIntensity: 0.4 });
  const bodies = add(new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.15, 0.58, 4, 12), bodyMat, N));
  bodies.castShadow = true;
  bodies.frustumCulled = false;
  const heads = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff4d2', toneMapped: false }), N));
  heads.frustumCulled = false;
  const haloGeo = new THREE.BufferGeometry();
  const haloPos = new Float32Array(N * 3);
  const haloCol = new Float32Array(N * 3);
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
  haloGeo.setAttribute('color', new THREE.BufferAttribute(haloCol, 3));
  const halos = add(
    new THREE.Points(haloGeo, new THREE.PointsMaterial({ size: 0.85, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
  );
  halos.frustumCulled = false;
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N; i++) {
    bodies.setMatrixAt(i, hide);
    heads.setMatrixAt(i, hide);
  }
  // Taschenlampen der Gruppen (Prototyp „lampe“)
  const coneGeo = new THREE.ConeGeometry(0.42, 1.5, 28, 1, true);
  coneGeo.translate(0, -0.75, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const cones = Array.from({ length: 5 }, () => {
    const g = new THREE.Group();
    const c = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: warm, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    c.rotation.x = 0.55;
    g.add(c);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), accentAdd(0.35));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, -0.86, 1.15);
    g.add(pool);
    g.visible = false;
    add(g);
    return g;
  });

  // ---------- Licht ----------
  add(new THREE.HemisphereLight('#5a6a9c', '#0a0d16', 1.1));
  const key = add(new THREE.SpotLight('#cfd8f5', 260, 0, 0.62, 0.9, 1.6));
  key.position.set(-2, 15, 8);
  key.target.position.set(0.5, 0, -0.5);
  add(key.target);
  const moon = add(new THREE.DirectionalLight('#9fb2e6', 0.5));
  moon.position.set(-8, 12, 10);
  const lamp = torch(ctx, {
    scene,
    camera,
    host,
    targets: [floor],
    intensity: 900,
    angle: 0.15,
    origin: V(-3, 10, 10),
    autoSweep: { center: V(0, 0, -0.6), radius: [5.2, 2.4] },
    coneOpacity: 0.07,
  });

  // ---------- Kamera ----------
  const fovT = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let W = 1600;
  let H = 900;
  let landscape = true;
  const OFF = 0.17;
  const camLook = V(0, 0, 0);
  const wantPos = V(2, 12, 16);
  const wantLook = V(0, 0, 0);
  const sph = new THREE.Spherical(18, 0.8, 0.15);
  const wantSph = new THREE.Spherical();
  const off = V(0, 0, 0);
  let first = true;
  let lambda = 1.3;
  function shot(name, focus) {
    const asp = W / H;
    const aspEff = landscape ? asp * (1 - 2 * OFF) : asp;
    const S = {
      wide: { look: V(0.3, 0, -0.1), dir: V(0.1, 0.68, 0.73), w: 18.6, h: 12.8 },
      top: { look: V(0.2, 0, 0.1), dir: V(0.0, 0.94, 0.34), w: 17.6, h: 11.2 },
      focus: { look: V(0.3, 0, focus ? focus.z * 0.15 : 0), dir: V(0.06, 0.74, 0.67), w: 17.6, h: 11.8 },
    };
    if (name === 'aufsicht') {
      const dir = V(-1.2 - ap.x, 0, 1.4 - ap.z).normalize();
      wantPos.copy(aHead).addScaledVector(dir, 0.5).add(V(0, 0.75, 0));
      wantLook.set(-1.4, 0.0, 1.2);
      lambda = 2.6;
    } else {
      const s = S[name] || S.wide;
      const dist = Math.max(s.h, (s.w * (landscape ? 1 : 1.07)) / aspEff) / (2 * fovT);
      wantLook.copy(s.look);
      wantPos.copy(s.look).addScaledVector(s.dir.normalize(), dist);
      lambda = name === 'top' ? 1.8 : 1.3;
    }
    wantSph.setFromVector3(off.subVectors(wantPos, wantLook));
  }

  // ---------- Zustand ----------
  let sc = null;
  let state = 'idle';
  let isA = false;
  let crateOpen = 0;
  let aGlow = 0;
  let bandLevel = 0;
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = V(1, 1, 1);
  const tmp = V(0, 0, 0);
  let frameFn = null;

  ctx.gl.view({
    host,
    scene,
    camera,
    frame: (dt, t) => frameFn?.(dt, t),
    resize(w, h) {
      W = w;
      H = h;
      landscape = !window.matchMedia('(max-aspect-ratio: 1/1)').matches;
      if (landscape) camera.setViewOffset(w, h, -w * OFF, 0, w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },
  });

  const k = (lambda, dt) => (reduced ? 1 : 1 - Math.exp(-lambda * dt));

  function frame(dt, t, sim) {
    if (!sc) return;
    // Kamera
    const running = state === 'run1' || state === 'run2';
    if (running && sim && sim.t < 0 && sc.aufsichtView) shot('aufsicht');
    else if (running) shot('top');
    else if (state === 'fail') shot('focus', sc.hot ? posOf(sc.hot.at) : null);
    else shot('wide');
    const kc = first ? 1 : k(lambda, dt);
    first = false;
    camLook.lerp(wantLook, kc);
    let dth = wantSph.theta - sph.theta;
    dth = Math.atan2(Math.sin(dth), Math.cos(dth));
    sph.theta += dth * kc;
    sph.phi += (wantSph.phi - sph.phi) * kc;
    sph.radius += (wantSph.radius - sph.radius) * kc;
    camera.position.setFromSpherical(sph).add(camLook);
    if (!reduced && state === 'idle') camera.position.add(tmp.set(Math.sin(t * 0.12) * 0.7, 0, Math.cos(t * 0.1) * 0.35));
    camera.lookAt(camLook);
    camera.updateMatrixWorld();

    // Requisiten
    tray.visible = !!sc.torches && state === 'idle';
    crate.visible = !!sc.crate;
    crateOpen += ((sim?.flags.crack ? 1 : 0) - crateOpen) * k(4, dt);
    crateLid.rotation.x = -crateOpen * 1.75;
    crateGlow.material.opacity = crateOpen * 0.9;
    crateLight.intensity = crate.visible ? crateOpen * 5 : 0;
    lock.visible = !!sc.lock && crateOpen < 0.5;
    question.visible = !!sc.question && crateOpen > 0.3;
    question.position.y = 0.6 + crateOpen * 0.5 + (reduced ? 0 : Math.sin(t * 2) * 0.04);
    question.lookAt(camera.position);
    for (const key of VITRINES) {
      const c = cards[key];
      c.g.visible = !!sc.cards;
      const lv = sim ? sim.cards[key] : 0;
      c.mat.emissiveIntensity += (lv * 1.6 - c.mat.emissiveIntensity) * k(5, dt);
    }
    dots.forEach((d, i) => {
      const key = sc.dots?.[i];
      d.visible = !!key && !!sim;
      if (!d.visible) return;
      const s = ST[key];
      const [, rz] = standRadius(key);
      d.position.set(s.x, 0.02, s.z + rz);
      const lv = sim.dotLevel(i);
      d.scale.setScalar(Math.max(0.001, lv * (1 + (reduced ? 0 : Math.sin(t * 3 + i) * 0.06))));
      d.material.opacity = 0.75 * lv;
    });
    band.visible = !!sc.band && !!sim;
    bandLevel += ((band.visible ? sim.preLevel : 0) - bandLevel) * k(5, dt);
    band.scale.set(1, Math.max(0.001, bandLevel), 1);

    // Aufsicht
    let ag = sim ? sim.aufsicht : 0;
    if (state === 'done' && isA) ag = 1;
    if (state === 'fail' && sc.proto === 'lampe') ag = Math.max(ag, 0.35 + (reduced ? 0 : 0.12 * Math.sin(t * 4)));
    if (state === 'idle' || !sim) ag = 0;
    aGlow += (ag - aGlow) * k(3, dt);
    aSpot.intensity = aGlow * 170;
    aRim.intensity = aGlow * 2.2;
    aRing.material.opacity = Math.max(0, aGlow - 0.4) * 1.2;

    // Fehlschlag-Ring
    const showHot = (state === 'fail' || state === 'done') && sc.hot;
    if (showHot) {
      const p = posOf(sc.hot.at);
      hotRing.position.set(p.x, 0.03, p.z);
      const pulse = reduced ? 1 : 1 + Math.sin(t * 2.4) * 0.04;
      hotRing.scale.setScalar(sc.hot.r * pulse);
    }
    hotRing.material.opacity += ((showHot ? 0.95 : 0) - hotRing.material.opacity) * k(4, dt);

    // Klasse
    const agents = sim?.agents || [];
    for (let i = 0; i < N; i++) {
      const a = agents[i];
      const vis = a && state !== 'idle' ? a.a : 0;
      if (!vis) {
        bodies.setMatrixAt(i, hide);
        heads.setMatrixAt(i, hide);
        haloCol[i * 3] = haloCol[i * 3 + 1] = haloCol[i * 3 + 2] = 0;
        continue;
      }
      const sv = 0.25 + 0.75 * vis;
      mtx.compose(tmp.set(a.x, 0.44 * sv, a.z), q.identity(), one.set(sv, sv, sv));
      bodies.setMatrixAt(i, mtx);
      const bob = a.state === 'walk' && !reduced ? Math.abs(Math.sin(t * 9 + a.seed)) * 0.04 : 0;
      mtx.compose(tmp.set(a.x, (1.0 + bob) * sv, a.z), q.identity(), one.set(sv, sv, sv));
      heads.setMatrixAt(i, mtx);
      haloPos[i * 3] = a.x;
      haloPos[i * 3 + 1] = (1.0 + bob) * sv;
      haloPos[i * 3 + 2] = a.z;
      const c = 0.85 * vis;
      haloCol[i * 3] = c;
      haloCol[i * 3 + 1] = c * 0.9;
      haloCol[i * 3 + 2] = c * 0.62;
    }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    haloGeo.attributes.position.needsUpdate = true;
    haloGeo.attributes.color.needsUpdate = true;
    cones.forEach((cg, g) => {
      const a = agents[g * 4];
      const on = !!sc.torches && a && (a.state === 'walk' || a.state === 'dwell') && state !== 'idle';
      cg.visible = !!on;
      if (!on) return;
      cg.position.set(a.x, 0.86, a.z);
      cg.rotation.y = Math.atan2(a.hx, a.hz);
      cg.children[0].material.opacity = 0.12 * a.a;
    });

    // Spuren
    if (heat.dirty) {
      heat.compose();
      heatTex.needsUpdate = true;
    }
    lamp.update(dt);
  }

  const pv = V(0, 0, 0);
  return {
    onFrame(fn) {
      frameFn = fn;
    },
    frame,
    setScenario(s, st, a) {
      if (s !== sc && sc && st === 'idle') crateOpen = 0;
      sc = s;
      state = st;
      isA = a;
    },
    project(at, y) {
      const p = posOf(at);
      pv.set(p.x, y, p.z).project(camera);
      return { x: ((pv.x + 1) / 2) * W, y: ((1 - pv.y) / 2) * H, vis: pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1 };
    },
    enter() {
      first = true;
    },
    leave() {},
  };
}
