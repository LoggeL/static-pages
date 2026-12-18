// S07 · Testlauf – eine erfundene Klasse testet den Prototyp, er scheitert sichtbar,
// die Jury wählt eine Nachbesserung, der zweite Test zeigt veränderte Bewegung.
import './s07.css';
import { PROTOS, FIXES, LINES, scenario, Sim, Heat } from './s07-sim.js';
import { createGLView } from './s07-gl.js';
import { create2DView } from './s07-2d.js';

const DEFAULT = 'lampe';
const SPEED = 1.35; // Simulationssekunden pro Sekunde
const valid = (p) => (PROTOS[p] ? p : null);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export default {
  id: 's07',
  title: 'Testlauf',
  kind: ['fall', 'modell'],
  notes: {
    time: 'ca. 4–6 Min. · Herzstück · kurz: ein Durchlauf mit Variante A (ca. 3 Min.)',
    goal:
      'Die Jury erlebt einen echten Test mit Fehlschlag: Sie sieht, was am gewählten Prototyp trägt und was nicht, entscheidet selbst über eine Nachbesserung und vergleicht den zweiten Lauf mit dem ersten. Der Fehlschlag ist Lernmaterial, keine Niederlage.',
    steps: [
      '<b>Moderieren:</b> Unten links steht der Prototyp aus Folie 06 (sonst „angenommen“ – dann laut sagen: „Wir nehmen an: Taschenlampen-Tour“). Über „Prototyp ändern“ ist jeder der drei Wege spielbar.',
      '<b>Test starten:</b> Eine erfundene Schulklasse (Figuren mit Lichtpunkt) läuft durch den Saal, ihre Wege bleiben als Lichtspuren am Boden; die Kamera geht in die Draufsicht. Währenddessen nicht kommentieren – nur beobachten lassen.',
      '<b>Fehlschlag lesen:</b> erst das Gelungene (✓-Marke), dann die Schwäche (✕-Marke, hellster Fleck oder leere Ecken). Die große Zeile benennt sie in einem Satz.',
      '<b>Abstimmen:</b> „Wer ist für A, wer für B?“ – Handzeichen, dann die Mehrheit anklicken. A stammt jeweils von der Aufsicht, B ist eine typische Regel „von oben“.',
      '<b>Zweiter Lauf:</b> Bei A fährt die Kamera kurz in den Blick der Aufsicht. Danach: blaugrau = vorher, gelb = nachher. Unterschied in Worten beschreiben lassen – bewusst ohne Zahlen.',
      '<b>Optional:</b> „Andere Nachbesserung“ – B behebt ein Symptom und erzeugt eine neue Schwäche; Anlass, über eine weitere Schleife zu entscheiden. „Erneut testen“ wiederholt den zweiten Lauf.',
      '<b>Zeigen:</b> Mit Maus oder Finger lässt sich die Taschenlampe über die Spuren führen. Ohne Technik: Fehlschlag und Wendepunkt (Aufsicht) einfach erzählen.',
    ],
    say: [
      '„Wir testen nicht, um recht zu behalten – wir testen, um etwas zu lernen.“',
      '„Schauen Sie nur zu: Was macht die Klasse wirklich – nicht, was wir uns erhofft haben?“',
      '„Was hat nicht funktioniert – und was lernen wir daraus?“',
      '„Zwei Nachbesserungen. Wer ist für A? Wer für B? Handzeichen bitte.“',
      '„Die beste Idee kam von der Person, die wir am Anfang übersehen haben: der Aufsicht. Sie ist hier die Expertin.“',
      'Reflexion (30–60 Sek., still oder mit dem Nachbarn): „Welche Annahme steckte hinter Ihrer ersten Idee auf Folie 2 – und was davon hätte diesen Test überlebt?“',
      '„Wo testen Sie im Alltag etwas im Kleinen, bevor es groß wird – und wessen Wissen fragen Sie dabei bisher nicht ab?“',
    ],
    resolve:
      '<b>Erfundener Fall:</b> Beide Läufe sind eine Simulation zur Veranschaulichung, keine Messung – deshalb keine Zahlen und kein „Erfolg“. <b>Fakt (HPI):</b> Prototypen werden in iterativen Zyklen mit Nutzer:innen, Expert:innen und Partner:innen getestet; nach jedem Test wägt das Team ab, ob eine weitere Schleife nötig ist; HPI betont eine offene Fehlerkultur. <b>Fakt (Profil 10):</b> Design-Thinking-Kompetenz heißt, ergebnisoffen und mit allen Beteiligten Problem und Lösung zu gestalten – hier wird die übersehene Aufsicht zur Mitgestalterin. <b>Fakt (Profil 11):</b> Innovationskompetenz verlangt Experimentierbereitschaft, „Fail Forward“ und Fehlertoleranz (Übersetzung „aus Fehlschlägen vorwärts lernen“ = unsere Erläuterung). <b>Didaktisches Modell:</b> Die Gegenüberstellung „Idee der Aufsicht“ vs. „Regel von oben“ (Absperrband, Zeitschloss, Schreibpflicht behandeln Symptome) ist unsere Zuspitzung.',
    handover:
      '„Der Prototyp hat einen zweiten Versuch hinter sich. Aber ein gelungener Test ist noch keine Veränderung im Haus – [Person B] zeigt, wie daraus ein Pilot wird, den die Organisation trägt.“',
    sources: ['hpi-dt', 'nextskills-10', 'nextskills-11'],
  },

  build(ctx) {
    const el = ctx.el;
    el.innerHTML = `
      <div class="s07" data-state="idle">
        <div class="s07__stage" data-r="stage" role="img" aria-label="Saal in Schrägsicht."></div>
        <div class="s07__veil" aria-hidden="true"></div>
        <div class="s07__tags" data-r="tags" aria-hidden="true"></div>
        <header class="s07__head">
          <p class="label s07__label" data-r="label">Testlauf</p>
          <h2 class="q s07__q" data-r="q"></h2>
        </header>
        <div class="s07__ctrl" data-nonav>
          <div class="s07__fixes" data-r="fixes" role="group" aria-label="Nachbesserung wählen" hidden>
            <p class="label s07__fixhead">Nachbessern?</p>
            <div class="s07__fixrow" data-r="fixrow"></div>
          </div>
          <p class="s07__chosen" data-r="chosen" hidden></p>
          <div class="s07__actions">
            <button class="btn btn--accent s07__start" data-act="start" type="button">Test starten</button>
            <span class="hint s07__running" data-r="running" hidden>Klasse unterwegs</span>
            <button class="btn btn--accent" data-act="retest" type="button" hidden>Erneut testen</button>
            <button class="btn btn--ghost" data-act="other" type="button" hidden>Andere Nachbesserung</button>
          </div>
          <div class="s07__legend" data-r="legend" hidden aria-hidden="true">
            <span class="s07__key s07__key--old">vorher</span><span class="s07__key s07__key--new">nachher</span>
          </div>
          <div class="s07__proto" data-r="protoLine">
            <p class="assume"><span data-r="assumeTxt">angenommen:</span> <b data-r="protoName"></b> · <button type="button" data-act="proto" aria-expanded="false">Prototyp ändern</button></p>
            <div class="s07__protos" data-r="protos" role="group" aria-label="Prototyp wählen" hidden>
              ${Object.entries(PROTOS)
                .map(([k, v]) => `<button type="button" class="chip s07__pchip" data-proto="${k}" aria-pressed="false">${esc(v)}</button>`)
                .join('')}
            </div>
          </div>
        </div>
      </div>`;

    const root = el.querySelector('.s07');
    const R = {};
    el.querySelectorAll('[data-r]').forEach((n) => (R[n.dataset.r] = n));
    const A = {};
    el.querySelectorAll('[data-act]').forEach((n) => (A[n.dataset.act] = n));

    let proto = valid(ctx.store.get('prototype')) || DEFAULT;
    let state = 'idle';
    let fix = null;
    let sim = null;
    let running = false;
    let tags = [];
    let labelOverride = null;
    const heat = new Heat(44);
    const view = ctx.gl ? createGLView(ctx, R.stage, heat) : create2DView(ctx, R.stage, heat);

    const fixesOf = () => FIXES[proto];
    const fixInfo = (k) => fixesOf().find((f) => f.key === k);

    // ---------- Marken im Bild ----------
    function setTags(list) {
      R.tags.innerHTML = '';
      tags = (list || []).map((t) => {
        const n = document.createElement('span');
        n.className = `s07__tag s07__tag--${t.k}`;
        const glyph = t.k === 'ok' ? '✓' : t.k === 'bad' ? '✕' : t.k === 'aufsicht' ? '◐' : '';
        n.innerHTML = `${glyph ? `<i aria-hidden="true">${glyph}</i>` : ''}<span>${esc(t.text)}</span>`;
        R.tags.appendChild(n);
        return { ...t, n };
      });
      placeTags();
      requestAnimationFrame(() => requestAnimationFrame(() => tags.forEach((t) => t.n.classList.add('is-in'))));
    }
    function placeTags() {
      if (!tags.length) return;
      const w = R.stage.clientWidth;
      const h = R.stage.clientHeight;
      for (const t of tags) {
        const p = view.project(t.at, t.y || 2);
        if (!p) continue;
        const tw = t.n.offsetWidth / 2 + 6;
        const x = Math.max(tw, Math.min(w - tw, p.x));
        const y = Math.max(40, Math.min(h - 6, p.y));
        t.n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        t.n.classList.toggle('is-off', !p.vis);
      }
    }

    // ---------- Anzeige ----------
    function render() {
      root.dataset.state = state;
      root.dataset.proto = proto;
      const isA = !!(fix && fixInfo(fix)?.aufsicht);
      let label = 'Testlauf';
      let labelCls = '';
      let q = 'Eine Klasse kommt. <em>Hält</em> der Prototyp?';
      if (state === 'run1') {
        label = 'Test 1 · läuft';
        q = 'Eine Klasse testet. Wir schauen <em>nur</em> zu.';
      } else if (state === 'fail') {
        label = 'Fehlschlag';
        labelCls = 'k-inno';
        q = LINES.fail[proto];
      } else if (state === 'run2') {
        label = labelOverride || 'Test 2 · läuft';
        q = 'Gleiche Klasse, <em>neuer</em> Versuch.';
      } else if (state === 'done') {
        label = isA ? 'gemeinsam gestalten' : 'Test 2 · nachgebessert';
        labelCls = isA ? 'k-dt' : '';
        q = LINES.done[`${proto}:${fix}`] || '';
      }
      R.label.textContent = label;
      R.label.className = `label s07__label ${labelCls}`;
      if (R.q.dataset.html !== q) {
        R.q.dataset.html = q;
        R.q.innerHTML = q;
        R.q.classList.remove('is-new');
        void R.q.offsetWidth;
        R.q.classList.add('is-new');
      }
      A.start.hidden = state !== 'idle';
      R.running.hidden = !(state === 'run1' || state === 'run2');
      R.fixes.hidden = state !== 'fail';
      A.retest.hidden = state !== 'done';
      A.other.hidden = state !== 'done';
      R.legend.hidden = !(state === 'run2' || state === 'done');
      R.protoLine.hidden = !(state === 'idle' || state === 'done');
      if (R.protoLine.hidden) toggleProtos(false);
      R.chosen.hidden = state !== 'run2';
      if (state === 'run2' && fix) {
        const f = fixInfo(fix);
        R.chosen.innerHTML = `<b>${f.mark}</b> ${esc(f.label)}`;
      }
      const fixKey = fixesOf().map((f) => f.key).join();
      if (state === 'fail' && R.fixrow.dataset.k !== fixKey) {
        R.fixrow.dataset.k = fixKey;
        R.fixrow.innerHTML = fixesOf()
          .map(
            (f) =>
              `<button type="button" class="s07__fix${f.aufsicht ? ' s07__fix--a' : ''}" data-fix="${f.key}"><b aria-hidden="true">${f.mark}</b><span>${esc(f.label)}</span></button>`,
          )
          .join('');
      }
      const assumed = !ctx.store.has('prototype');
      R.assumeTxt.textContent = assumed ? 'angenommen:' : 'Prototyp:';
      R.protoName.textContent = PROTOS[proto];
      R.protos.querySelectorAll('[data-proto]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.proto === proto)));
      const srKey = state === 'fail' ? `${proto}:base` : state === 'done' ? `${proto}:${fix}` : null;
      R.stage.setAttribute(
        'aria-label',
        srKey
          ? `Saal von oben mit den Lichtspuren der erfundenen Klasse. ${LINES.sr[srKey]}`
          : `Saal in Schrägsicht: Vitrinen, eine Bank, die Aufsicht in der hinteren Ecke. Prototyp: ${PROTOS[proto]}.`,
      );
      view.setScenario(sim?.sc || scenario(proto, 'base'), state, isA);
    }

    function toggleProtos(force) {
      const open = force ?? R.protos.hidden;
      R.protos.hidden = !open;
      A.proto.setAttribute('aria-expanded', String(open));
      root.classList.toggle('is-choosing', open);
    }

    // ---------- Ablauf ----------
    function saveResult(extra) {
      const f = fix ? fixInfo(fix) : null;
      ctx.store.set('testResult', {
        prototype: proto,
        failed: true,
        fix: fix || null,
        fixLabel: f ? f.label : null,
        byAufsicht: f ? !!f.aufsicht : null,
        retested: false,
        ...extra,
      });
    }
    function launch(sc) {
      sim = new Sim(sc, heat);
      labelOverride = null;
      setTags(null);
      if (ctx.reducedMotion) {
        sim.runToEnd();
        render();
        finish();
      } else {
        running = true;
        render();
      }
    }
    function startTest() {
      fix = null;
      heat.clear(true);
      state = 'run1';
      ctx.announce('Test 1 läuft: Eine erfundene Klasse geht mit dem Prototyp durch den Saal.');
      launch(scenario(proto, 'base'));
    }
    function chooseFix(k) {
      const f = fixInfo(k);
      if (!f) return;
      if (state === 'fail') heat.commit();
      else heat.clear(false);
      fix = k;
      state = 'run2';
      saveResult({ retested: false });
      ctx.announce(`Nachbesserung ${f.mark}: ${f.label}. Test 2 läuft.`);
      launch(scenario(proto, k));
    }
    function finish() {
      running = false;
      if (!sim) return;
      if (sim.sc.fix === 'base') {
        state = 'fail';
        saveResult({ fix: null, retested: false });
      } else {
        state = 'done';
        saveResult({ retested: true });
      }
      ctx.announce(LINES.sr[sim.sc.key]);
      render();
      setTags(sim.sc.tags);
    }
    function resetTest() {
      running = false;
      sim = null;
      fix = null;
      state = 'idle';
      heat.clear(true);
      setTags(null);
      render();
    }
    function setProto(p, fromStore = false) {
      p = valid(p) || DEFAULT;
      proto = p;
      if (!fromStore) ctx.store.set('prototype', p);
      resetTest();
    }
    function restore() {
      const tr = ctx.store.get('testResult');
      if (!tr || tr.prototype !== proto || !tr.failed) return;
      heat.clear(true);
      sim = new Sim(scenario(proto, 'base'), heat);
      sim.runToEnd();
      state = 'fail';
      if (tr.fix && tr.retested && fixInfo(tr.fix)) {
        heat.commit();
        fix = tr.fix;
        sim = new Sim(scenario(proto, fix), heat);
        sim.runToEnd();
        state = 'done';
      }
      render();
      setTags(sim.sc.tags);
    }

    // ---------- Eingaben ----------
    A.start.addEventListener('click', startTest);
    A.retest.addEventListener('click', () => fix && chooseFix(fix));
    A.other.addEventListener('click', () => {
      const o = fixesOf().find((f) => f.key !== fix);
      if (o) chooseFix(o.key);
    });
    A.proto.addEventListener('click', () => toggleProtos());
    R.protos.addEventListener('click', (e) => {
      const b = e.target.closest('[data-proto]');
      if (!b) return;
      toggleProtos(false);
      setProto(b.dataset.proto);
      ctx.announce(`Prototyp: ${PROTOS[proto]}. Bereit für den Test.`);
      A.start.focus({ preventScroll: true });
    });
    R.fixrow.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fix]');
      if (b) chooseFix(b.dataset.fix);
    });
    ctx.store.on('prototype', (v) => {
      if ((valid(v) || DEFAULT) !== proto) setProto(v, true);
      else render();
    });

    // ---------- Takt ----------
    view.onFrame((dt, t) => {
      if (running && sim) {
        sim.step(dt * SPEED);
        if (state === 'run2') {
          const lo = sim.t < 0 && sim.sc.aufsichtView ? 'Blick der Aufsicht' : null;
          if (lo !== labelOverride) {
            labelOverride = lo;
            render();
          }
        }
        if (sim.over) finish();
      }
      view.frame(dt, t, sim);
      placeTags();
    });

    render();
    restore();

    return {
      enter() {
        view.enter();
        render();
      },
      leave() {
        view.leave();
        toggleProtos(false);
      },
      reset() {
        proto = valid(ctx.store.get('prototype')) || DEFAULT;
        resetTest();
      },
    };
  },
};
