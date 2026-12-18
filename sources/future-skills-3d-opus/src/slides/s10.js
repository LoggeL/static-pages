// S10 · „Ihre Taschenlampe“ – Transferübung mit der Jury + Schlussbild.
import './s10.css';
import { createScene } from './s10-scene.js';
import { createFlat } from './s10-flat.js';

// Drei neutrale Orte aus dem Arbeitsalltag. ◐ = gemeinsam gestalten, ↗ = wagen & verankern.
const PLACES = {
  kunde: {
    label: 'Kundengespräch',
    dt: 'Zehn Minuten zuhören, ohne Lösung im Kopf.',
    inno: 'Ein Detail ändern – und im Team teilen.',
  },
  uebergabe: {
    label: 'Übergabe',
    dt: 'Zehn Minuten die Empfängerseite fragen, was fehlt.',
    inno: 'Eine Woche testen, dann gemeinsam auswerten.',
  },
  neu: {
    label: 'Erster Tag',
    dt: 'Zehn Minuten mit Neuen: Was wundert Sie hier?',
    inno: 'Eine Antwort ausprobieren – und weitererzählen.',
  },
};
const KEYS = Object.keys(PLACES);

// Erste Wahl aus S02
const FIRST = {
  schilder: { label: 'mehr Infotafeln', nod: 'naheliegend' },
  verbot: { label: 'Handys abgeben', nod: 'verständlich' },
  fragen: { label: 'erst hinschauen', nod: 'guter Instinkt' },
};
const FIRST_DEFAULT = 'schilder';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export default {
  id: 's10',
  title: 'Ihre Taschenlampe',
  kind: ['fall'],
  notes: {
    time: 'ca. 4–6 Min. (Übung 2–3 · Reflexion 1 · Schlussbild 1) · anpassbar; Kurzfassung: nur Handzeichen + Schlussbild, ca. 2 Min.',
    goal: 'Die Jury überträgt den Lichtkegel auf den eigenen Arbeitsalltag, nimmt eine Zehn-Minuten-Aufgabe für morgen mit und reflektiert ihre erste Wahl aus dem Museumsfall. Das Schlussbild übergibt die Lampe – die Perspektive liegt jetzt bei ihr.',
    steps: [
      '<b>Moderieren:</b> Frage stellen, die drei Orte kurz zeigen (Zeigen, noch nicht klicken). Ganz ohne Handy – Handzeichen: „Wer denkt bei sich an … ?“',
      '<b>Moderieren:</b> Den Ort mit den meisten Händen anklicken (Exponat oder Schaltfläche darunter). Bei Gleichstand: den Ort, zu dem sich jemand äußern möchte.',
      '<b>Moderieren:</b> 1–2 Wortmeldungen einholen, je höchstens 30 Sekunden, ausdrücklich ohne Namen und ohne Firmendetails. Nur bedanken, nicht bewerten.',
      '<b>Einordnen:</b> Die Mini-Aufgabe vorlesen: ◐ ist der Teil „gemeinsam gestalten“, ↗ der Teil „wagen &amp; verankern“. Wer möchte, kann einen anderen Ort anklicken – die Aufgabe wechselt mit.',
      '<b>Erzählen:</b> „Lampe übergeben“ klicken. Der Saal wird hell, ein Sockel fährt hoch, die Lampe dreht sich mit dem Griff zur Jury. Kurz still werden lassen.',
      '<b>Reflexion (30–60 Sek.):</b> Die eingeblendete erste Wahl aus Folie 2 vorlesen und die Frage stellen. Still für sich oder kurz mit dem Nachbarn – kein Teilen-Zwang.',
      '<b>Vertiefung (optional, wenn Zeit ist):</b> „Denken Sie an ein Vorhaben, das gerade hakt: Wessen Blick fehlt? Was wäre der kleinste Test? Wer trägt ihn, woran erkennen Sie, dass er wirkt – und was tun Sie, wenn er scheitert?“ Still für sich notieren, keine Firmendetails nötig.',
      'Ohne gespeicherte Wahl zeigt die Folie „angenommen“ – laut sagen: „Wir nehmen an: mehr Infotafeln.“ Über „ändern“ geht es zurück zu Folie 2.',
      'Plan B ohne Beteiligung oder Technik: direkt „Lampe übergeben“ und die Aufgabe mündlich nennen. „Zurück zur Übung“ stellt den dunklen Saal wieder her; Neustart (unten rechts) löscht alle Wahlen.',
    ],
    say: [
      '„Ganz ohne Handy: Wo rasen bei Ihnen Menschen vorbei – so wie die Schulklassen durch unser Museum? Hand hoch: im Kundengespräch? Bei der Übergabe zwischen Teams? Am ersten Arbeitstag?“',
      '„Danke! Mag jemand in einem Satz erzählen, woran Sie gerade denken – ganz ohne Namen?“',
      '„Ihre Aufgabe für morgen dauert zehn Minuten. Erst die Menschen fragen, die sonst keiner fragt – so wie die Aufsicht in unserem Museum. Dann eine Kleinigkeit wirklich ausprobieren und dafür sorgen, dass sie nicht wieder verschwindet.“',
      'Reflexion, je nach erster Wahl: „Ihre erste Idee war: mehr Infotafeln. Völlig naheliegend – wir greifen alle zuerst zur Lösung.“ / „… Handys abgeben. Verständlich – Ordnung schaffen ist ein guter Reflex.“ / „… erst hinschauen. Guter Instinkt!“ – dann: „Was würden Sie heute anders machen? Nehmen Sie sich einen Moment für sich.“',
      'Zwei Sätze zum Mitnehmen: „Design-Thinking-Kompetenz heißt: mit allen Beteiligten ergebnisoffen Problem und Lösung gestalten. Innovationskompetenz heißt: Experimentieren wagen und Innovation in der Organisation fördern.“',
      '<b>Kernsatz (Pflicht):</b> „Wir geben Ihnen die Lampe – Griff voran, so übergibt man ein Werkzeug. Sie leuchtet schon auf den Ort, den Sie gewählt haben. Die Lampe gehört jetzt Ihnen.“',
    ],
    resolve:
      'Kennzeichnung: Das Museum ist ein <b>erfundener Fall</b>. Die drei Orte und die Zehn-Minuten-Aufgabe sind ein <b>didaktisches Modell</b> (Vorschlag zum Ausprobieren), kein Erfolgsversprechen und ohne Bezug zu internen Abläufen. <b>Fakt</b> (sinngemäß): Profil 10 – mit allen Beteiligten ergebnisoffen Problem und Lösung gestalten; Profil 11 – Experimentieren wagen, Fehler zulassen, Innovation in der Organisation fördern; beide Profile sehen Organisationen als Innovationsökosystem. <b>Modell</b>: Die Merkworte „gemeinsam gestalten“ und „wagen &amp; verankern“ sind unsere Zuspitzung. Bogen des Moduls (Kursfolie S. 16): überblicken, verstehen &amp; reflektieren, anwenden – hier: reflektieren und anwenden.',
    handover:
      'Übergang zu Fragen und Feedback der Jury: „Damit geben wir an Sie ab: Welche Frage haben Sie an uns – und was würden Sie an unserer Lerneinheit nachbessern? Nachbessern gehört ja dazu.“ (Kursfolie S. 18: Unternehmensvertretende als Lernende und Jury.)',
    sources: ['kickoff-16', 'kickoff-18', 'nextskills-10', 'nextskills-11'],
  },

  build(ctx) {
    const el = ctx.el;
    el.innerHTML = `
      <div class="s10" data-mode="ask">
        <div class="s10__stage">
          <div class="s10__view ${ctx.gl ? 'gl-host' : ''}" data-nonav></div>
          <div class="s10__scrim" aria-hidden="true"></div>
          <div class="s10__picks interactive" role="group" aria-label="Orte im Arbeitsalltag">
            ${KEYS.map((k) => `<button type="button" class="s10__pick pick" data-key="${k}" aria-label="${PLACES[k].label}" aria-pressed="false"><i aria-hidden="true"></i><span>${PLACES[k].label}</span></button>`).join('')}
          </div>
        </div>
        <div class="s10__copy">
          <div class="s10__ask">
            <h2 class="q s10__q">Wo <em>rasen</em> bei Ihnen Menschen vorbei?</h2>
            <p class="hint s10__hint">Handzeichen – wir klicken.</p>
          </div>
          <div class="s10__task" hidden>
            <p class="label s10__for">Für morgen</p>
            <p class="s10__line"><span class="k-dt">gemeinsam gestalten</span><span class="s10__txt" data-t="dt"></span></p>
            <p class="s10__line"><span class="k-inno">wagen &amp; verankern</span><span class="s10__txt" data-t="inno"></span></p>
          </div>
          <div class="s10__end" hidden>
            <p class="s10__first"></p>
            <p class="s10__reflect">Was würden Sie heute anders machen?</p>
            <h2 class="q s10__last">Die Lampe gehört <em>Ihnen</em>.</h2>
          </div>
          <div class="s10__actions">
            <button type="button" class="btn s10__go"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5h9l5-3v9l-5-3H3z"/><path d="M19.5 9.5l2-1M19.5 14.5l2 1M20 12h2"/></svg><span>Lampe übergeben</span></button>
            <button type="button" class="btn btn--ghost s10__back" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg><span>Übung</span></button>
          </div>
        </div>
      </div>`;

    const root = el.querySelector('.s10');
    const viewEl = root.querySelector('.s10__view');
    const picksEl = root.querySelector('.s10__picks');
    const picks = [...root.querySelectorAll('.s10__pick')];
    const ask = root.querySelector('.s10__ask');
    const task = root.querySelector('.s10__task');
    const end = root.querySelector('.s10__end');
    const first = root.querySelector('.s10__first');
    const goBtn = root.querySelector('.s10__go');
    const backBtn = root.querySelector('.s10__back');

    let sel = null;
    let mode = 'ask';
    let view = null;
    let lastPos = '';

    const placePicks = () => {
      if (!view) return;
      const a = view.anchors();
      const sig = a.map((p) => `${p.x | 0},${p.y | 0}`).join(';');
      if (sig === lastPos) return;
      lastPos = sig;
      const W = viewEl.clientWidth;
      const H = viewEl.clientHeight;
      a.forEach((p) => {
        const b = picks.find((x) => x.dataset.key === p.key);
        if (!b) return;
        const half = (b.offsetWidth || 120) / 2 + 6;
        const x = Math.min(W - half, Math.max(half, p.x));
        const y = Math.min(H - (b.offsetHeight || 44) - 6, p.y);
        b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`;
      });
    };

    // 3D-Zeitachse steuert Hintergrund, Schrift und Einblendungen (immer synchron zum Licht)
    let lastL = -1;
    const syncFrame = (L = 0, on = 0) => {
      placePicks();
      if (Math.abs(L - lastL) > 0.002) {
        lastL = L;
        root.style.setProperty('--L', L.toFixed(3));
      }
      root.classList.toggle('is-lit', L > 0.42);
      root.classList.toggle('is-on', on > 0.3);
    };
    let flatTimers = [];
    const flatSync = (m) => {
      flatTimers.forEach(clearTimeout);
      flatTimers = [];
      if (m !== 'end') {
        root.classList.remove('is-lit', 'is-on');
        return;
      }
      const r = ctx.reducedMotion;
      flatTimers.push(setTimeout(() => root.classList.add('is-lit'), r ? 50 : 1500));
      flatTimers.push(setTimeout(() => root.classList.add('is-on'), r ? 120 : 4500));
    };

    const onHover = (k) => picks.forEach((b) => b.classList.toggle('is-hover', b.dataset.key === k));

    function choose(key) {
      if (mode !== 'ask' || !PLACES[key]) return;
      sel = key;
      ctx.store.set('transfer', key);
      render();
      ctx.announce(`${PLACES[key].label}. Für morgen: ${PLACES[key].dt} ${PLACES[key].inno}`);
    }

    function renderFirst() {
      const has = ctx.store.has('firstMove') && FIRST[ctx.store.get('firstMove')];
      const f = FIRST[has ? ctx.store.get('firstMove') : FIRST_DEFAULT];
      first.innerHTML = has
        ? `Ihre erste Idee: <em>${esc(f.label)}</em> – ${esc(f.nod)}.`
        : `Ihre erste Idee: <em>${esc(f.label)}</em> <span class="assume">angenommen · <button type="button" class="s10__change">ändern</button></span>`;
      first.querySelector('.s10__change')?.addEventListener('click', () => ctx.goto('s02'));
    }

    function render(instant = false) {
      root.dataset.mode = mode;
      root.classList.toggle('has-sel', !!sel);
      root.classList.toggle('no-anim', !!instant);
      picks.forEach((b) => {
        const on = b.dataset.key === sel;
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('is-sel', on);
        b.tabIndex = mode === 'ask' ? 0 : -1;
      });
      picksEl.toggleAttribute('inert', mode !== 'ask');
      ask.hidden = mode !== 'ask' || !!sel;
      task.hidden = mode !== 'ask' || !sel;
      end.hidden = mode !== 'end';
      backBtn.hidden = mode !== 'end';
      goBtn.hidden = mode !== 'ask';
      goBtn.classList.toggle('btn--accent', !!sel);
      if (sel) {
        task.querySelector('[data-t="dt"]').textContent = PLACES[sel].dt;
        task.querySelector('[data-t="inno"]').textContent = PLACES[sel].inno;
      }
      if (mode === 'end') renderFirst();
      view?.select(sel);
      lastPos = '';
      requestAnimationFrame(placePicks);
      if (instant) requestAnimationFrame(() => root.classList.remove('no-anim'));
    }

    function setMode(m, instant = false) {
      mode = m;
      view?.setMode(m, instant);
      if (root.classList.contains('is-flat')) flatSync(m);
      render(instant);
      if (m === 'end') ctx.announce('Der Saal wird hell. Die Lampe gehört Ihnen. Was würden Sie heute anders machen?');
    }

    picks.forEach((b) => b.addEventListener('click', () => choose(b.dataset.key)));
    goBtn.addEventListener('click', () => setMode('end'));
    backBtn.addEventListener('click', () => {
      setMode('ask');
      requestAnimationFrame(() => goBtn.focus({ preventScroll: true }));
    });

    try {
      view = ctx.gl
        ? createScene(ctx, { host: viewEl, keys: KEYS, onPick: choose, onHover, onFrame: syncFrame })
        : createFlat(ctx, { mount: viewEl, keys: KEYS, onPick: choose });
    } catch (e) {
      console.error('S10: 3D-Szene nicht verfügbar, 2D-Fallback', e);
      root.classList.add('is-flat');
      view = createFlat(ctx, { mount: viewEl, keys: KEYS, onPick: choose });
    }
    if (!ctx.gl) root.classList.add('is-flat');
    if (!ctx.gl) {
      const ro = new ResizeObserver(() => {
        lastPos = '';
        placePicks();
      });
      ro.observe(viewEl);
    }

    sel = ctx.store.get('transfer', null);
    if (!PLACES[sel]) sel = null;
    render(true);

    return {
      enter() {
        const s = ctx.store.get('transfer', null);
        sel = PLACES[s] ? s : null;
        render(true);
        lastPos = '';
        requestAnimationFrame(placePicks);
      },
      leave() {},
      reset() {
        sel = null;
        mode = 'ask';
        view?.reset();
        if (root.classList.contains('is-flat')) flatSync('ask');
        render(true);
      },
    };
  },
};
