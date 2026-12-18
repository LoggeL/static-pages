// S03 · „Was sehen Sie wirklich?“ – Beobachten im dunklen Saal.
// Die Jury leuchtet mit der Taschenlampe vier Spuren einer (fiktiven) Schulklasse aus,
// dreht jede Karte um (Beobachtung ↔ Annahme). Pointe „Licht an“: In der Ecke stand
// die ganze Zeit die Aufsicht – sie hat alles gesehen, gefragt hat sie niemand.
import * as THREE from 'three';
import './s03.css';
import { torch, pick, fallbackTorch } from '../core/kit.js';
import { createScene, POSES as POSES_L, POSES_P } from './s03-scene.js';
import { flatSVG, HOT } from './s03-flat.js';

const CLUES = [
  { id: 'schild', name: 'Schild', obs: 'Das Schild: eine Textwand, winzige Schrift.', ass: '„Die brauchen mehr Erklärung.“' },
  { id: 'vitrine', name: 'Vitrine', obs: 'Abdrücke nur an der Vitrine mit Kurbel.', ass: '„Die fassen alles an.“' },
  { id: 'bank', name: 'Bank', obs: 'Nur eine Bank – ringsum Schuhspuren.', ass: '„Die sind halt faul.“' },
  { id: 'blatt', name: 'Arbeitsblatt', obs: 'Arbeitsblatt: nur Jahreszahlen. Am Rand ein Grammophon.', ass: '„Die interessiert nichts.“' },
];
const BY_ID = Object.fromEntries(CLUES.map((c, i) => [c.id, { ...c, n: i + 1 }]));
const MOVES = { schilder: 'mehr Schilder', verbot: 'Handys abgeben', fragen: 'erst hinschauen' };
const DEFAULT_MOVE = 'schilder';
const DWELL = 0.75; // Sekunden im Lichtkegel bis zum Fund
const ACTIVE_MS = 2600; // Fund nur bei echter Eingabe, nicht beim Auto-Schwenk

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default {
  id: 's03',
  title: 'Was sehen Sie wirklich?',
  kind: ['fall', 'modell'],
  notes: {
    time: 'ca. 3–4 Min. · kürzbar auf 2 Min. (zwei Spuren finden, dann „Licht an“)',
    goal: 'Die Jury erlebt, wie schnell aus einer Spur ein Urteil über Menschen wird – und trennt bewusst, was wirklich zu sehen ist (<b>Beobachtung</b>), von dem, was man hineinliest (<b>Annahme</b>). Pointe: Die beste Quelle stand die ganze Zeit im Raum und wurde nie gefragt.',
    steps: [
      '<b>Leuchten:</b> Maus oder Finger über den Saal führen. Bleibt der Lichtkegel kurz auf einer Spur, rastet sie ein (gelber Punkt). Klick/Antippen auf das Objekt findet sie sofort. Ohne Eingabe schwenkt die Lampe allein – dabei wird nichts gefunden.',
      '<b>Jury leuchten lassen:</b> Laptop/Tablet an eine Person aus der Jury geben – oder die Jury ruft Richtungen zu („weiter rechts, zur Vitrine“) und Person A führt die Lampe.',
      '<b>Vier Spuren:</b> ① Schild neben dem Gemälde (Textwand) · ② Vitrine mit Grammophon – Fingerabdrücke nur dort, die zweite Vitrine ist sauber · ③ die einzige Bank, ringsum Schuhspuren · ④ Arbeitsblatt am Boden (nur Jahreszahl-Fragen, am Rand ein gezeichnetes Grammophon: „wie klingt das?“).',
      '<b>Umdrehen:</b> Jeder Fund erscheint unten links als Karte mit der Beobachtung. Karte anklicken → Rückseite zeigt die typische Annahme. Mit den Punkten ①–④ oder den gelben Markern im Bild zwischen den Karten wechseln.',
      '<b>Licht an:</b> Nach vier Funden geht das Licht von selbst an, sonst Schaltfläche „Licht an“. Gelbe Linien zeigen: Die Aufsicht hatte jede Spur im Blick. „Licht aus“ = neue Runde (z. B. Generalprobe).',
      '<b>Ohne Maus:</b> Mit Tab zu Karte, Punkten ①–④ und „Licht an“; Enter dreht um bzw. schaltet. (Leertaste und Pfeile blättern wie immer die Folie weiter.) Ohne WebGL zeigt die Folie dieselbe Szene als Zeichnung mit Taschenlampe.',
      'Oben links steht die Wahl aus Folie 2. Fehlt sie, ist „mehr Schilder“ angenommen; „ändern“ springt zu Folie 2.',
    ],
    say: [
      '„Es ist nach Schließung. Die Klasse ist weg – aber sie hat Spuren hinterlassen. Sie haben die Lampe: Was sehen Sie wirklich?“',
      'Nach dem ersten Fund: „Was genau sehen Sie da? … Und was denken Sie sich dazu?“ – Wenn jemand deutet: „Ist das zu sehen – oder ist das schon eine Erklärung?“',
      'Beim Umdrehen von ④: „Den Satz kennen wir alle: ‚Die interessiert nichts.‘ Zu sehen ist aber nur ein Blatt mit Jahreszahl-Fragen – und am Rand hat jemand das Grammophon gezeichnet und gefragt, wie es klingt.“',
      'Bezug Folie 2 – bei „mehr Schilder“: „Dahinter steckte die Annahme: Es fehlt an Information. Das Schild hier ist schon eine Textwand.“ · bei „Handys abgeben“: „Dahinter steckte: Das Handy ist das Problem. Die Abdrücke zeigen eher: Fotografiert wurde das eine Ding, das neugierig macht.“ · bei „erst hinschauen“: „Genau das tun wir gerade – und merken, wie schwer es ist.“',
      'Pointe: „Licht an. … Sie stand die ganze Zeit da. Die Aufsicht. Sie hat jede Klasse gesehen. Gefragt hat sie niemand.“',
      'Transfer: „Wer steht bei Ihnen jeden Tag genau dort, worüber gerade entschieden wird – und wurde noch nie gefragt?“',
    ],
    resolve: '<b>Beobachtung</b> = was alle im Raum gleich sehen, zeigen oder zählen könnten. <b>Annahme</b> = Erklärung, Bewertung oder unterstellte Absicht („die wollen nicht“, „die sind faul“). Annahmen sind nicht verboten – sie werden zu Fragen, die man prüft: „Stimmt das? Wen könnten wir fragen?“ <br><br><b>Kennzeichnung:</b> Saal, Spuren und Aufsicht sind ein <b>erfundener Fall</b>; die Trennung Beobachtung/Annahme ist ein <b>didaktisches Modell</b>. <b>Fakt</b> (HPI, sinngemäß): Im HPI-Prozess ist <i>Beobachten</i> die zweite von sechs Phasen – nach außen blicken, genau hinsehen, Interviews führen, sich in <i>alle</i> Interessengruppen hineinversetzen. <b>Fakt</b> (NextSkills Profil 10, sinngemäß): Design-Thinking-Kompetenz heißt, ergebnisoffen Problem und Lösung zu gestalten und dabei <i>alle Beteiligten</i> einzubeziehen; Bezugskompetenz u. a. Perspektivwechsel. Genau das zeigt die Pointe: Die Aufsicht ist eine Beteiligte, die niemand einbezogen hat – deshalb erscheint im Hellen ◐ „gemeinsam gestalten“. Sie kommt in Folie 4 (Perspektiven) und Folie 7 (Wendepunkt) wieder.',
    handover: '„Die Aufsicht hat alles gesehen. Also schauen wir jetzt durch ihre Augen – und durch die der anderen Beteiligten.“ → Person B, Folie 4.',
    sources: ['hpi-dt', 'nextskills-10'],
  },

  build(ctx) {
    const el = ctx.el;
    const gl = ctx.gl;
    const reduced = ctx.reducedMotion;
    el.innerHTML = `
      <div class="s03" data-state="dark">
        <div class="s03-stage ${gl ? 'gl-host' : 's03-flat'}" data-nonav></div>
        <div class="s03-veil" aria-hidden="true"></div>
        <header class="s03-head">
          <h2 class="q s03-q">
            <span class="s03-q__dark">Was sehen Sie <em>wirklich</em>?</span>
            <span class="s03-q__light">Sie hat <em>alles</em> gesehen.</span>
          </h2>
          <p class="s03-sub">Gefragt hat sie niemand.</p>
          <p class="s03-kdt"><span class="k-dt">gemeinsam gestalten</span></p>
          <p class="s03-move assume"></p>
          <p class="hint s03-hint">Leuchten Sie hinein</p>
        </header>
        <div class="s03-pins"></div>
        <div class="s03-dock">
          <button type="button" class="s03-card" data-side="obs" aria-pressed="false" hidden>
            <span class="s03-card__in">
              <span class="s03-face s03-face--obs"><span class="s03-face__k">Beobachtung</span><span class="s03-face__t"></span></span>
              <span class="s03-face s03-face--ass"><span class="s03-face__k">Annahme</span><span class="s03-face__t"></span></span>
            </span>
          </button>
          <div class="s03-row">
            <div class="s03-slots" role="group" aria-label="Gefundene Spuren">
              ${CLUES.map((c, i) => `<button type="button" class="s03-slot" data-id="${c.id}" data-n="${i + 1}" aria-label="Spur ${i + 1}: noch nicht gefunden" disabled></button>`).join('')}
            </div>
            <button type="button" class="btn s03-lights" aria-pressed="false">Licht an</button>
          </div>
        </div>
      </div>`;
    const root = el.querySelector('.s03');
    const stage = el.querySelector('.s03-stage');
    const pinsEl = el.querySelector('.s03-pins');
    const card = el.querySelector('.s03-card');
    const cardObs = card.querySelector('.s03-face--obs .s03-face__t');
    const cardAss = card.querySelector('.s03-face--ass .s03-face__t');
    const lightsBtn = el.querySelector('.s03-lights');
    const moveEl = el.querySelector('.s03-move');
    const slots = [...el.querySelectorAll('.s03-slot')];

    // ---------- Zustand ----------
    let found = [];
    let selected = null;
    let revealed = false;
    let revealT = 0; // Zeit seit Licht an (s)
    let revealAt = 0;
    let autoTimer = 0;
    let lastInput = -1e9;
    const dwell = Object.fromEntries(CLUES.map((c) => [c.id, 0]));

    // ---------- Pins (HTML über der Szene) ----------
    const pins = {};
    CLUES.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 's03-pin';
      b.dataset.id = c.id;
      b.dataset.n = String(i + 1);
      b.setAttribute('aria-label', `Spur ${i + 1}: ${c.name}`);
      b.hidden = true;
      b.addEventListener('click', () => select(c.id));
      pinsEl.appendChild(b);
      pins[c.id] = b;
    });
    const aufPin = document.createElement('span');
    aufPin.className = 's03-aufpin label';
    aufPin.textContent = 'die Aufsicht';
    aufPin.hidden = true;
    pinsEl.appendChild(aufPin);
    const placeLabel = (node, x, y, w) => {
      const half = (node.offsetWidth || 0) / 2 + 8;
      placePin(node, Math.min(Math.max(x, half), Math.max(half, w - half)), y);
    };
    const placePin = (node, x, y) => {
      node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    };

    // ---------- Wahl aus Folie 2 ----------
    function renderMove() {
      const has = ctx.store.has('firstMove') && MOVES[ctx.store.get('firstMove')];
      const key = has ? ctx.store.get('firstMove') : DEFAULT_MOVE;
      moveEl.innerHTML = has
        ? `Ihre Wahl: <b>${MOVES[key]}</b>`
        : `angenommen: <b>${MOVES[key]}</b> · <button type="button" data-nonav>ändern</button>`;
      moveEl.querySelector('button')?.addEventListener('click', () => ctx.goto('s02'));
    }
    renderMove();
    const offMove = ctx.store.on('firstMove', renderMove);

    // ---------- Karten ----------
    function showCard(id, side = 'obs') {
      const c = BY_ID[id];
      if (!c) return;
      cardObs.textContent = c.obs;
      cardAss.textContent = c.ass;
      card.dataset.n = String(c.n);
      setSide(side);
      if (card.hidden) {
        card.hidden = false;
        card.classList.remove('is-in');
        void card.offsetWidth;
        card.classList.add('is-in');
      } else {
        card.classList.remove('is-swap');
        void card.offsetWidth;
        card.classList.add('is-swap');
      }
    }
    function setSide(side) {
      card.dataset.side = side;
      card.setAttribute('aria-pressed', String(side === 'ass'));
      const c = BY_ID[selected];
      if (c) card.setAttribute('aria-label', `Spur ${c.n}, ${side === 'obs' ? 'Beobachtung' : 'Annahme'}: ${side === 'obs' ? c.obs : c.ass} – Karte umdrehen`);
    }
    card.addEventListener('click', () => {
      if (!selected) return;
      setSide(card.dataset.side === 'obs' ? 'ass' : 'obs');
      const c = BY_ID[selected];
      ctx.announce(card.dataset.side === 'ass' ? `Annahme: ${c.ass}` : `Beobachtung: ${c.obs}`);
    });

    function select(id) {
      if (!found.includes(id)) return;
      selected = id;
      Object.values(pins).forEach((p) => p.classList.toggle('is-sel', p.dataset.id === id));
      slots.forEach((s) => s.classList.toggle('is-sel', s.dataset.id === id));
      showCard(id, 'obs');
    }

    function syncFound() {
      CLUES.forEach((c, i) => {
        const on = found.includes(c.id);
        pins[c.id].hidden = !on;
        const s = slots[i];
        s.disabled = !on;
        s.classList.toggle('is-found', on);
        s.setAttribute('aria-label', on ? `Spur ${i + 1}: ${c.name} – Karte zeigen` : `Spur ${i + 1}: noch nicht gefunden`);
      });
      root.classList.toggle('has-found', found.length > 0);
      root.classList.toggle('all-found', found.length === CLUES.length);
    }

    function find(id, { silent = false } = {}) {
      if (found.includes(id)) {
        if (!silent) select(id);
        return;
      }
      found = [...found, id];
      ctx.store.set('clues', found.slice());
      syncFound();
      const c = BY_ID[id];
      pins[id].classList.remove('is-new');
      void pins[id].offsetWidth;
      pins[id].classList.add('is-new');
      if (!silent) {
        select(id);
        ctx.announce(`Spur ${c.n} gefunden: ${c.obs}`);
      }
      if (found.length === CLUES.length && !revealed) {
        clearTimeout(autoTimer);
        autoTimer = setTimeout(() => setRevealed(true), reduced ? 1200 : 2400);
      }
    }

    function setRevealed(v) {
      clearTimeout(autoTimer);
      if (v === revealed) return;
      revealed = v;
      revealT = 0;
      revealAt = performance.now();
      root.dataset.state = v ? 'light' : 'dark';
      aufPin.hidden = !v;
      lightsBtn.textContent = v ? 'Licht aus' : 'Licht an';
      lightsBtn.setAttribute('aria-pressed', String(v));
      if (v) {
        // Im Hellen ist alles zu sehen: alle Spuren gelten als gefunden
        CLUES.forEach((c) => find(c.id, { silent: true }));
        if (!selected) select(found[0]);
        ctx.announce('Licht an. In der Ecke stand die ganze Zeit die Aufsicht. Sie hat alles gesehen – gefragt hat sie niemand.');
      } else {
        ctx.announce('Licht aus. Der Saal ist wieder dunkel.');
      }
      api3d?.onReveal(v);
      apiFlat?.onReveal(v);
    }
    lightsBtn.addEventListener('click', () => setRevealed(!revealed));
    slots.forEach((s) => s.addEventListener('click', () => select(s.dataset.id)));

    const markInput = () => (lastInput = performance.now());
    const userActive = () => performance.now() - lastInput < ACTIVE_MS;

    function updateDwell(id, lit, dt) {
      if (found.includes(id) || revealed) {
        dwell[id] = 0;
        return 0;
      }
      if (lit && userActive()) dwell[id] = Math.min(DWELL, dwell[id] + dt);
      else dwell[id] = Math.max(0, dwell[id] - dt * 1.5);
      if (dwell[id] >= DWELL) {
        dwell[id] = 0;
        find(id);
      }
      return dwell[id] / DWELL;
    }
    const dwellRing = document.createElement('span');
    dwellRing.className = 's03-dwell';
    dwellRing.setAttribute('aria-hidden', 'true');
    pinsEl.appendChild(dwellRing);
    function showDwell(x, y, p) {
      dwellRing.style.setProperty('--p', p.toFixed(3));
      dwellRing.classList.toggle('is-on', p > 0.02);
      if (p > 0.02) placePin(dwellRing, x, y);
    }

    // ---------- 3D ----------
    let api3d = null;
    if (gl) {
      const S = createScene({ reduced });
      const { scene, camera } = S;
      const L = torch(ctx, {
        scene,
        camera,
        host: stage,
        targets: S.targets,
        origin: new THREE.Vector3(1.2, 2.2, 5.4),
        intensity: 110,
        angle: 0.24,
        penumbra: 0.55,
        coneOpacity: 0.26,
        autoSweep: reduced ? false : { center: new THREE.Vector3(0.6, 1.0, -2.6), radius: [2.6, 1.6] },
      });
      if (reduced) L.aimAt(new THREE.Vector3(0.4, 1.2, -3), 1e9);
      const hitList = CLUES.map((c) => ({ id: c.id, objs: S.clues[c.id].hit }));
      const allHits = hitList.flatMap((h) => h.objs);
      stage.addEventListener('pointermove', markInput);
      stage.addEventListener('pointerdown', (e) => {
        markInput();
        if (revealed) return;
        const h = pick(e, stage, camera, allHits);
        if (!h) return;
        const entry = hitList.find((x) => x.objs.some((o) => o === h.object || o.getObjectById(h.object.id)));
        if (entry) find(entry.id);
      });

      const v = new THREE.Vector3();
      const cur = { pos: POSES_L.search.pos.clone(), look: POSES_L.search.look.clone() };
      let camK = 0;
      let camFrom = 0;
      let camAt = 0;
      let light = 0;
      let fovMulS = 1;
      let fovMulR = 1;
      let POSES = POSES_L;
      let size = { w: 1, h: 1 };
      let crankA = 0;
      const lookV = new THREE.Vector3();
      const project = (p) => {
        v.copy(p).project(camera);
        return { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h, front: v.z < 1 };
      };
      const LINE_ORDER = CLUES.map((c) => c.id);

      api3d = {
        onReveal(on) {
          L.setEnabled(!on);
          camFrom = camK;
          camAt = performance.now();
        },
        reset() {
          camK = 0;
          camFrom = 0;
          light = 0;
          L.setEnabled(true);
          S.setLight(0);
          LINE_ORDER.forEach((id) => S.setLine(id, 0));
        },
      };

      ctx.gl.view({
        host: stage,
        scene,
        camera,
        resize(w, h) {
          size = { w, h };
          const aspect = w / h;
          // schmale Ansichten: horizontal ähnlich viel Saal zeigen
          POSES = aspect < 1 ? POSES_P : POSES_L;
          fovMulS = aspect < 1.6 ? Math.min(1.5, Math.pow(1.6 / aspect, aspect < 1 ? 0.38 : 0.6)) : 1;
          fovMulR = aspect < 1.6 ? Math.min(1.7, Math.pow(1.6 / aspect, 0.62)) : 1;
          S.setPx(Math.min(window.devicePixelRatio || 1, 2) * (h / 900) * 3.2);
        },
        frame(dt, t) {
          const dwellDt = THREE.MathUtils.clamp(dt || 0, 0, 0.25);
          dt = THREE.MathUtils.clamp(dt || 0, 0, 0.1);
          // Zeit seit Umschalten nach Wanduhr: Auflösung läuft auch bei wenig fps durch
          const now = performance.now();
          revealT = revealed ? (now - revealAt) / 1000 : 0;
          const camTarget = revealed ? 1 : 0;
          const camDur = revealed ? 2.8 : 1.6;
          camK = reduced ? camTarget : camFrom + (camTarget - camFrom) * Math.min(1, (now - camAt) / 1000 / camDur);
          const k = ease(camK);
          cur.pos.lerpVectors(POSES.search.pos, POSES.reveal.pos, k);
          cur.look.lerpVectors(POSES.search.look, POSES.reveal.look, k);
          if (!reduced && !revealed) {
            cur.pos.x += Math.sin(t * 0.21) * 0.05;
            cur.pos.y += Math.sin(t * 0.33) * 0.025;
          }
          camera.position.copy(cur.pos);
          lookV.copy(cur.look);
          camera.lookAt(lookV);
          camera.updateMatrixWorld();
          const fov = THREE.MathUtils.lerp(POSES.search.fov * fovMulS, POSES.reveal.fov * fovMulR, k);
          if (Math.abs(camera.fov - fov) > 0.01) {
            camera.fov = Math.min(fov, 82);
            camera.updateProjectionMatrix();
          }
          // Licht: Neonröhren-Flackern beim Einschalten
          let lt = revealed ? 1 : 0;
          if (revealed && !reduced) {
            const s = revealT;
            if (s < 0.15) lt = 0.25;
            else if (s < 0.25) lt = 0.02;
            else if (s < 0.38) lt = 0.55;
            else if (s < 0.5) lt = 0.1;
            else lt = Math.min(1, 0.4 + (s - 0.5) * 0.9);
            light = lt;
          } else light = reduced ? lt : Math.max(0, light - dt * 1.6);
          S.setLight(light);
          // Taschenlampe + Staub
          L.update(dt);
          S.updateDust(t, L.spot, L.spot.visible ? 1 : 0);
          // Kurbel dreht sich leicht, wenn die Vitrine-Spur gefunden ist
          if (!reduced && found.includes('vitrine')) {
            crankA += dt * 1.4;
            S.clues.vitrine.crank.rotation.x = crankA;
          }
          // Fund per Verweilen im Lichtkegel
          let best = null;
          CLUES.forEach((c) => {
            const lit = L.spot.visible && L.lit(S.clues[c.id].anchor) > 0.45;
            const p = updateDwell(c.id, lit, dwellDt);
            if (p > 0 && (!best || p > best.p)) best = { id: c.id, p };
          });
          if (best) {
            const s = project(S.clues[best.id].pin);
            showDwell(s.x, s.y, best.p);
          } else showDwell(0, 0, 0);
          // Pins
          found.forEach((id) => {
            const s = project(S.clues[id].pin);
            placePin(pins[id], s.x, s.y);
          });
          // Blicklinien der Aufsicht nach dem Licht
          LINE_ORDER.forEach((id, i) => {
            const st = revealT - 1.4 - i * 0.28;
            S.setLine(id, revealed ? (reduced ? 1 : st / 0.7) : 0);
          });
          const a = project(S.aufsicht.anchor);
          if (revealed) placeLabel(aufPin, a.x, a.y, size.w);
        },
      });
    }

    // ---------- 2D-Fallback ----------
    let apiFlat = null;
    if (!gl) {
      stage.innerHTML = flatSVG();
      const svg = stage.querySelector('svg');
      let disposeTorch = null;
      let raf = 0;
      let lastT = 0;
      let ptr = null;
      const toPx = (x, y) => {
        const m = svg.getScreenCTM();
        const r = stage.getBoundingClientRect();
        if (!m) return { x: 0, y: 0 };
        const p = svg.createSVGPoint();
        p.x = x;
        p.y = y;
        const q = p.matrixTransform(m);
        return { x: q.x - r.left, y: q.y - r.top, s: m.a };
      };
      stage.addEventListener('pointermove', (e) => {
        markInput();
        const r = stage.getBoundingClientRect();
        ptr = { x: e.clientX - r.left, y: e.clientY - r.top };
      });
      stage.addEventListener('pointerdown', (e) => {
        markInput();
        const r = stage.getBoundingClientRect();
        ptr = { x: e.clientX - r.left, y: e.clientY - r.top };
        if (revealed) return;
        const g = e.target.closest?.('.s03-svg__clue');
        if (g) find(g.dataset.id);
      });
      const tick = (now) => {
        raf = requestAnimationFrame(tick);
        const dt = Math.max(0, Math.min(0.05, (now - (lastT || now)) / 1000));
        lastT = now;
        let best = null;
        CLUES.forEach((c) => {
          const h = HOT[c.id];
          const p = toPx(h.x, h.y);
          const lit = !!ptr && Math.hypot(ptr.x - p.x, ptr.y - p.y) < h.r * p.s;
          const prog = updateDwell(c.id, lit, dt);
          if (prog > 0 && (!best || prog > best.p)) best = { id: c.id, p: prog };
        });
        if (best) {
          const q = toPx(...HOT[best.id].pin);
          showDwell(q.x, q.y, best.p);
        } else showDwell(0, 0, 0);
        found.forEach((id) => {
          const q = toPx(...HOT[id].pin);
          placePin(pins[id], q.x, q.y);
        });
        const a = toPx(...HOT.aufsicht.pin);
        if (revealed) placeLabel(aufPin, a.x, a.y, stage.clientWidth);
      };
      apiFlat = {
        onReveal(on) {
          stage.classList.toggle('is-lit', on);
          if (on) {
            disposeTorch?.();
            disposeTorch = null;
          } else if (!disposeTorch) disposeTorch = fallbackTorch(stage, { radius: 170 });
        },
        start() {
          if (!revealed && !disposeTorch) disposeTorch = fallbackTorch(stage, { radius: 170 });
          cancelAnimationFrame(raf);
          lastT = 0;
          raf = requestAnimationFrame(tick);
        },
        stop() {
          cancelAnimationFrame(raf);
          disposeTorch?.();
          disposeTorch = null;
        },
        reset() {
          stage.classList.remove('is-lit');
        },
      };
    }

    // ---------- Wiederherstellen aus dem Store (Rücksprung) ----------
    const restore = () => {
      const saved = ctx.store.get('clues', []);
      if (Array.isArray(saved)) saved.filter((id) => BY_ID[id]).forEach((id) => find(id, { silent: true }));
      if (found.length) select(found[found.length - 1]);
    };
    restore();

    function reset() {
      clearTimeout(autoTimer);
      found = [];
      selected = null;
      revealed = false;
      revealT = 0;
      Object.keys(dwell).forEach((k) => (dwell[k] = 0));
      root.dataset.state = 'dark';
      aufPin.hidden = true;
      lightsBtn.textContent = 'Licht an';
      lightsBtn.setAttribute('aria-pressed', 'false');
      card.hidden = true;
      card.dataset.side = 'obs';
      Object.values(pins).forEach((p) => p.classList.remove('is-sel', 'is-new'));
      slots.forEach((s) => s.classList.remove('is-sel'));
      syncFound();
      showDwell(0, 0, 0);
      api3d?.reset();
      apiFlat?.reset();
      renderMove();
    }

    return {
      enter() {
        renderMove();
        if (found.length === CLUES.length && !revealed) {
          clearTimeout(autoTimer);
          autoTimer = setTimeout(() => setRevealed(true), 1500);
        }
        apiFlat?.start();
      },
      leave() {
        clearTimeout(autoTimer);
        apiFlat?.stop();
      },
      reset,
      dispose() {
        offMove?.();
      },
    };
  },
};
