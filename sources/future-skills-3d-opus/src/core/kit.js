// Gemeinsames 3D-Kit „Lichtkegel“: nächtlicher Museumssaal, Taschenlampe, Gips-Büsten.
// Alles prozedural (keine Bilddateien). Siehe CONTRACT.md §5.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const PALETTE = {
  night: '#070b14',
  night2: '#0e1424',
  ink: '#f4efe6',
  plaster: '#e8e0d0',
  light: '#ffe15a',
  lightWarm: '#ffe7a3',
  dust: '#8b93a7',
  wall: '#121a2c',
  floor: '#0b1120',
};

// ---------- Materialien ----------
let plasterNormal = null;
function plasterNormalMap() {
  if (plasterNormal) return plasterNormal;
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  let s = 1234567;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const h = new Float32Array(N * N);
  for (let i = 0; i < h.length; i++) h[i] = r();
  // weichzeichnen
  for (let k = 0; k < 2; k++) {
    const c = h.slice();
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let a = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += c[((y + dy + N) % N) * N + ((x + dx + N) % N)];
        h[y * N + x] = a / 9;
      }
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)]) * 3;
      const dy = (h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x]) * 3;
      const l = Math.hypot(dx, dy, 1);
      data[i * 4] = (-dx / l * 0.5 + 0.5) * 255;
      data[i * 4 + 1] = (-dy / l * 0.5 + 0.5) * 255;
      data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255;
      data[i * 4 + 3] = 255;
    }
  plasterNormal = new THREE.DataTexture(data, N, N);
  plasterNormal.wrapS = plasterNormal.wrapT = THREE.RepeatWrapping;
  plasterNormal.repeat.set(3, 3);
  plasterNormal.generateMipmaps = true;
  plasterNormal.minFilter = THREE.LinearMipmapLinearFilter;
  plasterNormal.needsUpdate = true;
  return plasterNormal;
}

/** Gips/Marmor-Material. opts: { color, roughness, tone } (tone 0..1 = wärmer) */
export function plaster(opts = {}) {
  const c = new THREE.Color(opts.color || PALETTE.plaster);
  if (opts.tone) c.lerp(new THREE.Color('#f1d9b0'), opts.tone);
  return new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: opts.roughness ?? 0.72,
    metalness: 0,
    sheen: 0.4,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color('#fff6e8'),
    normalMap: plasterNormalMap(),
    normalScale: new THREE.Vector2(0.25, 0.25),
    envMapIntensity: 0.35,
  });
}

export function darkMaterial(color = PALETTE.wall, roughness = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: 0.25 });
}

// ---------- Saal ----------
/**
 * Dunkler Museumssaal: glänzender Boden, Rückwand mit Sockelleiste, Seitenwände.
 * Boden bei y=0, Rückwand bei z=-d/2. @returns Group (userData.floor, userData.walls)
 */
export function room(scene, opts = {}) {
  const { w = 14, d = 12, h = 6, floorColor = PALETTE.floor, wallColor = PALETTE.wall, sides = true } = opts;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshPhysicalMaterial({ color: floorColor, roughness: 0.32, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.5 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  g.add(floor);
  const wallMat = darkMaterial(wallColor, 0.92);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
  back.position.set(0, h / 2, -d / 2);
  back.receiveShadow = true;
  g.add(back);
  const skirting = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, 0.04), darkMaterial('#1b2540', 0.6));
  skirting.position.set(0, 0.09, -d / 2 + 0.02);
  g.add(skirting);
  const walls = [back];
  if (sides) {
    for (const sgn of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wallMat);
      s.rotation.y = -sgn * Math.PI / 2;
      s.position.set((sgn * w) / 2, h / 2, 0);
      s.receiveShadow = true;
      g.add(s);
      walls.push(s);
    }
  }
  g.userData.floor = floor;
  g.userData.walls = walls;
  scene.add(g);
  return g;
}

/** Sockel (abgerundet). Oberkante bei y = h. */
export function pedestal(opts = {}) {
  const { h = 1.0, w = 0.62, d = w, color = '#d9d1c1', dark = false } = opts;
  const mat = dark ? darkMaterial('#1a2238', 0.55) : plaster({ color, roughness: 0.8 });
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.025), mat);
  m.position.y = h / 2;
  m.castShadow = true;
  m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  g.userData.top = h;
  return g;
}

/** Glasvitrine mit Sockel. Innenboden bei y = base. */
export function vitrine(opts = {}) {
  const { w = 1.1, h = 0.8, d = 0.8, base = 0.95 } = opts;
  const g = new THREE.Group();
  const ped = pedestal({ h: base, w: w + 0.06, d: d + 0.06, dark: true });
  g.add(ped);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshPhysicalMaterial({ color: '#cfe3ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: THREE.DoubleSide }),
  );
  glass.position.y = base + h / 2;
  glass.renderOrder = 5;
  g.add(glass);
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#b8bcc6', roughness: 0.3, metalness: 0.9 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: '#c9ced8', transparent: true, opacity: 0.55 }));
  edges.position.copy(glass.position);
  g.add(edges);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.02, d + 0.02), edgeMat);
  top.position.y = base + h;
  g.add(top);
  g.userData.base = base;
  g.userData.glass = glass;
  return g;
}

// ---------- Büsten ----------
function headGeometry() {
  const geo = new THREE.SphereGeometry(0.2, 64, 48);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y / 0.2; // -1..1
    v.y *= 1.2;
    // Kinn/Kiefer schmaler
    if (y < 0) {
      const k = 1 - 0.28 * Math.pow(-y, 1.4);
      v.x *= k;
      v.z *= k * (v.z > 0 ? 1.02 : 0.95);
    }
    // Hinterkopf voller, Gesicht flacher
    if (v.z < 0) v.z *= 1.12;
    else v.z *= 0.9;
    // Augenhöhlen (sanfte Mulden)
    for (const sx of [-1, 1]) {
      const dx = v.x - sx * 0.072;
      const dy = v.y - 0.035;
      const dz = v.z - 0.17;
      const dd = dx * dx * 1.2 + dy * dy * 2.2 + dz * dz;
      v.z -= 0.022 * Math.exp(-dd / 0.0016);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function torsoGeometry() {
  const pts = [];
  const prof = [
    [0.0, 0.0], [0.17, 0.0], [0.18, 0.035], [0.13, 0.07], [0.15, 0.1], // kleiner Fuß
    [0.3, 0.14], [0.41, 0.22], [0.45, 0.32], [0.43, 0.41], [0.35, 0.47], [0.2, 0.51], [0.1, 0.525], [0.0, 0.53],
  ];
  prof.forEach(([x, y]) => pts.push(new THREE.Vector2(x, y)));
  const geo = new THREE.LatheGeometry(pts, 64);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const flat = y > 0.12 ? 0.46 : 0.9;
    p.setZ(i, p.getZ(i) * flat);
    if (y > 0.12) p.setX(i, p.getX(i) * 1.22);
  }
  geo.computeVertexNormals();
  return geo;
}

const FIGURES = {
  schuelerin: { label: 'die Schülerin', tone: 0.0 },
  lehrer: { label: 'der Lehrer', tone: 0.05 },
  aufsicht: { label: 'die Aufsicht', tone: 0.12 },
  direktorin: { label: 'die Direktorin', tone: 0.02 },
};
export const FIGURE_KEYS = Object.keys(FIGURES);
export const FIGURE_LABELS = Object.fromEntries(Object.entries(FIGURES).map(([k, v]) => [k, v.label]));

/**
 * Gips-Büste einer Figur. Höhe ≈ 1 (Fuß bei y=0), Gesicht blickt nach +Z.
 * @param {'schuelerin'|'lehrer'|'aufsicht'|'direktorin'} key
 */
export function bust(key = 'schuelerin', opts = {}) {
  const f = FIGURES[key] || FIGURES.schuelerin;
  const mat = opts.material || plaster({ tone: opts.tone ?? f.tone });
  const g = new THREE.Group();
  const add = (geo, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], m = mat) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.scale.set(...scl);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  add(torsoGeometry());
  add(new THREE.CylinderGeometry(0.082, 0.1, 0.2, 32), [0, 0.6, -0.01]);
  const head = add(headGeometry(), [0, 0.82, 0]);
  // Nase, Brauen, Lippen, Ohren
  add(new THREE.ConeGeometry(0.03, 0.08, 20), [0, 0.835, 0.172], [Math.PI / 2 - 0.25, 0, 0], [1, 1, 0.8]);
  for (const sx of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.012, 0.05, 6, 12), [sx * 0.07, 0.895, 0.15], [0, 0, Math.PI / 2 - sx * 0.08]);
    add(new THREE.SphereGeometry(0.035, 20, 16), [sx * 0.178, 0.83, -0.01], [0, 0, 0], [0.45, 1, 0.75]);
    // Augenlider (ruhig, gesenkt)
    add(new THREE.SphereGeometry(0.022, 20, 12), [sx * 0.07, 0.858, 0.142], [0, 0, 0], [1.25, 0.55, 0.6]);
  }
  add(new THREE.CapsuleGeometry(0.01, 0.05, 6, 12), [0, 0.755, 0.162], [0, 0, Math.PI / 2], [1, 1, 0.8]);

  const hairMat = opts.hairMaterial || plaster({ tone: (opts.tone ?? f.tone) + 0.08, roughness: 0.85 });
  const cap = (scale, tilt = 0, cut = 0.55) =>
    add(new THREE.SphereGeometry(0.212, 48, 32, 0, Math.PI * 2, 0, Math.PI * cut), [0, 0.845, -0.01], [tilt, 0, 0], scale, hairMat);

  if (key === 'schuelerin') {
    // Kapuze: Schale um Hinterkopf + Kragen, Kopfhörer um den Hals
    add(new THREE.SphereGeometry(0.255, 48, 32, Math.PI * 0.9, Math.PI * 1.2, 0, Math.PI * 0.7), [0, 0.835, -0.03], [0, 0, 0], [1.0, 1.15, 1.05], hairMat);
    add(new THREE.TorusGeometry(0.2, 0.05, 16, 48), [0, 0.57, 0], [Math.PI / 2, 0, 0], [1.25, 0.8, 1], hairMat);
    const hp = new THREE.MeshStandardMaterial({ color: '#2a3350', roughness: 0.4, metalness: 0.3 });
    add(new THREE.TorusGeometry(0.13, 0.014, 12, 48, Math.PI), [0, 0.6, 0.06], [-Math.PI / 2 + 0.25, 0, 0], [1, 1, 1], hp);
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 24), [sx * 0.13, 0.6, 0.06], [0, 0, Math.PI / 2], [1, 1, 1], hp);
  } else if (key === 'lehrer') {
    cap([1.02, 0.9, 1.04], -0.15, 0.42);
    const gm = new THREE.MeshStandardMaterial({ color: '#c7b06d', roughness: 0.25, metalness: 0.85 });
    for (const sx of [-1, 1]) {
      add(new THREE.TorusGeometry(0.043, 0.006, 10, 40), [sx * 0.07, 0.86, 0.182], [0, 0, 0], [1, 0.82, 1], gm);
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 8), [sx * 0.14, 0.865, 0.1], [Math.PI / 2, 0, 0], [1, 1, 1], gm);
    }
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8), [0, 0.87, 0.186], [0, 0, Math.PI / 2], [1, 1, 1], gm);
    // Klemmbrett-Kante vor der Brust
    add(new RoundedBoxGeometry(0.26, 0.2, 0.02, 2, 0.008), [0.12, 0.33, 0.24], [-0.25, -0.3, 0.1], [1, 1, 1], hairMat);
  } else if (key === 'aufsicht') {
    cap([1.03, 0.95, 1.05], -0.1, 0.5);
    add(new THREE.SphereGeometry(0.085, 32, 24), [0, 0.95, -0.2], [0, 0, 0], [1, 0.9, 0.9], hairMat);
    const km = new THREE.MeshStandardMaterial({ color: '#d2b46a', roughness: 0.3, metalness: 0.9 });
    add(new THREE.TorusGeometry(0.035, 0.007, 10, 32), [0.16, 0.36, 0.215], [0.2, 0.4, 0], [1, 1, 1], km);
    add(new RoundedBoxGeometry(0.018, 0.07, 0.008, 2, 0.003), [0.17, 0.31, 0.22], [0.1, 0.3, 0.3], [1, 1, 1], km);
    add(new RoundedBoxGeometry(0.018, 0.06, 0.008, 2, 0.003), [0.145, 0.315, 0.222], [0.1, 0.3, -0.25], [1, 1, 1], km);
  } else if (key === 'direktorin') {
    add(new THREE.SphereGeometry(0.225, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.62), [0, 0.835, -0.02], [-0.12, 0, 0], [1.06, 1.0, 1.08], hairMat);
    for (const sx of [-1, 1]) {
      add(new RoundedBoxGeometry(0.11, 0.3, 0.02, 2, 0.008), [sx * 0.11, 0.33, 0.21], [-0.35, 0, sx * 0.42], [1, 1, 1], hairMat);
    }
  }
  g.userData.key = key;
  g.userData.label = f.label;
  g.userData.head = head;
  if (opts.scale) g.scale.setScalar(opts.scale);
  return g;
}

// ---------- Text im Raum ----------
/**
 * Museumsschild als Plane mit Canvas-Textur. Breite w (Welt), Höhe ergibt sich aus Text.
 * opts: { w, size (px in Textur), color, bg, font: 'display'|'sans', align, pad }
 * Rückgabe: Mesh mit userData.setText(text)
 */
export function label3D(text, opts = {}) {
  const { w = 1.2, size = 64, color = PALETTE.ink, bg = 'rgba(7,11,20,0)', font = 'sans', align = 'left', pad = 28, weight = font === 'sans' ? 600 : 400 } = opts;
  const canvas = document.createElement('canvas');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  const fam = font === 'display' ? "'Instrument Serif', Georgia, serif" : "'Inter Tight Variable', system-ui, sans-serif";
  const draw = (t) => {
    const W = 1024;
    const ctx = canvas.getContext('2d');
    ctx.font = `${weight} ${size}px ${fam}`;
    const maxW = W - pad * 2;
    const lines = [];
    String(t).split('\n').forEach((para) => {
      let line = '';
      para.split(' ').forEach((word) => {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxW && line) {
          lines.push(line);
          line = word;
        } else line = test;
      });
      lines.push(line);
    });
    const lh = size * 1.18;
    const H = Math.ceil(lines.length * lh + pad * 2);
    canvas.width = W;
    canvas.height = H;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.font = `${weight} ${size}px ${fam}`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    ctx.textAlign = align;
    const x = align === 'center' ? W / 2 : align === 'right' ? W - pad : pad;
    lines.forEach((l, i) => ctx.fillText(l, x, pad + i * lh + size * 0.05));
    tex.needsUpdate = true;
    mesh.scale.set(w, (w * H) / W, 1);
  };
  draw(text);
  document.fonts?.ready?.then(() => draw(mesh.userData.text));
  mesh.userData.text = text;
  mesh.userData.setText = (t) => {
    mesh.userData.text = t;
    draw(t);
  };
  return mesh;
}

// ---------- Staub im Licht ----------
export function dust(scene, opts = {}) {
  const { count = 600, box = [10, 5, 8], center = [0, 2.5, 0], size = 0.02, opacity = 0.55 } = opts;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = center[0] + (Math.random() - 0.5) * box[0];
    pos[i * 3 + 1] = center[1] + (Math.random() - 0.5) * box[1];
    pos[i * 3 + 2] = center[2] + (Math.random() - 0.5) * box[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g2 = c.getContext('2d');
  const grd = g2.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = grd;
  g2.fillRect(0, 0, 32, 32);
  const mat = new THREE.PointsMaterial({ size, map: new THREE.CanvasTexture(c), color: PALETTE.lightWarm, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  const base = pos.slice();
  pts.userData.update = (t) => {
    const a = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      a[i * 3] = base[i * 3] + Math.sin(t * 0.15 + i) * 0.08;
      a[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.11 + i * 1.7) * 0.12;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return pts;
}

// ---------- Taschenlampe ----------
const coneVS = /* glsl */ `
  varying float vAlong; varying vec3 vN; varying vec3 vV;
  void main(){
    vAlong = uv.y;
    vec4 mv = modelViewMatrix * vec4(position,1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const coneFS = /* glsl */ `
  uniform vec3 uColor; uniform float uOpacity;
  varying float vAlong; varying vec3 vN; varying vec3 vV;
  void main(){
    float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
    float fall = pow(vAlong, 1.35) * smoothstep(0.0, 0.1, vAlong);
    float a = edge * fall * uOpacity;
    gl_FragColor = vec4(uColor * a, a);
  }`;

/**
 * Taschenlampe, die dem Pointer folgt.
 * @param ctx  Folien-ctx (für reducedMotion)
 * @param o { scene, camera, host, targets?: Object3D[], origin?: Vector3, intensity?, color?, angle?, autoSweep?: {center:Vector3, radius:[x,z]|number}, plane?: {normal, constant} }
 */
export function torch(ctx, o) {
  const { scene, camera, host } = o;
  const color = new THREE.Color(o.color || PALETTE.lightWarm);
  const spot = new THREE.SpotLight(color, o.intensity ?? 60, o.distance ?? 0, o.angle ?? 0.32, o.penumbra ?? 0.55, 1.6);
  spot.castShadow = o.shadow !== false;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0005;
  spot.shadow.normalBias = 0.02;
  spot.shadow.camera.near = 0.3;
  spot.shadow.camera.far = 40;
  const origin = (o.origin || new THREE.Vector3(0, 3.2, 6)).clone();
  spot.position.copy(origin);
  scene.add(spot, spot.target);

  const coneGeo = new THREE.CylinderGeometry(0.012, 1, 1, 128, 1, true);
  coneGeo.translate(0, -0.5, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(o.coneColor || '#fff4d6') }, uOpacity: { value: o.coneOpacity ?? 0.22 } },
    vertexShader: coneVS,
    fragmentShader: coneFS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.renderOrder = 10;
  cone.frustumCulled = false;
  cone.visible = o.cone !== false;
  scene.add(cone);

  const sweepC = (o.autoSweep?.center || new THREE.Vector3(0, 0.8, 0)).clone();
  const sweepR = o.autoSweep?.radius ?? [2.2, 0.8];
  const rx = Array.isArray(sweepR) ? sweepR[0] : sweepR;
  const rz = Array.isArray(sweepR) ? sweepR[1] : sweepR * 0.4;
  const aim = sweepC.clone();
  const want = sweepC.clone();
  const plane = o.plane ? new THREE.Plane(o.plane.normal, o.plane.constant) : new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let lastInput = -1e9;
  let enabled = true;
  let t = 0;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitP = new THREE.Vector3();

  const onMove = (e) => {
    if (!enabled) return;
    const r = host.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = o.targets ? ray.intersectObjects(o.targets, true) : [];
    if (hits[0]) want.copy(hits[0].point);
    else if (ray.ray.intersectPlane(plane, hitP)) want.copy(hitP);
    lastInput = performance.now();
  };
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerdown', onMove);

  const api = {
    spot,
    cone,
    get aim() {
      return aim;
    },
    /** Ziel direkt setzen (z. B. per Klick/Story). hold: ms ohne Auto-Schwenk */
    aimAt(v, hold = 6000) {
      want.copy(v);
      lastInput = performance.now() + hold - 4000;
    },
    /** 0..1: wie stark liegt das Objekt im Lichtkegel */
    lit(obj) {
      const p = obj.getWorldPosition ? obj.getWorldPosition(new THREE.Vector3()) : obj;
      const dir = new THREE.Vector3().subVectors(aim, spot.position).normalize();
      const to = new THREE.Vector3().subVectors(p, spot.position).normalize();
      const ang = Math.acos(THREE.MathUtils.clamp(dir.dot(to), -1, 1));
      return THREE.MathUtils.clamp(1 - ang / (spot.angle * 1.05), 0, 1);
    },
    setEnabled(v) {
      enabled = v;
      spot.visible = v;
      cone.visible = v && o.cone !== false;
    },
    setOrigin(v) {
      origin.copy(v);
    },
    update(dt) {
      t += dt;
      const idle = performance.now() - lastInput > 4000;
      if (idle && o.autoSweep !== false) {
        if (ctx?.reducedMotion) want.copy(sweepC);
        else want.set(sweepC.x + Math.sin(t * 0.35) * rx, sweepC.y + Math.sin(t * 0.7) * 0.15, sweepC.z + Math.cos(t * 0.27) * rz);
      }
      const k = 1 - Math.exp(-(ctx?.reducedMotion ? 20 : 7) * dt);
      aim.lerp(want, k);
      spot.position.lerp(origin, k);
      spot.target.position.copy(aim);
      spot.target.updateMatrixWorld();
      const len = spot.position.distanceTo(aim) * 1.08;
      const rad = Math.tan(spot.angle) * len;
      cone.position.copy(spot.position);
      cone.lookAt(aim);
      cone.scale.set(rad, rad, len);
    },
    dispose() {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerdown', onMove);
    },
  };
  api.update(1);
  return api;
}

/** 2D-Taschenlampe ohne WebGL: Element bekommt Klasse .fb-torch und folgt dem Pointer. */
export function fallbackTorch(el, opts = {}) {
  el.classList.add('fb-torch');
  if (opts.radius) el.style.setProperty('--fb-r', `${opts.radius}px`);
  let raf = 0;
  let t = 0;
  let last = -1e9;
  const set = (x, y) => {
    el.style.setProperty('--fx', `${x}px`);
    el.style.setProperty('--fy', `${y}px`);
  };
  const mv = (e) => {
    const r = el.getBoundingClientRect();
    set(e.clientX - r.left, e.clientY - r.top);
    last = performance.now();
  };
  el.addEventListener('pointermove', mv);
  el.addEventListener('pointerdown', mv);
  const reduced = document.documentElement.classList.contains('reduced');
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (performance.now() - last < 4000) return;
    t += 0.016;
    const r = el.getBoundingClientRect();
    if (reduced) set(r.width * 0.5, r.height * 0.5);
    else set(r.width * (0.5 + Math.sin(t * 0.4) * 0.3), r.height * (0.52 + Math.sin(t * 0.8) * 0.12));
  };
  tick();
  return () => {
    cancelAnimationFrame(raf);
    el.removeEventListener('pointermove', mv);
    el.removeEventListener('pointerdown', mv);
    el.classList.remove('fb-torch');
  };
}

// ---------- Helfer ----------
export function pick(event, host, camera, objects) {
  const r = host.getBoundingClientRect();
  const p = new THREE.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(p, camera);
  return ray.intersectObjects(objects, true)[0] || null;
}

export function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Weiche Bodenschatten-Scheibe (Kontaktschatten) unter Objekten. */
export function contactShadow(radius = 0.5, opacity = 0.5) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, `rgba(0,0,0,${opacity})`);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  return m;
}
