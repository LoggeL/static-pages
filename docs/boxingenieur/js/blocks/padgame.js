// Pratzen-Reaktionsspiel: 3D-Ring (bx/gl) + 2D-Effektebene + Spielregeln.
import { createRenderer, Scene, Camera, Mesh, Group, Points, material, texture, sphere, lathe, tube, transform, merge, plane } from '../lib/gl.js';

const DURATION = 30;
const BEST_KEY = 'bx-padgame-best';
const KEY_SLOT = { 1: 0, 2: 1, 3: 2, 4: 3 };
const KEY_SIDE = { f: 0, j: 1 };
const PAD_RX = 0.29, PAD_RY = 0.335;

/* ====================================================================== */
/* Geometrie                                                               */
/* ====================================================================== */
const geo = (p, u, i) => ({ positions: new Float32Array(p), normals: new Float32Array(p.length), uvs: new Float32Array(u), indices: new Uint32Array(i), version: 0 });

/* Weiche Normalen (gleiche Positionen verschweißt); outward(x,y,z) legt fest, wo außen ist. */
function smooth(g, outward) {
  const P = g.positions, I = g.indices, N = g.normals, acc = new Map(), keys = [];
  for (let i = 0; i < P.length; i += 3) {
    const k = `${Math.round(P[i] * 2e3)},${Math.round(P[i + 1] * 2e3)},${Math.round(P[i + 2] * 2e3)}`;
    keys.push(k);
    if (!acc.has(k)) acc.set(k, [0, 0, 0]);
  }
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [I[t], I[t + 1], I[t + 2]]) { const s = acc.get(keys[v]); s[0] += nx; s[1] += ny; s[2] += nz; }
  }
  let sign = 0;
  for (let i = 0; i < keys.length; i++) {
    const s = acc.get(keys[i]), l = Math.hypot(s[0], s[1], s[2]) || 1, o = outward(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    N[i * 3] = s[0] / l; N[i * 3 + 1] = s[1] / l; N[i * 3 + 2] = s[2] / l;
    sign += N[i * 3] * o[0] + N[i * 3 + 1] * o[1] + N[i * 3 + 2] * o[2];
  }
  if (sign < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i];
  return g;
}

/* Kontur der Pratze (leicht eckiges Oval) */
const outline = (a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [PAD_RX * Math.sign(c) * Math.abs(c) ** 0.82, PAD_RY * Math.sign(s) * Math.abs(s) ** 0.82];
};

/* Gepolsterte Fläche: dir 1 = Trefferseite (leicht gemuldet, mit Bild), -1 = Rücken */
function padFace(dir) {
  const COLS = 56, ROWS = 14, p = [], u = [], idx = [];
  for (let j = 0; j <= ROWS; j++) {
    const r = Math.sin((j / ROWS) * Math.PI / 2);
    for (let i = 0; i <= COLS; i++) {
      const [ox, oy] = outline((i / COLS) * Math.PI * 2), x = ox * r, y = oy * r;
      const z = dir > 0 ? 0.1 * Math.sqrt(Math.max(0, 1 - r ** 6)) - 0.042 * (1 - r * r) : -0.13 * Math.sqrt(Math.max(0, 1 - r ** 4));
      p.push(x, y, z); u.push(0.5 + x / (2 * PAD_RX), 0.5 + y / (2 * PAD_RY));
    }
  }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const a = j * (COLS + 1) + i, b = a + 1, c = a + COLS + 1, d = c + 1;
    idx.push(a, d, b, a, c, d);
  }
  return smooth(geo(p, u, idx), () => [0, 0, dir]);
}

const piping = (radius, z = 0) => tube(Array.from({ length: 64 }, (_, i) => [...outline((i / 64) * Math.PI * 2), z]), radius, 10, { closed: true });

/* Faust: verformte Kugel. -z zeigt nach vorn (Knöchel), +z zum Handgelenk. */
function fistPoint(nx, ny, nz) {
  const sq = (v) => Math.sign(v) * Math.abs(v) ** 0.84;
  const front = Math.max(0, -nz), back = Math.max(0, nz);
  const x = sq(nx) * 0.262 * (1 + 0.12 * front - 0.24 * back * back);
  let y = sq(ny) * 0.232 * (1 + 0.24 * front * Math.max(0, ny + 0.35) - 0.2 * back * back);
  if (ny < 0) y *= 0.88;
  return [x, y + 0.028 * front, sq(nz) * 0.34];
}
function fistGeo() {
  const g = sphere(1, 44, 30), p = g.positions;
  const out = [];
  for (let i = 0; i < p.length; i += 3) out.push(...fistPoint(p[i], p[i + 1], p[i + 2]));
  return smooth(geo(out, g.uvs, g.indices), (x, y, z) => [x, y, z]);
}
function ellipsoid(rx, ry, rz, position, rotation) {
  const g = sphere(1, 28, 20), out = [];
  for (let i = 0; i < g.positions.length; i += 3) out.push(g.positions[i] * rx, g.positions[i + 1] * ry, g.positions[i + 2] * rz);
  return transform(smooth(geo(out, g.uvs, g.indices), (x, y, z) => [x, y, z]), { position, rotation });
}
const alongZ = (profile, z) => transform(lathe(profile, 36), { rotation: [Math.PI / 2, 0, 0], position: [0, 0, z] });

/* Teile eines Handschuhs; inner = +1 (linke Hand, Daumen rechts) oder -1 */
function gloveParts(inner) {
  const leather = merge([
    fistGeo(),
    ellipsoid(0.1, 0.11, 0.212, [inner * 0.245, -0.055, -0.05], [0.06, inner * 0.3, 0]),
    ellipsoid(0.11, 0.105, 0.14, [inner * 0.19, -0.065, 0.12], [0, 0, 0]),
  ]);
  const cuff = alongZ([[0, 0], [0.17, 0], [0.19, 0.05], [0.212, 0.34], [0.196, 0.37], [0, 0.37]], 0.22);
  const band = merge([
    alongZ([[0.19, 0.06], [0.212, 0.075], [0.218, 0.14], [0.196, 0.155]], 0.22),
    alongZ([[0.206, 0.27], [0.224, 0.285], [0.224, 0.3], [0.207, 0.315]], 0.22),
  ]);
  const seam = tube(Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2, n = [Math.cos(a) * 0.95, Math.sin(a) * 0.95, -0.31];
    return fistPoint(...n).map((v) => v * 1.006);
  }), 0.0065, 6, { closed: true });
  /* heller Streifen über den Handrücken */
  const stripe = [-0.1, -0.035].map((o) => tube(Array.from({ length: 22 }, (_, i) => {
    const a = -1.15 + (i / 21) * 2.3, n = [Math.sin(a), Math.cos(a), 0.16 + o * 2.2], l = Math.hypot(...n);
    return fistPoint(...n.map((v) => v / l)).map((v) => v * 1.012);
  }), o < -0.05 ? 0.017 : 0.008, 8));
  /* lang genug, dass das Ende auch beim Schlag unterhalb des Bildes bleibt */
  const arm = alongZ([[0, 0], [0.14, 0.0], [0.166, 0.3], [0.2, 1.3], [0.27, 3.6], [0, 3.6]], 0.56);
  return { leather, cuff, band, seam, arm, stripe: merge(stripe) };
}

/* ====================================================================== */
/* Texturen                                                                */
/* ====================================================================== */
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return texture(c);
}
function grain(x, size, n, alpha) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 2.4})`;
    x.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
}
function padTexture(guard) {
  return canvasTex(512, (x) => {
    const g = x.createRadialGradient(256, 190, 20, 256, 256, 340);
    g.addColorStop(0, guard ? '#ff5a44' : '#3a4a45');
    g.addColorStop(1, guard ? '#8e0f08' : '#0c1211');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    grain(x, 512, 3000, 0.05);
    x.translate(256, 256); x.scale(1, PAD_RX / PAD_RY); // Kreise bleiben auf der ovalen Pratze rund
    const ring = (r, w, col, dash = []) => { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.lineWidth = w; x.strokeStyle = col; x.setLineDash(dash); x.stroke(); };
    x.lineCap = 'round';
    ring(218, 6, 'rgba(255,255,255,.4)', [14, 16]);
    if (guard) {
      ring(166, 20, '#fff');
      x.setLineDash([]); x.strokeStyle = '#fff'; x.lineWidth = 56;
      x.beginPath(); x.moveTo(-80, -80); x.lineTo(80, 80); x.moveTo(80, -80); x.lineTo(-80, 80); x.stroke();
    } else {
      ring(158, 30, '#c2f970');
      const d = x.createRadialGradient(0, -20, 4, 0, 0, 92);
      d.addColorStop(0, '#ffffff'); d.addColorStop(1, '#e3ffb8');
      x.beginPath(); x.arc(0, 0, 90, 0, Math.PI * 2); x.fillStyle = d; x.fill();
      x.beginPath(); x.arc(0, 0, 30, 0, Math.PI * 2); x.fillStyle = '#10201a'; x.fill();
    }
  });
}
const glowTexture = () => canvasTex(128, (x) => {
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
});
const floorTexture = () => canvasTex(1024, (x) => {
  x.fillStyle = '#16231f'; x.fillRect(0, 0, 1024, 1024);
  const g = x.createRadialGradient(512, 512, 40, 512, 512, 560);
  g.addColorStop(0, 'rgba(190,230,205,.2)'); g.addColorStop(1, 'rgba(0,0,0,.55)');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  grain(x, 1024, 9000, 0.035);
  x.strokeStyle = 'rgba(238,243,234,.28)'; x.lineWidth = 8; x.strokeRect(90, 90, 844, 844);
  x.beginPath(); x.arc(512, 512, 190, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = 'rgba(194,249,112,.55)'; x.lineWidth = 5; x.beginPath(); x.arc(512, 512, 168, 0, Math.PI * 2); x.stroke();
});

/* ====================================================================== */
/* 3D-Ansicht                                                              */
/* ====================================================================== */
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const norm3 = (a) => mul3(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

function create3D(canvas, bx) {
  const R = createRenderer(canvas, { maxDpr: 1.75 });
  if (!R) return null;
  const { env, ease, damp, rand } = bx;
  const scene = new Scene({
    sky: '#a7c4bb', ground: '#1b2421', sun: { dir: [0.25, 0.7, 0.67], color: '#fff0dc' },
    lights: [
      { position: [-2.3, 2.5, -1.3], color: '#ff5141', range: 6.5, intensity: 1.5 },
      { position: [2.3, 2.3, -1.3], color: '#63e3ff', range: 6.5, intensity: 1.3 },
      { position: [0, 3.1, 1.6], color: '#fff2d8', range: 5.5, intensity: 0.55 },
    ],
    fog: { color: '#0a100e', near: 6, far: 15 },
  });
  const cam = new Camera({ fov: 40, near: 0.2, far: 40 });
  const TAN = Math.tan((cam.fov * Math.PI) / 360), ZP = 0.3;

  /* ---------- Ring ---------- */
  const floor = new Mesh(plane(9, 9), material({ map: floorTexture(), spec: 0.05, rim: 0 }));
  floor.rotation = [-Math.PI / 2, 0, 0]; floor.position = [0, -0.02, -0.4];
  scene.add(floor);
  const rope = (a, b, sag) => tube(Array.from({ length: 13 }, (_, i) => {
    const k = i / 12, p = mix3(a, b, k);
    p[1] -= Math.sin(k * Math.PI) * sag;
    return p;
  }), 0.028, 8);
  const RZ = -3, RX = 3.3;
  [['#c93a2e', 0.62], ['#dfe6dc', 1.02], ['#2e8ea6', 1.42], ['#dfe6dc', 1.82]].forEach(([col, y]) => {
    scene.add(new Mesh(merge([
      rope([-RX, y, RZ], [RX, y, RZ], 0.05),
      rope([-RX, y, RZ], [-RX - 0.15, y, 2.4], 0.05),
      rope([RX, y, RZ], [RX + 0.15, y, 2.4], 0.05),
    ]), material({ color: col, spec: 0.5, shine: 30, rim: 0.25, rimColor: '#ffffff' })));
  });
  for (const [sx, col] of [[-1, '#a9251b'], [1, '#1d5f80']]) {
    const post = new Mesh(lathe([[0, 0], [0.07, 0], [0.07, 2.08], [0, 2.1]], 20), material({ color: '#8d9b95', metal: 0.8, shine: 60, spec: 0.8 }));
    post.position = [sx * (RX + 0.04), 0, RZ - 0.04];
    const pad = new Mesh(lathe([[0, 0], [0.14, 0.04], [0.16, 0.2], [0.16, 1.35], [0.14, 1.52], [0, 1.56]], 24), material({ color: col, spec: 0.35 }));
    pad.position = [sx * (RX - 0.03), 0.48, RZ + 0.05];
    scene.add(post, pad);
  }

  /* Publikum als unscharfes Funkeln */
  const N = env.coarse ? 260 : 520, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const palette = [[0.5, 0.36, 0.2], [0.16, 0.34, 0.42], [0.45, 0.14, 0.1], [0.24, 0.3, 0.26]];
  for (let i = 0; i < N; i++) {
    const depth = Math.random();
    pos.set([rand(-9, 9), 0.5 + rand(0, 1) * rand(0.6, 2.6) + depth * 0.7, -4.6 - depth * 4], i * 3);
    col.set(palette[(Math.random() * palette.length) | 0], i * 3);
  }
  const crowd = new Points({ positions: pos, colors: col, size: 0.16, opacity: 0.75 });
  crowd.jitter = 0.012; crowd.burst = 0; crowd.force = 0;
  scene.add(crowd);

  /* ---------- Trainer (Silhouette) ---------- */
  const skin = material({ color: '#2b3c37', spec: 0.2, rim: 0.5, rimColor: '#7fbfae' });
  const shirt = material({ color: '#1c2a26', spec: 0.15, rim: 0.55, rimColor: '#6fb7c9' });
  const trim = material({ color: '#b33529', spec: 0.3, rim: 0.3, rimColor: '#ffb0a0' });
  const trainer = new Group();
  const torso = new Mesh(transform(lathe([[0, 0.78], [0.27, 0.8], [0.27, 1.0], [0.33, 1.3], [0.43, 1.56], [0.44, 1.7], [0.34, 1.82], [0.13, 1.89], [0.115, 2.02], [0, 2.03]], 40), { scale: [1, 1, 0.6] }), shirt);
  const hips = new Mesh(transform(lathe([[0, 0.45], [0.27, 0.46], [0.29, 0.7], [0.285, 0.94], [0, 0.95]], 32), { scale: [1, 1, 0.66] }), material({ color: '#131b19', rim: 0.3, rimColor: '#ff8a7c' }));
  const belt = new Mesh(transform(lathe([[0.29, 0.88], [0.3, 0.9], [0.295, 0.99], [0.28, 1.0]], 40), { scale: [1, 1, 0.66] }), trim);
  const head = new Mesh(ellipsoid(0.155, 0.19, 0.165, [0, 0, 0]), skin);
  head.position = [0, 2.17, 0.02];
  const guardBand = new Mesh(transform(lathe([[0.158, -0.025], [0.168, 0], [0.15, 0.06]], 32), { scale: [1, 1, 1.06] }), trim);
  head.add(guardBand); guardBand.position = [0, 0.055, 0];
  trainer.add(torso, hips, belt, head);
  for (const sx of [-1, 1]) {
    const leg = new Mesh(lathe([[0, 0], [0.085, 0], [0.1, 0.25], [0.13, 0.55], [0, 0.6]], 20), skin);
    leg.position = [sx * 0.18, 0, 0];
    const shoulder = new Mesh(sphere(0.14, 24, 16), shirt);
    shoulder.position = [sx * 0.42, 1.68, 0];
    const shoe = new Mesh(ellipsoid(0.11, 0.07, 0.17, [0, 0, 0]), trim);
    shoe.position = [sx * 0.18, 0.05, 0.06];
    trainer.add(leg, shoulder, shoe);
  }
  trainer.position = [0, 0, -0.95];
  scene.add(trainer);

  /* ---------- Trainer-Hände mit Pratzen ---------- */
  const texHit = padTexture(false), texGuard = padTexture(true), texGlow = glowTexture();
  const front = {
    rest: material({ map: texHit, color: '#7d8b85', spec: 0.25, shine: 20, rim: 0.2 }),
    hit: material({ map: texHit, emissive: '#10140c', spec: 0.22, shine: 20, rim: 0.12 }),
    guard: material({ map: texGuard, emissive: '#3c0602', spec: 0.22, shine: 20, rim: 0.2, rimColor: '#ffd0c8' }),
  };
  const edge = {
    rest: material({ color: '#44554f', spec: 0.5, rim: 0.3 }),
    hit: material({ color: '#c2f970', emissive: '#3a4d16', spec: 0.6, rim: 0.4, rimColor: '#ffffff' }),
    guard: material({ color: '#ff5141', emissive: '#5a0d06', spec: 0.6, rim: 0.4, rimColor: '#ffffff' }),
  };
  const faceGeo = padFace(1), backGeo = padFace(-1), edgeGeo = piping(0.027), seamGeo = piping(0.011, -0.075);
  const backMat = material({ color: '#1a2421', spec: 0.35, shine: 24, rim: 0.4, rimColor: '#8fd6e8' });
  const limbGeo = lathe([[0, -0.5], [0.86, -0.5], [1, -0.32], [0.74, 0.5], [0, 0.52]], 20);
  const jointGeo = sphere(1, 20, 14);

  const hands = [-1, 1].map((sx) => {
    const pad = new Group(), face = new Mesh(faceGeo, front.rest), rim = new Mesh(edgeGeo, edge.rest);
    const glow = new Mesh(plane(1.35, 1.45), material({ map: texGlow, color: '#c2f970', unlit: true, additive: true, opacity: 0 }));
    glow.position = [0, 0, -0.16]; glow.visible = false;
    pad.add(glow, face, new Mesh(backGeo, backMat), rim, new Mesh(seamGeo, backMat));
    const upper = new Mesh(limbGeo, shirt), fore = new Mesh(limbGeo, skin), elbow = new Mesh(jointGeo, skin), fist = new Mesh(jointGeo, backMat);
    elbow.scale = [0.082, 0.082, 0.082]; fist.scale = [0.11, 0.13, 0.1];
    scene.add(pad, upper, fore, elbow, fist);
    return { sx, pad, face, rim, glow, upper, fore, elbow, fist, slot: null, up: false, t: 0, from: null, recoil: 0, hold: 0, idleFor: 1, pos: [sx * 0.5, 1.2, -0.45], rot: [0, -sx * 1.15, 0] };
  });

  /* ---------- eigene Handschuhe ---------- */
  const leather = material({ color: '#9ccf49', spec: 0.5, shine: 38, rim: 0.5, rimColor: '#eaffc4' });
  const leatherDark = material({ color: '#16211d', spec: 0.4, shine: 24, rim: 0.45, rimColor: '#c2f970' });
  const white = material({ color: '#eef3ea', spec: 0.4, rim: 0.2 });
  const seamMat = material({ color: '#4f7022', spec: 0.2, rim: 0 });
  const sleeve = material({ color: '#22302c', spec: 0.15, rim: 0.4, rimColor: '#63e3ff' });
  const gloves = [1, -1].map((inner, side) => {
    const g = new Group(), parts = gloveParts(inner);
    g.add(new Mesh(parts.leather, leather), new Mesh(parts.cuff, leatherDark), new Mesh(parts.band, white), new Mesh(parts.seam, seamMat), new Mesh(parts.arm, sleeve), new Mesh(parts.stripe, white));
    scene.add(g);
    return { g, sx: side ? 1 : -1, t: -1, from: null, to: null, cur: null, restP: [0, 0, 0], restR: [0, 0, 0], guardP: [0, 0, 0], guardR: [0, 0, 0] };
  });

  let W = 0, H = 0, slots = [], screen = [], camBase = [0, 1.7, 4], target = [0, 1.45, ZP], gs = 0.6;
  let shakeAmp = 0, guardK = 0, guardOn = 0, punchZoom = 0;

  const rayPoint = (nx, ny, dist) => {
    const r = cam.ray(nx, ny);
    return add3(cam.position, mul3(r.dir, dist));
  };
  const faceCam = (p) => {
    const d = norm3(sub3(camBase, p));
    return [-Math.asin(d[1]), Math.atan2(d[0], d[2]), 0];
  };
  const aim = (from, to) => {
    const d = norm3(sub3(to, from));
    return [Math.asin(d[1]) + 0.12, Math.atan2(-d[0], -d[2]), 0];
  };
  const project = () => {
    cam.width = W; cam.height = H; cam.update(W / H);
    screen = slots.map((s) => {
      const c = cam.project(s), e = cam.project([s[0] + PAD_RX, s[1], s[2]]);
      return { x: c.x, y: c.y, r: Math.abs(e.x - c.x) };
    });
  };

  function layout(w, h) {
    if (!w || !h) return;
    W = w; H = h;
    const aspect = w / h, narrow = aspect < 0.95;
    slots = (narrow
      ? [[-0.52, 1.11], [-0.45, 1.93], [0.45, 1.93], [0.52, 1.11]]
      : [[-1.55, 1.27], [-0.68, 1.86], [0.68, 1.86], [1.55, 1.27]]).map(([x, y]) => [x, y, ZP]);
    const needW = narrow ? 1.7 : 4.15, needH = narrow ? 2.72 : 2.55;
    const d = bx.clamp(Math.max(needH / (2 * TAN), needW / (2 * TAN * aspect)), 3.3, 6.2);
    const ty = narrow ? 1.36 : 1.43;
    target = [0, ty, ZP]; camBase = [0, ty + 0.34, ZP + d];
    scene.fog.near = d + 0.9; scene.fog.far = d + 10;
    cam.position = camBase.slice(); cam.target = target;
    project();
    const gd = d * 0.5, pxPerUnit = h / (2 * gd * TAN);
    gs = Math.min(h * 0.215, w * 0.245) / pxPerUnit / 0.6;
    const ax = narrow ? 0.66 : 0.54;
    for (const gl of gloves) {
      gl.restP = rayPoint(gl.sx * ax, narrow ? -0.7 : -0.7, gd);
      gl.restR = [0.7, gl.sx * 0.42, -gl.sx * 0.4];
      gl.guardP = rayPoint(gl.sx * (narrow ? 0.34 : 0.17), narrow ? -0.45 : -0.54, gd);
      gl.guardR = [1.18, gl.sx * 0.14, -gl.sx * 0.35];
    }
  }

  const rest = (h) => ({ p: [h.sx * 0.5, target[1] - 0.2, -0.45], r: [0.05, -h.sx * 1.18, h.sx * 0.12] });
  const dress = (h, type) => {
    h.face.material = front[type]; h.rim.material = edge[type];
    if (type !== 'rest') h.glow.material.color = type === 'guard' ? '#ff3a28' : '#9fdc4a';
  };
  const limb = (m, a, b, r) => {
    const d = sub3(b, a), l = Math.hypot(...d) || 1e-3;
    m.position = mix3(a, b, 0.5); m.rotation = [Math.acos(bx.clamp(d[1] / l, -1, 1)), Math.atan2(d[0], d[2]), 0]; m.scale = [r, l, r];
  };

  return {
    layout,
    ready: () => W > 0,
    slots: () => screen,
    raise(side, slot, type) {
      const h = hands[side];
      Object.assign(h, { slot, up: true, t: 0, from: { p: h.pos.slice(), r: h.rot.slice() }, recoil: 0, hold: 0, type });
      dress(h, type);
    },
    hit(side) { const h = hands[side]; h.recoil = 1; h.hold = 0.16; },
    lower(side) { const h = hands[side]; h.up = false; h.hold = 0; },
    guard(on) { guardOn = +on; },
    shake(a) { if (!env.reducedMotion) { shakeAmp = Math.max(shakeAmp, a); punchZoom = Math.max(punchZoom, a * 1.5); } },
    punch(side, at) {
      if (!W) return;
      const g = gloves[side];
      let p;
      if (at.slot != null) p = slots[at.slot];
      else {
        const r = cam.ray((at.x / W) * 2 - 1, 1 - (at.y / H) * 2);
        p = add3(r.origin, mul3(r.dir, (ZP - r.origin[2]) / (r.dir[2] || -1)));
      }
      p = [p[0] + g.sx * 0.04, p[1] - 0.13, p[2]];
      const rot = aim(g.restP, p);
      rot[0] += 0.3; rot[2] = -g.sx * 0.5;
      g.from = g.cur ? { p: g.cur.p.slice(), r: g.cur.r.slice() } : { p: g.restP, r: g.restR };
      g.to = { p: sub3(p, mul3(norm3(sub3(p, g.restP)), 0.62 * gs)), r: rot };
      g.t = 0;
    },
    gloveScreen(side) { const c = cam.project(gloves[side].restP); return { x: c.x, y: c.y }; },

    frame(dt, t) {
      if (!W) return;
      /* Kamera */
      shakeAmp *= Math.exp(-13 * dt); punchZoom *= Math.exp(-11 * dt);
      const drift = env.reducedMotion ? 0 : Math.sin(t * 0.45) * 0.035;
      cam.position = [camBase[0] + drift + rand(-1, 1) * shakeAmp, camBase[1] + rand(-1, 1) * shakeAmp, camBase[2] - punchZoom];
      project();

      /* Trainer atmet */
      const sway = env.reducedMotion ? 0 : Math.sin(t * 1.3) * 0.035, bob = env.reducedMotion ? 0 : Math.sin(t * 2.6) * 0.012;
      trainer.position = [sway, bob, -0.95];
      head.rotation = [0.05, sway * 2, -sway];

      for (const h of hands) {
        h.recoil *= Math.exp(-9 * dt);
        if (h.hold > 0) { h.hold -= dt; if (h.hold <= 0) h.up = false; }
        if (h.up) {
          h.idleFor = 0;
          h.t = Math.min(1, h.t + dt / 0.12);
          const k = env.reducedMotion ? 1 : ease.back(h.t);
          const to = slots[h.slot], tr = faceCam(to);
          tr[2] = -h.sx * (h.slot === 0 || h.slot === 3 ? 0.2 : 0.08);
          h.pos = mix3(h.from.p, to, k); h.rot = mix3(h.from.r, tr, k);
        } else {
          h.idleFor += dt;
          const r = rest(h), k = 1 - Math.exp(-12 * dt);
          r.p[1] += bob * 2; r.p[0] += sway;
          h.pos = mix3(h.pos, r.p, k); h.rot = mix3(h.rot, r.r, k);
          if (h.idleFor > 0.13) dress(h, 'rest');
        }
        const p = [h.pos[0], h.pos[1], h.pos[2] - h.recoil * 0.3];
        h.pad.position = p;
        h.pad.rotation = [h.rot[0] - h.recoil * 0.55, h.rot[1] + h.recoil * h.sx * 0.2, h.rot[2]];
        const pop = h.up ? 1 + 0.1 * Math.sin(Math.min(1, h.t) * Math.PI) : 1;
        h.pad.scale = [pop * (1 + h.recoil * 0.08), pop * (1 - h.recoil * 0.1), pop];
        h.glow.material.opacity = damp(h.glow.material.opacity, h.up ? (h.type === 'guard' ? 0.75 + 0.2 * Math.sin(t * 22) : 0.42) : 0, 20, dt);
        h.glow.visible = h.glow.material.opacity > 0.02;

        /* Arm hinter der Pratze */
        const [rx, ry] = h.pad.rotation, n = [Math.sin(ry) * Math.cos(rx), -Math.sin(rx), Math.cos(ry) * Math.cos(rx)];
        const wrist = [p[0] - n[0] * 0.17, p[1] - n[1] * 0.17 - 0.07, p[2] - n[2] * 0.17];
        const sh = [sway + h.sx * 0.44, 1.67 + bob, -0.93];
        const el = mix3(sh, wrist, 0.5);
        el[0] += h.sx * 0.2; el[1] -= 0.27; el[2] -= 0.03;
        limb(h.upper, sh, el, 0.105); limb(h.fore, el, wrist, 0.088);
        h.elbow.position = el; h.fist.position = wrist;
      }

      guardK = damp(guardK, guardOn, 18, dt);
      for (const [i, g] of gloves.entries()) {
        const sw = env.reducedMotion ? 0 : Math.sin(t * 2.6 + i * 2.4);
        const bp = mix3(g.restP, g.guardP, guardK), br = mix3(g.restR, g.guardR, guardK);
        bp[1] += sw * 0.014 * gs; bp[0] += Math.sin(t * 1.3 + i) * 0.008 * gs; br[0] += sw * 0.03;
        let p = bp, r = br, stretch = 0;
        if (g.t >= 0) {
          g.t += dt;
          let k;
          if (g.t < 0.075) { k = ease.out(g.t / 0.075); p = mix3(g.from.p, g.to.p, k); r = mix3(g.from.r, g.to.r, k); }
          else {
            k = g.t < 0.11 ? 1 : 1 - ease.inOut(Math.min(1, (g.t - 0.11) / 0.2));
            p = mix3(bp, g.to.p, k); r = mix3(br, g.to.r, k);
            if (g.t >= 0.31) g.t = -1;
          }
          stretch = k;
        }
        g.cur = { p, r };
        g.g.position = p; g.g.rotation = r;
        const s = gs * (1 + 0.55 * stretch);
        g.g.scale = [s, s, s];
      }
      crowd.time = t;
      R.render(scene, cam);
    },
  };
}

/* ====================================================================== */
/* Ersatz ohne WebGL2: flache Pratzen auf der Effektebene                  */
/* ====================================================================== */
function create2D(bx) {
  let W = 0, H = 0, slots = [], guardK = 0, guardOn = false;
  const hands = [0, 1].map(() => ({ slot: 0, up: false, k: 0, type: 'hit', hold: 0 }));
  const gloves = [0, 1].map(() => ({ t: -1, x: 0, y: 0 }));
  const restPos = (side) => ({ x: W * (side ? 0.77 : 0.23), y: H * 0.86 });
  return {
    layout(w, h) {
      W = w; H = h;
      const narrow = w < h;
      const f = narrow ? [[0.2, 0.6], [0.27, 0.33], [0.73, 0.33], [0.8, 0.6]] : [[0.18, 0.55], [0.36, 0.33], [0.64, 0.33], [0.82, 0.55]];
      slots = f.map(([x, y]) => ({ x: x * w, y: y * h, r: Math.min(w, h) * 0.105 }));
    },
    ready: () => W > 0,
    slots: () => slots,
    raise(side, slot, type) { Object.assign(hands[side], { slot, type, up: true, k: 0, hold: 0 }); },
    hit(side) { hands[side].hold = 0.16; },
    lower(side) { hands[side].up = false; },
    guard(on) { guardOn = on; },
    shake() {},
    punch(side, at) { const s = at.slot != null ? slots[at.slot] : at; Object.assign(gloves[side], { t: 0, x: s.x, y: s.y }); },
    gloveScreen: restPos,
    frame(dt, t, ctx) {
      if (!W) return;
      for (const h of hands) {
        if (h.hold > 0) { h.hold -= dt; if (h.hold <= 0) h.up = false; }
        h.k = bx.damp(h.k, h.up ? 1 : 0, 24, dt);
        if (h.k < 0.03) continue;
        const s = slots[h.slot], r = s.r * h.k, red = h.type === 'guard';
        ctx.lineWidth = r * 0.14; ctx.strokeStyle = red ? '#ff5141' : '#c2f970'; ctx.fillStyle = red ? '#a81b12' : '#17211e';
        ctx.beginPath(); ctx.ellipse(s.x, s.y, r, r * 1.14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; ctx.beginPath();
        if (red) { const a = r * 0.4; ctx.moveTo(s.x - a, s.y - a); ctx.lineTo(s.x + a, s.y + a); ctx.moveTo(s.x + a, s.y - a); ctx.lineTo(s.x - a, s.y + a); }
        else ctx.arc(s.x, s.y, r * 0.3, 0, Math.PI * 2);
        ctx.stroke();
      }
      guardK = bx.damp(guardK, guardOn ? 1 : 0, 18, dt);
      gloves.forEach((g, i) => {
        const b = restPos(i);
        b.x += (W * 0.5 - b.x) * guardK * 0.6; b.y -= H * 0.14 * guardK;
        let k = 0;
        if (g.t >= 0) { g.t += dt; k = g.t < 0.07 ? g.t / 0.07 : Math.max(0, 1 - (g.t - 0.1) / 0.18); if (g.t > 0.3) g.t = -1; }
        const x = b.x + (g.x - b.x) * k, y = b.y + (g.y - b.y) * k, r = Math.min(W, H) * 0.1 * (1 - 0.3 * k);
        ctx.fillStyle = '#b4ea5c'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.9, r, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#16211d'; ctx.fillRect(x - r * 0.55, y + r * 0.85, r * 1.1, r * 0.65);
      });
    },
  };
}

/* ====================================================================== */
/* Spiel                                                                   */
/* ====================================================================== */
export default function (root, bx) {
  const { env, clamp, lerp, rand, $ } = bx;
  const stage = $('.padgame-stage', root), glCanvas = $('.padgame-gl', root), fxCanvas = $('.padgame-fx', root);
  const startPanel = $('.padgame-start', root), resultPanel = $('.padgame-result', root), again = $('.padgame-again', root);
  const quitBtn = $('.padgame-quit', root), callEl = $('.padgame-call', root), live = $('[data-live]', root);
  const timeEl = $('.padgame-time', root), timeVal = $('.padgame-time strong', root), bar = $('.padgame-timebar i', root);
  const scoreVal = $('.padgame-score strong', root), rtVal = $('.padgame-rt', root);
  const comboBox = $('.padgame-combo', root), comboVal = $('.padgame-combo strong', root), multVal = $('.padgame-combo em', root);

  let view = create3D(glCanvas, bx);
  const flat = !view;
  if (flat) { glCanvas.remove(); view = create2D(bx); }
  const fx = bx.fit(fxCanvas, (s) => view.layout(s.w, s.h));

  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* privat */ }
  const fmt = (n) => Math.round(n).toLocaleString('de-DE');
  const paintBest = () => root.querySelectorAll('.padgame-best strong').forEach((el) => { el.textContent = best ? `${fmt(best)} Punkte` : 'noch offen'; });
  paintBest();

  /* ---------- Zustand ---------- */
  let state = 'idle', gameT = 0, countT = 0, endT = 0, lastNow = 0, freeze = 0, lockUntil = 0, visible = true;
  let calls = [null, null], nextSpawn = 0.5, spawned = 0, sinceGuard = 0, lastSlot = -1, lastTick = 6;
  let S = null;
  const queue = [], impacts = [], sparks = [], pops = [], streaks = [];
  const idle = { t: 0.9, n: 0, punched: true, slot: 0 };

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.2 }).observe(stage);

  const setState = (s) => { state = s; stage.dataset.state = s; };
  const later = (s, fn) => queue.push({ s, fn });

  function announce(text, tone = '', ms = 620) {
    callEl.textContent = text; callEl.dataset.tone = tone;
    callEl.getAnimations().forEach((a) => a.cancel());
    const from = env.reducedMotion ? '1' : '1.5';
    callEl.animate([
      { opacity: 0, scale: from }, { opacity: 1, scale: '1', offset: 0.16 },
      { opacity: 1, scale: '1', offset: 0.72 }, { opacity: 0, scale: env.reducedMotion ? '1' : '.94' },
    ], { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  function hud() {
    const mult = multOf(S.combo);
    scoreVal.textContent = fmt(S.score);
    comboVal.textContent = S.combo; multVal.textContent = `×${mult}`;
    comboBox.classList.toggle('is-hot', S.combo >= 2);
    rtVal.textContent = S.lastRt == null ? 'Reaktion –' : `Reaktion ${Math.round(S.lastRt)} ms`;
  }
  const multOf = (combo) => Math.min(4, 1 + Math.floor(combo / 5));
  const bumpEl = (el, k = 1.3) => { if (!env.reducedMotion) el.animate([{ scale: k }, { scale: 1 }], { duration: 220, easing: 'ease-out' }); };

  function clock() {
    const left = Math.max(0, DURATION - gameT);
    timeVal.textContent = left.toFixed(1).replace('.', ',');
    bar.style.transform = `scaleX(${left / DURATION})`;
    timeEl.classList.toggle('is-low', left <= 5);
    const sec = Math.ceil(left);
    if (state === 'play' && sec <= 5 && sec >= 1 && sec < lastTick) { lastTick = sec; bx.sfx('tick', 1.4); bumpEl(timeVal, 1.25); }
  }

  function guardVisual(on) {
    view.guard(on);
    stage.classList.toggle('is-guard', on);
  }

  function dropCalls() {
    calls = [null, null];
    view.lower(0); view.lower(1);
    guardVisual(false);
  }

  /* ---------- Effekte ---------- */
  function impact(x, y, color, power = 1) {
    impacts.push({ x, y, t: 0, color, power });
    if (env.reducedMotion) return;
    const n = Math.round((env.coarse ? 16 : 26) * power);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rand(180, 720) * power;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, t: 0, life: rand(0.22, 0.55), color: Math.random() < 0.3 ? '#ffffff' : color, w: rand(1.4, 3.6) });
    }
  }
  const pop = (x, y, text, sub = '', color = '#c2f970', size = 34) => pops.push({ x, y, text, sub, color, size, t: 0 });

  /* ---------- Regeln ---------- */
  function raise(side, slot, type, life) {
    calls[side] = { type, slot, exp: gameT + life, life, shownAt: 0 };
    view.raise(side, slot, type);
  }

  function spawn() {
    const p = gameT / DURATION;
    spawned++;
    const guard = spawned > 3 && sinceGuard > 1 && (Math.random() < 0.24 || sinceGuard >= 7);
    const pickSlot = (list) => { const c = list.filter((s) => s !== lastSlot); return c[(Math.random() * c.length) | 0]; };
    if (guard) {
      sinceGuard = 0;
      const slot = pickSlot([0, 1, 2, 3]);
      raise(slot < 2 ? 0 : 1, slot, 'guard', 0.95);
      lastSlot = slot;
      guardVisual(true);
      announce('Deckung!', 'guard', 1050);
      live.textContent = 'Deckung';
      bx.sfx('buzz', 0.5);
    } else if (p > 0.3 && Math.random() < 0.2) {
      sinceGuard++;
      const life = lerp(1.6, 1.2, p);
      raise(0, pickSlot([0, 1]), 'hit', life);
      raise(1, pickSlot([2, 3]), 'hit', life);
      lastSlot = -1;
      bx.sfx('pop', 0.6);
    } else {
      sinceGuard++;
      const slot = pickSlot([0, 1, 2, 3]);
      raise(slot < 2 ? 0 : 1, slot, 'hit', lerp(1.3, 0.85, p));
      lastSlot = slot;
      bx.sfx('pop', 0.45);
    }
  }

  function scoreHit(side, c, stamp) {
    calls[side] = null;
    const rt = c.shownAt ? Math.max(0, stamp - c.shownAt) : null;
    S.combo++; S.best = Math.max(S.best, S.combo); S.hits++;
    const mult = multOf(S.combo), bonus = rt == null ? 0 : Math.round(clamp((900 - rt) / 600) * 100);
    const pts = (100 + bonus) * mult;
    S.score += pts;
    if (rt != null) { S.rts.push(rt); S.lastRt = rt; }
    const combo = S.combo;
    later(0.05, () => {
      const s = view.slots()[c.slot], g = view.gloveScreen(side);
      view.hit(side); view.shake(0.04);
      if (!env.reducedMotion) { freeze = 0.07; streaks.push({ x0: g.x, y0: g.y, x1: s.x, y1: s.y, t: 0 }); }
      impact(s.x, s.y, '#c2f970');
      pop(s.x, s.y - s.r * 1.2, `+${fmt(pts)}`, rt == null ? '' : `${Math.round(rt)} ms`);
      bx.sfx('punch', 0.9 + Math.min(0.4, combo / 30));
    });
    if (combo % 5 === 0 && multOf(combo) > multOf(combo - 1)) { announce(`×${mult} Combo`, 'note', 700); bx.sfx('success', 0.8); }
    hud(); bumpEl(comboVal, 1.45); bumpEl(scoreVal, 1.14);
  }

  function fault(side, c, stamp) {
    calls[side] = null;
    S.combo = 0; S.faults++; S.guardTotal++;
    S.score = Math.max(0, S.score - 150);
    lockUntil = stamp + 350;
    guardVisual(false);
    later(0.05, () => {
      const s = view.slots()[c.slot];
      view.hit(side); view.shake(0.09);
      impact(s.x, s.y, '#ff5141', 1.3);
      pop(s.x, s.y - s.r * 1.2, '−150', 'Deckung offen', '#ff6b5c');
      if (!env.reducedMotion) freeze = 0.12;
      stage.classList.add('is-fault');
      setTimeout(() => stage.classList.remove('is-fault'), 190);
      bx.shake(stage, 12); bx.sfx('punch', 0.7); bx.sfx('buzz', 1.3);
    });
    announce('Offen!', 'guard', 700);
    hud();
  }

  function whiff(x, y, stamp) {
    S.combo = 0; S.whiffs++;
    S.score = Math.max(0, S.score - 25);
    lockUntil = stamp + 200;
    pop(x, y, 'Daneben', '', '#9dab9f', 22);
    bx.sfx('whoosh', 0.6);
    hud();
  }

  function expire(side, c) {
    calls[side] = null;
    const s = view.slots()[c.slot];
    view.lower(side);
    if (c.type === 'guard') {
      S.combo++; S.best = Math.max(S.best, S.combo); S.guards++; S.guardTotal++;
      const pts = 150 * multOf(S.combo);
      S.score += pts;
      guardVisual(false);
      pop(s.x, s.y - s.r, `+${fmt(pts)}`, 'Gut gedeckt', '#63e3ff');
      bx.sfx('success', 0.7);
      bumpEl(comboVal, 1.45);
    } else {
      S.combo = 0; S.misses++;
      pop(s.x, s.y, 'Zu spät', '', '#ffc04d', 26);
      bx.sfx('whoosh', 0.8);
    }
    hud();
  }

  /* Ein Schlag: side 0 = links, 1 = rechts. slot gesetzt (Pratze/Taste) oder Zielpunkt x,y */
  function punch({ side, slot = null, x, y, stamp = performance.now() }) {
    if (!view.ready()) return;
    const slots = view.slots();
    if (slot == null && x == null) { const s = slots[side ? 2 : 1]; x = s.x; y = s.y + s.r * 0.6; }
    view.punch(side, slot != null ? { slot } : { x, y });
    const at = slot != null ? slots[slot] : { x, y };
    if (state === 'play') {
      if (stamp < lockUntil) return;
      const g = calls.findIndex((c) => c && c.type === 'guard');
      if (g >= 0) return fault(g, calls[g], stamp);
      const c = calls[side];
      if (c && c.slot === slot) return scoreHit(side, c, stamp);
      return whiff(at.x, at.y, stamp);
    }
    /* Aufwärmen ohne Wertung */
    const c = calls[side];
    if (state === 'idle' && c && c.slot === slot && c.type === 'hit') { calls[side] = null; idle.punched = true; demoImpact(side, slot, 0.9); bx.sfx('punch', 0.8); }
    else bx.sfx('whoosh', 0.35);
  }

  function demoImpact(side, slot, power) {
    later(0.055, () => {
      const s = view.slots()[slot];
      view.hit(side);
      if (power > 0.7) view.shake(0.025);
      impact(s.x, s.y, '#c2f970', power);
    });
  }

  /* ---------- Attraktion im Leerlauf (startet nie eine Runde) ---------- */
  function attract(dt) {
    if (!view.ready()) return;
    if (env.reducedMotion) {
      if (!calls[0]) { calls = [{ type: 'hit', slot: 1 }, { type: 'guard', slot: 2 }]; view.raise(0, 1, 'hit'); view.raise(1, 2, 'guard'); }
      return;
    }
    idle.t += dt;
    if (!idle.punched && idle.t > 0.55) {
      idle.punched = true;
      const side = idle.slot < 2 ? 0 : 1, c = calls[side];
      if (c && c.type === 'hit') { calls[side] = null; view.punch(side, { slot: idle.slot }); demoImpact(side, idle.slot, 0.55); }
    }
    if (calls.some((c) => c?.type === 'guard') && idle.t > 1.05) dropCalls();
    if (idle.t > 1.5) {
      idle.t = 0; idle.n++; dropCalls();
      idle.slot = [1, 2, 0, 3, 2, 1, 3, 0][idle.n % 8];
      const side = idle.slot < 2 ? 0 : 1, type = idle.n % 4 === 3 ? 'guard' : 'hit';
      calls[side] = { type, slot: idle.slot };
      view.raise(side, idle.slot, type);
      idle.punched = type === 'guard';
      if (type === 'guard') view.guard(0.5);
    }
  }

  /* ---------- Ablauf ---------- */
  function start() {
    S = { score: 0, combo: 0, best: 0, hits: 0, misses: 0, whiffs: 0, faults: 0, guards: 0, guardTotal: 0, rts: [], lastRt: null };
    gameT = 0; countT = 0; spawned = 0; sinceGuard = 0; lastSlot = -1; lastTick = 6; lockUntil = 0; freeze = 0;
    queue.length = pops.length = 0;
    dropCalls();
    startPanel.hidden = true; resultPanel.hidden = true; quitBtn.hidden = false;
    setState('count'); hud(); clock();
    stage.focus({ preventScroll: true });
    const r = stage.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight) stage.scrollIntoView({ block: 'center', behavior: env.reducedMotion ? 'auto' : 'smooth' });
    announce('3', '', 660); bx.sfx('tick', 2);
    live.textContent = 'Runde startet in drei Sekunden. Bei Rot nicht schlagen.';
  }

  function count(dt) {
    const prev = countT;
    countT += dt;
    const crossed = (v) => prev < v && countT >= v;
    if (crossed(0.7)) { announce('2', '', 660); bx.sfx('tick', 2); }
    if (crossed(1.4)) { announce('1', '', 660); bx.sfx('tick', 2); }
    if (crossed(2.1)) {
      announce('Los!', 'go', 600); bx.sfx('bell', 1); live.textContent = 'Los';
      setState('play'); nextSpawn = 0.25;
    }
  }

  function finish() {
    setState('end'); endT = 0; gameT = DURATION; clock();
    dropCalls();
    quitBtn.hidden = true;
    announce('Zeit!', '', 1100);
    bx.sfx('bell', 1.1); setTimeout(() => bx.sfx('bell', 0.9), 260);
  }

  function showResult() {
    setState('result');
    const rt = S.rts.length ? Math.round(S.rts.reduce((a, b) => a + b, 0) / S.rts.length) : null;
    const record = S.score > best;
    if (record) {
      best = S.score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* privat */ }
    }
    paintBest();
    const rank = S.score >= 22000 ? 'Blitzschnell.' : S.score >= 14000 ? 'Hellwach.' : S.score >= 7000 ? 'Im Rhythmus.' : 'Warm geworden.';
    $('.padgame-rank', root).textContent = rank;
    $('.padgame-newbest', root).hidden = !record;
    const set = (k, v) => { $(`[data-k="${k}"]`, resultPanel).textContent = v; };
    set('rt', rt == null ? '–' : `${rt} ms`);
    set('hits', `${S.hits}/${S.hits + S.misses}`);
    set('combo', S.best);
    set('guard', S.guardTotal ? `${S.guards}/${S.guardTotal}` : '–');
    resultPanel.hidden = false;
    again.disabled = true;
    const total = $('.padgame-final strong', root), score = S.score;
    total.textContent = env.reducedMotion ? fmt(score) : '0';
    if (!env.reducedMotion) {
      const t0 = performance.now();
      const up = (now) => {
        const k = clamp((now - t0) / 800);
        total.textContent = fmt(score * bx.ease.out(k));
        if (k < 1 && state === 'result') requestAnimationFrame(up);
      };
      requestAnimationFrame(up);
    }
    setTimeout(() => {
      again.disabled = false;
      if (state !== 'result') return;
      if (stage.contains(document.activeElement)) again.focus({ preventScroll: true });
      if (record) { const r = total.getBoundingClientRect(); bx.burst(r.left + r.width / 2, r.top + r.height / 2, { color: '#ffc04d', count: 44, power: 1 }); bx.sfx('success'); }
    }, 650);
    live.textContent = `Runde beendet: ${fmt(S.score)} Punkte, ${S.hits} Treffer${rt == null ? '' : `, mittlere Reaktionszeit ${rt} Millisekunden`}.`;
  }

  function quit() {
    dropCalls();
    queue.length = 0;
    setState('idle'); idle.t = 1; callEl.getAnimations().forEach((a) => a.cancel());
    startPanel.hidden = false; resultPanel.hidden = true; quitBtn.hidden = true;
    $('.padgame-go', root).focus({ preventScroll: true });
  }

  stage.__dbg = () => ({ calls, state, gameT, S, slots: view.slots() });
  /* ---------- Eingaben ---------- */
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, .padgame-panel') || state === 'result' || !view.ready()) return;
    const r = stage.getBoundingClientRect(), x = e.clientX - r.left - stage.clientLeft, y = e.clientY - r.top - stage.clientTop;
    const slots = view.slots();
    let slot = null, near = Infinity;
    slots.forEach((s, i) => {
      const d = Math.hypot(x - s.x, (y - s.y) / 1.15) / s.r;
      const active = calls[i < 2 ? 0 : 1]?.slot === i;
      /* aktive Pratzen haben eine großzügigere Trefferfläche */
      if (d < (active ? 1.6 : 1.1) && d - (active ? 0.6 : 0) < near) { near = d - (active ? 0.6 : 0); slot = i; }
    });
    const side = slot != null ? (slot < 2 ? 0 : 1) : (x < fx.w / 2 ? 0 : 1);
    if (state === 'play' || state === 'count') stage.focus({ preventScroll: true });
    punch({ side, slot, x, y, stamp: e.timeStamp });
  });
  stage.addEventListener('contextmenu', (e) => { if (state !== 'idle' && state !== 'result') e.preventDefault(); });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !visible) return;
    const running = state === 'count' || state === 'play';
    if (running && e.key === 'Escape') { e.preventDefault(); quit(); return; }
    if (running && e.key === ' ' && document.activeElement === stage) { e.preventDefault(); return; } // Seite nicht wegscrollen
    if (!running && !(state === 'idle' && stage.contains(document.activeElement))) return;
    const k = e.key.toLowerCase();
    let side, slot = null;
    if (k in KEY_SIDE) { side = KEY_SIDE[k]; slot = calls[side]?.slot ?? null; }
    else if (k in KEY_SLOT) { slot = KEY_SLOT[k]; side = slot < 2 ? 0 : 1; }
    else return;
    e.preventDefault();
    if (!e.repeat) punch({ side, slot, stamp: e.timeStamp });
  });

  $('.padgame-go', root).addEventListener('click', start);
  again.addEventListener('click', start);
  quitBtn.addEventListener('click', quit);

  /* ---------- Effektebene ---------- */
  function drawMarkers(ctx) {
    if (state !== 'count' && state !== 'play') return;
    const slots = view.slots();
    slots.forEach((s, i) => {
      const c = calls[i < 2 ? 0 : 1], on = c?.slot === i;
      if (!on) {
        ctx.setLineDash([4, 9]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(238,243,234,.16)';
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 1.15, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      } else if (state === 'play') {
        const left = clamp((c.exp - gameT) / c.life);
        ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.strokeStyle = c.type === 'guard' ? '#63e3ff' : left < 0.35 ? '#ffc04d' : 'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 1.28, s.r * 1.42, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
      }
      if (!env.coarse) {
        const y = s.y + s.r * 1.72;
        ctx.fillStyle = on ? '#eef3ea' : 'rgba(10,16,14,.7)';
        ctx.strokeStyle = 'rgba(238,243,234,.3)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(s.x - 11, y - 11, 22, 22, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = on ? '#0a100e' : '#9dab9f'; ctx.font = '800 12px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), s.x, y + 0.5);
      }
    });
  }

  function drawFx(ctx, dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    /* Schlagschlieren */
    for (let i = streaks.length - 1; i >= 0; i--) {
      const s = streaks[i];
      if ((s.t += dt) > 0.14) { streaks.splice(i, 1); continue; }
      const k = 1 - s.t / 0.14, dx = s.x1 - s.x0, dy = s.y1 - s.y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      for (const [o, from] of [[-22, 0.45], [0, 0.3], [24, 0.55]]) {
        const ax = s.x0 + dx * from + nx * o, ay = s.y0 + dy * from + ny * o, bx2 = s.x0 + dx * 0.86 + nx * o * 0.35, by2 = s.y0 + dy * 0.86 + ny * o * 0.35;
        const g = ctx.createLinearGradient(ax, ay, bx2, by2);
        g.addColorStop(0, 'rgba(194,249,112,0)'); g.addColorStop(1, `rgba(240,255,220,${0.5 * k})`);
        ctx.strokeStyle = g; ctx.lineWidth = 5 * k + 1;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke();
      }
    }
    /* Einschlag: Stern + Druckwelle */
    for (let i = impacts.length - 1; i >= 0; i--) {
      const p = impacts[i];
      if ((p.t += dt) > 0.34) { impacts.splice(i, 1); continue; }
      const k = p.t / 0.34, R = Math.min(fx.w, fx.h) * 0.088 * p.power;
      if (p.t < 0.13) {
        const a = 1 - p.t / 0.13;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R * 1.4);
        g.addColorStop(0, `rgba(255,255,255,${0.22 * a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.4, 0, Math.PI * 2); ctx.fill();
        /* Zackenkranz mit freier Mitte, damit der Handschuh sichtbar bleibt */
        ctx.fillStyle = p.color; ctx.globalAlpha = a;
        const out = 1 + (p.t / 0.13) * 0.35;
        for (let j = 0; j < 11; j++) {
          const ang = (j / 11) * Math.PI * 2 + p.x, r0 = R * 0.95 * out, r1 = R * (1.45 + ((j * 7) % 5) * 0.16) * out;
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(ang - 0.11) * r0, p.y + Math.sin(ang - 0.11) * r0);
          ctx.lineTo(p.x + Math.cos(ang) * r1, p.y + Math.sin(ang) * r1);
          ctx.lineTo(p.x + Math.cos(ang + 0.11) * r0, p.y + Math.sin(ang + 0.11) * r0);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = p.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 6 * (1 - k);
      ctx.beginPath(); ctx.arc(p.x, p.y, R * (0.5 + 1.9 * bx.ease.out(k)), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      if ((p.t += dt) > p.life) { sparks.splice(i, 1); continue; }
      const drag = Math.exp(-5 * dt);
      p.vx *= drag; p.vy = p.vy * drag + 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.t / p.life;
      ctx.strokeStyle = p.color; ctx.globalAlpha = k; ctx.lineWidth = p.w * k;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
    }
    ctx.restore();
  }

  function drawPops(ctx, dt) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    const small = fx.w < 600 ? 0.84 : 1;
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      if ((p.t += dt) > 0.85) { pops.splice(i, 1); continue; }
      const k = p.t / 0.85, grow = env.reducedMotion ? 1 : 1 + 0.5 * Math.max(0, 1 - p.t / 0.12);
      const x = clamp(p.x, 56, fx.w - 56), y = Math.max(108, p.y) - bx.ease.out(k) * 34;
      ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(5,9,8,.85)';
      ctx.font = `800 ${Math.round(p.size * small * grow)}px Manrope, system-ui, sans-serif`;
      ctx.strokeText(p.text, x, y); ctx.fillStyle = p.color; ctx.fillText(p.text, x, y);
      if (p.sub) {
        ctx.font = `700 ${Math.round(14 * small)}px Manrope, system-ui, sans-serif`;
        ctx.strokeText(p.sub, x, y + 19); ctx.fillStyle = '#eef3ea'; ctx.fillText(p.sub, x, y + 19);
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- Hauptschleife ---------- */
  bx.loop(stage, (dt, t) => {
    const now = performance.now(), real = lastNow ? (now - lastNow) / 1000 : dt;
    lastNow = now;

    if (state === 'idle') attract(dt);
    else if (state === 'count') count(Math.min(real, 0.1));
    else if (state === 'play') {
      if (real > 0.45) {
        /* Pause (weggescrollt / Tab gewechselt): offene Pratzen verfallen ohne Wertung */
        dropCalls(); nextSpawn = gameT + 0.8; announce('Weiter!', 'go');
      } else gameT += Math.min(real, 0.1);
      for (let side = 0; side < 2; side++) if (calls[side] && gameT >= calls[side].exp) expire(side, calls[side]);
      if (gameT >= DURATION) finish();
      else if (!calls[0] && !calls[1]) {
        const p = gameT / DURATION;
        if (nextSpawn == null) nextSpawn = gameT + rand(lerp(0.34, 0.16, p), lerp(0.6, 0.3, p));
        else if (gameT >= nextSpawn && DURATION - gameT > 0.55) { nextSpawn = null; spawn(); }
      }
      clock();
    } else if (state === 'end' && (endT += Math.min(real, 0.1)) > 1.15) showResult();

    let adt = dt;
    if (freeze > 0) { freeze -= dt; adt = 0; }
    for (let i = queue.length - 1; i >= 0; i--) if ((queue[i].s -= dt) <= 0) queue.splice(i, 1)[0].fn();

    const { ctx } = fx;
    ctx.clearRect(0, 0, fx.w, fx.h);
    if (!flat) view.frame(adt, t);
    drawMarkers(ctx);
    if (flat) view.frame(adt, t, ctx);
    /* Reaktionszeit läuft ab dem ersten gezeichneten Bild der Pratze */
    for (const c of calls) if (c && !c.shownAt) c.shownAt = performance.now();
    drawFx(ctx, adt);
    drawPops(ctx, adt);
  });
}
