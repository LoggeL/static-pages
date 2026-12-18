// S02 · WebGL-Szene: Blick in den nächtlichen Saal. Eine Schulklasse rauscht als
// Lichtspur (Langzeitbelichtung) an den Exponaten vorbei, die Direktorin (Büste)
// schaut zu. Vorne drei anfassbare Optionen auf Sockeln.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, torch, bust, pedestal, plaster, room, vitrine, pick, damp, dust, contactShadow, darkMaterial } from '../core/kit.js';

const KEYS = ['schilder', 'verbot', 'fragen'];
const PLINTH_H = 0.74;
const OBJ_SCALE = 1.55;
const OPT = {
  schilder: new THREE.Vector3(-2.2, 0, 4.45),
  verbot: new THREE.Vector3(0, 0, 4.2),
  fragen: new THREE.Vector3(2.2, 0, 4.45),
};
const DIR_POS = new THREE.Vector3(4.15, 0, 0.6);
const DIR_PED = 1.12;
const STREAM_LOOK = new THREE.Vector3(-1.4, 1.1, 1.2);
const FACE_LOOK = new THREE.Vector3(-0.8, 1.2, 6.5);

// ---------- kleine Helfer ----------
const rand = (() => {
  let s = 20260218;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
})();
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function canvasTex(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}
function shadowed(o, cast = true, receive = true) {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
  return o;
}

// ---------- Silhouetten der Klasse (Profil, läuft nach links) ----------
function silhouetteTex(variant) {
  return canvasTex(160, 320, (g, W, H) => {
    const draw = (gg) => {
      gg.fillStyle = gg.strokeStyle = '#fff';
      gg.lineCap = gg.lineJoin = 'round';
      const st = (pts, w) => {
        gg.lineWidth = w;
        gg.beginPath();
        gg.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) gg.lineTo(pts[i], pts[i + 1]);
        gg.stroke();
      };
      const lean = variant === 2 ? 6 : 0;
      // Kopf
      gg.beginPath();
      gg.ellipse(74 - lean, 46, 19, 21, 0, 0, Math.PI * 2);
      gg.fill();
      // Rumpf
      st([80 - lean, 76, 84, 160], 34);
      // Rucksack / Tasche
      if (variant !== 3) {
        gg.beginPath();
        gg.roundRect(98 - lean, 74, 28, 66, 10);
        gg.fill();
      } else {
        st([84, 82, 100, 150], 6);
        gg.beginPath();
        gg.roundRect(92, 146, 30, 22, 5);
        gg.fill();
      }
      // Haare / Mütze / Kapuze
      if (variant === 0) {
        gg.beginPath();
        gg.ellipse(96 - lean, 50, 9, 18, 0.5, 0, Math.PI * 2);
        gg.fill();
      } else if (variant === 1) {
        gg.beginPath();
        gg.ellipse(66, 30, 26, 7, -0.1, 0, Math.PI * 2);
        gg.fill();
      } else if (variant === 2) {
        gg.beginPath();
        gg.ellipse(76 - lean, 44, 24, 26, 0, 0, Math.PI * 2);
        gg.fill();
      }
      // Arme
      st([78 - lean, 88, 62, 124, 52, 150], 12);
      st([86 - lean, 88, 100, 122, 108, 146], 10);
      // Beine im Schritt
      st([80, 158, 60, 222, 46, 290], 17);
      st([86, 158, 104, 220, 116, 286], 16);
      st([40, 292, 56, 294], 10);
      st([112, 288, 126, 292], 10);
    };
    // weich + scharf überlagert (Langzeitbelichtungs-Anmutung)
    try {
      g.filter = 'blur(7px)';
      g.globalAlpha = 0.9;
      draw(g);
      g.filter = 'none';
    } catch {
      /* ohne Canvas-Filter */
    }
    g.globalAlpha = 0.85;
    draw(g);
  });
}

// ---------- Lichtspur-Shader ----------
const trailVS = /* glsl */ `
  attribute float aA; attribute float aV; attribute float aSeed;
  varying float vA; varying float vV; varying float vSeed; varying float vU;
  void main(){
    vA = aA; vV = aV; vSeed = aSeed; vU = uv.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const trailFS = /* glsl */ `
  uniform float uOpacity; uniform float uFloor;
  varying float vA; varying float vV; varying float vSeed; varying float vU;
  void main(){
    float prof;
    if (uFloor > 0.5) {
      prof = pow(1.0 - abs(vV * 2.0 - 1.0), 2.2);
    } else {
      float body = smoothstep(0.02, 0.32, vV) * (1.0 - smoothstep(0.78, 1.0, vV));
      float head = exp(-pow((vV - 0.9) * 9.0, 2.0)) * 0.7;
      float legs = (1.0 - smoothstep(0.0, 0.45, vV)) * 0.35;
      // feine Linien parallel zur Bewegung (Langzeitbelichtung)
      float lines = 0.55 + 0.45 * sin(vV * 95.0 + vSeed * 17.0) * sin(vV * 31.0 + vSeed * 5.0);
      prof = (body * 0.85 + head + legs) * lines;
    }
    float a = vA * prof * uOpacity;
    vec3 tail = vec3(0.42, 0.55, 0.92);
    vec3 hot = vec3(0.98, 0.97, 1.0);
    vec3 col = mix(tail, hot, smoothstep(0.15, 1.0, vA));
    gl_FragColor = vec4(col * a, a);
  }`;

const coneVS = /* glsl */ `
  varying float vAlong; varying vec3 vN; varying vec3 vV;
  void main(){
    vAlong = uv.y;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const coneFS = /* glsl */ `
  uniform vec3 uColor; uniform float uOpacity;
  varying float vAlong; varying vec3 vN; varying vec3 vV;
  void main(){
    float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
    float fall = smoothstep(0.0, 0.85, 1.0 - vAlong) * (0.35 + 0.65 * (1.0 - vAlong));
    float a = edge * fall * uOpacity;
    gl_FragColor = vec4(uColor * a, a);
  }`;

// ---------- Exponate ----------
function lathe(profile, seg = 64) {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}
function amphora() {
  const g = new THREE.Group();
  const prof = [
    [0, 0], [0.12, 0], [0.13, 0.03], [0.1, 0.07], [0.16, 0.18], [0.26, 0.36], [0.29, 0.5], [0.26, 0.66], [0.16, 0.8],
    [0.1, 0.88], [0.09, 0.98], [0.13, 1.02], [0.12, 1.05], [0.08, 1.03], [0.07, 0.95],
  ];
  const m = new THREE.Mesh(lathe(prof), plaster({ tone: 0.08 }));
  g.add(m);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 12, 32, Math.PI * 1.1), m.material);
    h.position.set(s * 0.16, 0.88, 0);
    h.rotation.set(0, 0, s > 0 ? -0.2 : Math.PI + 0.2);
    g.add(h);
  }
  return shadowed(g);
}
function endlessColumn() {
  const prof = [[0, 0]];
  const n = 8;
  const seg = 0.38;
  for (let i = 0; i <= n; i++) {
    prof.push([0.15, i * seg]);
    if (i < n) prof.push([0.27, i * seg + seg / 2]);
  }
  prof.push([0, n * seg]);
  const m = new THREE.Mesh(lathe(prof, 4), plaster({ tone: 0.04, roughness: 0.6 }));
  m.geometry.computeVertexNormals();
  m.rotation.y = Math.PI / 4;
  return shadowed(m);
}
function ringSculpture() {
  const g = new THREE.Group();
  const base = pedestal({ h: 0.42, w: 1.1, d: 0.5 });
  g.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.15, 40, 96), plaster({ tone: 0.1, roughness: 0.5 }));
  ring.position.y = 0.42 + 0.62 + 0.13;
  g.add(ring);
  return shadowed(g);
}
function painting(w, h, seed) {
  const g = new THREE.Group();
  const tex = canvasTex(512, Math.round((512 * h) / w), (c, W, H) => {
    const r = (() => {
      let s = seed;
      return () => ((s = (s * 16807) % 2147483647) / 2147483647);
    })();
    const bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1d2742');
    bg.addColorStop(1, '#0f1528');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    const cols = ['#3b4a74', '#8b93a7', '#d9d1c1', '#26314f', '#5d6a92'];
    for (let i = 0; i < 9; i++) {
      c.globalAlpha = 0.25 + r() * 0.5;
      c.fillStyle = cols[Math.floor(r() * cols.length)];
      const x = r() * W;
      const y = r() * H;
      c.beginPath();
      if (r() > 0.5) c.ellipse(x, y, 30 + r() * 120, 20 + r() * 90, r() * 3, 0, Math.PI * 2);
      else c.rect(x - 60, y - 40, 60 + r() * 160, 30 + r() * 120);
      c.fill();
    }
    c.globalAlpha = 1;
  });
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  canvas.position.z = 0.03;
  const frame = new THREE.Mesh(new RoundedBoxGeometry(w + 0.16, h + 0.16, 0.05, 2, 0.01), plaster({ tone: 0.15, roughness: 0.5 }));
  g.add(frame, canvas);
  return shadowed(g, true, true);
}
function bench() {
  const g = new THREE.Group();
  const mat = darkMaterial('#1d2742', 0.5);
  const top = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.08, 0.5, 2, 0.02), mat);
  top.position.y = 0.44;
  g.add(top);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.42, 0.46, 2, 0.015), mat);
    leg.position.set(s * 0.85, 0.21, 0);
    g.add(leg);
  }
  return shadowed(g);
}
function doorway(w, h, withPool = true) {
  // heller Durchgang: Licht aus dem Nachbarsaal (Gradient)
  const tex = canvasTex(64, 256, (c, W, H) => {
    const gr = c.createLinearGradient(0, H, 0, 0);
    gr.addColorStop(0, 'rgba(214,226,255,1)');
    gr.addColorStop(0.6, 'rgba(150,172,230,0.75)');
    gr.addColorStop(1, 'rgba(70,90,150,0.35)');
    c.fillStyle = gr;
    c.fillRect(0, 0, W, H);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }));
  m.position.y = h / 2;
  const g = new THREE.Group();
  g.add(m);
  // Lichtpfütze auf dem Boden vor der Tür
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 2.6, 2.8),
    new THREE.MeshBasicMaterial({
      map: canvasTex(128, 128, (c) => {
        const gr = c.createRadialGradient(64, 0, 0, 64, 0, 120);
        gr.addColorStop(0, 'rgba(170,190,255,0.55)');
        gr.addColorStop(1, 'rgba(170,190,255,0)');
        c.fillStyle = gr;
        c.fillRect(0, 0, 128, 128);
      }),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.004, 1.4);
  if (withPool) g.add(pool);
  return g;
}

// ---------- Die drei Optionen ----------
function signTexture(seed) {
  return canvasTex(256, 176, (c, W, H) => {
    c.fillStyle = '#efe8da';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#c9bfab';
    c.lineWidth = 4;
    c.strokeRect(8, 8, W - 16, H - 16);
    c.fillStyle = '#1a2238';
    c.beginPath();
    c.arc(40, 42, 18, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#efe8da';
    c.fillRect(37, 38, 6, 16);
    c.beginPath();
    c.arc(40, 31, 3.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#5d6478';
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    c.fillRect(70, 30, 120 + r() * 50, 12);
    for (let i = 0; i < 6; i++) {
      c.globalAlpha = 0.55;
      c.fillRect(24, 76 + i * 15, W - 60 - r() * 70, 6);
    }
    c.globalAlpha = 1;
  });
}
function makeSigns() {
  const g = new THREE.Group();
  const side = new THREE.MeshStandardMaterial({ color: '#d9d0bd', roughness: 0.7 });
  const geo = new RoundedBoxGeometry(0.46, 0.018, 0.32, 2, 0.004);
  for (let i = 0; i < 5; i++) {
    const top = new THREE.MeshStandardMaterial({ map: signTexture(11 + i * 7), roughness: 0.65 });
    const b = new THREE.Mesh(geo, [side, side, top, side, side, side]);
    b.position.set((rand() - 0.5) * 0.05, 0.01 + i * 0.02, (rand() - 0.5) * 0.04);
    b.rotation.y = (rand() - 0.5) * 0.5;
    g.add(b);
  }
  // zwei aufgestellte Tafeln (Dach-Form)
  const frontTex = signTexture(97);
  const panelGeo = new THREE.BoxGeometry(0.4, 0.28, 0.014);
  for (const s of [-1, 1]) {
    const mats = [side, side, side, side, new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.6 }), side];
    const p = new THREE.Mesh(panelGeo, mats);
    p.position.set(0.02, 0.1 + 0.13, s * 0.055);
    p.rotation.set(s * -0.38, 0.0, 0);
    if (s < 0) p.rotation.y = Math.PI;
    g.add(p);
  }
  // Schild am Stab, schräg
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 10), new THREE.MeshStandardMaterial({ color: '#c8c3b8', metalness: 0.8, roughness: 0.3 }));
  post.position.set(0.26, 0.17, 0.08);
  g.add(post);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.015, 24), post.material);
  foot.position.set(0.26, 0.008, 0.08);
  g.add(foot);
  const small = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.01), [side, side, side, side, new THREE.MeshStandardMaterial({ map: signTexture(41), roughness: 0.6 }), side]);
  small.position.set(0.26, 0.36, 0.1);
  small.rotation.set(-0.7, -0.25, 0);
  g.add(small);
  g.rotation.y = 0.25;
  return shadowed(g);
}
function makeBasket() {
  const g = new THREE.Group();
  const weave = canvasTex(256, 64, (c, W, H) => {
    c.fillStyle = '#d6c9ae';
    c.fillRect(0, 0, W, H);
    c.lineWidth = 5;
    for (let y = 0; y < H; y += 12) {
      for (let x = 0; x < W; x += 16) {
        const odd = ((x / 16) | 0) % 2 === ((y / 12) | 0) % 2;
        c.strokeStyle = odd ? 'rgba(120,104,78,0.55)' : 'rgba(255,248,232,0.6)';
        c.beginPath();
        c.moveTo(x + 2, y + 6);
        c.quadraticCurveTo(x + 8, y + (odd ? 1 : 11), x + 14, y + 6);
        c.stroke();
      }
    }
  }, { repeat: [4, 1] });
  const mat = new THREE.MeshStandardMaterial({ map: weave, roughness: 0.85, side: THREE.DoubleSide });
  // ovaler Korb: Lathe mit leichtem Bauch, in z gestaucht
  const prof = [[0, 0.012], [0.22, 0.012], [0.25, 0.03], [0.27, 0.09], [0.28, 0.14], [0.29, 0.145]];
  const body = new THREE.Mesh(lathe(prof, 64), mat);
  body.scale.set(1, 1, 0.68);
  g.add(body);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.012, 10, 64), new THREE.MeshStandardMaterial({ color: '#cbbd9f', roughness: 0.7 }));
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1, 0.68, 1);
  rim.position.y = 0.145;
  g.add(rim);
  // Handys
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0d1322', roughness: 0.18, metalness: 0.4, clearcoat: 1, envMapIntensity: 1.1 });
  const screenTex = canvasTex(64, 128, (c, W, H) => {
    const gr = c.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#9db6ff');
    gr.addColorStop(1, '#3d4f8f');
    c.fillStyle = gr;
    c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(10, 20, 44, 10);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillRect(10, 38, 36, 8);
    c.fillRect(10, 52, 40, 8);
  });
  const phoneGeo = new RoundedBoxGeometry(0.085, 0.16, 0.012, 2, 0.006);
  const phones = [
    { p: [-0.1, 0.1, -0.02], r: [-1.2, 0.3, 0.2], lit: false },
    { p: [0.06, 0.12, 0.03], r: [-0.95, -0.2, -0.25], lit: true },
    { p: [0.16, 0.09, -0.05], r: [-1.35, 0.6, 0.1], lit: false },
    { p: [-0.02, 0.07, 0.07], r: [-1.5, 0.1, 1.2], lit: false },
  ];
  const screens = [];
  phones.forEach((ph) => {
    const m = new THREE.Mesh(phoneGeo, glass);
    m.position.set(...ph.p);
    m.rotation.set(...ph.r);
    g.add(m);
    if (ph.lit) {
      const s = new THREE.Mesh(
        new THREE.PlaneGeometry(0.072, 0.145),
        new THREE.MeshStandardMaterial({ map: screenTex, emissive: '#ffffff', emissiveMap: screenTex, emissiveIntensity: 0.55, roughness: 0.2 }),
      );
      s.position.z = 0.0065;
      m.add(s);
      screens.push(s);
    }
  });
  g.rotation.y = -0.15;
  g.userData.screens = screens;
  return shadowed(g);
}
function makeTorchObject() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#d8d2c6', metalness: 0.85, roughness: 0.28, envMapIntensity: 1.2 });
  const grip = new THREE.MeshStandardMaterial({ color: '#1a2238', roughness: 0.6 });
  const t = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.3, 40), metal);
  t.add(body);
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.006, 8, 40), grip);
    r.rotation.x = Math.PI / 2;
    r.position.y = -0.1 + i * 0.035;
    t.add(r);
  }
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.05, 0.11, 48), metal);
  head.position.y = 0.205;
  t.add(head);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 10, 48), metal);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.y = 0.26;
  t.add(bezel);
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.07, 48),
    new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: PALETTE.lightWarm, emissiveIntensity: 0.35, roughness: 0.1 }),
  );
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = 0.261;
  t.add(lens);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.046, 0.02, 32), grip);
  cap.position.y = -0.16;
  t.add(cap);
  const btn = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.05, 0.02, 2, 0.006), grip);
  btn.position.set(0, 0.07, 0.045);
  t.add(btn);
  // liegt schräg auf einer kleinen Gips-Wiege, Kopf zeigt in den Saal
  t.rotation.set(0, 0, Math.PI / 2 - 0.12);
  t.rotation.order = 'YZX';
  t.rotation.y = -0.65;
  t.position.y = 0.105;
  g.add(t);
  const cradleMat = plaster({ tone: 0.06 });
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.06, 0.13, 2, 0.012), cradleMat);
    c.position.set(s * 0.08, 0.03, 0);
    c.rotation.y = -0.65;
    c.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.65 + Math.PI / 2);
    g.add(c);
  }
  // kleiner eigener Lichtkegel, der beim Wählen aufleuchtet
  const beamGeo = new THREE.CylinderGeometry(0.5, 0.07, 1.4, 40, 1, true);
  beamGeo.translate(0, 0.7 + 0.26, 0);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(PALETTE.lightWarm) }, uOpacity: { value: 0 } },
      vertexShader: coneVS,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uOpacity;
        varying float vAlong; varying vec3 vN; varying vec3 vV;
        void main(){
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
          float fall = pow(1.0 - vAlong, 1.6);
          float a = edge * fall * uOpacity;
          gl_FragColor = vec4(uColor * a, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  beam.renderOrder = 9;
  t.add(beam);
  g.userData.lens = lens;
  g.userData.beam = beam;
  return shadowed(g);
}

// ---------- Szene ----------
export function createScene(ctx, host, hooks) {
  const reduced = ctx.reducedMotion;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.Fog(PALETTE.night, 18, 44);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 80);

  const W = 15;
  const D = 26;
  const H = 6.4;
  const hall = room(scene, { w: W, d: D, h: H });
  const floor = hall.userData.floor;
  const walls = hall.userData.walls;

  // Licht
  scene.add(new THREE.HemisphereLight('#4a5a90', '#070a14', 1.1));
  const spotAt = (pos, target, { color = '#fff1d6', intensity = 40, angle = 0.36, penumbra = 0.8, shadow = false } = {}) => {
    const s = new THREE.SpotLight(color, intensity, 0, angle, penumbra, 1.6);
    s.position.copy(pos);
    s.target.position.copy(target);
    s.castShadow = shadow;
    if (shadow) {
      s.shadow.mapSize.set(1024, 1024);
      s.shadow.bias = -0.0004;
      s.shadow.normalBias = 0.02;
    }
    scene.add(s, s.target);
    return s;
  };

  // kühles Streiflicht auf Rückwand und Boden
  spotAt(new THREE.Vector3(0, H - 0.2, 6), new THREE.Vector3(0, 1.4, -D / 2), { intensity: 40, angle: 0.55, penumbra: 1, color: '#8fa3e6' });

  // Türen (die Klasse kommt aus dem Licht und verschwindet im Licht)
  const doorBack = doorway(1.7, 2.7);
  doorBack.position.set(4.2, 0, -D / 2 + 0.02);
  scene.add(doorBack);
  const doorLeft = doorway(1.7, 2.7, false);
  doorLeft.rotation.y = Math.PI / 2;
  doorLeft.position.set(-W / 2 + 0.02, 0, 2.5);
  scene.add(doorLeft);
  const doorLight1 = new THREE.PointLight('#b8c8ff', 6, 7, 1.6);
  doorLight1.position.set(4.2, 1.6, -D / 2 + 1.2);
  scene.add(doorLight1);

  // Exponate
  const col = endlessColumn();
  col.position.set(-3.6, 0, -7.2);
  scene.add(col);
  spotAt(new THREE.Vector3(-3.1, H, -5.6), new THREE.Vector3(-3.6, 1.6, -7.2), { intensity: 55, angle: 0.3 });

  const vasePed = pedestal({ h: 1.0, w: 0.7 });
  vasePed.position.set(-5.3, 0, -2.4);
  const vase = amphora();
  vase.position.set(-5.3, 1.0, -2.4);
  scene.add(vasePed, vase);
  spotAt(new THREE.Vector3(-4.6, H, -1.2), new THREE.Vector3(-5.3, 1.4, -2.4), { intensity: 45, angle: 0.28 });

  const ring = ringSculpture();
  ring.position.set(4.6, 0, -4.6);
  ring.rotation.y = -0.6;
  scene.add(ring);
  spotAt(new THREE.Vector3(3.8, H, -3.0), new THREE.Vector3(4.6, 1.1, -4.6), { intensity: 50, angle: 0.32 });

  const vit = vitrine({ w: 1.2, h: 0.75, d: 0.7 });
  vit.position.set(0.6, 0, -9.6);
  scene.add(shadowed(vit));
  const vitVase = amphora();
  vitVase.scale.setScalar(0.45);
  vitVase.position.set(0.6, vit.userData.base, -9.6);
  scene.add(vitVase);
  spotAt(new THREE.Vector3(0.6, H, -8.4), new THREE.Vector3(0.6, 1.2, -9.6), { intensity: 30, angle: 0.25 });

  const p1 = painting(2.4, 1.6, 7);
  p1.position.set(-1.6, 2.7, -D / 2 + 0.04);
  scene.add(p1);
  spotAt(new THREE.Vector3(-1.6, H, -D / 2 + 3), new THREE.Vector3(-1.6, 2.6, -D / 2), { intensity: 30, angle: 0.3, color: '#e8ecff' });
  const p2 = painting(1.3, 1.7, 31);
  p2.rotation.y = Math.PI / 2;
  p2.position.set(-W / 2 + 0.04, 2.5, -4.6);
  scene.add(p2);
  const p3 = painting(1.6, 1.1, 53);
  p3.rotation.y = -Math.PI / 2;
  p3.position.set(W / 2 - 0.04, 2.6, -1.2);
  scene.add(p3);

  const bn = bench();
  bn.position.set(1.4, 0, -2.2);
  bn.rotation.y = 0.35;
  scene.add(bn);

  const motes = dust(scene, { count: 420, box: [12, 4.5, 12], center: [0, 2.2, -2], size: 0.028, opacity: 0.45 });

  // Direktorin
  const dPed = pedestal({ h: DIR_PED, w: 0.58 });
  dPed.position.copy(DIR_POS);
  const dir = bust('direktorin');
  dir.scale.setScalar(0.95);
  dir.position.set(DIR_POS.x, DIR_PED, DIR_POS.z);
  scene.add(dPed, dir);
  const dirAim = (v) => Math.atan2(v.x - DIR_POS.x, v.z - DIR_POS.z);
  let dirYaw = dirAim(FACE_LOOK);
  dir.rotation.y = dirYaw;
  const dirKey = spotAt(new THREE.Vector3(6.4, 4.6, 3.6), new THREE.Vector3(DIR_POS.x, DIR_PED + 0.7, DIR_POS.z), {
    intensity: 26,
    angle: 0.22,
    penumbra: 0.9,
    color: '#f3f0ff',
  });
  const dirRim = spotAt(new THREE.Vector3(1.0, 3.8, -2.6), new THREE.Vector3(DIR_POS.x, DIR_PED + 0.8, DIR_POS.z), {
    intensity: 18,
    angle: 0.2,
    penumbra: 0.9,
    color: '#9fb4ff',
  });
  void dirKey;
  void dirRim;

  // Optionen
  const opts = {};
  const pickables = [];
  const builders = { schilder: makeSigns, verbot: makeBasket, fragen: makeTorchObject };
  KEYS.forEach((key) => {
    const base = OPT[key];
    const g = new THREE.Group();
    g.position.copy(base);
    g.rotation.y = Math.atan2(-base.x, 9.5 - base.z) * 0.7;
    const ped = pedestal({ h: PLINTH_H, w: 0.76, color: '#7d869c' });
    g.add(ped);
    const obj = builders[key]();
    obj.scale.multiplyScalar(OBJ_SCALE);
    const holder = new THREE.Group();
    holder.position.y = PLINTH_H;
    holder.add(obj);
    g.add(holder);
    const cs = contactShadow(0.75, 0.55);
    g.add(cs);
    // Lichtpfütze + Ring auf dem Boden (Auswahl)
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        map: canvasTex(256, 256, (c) => {
          const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128);
          gr.addColorStop(0, 'rgba(255,225,90,0.55)');
          gr.addColorStop(0.45, 'rgba(255,225,90,0.18)');
          gr.addColorStop(1, 'rgba(255,225,90,0)');
          c.fillStyle = gr;
          c.fillRect(0, 0, 256, 256);
        }),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
        toneMapped: false,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.006;
    g.add(halo);
    const ringM = new THREE.Mesh(
      new THREE.RingGeometry(0.74, 0.77, 96),
      new THREE.MeshBasicMaterial({ color: PALETTE.light, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    );
    ringM.rotation.x = -Math.PI / 2;
    ringM.position.y = 0.008;
    g.add(ringM);
    // unsichtbarer, großzügiger Klickbereich
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, PLINTH_H + 0.75, 16), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = (PLINTH_H + 0.75) / 2;
    g.add(hit);
    g.traverse((m) => (m.userData.opt = key));
    scene.add(g);
    pickables.push(hit);
    opts[key] = { g, holder, obj, halo, ring: ringM, lift: 0, sel: 0, spin: 0 };
  });

  // weiches Grundlicht auf die Optionen (lesbar auch ohne Taschenlampe)
  spotAt(new THREE.Vector3(0, 5.4, 9.5), new THREE.Vector3(0, 0.6, 4.3), { intensity: 26, angle: 0.52, penumbra: 1, color: '#dfe4ff' });
  // Auswahl-Licht von oben (Lichtgelb, mit Schatten)
  const hi = spotAt(new THREE.Vector3(0, 5.6, 5.2), new THREE.Vector3(0, PLINTH_H, 4.3), {
    intensity: 0,
    angle: 0.2,
    penumbra: 0.65,
    color: PALETTE.lightWarm,
    shadow: true,
  });
  const shaftGeo = new THREE.CylinderGeometry(0.1, 1, 1, 48, 1, true);
  shaftGeo.translate(0, -0.5, 0);
  const shaft = new THREE.Mesh(
    shaftGeo,
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(PALETTE.lightWarm) }, uOpacity: { value: 0 } },
      vertexShader: coneVS,
      fragmentShader: coneFS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  shaft.renderOrder = 8;
  shaft.frustumCulled = false;
  scene.add(shaft);

  // Taschenlampe (Kit): folgt Pointer/Finger; ohne Eingabe tastet sie die Optionen ab
  const lamp = torch(ctx, {
    scene,
    camera,
    host,
    targets: [floor, ...walls, ...pickables, col, vase, ring],
    origin: new THREE.Vector3(-3.6, 5.6, 6.2),
    intensity: 70,
    angle: 0.2,
    coneOpacity: 0.16,
    autoSweep: false,
  });

  // ---------- Die Klasse als Lichtspuren ----------
  const PATH = new THREE.CatmullRomCurve3(
    [
      [4.2, -13.2], [4.0, -10.4], [2.6, -6.8], [0.5, -3.9], [-1.6, -1.2], [-3.8, 0.9], [-5.9, 2.1], [-8.4, 2.6],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const L = PATH.getLength();
  const LUTN = 720;
  const lutP = PATH.getSpacedPoints(LUTN);
  const lutN = lutP.map((p, i) => {
    const a = lutP[Math.max(0, i - 1)];
    const b = lutP[Math.min(LUTN, i + 1)];
    const t = new THREE.Vector3().subVectors(b, a).normalize();
    return new THREE.Vector3(-t.z, 0, t.x); // Normale in XZ
  });
  const sample = (s, off, out) => {
    const u = THREE.MathUtils.clamp(s / L, 0, 1) * LUTN;
    const i = Math.min(LUTN - 1, Math.floor(u));
    const f = u - i;
    out.lerpVectors(lutP[i], lutP[i + 1], f);
    const nx = lutN[i].x + (lutN[i + 1].x - lutN[i].x) * f;
    const nz = lutN[i].z + (lutN[i + 1].z - lutN[i].z) * f;
    out.x += nx * off;
    out.z += nz * off;
    return out;
  };

  const G = 14;
  const SEG = 30;
  const PERIOD = 6.2;
  const ghosts = [];
  const silTex = [0, 1, 2, 3].map(silhouetteTex);
  const silGeo = new THREE.PlaneGeometry(1, 1);
  silGeo.translate(0, 0.5, 0);
  for (let i = 0; i < G; i++) {
    const gh = {
      off: (rand() - 0.5) * 1.7,
      // zwei Trauben (zwei Klassen) pro Durchlauf
      delay: (i < 8 ? i * 0.2 : 3.0 + (i - 8) * 0.22) + rand() * 0.2,
      speed: 6.8 + rand() * 3.2,
      h: 1.42 + rand() * 0.3,
      trail: 2.6 + rand() * 2.2,
      seed: rand() * 10,
      sprites: [],
    };
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(
        silGeo,
        new THREE.MeshBasicMaterial({
          map: silTex[i % 4],
          color: k === 0 ? '#eef2ff' : '#9fb3f0',
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      m.renderOrder = 6;
      m.scale.set(gh.h * 0.5, gh.h, 1);
      scene.add(m);
      gh.sprites.push(m);
    }
    ghosts.push(gh);
  }
  const mkTrail = (isFloor) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(G * SEG * 2 * 3);
    const aA = new Float32Array(G * SEG * 2);
    const aV = new Float32Array(G * SEG * 2);
    const aSeed = new Float32Array(G * SEG * 2);
    const uv = new Float32Array(G * SEG * 2 * 2);
    const idx = [];
    for (let g = 0; g < G; g++) {
      for (let s = 0; s < SEG; s++) {
        const v0 = (g * SEG + s) * 2;
        aV[v0] = 0;
        aV[v0 + 1] = 1;
        aSeed[v0] = aSeed[v0 + 1] = ghosts[g].seed;
        uv[v0 * 2] = uv[v0 * 2 + 2] = s / (SEG - 1);
        if (s < SEG - 1) idx.push(v0, v0 + 2, v0 + 1, v0 + 1, v0 + 2, v0 + 3);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aA', new THREE.BufferAttribute(aA, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aV', new THREE.BufferAttribute(aV, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: isFloor ? 0.9 : 0.62 }, uFloor: { value: isFloor ? 1 : 0 } },
      vertexShader: trailVS,
      fragmentShader: trailFS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
    return { geo, pos, aA };
  };
  const trail = mkTrail(false);
  const floorTrail = mkTrail(true);
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  function updateGhosts(t) {
    const local = ((t % PERIOD) + PERIOD) % PERIOD;
    for (let g = 0; g < G; g++) {
      const gh = ghosts[g];
      const head = (local - gh.delay) * gh.speed;
      const alive = head > 0 && head - gh.trail < L;
      for (let s = 0; s < SEG; s++) {
        const f = s / (SEG - 1); // 0 Schweif … 1 Kopf
        const d = THREE.MathUtils.clamp(head - (1 - f) * gh.trail, 0, L);
        sample(d, gh.off, tmp);
        const ends = smooth(0, 2.2, d) * (1 - smooth(L - 2.4, L, d));
        const a = alive ? Math.pow(f, 1.7) * ends * (head - (1 - f) * gh.trail > 0 ? 1 : 0) : 0;
        const v0 = (g * SEG + s) * 2;
        const top = gh.h * (0.92 + 0.08 * f);
        trail.pos.set([tmp.x, 0.04, tmp.z, tmp.x, top, tmp.z], v0 * 3);
        trail.aA[v0] = trail.aA[v0 + 1] = a;
        // Bodenstreifen: schmales Band quer zur Bahn
        const i = Math.min(LUTN - 1, Math.floor((d / L) * LUTN));
        const n = lutN[i];
        const w = 0.07;
        floorTrail.pos.set([tmp.x - n.x * w, 0.012, tmp.z - n.z * w, tmp.x + n.x * w, 0.012, tmp.z + n.z * w], v0 * 3);
        floorTrail.aA[v0] = floorTrail.aA[v0 + 1] = a * 0.9;
      }
      // Silhouetten: Kopf + zwei Nachbilder
      gh.sprites.forEach((m, k) => {
        const d = head - k * 0.55;
        const vis = head > 0 && d > 0 && d < L;
        if (!vis) {
          m.material.opacity = 0;
          m.visible = false;
          return;
        }
        m.visible = true;
        sample(d, gh.off, tmp2);
        m.position.set(tmp2.x, 0.02, tmp2.z);
        m.rotation.y = Math.atan2(camera.position.x - tmp2.x, camera.position.z - tmp2.z);
        const ends = smooth(0, 2.2, d) * (1 - smooth(L - 2.4, L, d));
        m.material.opacity = ends * [0.5, 0.2, 0.09][k];
      });
    }
    trail.geo.attributes.position.needsUpdate = true;
    trail.geo.attributes.aA.needsUpdate = true;
    floorTrail.geo.attributes.position.needsUpdate = true;
    floorTrail.geo.attributes.aA.needsUpdate = true;
  }

  // ---------- Kamera ----------
  const camBase = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let aspect = 16 / 9;
  function fitCamera(w, h) {
    aspect = w / h;
    // weiter zurück + höher bei schmalen Ansichten, damit alle drei Optionen + Direktorin passen
    const narrow = THREE.MathUtils.clamp((1.6 - aspect) / 0.9, 0, 1);
    camBase.set(0.15, 2.45 + narrow * 0.55, 9.4 + narrow * 1.2);
    camLook.set(0.4 - narrow * 0.2, 1.15 + narrow * 0.55, 0);
    const D0 = camBase.z - 4.4;
    // Optionen (±2.2) + Direktorin (4.15) mit Rand; im Hochformat darf die Direktorin an den Rand
    const halfW = 4.9 - narrow * 0.75;
    const vfov = 2 * Math.atan(halfW / D0 / aspect) * THREE.MathUtils.RAD2DEG;
    camera.fov = THREE.MathUtils.clamp(vfov, 30, 64);
    camera.updateProjectionMatrix();
  }
  fitCamera(host.clientWidth || 1600, host.clientHeight || 900);

  // ---------- Zustand ----------
  let choice = null;
  let hover = null;
  let lastPointer = -1e9;
  let tt = 1.7; // die Klasse ist schon unterwegs, wenn die Folie erscheint
  let sweepT = 0;
  const SWEEP = [STREAM_LOOK, ...KEYS.map((k) => OPT[k].clone().setY(PLINTH_H + 0.2))];
  const aimTmp = new THREE.Vector3();

  const onMove = (e) => {
    lastPointer = performance.now();
    const hit = pick(e, host, camera, pickables);
    const key = hit?.object?.userData?.opt || null;
    host.style.cursor = key ? 'pointer' : '';
    hooks.onHover?.(key);
  };
  const onLeave = () => {
    host.style.cursor = '';
    hooks.onHover?.(null);
  };
  const onClick = (e) => {
    lastPointer = performance.now();
    const hit = pick(e, host, camera, pickables);
    const key = hit?.object?.userData?.opt;
    if (key) hooks.onPick?.(key);
  };
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerleave', onLeave);
  host.addEventListener('click', onClick);

  const anchors = {};
  const proj = new THREE.Vector3();
  const toScreen = (v, w, h) => {
    proj.copy(v).project(camera);
    return { x: (proj.x * 0.5 + 0.5) * w, y: (-proj.y * 0.5 + 0.5) * h };
  };

  function frame(dt, t) {
    dt = Math.max(0, Math.min(0.1, dt || 0)); // Engine kann beim Folienwechsel ein negatives dt liefern
    if (!reduced) tt += dt;
    updateGhosts(reduced ? 2.35 : tt);
    if (!reduced) motes.userData.update(t);

    // Kamera: ruhiges Atmen, nach der Wahl leicht zur Wahl hin
    const drift = reduced ? 0 : 1;
    const cx = choice ? OPT[choice].x * 0.08 : 0;
    camera.position.set(camBase.x + cx + Math.sin(tt * 0.11) * 0.22 * drift, camBase.y + Math.sin(tt * 0.07) * 0.06 * drift, camBase.z);
    camera.lookAt(camLook.x + cx * 1.2, camLook.y, camLook.z);

    // Taschenlampe: ohne Eingabe Optionen abtasten bzw. auf der Wahl ruhen
    const idle = performance.now() - lastPointer > 3200;
    if (idle) {
      if (choice) aimTmp.copy(OPT[choice]).setY(PLINTH_H + 0.22);
      else if (reduced) aimTmp.copy(STREAM_LOOK);
      else {
        sweepT += dt;
        const i = Math.floor(sweepT / 2.4) % SWEEP.length;
        aimTmp.copy(SWEEP[i]);
      }
      lamp.aimAt(aimTmp, 0);
    }
    lamp.update(dt);

    // Optionen
    KEYS.forEach((key) => {
      const o = opts[key];
      const isSel = key === choice;
      const isHov = key === hover;
      o.lift = damp(o.lift, isHov || isSel ? 1 : 0, 8, dt);
      o.sel = damp(o.sel, isSel ? 1 : 0, reduced ? 30 : 5, dt);
      o.holder.position.y = PLINTH_H + o.lift * 0.035;
      if (!reduced && isSel) o.spin += dt * 0.35;
      else o.spin = damp(o.spin, Math.round(o.spin / (Math.PI * 2)) * Math.PI * 2, 2, dt);
      o.obj.rotation.y = (o.obj.userData.baseRot ??= o.obj.rotation.y) + Math.sin(o.spin) * 0.35;
      const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 2.2);
      o.halo.material.opacity = o.sel * 0.9 + (isHov && !isSel ? 0.18 : 0);
      o.ring.material.opacity = o.sel * 0.85 * pulse + (isHov && !isSel ? 0.25 : 0);
    });
    const fr = opts.fragen.obj.userData;
    fr.lens.material.emissiveIntensity = 0.35 + opts.fragen.sel * 3.2;
    fr.beam.material.uniforms.uOpacity.value = opts.fragen.sel * 0.55;
    opts.verbot.obj.userData.screens.forEach((s) => (s.material.emissiveIntensity = 0.55 + (reduced ? 0 : Math.max(0, Math.sin(t * 1.3)) * 0.25)));

    // Auswahl-Licht + Schaft
    const target = choice ? OPT[choice] : null;
    const selAmt = choice ? opts[choice].sel : 0;
    if (target) {
      hi.position.set(target.x * 1.05, 5.6, target.z + 0.9);
      hi.target.position.set(target.x, PLINTH_H, target.z);
      hi.target.updateMatrixWorld();
      const top = hi.position.clone();
      const len = top.distanceTo(hi.target.position) + 0.1;
      shaft.position.copy(top);
      shaft.lookAt(hi.target.position);
      shaft.rotateX(-Math.PI / 2);
      const rad = Math.tan(hi.angle) * len;
      shaft.scale.set(rad, len, rad);
    }
    hi.intensity = damp(hi.intensity, choice ? 85 * selAmt : 0, 6, dt);
    shaft.material.uniforms.uOpacity.value = 0.32 * selAmt;
    shaft.visible = !!choice;

    // Direktorin dreht sich zur Wahl
    const look = choice ? OPT[choice].clone().setY(PLINTH_H) : FACE_LOOK;
    dirYaw = damp(dirYaw, dirAim(look), reduced ? 30 : 2.2, dt);
    dir.rotation.y = dirYaw;

    // Beschriftungen (HTML) an die Sockel heften
    const w = host.clientWidth;
    const h = host.clientHeight;
    KEYS.forEach((k) => {
      anchors[k] = toScreen(tmp.copy(OPT[k]).setY(PLINTH_H * 0.62).add(new THREE.Vector3(0, 0, 0.45)), w, h);
    });
    anchors.who = toScreen(tmp.set(DIR_POS.x, DIR_PED + 1.02, DIR_POS.z), w, h);
    hooks.onAnchors?.(anchors);
  }

  // erstes Bild sofort, damit Beschriftungen stehen
  camera.position.copy(camBase);
  camera.lookAt(camLook);
  frame(0, 0);

  ctx.gl.view({
    host,
    scene,
    camera,
    frame,
    resize(w, h) {
      fitCamera(w, h);
    },
  });

  return {
    setChoice(key) {
      choice = key || null;
      if (choice) lastPointer = -1e9; // Lampe darf sofort hin
    },
    setHover(key) {
      hover = key || null;
    },
    enter() {
      lastPointer = -1e9;
    },
    leave() {
      hover = null;
    },
    reset() {
      choice = null;
      hover = null;
      sweepT = 0;
    },
  };
}
