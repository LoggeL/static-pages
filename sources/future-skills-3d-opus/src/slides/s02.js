// S02 · Aktivierung + erste Entscheidung: „Die Klassen rasen durch. Was tun Sie?“
// Die Jury stimmt per Handzeichen ab, die Moderation klickt die Mehrheit an.
// Drei anfassbare Objekte in der Szene (Schilderstapel, Handykorb, Taschenlampe),
// Wahl → Lichtkegel + Store `firstMove`. Ohne WebGL: gleiche Szene als SVG.
import './s02.css';
import { createScene } from './s02-scene.js';
import { createFlat } from './s02-flat.js';

export const OPTIONS = [
  { key: 'schilder', label: 'Mehr Schilder', assume: 'Es fehlt Information.', sr: 'Mehr Infotafeln aufstellen' },
  { key: 'verbot', label: 'Handys abgeben', assume: 'Das Handy lenkt ab.', sr: 'Handys am Eingang abgeben lassen' },
  { key: 'fragen', label: 'Erst hinschauen', assume: 'Wir wissen zu wenig.', sr: 'Erst hinschauen und fragen' },
];
const BY_KEY = Object.fromEntries(OPTIONS.map((o) => [o.key, o]));

export default {
  id: 's02',
  title: 'Was tun Sie?',
  kind: ['fall'],
  notes: {
    time: 'ca. 2–3 Min. · kurz: 90 Sek. (eine Abstimmungsrunde, kein Nachgespräch)',
    goal:
      'Die Jury trifft gleich zu Beginn eine echte Entscheidung für die (erfundene) Direktorin – ohne Vorwissen, ohne Handy. Sie erlebt dabei, wie schnell wir alle zur Lösung springen. Die Wahl wird gespeichert; das Team greift sie in S03 (Beobachtung vs. Annahme) und S10 (Transfer) wieder auf.',
    steps: [
      'Person A erzählt die Lage in zwei Sätzen (erfundener Fall, Plakette oben rechts): Schulklassen rauschen durch das Stadtmuseum, die Direktorin schaut zu und will reagieren. Dabei auf die Lichtspuren im Saal zeigen.',
      'Abstimmung per Handzeichen, ohne Handy und ohne Anmeldung: Person A zeigt nacheinander mit dem Mauszeiger auf die drei Objekte – die Taschenlampe der Präsentation folgt mit – und fragt jeweils „Wer wäre dafür?“. Pro Option ca. 5 Sekunden, Hände kurz oben lassen.',
      'Moderation schätzt die Mehrheit grob (zählen nicht nötig). Bei Gleichstand: kurze Stichwahl zwischen den beiden stärksten Optionen.',
      'Moderation klickt das Mehrheits-Objekt in der Szene oder die Beschriftung darunter (Tastatur: Tab bis zur Beschriftung, dann Enter). Lichtkegel und Direktorin richten sich darauf, unten erscheint die Annahme hinter der Wahl.',
      'Die Wahl lässt sich jederzeit ändern (anderes Objekt anklicken) und bleibt beim Vor- und Zurückblättern erhalten. „Neu starten“ in der Leiste löscht sie.',
      'Nicht bewerten, nicht auflösen. Es gibt hier keine richtige Antwort – das ist Absicht.',
    ],
    say: [
      '„Stellen Sie sich vor, Sie leiten ein kleines Stadtmuseum. Die Schulklassen kommen – und sind schneller wieder draußen, als die Aufsicht Hallo sagen kann.“',
      '„Kein Budget, und morgen früh kommt die nächste Klasse. Was tun Sie als Erstes?“',
      '„Hand hoch: Wer würde mehr Infotafeln aufstellen? … Wer würde die Handys am Eingang einsammeln? … Und wer würde erst einmal hinschauen und fragen, was da eigentlich los ist?“',
      'Nach dem Klick: „Notiert. Jede dieser Ideen ist vernünftig – und jede beruht auf einer Annahme. Merken wir uns.“',
      'Optional, falls Unruhe: „Ganz ehrlich: Fast alle springen hier sofort zur Lösung. Das ist normal, so arbeitet unser Kopf. Wir schauen gleich, was passiert, wenn wir einen Schritt zurückgehen.“',
    ],
    resolve:
      'Bewusst offen lassen – jede Wahl ist legitim. Unten erscheint nur die Annahme, auf der sie beruht (Schilder: Es fehlt Information. Handys: Das Handy lenkt ab. Hinschauen: Wir wissen zu wenig.). Hintergrund (Fakt): Das „erst verstehen, dann lösen“ stammt aus dem Design-Thinking-Prozess des HPI – die ersten Phasen heißen Verstehen und Beobachten, erst danach folgen Sichtweise definieren, Ideen finden, Prototypen entwickeln und Testen. Die Design-Thinking-Kompetenz (NextSkills, Profil 10, sinngemäß) betont, Problem und Lösung ergebnisoffen gemeinsam mit allen Beteiligten zu gestalten – hier also: Die Klasse, Lehrkräfte und Aufsicht gehören mit an den Tisch, bevor eine Lösung feststeht. Vorschnelle Lösungen sind menschlich, kein Fehler der Jury. Die Szene ist ein erfundener Fall; die Jury handelt hier als Lernende, wie im Kursformat vorgesehen (Kickoff S. 18).',
    handover:
      'Person A: „Ihre Wahl liegt auf dem Tisch. Bevor wir sie umsetzen, machen wir das Licht aus und schauen uns den Saal genauer an.“ → Übergabe an Person B (S03, Beobachten im Dunkeln).',
    sources: ['hpi-dt', 'nextskills-10', 'kickoff-18'],
  },

  build(ctx) {
    const { el, store } = ctx;
    el.innerHTML = `
      <div class="s02">
        <div class="s02__stage" data-nonav></div>
        <div class="s02__shade" aria-hidden="true"></div>
        <div class="s02__pins">
          <div class="s02__opts" role="group" aria-labelledby="s02-q">
            ${OPTIONS.map(
              (o) => `<button type="button" class="s02__opt interactive" data-key="${o.key}" aria-pressed="false">
                <span class="s02__opt-mark" aria-hidden="true"></span><span class="s02__opt-txt">${o.label}</span>
              </button>`,
            ).join('')}
          </div>
          <span class="s02__who label" aria-hidden="true">Direktorin</span>
        </div>
        <header class="s02__head">
          <h2 class="q" id="s02-q">Die Klassen rasen durch. <em>Was tun Sie?</em></h2>
        </header>
        <div class="s02__foot" aria-live="polite">
          <p class="hint s02__hint">Handzeichen – dann Mehrheit antippen</p>
          <p class="s02__note" hidden>
            <span class="label s02__note-k">Annahme</span>
            <span class="s02__note-a"></span>
            <em class="s02__note-p">Merken wir uns.</em>
          </p>
        </div>
      </div>`;

    const root = el.querySelector('.s02');
    const stage = el.querySelector('.s02__stage');
    const pins = el.querySelector('.s02__pins');
    const who = el.querySelector('.s02__who');
    const hint = el.querySelector('.s02__hint');
    const note = el.querySelector('.s02__note');
    const noteA = el.querySelector('.s02__note-a');
    const btns = [...el.querySelectorAll('.s02__opt')];

    let choice = null;
    let hover = null;
    let view = null;

    // Breiten zwischenspeichern (kein Layout-Lesen pro Frame); bei Größenänderung neu messen
    let sizes = null;
    const measure = () => {
      sizes = { W: pins.clientWidth, b: btns.map((b) => b.offsetWidth), who: who.offsetWidth };
    };
    const roPins = new ResizeObserver(() => (sizes = null));
    roPins.observe(pins);
    btns.forEach((b) => roPins.observe(b));
    document.fonts?.ready?.then(() => (sizes = null));
    const clampX = (x, w, W) => Math.min(Math.max(x, w / 2 + 8), Math.max(w / 2 + 8, W - w / 2 - 8));
    const place = (anchors) => {
      if (!anchors) return;
      if (!sizes || !sizes.W || sizes.b.some((w) => !w)) measure();
      btns.forEach((b, i) => {
        const a = anchors[b.dataset.key];
        if (a) b.style.transform = `translate3d(${clampX(a.x, sizes.b[i], sizes.W).toFixed(1)}px, ${a.y.toFixed(1)}px, 0) translate(-50%, 0)`;
      });
      if (anchors.who) who.style.transform = `translate3d(${clampX(anchors.who.x, sizes.who, sizes.W).toFixed(1)}px, ${anchors.who.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      root.classList.add('is-placed');
    };

    const setHover = (key) => {
      if (key === hover) return;
      hover = key;
      btns.forEach((b) => b.classList.toggle('is-hover', b.dataset.key === key));
      view?.setHover(key);
    };

    const render = (animate) => {
      root.dataset.choice = choice || '';
      btns.forEach((b) => {
        const on = b.dataset.key === choice;
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('is-chosen', on);
      });
      const o = BY_KEY[choice];
      hint.hidden = !!o;
      note.hidden = !o;
      if (o) {
        noteA.textContent = `„${o.assume}“`;
        if (animate) {
          note.classList.remove('is-new');
          void note.offsetWidth;
          note.classList.add('is-new');
        }
      }
      view?.setChoice(choice, animate);
    };

    const choose = (key) => {
      if (!BY_KEY[key]) return;
      const changed = key !== choice;
      choice = key;
      if (store.get('firstMove') !== key) store.set('firstMove', key);
      render(changed);
      if (changed) ctx.announce(`Gewählt: ${BY_KEY[key].label}. Annahme dahinter: ${BY_KEY[key].assume} Merken wir uns.`);
    };

    btns.forEach((b) => {
      b.addEventListener('click', () => choose(b.dataset.key));
      b.addEventListener('pointerenter', () => setHover(b.dataset.key));
      b.addEventListener('pointerleave', () => setHover(null));
      b.addEventListener('focus', () => setHover(b.dataset.key));
      b.addEventListener('blur', () => setHover(null));
    });

    const hooks = { onPick: choose, onHover: setHover, onAnchors: place };
    if (ctx.gl) {
      stage.classList.add('gl-host');
      try {
        view = createScene(ctx, stage, hooks);
      } catch (e) {
        console.error('S02: 3D-Szene nicht verfügbar, 2D-Fallback', e);
        stage.classList.remove('gl-host');
        view = null;
      }
    }
    if (!view) {
      root.classList.add('is-flat');
      view = createFlat(ctx, stage, hooks);
    }

    // Wahl aus dem Store übernehmen (auch wenn andere Folien sie ändern / Neustart)
    const sync = (animate = false) => {
      const v = store.get('firstMove', null);
      const next = BY_KEY[v] ? v : null;
      if (next === choice) return;
      choice = next;
      render(animate);
    };
    store.on('firstMove', () => sync(false));
    sync(false);

    return {
      enter() {
        sync(false);
        view?.enter?.();
      },
      leave() {
        setHover(null);
        view?.leave?.();
      },
      reset() {
        choice = null;
        setHover(null);
        if (store.has('firstMove')) store.set('firstMove', null);
        render(false);
        view?.reset?.();
      },
    };
  },
};
