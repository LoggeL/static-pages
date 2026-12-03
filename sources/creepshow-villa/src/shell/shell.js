CS.station('prolog', {
  init(ctx) {
    const sprueche = [
      'Herzlich willkommen, verehrte Herr- und Frauschaften!',
      'Mein Name ist Drusilla Amalia zu Eberbach und Falkenstein.',
      'Ich bin schon vor 157 Jahren gestorben. Aber bei uns geht man nie so ganz.',
      'So wie ich meine Familie kenne, wird das eine wahre Creepshow!',
      'Worauf wartest du? Die Tür beißt nicht. Meistens.'
    ];
    let i = 0;
    ctx.z = { sprueche, weiter: () => ctx.say('drusilla', sprueche[i++ % sprueche.length], { art: 'geist' }) };
    const d = ctx.el('drusilla');
    d.dataset.label = 'Drusilla ansprechen';
    ctx.klick(d, () => { ctx.ton('kichern'); ctx.z.weiter(); });
  },
  enter(ctx) {
    // Auf dem Handy ist nur die Bildmitte sichtbar: Drusilla rückt heran.
    const schmal = ctx.stage.clientWidth / ctx.stage.clientHeight < 1.1;
    ctx.bewege('drusilla', schmal ? { x: 925, y: 950, s: 0.7 } : { x: 1140, y: 940, s: 0.82 });
    ctx.neu();
    const rede = () => ctx.z.weiter().then(() => ctx.later(2600, rede));
    ctx.later(2600, rede);
    const gewitter = () => ctx.later(7000 + Math.random() * 9000, () => { ctx.fx.blitz('#cfd6ff'); ctx.ton('donner'); gewitter(); });
    gewitter();
  },
  leave(ctx) { ctx.neu(); }
});

CS.station('haus', {});

CS.station('pause', {
  init(ctx) {
    let kaese = false;
    ctx.klick('gong', () => {
      ctx.neu();
      [0, 900, 1800].forEach((t, n) => ctx.later(t, () => { ctx.ton('gong'); ctx.fx.beben(5, 300); ctx.fx.wort(800, 640, ['GONG', 'GONG!', 'GONG!!'][n], { groesse: 58 + n * 12, ms: 850 }); }));
      ctx.later(2800, () => { ctx.status('Bitte die Plätze einnehmen.'); ctx.say('drusilla', 'Der zweite Akt beginnt. Wer noch lebt, nimmt bitte Platz.', { art: 'geist' }); });
    });
    ctx.klick('mhm', () => { ctx.neu(); ctx.ton('mhm'); ctx.arm('jacques', 'r', 40); ctx.say('jacques', 'Mhm.'); ctx.later(1600, () => ctx.arm('jacques', 'r', 0)); });
    const emil = ctx.el('emil');
    emil.dataset.label = 'Emil beim Naschen erwischen';
    ctx.klick(emil, () => {
      ctx.neu(); kaese = !kaese;
      if (kaese) {
        ctx.geh(emil, { x: 1010 }, 1100).then(() => { ctx.halt(emil, 'r', 'kaese'); ctx.arm(emil, 'r', 40); ctx.mood(emil, 'froh'); ctx.ton('plopp'); ctx.say(emil, 'Käse!'); });
      } else {
        ctx.halt(emil, 'r', ''); ctx.arm(emil, 'r', 0); ctx.geh(emil, { x: 1262 }, 800); ctx.say(emil, 'Ich habe gar nichts genommen.');
      }
    });
  },
  enter(ctx) { ctx.bewege('emil', { x: 1262, s: 0.86 }, 1800); ctx.status('Tipp: Wer schleicht da ans Buffet?'); },
  demo(ctx) { ctx.say('jacques', 'Mhm.', { bleibt: true }); }
});

CS.station('schluss', {
  init(ctx) {
    const alle = () => ctx.$$('.fig').filter(g => g.dataset.figur !== 'kuschel' && g.dataset.figur !== 'drusilla');
    const verbeugen = () => {
      ctx.neu();
      ctx.ton('applaus');
      alle().forEach((g, i) => {
        ctx.later(i * 45, () => { g.classList.add('verbeugt'); ctx.arm(g, 'l', 18); ctx.arm(g, 'r', 18); });
        ctx.later(1300 + i * 45, () => { g.classList.remove('verbeugt'); ctx.arm(g, 'l', 150); ctx.arm(g, 'r', 150); });
        ctx.later(3600, () => { ctx.arm(g, 'l', 0); ctx.arm(g, 'r', 0); });
      });
      ctx.later(900, () => ctx.fx.konfetti(500, 160));
      ctx.later(1500, () => { ctx.fx.konfetti(1100, 160); ctx.ton('fanfare'); });
      ctx.later(2600, () => ctx.say('drusilla', 'Danke, danke. Es gibt noch einen Geburtstag zu feiern.', { art: 'geist' }));
    };
    ctx.klick('applaus', verbeugen);
    ctx.klick('rosen', () => {
      ctx.ton('whoosh');
      ctx.fx.steigen(800, 930, { n: 26, farbe: '#ff5a86', r: 18, breite: 460, dauer: 2600, zeichen: '❀' });
    });
    ctx.z = { verbeugen };
  },
  demo(ctx) { ctx.z.verbeugen(); }
});
