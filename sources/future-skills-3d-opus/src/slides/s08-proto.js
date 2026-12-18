// S08 · Prototyp-Modelle (prozedural): Taschenlampen-Tour, Rätselkiste, Klasse schreibt Schilder.
// Gemeinsame Basis: steht bei y=0 auf der Deckplatte, Höhe ≈ 0.5, Front +Z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, plaster } from '../core/kit.js';

const brass = () => new THREE.MeshStandardMaterial({ color: '#cdb873', metalness: 0.85, roughness: 0.32 });
const enamel = () => new THREE.MeshStandardMaterial({ color: '#25304f', metalness: 0.35, roughness: 0.38 });

function mesh(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function canvasTex(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// deterministischer Zufall, damit Kritzeleien stabil bleiben
function rnd(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function lampe() {
  const g = new THREE.Group();
  const stone = plaster({ tone: 0.1, roughness: 0.7 });
  // runder Halter
  g.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 48), stone, [-0.06, 0.03, 0]));
  const lamp = new THREE.Group();
  lamp.position.set(-0.06, 0.05, 0);
  lamp.rotation.set(0.12, 0, -0.32);
  g.add(lamp);
  const body = enamel();
  lamp.add(mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.34, 40), body, [0, 0.17, 0]));
  const ivory = plaster({ tone: 0.04, roughness: 0.5 });
  for (let i = 0; i < 4; i++) lamp.add(mesh(new THREE.TorusGeometry(0.052, 0.006, 10, 40), ivory, [0, 0.05 + i * 0.035, 0], [Math.PI / 2, 0, 0]));
  const b = brass();
  lamp.add(mesh(new THREE.CylinderGeometry(0.088, 0.054, 0.12, 48), b, [0, 0.4, 0]));
  lamp.add(mesh(new THREE.TorusGeometry(0.086, 0.008, 12, 48), b, [0, 0.46, 0], [Math.PI / 2, 0, 0]));
  const lens = mesh(
    new THREE.CircleGeometry(0.08, 48),
    new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: new THREE.Color(PALETTE.lightWarm), emissiveIntensity: 1.4, roughness: 0.15 }),
    [0, 0.461, 0],
    [-Math.PI / 2, 0, 0],
  );
  lamp.add(lens);
  lamp.add(mesh(new RoundedBoxGeometry(0.03, 0.05, 0.022, 2, 0.006), b, [0, 0.26, 0.05]));
  // Tourkarte: kleines Zelt mit gepunktetem Weg
  const map = canvasTex(512, 384, (c, w, h) => {
    c.fillStyle = '#efe7d6';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(30,38,62,0.75)';
    c.lineWidth = 9;
    c.setLineDash([2, 22]);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(60, h - 70);
    c.bezierCurveTo(160, h - 220, 260, 60, 330, 170);
    c.bezierCurveTo(380, 250, 420, 120, 450, 80);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = '#e2c54a';
    c.beginPath();
    c.arc(450, 80, 22, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(30,38,62,0.35)';
    c.lineWidth = 4;
    c.strokeRect(14, 14, w - 28, h - 28);
  });
  const card = new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
  const tent = new THREE.Group();
  tent.position.set(0.24, 0, 0.08);
  tent.rotation.y = -0.5;
  const a = mesh(new THREE.PlaneGeometry(0.22, 0.17), card, [0, 0.078, 0.03], [-0.36, 0, 0]);
  const back = mesh(new THREE.PlaneGeometry(0.22, 0.17), new THREE.MeshStandardMaterial({ color: '#e2d8c4', roughness: 0.9, side: THREE.DoubleSide }), [0, 0.078, -0.03], [0.36, 0, 0]);
  tent.add(a, back);
  g.add(tent);
  return g;
}

function raetsel() {
  const g = new THREE.Group();
  const wood = plaster({ color: '#d9c9a8', tone: 0.15, roughness: 0.65 });
  const b = brass();
  const W = 0.46;
  const Hb = 0.22;
  const D = 0.3;
  g.add(mesh(new RoundedBoxGeometry(W, Hb, D, 3, 0.02), wood, [0, Hb / 2, 0]));
  for (const x of [-0.15, 0.15]) g.add(mesh(new THREE.BoxGeometry(0.03, Hb + 0.004, D + 0.008), b, [x, Hb / 2, 0]));
  g.add(mesh(new RoundedBoxGeometry(0.07, 0.08, 0.012, 2, 0.006), b, [0, Hb * 0.62, D / 2 + 0.004]));
  g.add(mesh(new THREE.CircleGeometry(0.011, 20), new THREE.MeshBasicMaterial({ color: '#0b0f1a' }), [0, Hb * 0.66, D / 2 + 0.011]));
  // gewölbter Deckel, angehoben
  const lidGeo = new THREE.CylinderGeometry(D / 2, D / 2, W, 40, 1, false, 0, Math.PI);
  lidGeo.rotateZ(Math.PI / 2);
  const hinge = new THREE.Group();
  hinge.position.set(0, Hb, -D / 2);
  hinge.rotation.x = -0.62;
  g.add(hinge);
  const lid = mesh(lidGeo, wood, [0, 0, D / 2]);
  lid.scale.set(1, 0.55, 1);
  hinge.add(lid);
  for (const x of [-0.15, 0.15]) {
    const band = mesh(new THREE.CylinderGeometry(D / 2 + 0.004, D / 2 + 0.004, 0.03, 40, 1, true, 0, Math.PI), b, [x, 0, D / 2]);
    band.geometry.rotateZ(Math.PI / 2);
    band.scale.set(1, 0.55, 1);
    hinge.add(band);
  }
  // leuchtendes Fragezeichen über der Öffnung
  const q = canvasTex(256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = "italic 400 220px 'Instrument Serif', Georgia, serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffe7a3';
    c.shadowColor = 'rgba(255,225,90,0.9)';
    c.shadowBlur = 24;
    c.fillText('?', w / 2, h / 2 + 10);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: q, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.scale.setScalar(0.2);
  sp.position.set(0, Hb + 0.13, 0.02);
  g.add(sp);
  g.rotation.y = 0.35;
  return g;
}

function kurator() {
  const g = new THREE.Group();
  const stone = plaster({ tone: 0.08, roughness: 0.7 });
  g.add(mesh(new RoundedBoxGeometry(0.4, 0.05, 0.22, 2, 0.01), stone, [0, 0.025, 0]));
  // schräges Pult mit handgeschriebenem Schild (Kritzel, keine Wörter)
  const r = rnd(42);
  const tex = canvasTex(640, 448, (c, w, h) => {
    c.fillStyle = '#f2ead9';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(20,28,48,0.82)';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Titelzeile dicker
    const scrib = (x0, y, len, amp, lw) => {
      c.lineWidth = lw;
      c.beginPath();
      c.moveTo(x0, y);
      let x = x0;
      while (x < x0 + len) {
        const step = 10 + r() * 14;
        x += step;
        c.lineTo(x, y + (r() - 0.5) * amp * 2 - (r() > 0.85 ? amp * 1.6 : 0));
        if (r() > 0.9) {
          c.stroke();
          x += 14;
          c.beginPath();
          c.moveTo(x, y);
        }
      }
      c.stroke();
    };
    scrib(46, 78, 330, 10, 9);
    for (let i = 0; i < 6; i++) scrib(46, 160 + i * 44, 460 + r() * 80 - (i === 5 ? 220 : 0), 6, 4.5);
    // kleiner gezeichneter Pfeil
    c.strokeStyle = 'rgba(226,197,74,1)';
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(500, 96);
    c.lineTo(580, 50);
    c.moveTo(548, 46);
    c.lineTo(582, 48);
    c.lineTo(572, 82);
    c.stroke();
  });
  const board = new THREE.Group();
  board.position.set(0, 0.05, -0.02);
  board.rotation.x = -0.75;
  g.add(board);
  board.add(mesh(new RoundedBoxGeometry(0.38, 0.27, 0.02, 2, 0.006), stone, [0, 0.135, 0]));
  board.add(mesh(new THREE.PlaneGeometry(0.34, 0.235), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), [0, 0.135, 0.0105]));
  // Stütze
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.16, 0.02), stone, [0, 0.11, -0.1], [0.55, 0, 0]));
  // gelber Bleistift
  const pencil = new THREE.Group();
  pencil.position.set(0.08, 0.062, 0.1);
  pencil.rotation.set(0, 0.5, Math.PI / 2);
  pencil.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 6), new THREE.MeshStandardMaterial({ color: '#e9cf55', roughness: 0.45 }), [0, 0, 0]));
  pencil.add(mesh(new THREE.ConeGeometry(0.011, 0.035, 6), new THREE.MeshStandardMaterial({ color: '#e6d1a5', roughness: 0.8 }), [0, 0.127, 0]));
  pencil.add(mesh(new THREE.ConeGeometry(0.0035, 0.01, 6), new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.6 }), [0, 0.142, 0]));
  g.add(pencil);
  // zweites, leeres Kärtchen (die nächste Klasse)
  g.add(mesh(new THREE.PlaneGeometry(0.16, 0.11), new THREE.MeshStandardMaterial({ color: '#efe6d3', roughness: 0.9, side: THREE.DoubleSide }), [-0.26, 0.052, 0.05], [-1.2, 0.25, 0]));
  g.rotation.y = -0.18;
  return g;
}

export function buildPrototype(key) {
  const g = key === 'raetsel' ? raetsel() : key === 'kurator' ? kurator() : lampe();
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.scale.setScalar(1.3);
  return wrap;
}

/** Kleine Messing-Medaille ↻ = „nachgebessert“ (Rückbezug auf den Test). */
export function fixMedal() {
  const tex = canvasTex(256, 256, (c, w, h) => {
    const grd = c.createRadialGradient(w * 0.4, h * 0.35, 10, w / 2, h / 2, w / 2);
    grd.addColorStop(0, '#f0dc98');
    grd.addColorStop(1, '#a88e45');
    c.fillStyle = grd;
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(40,32,12,0.85)';
    c.lineWidth = 16;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(w / 2, h / 2, 64, -Math.PI * 0.35, Math.PI * 1.35);
    c.stroke();
    // Pfeilspitze
    const a = -Math.PI * 0.35;
    const px = w / 2 + Math.cos(a) * 64;
    const py = h / 2 + Math.sin(a) * 64;
    c.fillStyle = 'rgba(40,32,12,0.85)';
    c.beginPath();
    c.moveTo(px + 26, py - 4);
    c.lineTo(px - 14, py - 26);
    c.lineTo(px - 4, py + 20);
    c.closePath();
    c.fill();
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.034, 40), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.35, transparent: true }));
  return m;
}
