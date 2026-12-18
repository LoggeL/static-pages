// S09 · „Und bei Ihnen?“ – Transfer auf das RENOLIT-Kompetenzmodell (Kursfolie 49/51).
// Fakt: die zehn Bausteine. Modell: UNSERE Zuordnung, sichtbar als zwei Lichtquellen
// (◐ Design Thinking · gemeinsam gestalten / ↗ Innovation · wagen & verankern). Die Jury darf eigene Bausteine anleuchten.
import './s09.css';
import { BLOCKS, BY_KEY, GRID_WIDE, GRID_TALL, COMP, OURS, ACTS, compOf, OPEN } from './s09-data.js';
import { createScene } from './s09-scene.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export default {
  id: 's09',
  title: 'Und bei Ihnen?',
  kind: ['fakt', 'modell'],
  notes: {
    time: 'kurz ca. 2 Min. (je eine Verbindung pro Lampe) · normal 3–4 Min. · mit Jury-Gespräch bis 6 Min. · anpassbar',
    goal:
      'Die Jury sieht ihr eigenes Kompetenzmodell im Licht der beiden Future Skills: Wir verbinden ◐ Design-Thinking-Kompetenz (gemeinsam gestalten) und ↗ Innovationskompetenz (wagen & verankern) über konkrete Handlungen aus dem Museumsfall mit Bausteinen – als unsere eigene Zuordnung – und die Jury ordnet selbst weiter zu.',
    steps: [
      'Ankommen lassen: Die Wand zeigt die zehn Bausteine wie auf Kursfolie 49 (auch 51), noch ohne unser Licht. Sagen: Das ist der Fakt – nur die Bausteine, ohne Verbindungen.',
      'Rolle „Moderieren“ klickt „◐ Design Thinking“: drei weiche, gelbe Kegel schwenken auf Kundenorientierung, Kommunikatives Verhalten, Motivation & Entwicklung. Links erscheint automatisch die erste Handlung.',
      'Weitere beleuchtete Bausteine anklicken → links steht die Handlung aus dem Fall (z. B. „Die Aufsicht erzählen lassen.“). Ein, zwei Beispiele reichen; Kürzungspfad: nur eins.',
      '„↗ Innovation“ klicken: vier schmalere, elfenbeinfarbene Kegel auf Veränderungsbereitschaft, Ergebnisorientierung, Verantwortungsbewusstsein, Führungskompetenz. Wieder 1–2 Bausteine anklicken.',
      'Klick auf das Medaillon in der Mitte schaltet beide Lampen zusammen an bzw. aus (Gesamtbild: die Kegel kreuzen sich).',
      'Jury fragen und einen dunklen Baustein anklicken (Digitale Fähigkeiten, Fachwissen oder Selbstmanagement): Ein drittes Licht „aus dem Publikum“ trifft ihn. Die Jury entscheidet per Zuruf oder Handzeichen ◐ oder ↗ – Moderation klickt die Wahl im Objektschild links.',
      'Optional: auch einen unserer Bausteine zur Diskussion stellen („Würden Sie den anders beleuchten?“). Zuordnungen sind Thesen, keine Wahrheit.',
      'Wenn die Technik streikt: Wand ohne Interaktion erklären, die drei Kernsätze aus „Sprechimpulse“ reichen.',
    ],
    say: [
      '„Das hier ist Ihr Kompetenzmodell – so wie es im Kickoff gezeigt wurde. Zehn Bausteine. Wir haben nichts dazugeschrieben und keine Linien gezogen.“',
      '„Jetzt schalten wir unsere zwei Lampen an. Wichtig: Das ist unsere eigene Zuordnung, nicht die von RENOLIT und nicht die der Kursfolie.“',
      '„Design Thinking heißt für uns: gemeinsam gestalten, mit allen Beteiligten. Bei Kundenorientierung war das im Museum ganz konkret: die Schülerin fragen statt raten.“',
      '„Innovationskompetenz heißt für uns: wagen und verankern. Veränderungsbereitschaft war bei uns: den ersten Test bewusst scheitern lassen – und weitermachen.“',
      '„Wo sehen Sie das in Ihrem Team? Wer ist bei Ihnen ‚die Aufsicht‘ – die Person, die alles weiß, die aber keiner fragt?“',
      '„Drei Bausteine sind noch dunkel: Digitale Fähigkeiten, Fachwissen, Selbstmanagement. Welche Lampe würden Sie da draufhalten – und warum?“',
    ],
    resolve:
      '<b>Fakt (Kursfolie 49/51):</b> die zehn Bausteine im Wortlaut und ihre Anordnung um „RENOLIT Competency Model“. Folie 51 stellt die Future-Skills-Profile 01–18 (u. a. 10 und 11) und das Modell nur nebeneinander – <b>ohne Verbindungslinien</b>. Dass „Führungskompetenz“ auf Folie 49 farblich abgesetzt ist, wird dort nicht erklärt; wir leiten daraus nichts ab. '
      + '<b>Didaktisches Modell / eigene Zuordnung:</b> welche Lampe auf welchen Baustein fällt. Begründung über die Profile: ◐ Profil 10 = mit allen Beteiligten ergebnisoffen Problem und Lösung gestalten, Bezugskompetenz u. a. Perspektivwechsel → Kundenorientierung (Betroffene einbeziehen), Kommunikatives Verhalten (zuhören, Perspektiven einholen), Motivation & Entwicklung (gemeinsam weiterentwickeln; das iterative Nachbessern selbst stammt aus dem HPI-Prozess, nicht aus Profil 10). ↗ Profil 11 = Experimentierbereitschaft, Fehlertoleranz („Fail Forward“), Innovation in der Organisation fördern → Veränderungsbereitschaft (Experiment wagen, Fehlschlag zulassen), Ergebnisorientierung (Prüfkriterium vor dem Test), Verantwortungsbewusstsein (jemand trägt den Pilot), Führungskompetenz (Freigabe, Rückendeckung). Die Merkworte „gemeinsam gestalten“ und „wagen & verankern“ sind unsere Zuspitzung, keine Profilzitate. '
      + '<b>Erfundener Fall:</b> alle Handlungen (Schülerin, Aufsicht, Direktorin, Pilot). Keine Aussage darüber, wie RENOLIT das Modell intern nutzt oder bewertet.',
    handover:
      '„Zuordnen ist das eine. Ausprobieren ist das andere – jetzt geben wir die Lampe an Sie weiter.“ → Übergabe an die Person für die Transferübung.',
    sources: ['kickoff-49', 'kickoff-51', 'nextskills-10', 'nextskills-11', 'hpi-dt'],
  },

  build(ctx) {
    const el = ctx.el;
    const gl = ctx.gl;
    const reduced = !!ctx.reducedMotion;

    const plaqueBtn = (b) => {
      const [c, r] = GRID_WIDE[b.key];
      const [tc, tr] = GRID_TALL[b.key];
      return `<button type="button" class="s09-plq" data-key="${b.key}" style="--c:${c + 1};--r:${r + 1};--tc:${tc + 1};--tr:${tr + 1}" aria-label="${esc(b.name)}">
        <span class="s09-plq__t">${b.lines.map(esc).join('<br>')}</span><i class="s09-plq__b" aria-hidden="true"></i></button>`;
    };

    el.innerHTML = `
      <div class="s09" data-lamps="">
        <div class="s09-stage ${gl ? 'gl-host' : 's09-stage--flat'}" aria-hidden="true"></div>
        <svg class="s09-beams" aria-hidden="true"><defs>
          <linearGradient id="s09g-dt" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe15a" stop-opacity="0"/><stop offset=".25" stop-color="#ffe15a" stop-opacity=".22"/><stop offset="1" stop-color="#ffe15a" stop-opacity=".07"/></linearGradient>
          <linearGradient id="s09g-inno" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff1d6" stop-opacity="0"/><stop offset=".25" stop-color="#fff1d6" stop-opacity=".22"/><stop offset="1" stop-color="#fff1d6" stop-opacity=".07"/></linearGradient>
          <linearGradient id="s09g-jury" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f4efe6" stop-opacity="0"/><stop offset=".3" stop-color="#f4efe6" stop-opacity=".18"/><stop offset="1" stop-color="#f4efe6" stop-opacity=".06"/></linearGradient>
        </defs><g class="s09-beams__g"></g></svg>
        <div class="s09-wall ${gl ? 'is-overlay' : 'is-grid'}" data-nonav role="group" aria-label="RENOLIT-Kompetenzmodell, zehn Bausteine">
          ${BLOCKS.map(plaqueBtn).join('')}
          <button type="button" class="s09-med" data-key="med" aria-label="RENOLIT Competency Model – beide Lampen einschalten">
            <span class="s09-med__t"><b>RENOLIT</b><i>Competency Model</i></span></button>
        </div>
        <p class="s09-src label" data-nonav>Bausteine: Kursfolie 49/51</p>

        <header class="s09-head">
          <p class="label s09-kicker">Transfer · Ihr Kompetenzmodell</p>
          <h2 class="q s09-q">Und bei <em>Ihnen?</em></h2>
        </header>

        <div class="s09-side">
          <div class="s09-card" aria-live="polite"></div>
          <div class="s09-lamps interactive" role="group" aria-label="Lichtquellen: eigene Zuordnung">
            <button type="button" class="s09-lamp" data-lamp="dt" aria-pressed="false">
              <span class="s09-lamp__sym" aria-hidden="true">◐</span>
              <span class="s09-lamp__txt"><b>Design Thinking</b><small>gemeinsam gestalten</small></span>
            </button>
            <button type="button" class="s09-lamp" data-lamp="inno" aria-pressed="false">
              <span class="s09-lamp__sym" aria-hidden="true">↗</span>
              <span class="s09-lamp__txt"><b>Innovation</b><small>wagen &amp; verankern</small></span>
            </button>
            <span class="s09-own">Eigene Zuordnung</span>
          </div>
        </div>
      </div>`;

    const root = el.querySelector('.s09');
    const stage = root.querySelector('.s09-stage');
    const wallEl = root.querySelector('.s09-wall');
    const card = root.querySelector('.s09-card');
    const srcEl = root.querySelector('.s09-src');
    const beamsG = root.querySelector('.s09-beams__g');
    const svg = root.querySelector('.s09-beams');
    const lampBtns = [...root.querySelectorAll('.s09-lamp')];
    const plqBtns = Object.fromEntries([...root.querySelectorAll('[data-key]')].map((b) => [b.dataset.key, b]));

    // ---------- Zustand ----------
    const fresh = () => ({ lamps: { dt: false, inno: false }, jury: {}, juryKey: null, sel: null });
    let S = fresh();
    const saved = ctx.store.get('mapping', null);
    if (saved && saved.lamps) {
      S.lamps = { dt: !!saved.lamps.dt, inno: !!saved.lamps.inno };
      S.jury = { ...(saved.jury || {}) };
      S.juryKey = saved.juryKey && BY_KEY[saved.juryKey] ? saved.juryKey : null;
      S.sel = saved.sel && (BY_KEY[saved.sel] || saved.sel === 'med') ? saved.sel : null;
    }

    const persist = () => {
      ctx.store.set('mapping', {
        ours: { dt: [...OURS.dt], inno: [...OURS.inno] },
        lamps: { ...S.lamps },
        jury: { ...S.jury },
        juryKey: S.juryKey,
        sel: S.sel,
      });
    };

    const litBy = (key) => {
      const c = compOf(key);
      if (c && S.lamps[c]) return c;
      if (S.juryKey === key) return 'jury';
      return null;
    };

    // ---------- 3D ----------
    let sc = null;
    let view = null;
    if (gl) {
      try {
        sc = createScene(ctx, { reduced });
        view = gl.view({
          host: stage,
          scene: sc.scene,
          camera: sc.camera,
          frame: (dt, t) => {
            sc.frame(dt, t);
            placeOverlays();
          },
          resize: (w, h) => sc.resize(w, h),
        });
        const redraw = () => sc && sc.redrawText();
        if (document.fonts) {
          Promise.all([
            document.fonts.load('400 100px "Instrument Serif"'),
            document.fonts.load('italic 400 100px "Instrument Serif"'),
            document.fonts.load('700 100px "Inter Tight Variable"'),
          ])
            .then(redraw)
            .catch(() => {});
          document.fonts.ready.then(redraw).catch(() => {});
        }
      } catch (e) {
        console.warn('S09: 3D nicht verfügbar, 2D-Ansicht', e);
        sc = null;
        stage.classList.remove('gl-host');
        stage.classList.add('s09-stage--flat');
        wallEl.classList.replace('is-overlay', 'is-grid');
      }
    }
    root.classList.toggle('is-flat', !sc);

    function placeOverlays() {
      if (!sc) return;
      const R = sc.rects();
      for (const k in plqBtns) {
        const r = R[k];
        if (!r) continue;
        const s = plqBtns[k].style;
        s.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`;
        s.width = `${r.w.toFixed(1)}px`;
        s.height = `${r.h.toFixed(1)}px`;
      }
      srcEl.style.transform = `translate(${R.caption.x.toFixed(1)}px, ${R.caption.y.toFixed(1)}px) translate(-50%, 0)`;
    }

    // ---------- 2D-Strahlen (ohne WebGL) ----------
    function drawFlatBeams() {
      if (sc) return;
      const box = root.getBoundingClientRect();
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      const tall = box.width < box.height;
      const wb = wallEl.getBoundingClientRect();
      const src = {
        dt: { x: wb.left - box.left + wb.width * (tall ? 0.02 : 0.02), y: -20 },
        inno: { x: wb.right - box.left - wb.width * 0.02, y: -20 },
        jury: { x: box.width * 0.5, y: box.height + 20 },
      };
      const parts = [];
      BLOCKS.forEach((b) => {
        const by = litBy(b.key);
        if (!by) return;
        const r = plqBtns[b.key].getBoundingClientRect();
        const x0 = r.left - box.left;
        const y0 = r.top - box.top;
        const s = src[by];
        const cx = x0 + r.width / 2;
        const cy = y0 + r.height / 2;
        // Kegel: Spitze bei der Quelle, Basis als Ellipse um die Tafel
        const dx = cx - s.x;
        const dy = cy - s.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const rad = Math.max(r.width, r.height) * 0.62;
        const p1 = `${(cx + nx * rad).toFixed(1)},${(cy + ny * rad).toFixed(1)}`;
        const p2 = `${(cx - nx * rad).toFixed(1)},${(cy - ny * rad).toFixed(1)}`;
        const choice = by === 'jury' ? S.jury[b.key] || 'jury' : by;
        parts.push(
          `<linearGradient id="s09l-${b.key}" href="#s09g-${choice}" x1="${s.x}" y1="${s.y}" x2="${cx}" y2="${cy}"/>` +
            `<polygon class="s09-beam s09-beam--${choice}" points="${s.x.toFixed(1)},${s.y.toFixed(1)} ${p1} ${p2}" fill="url(#s09l-${b.key})"/>` +
            `<ellipse class="s09-pool s09-pool--${choice}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(r.width * 0.66).toFixed(1)}" ry="${(r.height * 0.95).toFixed(1)}"/>`
        );
      });
      beamsG.innerHTML = parts.join('');
    }
    let ro = null;
    if (!sc) {
      ro = new ResizeObserver(() => drawFlatBeams());
      ro.observe(root);
    }

    // ---------- Karte (Objektschild) ----------
    function renderCard() {
      const k = S.sel;
      card.classList.remove('is-jury', 'is-ours', 'is-hint');
      if (k && k !== 'med' && BY_KEY[k]) {
        const by = litBy(k);
        if (by && by !== 'jury') {
          const C = COMP[by];
          card.classList.add('is-ours');
          card.innerHTML = `
            <p class="s09-card__who"><span class="${C.cls}">${esc(C.verb)}</span></p>
            <p class="s09-card__name">${esc(BY_KEY[k].name)}</p>
            <p class="s09-card__act">„${esc(ACTS[k])}“</p>`;
          return;
        }
        if (by === 'jury') {
          const ch = S.jury[k];
          card.classList.add('is-jury');
          card.innerHTML = `
            <p class="s09-card__name">${esc(BY_KEY[k].name)}</p>
            <p class="s09-card__act">${ch ? 'Ihre Zuordnung.' : 'Ihr Licht?'}</p>
            <div class="s09-card__pick interactive" role="group" aria-label="Ihre Zuordnung">
              ${['dt', 'inno']
                .map(
                  (c) =>
                    `<button type="button" class="s09-chip" data-jury="${c}" aria-pressed="${ch === c}"><span aria-hidden="true">${COMP[c].sym}</span> ${esc(COMP[c].verb)}</button>`
                )
                .join('')}
            </div>`;
          return;
        }
      }
      card.classList.add('is-hint');
      const any = S.lamps.dt || S.lamps.inno;
      card.innerHTML = `<p class="hint">${any ? 'Beleuchteten Baustein anklicken' : 'Lampe einschalten'}</p>`;
    }

    // ---------- Anwenden ----------
    function apply({ save = true } = {}) {
      root.dataset.lamps = ['dt', 'inno'].filter((c) => S.lamps[c]).join(' ');
      lampBtns.forEach((b) => b.setAttribute('aria-pressed', String(!!S.lamps[b.dataset.lamp])));
      BLOCKS.forEach((b) => {
        const btn = plqBtns[b.key];
        const by = litBy(b.key);
        btn.dataset.lit = by ? (by === 'jury' ? S.jury[b.key] || 'jury' : by) : '';
        btn.classList.toggle('is-sel', S.sel === b.key);
        btn.setAttribute('aria-pressed', String(S.sel === b.key));
        const tail = by && by !== 'jury' ? ` – beleuchtet: ${COMP[by].full}` : by === 'jury' ? ' – Ihr Licht' : '';
        btn.setAttribute('aria-label', `${b.name}${tail}`);
      });
      if (sc) sc.setState({ lamps: { ...S.lamps }, jury: { ...S.jury }, juryKey: S.juryKey, sel: S.sel });
      renderCard();
      drawFlatBeams();
      if (save) persist();
    }

    function toggleLamp(c) {
      S.lamps[c] = !S.lamps[c];
      if (!S.lamps[c] && S.sel && compOf(S.sel) === c) S.sel = null;
      if (S.lamps[c]) {
        // Erste Verbindung direkt zeigen: sofort konkret
        if (!S.sel || !litBy(S.sel)) S.sel = OURS[c][0];
        ctx.announce(`${COMP[c].full} beleuchtet: ${OURS[c].map((k) => BY_KEY[k].name).join(', ')}`);
      }
      apply();
    }

    function clickPlaque(k) {
      if (k === 'med') {
        const both = S.lamps.dt && S.lamps.inno;
        S.lamps.dt = S.lamps.inno = !both;
        if (both) S.sel = null;
        else if (!S.sel || !litBy(S.sel)) S.sel = OURS.dt[0];
        apply();
        return;
      }
      const c = compOf(k);
      if (c) {
        if (!S.lamps[c]) S.lamps[c] = true; // Baustein zeigt, welches Licht ihn trifft
        S.sel = S.sel === k && litBy(k) ? null : k;
        if (S.sel) ctx.announce(`${BY_KEY[k].name}: ${ACTS[k]}`);
      } else {
        // dunkler Baustein → Licht der Jury
        if (S.juryKey === k && S.sel === k) {
          S.sel = null;
        } else {
          S.juryKey = k;
          S.sel = k;
          ctx.announce(`${BY_KEY[k].name}: Ihr Licht. Welche Lampe passt – gemeinsam gestalten oder wagen und verankern?`);
        }
      }
      apply();
    }

    lampBtns.forEach((b) => b.addEventListener('click', () => toggleLamp(b.dataset.lamp)));
    Object.entries(plqBtns).forEach(([k, b]) => {
      b.addEventListener('click', () => clickPlaque(k));
      b.addEventListener('pointerenter', () => sc && sc.setHover(k));
      b.addEventListener('pointerleave', () => sc && sc.setHover(null));
      b.addEventListener('focus', () => sc && sc.setHover(k));
      b.addEventListener('blur', () => sc && sc.setHover(null));
    });
    card.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jury]');
      if (!btn || !S.juryKey) return;
      const c = btn.dataset.jury;
      S.jury[S.juryKey] = S.jury[S.juryKey] === c ? undefined : c;
      if (!S.jury[S.juryKey]) delete S.jury[S.juryKey];
      ctx.announce(S.jury[S.juryKey] ? `Ihre Zuordnung: ${COMP[c].full}` : 'Zuordnung offen');
      apply();
    });
    const onMove = (e) => {
      if (!sc || reduced) return;
      const r = root.getBoundingClientRect();
      sc.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    };
    root.addEventListener('pointermove', onMove, { passive: true });

    apply({ save: false });

    return {
      enter() {
        apply({ save: false });
        view?.invalidate?.();
      },
      leave() {
        sc?.setHover(null);
      },
      reset() {
        S = fresh();
        apply({ save: false });
      },
      // für Tests
      _state: () => S,
      _open: OPEN,
    };
  },
};
