// S09 · 3D: Galeriewand im nächtlichen Saal. Zehn Gipstafeln (Bausteine) + Medaillon (Modell),
// zwei Lichtschienen (◐ verstehen / ↗ umsetzen) mit schwenkbaren Strahlern, Volumenkegel, Staub im Licht,
// Spiegelung im Steinboden. Ein Jury-Licht aus dem Publikum für eigene Zuordnungen.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { BLOCKS, GRID_WIDE, GRID_TALL, OURS } from './s09-data.js';

const C = {
  night: 0x070b14,
  wall: 0x1c2540,
  floor: 0x0a0e18,
  plaster: 0xe8e0d0,
  ink: '#1b2235',
  light: 0xffe15a,
  lightCss: '#ffe15a',
};
// Lichtfarben: ◐ warmes Lichtgelb (weiter, weicher Kegel) · ↗ helles Elfenbein (gebündelter Strahl)
const BEAM = {
  dt: { color: 0xffe15a, angle: 0.24, r: 0.7, penumbra: 0.95, lux: 1.25, cone: 0.42, rig: -1 },
  inno: { color: 0xfff1d6, angle: 0.19, r: 0.58, penumbra: 0.85, lux: 1.35, cone: 0.5, rig: 1 },
  jury: { color: 0xf4efe6, angle: 0.22, r: 0.6, penumbra: 0.9, lux: 1.2, cone: 0.4, rig: 0 },
};

const PW = 1.72; // Tafel-Breite (m)
const PH = 0.6; // Tafel-Höhe
const COLS = 2.32; // Spaltenabstand
const ROWS = 0.8; // Zeilenabstand
const MED = { w: 1.95, h: 1.18 }; // Medaillon

const damp = (a, b, l, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-l * dt));

// ---------------- Canvas-Texturen ----------------
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawPlaqueText(canvas, lines) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);
  const two = lines.length > 1;
  let size = two ? 118 : 128;
  const fam = '"Instrument Serif", "Iowan Old Style", Georgia, serif';
  g.font = `400 ${size}px ${fam}`;
  const maxW = W * 0.86;
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > maxW) size = Math.floor((size * maxW) / widest);
  g.font = `400 ${size}px ${fam}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = size * 1.0;
  const y0 = H / 2 - ((lines.length - 1) * lh) / 2 + size * 0.04;
  lines.forEach((l, i) => {
    // gravierter Eindruck: helle Kante unten, Tinte darüber
    g.fillStyle = 'rgba(255,252,244,0.55)';
    g.fillText(l, W / 2, y0 + i * lh + 3);
    g.fillStyle = C.ink;
    g.fillText(l, W / 2, y0 + i * lh);
  });
  // feine Ritzlinie innen (Tafelrahmen)
  g.strokeStyle = 'rgba(27,34,53,0.28)';
  g.lineWidth = 3;
  roundRectPath(g, 26, 26, W - 52, H - 52, 22);
  g.stroke();
}

function drawMedallion(canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f4efe6';
  g.font = '700 118px "Inter Tight Variable", "Inter Tight", system-ui, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '14px';
  g.fillText('RENOLIT', W / 2 + 7, H * 0.36);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.font = 'italic 400 128px "Instrument Serif", Georgia, serif';
  g.fillStyle = '#e8e0d0';
  g.fillText('Competency', W / 2, H * 0.57);
  g.fillText('Model', W / 2, H * 0.76);
}

function drawSymbol(canvas, kind) {
  const g = canvas.getContext('2d');
  const S = canvas.width;
  g.clearRect(0, 0, S, S);
  const c = S / 2;
  const r = S * 0.3;
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineWidth = S * 0.075;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (kind === 'dt') {
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c, c, r, Math.PI / 2, (Math.PI * 3) / 2);
    g.closePath();
    g.fill();
  } else if (kind === 'inno') {
    g.beginPath();
    g.moveTo(c - r, c + r);
    g.lineTo(c + r, c - r);
    g.moveTo(c - r * 0.15, c - r);
    g.lineTo(c + r, c - r);
    g.lineTo(c + r, c + r * 0.15);
    g.stroke();
  } else {
    // Jury: offener Kreis mit Punkt („Ihre Sicht“)
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c, c, r * 0.28, 0, Math.PI * 2);
    g.fill();
  }
}

function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(128, 64, 8, 128, 64, 128);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseTexture(size, seed, contrast = 1) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const img = g.createImageData(size, size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // grobe + feine Körnung (Kalkputz)
  const coarse = new Float32Array(size * size);
  const cs = 16;
  const grid = Array.from({ length: (cs + 1) * (cs + 1) }, rnd);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cs;
      const gy = (y / size) * cs;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = gx - x0;
      const ty = gy - y0;
      const i = (xx, yy) => grid[(yy % cs) * (cs + 1) + (xx % cs)];
      const a = i(x0, y0) * (1 - tx) + i(x0 + 1, y0) * tx;
      const b = i(x0, y0 + 1) * (1 - tx) + i(x0 + 1, y0 + 1) * tx;
      coarse[y * size + x] = a * (1 - ty) + b * ty;
    }
  }
  for (let p = 0; p < size * size; p++) {
    const v = 128 + ((coarse[p] - 0.5) * 70 + (rnd() - 0.5) * 60) * contrast;
    img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = v;
    img.data[p * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------- Volumenkegel + Staub ----------------
const coneGeo = (() => {
  const g = new THREE.CylinderGeometry(0.012, 1, 1, 56, 24, true);
  g.translate(0, -0.5, 0);
  g.rotateX(-Math.PI / 2); // Spitze im Ursprung, Öffnung nach +Z
  return g;
})();

function coneMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uInt: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        vT = 1.0 - uv.y;
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uInt;
      varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        float f = abs(dot(normalize(vN), normalize(vV)));
        float edge = pow(f, 1.6);
        float along = smoothstep(0.0, 0.1, vT) * (1.0 - 0.35 * vT) * smoothstep(1.0, 0.9, vT);
        float a = uInt * edge * along;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

const MAXB = 8;
function dustPoints(count, reduced) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * 13;
    pos[i * 3 + 1] = rnd() * 6.2;
    pos[i * 3 + 2] = 0.15 + rnd() * 4.2;
    seed[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 400 },
      uO: { value: Array.from({ length: MAXB }, () => new THREE.Vector3()) },
      uD: { value: Array.from({ length: MAXB }, () => new THREE.Vector3(0, -1, 0)) },
      uT: { value: new Array(MAXB).fill(0.2) },
      uI: { value: new Array(MAXB).fill(0) },
      uC: { value: Array.from({ length: MAXB }, () => new THREE.Color(1, 1, 1)) },
      uAmb: { value: 0.05 },
    },
    vertexShader: /* glsl */ `
      #define MAXB ${MAXB}
      attribute float seed;
      uniform float uTime, uScale, uAmb;
      uniform vec3 uO[MAXB]; uniform vec3 uD[MAXB]; uniform float uT[MAXB]; uniform float uI[MAXB]; uniform vec3 uC[MAXB];
      varying vec3 vCol; varying float vA;
      void main(){
        vec3 p = position;
        float t = uTime * (0.05 + seed * 0.06);
        p.x += sin(t * 2.1 + seed * 40.0) * 0.35;
        p.y += mod(t * 0.35 + seed * 6.2, 6.2) - seed * 6.2 + sin(t + seed * 9.0) * 0.2;
        p.y = mod(p.y, 6.2);
        p.z += cos(t * 1.7 + seed * 23.0) * 0.25;
        vec3 col = vec3(0.0); float lit = 0.0;
        for (int i = 0; i < MAXB; i++) {
          if (uI[i] <= 0.001) continue;
          vec3 v = p - uO[i];
          float d = dot(v, uD[i]);
          if (d <= 0.0) continue;
          float perp = length(v - uD[i] * d);
          float r = d * uT[i];
          float f = smoothstep(r, r * 0.35, perp) * uI[i];
          col += uC[i] * f; lit += f;
        }
        vCol = col + vec3(0.55, 0.62, 0.8) * uAmb;
        float tw = 0.55 + 0.45 * sin(uTime * (1.5 + seed * 3.0) + seed * 50.0);
        vA = clamp(lit + uAmb, 0.0, 1.4) * tw;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.6 + seed * 1.6) * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vA;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float m = smoothstep(0.5, 0.0, length(q));
        float a = m * vA;
        gl_FragColor = vec4(vCol * a, a);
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

// ---------------- Leuchte (Theaterstrahler, klein) ----------------
function fixture(metal) {
  const g = new THREE.Group();
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.34, 28, 1, false), metal);
  can.rotation.x = Math.PI / 2; // Achse = Z
  can.castShadow = false;
  g.add(can);
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.095, 28),
    new THREE.MeshBasicMaterial({ color: 0x2a3147, toneMapped: false })
  );
  lens.position.z = 0.171;
  g.add(lens);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 8, 28), metal);
  ring.position.z = 0.17;
  g.add(ring);
  g.userData.lens = lens;
  return g;
}

// =====================================================================
export function createScene(ctx, { reduced }) {
  const { renderer } = ctx.gl;
  const scene = new THREE.Scene();
  scene.background = null;
  scene.fog = new THREE.Fog(C.night, 14, 34);
  scene.environment = ctx.gl.envMap;
  scene.environmentIntensity = 0.06;
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 80);
  camera.position.set(-1.8, 1.9, 11);

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);

  // ---------- Raum ----------
  const wallTex = noiseTexture(256, 11, 1.0);
  wallTex.repeat.set(10, 4);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 14),
    new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.96, metalness: 0, bumpMap: wallTex, bumpScale: 1.2 })
  );
  wall.position.set(0, 7, 0);
  wall.receiveShadow = true;
  scene.add(wall);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0c1120, roughness: 0.6 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(40, 0.16, 0.06), trimMat);
  base.position.set(0, 0.08, 0.03);
  base.receiveShadow = true;
  scene.add(base);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(40, 0.035, 0.03), new THREE.MeshStandardMaterial({ color: 0x232c45, roughness: 0.4, metalness: 0.3 }));
  rail.position.set(0, 4.35, 0.03);
  scene.add(rail);

  // Steinboden: Spiegel darunter, halbtransparenter Stein darüber → weiche Spiegelung
  let reflector = null;
  try {
    reflector = new Reflector(new THREE.PlaneGeometry(40, 24), {
      textureWidth: 1024,
      textureHeight: 512,
      color: 0x6a7088,
      clipBias: 0.003,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(0, -0.002, 12);
    scene.add(reflector);
  } catch {
    reflector = null;
  }
  const floorTex = noiseTexture(256, 5, 1.4);
  floorTex.repeat.set(14, 8);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 24),
    new THREE.MeshStandardMaterial({
      color: C.floor,
      roughness: 0.42,
      metalness: 0,
      roughnessMap: floorTex,
      transparent: !!reflector,
      opacity: reflector ? 0.85 : 1,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 12);
  floor.receiveShadow = true;
  scene.add(floor);

  // ---------- Grundlicht ----------
  const hemi = new THREE.HemisphereLight(0x5a6c9c, 0x05070d, 0.55);
  scene.add(hemi);
  const wash = new THREE.SpotLight(0xb9c6ee, 30, 0, 0.62, 1, 2);
  wash.position.set(0.3, 7.6, 7.5);
  wash.target.position.set(0.2, 1.9, 0);
  wash.castShadow = true;
  wash.shadow.mapSize.set(1024, 1024);
  wash.shadow.bias = -0.0004;
  wash.shadow.normalBias = 0.02;
  wash.shadow.camera.near = 2;
  wash.shadow.camera.far = 20;
  scene.add(wash, wash.target);
  // Streiflicht von oben an der Wand entlang: zeigt den Kalkputz und gibt Tiefe
  const grazer = new THREE.SpotLight(0x9fb0e0, 40, 0, 0.95, 1, 2);
  grazer.position.set(0, 7.2, 1.3);
  grazer.target.position.set(0, 0.6, -0.2);
  grazer.castShadow = true;
  grazer.shadow.mapSize.set(1024, 1024);
  grazer.shadow.bias = -0.0004;
  grazer.shadow.normalBias = 0.02;
  grazer.shadow.camera.near = 1;
  grazer.shadow.camera.far = 14;
  scene.add(grazer, grazer.target);
  const medLight = new THREE.SpotLight(0xffeac0, 9, 0, 0.26, 0.9, 2);
  medLight.position.set(0, 5.6, 3.2);
  scene.add(medLight, medLight.target);

  // ---------- Tafeln ----------
  const plasterMat = new THREE.MeshStandardMaterial({ color: C.plaster, roughness: 0.88, metalness: 0 });
  const shape = (() => {
    const s = new THREE.Shape();
    const w = PW;
    const h = PH;
    const r = 0.07;
    s.moveTo(-w / 2 + r, -h / 2);
    s.lineTo(w / 2 - r, -h / 2);
    s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r);
    s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2);
    s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r);
    s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return s;
  })();
  const plaqueGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3, curveSegments: 6 });
  const faceZ = 0.05 + 0.018 + 0.0015;
  const glowTex = glowTexture();
  const symTex = {};
  ['dt', 'inno', 'jury'].forEach((k) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    drawSymbol(cv, k);
    symTex[k] = new THREE.CanvasTexture(cv);
    symTex[k].colorSpace = THREE.SRGBColorSpace;
  });

  const plaques = {};
  const plaqueTextCanvases = [];
  const wallGroup = new THREE.Group();
  scene.add(wallGroup);
  BLOCKS.forEach((b) => {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(plaqueGeo, plasterMat.clone());
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 358;
    drawPlaqueText(cv, b.lines);
    plaqueTextCanvases.push([cv, b.lines]);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(PW, PH),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.92, metalness: 0, depthWrite: false })
    );
    face.position.z = faceZ;
    face.receiveShadow = true;
    grp.add(face);
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshBasicMaterial({ map: symTex.dt, color: C.light, transparent: true, opacity: 0, toneMapped: false, depthWrite: false })
    );
    badge.position.set(PW / 2 - 0.15, PH / 2 - 0.13, faceZ + 0.002);
    grp.add(badge);
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(PW * 1.75, PH * 2.6),
      new THREE.MeshBasicMaterial({ map: glowTex, color: C.light, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    halo.position.z = 0.004;
    grp.add(halo);
    // feiner Lichtrand bei Auswahl
    const edge = new THREE.Mesh(
      new THREE.ShapeGeometry(shape, 6),
      new THREE.MeshBasicMaterial({ color: C.light, transparent: true, opacity: 0, toneMapped: false, depthWrite: false })
    );
    edge.scale.set(1.055, 1.16, 1);
    edge.position.z = 0.012;
    grp.add(edge);
    wallGroup.add(grp);
    plaques[b.key] = { key: b.key, grp, body, face, badge, halo, edge, pos: new THREE.Vector3(), lit: 0, sel: 0, hov: 0, badgeKind: null, push: 0 };
  });

  // Medaillon (Modell-Mitte)
  const med = new THREE.Group();
  const ellipse = (rx, ry) => {
    const s = new THREE.Shape();
    s.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
    return s;
  };
  const rim = new THREE.Mesh(
    new THREE.ExtrudeGeometry(ellipse(MED.w / 2, MED.h / 2), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 48 }),
    plasterMat.clone()
  );
  rim.castShadow = true;
  rim.receiveShadow = true;
  med.add(rim);
  const glaze = new THREE.Mesh(
    new THREE.ExtrudeGeometry(ellipse(MED.w / 2 - 0.07, MED.h / 2 - 0.07), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4, curveSegments: 48 }),
    new THREE.MeshPhysicalMaterial({ color: 0x13213d, roughness: 0.3, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.25 })
  );
  glaze.position.z = 0.04;
  glaze.receiveShadow = true;
  med.add(glaze);
  const medCv = document.createElement('canvas');
  medCv.width = 1024;
  medCv.height = 620;
  drawMedallion(medCv);
  const medTex = new THREE.CanvasTexture(medCv);
  medTex.colorSpace = THREE.SRGBColorSpace;
  medTex.anisotropy = aniso;
  const medFace = new THREE.Mesh(
    new THREE.PlaneGeometry(MED.w * 0.74, MED.w * 0.74 * (620 / 1024)),
    new THREE.MeshBasicMaterial({ map: medTex, transparent: true, depthWrite: false, color: 0xd9d4ca })
  );
  medFace.position.z = 0.11;
  med.add(medFace);
  const medHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(MED.w * 1.8, MED.h * 2),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffe9b0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  );
  medHalo.position.z = 0.004;
  med.add(medHalo);
  wallGroup.add(med);
  const medState = { pos: new THREE.Vector3(), hov: 0 };

  // ---------- Lichtschienen + Strahler ----------
  const metal = new THREE.MeshStandardMaterial({ color: 0x1b2131, roughness: 0.38, metalness: 0.85 });
  const rigs = {};
  ['dt', 'inno'].forEach((k) => {
    const g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 12), metal);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3, 8), metal);
    drop.position.y = 1.5;
    g.add(drop);
    scene.add(g);
    rigs[k] = { group: g, bar };
  });

  const beams = [];
  const mkBeam = (comp, key, idx, n) => {
    const P = BEAM[comp];
    const light = new THREE.SpotLight(P.color, 0, 0, P.angle, P.penumbra, 2);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.0006;
    light.shadow.normalBias = 0.02;
    light.shadow.camera.near = 0.5;
    light.shadow.camera.far = 16;
    scene.add(light, light.target);
    const cone = new THREE.Mesh(coneGeo, coneMaterial(P.color));
    cone.frustumCulled = false;
    cone.renderOrder = 5;
    scene.add(cone);
    let fix = null;
    if (comp !== 'jury') {
      fix = fixture(metal);
      scene.add(fix);
    }
    const b = {
      comp,
      key,
      idx,
      n,
      light,
      cone,
      fix,
      on: 0, // Ziel 0/1
      v: 0, // geglättet
      delay: 0,
      src: new THREE.Vector3(),
      aim: new THREE.Vector3(0, 0, 2),
      aimTo: new THREE.Vector3(),
      P,
    };
    beams.push(b);
    return b;
  };
  OURS.dt.forEach((k, i) => mkBeam('dt', k, i, OURS.dt.length));
  OURS.inno.forEach((k, i) => mkBeam('inno', k, i, OURS.inno.length));
  const juryBeam = mkBeam('jury', null, 0, 1);

  // Staub
  const dust = dustPoints(reduced ? 900 : 1500, reduced);
  scene.add(dust);

  // ---------- Layout / Kamera ----------
  const L = { tall: false, aspect: 16 / 9, rect: { x0: 0.37, x1: 0.965, y0: 0.12, y1: 0.8 }, fov: 30 };
  const frameState = {
    cam: new THREE.Vector3(-1.8, 1.9, 11),
    look: new THREE.Vector3(-1.8, 1.9, 0),
    camTo: new THREE.Vector3(),
    lookTo: new THREE.Vector3(),
    D: 11,
    first: true,
  };
  const grid = { minX: 0, maxX: 0, minY: 0, maxY: 0, cx: 0, cy: 0 };

  function placeWall() {
    const tall = L.tall;
    const map = tall ? GRID_TALL : GRID_WIDE;
    const nCols = tall ? 2 : 3;
    const cols = tall ? 1.86 : COLS;
    const rowsN = tall ? 6 : 4;
    const rowH = tall ? 0.68 : ROWS;
    // Hochformat: Wand höher hängen, damit unten ruhige Wand statt Bodenspiegelung hinter dem Text liegt
    const baseY = tall ? 2.7 : 0.95; // Mitte der untersten Zeile
    BLOCKS.forEach((b) => {
      const [c, r] = map[b.key];
      const x = (c - (nCols - 1) / 2) * cols;
      const y = baseY + (rowsN - 1 - r) * rowH;
      plaques[b.key].pos.set(x, y, 0.02);
      if (frameState.first) plaques[b.key].grp.position.copy(plaques[b.key].pos);
    });
    if (tall) medState.pos.set(0, baseY + (rowsN - 1) * rowH + 0.06, 0.02);
    else medState.pos.set(0, baseY + 1.5 * ROWS, 0.02);
    if (frameState.first) med.position.copy(medState.pos);
    // Grenzen
    const xs = [];
    const ys = [];
    Object.values(plaques).forEach((p) => {
      xs.push(p.pos.x - PW / 2, p.pos.x + PW / 2);
      ys.push(p.pos.y - PH / 2, p.pos.y + PH / 2);
    });
    xs.push(medState.pos.x - MED.w / 2, medState.pos.x + MED.w / 2);
    ys.push(medState.pos.y - MED.h / 2, medState.pos.y + MED.h / 2);
    grid.minX = Math.min(...xs);
    grid.maxX = Math.max(...xs);
    grid.minY = Math.min(...ys);
    grid.maxY = Math.max(...ys);
    grid.cx = (grid.minX + grid.maxX) / 2;
    grid.cy = (grid.minY + grid.maxY) / 2;
    rail.position.y = grid.maxY + 0.75;
    wash.position.set(0.3, grid.cy + 5.7, 7.5);
    wash.target.position.set(0.2, grid.cy - 0.1, 0);
    grazer.position.set(0, grid.maxY + 3.7, 1.3);
    grazer.target.position.set(0, grid.minY - 0.3, -0.2);
    medLight.target.position.copy(medState.pos);
    medLight.position.set(medState.pos.x, medState.pos.y + 3.6, 3.4);
  }

  let focusKey = null;
  function computeFraming() {
    camera.fov = L.fov;
    const t = Math.tan(THREE.MathUtils.degToRad(L.fov / 2));
    const R = L.rect;
    const gw = grid.maxX - grid.minX + 0.3;
    const gh = grid.maxY - grid.minY + 0.3;
    const Dw = gw / (R.x1 - R.x0) / (2 * t * L.aspect);
    const Dh = gh / (R.y1 - R.y0) / (2 * t);
    let D = Math.max(Dw, Dh);
    let cx = grid.cx;
    let cy = grid.cy;
    if (focusKey && !L.tall) {
      const p = focusKey === 'med' ? medState.pos : plaques[focusKey].pos;
      D *= 0.965;
      cx = THREE.MathUtils.lerp(cx, p.x, 0.07);
      cy = THREE.MathUtils.lerp(cy, p.y, 0.07);
    }
    const W = 2 * D * t * L.aspect;
    const H = 2 * D * t;
    const rcx = (R.x0 + R.x1) / 2;
    const rcy = (R.y0 + R.y1) / 2;
    const camX = cx - (rcx - 0.5) * W;
    const camY = cy + (rcy - 0.5) * H;
    frameState.D = D;
    frameState.camTo.set(camX, camY, D);
    frameState.lookTo.set(camX, camY, 0);
    if (frameState.first) {
      frameState.cam.copy(frameState.camTo);
      frameState.look.copy(frameState.lookTo);
    }
    // Schienen knapp oberhalb des Bildrands, links/rechts außen über der Wand
    const zr = L.tall ? 6.0 : 5.0;
    const topAtRig = camY + (D - zr) * t;
    const ry = L.tall ? Math.max(grid.maxY + 0.9, Math.min(grid.maxY + 2.4, topAtRig + 0.3)) : Math.min(6.4, topAtRig + 0.45);
    const span = L.tall ? 1.1 : 1.6;
    rigs.dt.pos = new THREE.Vector3(grid.minX - (L.tall ? 0.2 : 1.1), ry, zr);
    rigs.inno.pos = new THREE.Vector3(grid.maxX + (L.tall ? 0.2 : 1.1), ry, zr);
    ['dt', 'inno'].forEach((k) => {
      rigs[k].group.position.copy(rigs[k].pos);
      rigs[k].bar.scale.y = (span + 0.4) / 2.2;
    });
    beams.forEach((b) => {
      if (b.comp === 'jury') {
        b.src.set(camX + (L.tall ? 0.6 : 1.4), 0.25, Math.min(D * 0.58, 6.2));
        return;
      }
      const rp = rigs[b.comp].pos;
      const off = b.n > 1 ? (b.idx / (b.n - 1) - 0.5) * span : 0;
      b.src.set(rp.x + off, rp.y - 0.16, rp.z);
      if (b.fix) b.fix.position.copy(b.src);
    });
  }

  function setLayout(w, h) {
    L.aspect = w / h;
    L.tall = w / h < 1;
    if (L.tall) {
      L.fov = 34;
      L.rect = { x0: 0.03, x1: 0.97, y0: 0.125, y1: 0.62 };
    } else {
      L.fov = 30;
      const a = w / h;
      // breitere Bildschirme: Wand etwas weiter nach rechts
      L.rect = a > 1.5 ? { x0: 0.375, x1: 0.965, y0: 0.115, y1: 0.79 } : { x0: 0.4, x1: 0.97, y0: 0.2, y1: 0.72 };
    }
    camera.aspect = L.aspect;
    placeWall();
    computeFraming();
    camera.updateProjectionMatrix();
  }

  // ---------- Zustand ----------
  let S = { lamps: { dt: false, inno: false }, jury: {}, juryKey: null, sel: null };
  function setState(next) {
    S = next;
    const prevFocus = focusKey;
    focusKey = S.sel || null;
    if (focusKey !== prevFocus) computeFraming();
    let stagger = 0;
    beams.forEach((b) => {
      if (b.comp === 'jury') {
        const was = b.on;
        b.on = S.juryKey ? 1 : 0;
        if (S.juryKey && b.key !== S.juryKey) {
          b.key = S.juryKey;
          if (!was) b.aim.copy(b.src).add(new THREE.Vector3(0, 0.6, -1.5));
        }
        const choice = S.juryKey ? S.jury[S.juryKey] : null;
        const col = new THREE.Color(choice ? BEAM[choice].color : BEAM.jury.color);
        b.light.color.copy(col);
        b.cone.material.uniforms.uColor.value.copy(col);
        return;
      }
      const want = S.lamps[b.comp] ? 1 : 0;
      if (want && !b.on) {
        b.delay = reduced ? 0 : 0.12 + stagger * 0.16;
        stagger++;
        // Ausgangsrichtung: senkrecht nach unten, dann Schwenk auf die Tafel
        b.aim.copy(b.src).add(new THREE.Vector3(b.P.rig * -0.6, -2.4, 0.4));
      }
      b.on = want;
    });
  }

  // ---------- Overlays (Bildschirm-Rechtecke) ----------
  const v3 = new THREE.Vector3();
  let vw = 1;
  let vh = 1;
  function screenRect(center, w, h) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v3.set(center.x + (dx * w) / 2, center.y + (dy * h) / 2, center.z + faceZ).project(camera);
      const x = (v3.x * 0.5 + 0.5) * vw;
      const y = (-v3.y * 0.5 + 0.5) * vh;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function rects() {
    const out = {};
    BLOCKS.forEach((b) => (out[b.key] = screenRect(plaques[b.key].grp.position, PW, PH)));
    out.med = screenRect(med.position, MED.w, MED.h);
    // Wandunterkante (für Wandschild)
    v3.set(grid.cx, grid.minY - 0.08, 0.02).project(camera);
    out.caption = { x: (v3.x * 0.5 + 0.5) * vw, y: (-v3.y * 0.5 + 0.5) * vh };
    return out;
  }

  // ---------- Hover ----------
  let hoverKey = null;
  const setHover = (k) => (hoverKey = k);

  // ---------- Pointer-Parallaxe ----------
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  const setPointer = (nx, ny) => {
    par.tx = nx;
    par.ty = ny;
  };

  // ---------- Frame ----------
  const tmpCol = new THREE.Color();
  const dU = dust.material.uniforms;
  function frame(dt, t) {
    const k = reduced ? 30 : 1;
    // Kamera
    par.x = damp(par.x, reduced ? 0 : par.tx, 3, dt);
    par.y = damp(par.y, reduced ? 0 : par.ty, 3, dt);
    frameState.cam.x = damp(frameState.cam.x, frameState.camTo.x, 2.4 * k, dt);
    frameState.cam.y = damp(frameState.cam.y, frameState.camTo.y, 2.4 * k, dt);
    frameState.cam.z = damp(frameState.cam.z, frameState.camTo.z, 2.4 * k, dt);
    frameState.look.lerp(frameState.lookTo, 1 - Math.exp(-2.4 * k * dt));
    const sway = reduced ? 0 : Math.sin(t * 0.13) * 0.06;
    camera.position.set(frameState.cam.x + par.x * 0.42 + sway, frameState.cam.y - par.y * 0.18, frameState.cam.z);
    camera.lookAt(frameState.look.x + par.x * 0.1, frameState.look.y - par.y * 0.05, 0);
    frameState.first = false;

    // Tafeln an Position (Layoutwechsel weich)
    Object.values(plaques).forEach((p) => {
      p.grp.position.x = damp(p.grp.position.x, p.pos.x, 5 * k, dt);
      p.grp.position.y = damp(p.grp.position.y, p.pos.y, 5 * k, dt);
    });
    med.position.lerp(medState.pos, 1 - Math.exp(-5 * k * dt));

    // Strahler
    let bi = 0;
    beams.forEach((b) => {
      if (b.on && b.delay > 0) {
        b.delay -= dt;
      }
      const target = b.on && b.delay <= 0 ? 1 : 0;
      b.v = damp(b.v, target, target ? 3.2 * (reduced ? 4 : 1) : 4.5, dt);
      if (b.key && plaques[b.key]) {
        const p = plaques[b.key].grp.position;
        b.aimTo.set(p.x, p.y, p.z + faceZ);
      }
      if (target) b.aim.lerp(b.aimTo, 1 - Math.exp(-(reduced ? 40 : 4.2) * dt));
      const lenToWall = b.src.distanceTo(b.aim);
      // Licht
      const dist = b.src.distanceTo(b.aimTo);
      const ang = Math.atan((b.P.r * (L.tall ? 0.72 : 1)) / Math.max(1, dist));
      b.light.angle = ang;
      b.light.position.copy(b.src);
      b.light.target.position.copy(b.aim);
      b.light.intensity = b.v * b.P.lux * dist * dist;
      // Kegel
      const r = Math.tan(ang) * lenToWall * 1.05;
      b.cone.position.copy(b.src);
      b.cone.lookAt(b.aim);
      b.cone.scale.set(r, r, lenToWall * 1.02);
      b.cone.material.uniforms.uInt.value = b.v * b.P.cone;
      b.cone.visible = b.v > 0.004;
      if (b.fix) {
        b.fix.lookAt(b.aim);
        b.fix.userData.lens.material.color.copy(tmpCol.set(0x2a3147).lerp(new THREE.Color(b.P.color), Math.min(1, b.v * 1.2)));
      }
      // Staub-Uniforms
      if (bi < MAXB) {
        dU.uO.value[bi].copy(b.src);
        dU.uD.value[bi].copy(b.aim).sub(b.src).normalize();
        dU.uT.value[bi] = Math.tan(ang) * 1.05;
        dU.uI.value[bi] = b.v * (b.comp === 'inno' ? 0.85 : 0.75);
        dU.uC.value[bi].set(b.P.color);
        if (b.comp === 'jury') dU.uC.value[bi].copy(b.cone.material.uniforms.uColor.value);
        bi++;
      }
    });
    dU.uTime.value = reduced ? 3 : t;
    dU.uScale.value = vh * 0.045;

    // Tafel-Zustände
    const anyLamp = S.lamps.dt || S.lamps.inno || !!S.juryKey;
    Object.values(plaques).forEach((p) => {
      let litBy = null;
      let litV = 0;
      beams.forEach((b) => {
        if (b.key === p.key && b.v > litV) {
          litV = b.v;
          litBy = b.comp === 'jury' ? S.jury[p.key] || 'jury' : b.comp;
        }
      });
      p.lit = litV;
      const sel = S.sel === p.key ? 1 : 0;
      p.sel = damp(p.sel, sel, 6, dt);
      p.hov = damp(p.hov, hoverKey === p.key ? 1 : 0, 8, dt);
      if (litBy && litBy !== p.badgeKind) {
        p.badgeKind = litBy;
        p.badge.material.map = symTex[litBy === 'jury' ? 'jury' : litBy];
        p.badge.material.color.set(litBy === 'inno' ? 0xfff1d6 : litBy === 'jury' ? 0xf4efe6 : C.light);
        p.badge.material.needsUpdate = true;
      }
      p.badge.material.opacity = Math.min(1, p.lit * 1.3);
      p.halo.material.opacity = p.lit * 0.1 + p.sel * 0.2 + p.hov * 0.05;
      p.halo.material.color.set(p.badgeKind === 'inno' ? 0xfff1d6 : C.light);
      p.edge.material.opacity = p.sel * 0.95;
      p.push = damp(p.push, sel ? 0.06 : 0, 6, dt);
      p.grp.position.z = 0.02 + p.push;
      // unbeleuchtete Tafeln treten leicht zurück, wenn eine Lampe an ist
      const dim = anyLamp ? 0.72 + 0.28 * Math.min(1, p.lit * 1.4) : 1;
      p.body.material.color.setHex(C.plaster).multiplyScalar(dim + p.hov * 0.12);
      p.face.material.color.setScalar(dim + p.hov * 0.12);
    });
    medState.hov = damp(medState.hov, hoverKey === 'med' ? 1 : 0, 8, dt);
    medHalo.material.opacity = 0.05 + medState.hov * 0.1 + (S.lamps.dt && S.lamps.inno ? 0.08 : 0);

    // Grundlicht tritt zurück, wenn Lampen an sind (Fokus)
    wash.intensity = damp(wash.intensity, anyLamp ? 45 : 95, 3, dt);
    grazer.intensity = damp(grazer.intensity, anyLamp ? 22 : 40, 3, dt);
    hemi.intensity = damp(hemi.intensity, anyLamp ? 0.4 : 0.55, 3, dt);
    dU.uAmb.value = anyLamp ? 0.035 : 0.06;
  }

  function resize(w, h) {
    vw = w;
    vh = h;
    setLayout(w, h);
  }

  function redrawText() {
    plaqueTextCanvases.forEach(([cv, lines], i) => {
      drawPlaqueText(cv, lines);
      plaques[BLOCKS[i].key].face.material.map.needsUpdate = true;
    });
    drawMedallion(medCv);
    medTex.needsUpdate = true;
  }

  return { scene, camera, frame, resize, setState, rects, setHover, setPointer, redrawText };
}
