// S06 · Modelle: drei Prototyp-Ideen (Taschenlampe, Rätselkiste, Kuratier-Set) und die Exponate im Saal.
// Alles prozedural (Lathe, Tube, Canvas-Texturen), keine Bilddateien.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, plaster } from '../core/kit.js';

// ---------- Helfer ----------
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rng(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function shade(g) {
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
function mesh(geo, mat, pos, rot, scl) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scl) m.scale.set(...scl);
  return m;
}

export function materials() {
  return {
    ivory: new THREE.MeshPhysicalMaterial({ color: '#ece4d4', roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 0.6 }),
    brass: new THREE.MeshStandardMaterial({ color: '#d9c084', metalness: 1, roughness: 0.28, envMapIntensity: 1.1 }),
    brassDark: new THREE.MeshStandardMaterial({ color: '#a58d58', metalness: 1, roughness: 0.42, envMapIntensity: 0.9 }),
    navy: new THREE.MeshPhysicalMaterial({ color: '#243a78', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.8 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#1b2343', roughness: 0.72, envMapIntensity: 0.4 }),
    paper: new THREE.MeshStandardMaterial({ color: '#f3ede1', roughness: 0.9, envMapIntensity: 0.3 }),
    ink: new THREE.MeshStandardMaterial({ color: '#10172b', roughness: 0.55 }),
  };
}

// ---------- Idee A: Taschenlampe ----------
function lensTexture() {
  return canvasTex(256, 256, (g, w) => {
    const c = w / 2;
    const grd = g.createRadialGradient(c, c, 0, c, c, c);
    grd.addColorStop(0, '#fffdf2');
    grd.addColorStop(0.35, '#fff0bd');
    grd.addColorStop(1, '#c9b67e');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
    // Fresnel-Ringe
    for (let r = 14; r < c; r += 11) {
      g.strokeStyle = `rgba(120,100,50,${0.18 + (r / c) * 0.25})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
    }
  });
}

/** Taschenlampe entlang +Z (Kopf vorn). Gibt Group mit userData.lens (Material) und userData.head (Object3D) zurück. */
export function flashlight(M) {
  const g = new THREE.Group();
  const prof = [
    [0, 0], [0.026, 0], [0.04, 0.004], [0.045, 0.016], [0.045, 0.29], [0.049, 0.305],
    [0.07, 0.37], [0.077, 0.384], [0.077, 0.43], [0.072, 0.437], [0.064, 0.437],
  ];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 72);
  geo.translate(0, -0.22, 0);
  geo.rotateX(Math.PI / 2);
  g.add(mesh(geo, M.ivory));
  for (let i = 0; i < 9; i++) g.add(mesh(new THREE.TorusGeometry(0.0458, 0.0036, 8, 48), M.rubber, [0, 0, -0.17 + i * 0.021]));
  g.add(mesh(new THREE.TorusGeometry(0.0745, 0.0075, 14, 72), M.brass, [0, 0, 0.214]));
  g.add(mesh(new THREE.TorusGeometry(0.041, 0.005, 10, 48), M.brass, [0, 0, -0.205]));
  g.add(mesh(new THREE.TorusGeometry(0.047, 0.004, 10, 48), M.brass, [0, 0, 0.07]));
  g.add(mesh(new THREE.TorusGeometry(0.014, 0.0025, 8, 24), M.brass, [0, 0, -0.232], [0, Math.PI / 2, 0]));
  g.add(mesh(new RoundedBoxGeometry(0.02, 0.014, 0.045, 2, 0.005), M.brass, [0, 0.047, 0.03]));
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#fff6d8',
    map: lensTexture(),
    emissive: new THREE.Color(PALETTE.lightWarm),
    emissiveMap: null,
    emissiveIntensity: 0.12,
    roughness: 0.08,
    metalness: 0,
  });
  lensMat.emissiveMap = lensMat.map;
  g.add(mesh(new THREE.CircleGeometry(0.066, 48), lensMat, [0, 0, 0.2165]));
  const head = new THREE.Object3D();
  head.position.set(0, 0, 0.26);
  g.add(head);
  g.userData.lens = lensMat;
  g.userData.head = head;
  return shade(g);
}

/** Halter (Messing) + Klappkarte „Suchauftrag" mit Fragezeichen. Rückgabe { group, pivot, lamp } */
export function lampSet(M) {
  const group = new THREE.Group();
  // Halter: Fuß, Stange, Gabel
  group.add(mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.018, 48), M.brassDark, [0, 0.009, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 16), M.brass, [0, 0.09, 0]));
  group.add(mesh(new THREE.TorusGeometry(0.05, 0.006, 10, 32, Math.PI), M.brass, [0, 0.165, 0], [0, 0, Math.PI]));
  const pivot = new THREE.Group();
  pivot.position.set(0, 0.21, 0);
  const lamp = flashlight(M);
  lamp.scale.setScalar(1.35);
  pivot.add(lamp);
  group.add(pivot);
  // Klappkarte
  const tex = canvasTex(256, 192, (g, w, h) => {
    g.fillStyle = '#f3ede1';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(16,23,43,.18)';
    g.lineWidth = 3;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#18224a';
    g.font = 'italic 150px "Instrument Serif", Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', w / 2, h / 2 + 10);
  });
  const cardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide });
  const tent = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.PlaneGeometry(0.17, 0.125), cardMat);
    p.geometry.translate(0, -0.0625, 0);
    p.rotation.x = s * 0.42;
    if (s < 0) p.rotation.y = Math.PI;
    tent.add(p);
  }
  tent.position.set(0.21, 0.115, 0.16);
  tent.rotation.y = -0.5;
  group.add(tent);
  shade(group);
  return { group, pivot, lamp };
}

// ---------- Idee B: Rätselkiste ----------
function dialTexture() {
  return canvasTex(1024, 96, (g, w, h) => {
    g.fillStyle = '#ece4d4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#16213f';
    g.font = '600 70px "Inter Tight Variable", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 10; i++) {
      g.save();
      g.translate(((i + 0.5) / 10) * w, h / 2);
      g.rotate(Math.PI / 2);
      g.fillText(String(i), 0, 4);
      g.restore();
      g.fillRect((i / 10) * w - 1, 0, 2, h);
    }
  });
}

/** Lackierte Kiste mit Messingbeschlägen und 4-stelligem Zahlenschloss. */
export function chest(M) {
  const group = new THREE.Group();
  const W = 0.6;
  const H = 0.3;
  const D = 0.4;
  group.add(mesh(new RoundedBoxGeometry(W, H, D, 3, 0.018), M.navy, [0, H / 2, 0]));
  // Füße
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) group.add(mesh(new THREE.SphereGeometry(0.022, 16, 12), M.brass, [sx * (W / 2 - 0.04), 0.012, sz * (D / 2 - 0.04)]));
  group.children.forEach((c) => (c.position.y += 0.02));
  const y0 = 0.02;
  // Ecken + Bänder
  for (const sx of [-1, 1]) {
    group.add(mesh(new THREE.BoxGeometry(0.034, H + 0.004, D + 0.008), M.brass, [sx * (W / 2 - 0.09), y0 + H / 2, 0]));
    for (const sz of [-1, 1]) group.add(mesh(new RoundedBoxGeometry(0.05, 0.05, 0.05, 2, 0.008), M.brassDark, [sx * (W / 2 - 0.018), y0 + 0.03, sz * (D / 2 - 0.018)]));
  }
  // Schlossplatte + Rädchen
  group.add(mesh(new RoundedBoxGeometry(0.19, 0.12, 0.014, 2, 0.006), M.brass, [0, y0 + H * 0.52, D / 2 + 0.004]));
  const dialTex = dialTexture();
  const dialMat = new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.4 });
  const dials = [];
  for (let i = 0; i < 4; i++) {
    const geo = new THREE.CylinderGeometry(0.024, 0.024, 0.03, 40);
    geo.rotateZ(Math.PI / 2);
    const d = mesh(geo, [dialMat, M.brassDark, M.brassDark], [-0.054 + i * 0.036, y0 + H * 0.52, D / 2 + 0.018]);
    d.rotation.x = Math.random() * Math.PI * 2;
    dials.push(d);
    group.add(d);
  }
  // Deckel (Halbzylinder), Scharnier hinten oben
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, y0 + H, -D / 2);
  const lidGeo = new THREE.CylinderGeometry(D / 2, D / 2, W, 48, 1, false, 0, Math.PI);
  lidGeo.rotateZ(Math.PI / 2);
  lidGeo.scale(1, 0.62, 1);
  const lid = mesh(lidGeo, M.navy, [0, 0, D / 2]);
  lidPivot.add(lid);
  for (const sx of [-1, 1]) {
    const bg = new THREE.CylinderGeometry(D / 2 + 0.005, D / 2 + 0.005, 0.034, 48, 1, true, 0, Math.PI);
    bg.rotateZ(Math.PI / 2);
    bg.scale(1, 0.62, 1);
    lidPivot.add(mesh(bg, M.brass, [sx * (W / 2 - 0.09), 0, D / 2]));
  }
  // Überfall (Lasche) vorn
  const hasp = mesh(new RoundedBoxGeometry(0.05, 0.075, 0.01, 2, 0.004), M.brass, [0, -0.02, D + 0.008]);
  lidPivot.add(hasp);
  group.add(lidPivot);
  // Innenleben: Glühen + Papierrolle
  const glowTex = canvasTex(256, 192, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.6);
    grd.addColorStop(0, '#fff8d8');
    grd.addColorStop(0.45, '#ffe15a');
    grd.addColorStop(1, '#3a3010');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, toneMapped: false });
  const glow = mesh(new THREE.PlaneGeometry(W - 0.06, D - 0.06), glowMat, [0, y0 + H + 0.002, 0], [-Math.PI / 2, 0, 0]);
  group.add(glow);
  const scroll = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 24), M.paper, [0.02, y0 + H + 0.01, 0.02], [0, 0.4, Math.PI / 2]);
  scroll.visible = false;
  group.add(scroll);
  const light = new THREE.PointLight(PALETTE.light, 0, 2.2, 1.6);
  light.position.set(0, y0 + H + 0.2, 0.05);
  group.add(light);
  shade(group);
  glow.castShadow = false;
  return { group, lidPivot, hasp, dials, glowMat, light, scroll, lockPos: new THREE.Vector3(0, y0 + H * 0.52, D / 2 + 0.03) };
}

// ---------- Idee C: Kuratier-Set ----------
function scribbleTex(seed, { title = true, lines = 3 } = {}) {
  const r = rng(seed * 7919 + 13);
  return canvasTex(512, 352, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#1b2754';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const row = (y, x0, x1, amp, lw) => {
      g.lineWidth = lw;
      g.beginPath();
      let x = x0;
      let first = true;
      while (x < x1) {
        const word = 30 + r() * 80;
        const end = Math.min(x1, x + word);
        for (let t = x; t < end; t += 2) {
          const k = t * (0.34 + r() * 0.02);
          const px = t + Math.sin(k) * 5;
          const py = y - Math.abs(Math.cos(k)) * amp * (0.6 + 0.4 * Math.sin(t * 0.05 + seed));
          if (first) {
            g.moveTo(px, py);
            first = false;
          } else g.lineTo(px, py);
        }
        g.stroke();
        g.beginPath();
        first = true;
        x = end + 14 + r() * 10;
      }
    };
    let y = 92;
    if (title) {
      row(y, 40, 300 + r() * 120, 26, 7);
      y += 70;
    }
    for (let i = 0; i < lines; i++) {
      row(y, 40, w - 50 - r() * 160, 15, 4.2);
      y += 52;
    }
    // Kringel/Pfeil als persönliche Note
    g.lineWidth = 4.5;
    g.beginPath();
    const cx = w - 90;
    const cy = 86;
    if (seed % 2) {
      for (let a = 0; a <= Math.PI * 2.1; a += 0.1) g.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 26);
    } else {
      g.moveTo(cx - 40, cy + 26);
      g.quadraticCurveTo(cx, cy - 34, cx + 36, cy + 6);
      g.moveTo(cx + 36, cy + 6);
      g.lineTo(cx + 16, cy + 6);
      g.moveTo(cx + 36, cy + 6);
      g.lineTo(cx + 30, cy - 14);
    }
    g.stroke();
  });
}

function blankCardTex() {
  return canvasTex(512, 352, (g, w, h) => {
    g.fillStyle = '#f3ede1';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(27,39,84,.16)';
    g.lineWidth = 2;
    g.setLineDash([6, 8]);
    for (let y = 120; y < h - 30; y += 52) {
      g.beginPath();
      g.moveTo(40, y);
      g.lineTo(w - 40, y);
      g.stroke();
    }
  });
}

/** Handbeschriftetes Etikett: Karte + Schriftebene (enthüllbar) + Nadel. userData.reveal(0..1) */
export function handCard(M, seed, size = [0.4, 0.275]) {
  const g = new THREE.Group();
  const [w, h] = size;
  const cardMat = new THREE.MeshStandardMaterial({ map: blankCardTex(), roughness: 0.9 });
  const card = mesh(new RoundedBoxGeometry(w, h, 0.006, 2, 0.003), [M.paper, M.paper, M.paper, M.paper, cardMat, M.paper]);
  card.castShadow = true;
  g.add(card);
  const tex = scribbleTex(seed);
  const inkMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: true, color: '#9aa6d6' });
  const ink = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), inkMat);
  ink.position.z = 0.0035;
  g.add(ink);
  const pin = mesh(new THREE.SphereGeometry(0.016, 16, 12), new THREE.MeshStandardMaterial({ color: PALETTE.light, roughness: 0.3, emissive: PALETTE.light, emissiveIntensity: 0.15 }), [0, h / 2 - 0.03, 0.01]);
  g.add(pin);
  g.userData.reveal = (k) => {
    k = THREE.MathUtils.clamp(k, 0, 1);
    ink.visible = k > 0.001;
    ink.scale.set(Math.max(0.001, w * k), h, 1);
    ink.position.x = -w / 2 + (w * k) / 2;
    tex.repeat.set(k, 1);
    tex.offset.set(0, 0);
  };
  g.userData.reveal(0);
  return g;
}

/** Stapel leerer Karten, Pult mit Karte, gelber Bleistift. Rückgabe { group, stackTop (Object3D) } */
export function curatorSet(M) {
  const group = new THREE.Group();
  const r = rng(5);
  const blank = new THREE.MeshStandardMaterial({ map: blankCardTex(), roughness: 0.92 });
  const cardMats = [M.paper, M.paper, M.paper, M.paper, blank, M.paper];
  for (let i = 0; i < 7; i++) {
    const c = mesh(new RoundedBoxGeometry(0.3, 0.2, 0.006, 2, 0.003), cardMats, [-0.12 + (r() - 0.5) * 0.02, 0.004 + i * 0.0072, 0.06 + (r() - 0.5) * 0.02], [-Math.PI / 2, 0, (r() - 0.5) * 0.25]);
    group.add(c);
  }
  const stackTop = new THREE.Object3D();
  stackTop.position.set(-0.12, 0.06, 0.06);
  group.add(stackTop);
  // Pult (Messingdraht) mit Karte
  const desk = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.2, 10);
  for (const sx of [-1, 1]) {
    desk.add(mesh(legGeo, M.brass, [sx * 0.12, 0.1, -0.02], [0.35, 0, 0]));
    desk.add(mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.008, 20), M.brassDark, [sx * 0.12, 0.004, 0.015]));
  }
  const plate = new THREE.Group();
  plate.position.set(0, 0.19, -0.05);
  plate.rotation.x = -0.75;
  plate.add(mesh(new RoundedBoxGeometry(0.34, 0.24, 0.008, 2, 0.003), M.brass));
  const deskCard = mesh(new RoundedBoxGeometry(0.31, 0.21, 0.005, 2, 0.002), cardMats, [0, 0, 0.0065]);
  plate.add(deskCard);
  plate.add(mesh(new THREE.BoxGeometry(0.34, 0.016, 0.02), M.brass, [0, -0.12, 0.012]));
  desk.add(plate);
  desk.position.set(0.12, 0, -0.08);
  desk.rotation.y = -0.25;
  group.add(desk);
  // Bleistift (sechskantig, lichtgelb)
  const pencil = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f2d24a', roughness: 0.38 });
  pencil.add(mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.22, 6), bodyMat, [0, 0, 0]));
  pencil.add(mesh(new THREE.ConeGeometry(0.0095, 0.03, 6), new THREE.MeshStandardMaterial({ color: '#e6d3ad', roughness: 0.8 }), [0, 0.125, 0]));
  pencil.add(mesh(new THREE.ConeGeometry(0.0034, 0.011, 12), M.ink, [0, 0.1365, 0]));
  pencil.add(mesh(new THREE.CylinderGeometry(0.0102, 0.0102, 0.02, 16), M.brass, [0, -0.12, 0]));
  pencil.add(mesh(new THREE.CylinderGeometry(0.0098, 0.0098, 0.018, 16), M.ivory, [0, -0.138, 0]));
  // liegt auf dem Stapel, schräg
  pencil.position.set(-0.1, 0.07, 0.08);
  pencil.rotation.set(0, 0.7, Math.PI / 2, 'YXZ');
  group.add(pencil);
  shade(group);
  return { group, stackTop };
}

// ---------- Exponate ----------
function amphoraTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#121a31';
    g.fillRect(0, 0, w, h);
    const band = (v0, v1, fn) => {
      const y0 = (1 - v1) * h;
      const y1 = (1 - v0) * h;
      fn(y0, y1);
    };
    g.strokeStyle = '#d8ccb2';
    g.fillStyle = '#d8ccb2';
    // Mäander auf dem Bauch
    band(0.44, 0.56, (y0, y1) => {
      g.fillRect(0, y0, w, 5);
      g.fillRect(0, y1 - 5, w, 5);
      const s = (y1 - y0 - 20) / 4;
      g.lineWidth = 6;
      for (let x = 0; x < w; x += s * 5) {
        g.beginPath();
        const yb = y1 - 12;
        g.moveTo(x, yb);
        g.lineTo(x + s * 4, yb);
        g.lineTo(x + s * 4, yb - s * 3.2);
        g.lineTo(x + s, yb - s * 3.2);
        g.lineTo(x + s, yb - s * 1.2);
        g.lineTo(x + s * 2.6, yb - s * 1.2);
        g.lineTo(x + s * 2.6, yb - s * 2.2);
        g.stroke();
      }
    });
    // Punktreihe + feine Linien
    band(0.62, 0.66, (y0, y1) => {
      for (let x = 10; x < w; x += 28) {
        g.beginPath();
        g.arc(x, (y0 + y1) / 2, 5, 0, Math.PI * 2);
        g.fill();
      }
    });
    band(0.3, 0.31, (y0) => g.fillRect(0, y0, w, 4));
    band(0.74, 0.75, (y0) => g.fillRect(0, y0, w, 3));
    band(0.17, 0.18, (y0) => g.fillRect(0, y0, w, 3));
  });
}

export function amphora(M) {
  const g = new THREE.Group();
  const prof = [
    [0.0, 0.0], [0.1, 0.0], [0.108, 0.018], [0.075, 0.05], [0.062, 0.09], [0.1, 0.15], [0.16, 0.24],
    [0.205, 0.34], [0.218, 0.43], [0.2, 0.53], [0.15, 0.62], [0.085, 0.69], [0.066, 0.74], [0.064, 0.83],
    [0.09, 0.865], [0.094, 0.885], [0.07, 0.885], [0.06, 0.87],
  ];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 80);
  const mat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: amphoraTex(), roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.18, envMapIntensity: 0.7 });
  g.add(mesh(geo, mat));
  for (const sx of [-1, 1]) {
    const hnd = mesh(new THREE.TorusGeometry(0.075, 0.013, 10, 32, Math.PI * 1.1), mat, [sx * 0.12, 0.72, 0], [0, 0, sx > 0 ? -0.35 : Math.PI + 0.35]);
    g.add(hnd);
  }
  return shade(g);
}

export function ammonite() {
  const g = new THREE.Group();
  const N = 260;
  const S = 28;
  const turns = 3.3;
  const a = 0.012;
  const b = Math.log(1 / a * 0.21) / (turns * Math.PI * 2);
  const pos = [];
  const idx = [];
  const center = (th) => {
    const r = a * Math.exp(b * th);
    return new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * r, 0);
  };
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * turns * Math.PI * 2;
    const c = center(th);
    const r = a * Math.exp(b * th);
    const n = c.clone().normalize();
    const rib = 1 + 0.07 * Math.pow(Math.max(0, Math.sin(th * 7)), 3);
    const tube = r * 0.46 * rib;
    for (let j = 0; j <= S; j++) {
      const ph = (j / S) * Math.PI * 2;
      const p = c.clone().addScaledVector(n, Math.cos(ph) * tube * 0.95).add(new THREE.Vector3(0, 0, Math.sin(ph) * tube * 0.8));
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < S; j++) {
      const A = i * (S + 1) + j;
      const B = A + S + 1;
      idx.push(A, B, A + 1, B, B + 1, A + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const shell = mesh(geo, plaster({ tone: 0.35, roughness: 0.6 }));
  shell.rotation.z = 0.4;
  shell.position.y = 0.25;
  g.add(shell);
  g.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 10), new THREE.MeshStandardMaterial({ color: '#b9a46e', metalness: 1, roughness: 0.35 }), [0, 0.035, 0]));
  g.add(mesh(new RoundedBoxGeometry(0.22, 0.03, 0.12, 2, 0.008), new THREE.MeshStandardMaterial({ color: '#0d1326', roughness: 0.4 }), [0, 0.015, 0]));
  return shade(g);
}

export function armillary(M) {
  const g = new THREE.Group();
  const R = 0.26;
  const sphere = new THREE.Group();
  sphere.position.y = 0.36;
  const ring = (r, t, rot) => sphere.add(mesh(new THREE.TorusGeometry(r, t, 10, 96), M.brass, [0, 0, 0], rot));
  ring(R, 0.009, [0, 0, 0]);
  ring(R, 0.009, [0, Math.PI / 2, 0]);
  ring(R * 0.985, 0.007, [Math.PI / 2, 0, 0]);
  ring(R * 0.97, 0.012, [Math.PI / 2 + 0.41, 0, 0]);
  ring(R * 0.7, 0.005, [Math.PI / 2, 0, 0]);
  sphere.add(mesh(new THREE.SphereGeometry(0.06, 32, 24), M.ivory));
  sphere.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, R * 2.4, 8), M.brass));
  sphere.rotation.z = 0.41;
  g.add(sphere);
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.12, 16), M.brassDark, [0, 0.06, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.025, 48), M.brassDark, [0, 0.0125, 0]));
  g.userData.sphere = sphere;
  return shade(g);
}

function paintingTex() {
  return canvasTex(1024, 704, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1430');
    sky.addColorStop(0.6, '#24345e');
    sky.addColorStop(1, '#3a4670');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const r = rng(11);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(244,239,230,${0.2 + r() * 0.6})`;
      g.fillRect(r() * w, r() * h * 0.5, 2, 2);
    }
    // Mond
    const mx = w * 0.7;
    const my = h * 0.27;
    const halo = g.createRadialGradient(mx, my, 10, mx, my, 220);
    halo.addColorStop(0, 'rgba(255,240,200,.55)');
    halo.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f1e6c8';
    g.beginPath();
    g.arc(mx, my, 54, 0, Math.PI * 2);
    g.fill();
    // Hügel-Schichten
    const hills = ['#1b2648', '#131c38', '#0c1328'];
    hills.forEach((c, k) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, h);
      const base = h * (0.55 + k * 0.13);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, base - Math.sin(x * 0.006 + k * 2) * 40 - Math.sin(x * 0.017 + k) * 16);
      g.lineTo(w, h);
      g.fill();
    });
    // Pinselspuren
    for (let i = 0; i < 1400; i++) {
      g.strokeStyle = `rgba(255,255,255,${r() * 0.035})`;
      g.lineWidth = 1 + r() * 3;
      const x = r() * w;
      const y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 8 + r() * 14, y + (r() - 0.5) * 4);
      g.stroke();
    }
  });
}

export function painting(M, w = 1.5, h = 1.03) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: paintingTex(), roughness: 0.75 }), [0, 0, 0.02]));
  const fw = 0.08;
  const frameMat = new THREE.MeshStandardMaterial({ color: '#141c33', roughness: 0.45, metalness: 0.2 });
  const parts = [
    [w + fw * 2, fw, 0, h / 2 + fw / 2],
    [w + fw * 2, fw, 0, -h / 2 - fw / 2],
    [fw, h, -w / 2 - fw / 2, 0],
    [fw, h, w / 2 + fw / 2, 0],
  ];
  parts.forEach(([pw, ph, x, y]) => g.add(mesh(new RoundedBoxGeometry(pw, ph, 0.07, 2, 0.012), frameMat, [x, y, 0.035])));
  const lip = [
    [w, 0.012, 0, h / 2],
    [w, 0.012, 0, -h / 2],
    [0.012, h, -w / 2, 0],
    [0.012, h, w / 2, 0],
  ];
  lip.forEach(([pw, ph, x, y]) => g.add(mesh(new THREE.BoxGeometry(pw, ph, 0.02), M.brass, [x, y, 0.035])));
  return shade(g);
}

/** Offizielles Museumsschild: dunkle Platte mit angedeuteten Zeilen (keine echten Wörter). */
export function placard() {
  const tex = canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#1a2340';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(216,206,186,.85)';
    g.fillRect(22, 26, 120, 12);
    g.fillStyle = 'rgba(216,206,186,.45)';
    [62, 84, 106, 128].forEach((y, i) => g.fillRect(22, y, w - 44 - (i === 3 ? 90 : i * 14), 6));
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.1, transparent: true });
  const m = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.15, 0.012, 2, 0.004), mat);
  m.castShadow = true;
  m.userData.mat = mat;
  return m;
}

/** Leuchtende Ziffer als Sprite (Code-Hinweis in einem Exponat). */
export function digitSprite(d, size = 0.32) {
  const tex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'italic 210px "Instrument Serif", Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,225,90,.9)';
    g.shadowBlur = 28;
    g.fillStyle = PALETTE.light;
    g.fillText(String(d), w / 2, h / 2 + 12);
    g.shadowBlur = 0;
    g.fillStyle = '#fff6c9';
    g.fillText(String(d), w / 2, h / 2 + 12);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  s.renderOrder = 12;
  return s;
}
