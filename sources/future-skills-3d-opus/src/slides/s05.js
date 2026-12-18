// S05 · Sechs Räume, kein gerader Weg – der HPI-Design-Thinking-Prozess als begehbarer Rundgang.
import './s05.css';
import { PHASES, LAST, PROTO, PROTO_DEFAULT, HMW_DEFAULT, readHmw, readProto } from './s05-data.js';
import { createScene } from './s05-scene.js';
import { createPlan } from './s05-plan.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export default {
  id: 's05',
  title: 'Sechs Räume, kein gerader Weg',
  kind: ['modell'],
  notes: {
    time: 'ca. 3 Min. · Kurzfassung 90 Sek.: Räume 1–5 zügig durchklicken, bei „Testen“ stehen bleiben und einen Rücksprung zeigen',
    goal: 'Die Jury geht den Design-Thinking-Prozess des HPI einmal als Rundgang durch unseren Museumsfall ab – und erlebt, dass der Rücksprung nach dem Testen kein Scheitern ist, sondern der Normalfall.',
    steps: [
      'Start in Raum 01 „Verstehen“. Person A klickt die Räume der Reihe nach an – links im Raumplan oder direkt in der Szene. Kamera und Lichtkegel fahren mit; über dem Raum steht, was im Museumsfall dort passiert.',
      '02 „Beobachten“: Die Fußspuren leuchten nur im Lichtkegel auf, in der Ecke steht die Büste der Aufsicht – Rückbezug auf die Spurensuche (Folie 3).',
      '03 „Sichtweise definieren“: Hier steht die Wie-könnten-wir-Frage, die die Jury auf Folie 4 gebaut hat. Fehlt sie, steht eine Annahme da („angenommen · ändern“ springt zu Folie 4).',
      '04/05 „Ideen finden“, „Prototypen entwickeln“: Ideenwand und Werktisch – Vorgriff auf Folie 6. Ist dort schon ein Prototyp gewählt, liegt genau dieser auf dem Tisch und in der Test-Vitrine.',
      '06 „Testen“: Die Räume 01–05 pulsieren, über „Testen“ steht „Zurück zu …?“. Jury per Handzeichen fragen, wohin es zurückgeht; dann den Raum anklicken (beim Überfahren zeigt eine gestrichelte Linie den Weg). Ein leuchtender Bogen springt zurück, links erscheint „Runde 2“.',
      'Gern einen zweiten Rücksprung zeigen: Alte Bögen bleiben sichtbar – Iteration sammelt sich sichtbar an. Danach vorwärts weiterklicken bis „Testen“.',
      'Tastatur: Tab erreicht die Raum-Knöpfe, Enter wählt. Pfeiltasten und Leertaste bleiben Folien-Navigation.',
    ],
    say: [
      '„Design Thinking klingt nach Methode. An der HPI d-school ist es ein Prozess mit sechs Phasen – wir gehen ihn einmal ab, mit unserem Museum.“',
      '„Verstehen: Worum geht es eigentlich? Nicht ‚mehr Schilder‘, sondern: Warum rasen die Klassen durch?“',
      '„Beobachten: Hier waren wir schon – im Dunkeln, mit der Taschenlampe. Und die Aufsicht stand die ganze Zeit da.“',
      '„Sichtweise definieren: Aus vielen Beobachtungen wird eine Frage, die wir gemeinsam gebaut haben – Wie könnten wir …?“',
      '„Ideen finden, Prototypen entwickeln: viele Ideen, eine davon schnell und grob gebaut. Pappe statt Perfektion.“',
      '„Und jetzt Testen. Stellen Sie sich vor: Der Test hakt. Wohin gehen wir zurück? – Handzeichen!“',
      '„Sehen Sie den Bogen? Das ist kein Umweg und kein Scheitern. Laut HPI wird der Prototyp umso genauer, je öfter man Phasen erneut durchläuft – und nach jedem Test entscheidet das Team neu.“',
      '„Der Prozess ist nur ein Teil. Im Mittelpunkt steht beim HPI das Team – vielfältig, nicht das einzelne Genie –, dazu Mindset und Raum: offen bleiben, aus Fehlern lernen.“',
    ],
    resolve:
      '<b>Fakt (HPI School of Design Thinking, sinngemäß):</b> Im Mittelpunkt steht das Team – vielfältig und interdisziplinär, nicht das Einzelgenie –, dazu drei Elemente: Mindset, Prozess und Raum. Der Prozess hat sechs Phasen: Verstehen, Beobachten, Sichtweise definieren, Ideen finden, Prototypen entwickeln, Testen. Sie werden „iterativ (wiederholend)“ durchlaufen; je nach Projekt variiert der Fokus der Wiederholungen. Nach jedem Test wägt das Team ab, ob eine weitere Schleife nötig ist; je öfter Phasen erneut durchlaufen werden, desto genauer und funktionaler wird der Prototyp. Getestet wird mit potenziellen Nutzer:innen, Expert:innen und Partner:innen, abgeglichen mit der Sichtweise. Das HPI spricht von einer offenen Fehlerkultur; am Ende steht ein realistischer Prototyp, kein fertiges Produkt. ' +
      '<b>Lesart der HPI-Prozessgrafik:</b> Sie zeigt viele Rückwärtsbögen – etwa von Testen zurück zu Prototypen, Ideen und Sichtweise, von Sichtweise zurück zu Beobachten und Verstehen. Deshalb sind in der Folie Rücksprünge aus jedem Raum möglich. ' +
      '<b>Hinweis:</b> Beim HPI steht die „How-Might-We“-Frage schon am Anfang (Design Challenge in „Verstehen“); in unserem Fall schärfen wir sie in „Sichtweise definieren“ nach – darauf hinweisen, falls jemand fragt. ' +
      '<b>Didaktisches Modell:</b> die Räume als Rundgang, die Bögen, das freie Wählen des Rücksprungziels. <b>Erfundener Fall:</b> alle Museumsinhalte. ' +
      '<b>Bezug Profil 10 (NextSkills, sinngemäß):</b> Design-Thinking-Kompetenz heißt, mit konkreten Methoden ergebnisoffen kreative Entwicklungsprozesse durchzuführen und alle Stakeholder in ein gemeinsames Problem- und Lösungsdesign einzubeziehen (Merkwort: gemeinsam gestalten). Bezugskompetenzen u. a. Flexibilität und Offenheit, Perspektivwechsel, Interdisziplinarität.',
    handover: '„Genug Rundgang – jetzt wird gebaut. Welche Idee kommt auf den Werktisch?“ → Übergabe an Person B (Folie 6, Prototyp wählen).',
    sources: ['hpi-dt', 'nextskills-10'],
  },

  build(ctx) {
    const RM = ctx.reducedMotion;
    ctx.el.innerHTML = `
      <div class="s05">
        <div class="s05__stage ${ctx.gl ? 'gl-host' : 's05__plan interactive'}" data-nonav></div>
        <div class="s05__scrim" aria-hidden="true"></div>
        <div class="s05__col">
          <header class="s05__head">
            <h2 class="q">Sechs Räume, <em>kein gerader Weg</em></h2>
          </header>
          <div class="s05__low">
            <div class="s05__cap" data-n="01">
              <p class="s05__capt"></p>
              <p class="s05__caps"></p>
            </div>
            <nav class="s05__rail" aria-label="Phasen des Design-Thinking-Prozesses nach HPI">
              <ol>
                ${PHASES.map(
                  (p, i) => `<li><button type="button" class="s05__st" data-i="${i}" data-n="${String(i + 1).padStart(2, '0')}"><span class="s05__nm">${p.name}</span></button></li>`,
                ).join('')}
              </ol>
              <div class="s05__foot"><span class="s05__loop chip" role="status" hidden></span><span class="s05__hint hint">Raum wählen</span></div>
            </nav>
          </div>
        </div>
      </div>`;

    const root = ctx.el.querySelector('.s05');
    const host = root.querySelector('.s05__stage');
    const capEl = root.querySelector('.s05__cap');
    const capT = root.querySelector('.s05__capt');
    const capS = root.querySelector('.s05__caps');
    const loopEl = root.querySelector('.s05__loop');
    const hintEl = root.querySelector('.s05__hint');
    const btns = [...root.querySelectorAll('.s05__st')];

    let cur = 0;
    let loops = 1;
    let visited = new Set([0]);
    let interacted = false;

    const proto = () => readProto(ctx.store.get('prototype'));
    const hmw = () => readHmw(ctx.store.get('hmw'));

    function caption(i) {
      switch (i) {
        case 0:
          return { t: 'Warum rasen die Klassen durch?' };
        case 1:
          return { t: 'Spuren im Dunkeln.' };
        case 2: {
          const q = hmw();
          return q ? { t: q } : { t: HMW_DEFAULT, assume: 's04' };
        }
        case 3:
          return { t: 'Viele Ideen, eine Wahl.' };
        case 4: {
          const k = proto();
          const name = PROTO[k || PROTO_DEFAULT];
          return { t: `${name}, grob gebaut.`, html: `<span class="s05__nw">${esc(name)}</span>, grob gebaut.`, assume: k ? null : 's06' };
        }
        default:
          return { t: 'Eine Klasse testet.', back: true };
      }
    }

    // ---------- Ansicht (3D oder Grundriss) ----------
    const onPick = (i) => select(i);
    let view;
    if (ctx.gl) {
      view = createScene(ctx, host, { onPick });
      ctx.gl.view({
        host,
        scene: view.scene,
        camera: view.camera,
        frame(dt, t) {
          view.frame(dt, t);
        },
        resize(w, h) {
          view.resize(w, h);
        },
      });
    } else {
      view = createPlan(ctx, host, { onPick });
    }
    view.setProto(proto() || PROTO_DEFAULT);

    function paint({ swap = true } = {}) {
      const c = caption(cur);
      capEl.dataset.n = String(cur + 1).padStart(2, '0');
      capEl.classList.toggle('is-back', !!c.back);
      capEl.classList.toggle('is-hmw', cur === 2);
      capEl.classList.toggle('is-long', c.t.split(' ').length > 7);
      if (c.html) capT.innerHTML = c.html;
      else capT.textContent = c.t;
      if (c.full && c.full !== c.t) capT.setAttribute('title', c.full);
      else capT.removeAttribute('title');
      if (c.back) capS.innerHTML = '<span class="s05__arrow" aria-hidden="true">↺</span> Zurück zu …?';
      else if (c.assume) capS.innerHTML = `<span class="assume">angenommen · <button type="button" data-goto="${c.assume}">ändern</button></span>`;
      else capS.textContent = '';
      capS.hidden = !capS.innerHTML;
      if (swap && !RM) {
        capEl.classList.remove('is-swap');
        void capEl.offsetWidth;
        capEl.classList.add('is-swap');
      }
      btns.forEach((b, i) => {
        const active = i === cur;
        const target = cur === LAST && i < LAST;
        b.classList.toggle('is-active', active);
        b.classList.toggle('is-visited', visited.has(i));
        b.classList.toggle('is-target', target);
        b.setAttribute('aria-current', active ? 'step' : 'false');
        b.setAttribute('aria-label', target ? `Zurück zu ${PHASES[i].name}` : `Raum ${i + 1}: ${PHASES[i].name}`);
      });
      loopEl.hidden = loops < 2;
      loopEl.dataset.n = String(loops);
      loopEl.setAttribute('aria-label', `Runde ${loops}`);
      hintEl.hidden = interacted;
      root.classList.toggle('is-testing', cur === LAST);
    }

    function select(i, { silent = false } = {}) {
      if (!silent) interacted = true;
      if (i === cur) {
        paint();
        return;
      }
      const from = cur;
      const back = i < cur;
      if (back) loops += 1;
      else for (let k = cur; k <= i; k++) visited.add(k);
      visited.add(i);
      cur = i;
      view.setVisited(visited);
      view.go(i, { from, back });
      view.setTargets(cur === LAST);
      ctx.store.set('phase', i);
      paint();
      const c = caption(i);
      ctx.announce(
        back
          ? `Rücksprung zu Raum ${i + 1}, ${PHASES[i].name}. Runde ${loops}. ${c.t}`
          : `Raum ${i + 1}, ${PHASES[i].name}: ${c.full || c.t}${c.back ? ' Zurück zu welcher Phase?' : ''}`,
      );
    }

    btns.forEach((b) => b.addEventListener('click', () => select(+b.dataset.i)));
    capS.addEventListener('click', (e) => {
      const g = e.target.closest('[data-goto]');
      if (g) ctx.goto(g.dataset.goto);
    });

    const offs = [
      ctx.store.on('hmw', () => cur === 2 && paint({ swap: false })),
      ctx.store.on('prototype', () => {
        view.setProto(proto() || PROTO_DEFAULT);
        if (cur === 4) paint({ swap: false });
      }),
    ];
    void offs;

    paint({ swap: false });

    return {
      enter() {
        // Werte anderer Folien frisch übernehmen
        view.setProto(proto() || PROTO_DEFAULT);
        view.enter();
        if (!ctx.store.has('phase')) ctx.store.set('phase', cur);
        paint({ swap: false });
        if (!RM) {
          root.classList.remove('is-in');
          void root.offsetWidth;
          root.classList.add('is-in');
        }
      },
      leave() {
        view.leave();
      },
      reset() {
        cur = 0;
        loops = 1;
        visited = new Set([0]);
        interacted = false;
        view.reset();
        view.setProto(proto() || PROTO_DEFAULT);
        ctx.store.set('phase', 0);
        paint({ swap: false });
      },
    };
  },
};
