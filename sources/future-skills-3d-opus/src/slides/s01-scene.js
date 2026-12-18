// S01 · Szenenbau: nächtlicher Museumssaal (alles prozedural, keine Bilddateien).
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { bust, pedestal, plaster } from '../core/kit.js';

// ---------- kleine Helfer ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}
const shadowy = (o, cast = true, receive = true) => {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
  return o;
};

// ---------- Texturen ----------
function stoneFloorTex() {
  // große, polierte Steinplatten, blau-schwarz, feine Fugen + Wolken
  return canvasTex(
    1024,
    1024,
    (g, w, h) => {
      const r = rng(7);
      g.fillStyle = '#0d1220';
      g.fillRect(0, 0, w, h);
      // Wolkige Maserung
      for (let i = 0; i < 900; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = 20 + r() * 120;
        const a = 0.015 + r() * 0.03;
        const grd = g.createRadialGradient(x, y, 0, x, y, rad);
        const light = r() > 0.5;
        grd.addColorStop(0, light ? `rgba(70,84,118,${a})` : `rgba(0,0,0,${a * 1.4})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      // feine Adern
      g.lineWidth = 1;
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(150,160,190,${0.03 + r() * 0.05})`;
        g.beginPath();
        let x = r() * w;
        let y = r() * h;
        g.moveTo(x, y);
        for (let k = 0; k < 14; k++) {
          x += (r() - 0.3) * 60;
          y += (r() - 0.5) * 40;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      // Fugen (2 × 2 Platten pro Kachel)
      g.strokeStyle = 'rgba(0,0,0,0.75)';
      g.lineWidth = 3;
      for (let k = 0; k <= 2; k++) {
        g.beginPath();
        g.moveTo((k * w) / 2, 0);
        g.lineTo((k * w) / 2, h);
        g.moveTo(0, (k * h) / 2);
        g.lineTo(w, (k * h) / 2);
        g.stroke();
      }
      g.strokeStyle = 'rgba(120,135,170,0.08)';
      g.lineWidth = 1;
      for (let k = 0; k <= 2; k++) {
        g.beginPath();
        g.moveTo((k * w) / 2 + 2, 0);
        g.lineTo((k * w) / 2 + 2, h);
        g.moveTo(0, (k * h) / 2 + 2);
        g.lineTo(w, (k * h) / 2 + 2);
        g.stroke();
      }
    },
    { repeat: [6, 6] },
  );
}
function floorAlphaTex() {
  // ungleichmäßiger Glanz: wo heller, spiegelt der Boden weniger
  return canvasTex(
    512,
    512,
    (g, w, h) => {
      const r = rng(11);
      g.fillStyle = 'rgb(205,205,205)';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = 30 + r() * 110;
        const grd = g.createRadialGradient(x, y, 0, x, y, rad);
        const v = r() > 0.5 ? 255 : 150;
        grd.addColorStop(0, `rgba(${v},${v},${v},0.25)`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    },
    { srgb: false, repeat: [3, 3] },
  );
}
function wallTex() {
  return canvasTex(
    512,
    512,
    (g, w, h) => {
      const r = rng(3);
      g.fillStyle = '#1a2033';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = 4 + r() * 40;
        g.fillStyle = r() > 0.5 ? `rgba(60,70,98,${0.03 + r() * 0.04})` : `rgba(5,8,16,${0.04 + r() * 0.05})`;
        g.beginPath();
        g.arc(x, y, rad, 0, Math.PI * 2);
        g.fill();
      }
    },
    { repeat: [4, 2] },
  );
}
function windowTex() {
  // Rundbogenfenster mit Sprossen (weiß = Licht)
  return canvasTex(
    256,
    512,
    (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      const pad = 18;
      const top = w / 2;
      g.save();
      g.beginPath();
      g.moveTo(pad, h - pad);
      g.lineTo(pad, top);
      g.arc(w / 2, top, w / 2 - pad, Math.PI, 0);
      g.lineTo(w - pad, h - pad);
      g.closePath();
      g.clip();
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(1, '#c9d3ea');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#000';
      const bar = 9;
      g.fillRect(w / 2 - bar / 2, 0, bar, h);
      for (let y = top + 10; y < h; y += 88) g.fillRect(0, y, w, bar);
      g.restore();
    },
    { srgb: false },
  );
}
function paintingTex() {
  // „Nocturne“: Küste bei Mondlicht, dunkel, pastos
  return canvasTex(512, 384, (g, w, h) => {
    const r = rng(21);
    const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#0c1428');
    sky.addColorStop(0.7, '#2a3656');
    sky.addColorStop(1, '#6d7690');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // Mond + Hof
    const mx = w * 0.68;
    const my = h * 0.24;
    const halo = g.createRadialGradient(mx, my, 4, mx, my, 120);
    halo.addColorStop(0, 'rgba(240,236,220,0.55)');
    halo.addColorStop(1, 'rgba(240,236,220,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#efe9d8';
    g.beginPath();
    g.arc(mx, my, 15, 0, Math.PI * 2);
    g.fill();
    // Meer
    const sea = g.createLinearGradient(0, h * 0.6, 0, h);
    sea.addColorStop(0, '#2b3550');
    sea.addColorStop(1, '#0a0f1c');
    g.fillStyle = sea;
    g.fillRect(0, h * 0.6, w, h * 0.4);
    // Mondbahn
    for (let i = 0; i < 70; i++) {
      const y = h * 0.62 + r() * h * 0.34;
      const len = 6 + r() * 34 * (1 - (y - h * 0.6) / (h * 0.5));
      g.fillStyle = `rgba(230,226,205,${0.25 + r() * 0.4})`;
      g.fillRect(mx - len / 2 + (r() - 0.5) * 40 * ((y - h * 0.6) / h + 0.3), y, len, 2);
    }
    // Klippe links
    g.fillStyle = '#070a12';
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, h * 0.42);
    g.bezierCurveTo(w * 0.12, h * 0.38, w * 0.2, h * 0.5, w * 0.3, h * 0.64);
    g.lineTo(w * 0.38, h);
    g.fill();
    // kleine Figur mit Laterne auf der Klippe
    g.fillStyle = '#070a12';
    g.fillRect(w * 0.205, h * 0.43, 5, 18);
    g.beginPath();
    g.arc(w * 0.205 + 2.5, h * 0.425, 3.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,225,90,0.9)';
    g.beginPath();
    g.arc(w * 0.205 + 9, h * 0.46, 2.2, 0, Math.PI * 2);
    g.fill();
    // Pinselstruktur
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.02 + r() * 0.03})`;
      g.fillRect(r() * w, r() * h, 2 + r() * 8, 1 + r() * 2);
    }
  });
}
function bandTex() {
  // Mäanderband für die schwarze Amphore
  return canvasTex(
    1024,
    256,
    (g, w, h) => {
      g.fillStyle = '#10131b';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d8cdb6';
      g.fillRect(0, 96, w, 4);
      g.fillRect(0, 156, w, 4);
      g.strokeStyle = '#d8cdb6';
      g.lineWidth = 4;
      const s = 32;
      for (let x = 0; x < w; x += s) {
        g.beginPath();
        g.moveTo(x, 150);
        g.lineTo(x, 108);
        g.lineTo(x + s * 0.75, 108);
        g.lineTo(x + s * 0.75, 140);
        g.lineTo(x + s * 0.3, 140);
        g.lineTo(x + s * 0.3, 122);
        g.stroke();
      }
      // Punktreihe am Hals
      for (let x = 8; x < w; x += 22) {
        g.beginPath();
        g.arc(x, 40, 3, 0, Math.PI * 2);
        g.fill();
      }
    },
    { repeat: [1, 1] },
  );
}

// ---------- Exponate ----------
function amphora(mat) {
  const pts = [
    [0.0, 0.0],
    [0.11, 0.0],
    [0.12, 0.03],
    [0.07, 0.06],
    [0.08, 0.12],
    [0.2, 0.32],
    [0.25, 0.5],
    [0.23, 0.66],
    [0.15, 0.8],
    [0.09, 0.88],
    [0.085, 1.0],
    [0.12, 1.04],
    [0.12, 1.07],
    [0.08, 1.07],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), mat);
  g.add(body);
  const handleCurve = (s) =>
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.09 * s, 0.98, 0),
      new THREE.Vector3(0.2 * s, 1.02, 0),
      new THREE.Vector3(0.24 * s, 0.9, 0),
      new THREE.Vector3(0.2 * s, 0.72, 0),
    ]);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TubeGeometry(handleCurve(s), 24, 0.018, 10), mat);
    g.add(h);
  }
  return g;
}
function flutedColumn(mat, h = 2.4, r = 0.34) {
  const shape = new THREE.Shape();
  const flutes = 20;
  const N = flutes * 8;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const f = Math.abs(Math.sin((a * flutes) / 2));
    const rr = r - 0.022 * Math.pow(1 - f, 0.6) * (f < 0.98 ? 1 : 0);
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1, steps: 1 });
  geo.rotateX(-Math.PI / 2);
  // Bruchkante oben: Vertices oben unregelmäßig absenken
  const p = geo.attributes.position;
  const rr = rng(5);
  const noise = [];
  for (let i = 0; i < 24; i++) noise.push(rr());
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > h - 0.001) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = ((a / (Math.PI * 2) + 1) % 1) * 24;
      const i0 = Math.floor(k) % 24;
      const i1 = (i0 + 1) % 24;
      const t = k - Math.floor(k);
      const n = noise[i0] * (1 - t) + noise[i1] * t;
      p.setY(i, h - 0.05 - n * 0.42 - Math.max(0, Math.cos(a - 0.6)) * 0.28);
    }
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(geo, mat);
  shaft.position.y = 0.26;
  g.add(shaft);
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(r * 2.6, 0.14, r * 2.6), mat);
  base1.position.y = 0.07;
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.22, 0.12, 48), mat);
  base2.position.y = 0.2;
  g.add(base1, base2);
  return g;
}
function stanchion(metal) {
  const pts = [
    [0, 0],
    [0.16, 0],
    [0.16, 0.02],
    [0.12, 0.05],
    [0.03, 0.07],
    [0.022, 0.1],
    [0.022, 0.88],
    [0.035, 0.9],
    [0.035, 0.93],
    [0.05, 0.96],
    [0.035, 1.0],
    [0, 1.01],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), metal);
  return m;
}
function ropeBetween(a, b, sag, mat) {
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.028, 12), mat);
}
function arched(w, h, depth, mat) {
  // Wandscheibe mit Rundbogen-Öffnung → wird in die Rückwand gesetzt
  const W = 30;
  const H = 9;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, 0);
  s.lineTo(W / 2, 0);
  s.lineTo(W / 2, H);
  s.lineTo(-W / 2, H);
  s.closePath();
  const hole = new THREE.Path();
  const r = w / 2;
  hole.moveTo(-r, 0);
  hole.lineTo(-r, h - r);
  hole.absarc(0, h - r, r, Math.PI, 0, true);
  hole.lineTo(r, 0);
  hole.closePath();
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 40 });
  return new THREE.Mesh(geo, mat);
}

// ---------- Staub im Licht ----------
function dust(count, box) {
  const r = rng(99);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = box.min.x + r() * (box.max.x - box.min.x);
    pos[i * 3 + 1] = box.min.y + r() * (box.max.y - box.min.y);
    pos[i * 3 + 2] = box.min.z + r() * (box.max.z - box.min.z);
    seed[i] = r();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSpotPos: { value: new THREE.Vector3() },
      uSpotDir: { value: new THREE.Vector3(0, -1, 0) },
      uCos: { value: Math.cos(0.3) },
      uOn: { value: 1 },
      uPx: { value: 1 },
      uColor: { value: new THREE.Color('#fff1c2') },
    },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime, uCos, uOn, uPx;
      uniform vec3 uSpotPos, uSpotDir;
      varying float vA;
      void main() {
        vec3 p = position;
        float t = uTime * (0.05 + seed * 0.08);
        p.x += sin(t * 2.1 + seed * 40.0) * 0.35;
        p.y += sin(t * 1.3 + seed * 17.0) * 0.25 - mod(uTime * 0.012 * (0.5 + seed), 1.0) * 0.6;
        p.z += cos(t * 1.7 + seed * 23.0) * 0.35;
        vec3 d = p - uSpotPos;
        float dist = length(d);
        float c = dot(d / dist, uSpotDir);
        float inCone = smoothstep(uCos, uCos + 0.04, c);
        float fall = 2.2 / (1.0 + dist * dist * 0.004);
        float twinkle = 0.55 + 0.45 * sin(uTime * (0.8 + seed * 2.0) + seed * 60.0);
        vA = (inCone * fall * twinkle * uOn) + 0.05;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * (1.4 + seed * 2.8) * (22.0 / -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float a = smoothstep(0.5, 0.0, length(q));
        gl_FragColor = vec4(uColor * a * vA, a * vA);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  return pts;
}

// ---------- Saal ----------
export const BUSTS = [
  // key, x, z, Sockelhöhe, Drehung (Blick zur Kamera), Ton
  { key: 'schuelerin', x: 0.55, z: -4.9, h: 1.1, ry: 0.05 },
  { key: 'lehrer', x: 2.75, z: -5.7, h: 1.24, ry: -0.12 },
  { key: 'direktorin', x: 4.55, z: -4.0, h: 1.04, ry: -0.36 },
  { key: 'aufsicht', x: -1.05, z: -8.3, h: 0.94, ry: 0.18 }, // abseits im Halbdunkel
];

export function buildHall(scene, { reflect = true, renderer } = {}) {
  const hall = new THREE.Group();
  hall.name = 's01-hall';
  scene.add(hall);
  const targets = [];

  // Boden: Spiegel + halbtransparenter, polierter Stein
  let reflector = null;
  if (reflect) {
    const pr = Math.min(renderer?.getPixelRatio?.() || 1, 1.5);
    reflector = new Reflector(new THREE.PlaneGeometry(40, 40), {
      textureWidth: Math.round(window.innerWidth * pr * 0.5),
      textureHeight: Math.round(window.innerHeight * pr * 0.5),
      color: 0x8890a8,
      clipBias: 0.003,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(0, -0.002, -4);
    hall.add(reflector);
  }
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stoneFloorTex(),
    roughness: 0.32,
    metalness: 0.0,
    transparent: reflect,
    opacity: reflect ? 0.86 : 1,
    alphaMap: reflect ? floorAlphaTex() : null,
    envMapIntensity: 0.4,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -4);
  floor.receiveShadow = true;
  floor.name = 'floor';
  hall.add(floor);
  targets.push(floor);
  if (reflector) {
    // Beim Spiegel-Rendern den Steinboden ausblenden (sonst verdeckt er die Spiegelung)
    const orig = reflector.onBeforeRender;
    reflector.onBeforeRender = function (...args) {
      floor.visible = false;
      try {
        orig.apply(this, args);
      } finally {
        floor.visible = true;
      }
    };
  }

  // Wände
  const wallMap = wallTex();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xb8c0d8, map: wallMap, roughness: 0.92, envMapIntensity: 0.25 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a3150, roughness: 0.7, envMapIntensity: 0.3 });
  const back = arched(3.2, 4.6, 0.6, wallMat);
  back.position.set(1.2, 0, -9.6);
  back.receiveShadow = true;
  hall.add(back);
  targets.push(back);
  // Laibung des Bogens wird durch Extrude-Tiefe gebildet; dahinter: nächster Saal im Mondlicht
  const beyondMat = new THREE.MeshBasicMaterial({ color: 0x1d2a4a });
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), beyondMat);
  beyond.position.set(1.2, 4.5, -16);
  hall.add(beyond);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({
      map: canvasTex(256, 256, (g, w, h) => {
        const grd = g.createRadialGradient(w / 2, h * 0.65, 0, w / 2, h * 0.65, w / 2);
        grd.addColorStop(0, 'rgba(150,175,230,0.55)');
        grd.addColorStop(1, 'rgba(150,175,230,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, h);
      }),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.position.set(1.2, 2.2, -15.9);
  hall.add(glow);
  // Wände des Nachbarsaals (dunkle Laibung bis dorthin)
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 9), new THREE.MeshStandardMaterial({ color: 0x141a2c, roughness: 0.95 }));
    side.rotation.y = (sx * -Math.PI) / 2;
    side.position.set(1.2 + sx * 4.2, 4.5, -12.8);
    hall.add(side);
  }

  const left = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), wallMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(-8, 4.5, -1);
  left.receiveShadow = true;
  hall.add(left);
  const right = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), wallMat);
  right.rotation.y = -Math.PI / 2;
  right.position.set(8.4, 4.5, -1);
  right.receiveShadow = true;
  hall.add(right);
  targets.push(left, right);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(20, 26), new THREE.MeshStandardMaterial({ color: 0x0a0e18, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, 7.2, -1);
  hall.add(ceil);

  // Sockelleisten + Gesims
  const addTrim = (w, h, d, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    hall.add(m);
  };
  addTrim(26, 0.24, 0.08, -7.96, 0.12, -1, Math.PI / 2);
  addTrim(26, 0.24, 0.08, 8.36, 0.12, -1, Math.PI / 2);
  addTrim(5.7, 0.24, 0.08, -3.75, 0.12, -8.96);
  addTrim(5.0, 0.24, 0.08, 5.3, 0.12, -8.96);
  addTrim(26, 0.18, 0.2, -7.9, 5.6, -1, Math.PI / 2);
  addTrim(26, 0.18, 0.2, 8.3, 5.6, -1, Math.PI / 2);
  addTrim(17, 0.18, 0.2, 0.2, 5.6, -8.9);
  // Pilaster an der Rückwand
  for (const x of [-6.2, -1.7, 4.1, 7.2]) addTrim(0.5, 5.6, 0.18, x, 2.8, -8.92);

  // Hohe Rundbogenfenster links (Mondlicht)
  const wTex = windowTex();
  const winMat = new THREE.MeshBasicMaterial({ color: 0x6e86c0, map: wTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const patchMat = new THREE.MeshBasicMaterial({ color: 0x3e5590, map: wTex, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const z of [-4.5]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.0), winMat);
    win.rotation.y = Math.PI / 2;
    win.position.set(-7.97, 3.9, z);
    hall.add(win);
    // Lichtfleck am Boden, schräg in den Raum gezogen
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.2), patchMat);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = -Math.PI / 2 - 0.35;
    patch.position.set(-5.6, 0.004, z - 1.4);
    hall.add(patch);
  }

  // Mondlicht (kühl, gerichtet, weicher Schatten)
  const moon = new THREE.DirectionalLight(0x8ea4e0, 0.32);
  moon.position.set(-14, 9, 1);
  moon.target.position.set(1, 0, -4);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.left = -10;
  moon.shadow.camera.right = 10;
  moon.shadow.camera.top = 8;
  moon.shadow.camera.bottom = -8;
  moon.shadow.camera.near = 1;
  moon.shadow.camera.far = 40;
  moon.shadow.bias = -0.0008;
  moon.shadow.radius = 6;
  hall.add(moon, moon.target);
  // Grundlicht: sehr dunkel, blau
  hall.add(new THREE.HemisphereLight(0x3a4a78, 0x05070c, 0.12));
  // Gegenlicht aus dem Nachbarsaal (Silhouetten der Büsten)
  const rim = new THREE.PointLight(0x7f9be0, 7, 12, 1.6);
  rim.position.set(1.2, 2.6, -11);
  hall.add(rim);

  // ---------- Exponate ----------
  const exhibits = new THREE.Group();
  exhibits.name = 's01-exhibits';
  hall.add(exhibits);
  const busts = {};
  for (const b of BUSTS) {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);
    g.rotation.y = b.ry;
    const ped = pedestal({ h: b.h, w: 0.62 });
    g.add(ped);
    const bu = bust(b.key, {});
    bu.position.y = b.h;
    g.add(bu);
    shadowy(g);
    g.userData.key = b.key;
    exhibits.add(g);
    busts[b.key] = bu;
    targets.push(g);
  }

  // Vitrine mit schwarzer Amphore
  const vit = new THREE.Group();
  vit.position.set(5.3, 0, 0.2);
  vit.rotation.y = -0.5;
  const baseMat = plaster ? plaster({ tone: 0.82 }) : new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.85 });
  const vbase = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 1.0), baseMat);
  vbase.position.y = 0.475;
  vit.add(vbase);
  const vplinth = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 1.08), trimMat);
  vplinth.position.y = 0.03;
  vit.add(vplinth);
  const amph = amphora(
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: (() => {
      const t = bandTex();
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.set(2, 1);
      t.offset.y = -0.25;
      return t;
    })(), roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.18, envMapIntensity: 0.6 }),
  );
  amph.scale.setScalar(0.78);
  amph.position.y = 0.95;
  vit.add(amph);
  // Glashaube
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd7e2ff,
    roughness: 0.05,
    metalness: 0,
    transmission: 0,
    transparent: true,
    opacity: 0.1,
    envMapIntensity: 1.4,
    clearcoat: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.05, 0.94), glassMat);
  glass.position.y = 0.95 + 0.525;
  glass.renderOrder = 3;
  vit.add(glass);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(0.94, 1.05, 0.94)),
    new THREE.LineBasicMaterial({ color: 0x8a93b0, transparent: true, opacity: 0.45 }),
  );
  edges.position.copy(glass.position);
  vit.add(edges);
  shadowy(vit);
  glass.castShadow = false;
  exhibits.add(vit);
  targets.push(vit);

  // Säulenfragment rechts vorne
  const colMat = plaster ? plaster({ tone: 0.95 }) : new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.8 });
  const col = flutedColumn(colMat, 2.3, 0.36);
  col.position.set(7.0, 0, 2.6);
  col.rotation.y = 0.4;
  shadowy(col);
  exhibits.add(col);
  targets.push(col);

  // Gemälde an der rechten Wand
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x9a8f78, roughness: 0.45, metalness: 0.6, envMapIntensity: 0.6 });
  const paint = new THREE.Group();
  const fw = 2.6;
  const fh = 1.95;
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ map: paintingTex(), roughness: 0.75 }));
  canvasMesh.position.z = 0.02;
  paint.add(canvasMesh);
  const bar = (w, h, x, y) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), frameMat);
    m.position.set(x, y, 0.04);
    paint.add(m);
  };
  const t = 0.16;
  bar(fw + 2 * t, t, 0, fh / 2 + t / 2);
  bar(fw + 2 * t, t, 0, -fh / 2 - t / 2);
  bar(t, fh, -fw / 2 - t / 2, 0);
  bar(t, fh, fw / 2 + t / 2, 0);
  paint.rotation.y = -Math.PI / 2;
  paint.position.set(8.38, 2.6, -5.6);
  shadowy(paint, false, true);
  exhibits.add(paint);
  targets.push(paint);

  // Absperrung vorne (Pfosten + Samtkordel)
  const metal = new THREE.MeshStandardMaterial({ color: 0xb4ac94, metalness: 1, roughness: 0.32, envMapIntensity: 0.7 });
  const velvet = new THREE.MeshPhysicalMaterial({ color: 0x1b2a5c, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0x6f86d6), sheenRoughness: 0.5 });
  const postsXZ = [
    [-0.2, -2.0],
    [1.9, -2.5],
    [3.9, -1.8],
  ];
  const posts = postsXZ.map(([x, z]) => {
    const p = stanchion(metal);
    p.position.set(x, 0, z);
    exhibits.add(p);
    return p;
  });
  for (let i = 0; i < postsXZ.length - 1; i++) {
    const a = new THREE.Vector3(postsXZ[i][0], 0.95, postsXZ[i][1]);
    const b = new THREE.Vector3(postsXZ[i + 1][0], 0.95, postsXZ[i + 1][1]);
    exhibits.add(ropeBetween(a, b, 0.26, velvet));
  }
  shadowy(exhibits);
  glass.castShadow = false;
  posts.forEach((p) => (p.castShadow = true));

  // Staub
  const motes = dust(1600, new THREE.Box3(new THREE.Vector3(-6, 0.1, -8), new THREE.Vector3(7.5, 4.8, 5)));
  hall.add(motes);

  return { hall, targets, busts, vit, amph, col, paint, motes, reflector, floor };
}
