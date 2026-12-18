// S08 · Innovationskompetenz – „Vom Versuch zum Pilot“
// Der nachgebesserte Prototyp steht auf einem leeren Sockel. Die Jury setzt vier
// Pilot-Bausteine (Verantwortung, Prüfkriterium, Rahmen, Plan bei Fehlschlag).
// Jeder Stein hebt den Prototyp ein Stück höher – erst mit allen vier steht er im Licht.
import './s08.css';
import { QUESTIONS, protoInfo, readPilot, isRecommended } from './s08-data.js';
import { buildScene } from './s08-scene.js';
import { buildFallback } from './s08-fallback.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export default {
  id: 's08',
  title: 'Vom Versuch zum Pilot',
  kind: ['pilot', 'modell'],
  notes: {
    time: 'ca. 4 Min. · kurz (ca. 2 Min.): Team nennt zwei Steine als Vorschlag, die Jury entscheidet die anderen zwei',
    goal:
      'Die Jury erlebt Innovationskompetenz als Handlung: Eine erprobte Idee wird nicht nur „gut gefunden“, sondern als kleiner, verantworteter Pilot gewagt – mit Prüfkriterium, begrenztem Rahmen und vorher vereinbartem Ausstieg. Sichtbar wird der Unterschied zur Design-Thinking-Kompetenz der Folien davor: ◐ hat mit den Beteiligten gestaltet und erprobt, ↗ sorgt dafür, dass die Organisation den Versuch wagt und verankert (Merkworte = didaktisches Modell).',
    steps: [
      '<b>Erzählen:</b> auf den Prototyp zeigen – nachgebessert (Messing-Medaille ↻), aber noch am Boden und nur im Schein unserer Taschenlampe. Die gestrichelten Umrisse zeigen, was fehlt.',
      '<b>Moderieren:</b> pro Frage die Jury per Handzeichen abstimmen lassen, dann rechts die Option antippen (oder Steinsymbol / Stein in der Szene anklicken). Jeder Stein schiebt sich unter den Sockel und hebt den Prototyp ein Stück an.',
      '<b>Wacklige Steine:</b> „alle ein bisschen“, „mehr Besuch“, „gutes Gefühl“, „ein ganzes Schuljahr“, „sofort alle“, „einfach weitermachen“, „leise beenden“ setzen sich leicht schief, mit Haarriss. Das ist Gesprächsanlass, keine Bewertung: „Warum wackelt der?“ – Antwort jederzeit änderbar.',
      '<b>Pointe:</b> Mit dem vierten Stein erlischt die Taschenlampe der Jury, ein fester Museumsspot übernimmt, rechts erscheint die Kurzformel aus Profil 11. Zwei Sekunden still stehen lassen.',
      '<b>Einordnen:</b> Kurzformel vorlesen, dann sagen, dass die vier Steine unser Pilotvorschlag sind (Modell), nicht Teil des Profils.',
      '<b>Neu setzen</b> leert den Sockel (zweite Runde, Probe). Direkt angesprungen ohne Wahl auf Folie 6/7: Annahme „Taschenlampen-Tour, nachgebessert“ laut nennen; „ändern“ springt zu Folie 6.',
    ],
    say: [
      '„Der Prototyp hat den Test überstanden – nach einer Nachbesserung. Aber noch steht er am Boden, und Licht hat er nur, solange wir mit unserer Lampe draufhalten. Was braucht es, damit das Museum ihn selbst trägt?“',
      '„Erster Stein: Wer verantwortet das? Die Aufsicht, die jede Geschichte im Haus kennt, zusammen mit einer Lehrkraft? Die Direktorin? Oder alle ein bisschen?“',
      '„Woran sehen wir, ob es funktioniert? Nicht ‚mehr Besuch‘, sondern etwas, das man beobachten kann: Bleiben Klassen stehen und stellen Fragen? Das ist ein Kriterium – noch kein Ergebnis.“',
      '„Wie klein fangen wir an? Wenige Klassen, kurze Zeit – klein genug, dass ein Fehlschlag nicht wehtut.“',
      '„Und jetzt der wichtigste Stein: Was, wenn es scheitert? Wenn wir vorher festlegen – Rückschau, dann anpassen oder stoppen –, trauen wir uns überhaupt erst anzufangen.“',
      '„Merken Sie was? Der Abbruchplan ist der Stein, der das Wagen erst möglich macht. Wo fehlt dieser Stein bei Ihren eigenen Vorhaben?“',
    ],
    resolve:
      '<b>Fakt (NextSkills, Profil 11, sinngemäß):</b> Innovationskompetenz ist die Bereitschaft, Innovation als festen Teil jedes Gegenstands, Themas und Prozesses einer Organisation zu fördern, und die Fähigkeit, dazu beizutragen, dass die Organisation als Innovationsökosystem funktioniert. Bezugskompetenzen: Kreativität, innovatives Denken, Experimentierbereitschaft. Als unerlässlich nennt das Profil die Bereitschaft zu „experimental mindset“, „Fail Forward“ und Fehlertoleranz sowie die Fähigkeit, Innovationsprozesse zu fördern. Geprüfte Kurzformel auf der Folie: „Experimentieren wagen und Innovation in der Organisation fördern“. ' +
      '<b>Fakt (Profil 10, sinngemäß):</b> Design-Thinking-Kompetenz ist die Fähigkeit, mit konkreten Methoden ergebnisoffen kreative Entwicklungsprozesse durchzuführen und alle Stakeholder in einen gemeinsamen Prozess zum Problem- und Lösungsdesign einzubeziehen. Beide Profile sehen Organisationen als Innovationsökosysteme. ' +
      '<b>Didaktisches Modell (unsere Zuspitzung):</b> ◐ erprobt – Design Thinking führt mit den Betroffenen zu einer erprobten Idee; ↗ verankert – Innovationskompetenz sorgt dafür, dass die Organisation solche Versuche wagt und trägt. Eine feste Reihenfolge „erst 10, dann 11“ steht nicht in den Quellen. ' +
      '<b>Pilotvorschlag (erfundener Fall, Modell):</b> Tandem Aufsicht + Lehrkraft; Prüfkriterium „Klassen bleiben stehen und stellen Fragen“; wenige Klassen in kurzer Zeit; vorher vereinbarte Rückschau mit der bewussten Entscheidung anpassen oder stoppen. Dieser Pilot hat kein Ergebnis – er ist ein Plan. ' +
      '<b>Warum Verantwortung und Abbruchkriterium das Wagen erst möglich machen (eigene Erläuterung):</b> Wer weiß, wer entscheidet, woran man es erkennt und wann gestoppt wird, riskiert nur einen kleinen, begrenzten Versuch. Ein Fehlschlag wird zur Lernschleife statt zur Blamage – so lässt sich „Fail Forward“ übersetzen: aus Fehlschlägen vorwärts lernen. Das passt zur Kursfolie S. 39: Future Skills meinen Handlungsfähigkeit in unvorhersehbaren Situationen – Kompetenzen plus Haltung, nicht nur Wissen.',
    handover:
      '„Der Pilot steht im Licht. Aber wo tauchen diese beiden Kompetenzen eigentlich im Kompetenzmodell von RENOLIT auf? Das ordnen wir jetzt selbst zu.“ → Übergabe an die nächste Person, Folie 9.',
    sources: ['nextskills-11', 'nextskills-10', 'kickoff-39'],
  },

  build(ctx) {
    const { el, store } = ctx;
    const root = document.createElement('div');
    root.className = 's08';
    root.innerHTML = `
      <div class="s08-stage" aria-hidden="true"></div>
      <header class="s08-head">
        <p class="k-inno s08-kicker">Innovationskompetenz · wagen &amp; verankern</p>
        <h2 class="q s08-title">Vom Versuch <i>zum Pilot</i></h2>
        <p class="s08-rel" aria-label="Design-Thinking-Kompetenz hat die Idee gemeinsam erprobt, Innovationskompetenz verankert den Versuch in der Organisation.">
          <span class="k-dt s08-rel__dt">erprobt</span>
          <span class="s08-rel__line" aria-hidden="true"></span>
          <span class="k-inno s08-rel__inno">verankert</span>
        </p>
      </header>
      <section class="s08-panel interactive" aria-label="Pilot-Bausteine setzen" data-nonav>
        <div class="s08-stones" role="group" aria-label="Vier Pilot-Bausteine"></div>
        <div class="s08-ask" aria-live="polite">
          <p class="s08-qtext"></p>
          <div class="s08-opts"></div>
        </div>
        <div class="s08-done" hidden>
          <p class="s08-def"><em>Experimentieren wagen</em> und Innovation in der Organisation fördern<small>Profil 11</small></p>
          <button type="button" class="btn btn--ghost s08-reset">neu setzen</button>
        </div>
      </section>
      <p class="assume s08-assume" hidden></p>
    `;
    el.appendChild(root);

    const stage = root.querySelector('.s08-stage');
    const stonesEl = root.querySelector('.s08-stones');
    const qtext = root.querySelector('.s08-qtext');
    const optsEl = root.querySelector('.s08-opts');
    const askEl = root.querySelector('.s08-ask');
    const doneEl = root.querySelector('.s08-done');
    const assumeEl = root.querySelector('.s08-assume');
    // Hochformat: Annahme als erstes Element ins Panel (oberhalb der Steine), sonst frei positioniert.
    const panelEl = root.querySelector('.s08-panel');
    const assumeHome = assumeEl.parentNode;
    const portraitMq = window.matchMedia('(max-aspect-ratio: 1/1)');
    const placeAssume = () => {
      if (portraitMq.matches) { if (assumeEl.parentNode !== panelEl) panelEl.prepend(assumeEl); }
      else if (assumeEl.parentNode !== assumeHome) assumeHome.appendChild(assumeEl);
    };
    placeAssume();
    portraitMq.addEventListener?.('change', placeAssume);

    // ---------- Zustand ----------
    let state = readPilot(store.get('pilot', null));
    let active = firstOpen(state);
    let proto = protoInfo(store);

    function firstOpen(s) {
      const q = QUESTIONS.find((x) => !s.answers[x.key]);
      return q ? q.key : null;
    }

    // ---------- Ansicht (3D oder 2D) ----------
    let view = null;
    const handlers = {
      onPick: (key) => {
        // Klick auf Prototyp/Umriss: nächste offene Frage; steht der Pilot schon, nichts tun
        if (!key && !firstOpen(state)) return;
        active = key || firstOpen(state);
        view?.focus?.(active);
        renderPanel(true);
      },
    };
    if (ctx.gl) {
      try {
        stage.classList.add('gl-host');
        view = buildScene(ctx, stage, handlers);
      } catch (e) {
        console.warn('S08: 3D nicht verfügbar, 2D-Ansicht', e);
        stage.classList.remove('gl-host');
        view = null;
      }
    }
    if (!view) {
      stage.classList.add('s08-stage--2d');
      view = buildFallback(ctx, stage, handlers);
    }

    // ---------- Panel ----------
    QUESTIONS.forEach((q, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick s08-stone';
      b.dataset.key = q.key;
      b.style.setProperty('--i', i);
      b.innerHTML = `<span class="s08-stone__body" aria-hidden="true"></span>`;
      b.addEventListener('click', () => {
        active = q.key;
        renderPanel(true);
        view.focus?.(q.key);
      });
      stonesEl.appendChild(b);
    });

    function renderPanel(focusFirst = false) {
      const complete = state.order.length === QUESTIONS.length;
      stonesEl.querySelectorAll('.s08-stone').forEach((b) => {
        const q = QUESTIONS.find((x) => x.key === b.dataset.key);
        const ans = state.answers[q.key];
        b.classList.toggle('is-set', !!ans);
        b.classList.toggle('is-wobbly', !!ans && !isRecommended(q.key, ans));
        b.classList.toggle('is-active', active === q.key && !(complete && active == null));
        b.setAttribute('aria-pressed', active === q.key ? 'true' : 'false');
        const optLabel = ans ? q.options.find((o) => o.key === ans)?.label : 'offen';
        b.setAttribute('aria-label', `${q.q} – ${optLabel}`);
      });
      const q = QUESTIONS.find((x) => x.key === active);
      root.classList.toggle('is-complete', complete);
      if (q) {
        askEl.hidden = false;
        doneEl.hidden = true;
        qtext.innerHTML = q.qHtml;
        optsEl.innerHTML = q.options
          .map(
            (o) => `<button type="button" class="btn s08-opt${state.answers[q.key] === o.key ? ' is-on' : ''}" data-opt="${o.key}" aria-pressed="${state.answers[q.key] === o.key}">${esc(o.label)}</button>`,
          )
          .join('');
        optsEl.querySelectorAll('.s08-opt').forEach((b) => b.addEventListener('click', () => choose(q.key, b.dataset.opt)));
        if (focusFirst) optsEl.querySelector('.s08-opt.is-on, .s08-opt')?.focus({ preventScroll: true });
      } else {
        askEl.hidden = true;
        doneEl.hidden = !complete;
      }
    }

    function choose(qKey, optKey) {
      const isNew = !state.answers[qKey];
      state.answers[qKey] = optKey;
      if (isNew) state.order.push(qKey);
      save();
      const q = QUESTIONS.find((x) => x.key === qKey);
      const o = q.options.find((x) => x.key === optKey);
      view.place(qKey, state, isNew);
      const complete = state.order.length === QUESTIONS.length;
      active = complete ? null : firstOpen(state) || null;
      if (complete && isNew) {
        ctx.announce(`Vierter Baustein gesetzt: ${o.label}. Der Pilot steht im Licht.`);
      } else {
        ctx.announce(`${q.q} ${o.label}.`);
      }
      renderPanel(true);
      if (complete && isNew) root.querySelector('.s08-reset')?.focus({ preventScroll: true });
    }

    function save() {
      const complete = state.order.length === QUESTIONS.length;
      const labels = {};
      QUESTIONS.forEach((q) => {
        const a = state.answers[q.key];
        if (a) labels[q.key] = q.options.find((o) => o.key === a)?.label;
      });
      store.set('pilot', {
        ...state.answers,
        order: [...state.order],
        labels,
        complete,
        prototype: proto.key,
      });
    }

    function renderAssume() {
      if (proto.assumed) {
        assumeEl.hidden = false;
        const what = proto.protoAssumed ? `${esc(proto.label)}${proto.fixAssumed ? ', nachgebessert' : ''}` : 'nachgebessert';
        assumeEl.innerHTML = `angenommen: ${what} · <button type="button" data-nonav>ändern</button>`;
        assumeEl.querySelector('button').addEventListener('click', () => ctx.goto(proto.protoAssumed ? 's06' : 's07'));
      } else {
        assumeEl.hidden = true;
        assumeEl.innerHTML = '';
      }
    }

    root.querySelector('.s08-reset').addEventListener('click', () => {
      reset();
      ctx.announce('Sockel geleert. Vier Bausteine setzen.');
      optsEl.querySelector('.s08-opt')?.focus({ preventScroll: true });
    });

    function reset() {
      state = readPilot(null);
      active = QUESTIONS[0].key;
      store.set('pilot', null);
      view.reset();
      renderPanel();
    }

    // Erstaufbau
    view.setPrototype(proto);
    view.restore(state);
    renderAssume();
    renderPanel();

    return {
      enter() {
        const next = protoInfo(store);
        if (next.key !== proto.key || next.fix !== proto.fix || next.assumed !== proto.assumed) {
          proto = next;
          view.setPrototype(proto);
          renderAssume();
        }
        // Store kann zwischenzeitlich (Neustart, andere Folie) geändert worden sein
        const fresh = readPilot(store.get('pilot', null));
        if (JSON.stringify(fresh) !== JSON.stringify(state)) {
          state = fresh;
          view.restore(state);
          active = firstOpen(state);
          renderPanel();
        }
        view.enter();
      },
      leave() {
        view.leave();
      },
      reset() {
        proto = protoInfo(store);
        view.setPrototype(proto);
        renderAssume();
        state = readPilot(null);
        active = QUESTIONS[0].key;
        view.reset();
        renderPanel();
      },
    };
  },
};
