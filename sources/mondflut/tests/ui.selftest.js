// Selbsttest für Eingabe und UI mit künstlichen Ereignissen: tests/ui.html?state=test

export async function run({ input, log, states, ui }) {
  const results = [];
  const check = (name, ok) => results.push({ name, ok: !!ok });
  const fx = document.getElementById('fx');
  const root = document.getElementById('ui');
  const q = (sel) => root.querySelector(sel);
  const all = (sel) => [...root.querySelectorAll(sel)];
  const byText = (text) => all('button').find((b) => b.textContent.includes(text));

  const pointer = (type, opts, el = fx) => el.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 300, ...opts,
  }));
  const key = (type, code, opts = {}, el = document.body) => el.dispatchEvent(new KeyboardEvent(type, {
    bubbles: true, cancelable: true, code, key: code === 'Space' ? ' ' : code, ...opts,
  }));
  const cmds = () => log.filter((l) => l.startsWith('cmd:'));

  // Maus
  input.reset();
  pointer('pointerdown', { buttons: 1, button: 0 });
  check('Maus links = primär', input.primary && !input.secondary);
  check('Maus: Position ohne Versatz', input.px === 200 && input.py === 300 && input.seen);
  pointer('pointermove', { buttons: 3, clientX: 220 });
  check('Maus beide Tasten', input.primary && input.secondary && input.px === 220);
  pointer('pointerup', { buttons: 0 });
  check('Maus los', !input.primary && !input.secondary);
  pointer('pointerdown', { buttons: 2, button: 2 });
  check('Maus rechts = Gegenaktion', input.secondary && !input.primary);
  pointer('pointerup', { buttons: 0 });
  const menuEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  fx.dispatchEvent(menuEvent);
  check('Kontextmenü unterdrückt', menuEvent.defaultPrevented);

  // Touch
  const touch = (type, id, x = 200, y = 300) => pointer(type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y, buttons: 1 });
  touch('pointerdown', 11);
  check('Finger 1 = primär', input.primary && !input.secondary);
  check('Mond schwebt über dem Finger', input.py < 300 - 40 && input.px === 200);
  touch('pointerdown', 12, 50, 500);
  check('Finger 2 = Gegenaktion', input.secondary && !input.primary);
  check('Finger 2 bewegt den Mond nicht', input.px === 200);
  touch('pointerup', 12);
  check('Finger 2 los: wieder primär', input.primary && !input.secondary);
  input.invert = true;
  check('Umkehren tauscht Finger 1', input.secondary && !input.primary);
  input.invert = false;
  touch('pointermove', 11, 100, innerHeight - 2);
  check('Unterer Rand erreichbar', input.py > innerHeight - 8);
  touch('pointerup', 11);
  check('Alle Finger los', !input.primary && !input.secondary);
  touch('pointerdown', 13);
  touch('pointercancel', 13);
  check('pointercancel löst', !input.primary);

  // Tastatur
  key('keydown', 'Space');
  check('Leertaste = primär', input.primary);
  key('keyup', 'Space');
  for (const code of ['KeyX', 'ShiftLeft']) {
    key('keydown', code);
    check(`${code} = Gegenaktion`, input.secondary);
    key('keyup', code);
    check(`${code} los`, !input.secondary);
  }
  log.length = 0;
  for (const code of ['Digit1', 'Digit2', 'Digit3', 'Escape', 'KeyP', 'KeyR', 'KeyM']) key('keydown', code);
  check('Kommandos', cmds().join() === 'cmd:tool:tide,cmd:tool:cloud,cmd:tool:frost,cmd:pause,cmd:pause,cmd:restart,cmd:mute');
  log.length = 0;
  key('keydown', 'KeyR', { metaKey: true });
  key('keydown', 'KeyR', { ctrlKey: true });
  key('keydown', 'KeyP', { repeat: true });
  check('Browserkürzel und Tastenwiederholung ignoriert', cmds().length === 0);
  key('keydown', 'Space');
  window.dispatchEvent(new Event('blur'));
  check('Fensterwechsel löst alle Tasten', !input.primary);

  // Mausrad: eine Geste = ein Wechsel
  log.length = 0;
  for (let i = 0; i < 6; i++) fx.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 30 }));
  check('Rad: genau ein Werkzeugwechsel je Geste', cmds().join() === 'cmd:next-tool');

  // Titel und Auswahl
  localStorage.removeItem('mondflut.openAll');
  log.length = 0;
  states.title();
  check('Titel: kein HUD', q('.mf-hud').hidden);
  check('Titel: Hintergrund bleibt bespielbar', getComputedStyle(q('.mf-title')).pointerEvents === 'none');
  byText('Spielen').click();
  check('Spielen ruft onPlay', log[0] === 'play');
  const worlds = all('.mf-world');
  check('Acht Welten', worlds.length === 8);
  check('Freischaltung der Reihe nach', worlds.filter((w) => w.getAttribute('aria-disabled') === 'false').length === 3);
  log.length = 0;
  worlds[5].click();
  check('Verschlossene Welt startet nicht', log.length === 0);
  q('.mf-switch').click();
  check('Alle Welten öffnen', all('.mf-world[aria-disabled="true"]').length === 0);
  worlds[5].click();
  check('Danach startbar', log[0] === 'level:5');

  // Intro und HUD
  log.length = 0;
  const go = byText('Los');
  check('Intro hat Startknopf', go);
  check('Intro hat Rückweg', q('.mf-intro [aria-label="Zurück zu den Welten"]'));
  go.click();
  go.click();
  check('Start blendet Intro aus und HUD ein', !q('.mf-screen') && !q('.mf-hud').hidden);
  ui.updateHUD({ goals: [{ key: 'a', label: 'A', done: true, progress: 1, detail: '' }, { key: 'b', label: 'B', done: false, progress: 0.5, detail: '1/2' }], time: 65, par: 60, shards: { found: 1, total: 3 }, tool: 'cloud', moon: { cloud: 700, cloudMax: 1400, frost: 0.1, action: 1 } });
  check('Zielzähler', q('.mf-count').textContent === '1/2');
  check('Zeit über Richtzeit', q('.mf-time').textContent === '1:05' && q('.mf-clock').classList.contains('mf-over'));
  check('Splitter', all('.mf-shards .mf-shard').length === 3 && all('.mf-shards .mf-shard.on').length === 1);
  check('Wolke 50 %, Frost knapp', q('.mf-tool-cloud .mf-value').textContent === '50 %' && q('.mf-tool-frost').classList.contains('mf-low'));
  check('Aktives Werkzeug markiert', q('.mf-tool-cloud').getAttribute('aria-pressed') === 'true');
  log.length = 0;
  q('.mf-tool-frost').click();
  check('Werkzeugknopf ruft onTool', log[0] === 'tool:frost');
  q('.mf-swap').click();
  check('Umkehr-Knopf ruft onInvert', log.includes('invert:true') && input.invert === true);
  q('.mf-swap').click();

  // Pause, Sieg, Niederlage
  log.length = 0;
  states.pause();
  check('Pause: HUD inaktiv', q('.mf-hud').inert === true);
  byText('Weiter').click();
  check('Weiter ruft onResume', log.at(-1) === 'resume' && !q('.mf-screen') && !q('.mf-hud').inert);
  states.win();
  check('Sieg: zwei Sterne', all('.mf-win-stars .mf-star.on').length === 2);
  byText('Nächste Welt').click();
  check('onNext', log.includes('next'));
  states.lose();
  check('Niederlage zeigt Grund', q('.mf-reason').textContent.includes('niedergebrannt'));
  byText('Noch einmal').click();
  check('onRestart', log.includes('restart'));
  ui.setMuted(true);
  check('setMuted', q('.mf-mute').getAttribute('aria-label').startsWith('Ton einschalten'));
  ui.setMuted(false);
  ui.toast('eins');
  ui.toast('zwei');
  ui.toast('drei');
  check('Höchstens zwei Meldungen', all('.mf-toast').length === 2);
  localStorage.removeItem('mondflut.openAll');

  const failed = results.filter((r) => !r.ok);
  const report = `${results.length - failed.length}/${results.length} bestanden${failed.map((f) => `\nFEHLER: ${f.name}`).join('')}`;
  console.log(`[ui-selftest] ${report}`);
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = report;
  pre.style.cssText = 'position:fixed;z-index:9;left:12px;top:12px;margin:0;padding:12px;background:#000d;color:#bfffe0;font:13px/1.5 monospace;white-space:pre-wrap';
  document.body.append(pre);
  return results;
}
