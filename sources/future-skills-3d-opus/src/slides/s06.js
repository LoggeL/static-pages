// S06 · „Welche Idee bauen wir?“ – drei Prototyp-Ideen auf Sockeln, die Jury wählt, die Szene baut sich um.
import * as THREE from 'three';
import './s06.css';
import { PALETTE, room, pedestal, torch, dust, damp, contactShadow } from '../core/kit.js';
import { materials, lampSet, chest, curatorSet, amphora, ammonite, armillary, painting, placard, digitSprite, handCard } from './s06-models.js';
import { buildFallback } from './s06-fallback.js';

export const OPTIONS = [
  { key: 'lampe', name: 'Taschenlampen-Tour', say: 'Taschenlampen-Tour: Saal abgedunkelt, jede Kleingruppe bekommt eine Lampe und einen Suchauftrag.' },
  { key: 'raetsel', name: 'Rätselkiste', say: 'Rätselkiste: Die Kiste ist verschlossen, der Zahlencode steckt in den Exponaten.' },
  { key: 'kurator', name: 'Klasse kuratiert', say: 'Kuratieren für zehn Minuten: Die Klasse schreibt eigene Schilder an die Exponate.' },
];
const KEYS = OPTIONS.map((o) => o.key);
import { HMW_DEFAULT } from '../core/story.js';
export const DEFAULT_HMW = HMW_DEFAULT;
export function hmwText(v) {
  if (!v) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'object') return String(v.text || v.question || v.q || v.label || '').trim();
  return '';
}
const CODE = [4, 2, 7, 1];

const ss = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Lichtkegel-Shader (wie im Kit) für feste Spots und die Gruppen-Lampen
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
    float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);
    float fall = mix(0.3, 1.0, pow(vAlong, 1.4)) * smoothstep(0.0, 0.18, vAlong) * (1.0 - smoothstep(0.96, 1.0, vAlong));
    float a = edge * fall * uOpacity;
    gl_FragColor = vec4(uColor * a, a);
  }`;
function beam(color, opacity) {
  const geo = new THREE.CylinderGeometry(0.01, 1, 1, 48, 1, true);
  geo.translate(0, -0.5, 0);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: coneVS,
    fragmentShader: coneFS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 10;
  m.frustumCulled = false;
  m.userData.base = opacity;
  m.userData.set = (from, to, angle) => {
    const len = Math.max(0.01, from.distanceTo(to));
    const rad = Math.tan(angle) * len;
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(rad, rad, len);
  };
  return m;
}

// Faden aus Licht: Ziffer im Exponat → Codezeile über der Kiste
const threadVS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const threadFS = /* glsl */ `
  uniform float uDraw; uniform float uOpacity; uniform float uTime; varying vec2 vUv;
  void main(){
    float body = step(vUv.x, uDraw);
    float head = smoothstep(uDraw - 0.12, uDraw, vUv.x) * body;
    float dash = 0.55 + 0.45 * sin(vUv.x * 90.0 - uTime * 6.0);
    float a = body * (0.35 * dash + 1.2 * head) * uOpacity;
    gl_FragColor = vec4(vec3(1.0, 0.88, 0.35) * a, a);
  }`;

export default {
  id: 's06',
  title: 'Welche Idee bauen wir?',
  kind: ['fall'],
  notes: {
    time: 'ca. 3–4 Min. · anpassbar (kurz, ca. 2 Min.: Ideen nur zeigen, sofort abstimmen)',
    goal:
      'Die Jury erlebt den Schritt von mehreren Ideen zu EINEM Prototyp: Sie entscheidet per Handzeichen, welche Idee das Team baut – und sieht sofort, wie sich der Saal dadurch verändert. Die Wahl trägt in den Test auf Folie 7.',
    steps: [
      'Erzählen: Leitfrage oben links vorlesen. Sie stammt aus Folie 4; fehlt dort eine Auswahl, steht hier eine angenommene Frage („ändern“ springt zu Folie 4).',
      'Erzählen: die drei Ideen vorstellen und dabei mit dem Pointer auf das Objekt zeigen (Taschenlampe, Kiste, Kartenstapel) – pro Idee ein Satz.',
      'Moderieren: Abstimmung per Handzeichen, nacheinander fragen, grob zählen. Danach auf das Objekt oder den Namen darunter klicken.',
      'Gleichstand neutral auflösen und vorher ansagen: zweite Runde nur zwischen den gleichauf liegenden Ideen; bleibt es gleich, entscheidet ein Münzwurf. So entsteht nicht der Eindruck, das Team lenke das Ergebnis.',
      'Szene zwei, drei Sekunden wirken lassen: Saal wird dunkel und Gruppenlampen suchen / Ziffern in den Exponaten öffnen die Kiste / handgeschriebene Etiketten fliegen an die Exponate. Wahl ist änderbar (anderes Objekt anklicken); „Neu starten“ unten rechts löscht alle Entscheidungen.',
      'Optional bei der Taschenlampen-Tour: mit dem Pointer den Lichtkegel der Lampe über die Exponate führen.',
    ],
    say: [
      '„Aus einer Frage sind drei Ideen geworden. Keine davon ist fertig – und das ist Absicht.“',
      '„Erstens: Wir dunkeln den Saal ab, jede Kleingruppe bekommt eine Taschenlampe und einen Suchauftrag. Zweitens: eine verschlossene Kiste – den Zahlencode finden die Kinder nur, wenn sie die Exponate genau anschauen. Drittens: Die Klasse kuratiert zehn Minuten lang und schreibt eigene Schilder.“',
      '„Hand hoch, wer die Taschenlampen-Tour bauen würde … wer die Rätselkiste … wer die Klasse kuratieren lässt.“',
      '„Prototyp heißt: schnell, billig, testbar. Pappe, Klebeband, eine Lampe aus der Schublade – kein fertiges Produkt. Wir wollen in einer Woche wissen, ob es trägt, nicht in einem Jahr.“',
      '„Und bei Ihnen: Wie oft wird die erste Idee gleich groß gebaut – und was kostet es, wenn sie nicht passt?“',
    ],
    resolve:
      'Erfundener Fall: Ideen, Saal und Code gehören zur fiktiven Museumsgeschichte; keine Idee ist „richtig“ – jede zeigt auf Folie 7 eine eigene Schwäche. ' +
      'Fakt (HPI, Prozess): Nach „Ideen finden“ werden Ideen geclustert und mit der Sichtweise abgeglichen; „Prototypen entwickeln“ heißt, Ideen mit einfachen Materialien erfahrbar und testreif zu machen; getestet wird schnell und mit geringem Aufwand, in iterativen Zyklen. ' +
      'Didaktisches Modell: Erst mehrere Ideen, dann wählen – wer nur eine Idee hat, verteidigt sie, statt sie zu prüfen; der Vergleich macht Annahmen sichtbar. Billig muss der Prototyp sein, weil wenig Aufwand es leichter macht, ihn nach einem Fehlschlag zu verwerfen oder nachzubessern. ' +
      'Bezug Profil 10 (Fakt, sinngemäß): ergebnisoffen arbeiten und alle Beteiligten in Problem- und Lösungsdesign einbeziehen – hier entscheidet das Publikum mit. Profil 11 (Fakt, sinngemäß): Experimentierbereitschaft, „Fail Forward“, Fehlertoleranz – ein billiger Prototyp ist ein bewusst kleines Experiment.',
    handover: '„Gewählt ist gewählt – jetzt muss der Prototyp vor echtem Publikum bestehen. Wir testen ihn mit einer Klasse.“',
    sources: ['hpi-dt', 'nextskills-10', 'nextskills-11'],
  },

  build(ctx) {
    const optBtn = (o) => `
      <button type="button" class="s06__opt" role="radio" aria-checked="false" data-key="${o.key}">
        <span class="s06__dot" aria-hidden="true"></span><span class="s06__name">${o.name}</span>
      </button>`;
    ctx.el.innerHTML = `
      <div class="s06" data-choice="">
        <div class="s06__stage" aria-hidden="true"></div>
        <div class="s06__veil" aria-hidden="true"></div>
        <header class="s06__head">
          <p class="s06__lead">
            <span class="label s06__leadlabel">Leitfrage</span>
            <button type="button" class="s06__change" data-nonav hidden>ändern</button>
            <span class="s06__hmw"></span>
          </p>
          <h2 class="q s06__q">Welche Idee <em>bauen</em> wir?</h2>
          <p class="hint s06__hint">Prototyp: schnell, billig, testbar – kein&nbsp;Produkt</p>
        </header>
        <div class="s06__ballot interactive" role="radiogroup" aria-label="Prototyp wählen – nach Handzeichen der Jury">
          ${OPTIONS.map(optBtn).join('')}
        </div>
      </div>`;
    const root = ctx.el.querySelector('.s06');
    const stage = root.querySelector('.s06__stage');
    const hmwEl = root.querySelector('.s06__hmw');
    const leadEl = root.querySelector('.s06__lead');
    const leadLabel = root.querySelector('.s06__leadlabel');
    const changeBtn = root.querySelector('.s06__change');
    const btns = [...root.querySelectorAll('.s06__opt')];
    const portraitMQ = window.matchMedia('(max-aspect-ratio: 1/1)');

    let chosen = null;
    let scene3d = null;
    let fallback = null;

    // ---------- Leitfrage ----------
    const renderLead = () => {
      const t = hmwText(ctx.store.get('hmw'));
      const assumed = !t;
      hmwEl.textContent = `„${(t || DEFAULT_HMW).replace(/^[„"“]+|[“”"]+$/g, '')}“`;
      leadLabel.textContent = assumed ? 'Angenommene Leitfrage' : 'Leitfrage';
      changeBtn.hidden = !assumed;
      leadEl.classList.toggle('is-assumed', assumed);
    };
    changeBtn.addEventListener('click', () => ctx.goto('s04'));
    renderLead();

    // ---------- Wahl ----------
    const renderChoice = () => {
      root.dataset.choice = chosen || '';
      btns.forEach((b) => {
        const on = b.dataset.key === chosen;
        b.setAttribute('aria-checked', String(on));
        b.classList.toggle('is-on', on);
        b.classList.toggle('is-off', !!chosen && !on);
      });
    };
    const choose = (key, { silent = false, fromStore = false } = {}) => {
      key = KEYS.includes(key) ? key : null;
      if (key === chosen) return;
      chosen = key;
      if (!fromStore) ctx.store.set('prototype', key);
      renderChoice();
      scene3d?.setChoice(key);
      fallback?.setChoice(key);
      if (!silent && key) ctx.announce(`Gewählt: ${OPTIONS.find((o) => o.key === key).say}`);
    };
    btns.forEach((b) => b.addEventListener('click', () => choose(b.dataset.key)));

    const offs = [
      ctx.store.on('prototype', (v) => {
        if ((KEYS.includes(v) ? v : null) !== chosen) choose(v, { fromStore: true, silent: true });
      }),
      ctx.store.on('hmw', renderLead),
    ];

    // ---------- Bühne ----------
    if (ctx.gl) {
      stage.classList.add('gl-host');
      scene3d = build3D(ctx, stage, { onPick: (k) => choose(k), btns, portraitMQ });
    } else {
      fallback = buildFallback(ctx, stage, { onPick: (k) => choose(k), btns });
    }

    const initial = ctx.store.get('prototype', null);
    if (KEYS.includes(initial)) {
      chosen = initial;
      renderChoice();
      scene3d?.setChoice(initial, { snap: true });
      fallback?.setChoice(initial, { snap: true });
    }

    return {
      enter() {
        renderLead();
        const v = ctx.store.get('prototype', null);
        if ((KEYS.includes(v) ? v : null) !== chosen) choose(v, { fromStore: true, silent: true });
        scene3d?.enter();
        fallback?.enter();
      },
      leave() {
        scene3d?.leave();
        fallback?.leave();
      },
      reset() {
        chosen = null;
        renderChoice();
        renderLead();
        scene3d?.setChoice(null, { snap: true });
        fallback?.setChoice(null, { snap: true });
      },
      dispose() {
        offs.forEach((f) => f());
      },
    };
  },
};

// =====================================================================
// 3D-Szene
// =====================================================================
function build3D(ctx, host, { onPick, btns, portraitMQ }) {
  const reduced = ctx.reducedMotion;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.night, 13, 28);
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 60);
  const M = materials();

  room(scene, { w: 18, d: 11, h: 10 });
  const BACK = -5.5;

  // Grundlicht
  const hemi = new THREE.HemisphereLight('#4a5c92', '#05070d', 0.9);
  scene.add(hemi);
  const HEMI_C = new THREE.Color('#4a5c92');
  const HEMI_W = new THREE.Color('#8a7f6a');
  const washes = [
    { p: [-2.6, 6.0, -1.2], t: [-2.2, 1.4, -4.4] },
    { p: [2.8, 6.0, -1.4], t: [2.6, 1.8, -5.0] },
  ].map(({ p, t }) => {
    const s = new THREE.SpotLight('#ffefd2', 0, 0, 0.62, 0.9, 1.4);
    s.position.set(...p);
    s.target.position.set(...t);
    scene.add(s, s.target);
    return s;
  });
  const WASH = 80;

  // ---------- Exponate an der Rückwand ----------
  const exhibits = [];
  const addExhibit = (key, obj, plinthH, x, z, opts = {}) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(pedestal({ h: plinthH, w: 0.62, dark: true }));
    g.add(contactShadow(0.6, 0.55));
    obj.position.y = plinthH;
    g.add(obj);
    scene.add(g);
    const pl = placard();
    pl.position.set(0, plinthH - 0.2, 0.31 + 0.008);
    g.add(pl);
    const ex = { key, g, obj, plinthH, placard: pl, digitAt: new THREE.Vector3(...opts.digit), cardAt: new THREE.Vector3(...opts.card), cardRot: opts.cardRot || [0, 0, -0.06] };
    exhibits.push(ex);
    return ex;
  };
  addExhibit('amphora', amphora(M), 1.12, -1.35, -3.55, { digit: [-0.32, 1.2, 0.3], card: [0.0, 0.8, 0.33], cardRot: [0, 0, 0.05] });
  addExhibit('ammonite', ammonite(), 1.22, 1.35, -3.8, { digit: [0.36, 1.45, 0.2], card: [0.0, 0.9, 0.33], cardRot: [0, 0, -0.05] });
  const arm = addExhibit('armillary', armillary(M), 1.02, -5.4, -3.3, { digit: [0.0, 1.38, 0.38], card: [0.0, 0.7, 0.33], cardRot: [0, 0, -0.04] });
  arm.g.rotation.y = 0.35;
  const pg = new THREE.Group();
  pg.position.set(4.1, 2.55, BACK + 0.01);
  pg.add(painting(M));
  scene.add(pg);
  const pPl = placard();
  pPl.position.set(0.98, -0.42, 0.01);
  pg.add(pPl);
  exhibits.push({ key: 'painting', g: pg, obj: pg.children[0], plinthH: 0, placard: pPl, digitAt: new THREE.Vector3(-0.5, 0.3, 0.25), cardAt: new THREE.Vector3(1.02, -0.12, 0.03), cardRot: [0, 0, 0.07] });
  const exTargets = exhibits.map((e) => e.g);

  // ---------- Drei Ideen auf Sockeln ----------
  const SLOTS = { lampe: new THREE.Vector3(-2.55, 0, 0.35), raetsel: new THREE.Vector3(0, 0, 0), kurator: new THREE.Vector3(2.55, 0, 0.35) };
  const FRONT = new THREE.Vector3(0, 0, 1.55);
  const PED_H = 1.0;
  const lampS = lampSet(M);
  const chestS = chest(M);
  const curS = curatorSet(M);
  const payload = { lampe: lampS.group, raetsel: chestS.group, kurator: curS.group };
  const stands = OPTIONS.map((o, i) => {
    const g = new THREE.Group();
    g.position.copy(SLOTS[o.key]);
    g.userData.key = o.key;
    g.add(pedestal({ h: PED_H, w: 0.86, color: '#e4dccb' }));
    g.add(contactShadow(0.75, 0.6));
    const holder = new THREE.Group();
    holder.position.y = PED_H;
    holder.add(payload[o.key]);
    payload[o.key].scale.setScalar(1.45);
    g.add(holder);
    const spot = new THREE.SpotLight('#fff0cf', 0, 0, 0.24, 0.65, 1.3);
    spot.position.set(0.25, PED_H + 4.4, 0.9);
    spot.target.position.set(0, PED_H + 0.15, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.02;
    g.add(spot, spot.target);
    const cone = beam('#fff0cf', 0.2);
    scene.add(cone);
    scene.add(g);
    return { key: o.key, i, g, holder, spot, cone, pos: g.position.clone(), dim: 1, hov: 0, sel: 0 };
  });
  const SPOT = 80;

  const motes = dust(scene, { count: 520, box: [10, 5, 7], center: [0, 2.5, -0.8], size: 0.022, opacity: 0.45 });

  // ---------- A: Taschenlampen-Tour ----------
  const tor = torch(ctx, {
    scene,
    camera,
    host,
    targets: exTargets,
    origin: new THREE.Vector3(-2.5, 1.3, 0.3),
    intensity: 0,
    angle: 0.2,
    penumbra: 0.5,
    coneOpacity: 0,
    autoSweep: { center: new THREE.Vector3(0.4, 1.7, BACK + 0.3), radius: [3.2, 0.1] },
    plane: { normal: new THREE.Vector3(0, 0, 1), constant: -BACK - 0.02 },
  });
  const groupLamps = [
    { from: [-8.4, 1.45, -0.6], ex: 1, ph: 0.2 },
    { from: [8.4, 1.6, -0.9], ex: 0, ph: 2.1 },
    { from: [-8.4, 1.25, -2.6], ex: 3, ph: 4.0 },
    { from: [8.4, 1.2, -2.2], ex: 2, ph: 5.3 },
  ].map((d) => {
    const s = new THREE.SpotLight(PALETTE.lightWarm, 0, 0, 0.1, 0.45, 1.2);
    s.position.set(...d.from);
    scene.add(s, s.target);
    const c = beam(PALETTE.lightWarm, 0.6);
    scene.add(c);
    return { ...d, s, c, aim: new THREE.Vector3() };
  });

  // ---------- B: Rätselkiste ----------
  scene.updateMatrixWorld(true);
  const digitWorld = (ex, out) => ex.g.localToWorld(out.copy(ex.digitAt));
  const codeSlotPos = (i, out) => out.set(FRONT.x - 0.27 + i * 0.18, PED_H + 1.02, FRONT.z + 0.12);
  const digits = exhibits.map((ex, i) => {
    const sp = digitSprite(CODE[i], ex.key === 'painting' ? 0.5 : 0.44);
    scene.add(sp);
    return sp;
  });
  const codeSlots = CODE.map((d) => {
    const sp = digitSprite(d, 0.24);
    scene.add(sp);
    return sp;
  });
  const threadGroup = new THREE.Group();
  scene.add(threadGroup);
  const threads = exhibits.map((ex, i) => {
    const a = digitWorld(ex, new THREE.Vector3());
    const b = codeSlotPos(i, new THREE.Vector3());
    const mid = a.clone().lerp(b, 0.5);
    mid.y += 1.3;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uDraw: { value: 0 }, uOpacity: { value: 0 }, uTime: { value: 0 } },
      vertexShader: threadVS,
      fragmentShader: threadFS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 80, 0.008, 6, false), mat);
    m.frustumCulled = false;
    m.renderOrder = 11;
    threadGroup.add(m);
    return mat;
  });
  const dialTarget = CODE.map((d) => ((d + 0.5) / 10) * Math.PI * 2);
  const dialStart = chestS.dials.map((d) => d.rotation.x);

  // ---------- C: Klasse kuratiert ----------
  const cards = exhibits.map((ex, i) => {
    const c = handCard(M, i + 3, [0.5, 0.34]);
    c.visible = false;
    scene.add(c);
    const end = ex.g.localToWorld(ex.cardAt.clone());
    const endQ = ex.g.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...ex.cardRot)));
    return { c, end, endQ, start: new THREE.Vector3() };
  });
  const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.3));

  // ---------- Kamera ----------
  const CAM = {
    idle: { pos: new THREE.Vector3(0, 2.55, 7.9), look: new THREE.Vector3(0, 1.32, -0.9) },
    pick: { pos: new THREE.Vector3(0, 3.0, 9.3), look: new THREE.Vector3(0, 1.08, -1.7) },
  };
  let aspect = 16 / 9;
  const camPos = CAM.idle.pos.clone();
  const camLook = CAM.idle.look.clone();
  const par = new THREE.Vector2();
  const parT = new THREE.Vector2();
  const camGoal = (k, outP, outL) => {
    outP.lerpVectors(CAM.idle.pos, CAM.pick.pos, k);
    outL.lerpVectors(CAM.idle.look, CAM.pick.look, k);
    const narrow = aspect < 1.25;
    const fit = narrow ? THREE.MathUtils.clamp(0.9 / aspect, 0.9, 1.8) : THREE.MathUtils.clamp(1.78 / aspect, 1, 2.35);
    outP.sub(outL).multiplyScalar(fit).add(outL);
    if (narrow) {
      outL.y += 0.72;
      outP.y += 0.6;
    }
    return outP;
  };

  // ---------- Zustand ----------
  let chosen = null;
  let hoverKey = null;
  const prog = { lampe: 0, raetsel: 0, kurator: 0 };
  let focus = 0;
  let time = 0;
  const RATE = reduced ? 3.2 : 1;
  const PMAX = 3.2;

  const targetFor = (st, out) => {
    if (!chosen) return out.copy(SLOTS[st.key]);
    if (st.key === chosen) return out.copy(FRONT);
    const others = stands.filter((s) => s.key !== chosen);
    return out.set(others.indexOf(st) === 0 ? -3.35 : 3.35, 0, -0.9);
  };

  function snapAll() {
    stands.forEach((st) => {
      targetFor(st, st.pos);
      st.g.position.copy(st.pos);
      st.dim = chosen && st.key !== chosen ? 0.28 : 1;
      st.sel = st.key === chosen ? 1 : 0;
    });
    KEYS.forEach((k) => (prog[k] = k === chosen ? PMAX : 0));
    focus = chosen ? 1 : 0;
    camGoal(focus, camPos, camLook);
  }

  function setChoice(key, { snap = false } = {}) {
    chosen = key;
    if (snap) {
      snapAll();
      apply(0);
    }
  }

  // ---------- Pointer ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitStand = (e) => {
    const r = host.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(stands.map((s) => s.g), true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !o.userData.key) o = o.parent;
    return o?.userData.key || null;
  };
  let down = null;
  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    parT.set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    if (e.pointerType === 'mouse') {
      hoverKey = hitStand(e);
      host.style.cursor = hoverKey ? 'pointer' : '';
    }
  });
  host.addEventListener('pointerleave', () => {
    hoverKey = null;
    parT.set(0, 0);
  });
  host.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
  host.addEventListener('click', (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return;
    const k = hitStand(e);
    if (k) onPick(k);
  });
  btns.forEach((b) => {
    b.addEventListener('pointerenter', () => (hoverKey = b.dataset.key));
    b.addEventListener('pointerleave', () => (hoverKey = null));
    b.addEventListener('focus', () => (hoverKey = b.dataset.key));
    b.addEventListener('blur', () => (hoverKey = null));
  });

  // ---------- Pro Frame ----------
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const q1 = new THREE.Quaternion();
  const dummy = new THREE.Object3D();
  const restAim = new THREE.Vector3();
  const wanderBase = new THREE.Vector3();

  function apply(dt) {
    const t = time;
    const A = prog.lampe;
    const B = prog.raetsel;
    const C = prog.kurator;
    const dark = ss(0.15, 1.1, A);
    const warm = ss(0.2, 1.2, C);
    const lamb = reduced ? 14 : 3.2;
    const k1 = (l) => (dt === 0 ? 1 : 1 - Math.exp(-l * dt));

    // Sockel bewegen
    stands.forEach((st) => {
      targetFor(st, v1);
      st.pos.lerp(v1, k1(lamb * 0.9));
      st.g.position.copy(st.pos);
      const isSel = st.key === chosen;
      st.sel = THREE.MathUtils.lerp(st.sel, isSel ? 1 : 0, k1(lamb));
      st.dim = THREE.MathUtils.lerp(st.dim, chosen && !isSel ? 0.28 : 1, k1(lamb));
      st.hov = THREE.MathUtils.lerp(st.hov, hoverKey === st.key ? 1 : 0, k1(8));
      const face = Math.atan2(camPos.x - st.pos.x, camPos.z - st.pos.z) * 0.55;
      const sway = reduced ? 0 : Math.sin(t * 0.45 + st.i * 2.1) * 0.1 * (1 - st.sel);
      st.holder.rotation.y = THREE.MathUtils.lerp(st.holder.rotation.y, face + sway, k1(4));
      st.holder.position.y = PED_H + 0.025 * st.hov;
      st.holder.scale.setScalar(1 + 0.16 * st.sel);
      // Licht
      let k = st.dim * (1 + 0.45 * st.hov);
      k *= 1 - (st.key === 'lampe' ? 0.72 : 0.9) * dark;
      k *= 1 + 0.25 * warm;
      st.spot.intensity = SPOT * k;
      st.g.updateMatrixWorld();
      st.spot.getWorldPosition(v1);
      st.spot.target.getWorldPosition(v2);
      v2.y -= 0.15;
      st.cone.userData.set(v1, v2, st.spot.angle * 0.92);
      st.cone.material.uniforms.uOpacity.value = st.cone.userData.base * k;
    });

    hemi.intensity = 0.9 * (1 - 0.9 * dark) * (1 + 0.35 * warm);
    hemi.color.copy(HEMI_C).lerp(HEMI_W, warm * 0.5);
    washes.forEach((w) => (w.intensity = WASH * (1 - 0.94 * dark) * (1 + 0.55 * warm) * (1 - 0.35 * ss(0.2, 1, B))));
    motes.material.opacity = 0.45 * (1 - 0.4 * dark);

    // A · Taschenlampe auf dem Sockel + Gruppenlampen
    const on = ss(0.7, 1.4, A);
    lampS.lamp.userData.lens.emissiveIntensity = 0.12 + on * 7;
    lampS.lamp.userData.head.getWorldPosition(v1);
    tor.setOrigin(v1);
    tor.spot.intensity = 95 * on;
    tor.cone.material.uniforms.uOpacity.value = 0.42 * on;
    tor.cone.visible = on > 0.001;
    tor.update(dt || 0.016);
    if (dt === 0) tor.spot.position.copy(v1);
    // Lampe zeigt auf den Lichtpunkt bzw. ruht schräg nach hinten
    const parent = lampS.pivot.parent;
    parent.updateMatrixWorld();
    restAim.set(-0.6, 0.45, -1).applyMatrix4(parent.matrixWorld);
    v2.copy(restAim).lerp(tor.aim, on);
    dummy.position.copy(lampS.pivot.position);
    parent.add(dummy);
    dummy.lookAt(v2);
    parent.remove(dummy);
    lampS.pivot.quaternion.slerp(dummy.quaternion, k1(8));

    const on2 = ss(1.1, 2.1, A);
    groupLamps.forEach((gl, i) => {
      const ex = exhibits[gl.ex];
      ex.g.getWorldPosition(wanderBase);
      wanderBase.y = ex.key === 'painting' ? 2.55 : ex.plinthH + 0.4;
      if (!reduced) {
        wanderBase.x += Math.sin(t * 0.55 + gl.ph) * 0.55;
        wanderBase.y += Math.sin(t * 0.8 + gl.ph * 1.3) * 0.25;
      }
      gl.aim.lerp(wanderBase, k1(3));
      gl.s.target.position.copy(gl.aim);
      gl.s.target.updateMatrixWorld();
      const k = THREE.MathUtils.clamp(on2 * 1.4 - i * 0.12, 0, 1);
      gl.s.intensity = 70 * k;
      gl.c.userData.set(gl.s.position, gl.aim, gl.s.angle);
      gl.c.material.uniforms.uOpacity.value = gl.c.userData.base * k;
      gl.c.visible = k > 0.001;
    });

    // B · Ziffern, Fäden, Schloss, Deckel
    const digIn = ss(0.55, 1.15, B);
    const draw = ss(1.0, 1.9, B);
    const codeIn = ss(1.75, 2.15, B);
    const roll = ss(1.85, 2.45, B);
    const open = ss(2.35, 3.1, B);
    exhibits.forEach((ex, i) => {
      digitWorld(ex, digits[i].position);
      const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 2.2 + i);
      digits[i].material.opacity = digIn * (1 - 0.5 * codeIn) * pulse;
      digits[i].visible = digIn > 0.001;
      threads[i].uniforms.uDraw.value = draw * 1.12;
      threads[i].uniforms.uOpacity.value = ss(0.95, 1.1, B) * (1 - 0.65 * open);
      threads[i].uniforms.uTime.value = reduced ? 0 : t;
      codeSlotPos(i, codeSlots[i].position);
      codeSlots[i].material.opacity = codeIn * (1 - 0.5 * open);
      codeSlots[i].visible = codeIn > 0.001;
      const sc = 0.24 * (0.6 + 0.4 * codeIn);
      codeSlots[i].scale.set(sc, sc, 1);
    });
    threadGroup.visible = B > 0.9;
    chestS.dials.forEach((d, i) => (d.rotation.x = THREE.MathUtils.lerp(dialStart[i], dialTarget[i] + Math.PI * 4, roll)));
    chestS.lidPivot.rotation.x = -2.3 * open;
    chestS.glowMat.opacity = open;
    chestS.light.intensity = open * 3.5;
    chestS.scroll.visible = open > 0.3;
    chestS.hasp.visible = open < 0.45;

    // C · Etiketten fliegen vom Stapel an die Exponate
    curS.stackTop.getWorldPosition(v1);
    cards.forEach((cd, i) => {
      const f = ss(0.75 + i * 0.18, 1.55 + i * 0.18, C);
      const w = ss(1.55 + i * 0.22, 2.45 + i * 0.22, C);
      cd.c.visible = f > 0.001;
      if (f < 0.02) cd.start.copy(v1);
      if (!cd.c.visible) return;
      v2.lerpVectors(cd.start, cd.end, f);
      v2.y += Math.sin(f * Math.PI) * 1.1;
      cd.c.position.copy(v2);
      q1.copy(flatQ).slerp(cd.endQ, f);
      cd.c.quaternion.copy(q1);
      cd.c.scale.setScalar(0.55 + 0.45 * f);
      cd.c.userData.reveal(w);
    });
    exhibits.forEach((ex) => (ex.placard.userData.mat.opacity = 1 - 0.75 * warm));

    if (!reduced) {
      arm.obj.userData.sphere.rotation.y = t * 0.15;
      motes.userData.update(t);
    }
  }

  function frame(dt) {
    // erster Frame nach go() kann ein negatives dt liefern (rAF-Zeitstempel < lastT)
    dt = Math.min(0.1, Math.max(0, dt || 0));
    time += dt;
    KEYS.forEach((k) => {
      const dir = k === chosen ? 1 : -2.4;
      prog[k] = THREE.MathUtils.clamp(prog[k] + dir * dt * RATE, 0, PMAX);
    });
    focus = damp(focus, chosen ? 1 : 0, reduced ? 12 : 2.2, dt);
    apply(dt);
    camGoal(focus, v1, v2);
    if (!reduced) par.lerp(parT, 1 - Math.exp(-2.5 * dt));
    camPos.lerp(v1, 1 - Math.exp(-4 * dt));
    camLook.lerp(v2, 1 - Math.exp(-4 * dt));
    camera.position.copy(camPos);
    if (!reduced) {
      camera.position.x += par.x * 0.35;
      camera.position.y -= par.y * 0.15;
    }
    camera.lookAt(camLook);
    placeLabels();
  }

  // Namen unter den Sockeln (Querformat) – folgen den Sockeln
  const wHost = { w: 1, h: 1 };
  function placeLabels() {
    if (portraitMQ.matches) {
      btns.forEach((b) => {
        b.style.left = '';
        b.style.top = '';
      });
      return;
    }
    camera.updateMatrixWorld();
    stands.forEach((st) => {
      const b = btns[st.i];
      v1.set(st.pos.x, 0, st.pos.z + 0.55).project(camera);
      const x = (v1.x * 0.5 + 0.5) * wHost.w;
      const y = (-v1.y * 0.5 + 0.5) * wHost.h;
      const maxY = wHost.h - 92 - b.offsetHeight;
      const half = b.offsetWidth / 2 + 14;
      b.style.left = `${Math.round(THREE.MathUtils.clamp(x, half, wHost.w - half))}px`;
      b.style.top = `${Math.round(Math.min(maxY, y + 8))}px`;
    });
  }

  ctx.gl.view({
    host,
    scene,
    camera,
    frame,
    resize(w, h) {
      aspect = w / h;
      camera.fov = aspect < 1.25 ? 52 : 36;
      camera.updateProjectionMatrix();
      wHost.w = w;
      wHost.h = h;
      camGoal(focus, camPos, camLook);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      placeLabels();
    },
  });
  snapAll();
  apply(0);

  return {
    setChoice,
    enter() {
      // beim Betreten die Verwandlung noch einmal sichtbar aufbauen
      if (chosen && !reduced) KEYS.forEach((k) => (prog[k] = k === chosen ? Math.min(prog[k], 0.4) : 0));
    },
    leave() {},
  };
}
