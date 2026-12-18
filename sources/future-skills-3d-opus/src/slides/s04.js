// S04 · „Wessen Blick?“ – Design-Thinking-Kompetenz: Perspektivwechsel über vier Büsten,
// daraus eine offene „Wie könnten wir …?“-Frage (Store: hmw).
import './s04.css';
import { createScene } from './s04-scene.js';
import { createFlat } from './s04-flat.js';
import { HMW_DEFAULT } from '../core/story.js';

const PEOPLE = {
  schuelerin: {
    short: 'Schülerin',
    who: 'die Schülerin, 15',
    pron: 'Ihr',
    quote: 'Ich will selbst was entdecken, nicht abgefragt werden.',
    kern: 'Schulklassen selbst entdecken lassen',
    mit: 'mit den Fragen der Jugendlichen',
    rahmen: 'ganz ohne Abfragen',
  },
  lehrer: {
    short: 'Lehrer',
    who: 'der Lehrer',
    pron: 'Sein',
    quote: 'Ich brauche etwas, das in eine Doppelstunde passt.',
    kern: 'Klassenbesuche leicht planbar machen',
    mit: 'gemeinsam mit den Lehrkräften',
    rahmen: 'in einer Doppelstunde',
  },
  aufsicht: {
    short: 'Aufsicht',
    who: 'die Aufsicht',
    pron: 'Ihr',
    quote: 'Ich kenne jede Geschichte hier – mich fragt nur keiner.',
    kern: 'die Geschichten des Hauses hörbar machen',
    mit: 'mit dem Wissen der Aufsicht',
    rahmen: 'direkt im Saal',
  },
  direktorin: {
    short: 'Direktorin',
    who: 'die Direktorin',
    pron: 'Ihr',
    quote: 'Ich muss zeigen, dass sich etwas ändert, ohne Budget.',
    kern: 'Veränderung sichtbar machen',
    mit: 'mit vorhandenen Mitteln',
    rahmen: 'ohne zusätzliches Budget',
  },
};
const KEYS = ['schuelerin', 'lehrer', 'aufsicht', 'direktorin'];
// Satzbau: „Wie könnten wir [mit wem] [Rahmen] [Ziel]?“ – jede Kombination bleibt grammatisch.
const SLOTS = ['mit', 'rahmen', 'kern'];
const SLOT_LABEL = { mit: 'Mit wem', rahmen: 'Rahmen', kern: 'Ziel' };
// Füllreihenfolge beim Anleuchten
const FILL = ['kern', 'mit', 'rahmen'];

// Standardfrage zentral (= Ziel-Baustein der Schülerin ohne weitere Bausteine)
export { HMW_DEFAULT };

const compose = (s) => `Wie könnten wir ${SLOTS.map((k) => s[k]).filter(Boolean).join(' ')}?`;

export default {
  id: 's04',
  title: 'Wessen Blick?',
  kind: ['fall', 'modell'],
  notes: {
    time: 'ca. 3 Min. · kurz: zwei Personen (gut 2 Min.) · lang: alle vier (ca. 4 Min.)',
    goal:
      'Die Jury erlebt Design-Thinking-Kompetenz als Perspektivwechsel: Sie nimmt nacheinander die Sicht einzelner Beteiligter ein und schärft daraus eine offene „Wie könnten wir …?“-Frage – bewusst noch ohne Lösung.',
    steps: [
      'Start im Überblick: Der Lichtkegel tastet die Büsten ab. Die Jury wählt per Zuruf eine Person; Moderation klickt die Büste oder das Schild am Sockel an.',
      'Zuerst erscheint das Gesicht mit dem Satz der Person, nach ca. 3 Sekunden wechselt die Kamera in ihren Blick: Schülerin über die Schulter auf das Gefäß hinter Glas · Lehrer zur Uhr über der Tür · Aufsicht vom Rand auf alle anderen · Direktorin in der Draufsicht auf die ganze Bühne – und selbst dort bleibt die Aufsicht unbeleuchtet am Rand.',
      '„Überblick“ führt zurück. Zwei bis drei Personen anleuchten – jede beleuchtete Person füllt automatisch einen Baustein der Frage unten (zuerst Ziel, dann „mit wem“, dann Rahmen).',
      'Bausteine antippen: wechselt durch die Bausteine aller bisher beleuchteten Personen (auch „leer“). Die Jury entscheidet die Endfassung; sie wird für die folgenden Folien gemerkt.',
      'Die Aufsicht steht abseits, der automatische Lichtschwenk erreicht sie nie. Wählt niemand sie: nicht auflösen – sie kehrt später als Wendepunkt zurück. Wird sie gewählt: kurz würdigen („die übersehene Expertin“).',
      `Bleibt die Folie unberührt, gilt für die weiteren Folien die Standardfrage: „${HMW_DEFAULT}“ – das ist genau der Satz, der entsteht, wenn nur die Schülerin angeleuchtet wird.`,
    ],
    say: [
      '„Vier Menschen, ein Museum. Wessen Sicht fehlt Ihnen im eigenen Arbeitsalltag am ehesten? Wählen Sie eine Person – wir leuchten sie an.“',
      '„Erst zuhören. Und jetzt mit ihren Augen schauen: Was sehen Sie von diesem Platz aus, was Sie vorher nicht gesehen haben?“',
      '„Gleicher Saal, anderer Blick. Wen nehmen wir noch dazu?“',
      '„Am Anfang hieß unsere Frage nur: Wie kriegen wir die Klassen zum Stehenbleiben? Jetzt schärfen wir sie nach – mit dem, was wir gehört haben. Passt ‚in einer Doppelstunde‘ besser oder ‚ohne zusätzliches Budget‘?“',
      '„Kurzer Check: Ist die Frage offen genug für mehrere Ideen – und konkret genug, dass klar ist, für wen? Steckt schon eine Lösung drin? Dann wieder raus damit.“',
      '„Und bei Ihnen: Wer ist nah dran am Geschehen, wird aber selten gefragt?“',
    ],
    resolve:
      '<b>Fakt (belegt):</b> Future-Skills-Profil 10, sinngemäß: „Mit allen Beteiligten ergebnisoffen Problem und Lösung gestalten“ – mit konkreten Methoden, als gemeinsamer Prozess von Problem- und Lösungsdesign. Als Bezugskompetenzen nennt das Profil u. a. die Fähigkeit zum Perspektivwechsel, Flexibilität und Offenheit sowie Interdisziplinarität. Die HPI d-school (nicht Profil 10) beschreibt: Am Anfang steht eine „How-Might-We“-Frage, die Problem und Suchraum aus Sicht der Nutzer:innen fasst; beim Beobachten versetzt man sich in alle Interessengruppen, beim Definieren der Sichtweise helfen fiktive Einzelpersonen (Personas); Phasen werden bei Bedarf wiederholt. Kursfolie 39: Future Skills meinen Kompetenz, Haltung und Handlungsfähigkeit – nicht nur Wissen.' +
      '<br><b>Erfundener Fall:</b> Museum, Büsten und Zitate sind ausgedacht; die vier Büsten wirken hier wie Personas.' +
      '<br><b>Didaktisches Modell:</b> „gemeinsam gestalten“ ist unser Merkwort, nicht die Profil-Definition. Die Frage entsteht nicht neu, sondern wird nach dem Perspektivwechsel nachgeschärft. Eine gute „Wie könnten wir …?“-Frage nennt Menschen und ihr Bedürfnis, oft auch einen Rahmen; sie enthält keine fertige Lösung; sie ist offen für mehrere Ideen und eng genug, um anzufangen. Abgrenzung (Modell): Design Thinking liefert hier die geschärfte Frage – ob daraus in der Organisation etwas Neues wird, zeigt später die Innovationskompetenz („wagen & verankern“).',
    handover: '„Wir haben jetzt eine geschärfte Frage – aber noch keine Idee. Person B zeigt, wie es im HPI-Prozess von hier aus weitergeht, mit allen Schleifen zurück.“',
    sources: ['nextskills-10', 'hpi-dt', 'kickoff-39'],
  },

  build(ctx) {
    const el = ctx.el;
    el.innerHTML = `
      <div class="s04">
        <div class="s04-stage">
          <div class="s04-gl ${ctx.gl ? 'gl-host' : ''}" data-nonav></div>
          <div class="s04-shade" aria-hidden="true"></div>
          <div class="s04-who" role="group" aria-label="Person anleuchten">
            ${KEYS.map(
              (k) => `<button class="s04-who__btn" type="button" data-key="${k}" aria-pressed="false" aria-label="${PEOPLE[k].who} – Sicht einnehmen"><i aria-hidden="true"></i>${PEOPLE[k].short}</button>`,
            ).join('')}
          </div>
        </div>
        <header class="s04-head">
          <span class="k-dt">Design-Thinking-Kompetenz · gemeinsam gestalten</span>
          <h2 class="q s04-title"><span class="s04-title__a">Wessen</span> <em>Blick?</em></h2>
          <p class="hint s04-hint">Büste anleuchten</p>
          <button class="btn btn--ghost s04-back" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Überblick</button>
        </header>
        <figure class="s04-voice" aria-live="polite">
          <blockquote class="s04-quote"></blockquote>
          <figcaption class="label s04-cap"></figcaption>
        </figure>
        <div class="s04-hmw" role="group" aria-label="Offene Frage nachschärfen">
          <span class="label s04-hmw__tag">Frage schärfen – ohne Lösung</span>
          <p class="s04-hmw__q"><span class="s04-hmw__lead">Wie könnten wir</span>${SLOTS.map(
            (s) => ` <button class="s04-slot" type="button" data-slot="${s}"></button>`,
          ).join('')}<span class="s04-hmw__qm">?</span></p>
        </div>
      </div>`;
    const $ = (s) => el.querySelector(s);
    const root = $('.s04');
    const glHost = $('.s04-gl');
    const titleA = $('.s04-title__a');
    const titleB = $('.s04-title em');
    const quoteEl = $('.s04-quote');
    const capEl = $('.s04-cap');
    const whoBtns = Object.fromEntries([...el.querySelectorAll('.s04-who__btn')].map((b) => [b.dataset.key, b]));
    const slotBtns = Object.fromEntries([...el.querySelectorAll('.s04-slot')].map((b) => [b.dataset.slot, b]));

    const state = { focus: null, lit: [], slots: { mit: null, rahmen: null, kern: null } };

    const portrait = window.matchMedia('(max-aspect-ratio: 1/1)');
    const whoLayer = $('.s04-who');
    const chipBox = {};
    // ---------- Bühne: 3D oder 2D ----------
    let stage = null;
    const onPick = (k) => select(k);
    if (ctx.gl) {
      try {
        stage = createScene(ctx, glHost, { onPick });
        ctx.gl.view({
          host: glHost,
          scene: stage.scene,
          camera: stage.camera,
          frame(dt, t) {
            stage?.frame?.(dt, t);
            placeChips();
          },
          resize(w, h) {
            stage?.resize?.(w, h);
            placeChips();
          },
        });
      } catch (e) {
        console.error('S04: 3D-Bühne nicht verfügbar, 2D-Fassung', e);
        stage = null;
        glHost.innerHTML = '';
      }
    }
    let flatRaf = 0;
    if (!stage) {
      glHost.classList.remove('gl-host');
      root.classList.add('is-flat');
      stage = createFlat(ctx, glHost, { onPick });
    }
    const flatLoop = () => {
      flatRaf = requestAnimationFrame(flatLoop);
      placeChips();
    };

    // Sockelschilder: im Querformat an die Büsten geheftet (mit Kollisionsausgleich),
    // im Hochformat als festes 2×2-Raster unter der Szene (nur CSS).
    function placeChips() {
      if (!stage) return;
      if (portrait.matches) {
        for (const k of KEYS) {
          const b = whoBtns[k];
          if (b.style.transform) b.style.transform = '';
          b.style.setProperty('--lit', stage.lit(k).toFixed(2));
        }
        return;
      }
      const W = whoLayer.clientWidth;
      const H = whoLayer.clientHeight;
      if (!W || !H) return;
      const pts = KEYS.map((k) => {
        const p = stage.project(k);
        const b = whoBtns[k];
        if (!chipBox[k] || !chipBox[k].w) chipBox[k] = { w: b.offsetWidth, h: b.offsetHeight };
        return { k, x: p.x * W, y: p.y * H, w: chipBox[k].w, h: chipBox[k].h };
      });
      // Überlappung auflösen: waagerecht auseinanderschieben
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < pts.length; i++)
          for (let j = i + 1; j < pts.length; j++) {
            const a = pts[i];
            const c = pts[j];
            const ox = (a.w + c.w) / 2 + 10 - Math.abs(a.x - c.x);
            const oy = (a.h + c.h) / 2 + 6 - Math.abs(a.y - c.y);
            if (ox > 0 && oy > 0) {
              const sgn = a.x <= c.x ? 1 : -1;
              a.x -= (sgn * ox) / 2;
              c.x += (sgn * ox) / 2;
            }
          }
      }
      // im Bild halten; Steuerleiste unten rechts (≈ 340 × 84 px) frei lassen
      for (const p of pts) {
        p.x = Math.min(W - p.w / 2 - 8, Math.max(p.w / 2 + 8, p.x));
        p.y = Math.min(H - p.h / 2 - 8, Math.max(p.h / 2 + 8, p.y));
        if (p.x + p.w / 2 > W - 350 && p.y + p.h / 2 > H - 92) p.y = H - 92 - p.h / 2;
        const b = whoBtns[p.k];
        b.style.transform = `translate(${(p.x - p.w / 2).toFixed(1)}px, ${(p.y - p.h / 2).toFixed(1)}px)`;
        b.style.setProperty('--lit', stage.lit(p.k).toFixed(2));
      }
    }
    const onMq = () => {
      for (const k of KEYS) chipBox[k] = null;
      placeChips();
    };
    portrait.addEventListener?.('change', onMq);
    document.fonts?.ready?.then(onMq);

    // ---------- Frage ----------
    function renderHMW() {
      const anyLit = state.lit.length > 0;
      for (const s of SLOTS) {
        const v = state.slots[s];
        const b = slotBtns[s];
        b.textContent = v || (anyLit && s !== 'kern' ? '+' : '…');
        b.classList.toggle('is-empty', !v);
        b.classList.toggle('is-add', !v && anyLit && s !== 'kern');
        b.setAttribute('aria-label', `${SLOT_LABEL[s]}: ${v || 'leer'}${anyLit ? ' – antippen zum Wechseln' : ''}`);
      }
      const complete = !!state.slots.kern;
      root.classList.toggle('has-question', complete);
      root.classList.toggle('has-lit', anyLit);
      if (complete) ctx.store.set('hmw', compose(state.slots));
    }
    function cycle(slot) {
      const opts = state.lit.map((k) => PEOPLE[k][slot]);
      if (!opts.length) {
        root.classList.remove('nudge');
        void root.offsetWidth;
        root.classList.add('nudge');
        ctx.announce('Erst eine Person anleuchten');
        return;
      }
      const list = [...opts, null];
      const i = list.indexOf(state.slots[slot]);
      state.slots[slot] = list[(i + 1) % list.length];
      renderHMW();
      const b = slotBtns[slot];
      b.classList.remove('is-new');
      void b.offsetWidth;
      b.classList.add('is-new');
      ctx.announce(state.slots.kern ? compose(state.slots) : 'Ziel fehlt noch');
    }
    function autofill(key) {
      for (const s of FILL) {
        if (!state.slots[s]) {
          state.slots[s] = PEOPLE[key][s];
          const b = slotBtns[s];
          b.classList.remove('is-new');
          void b.offsetWidth;
          b.classList.add('is-new');
          return;
        }
      }
    }

    // ---------- Fokus / Überblick ----------
    function select(key) {
      if (!PEOPLE[key]) return;
      const p = PEOPLE[key];
      if (!state.lit.includes(key)) {
        state.lit.push(key);
        autofill(key);
        stage.setVisited(key, true);
        whoBtns[key].classList.add('is-heard');
      }
      state.focus = key;
      root.classList.add('is-focus');
      root.dataset.focus = key;
      KEYS.forEach((k) => whoBtns[k].setAttribute('aria-pressed', String(k === key)));
      titleA.textContent = p.pron;
      titleB.textContent = 'Blick.';
      quoteEl.textContent = `„${p.quote}“`;
      capEl.textContent = `— ${p.who}`;
      root.classList.remove('voice-in');
      void root.offsetWidth;
      root.classList.add('voice-in');
      stage.focus(key);
      renderHMW();
      ctx.announce(`${p.who}: ${p.quote}`);
    }
    function overview(instant = false) {
      state.focus = null;
      root.classList.remove('is-focus', 'voice-in');
      delete root.dataset.focus;
      KEYS.forEach((k) => whoBtns[k].setAttribute('aria-pressed', 'false'));
      titleA.textContent = 'Wessen';
      titleB.textContent = 'Blick?';
      stage.overview(instant);
    }

    KEYS.forEach((k) => whoBtns[k].addEventListener('click', () => select(k)));
    SLOTS.forEach((s) => slotBtns[s].addEventListener('click', () => cycle(s)));
    $('.s04-back').addEventListener('click', () => {
      const k = state.focus;
      overview();
      if (k) whoBtns[k].focus({ preventScroll: true });
    });

    // ---------- Wiederherstellen (z. B. nach Neuladen) ----------
    function restore() {
      const saved = ctx.store.get('hmw', null);
      if (!saved) return;
      const opt = (s) => [null, ...KEYS.map((k) => PEOPLE[k][s])];
      for (const kern of opt('kern').slice(1))
        for (const mit of opt('mit'))
          for (const rahmen of opt('rahmen')) {
            if (compose({ kern, mit, rahmen }) !== saved) continue;
            state.slots = { kern, mit, rahmen };
            const used = [kern, mit, rahmen].filter(Boolean);
            for (const k of KEYS) {
              const P = PEOPLE[k];
              if ([P.kern, P.mit, P.rahmen].some((v) => used.includes(v))) {
                state.lit.push(k);
                stage.setVisited(k, true);
                whoBtns[k].classList.add('is-heard');
              }
            }
            return;
          }
    }

    function reset() {
      state.focus = null;
      state.lit = [];
      state.slots = { mit: null, rahmen: null, kern: null };
      KEYS.forEach((k) => whoBtns[k].classList.remove('is-heard'));
      Object.values(slotBtns).forEach((b) => b.classList.remove('is-new'));
      root.classList.remove('has-question', 'has-lit', 'nudge');
      stage.reset();
      overview(true);
      renderHMW();
    }

    if (/[?&]s04debug/.test(location.search)) window.__s04 = { stage, select, overview, state, cycle };
    restore();
    renderHMW();
    overview(true);
    placeChips();

    return {
      enter() {
        if (root.classList.contains('is-flat') && !flatRaf) flatLoop();
      },
      leave() {
        cancelAnimationFrame(flatRaf);
        flatRaf = 0;
      },
      reset,
    };
  },
};
