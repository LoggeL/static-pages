// S03 · 3D-Saal: dunkler Ausstellungsraum mit vier Spuren der Schulklasse und der
// übersehenen Aufsicht in der Ecke. Licht-Choreografie: dunkel (Taschenlampe) → hell.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, room, pedestal, vitrine, plaster, darkMaterial, bust, contactShadow } from '../core/kit.js';
import { paintingCanvas, labelCanvas, fingerCanvas, scuffCanvas, sheetCanvas, rng } from './s03-tex.js';

const tex = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const shadowy = (m) => {
  m.traverse?.((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return m;
};

const at = (m, x, y, z) => {
  m.position.set(x, y, z);
  return m;
};

// ---------- Requisiten ----------
function frameMesh(w, h, depth = 0.08, border = 0.12) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.45, metalness: 0.35 });
  const inner = new THREE.MeshStandardMaterial({ color: '#cbbf9f', roughness: 0.4, metalness: 0.6 });
  const bars = [
    [w + border * 2, border, 0, h / 2 + border / 2],
    [w + border * 2, border, 0, -h / 2 - border / 2],
    [border, h, -w / 2 - border / 2, 0],
    [border, h, w / 2 + border / 2, 0],
  ];
  bars.forEach(([bw, bh, x, y]) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, depth, 2, 0.015), mat);
    m.position.set(x, y, depth / 2);
    g.add(m);
  });
  // feine Innenleiste
  const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.02), inner);
  lip.position.z = 0.012;
  g.add(lip);
  return shadowy(g);
}

function phonograph() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#3a2c26', roughness: 0.42, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ color: '#d9cfb6', roughness: 0.28, metalness: 0.85 });
  const box = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.15, 0.34, 3, 0.015), wood);
  box.position.y = 0.075;
  g.add(box);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 48), new THREE.MeshStandardMaterial({ color: '#15161c', roughness: 0.25, metalness: 0.2 }));
  plate.position.y = 0.158;
  g.add(plate);
  // Trichter (Lathe)
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push(new THREE.Vector2(0.012 + Math.pow(t, 3.2) * 0.2, t * 0.42));
  }
  const horn = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshPhysicalMaterial({ color: PALETTE.plaster, roughness: 0.35, metalness: 0.4, side: THREE.DoubleSide, sheen: 0.3 }));
  horn.position.set(0.06, 0.2, -0.05);
  horn.rotation.set(-0.35, 0, 0.95);
  g.add(horn);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 12), metal);
  arm.position.set(0.04, 0.2, -0.03);
  arm.rotation.z = 0.9;
  g.add(arm);
  // Kurbel – das „Ding, das man anfassen könnte“
  const crank = new THREE.Group();
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 12), metal);
  axle.rotation.z = Math.PI / 2;
  axle.position.x = 0.03;
  crank.add(axle);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.1, 0.012), metal);
  lever.position.set(0.06, -0.045, 0);
  crank.add(lever);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.045, 16), wood);
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0.082, -0.09, 0);
  crank.add(knob);
  crank.position.set(0.17, 0.08, 0.06);
  g.add(crank);
  g.userData.crank = crank;
  return shadowy(g);
}

function amphora() {
  const pts = [];
  const prof = [[0, 0], [0.07, 0], [0.08, 0.03], [0.05, 0.06], [0.12, 0.16], [0.17, 0.32], [0.15, 0.46], [0.07, 0.56], [0.05, 0.64], [0.075, 0.68], [0.06, 0.7]];
  prof.forEach(([x, y]) => pts.push(new THREE.Vector2(x, y)));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), plaster({ tone: 0.18 }));
  return shadowy(m);
}

function bench() {
  const g = new THREE.Group();
  const leather = new THREE.MeshPhysicalMaterial({ color: '#1f2a46', roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.4, sheen: 0.5, sheenColor: new THREE.Color('#5a6a98') });
  const steel = new THREE.MeshStandardMaterial({ color: '#9aa1ae', roughness: 0.3, metalness: 0.9 });
  const seat = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.14, 0.56, 4, 0.06), leather);
  seat.position.y = 0.46;
  g.add(seat);
  // Sitzmulden (blank gesessen) – zwei hellere Glanzflecken
  const wornMat = new THREE.MeshPhysicalMaterial({ color: '#33416a', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.6 });
  for (const x of [-0.5, 0.1, 0.62]) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), wornMat);
    w.rotation.x = -Math.PI / 2;
    w.scale.set(1.2, 0.8, 1);
    w.position.set(x, 0.532, 0.02);
    g.add(w);
  }
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.46), steel);
    leg.position.set(sx * 0.85, 0.2, 0);
    g.add(leg);
  }
  return shadowy(g);
}

function chair() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#2b2f3c', roughness: 0.55 });
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.05, 0.42, 2, 0.015), wood);
  seat.position.y = 0.46;
  g.add(seat);
  for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.46, 10), wood);
    l.position.set(x, 0.23, z);
    g.add(l);
  }
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.34, 0.04, 2, 0.015), wood);
  back.position.set(0, 0.78, -0.2);
  back.rotation.x = -0.08;
  g.add(back);
  for (const x of [-0.19, 0.19]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 10), wood);
    p.position.set(x, 0.64, -0.2);
    g.add(p);
  }
  return shadowy(g);
}

/** Die Aufsicht als stehende Gipsfigur: langer Kittel + Kit-Büste (Dutt, Schlüsselbund). */
function aufsichtFigure() {
  const g = new THREE.Group();
  const coatMat = plaster({ tone: 0.1, roughness: 0.82 });
  const S = 0.66; // Büstenmaßstab
  const prof = [[0, 0], [0.26, 0], [0.272, 0.025], [0.25, 0.2], [0.225, 0.45], [0.212, 0.68], [0.22, 0.86], [0.23, 0.96], [0.215, 1.0], [0, 1.01]];
  const coat = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 64), coatMat);
  coat.scale.set(1.02, 1, 0.56);
  g.add(coat);
  // Saumkante + Knopfleiste als feines Relief
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.008, 8, 64), coatMat);
  seam.rotation.x = Math.PI / 2;
  seam.scale.set(1.02, 0.56, 1);
  seam.position.y = 0.05;
  g.add(seam);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), coatMat);
    b.position.set(0, 0.42 + i * 0.16, 0.118 - i * 0.002);
    g.add(b);
  }
  // Arme eng am Körper, Hände vorn locker gefaltet
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.5, 8, 16), coatMat);
    arm.position.set(sx * 0.245, 0.8, 0.0);
    arm.rotation.set(0.12, 0, sx * 0.06);
    arm.scale.z = 0.9;
    g.add(arm);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.2, 8, 16), coatMat);
    fore.position.set(sx * 0.13, 0.52, 0.1);
    fore.rotation.set(0.3, 0, sx * 1.15);
    g.add(fore);
  }
  const hands = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), coatMat);
  hands.scale.set(1.3, 0.8, 0.9);
  hands.position.set(0, 0.47, 0.15);
  g.add(hands);
  const b = bust('aufsicht', { scale: S });
  b.position.y = 1.0 - 0.16 * S;
  g.add(b);
  g.userData.headY = b.position.y + 0.82 * S;
  return shadowy(g);
}

function ropeBarrier(x0, x1, z) {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: '#c9c3b2', roughness: 0.25, metalness: 0.9 });
  [x0, x1].forEach((x) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 16), brass);
    post.position.set(x, 0.45, z);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.03, 32), brass);
    foot.position.set(x, 0.015, z);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), brass);
    top.position.set(x, 0.92, z);
    g.add(post, foot, top);
  });
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x0, 0.86, z), new THREE.Vector3((x0 + x1) / 2, 0.64, z), new THREE.Vector3(x1, 0.86, z)]);
  const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.018, 10), new THREE.MeshStandardMaterial({ color: '#2b3556', roughness: 0.7 }));
  g.add(rope);
  return shadowy(g);
}

// ---------- Staub, der nur im Lichtkegel leuchtet ----------
function coneDust(count, reduced) {
  const r = rng(99);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (r() - 0.5) * 11;
    pos[i * 3 + 1] = 0.2 + r() * 4.2;
    pos[i * 3 + 2] = -5.5 + r() * 11;
    seed[i] = r() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 },
      uPos: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(0, 0, -1) },
      uCos: { value: Math.cos(0.32) },
      uAmt: { value: 1 },
      uPx: { value: 1 },
      uColor: { value: new THREE.Color(PALETTE.lightWarm) },
    },
    vertexShader: /* glsl */ `
      uniform float uT; uniform vec3 uPos; uniform vec3 uDir; uniform float uCos; uniform float uPx;
      attribute float seed; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uT*0.13 + seed)*0.12;
        p.y += sin(uT*0.09 + seed*1.7)*0.16;
        p.z += cos(uT*0.11 + seed*0.6)*0.12;
        vec3 d = p - uPos;
        float dist = length(d);
        float c = dot(normalize(d), uDir);
        vA = smoothstep(uCos, mix(uCos, 1.0, 0.55), c) * smoothstep(14.0, 2.0, dist);
        vA *= 0.55 + 0.45*sin(uT*1.3 + seed*3.0);
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_PointSize = uPx * (0.9 + fract(seed)*1.6) * (6.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAmt; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * uAmt;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.reduced = reduced;
  return pts;
}

// ---------- Blicklinien der Aufsicht ----------
function sightLine(from, to) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(0.009, 0.009, 1, 8, 1, true);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0.0, toneMapped: false, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(from);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  m.scale.set(1, 0.0001, 1);
  m.userData.len = len;
  m.renderOrder = 12;
  // Endpunkt-Glühen
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0, toneMapped: false }));
  dot.position.copy(to);
  m.userData.dot = dot;
  return m;
}

// ---------- Szene ----------
export const POSES = {
  search: { pos: new THREE.Vector3(0.5, 1.62, 4.9), look: new THREE.Vector3(0.35, 1.0, -3.0), fov: 44 },
  reveal: { pos: new THREE.Vector3(3.6, 2.5, 6.2), look: new THREE.Vector3(-1.6, 0.9, -0.6), fov: 52 },
};

/** Hochformat: Suchblick näher an die Spuren, Auflösung etwas höher geschaut. */
export const POSES_P = {
  search: { pos: new THREE.Vector3(1.0, 1.9, 5.5), look: new THREE.Vector3(1.0, 1.35, -3.0), fov: 44 },
  reveal: { pos: new THREE.Vector3(3.6, 2.5, 6.2), look: new THREE.Vector3(-1.6, 1.4, -0.6), fov: 52 },
};

export function createScene({ reduced }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(PALETTE.night, 0.045);
  scene.environmentIntensity = 0.05;
  const camera = new THREE.PerspectiveCamera(POSES.search.fov, 16 / 9, 0.05, 60);
  camera.position.copy(POSES.search.pos);
  camera.lookAt(POSES.search.look);

  const W = 12;
  const D = 12;
  const H = 5;
  const hall = room(scene, { w: W, d: D, h: H });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), darkMaterial('#0a0f1c', 0.95));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  hall.add(ceil);
  // Frontwand (hinter der Kamera, für Reflexionen/Schatten im Hellen)
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W, H), darkMaterial(PALETTE.wall, 0.92));
  front.position.set(0, H / 2, D / 2);
  front.rotation.y = Math.PI;
  hall.add(front);

  // Hohes Fenster rechts: kaltes Mondlicht als einzige Grundhelligkeit
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), new THREE.MeshBasicMaterial({ color: '#3a4f86', transparent: true, opacity: 0.55, fog: false }));
  win.position.set(W / 2 - 0.01, 3.4, -2.2);
  win.rotation.y = -Math.PI / 2;
  hall.add(win);
  const mullion = new THREE.MeshBasicMaterial({ color: '#0a0f1c' });
  const mv = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1.9), mullion);
  mv.position.set(W / 2 - 0.02, 3.4, -2.2);
  mv.rotation.y = -Math.PI / 2;
  const mh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.05), mullion);
  mh.position.copy(mv.position);
  mh.rotation.y = -Math.PI / 2;
  hall.add(mv, mh);

  // Mondlicht-Fenster als weicher Fleck auf dem Boden
  const mc = document.createElement('canvas');
  mc.width = mc.height = 256;
  const mg = mc.getContext('2d');
  const grd = mg.createLinearGradient(0, 0, 256, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.75, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  mg.fillStyle = grd;
  mg.fillRect(0, 20, 256, 216);
  mg.fillStyle = 'rgba(0,0,0,1)';
  mg.globalCompositeOperation = 'destination-out';
  mg.fillRect(124, 0, 8, 256);
  mg.fillRect(0, 124, 256, 8);
  const moonPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.7),
    new THREE.MeshBasicMaterial({ color: '#5a74c0', alphaMap: new THREE.CanvasTexture(mc), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  moonPatch.rotation.set(-Math.PI / 2, 0, 0.35);
  moonPatch.position.set(3.4, 0.006, -1.4);
  hall.add(moonPatch);
  const hemi = new THREE.HemisphereLight('#2a3a66', '#05070d', 0.3);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight('#7f95d6', 0.35);
  moon.position.set(6, 5, -2);
  moon.target.position.set(-1, 0, 0);
  scene.add(moon, moon.target);

  const clues = {};
  const props = new THREE.Group();
  scene.add(props);

  // 01 · Gemälde + Schild (Textwand)
  const pTex = tex(paintingCanvas());
  const painting = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 1.6), new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.55 }));
  painting.position.set(-2.0, 2.5, -D / 2 + 0.05);
  painting.receiveShadow = true;
  const pf = frameMesh(2.28, 1.6);
  pf.position.set(-2.0, 2.5, -D / 2 + 0.01);
  props.add(pf, painting);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.85), new THREE.MeshStandardMaterial({ map: tex(labelCanvas()), roughness: 0.6 }));
  label.position.set(0.05, 1.62, -D / 2 + 0.03);
  label.receiveShadow = true;
  const labelBack = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.89, 0.025, 2, 0.006), darkMaterial('#c9c0ad', 0.6));
  labelBack.position.set(0.05, 1.62, -D / 2 + 0.012);
  props.add(labelBack, label);
  props.add(ropeBarrier(-3.3, -0.7, -D / 2 + 1.0));
  clues.schild = { anchor: new THREE.Vector3(0.05, 1.62, -D / 2 + 0.05), hit: [label, labelBack], pin: new THREE.Vector3(0.05, 2.18, -D / 2 + 0.05) };

  // 02 · Vitrine mit Grammophon (Kurbel) – Fingerabdrücke nur hier
  const vit = vitrine({ w: 0.86, h: 0.72, d: 0.74, base: 0.95 });
  vit.position.set(2.25, 0, -2.4);
  vit.rotation.y = -0.18;
  const phono = phonograph();
  phono.position.set(0, 0.95, 0);
  phono.rotation.y = 0.5;
  phono.scale.setScalar(1.25);
  vit.add(phono);
  const fTex = tex(fingerCanvas(), false);
  const fMat = new THREE.MeshStandardMaterial({ color: '#cfc8bb', alphaMap: fTex, transparent: true, opacity: 0.6, roughness: 0.6, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const prints = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.68), fMat);
  prints.position.set(0, 0.95 + 0.36, 0.74 / 2 + 0.003);
  prints.renderOrder = 6;
  vit.add(prints);
  const prints2 = prints.clone();
  prints2.position.set(0.86 / 2 + 0.003, 0.95 + 0.36, 0);
  prints2.rotation.y = Math.PI / 2;
  prints2.scale.set(0.9, 1, 1);
  vit.add(prints2);
  const cs1 = contactShadow(0.7, 0.55);
  vit.add(cs1);
  props.add(shadowy(vit));
  vit.userData.glass.castShadow = false;
  clues.vitrine = { anchor: new THREE.Vector3(2.25, 1.3, -2.0), hit: [vit], pin: new THREE.Vector3(2.25, 1.95, -2.4), crank: phono.userData.crank };

  // saubere Vergleichsvitrine (ohne Abdrücke) + Sockel mit Urne
  const vit2 = vitrine({ w: 0.7, h: 0.8, d: 0.7, base: 0.9 });
  vit2.position.set(4.3, 0, -4.4);
  const amp = amphora();
  amp.position.y = 0.9;
  vit2.add(amp, contactShadow(0.6, 0.5));
  props.add(shadowy(vit2));
  vit2.userData.glass.castShadow = false;
  const ped = pedestal({ h: 1.15, w: 0.5 });
  ped.position.set(-4.2, 0, -3.6);
  const urn = amphora();
  urn.scale.setScalar(1.3);
  urn.position.y = 1.15;
  ped.add(urn);
  props.add(ped);

  // 03 · Die einzige Bank – ringsum Schuhspuren
  const bnk = bench();
  bnk.position.set(0.2, 0, 0.4);
  props.add(bnk);
  const scuffMat = new THREE.MeshStandardMaterial({ color: '#b9c3dd', alphaMap: tex(scuffCanvas(), false), transparent: true, opacity: 0.4, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const scuff = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.0), scuffMat);
  scuff.rotation.x = -Math.PI / 2;
  scuff.position.set(0.2, 0.004, 0.4);
  props.add(scuff);
  props.add(at(contactShadow(1.2, 0.5), 0.2, 0.003, 0.4));
  clues.bank = { anchor: new THREE.Vector3(0.2, 0.5, 0.4), hit: [bnk], pin: new THREE.Vector3(0.2, 0.92, 0.4) };

  // 04 · Liegengelassenes Arbeitsblatt
  const sheetGeo = new THREE.PlaneGeometry(0.42, 0.595, 12, 12);
  const sp = sheetGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const y = sp.getY(i);
    sp.setZ(i, Math.max(0, x - 0.12) * 0.25 + Math.max(0, -y - 0.2) * 0.12);
  }
  sheetGeo.computeVertexNormals();
  const sheet = new THREE.Mesh(sheetGeo, new THREE.MeshStandardMaterial({ map: tex(sheetCanvas()), roughness: 0.85, side: THREE.DoubleSide }));
  sheet.rotation.set(-Math.PI / 2, 0, 0.55);
  sheet.position.set(1.8, 0.007, 0.15);
  sheet.receiveShadow = true;
  sheet.castShadow = true;
  props.add(sheet);
  clues.blatt = { anchor: new THREE.Vector3(1.8, 0.05, 0.15), hit: [sheet], pin: new THREE.Vector3(1.8, 0.32, 0.15) };

  // Die Aufsicht – im Dunkeln außerhalb des Blickfelds
  const auf = aufsichtFigure();
  const aufPos = new THREE.Vector3(-4.55, 0, 2.2);
  auf.position.copy(aufPos);
  auf.rotation.y = Math.atan2(2.0 - aufPos.x, 2.9 - aufPos.z); // Blick in den Saal, Gesicht leicht zur Kamera der Auflösung
  props.add(auf);
  const ch = chair();
  ch.position.set(-5.2, 0, 1.25);
  ch.rotation.y = 1.2;
  props.add(ch);
  props.add(at(contactShadow(0.45, 0.6), aufPos.x, 0.003, aufPos.z));
  const aufHead = new THREE.Vector3(aufPos.x, auf.userData.headY + 0.02, aufPos.z);

  // ---------- Licht für „Licht an“ ----------
  const revealLights = [];
  const addSpot = (pos, target, intensity, angle = 0.45, shadow = false) => {
    const s = new THREE.SpotLight(PALETTE.lightWarm, 0, 0, angle, 0.6, 1.4);
    s.position.copy(pos);
    s.target.position.copy(target);
    s.castShadow = shadow;
    if (shadow) {
      s.shadow.mapSize.set(1024, 1024);
      s.shadow.bias = -0.0004;
      s.shadow.normalBias = 0.02;
    }
    s.userData.max = intensity;
    scene.add(s, s.target);
    revealLights.push(s);
    return s;
  };
  addSpot(new THREE.Vector3(-1.2, 4.9, -3.0), new THREE.Vector3(-1.2, 2.0, -6), 70, 0.6, true);
  addSpot(new THREE.Vector3(2.2, 4.9, -1.0), new THREE.Vector3(2.25, 1.0, -2.4), 55, 0.42, false);
  addSpot(new THREE.Vector3(0.6, 4.9, 2.2), new THREE.Vector3(0.7, 0, 0.3), 55, 0.62, true);
  addSpot(new THREE.Vector3(-2.6, 4.9, 3.4), aufPos.clone().setY(1.2), 85, 0.36, true);
  const fill = new THREE.AmbientLight('#cfd6ea', 0);
  fill.userData.max = 1.5;
  scene.add(fill);

  // Blicklinien von der Aufsicht zu jeder Spur
  const lines = {};
  Object.entries(clues).forEach(([id, c]) => {
    const l = sightLine(aufHead, c.anchor);
    lines[id] = l;
    scene.add(l, l.userData.dot);
  });

  const dustPts = coneDust(reduced ? 260 : 900, reduced);
  scene.add(dustPts);

  let light = 0; // 0 dunkel → 1 hell
  return {
    scene,
    camera,
    hall,
    clues,
    aufsicht: { group: auf, anchor: aufHead.clone().add(new THREE.Vector3(0, 0.35, 0)) },
    lines,
    targets: [hall, props],
    setLight(k) {
      light = k;
      hemi.intensity = 0.3 + k * 1.6;
      hemi.color.set('#2a3a66').lerp(new THREE.Color('#e8e2d6'), k);
      moon.intensity = 0.35 * (1 - k * 0.6);
      scene.environmentIntensity = 0.05 + k * 0.7;
      scene.fog.density = 0.045 - k * 0.03;
      revealLights.forEach((s) => {
        s.intensity = s.userData.max * k;
        s.visible = k > 0.001;
      });
      fill.intensity = fill.userData.max * k;
      win.material.opacity = 0.55 * (1 - k * 0.5);
      moonPatch.material.opacity = 0.16 * (1 - k);
    },
    /** Blicklinie zu Spur id mit Fortschritt 0..1 */
    setLine(id, p) {
      const l = lines[id];
      if (!l) return;
      const e = THREE.MathUtils.clamp(p, 0, 1);
      l.scale.y = Math.max(0.0001, e * l.userData.len);
      l.material.opacity = e > 0 ? 0.9 : 0;
      l.userData.dot.material.opacity = e >= 1 ? 1 : 0;
    },
    updateDust(t, spot, on) {
      const u = dustPts.material.uniforms;
      u.uT.value = dustPts.userData.reduced ? 0 : t;
      u.uPos.value.copy(spot.position);
      u.uDir.value.subVectors(spot.target.position, spot.position).normalize();
      u.uCos.value = Math.cos(spot.angle * 1.05);
      u.uAmt.value = on * (1 - light);
    },
    setPx(px) {
      dustPts.material.uniforms.uPx.value = px;
    },
  };
}
