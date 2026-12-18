// S10 · 3D-Szene: nächtlicher Saal mit drei Alltags-Exponaten → Saal wird hell,
// eine Taschenlampe fährt auf einem Sockel hoch und dreht sich mit dem Griff zur Jury.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, plaster, room, pedestal, torch, damp, pick, contactShadow, dust } from '../core/kit.js';

const EXHIBIT_Z = -1.6;
const EXHIBIT_X = { kunde: -3.1, uebergabe: 0, neu: 3.1 };
const LIFT = new THREE.Vector3(0, 0, 2.5); // Sockel der Lampe
const SUN_DIR = new THREE.Vector3(0.17, -0.46, 1).normalize();

// Zeitplan der Lichtübergabe (Sekunden)
const T = { end: 6.6, torchOff: [0, 0.9], win: [0.2, 2.6], light: [0.7, 4.4], rise: [0.6, 3.0], cam: [0.15, 4.3], turn: [2.9, 5.5], on: [5.5, 6.2] };

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const easeOut = (x) => 1 - Math.pow(1 - THREE.MathUtils.clamp(x, 0, 1), 3);
const easeInOut = (x) => {
  x = THREE.MathUtils.clamp(x, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const span = (t, [a, b]) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);

function mesh(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function glowTexture(inner = 'rgba(255,240,190,1)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, 'rgba(255,225,90,0.35)');
  grd.addColorStop(1, 'rgba(255,225,90,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function softRectTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      const u = x / 127;
      const v = y / 127;
      const e = Math.min(u, 1 - u, v, 1 - v);
      const a = THREE.MathUtils.smoothstep(e, 0, 0.22) * (0.55 + 0.45 * v);
      const i = (y * 128 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 244;
      img.data[i + 2] = 214;
      img.data[i + 3] = a * 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Exponate aus dem Arbeitsalltag (Gips) ----------
function exhibitKunde(mat, accentMat) {
  const g = new THREE.Group();
  // kleiner Tisch
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.018, 48), mat, [0, 0.25, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.24, 16), mat, [0, 0.125, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.012, 32), mat, [0, 0.006, 0]));
  // zwei Tassen
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.042, 24), mat, [sx * 0.055, 0.28, sx * 0.01]));
    g.add(mesh(new THREE.TorusGeometry(0.012, 0.004, 8, 20), mat, [sx * 0.08, 0.282, sx * 0.01], [0, sx > 0 ? 0 : Math.PI, 0]));
  }
  // zwei Stühle, einander zugewandt, leicht zum Publikum geöffnet
  for (const sx of [-1, 1]) {
    const c = new THREE.Group();
    c.add(mesh(new RoundedBoxGeometry(0.16, 0.022, 0.16, 2, 0.006), mat, [0, 0.15, 0]));
    c.add(mesh(new RoundedBoxGeometry(0.16, 0.2, 0.022, 2, 0.006), mat, [0, 0.26, -0.07]));
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) c.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 10), mat, [lx * 0.065, 0.075, lz * 0.065]));
    c.position.set(sx * 0.25, 0, 0.02);
    c.rotation.y = -sx * (Math.PI / 2 - 0.42);
    g.add(c);
  }
  // Gesprächsfaden zwischen den Stühlen (hauchdünner Bogen)
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.0035, 8, 48, Math.PI), accentMat);
  arc.position.set(0, 0.37, 0.02);
  g.add(arc);
  g.userData.arc = arc;
  return g;
}

function exhibitUebergabe(mat, accentMat) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(0.22, 0.16, 0.26, 3, 0.012), mat, [-0.17, 0.08, 0]));
  g.add(mesh(new RoundedBoxGeometry(0.22, 0.27, 0.26, 3, 0.012), mat, [0.17, 0.135, 0]));
  const box = new THREE.Group();
  box.add(mesh(new RoundedBoxGeometry(0.27, 0.13, 0.18, 3, 0.01), mat));
  const tape = plaster({ tone: 0.35, roughness: 0.55 });
  box.add(mesh(new THREE.BoxGeometry(0.272, 0.132, 0.04), tape));
  box.add(mesh(new THREE.BoxGeometry(0.04, 0.132, 0.182), tape));
  box.position.set(-0.005, 0.285, 0);
  box.rotation.z = Math.atan2(0.11, 0.34);
  g.add(box);
  // Pfeilspur der Übergabe
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.24, 0.24, 0.16), new THREE.Vector3(0, 0.5, 0.2), new THREE.Vector3(0.24, 0.36, 0.16));
  const trail = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.0035, 8, false), accentMat);
  g.add(trail);
  g.userData.arc = trail;
  return g;
}

function exhibitNeu(mat, accentMat, bandMat) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(0.22, 0.03, 0.16, 2, 0.008), mat, [0, 0.015, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.52, 12), mat, [0, 0.28, -0.02]));
  g.add(mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.13, 10), mat, [0, 0.53, 0.04], [Math.PI / 2, 0, 0]));
  // Band (Lanyard)
  const pts = [
    [0.0, 0.535, 0.1],
    [-0.05, 0.5, 0.105],
    [-0.075, 0.4, 0.11],
    [-0.04, 0.3, 0.12],
    [0.0, 0.275, 0.122],
    [0.04, 0.3, 0.12],
    [0.075, 0.4, 0.11],
    [0.05, 0.5, 0.105],
  ].map((p) => new THREE.Vector3(...p));
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.0065, 8, true), bandMat));
  g.add(mesh(new RoundedBoxGeometry(0.03, 0.03, 0.012, 2, 0.004), mat, [0, 0.262, 0.122]));
  // Ausweis: Foto-Feld + Zeilen, aber ohne Namen
  const card = new THREE.Group();
  card.add(mesh(new RoundedBoxGeometry(0.17, 0.23, 0.012, 3, 0.01), mat));
  card.add(mesh(new RoundedBoxGeometry(0.055, 0.068, 0.006, 2, 0.004), bandMat, [-0.04, 0.035, 0.006]));
  for (let i = 0; i < 3; i++) card.add(mesh(new THREE.BoxGeometry(i === 0 ? 0.06 : 0.045, 0.009, 0.004), bandMat, [0.035, 0.055 - i * 0.024, 0.007]));
  const stripe = mesh(new THREE.BoxGeometry(0.17, 0.03, 0.004), accentMat, [0, -0.085, 0.007]);
  card.add(stripe);
  card.position.set(0, 0.135, 0.122);
  card.rotation.x = -0.06;
  g.add(card);
  g.userData.arc = stripe;
  return g;
}

// ---------- Die Taschenlampe ----------
function buildFlashlight() {
  const g = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({ color: '#ede5d4', roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0.25, sheenColor: new THREE.Color('#fff6e8'), side: THREE.DoubleSide, envMapIntensity: 0.6 });
  const grip = new THREE.MeshStandardMaterial({ color: '#1d2849', roughness: 0.5, metalness: 0.2, envMapIntensity: 0.5 });
  const prof = [
    [0.0, -0.27], [0.036, -0.27], [0.046, -0.262], [0.047, -0.245], [0.044, -0.236], [0.044, 0.045], [0.047, 0.06],
    [0.05, 0.1], [0.074, 0.182], [0.08, 0.194], [0.08, 0.258], [0.083, 0.263], [0.083, 0.272], [0.068, 0.274],
  ];
  const body = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 72);
  body.rotateX(Math.PI / 2);
  g.add(mesh(body, shell));
  for (let i = 0; i < 7; i++) g.add(mesh(new THREE.TorusGeometry(0.0446, 0.0058, 10, 40), grip, [0, 0, -0.205 + i * 0.03]));
  g.add(mesh(new RoundedBoxGeometry(0.03, 0.016, 0.052, 2, 0.006), grip, [0, 0.047, 0.07]));
  const loop = mesh(new THREE.TorusGeometry(0.028, 0.005, 8, 28), grip, [0, 0, -0.295], [0, Math.PI / 2, 0]);
  g.add(loop);
  const lensMat = new THREE.MeshStandardMaterial({ color: '#fff7dc', roughness: 0.08, metalness: 0, emissive: new THREE.Color(PALETTE.light), emissiveIntensity: 0 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.069, 48), lensMat);
  lens.position.z = 0.268;
  g.add(lens);
  const ringMat = new THREE.MeshStandardMaterial({ color: '#e9dfc9', roughness: 0.3, metalness: 0.2 });
  g.add(mesh(new THREE.TorusGeometry(0.075, 0.006, 10, 48), ringMat, [0, 0, 0.27]));

  // Licht der Lampe (lokal +Z)
  const beam = new THREE.SpotLight(new THREE.Color('#fff0bd'), 0, 9, 0.34, 0.6, 1.4);
  beam.position.set(0, 0, 0.27);
  beam.castShadow = false;
  const tgt = new THREE.Object3D();
  tgt.position.set(0, 0, 4);
  g.add(beam, tgt);
  beam.target = tgt;

  // Lichtkegel (additiv)
  const coneGeo = new THREE.CylinderGeometry(0.07, 1, 1, 48, 1, true);
  coneGeo.translate(0, -0.5, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#ffe7a3') }, uOpacity: { value: 0 } },
    vertexShader: `varying float vAlong; varying vec3 vN; varying vec3 vV;
      void main(){ vAlong = uv.y; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vAlong; varying vec3 vN; varying vec3 vV;
      void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); float fall = pow(vAlong, 1.6); float a = edge*fall*uOpacity; gl_FragColor = vec4(uColor*a, a); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.z = 0.27;
  cone.scale.set(0.95, 0.95, 3.2);
  cone.renderOrder = 10;
  cone.frustumCulled = false;
  g.add(cone);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  halo.position.z = 0.29;
  halo.scale.setScalar(0.32);
  g.add(halo);

  g.scale.setScalar(1.8);
  g.userData = { lensMat, beam, coneMat, halo };
  return g;
}

function buildLift(lampMat) {
  const g = new THREE.Group();
  const stone = plaster({ roughness: 0.78 });
  g.add(mesh(new THREE.CylinderGeometry(0.47, 0.49, 0.08, 72), stone, [0, 0.04, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.94, 72), stone, [0, 0.55, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 72), stone, [0, 1.045, 0]));
  const turntable = new THREE.Group();
  turntable.position.y = 1.07;
  turntable.add(mesh(new THREE.CylinderGeometry(0.4, 0.41, 0.035, 72), plaster({ tone: 0.06, roughness: 0.5 }), [0, 0.0175, 0]));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.006, 8, 96), lampMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.036;
  turntable.add(ring);
  const lamp = buildFlashlight();
  lamp.position.y = 0.035 + 0.083 * 1.8;
  const cradle = mesh(new RoundedBoxGeometry(0.13, 0.07, 0.1, 2, 0.012), plaster({ tone: 0.06 }), [0, 0.035 + 0.035, -0.25]);
  turntable.add(cradle, lamp);
  g.add(turntable);
  g.userData = { turntable, lamp };
  return g;
}

function archPath(P, w, h) {
  const r = w / 2;
  const s = new P();
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, h - r);
  s.absarc(0, h - r, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  return s;
}

// ---------- Szene ----------
export function createScene(ctx, { host, keys, onPick, onHover, onFrame }) {
  const scene = new THREE.Scene();
  const C = (c) => new THREE.Color(c);
  const NIGHT = C(PALETTE.night);
  const DAY = C('#ece4d4');
  scene.background = NIGHT.clone();
  scene.fog = new THREE.Fog(NIGHT.clone(), 16, 40);
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 90);

  // Saal: Materialien klonen, damit sie hell werden dürfen
  const W = 17;
  const D = 16;
  const H = 7.5;
  const hall = room(scene, { w: W, d: D, h: H });
  const tints = [];
  hall.traverse((o) => {
    if (!o.isMesh || !o.material?.color) return;
    o.material = o.material.clone();
    const isFloor = o === hall.userData.floor;
    tints.push({ m: o.material, night: o.material.color.clone(), day: C(isFloor ? '#b9ad96' : o.geometry.type === 'BoxGeometry' ? '#c9bea7' : '#e9e1d2') });
  });

  // Fenster in der Rückwand (Nacht: tiefblau, Morgen: warm-hell)
  const windows = [];
  const glassNight = C('#16244c');
  const glassDay = C('#fff8e6');
  const glassDawn = C('#e8d89a');
  const frameNight = C('#141d33');
  const frameDay = C('#d8ccb4');
  const frameMat = new THREE.MeshStandardMaterial({ color: frameNight.clone(), roughness: 0.8, envMapIntensity: 0.15 });
  const glassMat = new THREE.MeshBasicMaterial({ color: glassNight.clone(), toneMapped: false, fog: false });
  const WIN = { w: 1.5, h: 3.9, y: 1.55 };
  for (const x of [-4.6, 0, 4.6]) {
    const wg = new THREE.Group();
    wg.position.set(x, WIN.y, -D / 2 + 0.01);
    const frame = new THREE.Mesh(new THREE.ShapeGeometry(archPath(THREE.Shape, WIN.w + 0.26, WIN.h + 0.13), 24), frameMat);
    frame.position.set(0, -0.06, 0.005);
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(archPath(THREE.Shape, WIN.w, WIN.h), 24), glassMat);
    glass.position.z = 0.012;
    wg.add(glass);
    wg.add(mesh(new THREE.BoxGeometry(0.045, WIN.h - 0.02, 0.06), frameMat, [0, WIN.h / 2, 0.03]));
    for (const hy of [0.9, 1.8, 2.7]) wg.add(mesh(new THREE.BoxGeometry(WIN.w, 0.04, 0.06), frameMat, [0, hy, 0.03]));
    wg.add(mesh(new THREE.BoxGeometry(WIN.w + 0.5, 0.08, 0.3), frameMat, [0, -0.08, 0.12]));
    scene.add(wg);
    windows.push({ x, g: wg });
  }

  // Lichtschächte + Lichtflecken auf dem Boden
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: C('#fff0c8') }, uOpacity: { value: 0 } },
    vertexShader: `attribute float along; varying float vA; varying vec3 vN; varying vec3 vV;
      void main(){ vA = along; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA; varying vec3 vN; varying vec3 vV;
      void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float f = (1.0 - vA) * smoothstep(0.0, 0.08, vA) + 0.15*(1.0-vA); float a = edge * f * uOpacity; gl_FragColor = vec4(uColor*a, a); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const poolTex = softRectTexture();
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false });
  for (const { x } of windows) {
    const z0 = -D / 2 + 0.02;
    const yb = WIN.y;
    const yt = WIN.y + WIN.h - WIN.w * 0.5;
    const wc = [
      new THREE.Vector3(x - WIN.w / 2, yb, z0),
      new THREE.Vector3(x + WIN.w / 2, yb, z0),
      new THREE.Vector3(x + WIN.w / 2, yt, z0),
      new THREE.Vector3(x - WIN.w / 2, yt, z0),
    ];
    const fc = wc.map((p) => p.clone().addScaledVector(SUN_DIR, p.y / -SUN_DIR.y));
    const pos = [];
    const al = [];
    const quad = (a, b, c, d, la, lb, lc, ld) => {
      pos.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray());
      al.push(la, lb, lc, la, lc, ld);
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(wc[i], wc[j], fc[j], fc[i], 0, 0, 1, 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('along', new THREE.Float32BufferAttribute(al, 1));
    geo.computeVertexNormals();
    const shaft = new THREE.Mesh(geo, shaftMat);
    shaft.renderOrder = 8;
    shaft.frustumCulled = false;
    scene.add(shaft);
    // Bodenfleck (Parallelogramm der Fensterprojektion)
    const pg = new THREE.BufferGeometry();
    const f = fc.map((p) => [p.x, 0.004, p.z]);
    pg.setAttribute('position', new THREE.Float32BufferAttribute([...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]], 3));
    pg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const pool = new THREE.Mesh(pg, poolMat);
    pool.renderOrder = 2;
    scene.add(pool);
  }

  // Licht
  const hemi = new THREE.HemisphereLight(C('#fffaf0'), C('#d6ccb9'), 0);
  const ambient = new THREE.AmbientLight(C("#25304f"), 0.8);
  const moon = new THREE.DirectionalLight(C('#7d93d6'), 0.5);
  moon.position.set(-7, 9, -9);
  const fill = new THREE.DirectionalLight(C('#3b4a7a'), 0.35);
  fill.position.set(0, 3, 12);
  const sun = new THREE.DirectionalLight(C('#fff1d0'), 0);
  sun.position.copy(SUN_DIR).multiplyScalar(-20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9;
  sun.shadow.camera.bottom = -9;
  sun.shadow.camera.far = 50;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, ambient, moon, fill, sun, sun.target);

  const motes = dust(scene, { count: 520, box: [13, 5, 10], center: [0, 2.4, -2.5], size: 0.024, opacity: 0.3 });

  // Exponate
  const mat = plaster();
  const accentMat = new THREE.MeshStandardMaterial({ color: C('#d8ceb6'), emissive: C(PALETTE.light), emissiveIntensity: 0, roughness: 0.4 });
  const bandMat = new THREE.MeshStandardMaterial({ color: C('#25325c'), roughness: 0.55, metalness: 0.1 });
  const builders = { kunde: exhibitKunde, uebergabe: exhibitUebergabe, neu: exhibitNeu };
  const glowTex = glowTexture('rgba(255,236,160,0.9)');
  const nightKey = C('#9fb2e8');
  const warmKey = C(PALETTE.lightWarm);
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  const exhibits = keys.map((key) => {
    const x = EXHIBIT_X[key];
    const g = new THREE.Group();
    g.position.set(x, 0, EXHIBIT_Z);
    const ped = pedestal({ h: 1.0, w: 0.74 });
    g.add(ped);
    const am = accentMat.clone();
    const sculpt = builders[key](mat, am, bandMat);
    sculpt.scale.setScalar(1.6);
    sculpt.position.y = 1.0;
    g.add(sculpt);
    const cs = contactShadow(0.75, 0.55);
    g.add(cs);
    // Lichtpfütze unter dem gewählten Exponat
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.006;
    g.add(pool);
    // großzügige, unsichtbare Klickfläche (Exponat + Sockel)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.95, 1.05), hitMat);
    hit.position.y = 0.97;
    hit.castShadow = false;
    g.add(hit);
    scene.add(g);
    const key_ = new THREE.SpotLight(C(PALETTE.lightWarm), 0, 0, 0.27, 0.55, 1.4);
    key_.position.set(x * 0.85, 5.6, EXHIBIT_Z + 2.2);
    key_.target.position.set(x, 1.15, EXHIBIT_Z);
    scene.add(key_, key_.target);
    return { key, g, hit, sculpt, am, pool, light: key_, sel: 0, hov: 0, phase: Math.random() * 6 };
  });
  const pickables = exhibits.map((e) => e.hit);

  // Hebebühne mit der Lampe
  const ringMat = new THREE.MeshStandardMaterial({ color: C('#6b6650'), emissive: C(PALETTE.light), emissiveIntensity: 0, roughness: 0.4 });
  const lift = buildLift(ringMat);
  lift.position.copy(LIFT);
  scene.add(lift);
  const hatchMat = new THREE.MeshBasicMaterial({ color: C('#04070e'), transparent: true, opacity: 0.85 });
  const hatch = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.55, 72), hatchMat);
  hatch.rotation.x = -Math.PI / 2;
  hatch.position.set(LIFT.x, 0.003, LIFT.z);
  scene.add(hatch);
  const liftShadow = contactShadow(0.85, 0.5);
  liftShadow.position.set(LIFT.x, 0.003, LIFT.z);
  scene.add(liftShadow);
  const { turntable, lamp } = lift.userData;
  const YAW0 = 0.9; // Linse zeigt zur Seite
  const yawTo = (key) => (key ? Math.atan2(EXHIBIT_X[key] - LIFT.x, EXHIBIT_Z - LIFT.z) : Math.PI); // Griff voran zur Jury, Licht auf den gewählten Ort

  // Taschenlampe des Teams (Pointer)
  const tl = torch(ctx, {
    scene,
    camera,
    host,
    targets: exhibits.map((e) => e.sculpt),
    origin: new THREE.Vector3(1.4, 4.6, 7.6),
    intensity: 260,
    angle: 0.25,
    autoSweep: { center: new THREE.Vector3(0, 1.15, EXHIBIT_Z), radius: [3.3, 0.3] },
    plane: { normal: new THREE.Vector3(0, 0, 1), constant: -EXHIBIT_Z },
  });
  const torchI = tl.spot.intensity;
  const torchCone = tl.cone.material.uniforms?.uOpacity?.value ?? 0.22;

  // Kamera-Stationen
  const CAM = [
    { pos: new THREE.Vector3(0, 1.95, 9.0), look: new THREE.Vector3(0, 1.2, EXHIBIT_Z), hw: 3.95, depth: 10.6 },
    { pos: new THREE.Vector3(), look: new THREE.Vector3(), hw: 2.5, depth: 7 },
  ];
  // Schlussbild: Blick über die Schulter der Jury – Lampe im Dreiviertelprofil, Licht auf dem gewählten Ort
  function placeEndCam(yaw) {
    const a = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const opts = [0.62, -0.62].map((r) => {
      const h = a.clone().negate().applyAxisAngle(new THREE.Vector3(0, 1, 0), r);
      return LIFT.clone().addScaledVector(h, 4.2).setY(2.3);
    });
    const pos = Math.abs(opts[0].x - 0.6) < Math.abs(opts[1].x - 0.6) ? opts[0] : opts[1];
    CAM[1].pos.copy(pos);
    CAM[1].look.copy(LIFT).addScaledVector(a, 2.4).setY(1.12);
    CAM[1].depth = pos.distanceTo(CAM[1].look);
  }
  placeEndCam(Math.PI);
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();

  // Zustand
  const st = { mode: 'ask', t: 0, L: 0, on: 0, yaw: Math.PI, sel: null, hover: null, w: 1, h: 1, off: 0, portrait: false, rmT: 0 };
  const lerpC = (out, a, b, k) => out.copy(a).lerp(b, k);
  const rm = !!ctx.reducedMotion;

  function fovFor(cam, w, h, off) {
    const visW = Math.max(1, w - 2 * off);
    const need = (cam.hw * (st.portrait ? 1.12 : 1) * h) / (cam.depth * visW);
    const v = THREE.MathUtils.radToDeg(2 * Math.atan(need));
    return THREE.MathUtils.clamp(v, 30, 66);
  }

  function resize(w, h) {
    st.w = w;
    st.h = h;
    st.portrait = w / h < 1;
    st.off = st.portrait ? 0 : Math.round(w * 0.2);
    const fw = w + 2 * st.off;
    camera.aspect = fw / h;
    camera.setViewOffset(fw, h, 0, 0, w, h);
    camera.updateProjectionMatrix();
  }

  function apply(dt, time) {
    const t = st.t;
    const tOff = easeInOut(span(t, T.torchOff));
    const Wl = ease(span(t, T.win));
    const L = easeInOut(span(t, T.light));
    const rise = easeOut(span(t, T.rise));
    const camK = rm ? (st.mode === 'end' ? 1 : 0) : easeInOut(span(t, T.cam));
    const turn = easeInOut(span(t, T.turn));
    let on = span(t, T.on);
    if (!rm && on > 0 && on < 1) on = on < 0.25 ? on * 3 : on < 0.4 ? 0.2 : on; // kurzes Aufflackern
    on = ease(on);

    // Licht und Farben
    scene.background.copy(NIGHT).lerp(DAY, L);
    scene.fog.color.copy(scene.background);
    scene.fog.near = 16 + 8 * L;
    tints.forEach((x) => lerpC(x.m.color, x.night, x.day, L));
    if (Wl < 0.5) glassMat.color.copy(glassNight).lerp(glassDawn, Wl * 2);
    else glassMat.color.copy(glassDawn).lerp(glassDay, Wl * 2 - 1);
    frameMat.color.copy(frameNight).lerp(frameDay, L);
    shaftMat.uniforms.uOpacity.value = 0.26 * Wl * (1 - 0.35 * L);
    poolMat.opacity = 0.55 * Wl;
    hemi.intensity = 3.1 * L;
    ambient.intensity = 0.8 * (1 - L);
    moon.intensity = 0.5 * (1 - Wl);
    fill.intensity = 0.35 + 0.9 * L;
    fill.color.set('#3b4a7a').lerp(C('#fff4e0'), L);
    sun.intensity = 1.6 * L;
    motes.material.opacity = 0.22 + 0.35 * Wl;
    hatchMat.color.set('#04070e').lerp(C('#a2957c'), L);
    hatchMat.opacity = 0.85 * (1 - rise);

    // Pointer-Taschenlampe geht aus, wenn der Saal hell wird
    tl.spot.intensity = torchI * (1 - tOff);
    if (tl.cone.material.uniforms?.uOpacity) tl.cone.material.uniforms.uOpacity.value = torchCone * (1 - tOff);
    tl.setEnabled(tOff < 0.999);

    // Exponate
    const k = 1 - Math.exp(-(rm ? 14 : 5) * dt);
    exhibits.forEach((e) => {
      e.sel += ((st.sel === e.key ? 1 : 0) - e.sel) * k;
      e.hov += ((st.hover === e.key && st.mode === 'ask' ? 1 : 0) - e.hov) * k;
      // ein Licht je Exponat: nachts kühles Notlicht, bei Wahl warmer Akzent
      e.light.intensity = (20 * (1 - e.sel) + 70 * e.sel) * (1 - L) + 14 * e.hov;
      e.light.color.copy(nightKey).lerp(warmKey, Math.max(e.sel, e.hov));
      e.pool.material.opacity = 0.5 * e.sel * (1 - 0.6 * L) * (1 - on) + 0.35 * e.sel * on;
      e.am.emissiveIntensity = 2.4 * Math.max(e.sel, e.hov * 0.5);
      const lift_ = 0.05 * e.sel;
      e.sculpt.position.y = 1.0 + lift_;
      if (!rm) e.sculpt.rotation.y = Math.sin(time * 0.32 + e.phase) * 0.22 + (e.sel > 0.01 ? Math.sin(time * 0.6) * 0.06 * e.sel : 0);
    });

    // Hebebühne + Lampe
    lift.position.y = -1.25 * (1 - rise) + 0.004 * rise;
    hatch.visible = rise < 0.999;
    lift.visible = rise > 0.001;
    liftShadow.material.opacity = rise;
    turntable.rotation.y = THREE.MathUtils.lerp(YAW0, st.yaw, turn) + (!rm && st.mode === 'end' && t >= T.end ? Math.sin(time * 0.35) * 0.04 : 0);
    const u = lamp.userData;
    u.lensMat.emissiveIntensity = 3.2 * on;
    u.beam.intensity = 140 * on;
    u.coneMat.uniforms.uOpacity.value = 0.42 * on;
    u.halo.material.opacity = 0.6 * on;
    st.L = L;
    st.on = on;
    ringMat.emissiveIntensity = 1.6 * on;

    // Kamera
    const a = CAM[0];
    const b = CAM[1];
    camPos.copy(a.pos).lerp(b.pos, camK);
    camLook.copy(a.look).lerp(b.look, camK);
    if (!rm) {
      camPos.x += Math.sin(time * 0.13) * 0.08 * (1 - camK * 0.5);
      camPos.y += Math.sin(time * 0.17) * 0.03;
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const f = THREE.MathUtils.lerp(fovFor(a, st.w, st.h, st.off), fovFor(b, st.w, st.h, st.off), camK);
    if (Math.abs(camera.fov - f) > 0.01) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  }

  let lastNow = 0;
  function frame(dt, time) {
    // Zeitachse an der Wanduhr ausrichten (CSS-Übergänge laufen ebenfalls in Echtzeit);
    // Engine kann im ersten Frame negatives dt liefern.
    const now = performance.now();
    const real = lastNow ? (now - lastNow) / 1000 : 0;
    lastNow = now;
    dt = Math.max(0, Math.min(0.5, real));
    const speed = rm ? 4.5 : 1;
    if (st.mode === 'end') st.t = Math.min(T.end, st.t + dt * speed);
    else st.t = Math.max(0, st.t - dt * (rm ? 6 : 2.6));
    if (!rm) motes.userData.update(time);
    tl.update(dt);
    apply(dt, time);
    onFrame?.(st.L, st.on);
  }

  const v3 = new THREE.Vector3();
  function anchors() {
    return exhibits.map((e) => {
      v3.set(e.g.position.x, 0, EXHIBIT_Z + 0.5).project(camera);
      return { key: e.key, x: (v3.x * 0.5 + 0.5) * st.w, y: (-v3.y * 0.5 + 0.5) * st.h };
    });
  }

  // Eingabe: Klick/Tipp auf ein Exponat
  const keyOf = (hit) => {
    let o = hit?.object;
    while (o && !pickables.includes(o)) o = o.parent;
    return o ? exhibits[pickables.indexOf(o)].key : null;
  };
  let downAt = null;
  const onDown = (e) => {
    downAt = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e) => {
    if (!downAt || st.mode !== 'ask') return;
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    downAt = null;
    if (moved > 12) return;
    const k = keyOf(pick(e, host, camera, pickables));
    if (k) onPick(k);
  };
  const onMove = (e) => {
    if (st.mode !== 'ask') return;
    const k = keyOf(pick(e, host, camera, pickables));
    if (k !== st.hover) {
      st.hover = k;
      host.style.cursor = k ? 'pointer' : '';
      onHover?.(k);
    }
  };
  const onLeave = () => {
    st.hover = null;
    host.style.cursor = '';
    onHover?.(null);
  };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerleave', onLeave);

  ctx.gl.view({ host, scene, camera, frame, resize });
  apply(0, 0);

  return {
    anchors,
    select(key) {
      st.sel = key;
      if (st.mode === 'ask') {
        st.yaw = yawTo(key);
        placeEndCam(st.yaw);
      }
      if (key) {
        const e = exhibits.find((x) => x.key === key);
        tl.aimAt(new THREE.Vector3(e.g.position.x, 1.3, EXHIBIT_Z), 9000);
      }
    },
    setMode(mode, instant = false) {
      st.mode = mode;
      if (instant) st.t = mode === 'end' ? T.end : 0;
      if (mode !== 'ask') {
        st.hover = null;
        host.style.cursor = '';
      }
    },
    get endTime() {
      return T.end / (rm ? 4.5 : 1);
    },
    reset() {
      st.sel = null;
      st.hover = null;
      st.mode = 'ask';
      st.t = 0;
      st.yaw = Math.PI;
      placeEndCam(st.yaw);
      exhibits.forEach((e) => {
        e.sel = 0;
        e.hov = 0;
      });
      apply(0, 0);
    },
  };
}
