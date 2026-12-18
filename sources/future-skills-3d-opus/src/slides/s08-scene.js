// S08 · 3D-Szene: Prototyp auf leerem Sockel, vier Pilot-Steine schieben sich darunter.
// Vorher: die Taschenlampe der Jury (suchend, Pointer). Mit dem vierten Stein übernimmt
// ein fest installierter Museumsspot – die Organisation trägt den Versuch.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, plaster, room, bust, pedestal, torch, dust, damp, contactShadow } from '../core/kit.js';
import { QUESTIONS, optionLabel, isRecommended } from './s08-data.js';
import { buildPrototype, fixMedal } from './s08-proto.js';

const H = 0.26; // Steinhöhe
const SLAB = [
  { w: 2.0, d: 1.3 },
  { w: 1.76, d: 1.15 },
  { w: 1.52, d: 1.0 },
  { w: 1.28, d: 0.86 },
];
const CAP = { w: 1.1, d: 0.76, h: 0.09 };
const FULL = SLAB.length * H; // Endhöhe Sockel
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeBack = (t) => {
  const c1 = 1.2;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

// ---------- Inschrift ----------
const FONT = "'Instrument Serif', Georgia, serif";
function inscription(text, w, h, cracked) {
  const W = 2048;
  const Hc = Math.max(64, Math.round((W * h) / w));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hc;
  const e = document.createElement('canvas');
  e.width = W;
  e.height = Hc;
  const draw = () => {
    const g = c.getContext('2d');
    const ge = e.getContext('2d');
    g.clearRect(0, 0, W, Hc);
    ge.fillStyle = '#000';
    ge.fillRect(0, 0, W, Hc);
    let size = Hc * 0.72;
    g.font = `italic 400 ${size}px ${FONT}`;
    while (g.measureText(text).width > W * 0.9 && size > 20) {
      size *= 0.94;
      g.font = `italic 400 ${size}px ${FONT}`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const x = W / 2;
    const y = Hc * 0.54;
    // gravierter Look: helle Unterkante, dunkle Rille
    g.fillStyle = 'rgba(255,250,238,0.75)';
    g.fillText(text, x, y + size * 0.035);
    g.fillStyle = 'rgba(40,34,24,0.92)';
    g.fillText(text, x, y);
    ge.font = g.font;
    ge.textAlign = 'center';
    ge.textBaseline = 'middle';
    ge.fillStyle = '#fff';
    ge.fillText(text, x, y);
    if (cracked) {
      // feiner Haarriss über die Kante
      g.strokeStyle = 'rgba(40,34,24,0.55)';
      g.lineWidth = Math.max(2, Hc * 0.012);
      g.beginPath();
      let px = W * 0.86;
      let py = 0;
      g.moveTo(px, py);
      for (let i = 1; i <= 6; i++) {
        px += (i % 2 ? -1 : 1) * W * 0.012 - W * 0.004;
        py = (Hc * i) / 6;
        g.lineTo(px, py);
      }
      g.stroke();
    }
  };
  draw();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const emissiveMap = new THREE.CanvasTexture(e);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  document.fonts?.ready?.then(() => {
    draw();
    map.needsUpdate = true;
    emissiveMap.needsUpdate = true;
  });
  return { map, emissiveMap };
}

export function buildScene(ctx, host, handlers) {
  const reduced = ctx.reducedMotion;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.Fog(PALETTE.night, 10, 24);
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 80);

  room(scene, { w: 20, d: 16, h: 9 });

  // Grundlicht: kühl, gedämpft – Nacht im Museum
  const hemi = new THREE.HemisphereLight('#5a6d9e', '#05070d', 0.75);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight('#9db0de', 0.9);
  rim.position.set(-4, 5, -5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight('#7487b8', 0.28);
  fill.position.set(-5, 2.5, 6);
  scene.add(fill);
  // Streiflicht auf der Rückwand: Tiefe im Saal
  const wash = new THREE.SpotLight('#3d5290', 60, 0, 0.55, 1, 1.2);
  wash.position.set(0.5, 6.5, -2);
  wash.target.position.set(-0.6, 1.6, -8);
  scene.add(wash, wash.target);
  // weiches Licht für die Verantwortlichen (Büsten)
  const bustLight = new THREE.SpotLight('#c9d4f2', 0, 0, 0.62, 0.9, 1.3);
  bustLight.position.set(-3.6, 4.2, 2.6);
  bustLight.target.position.set(-1.2, 0.8, -1.4);
  scene.add(bustLight, bustLight.target);
  // warmes Streulicht vom Spot auf die Stirnseiten der Steine (nur wenn der Pilot steht)
  const spill = new THREE.PointLight(PALETTE.lightWarm, 0, 7, 1.6);
  spill.position.set(0.3, 1.0, 2.6);
  scene.add(spill);

  // ---------- Sockel ----------
  const plinth = new THREE.Group();
  scene.add(plinth);
  const shadowDisc = contactShadow(1.5, 0.6);
  shadowDisc.scale.set(1, 0.75, 1);
  plinth.add(shadowDisc);

  // Geister: gestrichelte Umrisse der fehlenden Steine
  const ghosts = SLAB.map((s, k) => {
    const g = new THREE.Group();
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(s.w, H, s.d)),
      new THREE.LineDashedMaterial({ color: '#aab4cc', dashSize: 0.07, gapSize: 0.05, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    edges.computeLineDistances();
    const hit = new THREE.Mesh(new THREE.BoxGeometry(s.w, H, s.d), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    hit.userData.ghost = true;
    hit.visible = false; // nur für Raycasts (Raycaster ignoriert Sichtbarkeit)
    g.add(edges, hit);
    g.position.y = k * H + H / 2;
    g.userData = { edges, hit, op: 0.5 };
    plinth.add(g);
    return g;
  });

  // Deckplatte (der leere Sockel) + Prototyp
  const top = new THREE.Group();
  plinth.add(top);
  const capMat = plaster({ tone: 0.06, roughness: 0.6 });
  const cap = new THREE.Mesh(new RoundedBoxGeometry(CAP.w, CAP.h, CAP.d, 3, 0.02), capMat);
  cap.position.y = CAP.h / 2;
  cap.castShadow = cap.receiveShadow = true;
  cap.userData.proto = true;
  top.add(cap);
  // Messingkante als Zierleiste
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(CAP.w * 0.995, 0.012, CAP.d * 0.995),
    new THREE.MeshStandardMaterial({ color: '#c9b46e', metalness: 0.85, roughness: 0.3 }),
  );
  trim.position.y = CAP.h - 0.004;
  top.add(trim);
  const medal = fixMedal();
  medal.position.set(CAP.w * 0.36, CAP.h / 2, CAP.d / 2 + 0.004);
  top.add(medal);
  const protoHolder = new THREE.Group();
  protoHolder.position.y = CAP.h;
  top.add(protoHolder);
  let protoObj = null;

  // Glanz um den Prototyp (nur wenn Pilot steht)
  const glowC = document.createElement('canvas');
  glowC.width = glowC.height = 128;
  {
    const g = glowC.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,231,163,0.9)');
    grd.addColorStop(0.35, 'rgba(255,225,90,0.28)');
    grd.addColorStop(1, 'rgba(255,225,90,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowC), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glow.scale.setScalar(1.6);
  glow.position.y = CAP.h + 0.32;
  top.add(glow);

  // ---------- Steine ----------
  const slabs = new Map(); // qKey → { mesh, mat, insc, anim }
  const slabMat = (k) => plaster({ tone: 0.02 + k * 0.035, roughness: 0.78 });

  function makeSlab(qKey, optKey, k) {
    const s = SLAB[k];
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(s.w, H * 0.985, s.d, 3, 0.022), slabMat(k));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.qKey = qKey;
    group.add(mesh);
    const wobbly = !isRecommended(qKey, optKey);
    const pw = s.w * 0.9;
    const ph = H * 0.62;
    const { map, emissiveMap } = inscription(optionLabel(qKey, optKey), pw, ph, wobbly);
    const imat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(PALETTE.light),
      emissiveIntensity: 0,
      transparent: true,
      roughness: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), imat);
    plate.position.z = s.d / 2 + 0.002;
    plate.userData.qKey = qKey;
    group.add(plate);
    plinth.add(group);
    return { group, mesh, plate, imat, k, wobbly, anim: 1, delay: 0, flash: 0, opt: optKey };
  }

  function slabTarget(rec) {
    const k = rec.k;
    const sgn = k % 2 ? -1 : 1;
    return {
      x: rec.wobbly ? sgn * 0.07 : 0,
      y: k * H + H / 2,
      z: rec.wobbly ? 0.03 : 0,
      ry: rec.wobbly ? sgn * 0.075 : (k % 2 ? -1 : 1) * 0.008,
    };
  }

  function disposeSlab(rec) {
    plinth.remove(rec.group);
    rec.mesh.geometry.dispose();
    rec.mesh.material.dispose();
    rec.plate.geometry.dispose();
    rec.imat.map.dispose();
    rec.imat.emissiveMap.dispose();
    rec.imat.dispose();
  }

  // ---------- Büsten (wer verantwortet) ----------
  const BUSTS = {
    tandem: [
      ['aufsicht', -1.5, -1.35, 0.38, 0.78],
      ['lehrer', -2.15, -1.95, 0.46, 0.76],
    ],
    direktorin: [['direktorin', -1.6, -1.45, 0.42, 0.8]],
    alle: [
      ['aufsicht', -1.5, -1.35, 0.38, 0.7],
      ['lehrer', -2.12, -1.95, 0.46, 0.7],
      ['direktorin', -2.75, -2.55, 0.5, 0.7],
      ['schuelerin', -0.85, -2.35, 0.25, 0.7],
    ],
  };
  const bustCache = {};
  const bustGroup = new THREE.Group();
  scene.add(bustGroup);
  let bustSet = [];
  function showBusts(opt) {
    bustSet.forEach((b) => (b.userData.want = 0));
    const list = BUSTS[opt] || [];
    const all = opt === 'alle';
    bustLight.position.set(-3.6, 4.6, 2.6);
    bustLight.angle = all ? 0.75 : 0.62;
    bustLight.target.position.set(-1.6, 0.8, -1.6);
    bustLight.target.updateMatrixWorld();
    list.forEach(([key, x, z, ry, sc], i) => {
      const id = `${opt}:${key}`;
      let b = bustCache[id];
      if (!b) {
        b = new THREE.Group();
        const ped = pedestal({ h: 0.42, w: 0.5, d: 0.44, dark: true });
        const bu = bust(key);
        bu.position.y = 0.42;
        b.add(ped, bu);
        const cs = contactShadow(0.45, 0.5);
        b.add(cs);
        b.position.set(x, 0, z);
        b.rotation.y = ry;
        b.userData = { sc, want: 0, s: 0, delay: i * 0.12 };
        b.scale.setScalar(0.0001);
        bustCache[id] = b;
        bustGroup.add(b);
      }
      b.userData.want = 1;
      b.userData.delay = i * 0.12;
      if (!bustSet.includes(b)) bustSet.push(b);
    });
  }

  // ---------- Licht: Taschenlampe der Jury + Museumsspot ----------
  const juryTorch = torch(ctx, {
    scene,
    camera,
    host,
    origin: new THREE.Vector3(3.2, 4.2, 6.4),
    intensity: 190,
    angle: 0.2,
    penumbra: 0.7,
    coneOpacity: 0.1,
    autoSweep: { center: new THREE.Vector3(-0.1, 0.45, 0.1), radius: [0.85, 0.3] },
    plane: { normal: new THREE.Vector3(0, 0, 1), constant: -0.4 },
  });
  const dummyHost = document.createElement('div');
  const spot = torch(ctx, {
    scene,
    camera,
    host: dummyHost,
    origin: new THREE.Vector3(0.35, 6.6, 0.9),
    intensity: 0,
    color: PALETTE.lightWarm,
    angle: 0.19,
    penumbra: 0.45,
    coneOpacity: 0,
    cone: false,
    autoSweep: false,
  });
  const coolC = new THREE.Color('#8ea2d6');
  const warmC = new THREE.Color(PALETTE.light);
  // eigener Volumenkegel: hell bis hinunter auf den Prototyp, weich an Kante und Spitze
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#8ea2d6') }, uOpacity: { value: 0 } },
    vertexShader: `
      varying float vH; varying vec3 vN; varying vec3 vV;
      void main(){
        vH = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity;
      varying float vH; varying vec3 vN; varying vec3 vV;
      void main(){
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 3.0);
        float ends = smoothstep(0.0, 0.12, vH) * smoothstep(1.0, 0.7, vH);
        float body = 0.55 + 0.45 * (1.0 - vH);
        float a = edge * ends * body * uOpacity;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.CylinderGeometry(0.05, 1, 1, 64, 1, true);
  beamGeo.translate(0, 0.5, 0); // Fuß bei y=0, Spitze bei y=1
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.frustumCulled = false;
  beam.renderOrder = 10;
  scene.add(beam);
  const beamUp = new THREE.Vector3(0, 1, 0);
  const beamDir = new THREE.Vector3();
  const coneC = beamMat.uniforms.uColor.value;
  const spotCool = new THREE.Color('#b9c6ea');
  const spotWarm = new THREE.Color(PALETTE.lightWarm);
  const motes = dust(scene, { count: 320, box: [1.5, 4.6, 1.5], center: [0.18, 3.6, 0.45], size: 0.022, opacity: 0 });

  // ---------- Zustand ----------
  let placed = 0; // Anzahl Steine
  let capY = 0;
  let lit = 0; // 0..1 (Vorglühen mit Steinen)
  let on = 0; // 0..1 Pilot steht
  let flash = 0;
  let pendingFlash = false;
  let complete = false;
  const protoAim = new THREE.Vector3();

  function layout(state) {
    // Steine nach Reihenfolge stapeln (unten = zuerst gesetzt)
    state.order.forEach((qKey, k) => {
      const rec = slabs.get(qKey);
      if (rec) rec.k = k;
    });
    placed = state.order.length;
    complete = placed === QUESTIONS.length;
    ghosts.forEach((g, k) => (g.userData.op = k < placed ? 0 : 0.5));
  }

  function place(qKey, state, isNew) {
    const optKey = state.answers[qKey];
    const old = slabs.get(qKey);
    const k = state.order.indexOf(qKey);
    if (old && old.opt === optKey) return;
    const rec = makeSlab(qKey, optKey, k);
    if (old) {
      // Antwort geändert: Stein tauschen, kurz aufleuchten
      rec.anim = 1;
      rec.flash = 1;
      disposeSlab(old);
    } else {
      rec.anim = 0;
      rec.t0 = performance.now() + (reduced ? 0 : 280);
    }
    slabs.set(qKey, rec);
    layout(state);
    applySlab(rec);
    if (qKey === 'wer') showBusts(optKey);
    if (isNew && complete) pendingFlash = true;
  }

  function applySlab(rec) {
    const t = slabTarget(rec);
    const p = THREE.MathUtils.clamp(rec.anim, 0, 1);
    const e = reduced ? p : easeBack(p);
    rec.group.position.set(THREE.MathUtils.lerp(-5.2, t.x, e), t.y + (reduced ? 0 : Math.sin(p * Math.PI) * 0.18), t.z);
    rec.group.rotation.y = THREE.MathUtils.lerp(-0.5, t.ry, ease(p));
    rec.group.rotation.z = reduced ? 0 : Math.sin(p * Math.PI) * 0.06;
  }

  function restore(state) {
    slabs.forEach(disposeSlab);
    slabs.clear();
    state.order.forEach((qKey, k) => {
      const rec = makeSlab(qKey, state.answers[qKey], k);
      rec.anim = 1;
      slabs.set(qKey, rec);
    });
    layout(state);
    slabs.forEach(applySlab);
    capY = placed * H;
    top.position.y = capY;
    on = complete ? 1 : 0;
    lit = placed / 4;
    flash = 0;
    pendingFlash = false;
    bustSet.forEach((b) => {
      b.userData.want = 0;
      b.userData.s = 0;
      b.scale.setScalar(0.0001);
    });
    if (state.answers.wer) {
      showBusts(state.answers.wer);
      bustSet.forEach((b) => {
        if (b.userData.want) {
          b.userData.s = 1;
          b.scale.setScalar(b.userData.sc);
        }
      });
    }
    ghosts.forEach((g) => g.userData.edges.material.opacity = g.userData.op);
  }

  function reset() {
    restore({ answers: {}, order: [] });
  }

  function setPrototype(info) {
    if (protoObj) {
      protoHolder.remove(protoObj);
      protoObj.traverse((o) => {
        o.geometry?.dispose?.();
      });
    }
    protoObj = buildPrototype(info.key);
    protoObj.traverse((o) => {
      if (o.isMesh) o.userData.proto = true;
    });
    protoHolder.add(protoObj);
    medal.visible = true;
  }

  // ---------- Kamera / Bildausschnitt ----------
  let portrait = false;
  function resize(w, h) {
    portrait = w / h < 1.05;
    if (portrait) {
      camera.fov = 38;
      camera.position.set(0.4, 2.45, 6.5);
      camera.clearViewOffset();
      camera.lookAt(-0.35, 1.38, -0.4);
    } else {
      camera.fov = 29;
      camera.position.set(0.9, 2.35, 7.6);
      camera.lookAt(-0.2, 1.08, 0);
      // Sockel nach links schieben, rechts Platz für die Fragen
      const s = 0.3;
      camera.setViewOffset(w * (1 + s), h, w * s, 0, w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // ---------- Klick / Hover ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickables = () => {
    const arr = [];
    slabs.forEach((r) => arr.push(r.mesh, r.plate));
    ghosts.forEach((g) => g.userData.op > 0 && arr.push(g.userData.hit));
    arr.push(cap);
    if (protoObj) arr.push(protoObj);
    return arr;
  };
  const hitAt = (e) => {
    const r = host.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(pickables(), true)[0] || null;
  };
  let down = null;
  const onDown = (e) => (down = { x: e.clientX, y: e.clientY });
  const onUp = (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return (down = null);
    down = null;
    const h = hitAt(e);
    if (!h) return;
    let o = h.object;
    while (o && !o.userData.qKey && !o.userData.ghost && !o.userData.proto) o = o.parent;
    if (!o) return;
    handlers.onPick(o.userData.qKey || null);
  };
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    host.style.cursor = hitAt(e) ? 'pointer' : '';
  };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointermove', onMove);

  // ---------- Frame ----------
  let focusKey = null;
  let focusT = 0;
  function frame(dt, t) {
    // Steine einfliegen
    slabs.forEach((rec) => {
      // Zeitbasiert (Wanduhr), damit langsame Grafik die Animation nicht verschleppt
      if (rec.anim < 1 && rec.t0 != null) rec.anim = THREE.MathUtils.clamp((performance.now() - rec.t0) / (reduced ? 250 : 1050), 0, 1);
      applySlab(rec);
      rec.flash = Math.max(0, rec.flash - dt * 1.2);
      const pulse = focusKey === rec.group.children[0].userData.qKey ? Math.max(0, focusT) : 0;
      rec.imat.emissiveIntensity = rec.flash * 0.6 + pulse * 0.45;
    });
    focusT -= dt * 1.4;
    // Geister ein-/ausblenden, offene Steine atmen leicht
    ghosts.forEach((g, k) => {
      const m = g.userData.edges.material;
      const breathe = !reduced && g.userData.op > 0 && k === placed ? 0.18 * (0.5 + 0.5 * Math.sin(t * 2.4)) : 0;
      m.opacity = damp(m.opacity, g.userData.op + breathe, 8, dt);
      g.visible = m.opacity > 0.01;
    });
    // Sockel hebt sich
    capY = damp(capY, placed * H, reduced ? 30 : 5.5, dt);
    top.position.y = capY;
    // Licht
    const targetLit = placed / 4;
    lit = damp(lit, targetLit, 3, dt);
    // Licht erst, wenn der letzte Stein gelandet ist
    let landed = true;
    slabs.forEach((r) => (landed = landed && r.anim >= 1));
    if (pendingFlash && landed) {
      pendingFlash = false;
      flash = 1;
    }
    on = damp(on, complete && landed ? 1 : 0, reduced ? 20 : 2.2, dt);
    flash = Math.max(0, flash - dt * 0.9);
    protoAim.set(0, capY + CAP.h + 0.28, 0);
    spot.aimAt(protoAim, 100000);
    spot.spot.intensity = 4 + 10 * lit + 150 * on + 90 * flash;
    spot.spot.color.copy(spotCool).lerp(spotWarm, on);
    coneC.copy(coolC).lerp(warmC, on);
    beamMat.uniforms.uOpacity.value = 0.022 + 0.05 * lit + 0.55 * on + 0.3 * flash;
    {
      // Kegel vom Spot bis knapp unter die Deckplatte (Lichtfleck auf dem Sockel)
      const foot = new THREE.Vector3(0, capY + CAP.h * 0.5, 0);
      beamDir.subVectors(spot.spot.position, foot);
      const L = beamDir.length();
      beam.position.copy(foot);
      beam.quaternion.setFromUnitVectors(beamUp, beamDir.normalize());
      const R = Math.tan(spot.spot.angle) * L * 0.92;
      beam.scale.set(R, L, R);
    }
    spill.intensity = 7 * on;
    bustLight.intensity = bustSet.some((b) => b.userData.want) ? 9 + 6 * on : 0;
    spot.update(dt);
    juryTorch.spot.intensity = 190 * (1 - on);
    juryTorch.cone.material.uniforms.uOpacity.value = 0.1 * (1 - on);
    juryTorch.update(dt);
    motes.material.opacity = 0.75 * on;
    motes.visible = on > 0.02;
    if (!reduced && motes.visible) motes.userData.update(t);
    glow.material.opacity = 0.65 * on + 0.5 * flash;
    glow.scale.setScalar(1.3 + flash * 1.4 + (reduced ? 0 : Math.sin(t * 1.3) * 0.05 * on));
    // Büsten
    bustSet.forEach((b) => {
      const u = b.userData;
      if (u.want && u.delay > 0) {
        u.delay -= dt;
        return;
      }
      u.s = damp(u.s, u.want, reduced ? 30 : 5, dt);
      b.scale.setScalar(Math.max(0.0001, u.s * u.sc));
      b.visible = u.s > 0.01;
    });
    // Prototyp: sanftes Schweben nur vor dem Pilot (instabil), danach ruhig
    if (protoObj && !reduced) protoObj.rotation.y = Math.sin(t * 0.35) * 0.12;
    // Kamera: minimale Atembewegung
    if (!reduced) {
      const base = portrait ? 6.5 : 7.6;
      camera.position.z = base + Math.sin(t * 0.13) * 0.05 - on * 0.25;
    }
  }

  ctx.gl.view({ host, scene, camera, frame, resize });

  return {
    setPrototype,
    restore,
    place,
    reset,
    focus(qKey) {
      focusKey = qKey;
      focusT = 1;
    },
    enter() {},
    leave() {},
  };
}
