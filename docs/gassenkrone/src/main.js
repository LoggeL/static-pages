'use strict';
let restoreData = null,
  skipClick = 0;
function act(action) {
  const [a, k] = action.split(':'),
    i = Number(k);
  $('#tip').hidden = true;
  if (a === 'battle') {
    battleAction(k);
    return;
  }
  advance();
  if (a !== 'audio') chime();
  switch (a) {
    case 'plot':
      plotsAct(k);
      break;
    case 'city':
      cityAct(k);
      break;
    case 'era':
      eraAct(k);
      break;
    case 'unit':
    case 'typeView':
    case 'eraView':
    case 'pose':
      selectUnit(a, k);
      break;
    case 'open':
      openPanel(k);
      break;
    case 'house':
      openPanel('house', k);
      break;
    case 'place':
      openPanel('place', i);
      break;
    case 'close':
      dismiss();
      break;
    case 'zoom':
      zoom = clamp(zoom + (k === 'in' ? 0.25 : -0.25), 1, 2);
      if (zoom < 1.01) {
        panX = panY = 0;
      }
      fitMap();
      return;
    case 'labels':
      s.labels = !s.labels;
      renderStage();
      break;
    case 'audio':
      s.sound = !s.sound;
      if (s.sound) chime('start');
      break;
    case 'motion':
      s.motion = !s.motion;
      break;
    case 'collect':
      if (s.chest !== dayKey()) {
        s.chest = dayKey();
        gain(treasure);
        addLog('Tagesschatz eingesammelt.');
        chime('reward');
        showResult(
          'Schatz geborgen',
          'Der Inhalt der Truhe liegt in deinem Lager.',
          treasure,
          'open:storage',
          'Zum Lager',
        );
      }
      break;
    case 'claim': {
      const q = activeQuests().find((q) => q.id === i);
      if (q && q.val === q.goal) {
        s.claimed.push(i);
        gain(q.reward);
        chime('reward');
        addLog('Auftrag erfüllt · ' + q.name);
        notify('Belohnung abgeholt · ' + q.name, 'chest');
      }
      break;
    }
    case 'build':
      if (!s.job && canUpgrade(k) && pay(costBuild(k))) {
        s.job = { id: k, start: Date.now(), end: Date.now() + timeBuild(k) * 1000 };
        notify('Ausbau begonnen · ' + buildings[k].name, 'tools');
      }
      break;
    case 'finish':
      if (s.job && pay({ gem: 1 })) completeBuild();
      break;
    case 'hire':
      if (s.lv.barracks >= soldiers[i].need && sum(s.army) < armyMax() && pay(soldiers[i].price)) {
        s.army[i]++;
        s.stats.hired++;
        gain({ xp: 8 });
        notify(soldiers[i].name + ' ausgebildet.', 'helm');
      }
      break;
    case 'craft':
      if (s.gear[i] < s.lv.smith * 2 && pay(costGear(i))) {
        s.gear[i]++;
        if (i === 2) s.hp += 18;
        gain({ xp: 16 });
        chime('reward');
        notify(slots[i].name + ' +' + s.gear[i], slots[i].icon);
      }
      break;
    case 'talent':
      if (s.points) {
        s.points--;
        s.talent[i]++;
        if (i === 2) s.hp += 12;
      }
      break;
    case 'portrait':
      portraitPick = i;
      $$('.pick-face button').forEach((el, j) => el.classList.toggle('picked', i === j));
      return;
    case 'rename': {
      const value = $('#rename').value.trim().replace(/\s+/g, ' ').slice(0, 16);
      if (!value) {
        notify('Gib einen Namen ein.');
        return;
      }
      if (modal === 'identity') {
        s.name = value;
        s.portrait = portraitPick;
        openPanel('hero');
      } else {
        s.town = value;
        dismiss();
      }
      break;
    }
    case 'sell':
      if (s.res.bottle > 0) {
        const value = s.res.bottle * bottlePrice();
        s.stats.sold += s.res.bottle;
        gain({ gold: value, xp: 2 * s.res.bottle });
        s.res.bottle = 0;
        notify('Verkauft · +' + fmt(value) + ' ' + goods.gold, 'gold');
        chime('reward');
      }
      break;
    case 'eat':
      if ((s.hp < maxHp() || s.energy < 100) && pay({ food: 20 })) {
        s.hp = Math.min(maxHp(), s.hp + 50);
        s.energy = Math.min(100, s.energy + 45);
        notify('Frisch gestärkt.', 'food');
      }
      break;
    case 'buyPotion':
      if (pay({ gold: 35 })) {
        gain({ potion: 1 });
        notify('+1 Heiltrank', 'potion');
      }
      break;
    case 'buy':
      if (pay({ gold: 45 })) {
        gain({ [k]: 50 });
        notify('+50 ' + goods[k], k);
      }
      break;
    case 'trade':
      if (pay({ [k]: 50 })) {
        gain({ gold: 24 });
        notify('+24 ' + goods.gold, 'gold');
      }
      break;
    case 'street':
      if (!s.street && payEnergy(6)) {
        const spots = new Set();
        while (spots.size < 5) spots.add(Math.floor(Math.random() * bottlePos.length));
        s.street = { left: [...spots] };
      }
      if (s.street) openPanel('street');
      break;
    case 'pick':
      if (s.street?.left.includes(i)) {
        s.street.left = s.street.left.filter((j) => j !== i);
        s.stats.found++;
        gain({ bottle: 1 });
        if (!s.street.left.length) {
          s.street = null;
          gain({ xp: 15 });
          chime('reward');
          showResult(
            'Fünf ' + goods.bottle + ' gefunden',
            'Deine Funde sind jetzt ' + fmt(s.res.bottle * bottlePrice()) + ' ' + goods.gold + ' wert.',
            { bottle: 5, xp: 15 },
            'house:pub',
            'Verkaufen',
          );
        }
      }
      break;
    case 'hunt':
      if (!s.hunt && s.hp >= 10 && payEnergy(10)) {
        const m = enemy();
        s.hp = Math.floor(s.hp);
        s.hunt = {
          hp: m.max,
          max: m.max,
          focus: 0,
          turn: 0,
          counter: 0,
          msg: 'Dein Zug. Baue Fokus für den Runenhieb auf.',
        };
      }
      if (s.hunt) openPanel('hunt');
      break;
    case 'fight':
      hunting(k);
      break;
    case 'flee':
      s.hunt = null;
      openPanel('roam');
      break;
    case 'join':
      s.clan = i;
      addLog('Du gehörst jetzt zum Stamm ' + clans[i].name + '.');
      break;
    case 'leave':
      s.clan = -1;
      break;
    case 'donate':
      if (s.clan >= 0 && s.contrib[s.clan] < 5 && pay({ wood: 60, iron: 40, food: 55 })) {
        s.contrib[s.clan]++;
        gain({ xp: 20 });
        notify('Stammeshalle ausgebaut.', 'crest');
      }
      break;
    case 'start':
      if (places[i].req.every((x) => s.owned.includes(x))) {
        dismiss();
        refresh();
        startBattle(i);
        return;
      }
      break;
    case 'reset':
    case 'restore':
      if (a === 'restore' && !restoreData) return;
      s = a === 'reset' ? blank() : restoreData;
      s.sound = false;
      restoreData = null;
      loadProblem = false;
      advance();
      openPanel('town');
      notify(a === 'reset' ? 'Neue Siedlung gegründet.' : 'Spielstand geladen.', 'townIcon');
      break;
    case 'export': {
      const url = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Gassenkrone-' + dayKey() + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      break;
    }
    case 'import':
      $('#importSave').click();
      return;
  }
  refresh();
}
function payEnergy(n) {
  if (s.energy < n) return false;
  s.energy -= n;
  return true;
}
$('#importSave').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1000000) throw new Error('Datei zu groß');
    restoreData = verified(JSON.parse(await file.text()));
    openPanel('restore');
    refresh();
  } catch {
    notify('Diese Datei ist kein gültiger Spielstand.');
  }
  e.target.value = '';
});
document.addEventListener('click', (e) => {
  if (performance.now() < skipClick) return;
  const btn = e.target.closest('[data-do]');
  if (btn && !btn.disabled) act(btn.dataset.do);
  else if (e.target === dialog) act('close');
});
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  act('close');
});
document.addEventListener('keydown', (e) => {
  if (!field.hidden) {
    if (e.repeat) return;
    const key = { 1: '0', 2: '1', 3: '2', r: 'cast', e: 'rush', ' ': 'pause', escape: 'pause' }[
      e.key.toLowerCase()
    ];
    if (key) {
      e.preventDefault();
      battleAction(key);
    }
    return;
  }
  if (e.target.id === 'rename' && e.key === 'Enter') {
    e.preventDefault();
    act('rename');
    return;
  }
  if (!modal && e.key === 'Escape' && mode === 'world') act('open:town');
});
document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch' || drag?.moved) return;
  const near = e.target.closest('[data-area],[data-house]');
  if (near) {
    const k = near.dataset.area || near.dataset.house;
    $$('.area,.nameplate').forEach((n) =>
      n.classList.toggle('active', n.dataset.area === k || n.dataset.house === k),
    );
  }
  const obj = e.target.closest('[data-tip]'),
    tip = $('#tip');
  if (obj && !obj.disabled) {
    tip.textContent = obj.dataset.tip;
    tip.hidden = false;
    const r = obj.getBoundingClientRect();
    tip.style.left =
      clamp(r.left + r.width / 2 - tip.offsetWidth / 2, 8, innerWidth - tip.offsetWidth - 8) + 'px';
    tip.style.top =
      (r.bottom + tip.offsetHeight + 14 > innerHeight ? r.top - tip.offsetHeight - 9 : r.bottom + 9) + 'px';
  }
});
document.addEventListener('pointerout', (e) => {
  $('#tip').hidden = true;
  if (e.target.closest('[data-area],[data-house]'))
    $$('.active').forEach((n) => n.classList.remove('active'));
});
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.target.closest('.pannable')) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: panX, py: panY, moved: false };
});
stage.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  stage.setPointerCapture(e.pointerId);
  $('.viewport').classList.add('dragging');
  panX = drag.px + dx;
  panY = drag.py + dy;
  fitMap();
});
function endDrag() {
  if (drag?.moved) skipClick = performance.now() + 120;
  drag = null;
  $('.viewport')?.classList.remove('dragging');
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
window.addEventListener('resize', fitMap);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    save();
    if (!field.hidden) pauseBattle();
  } else {
    advance();
    if (!['identity', 'rename'].includes(modal)) refresh();
  }
});
window.addEventListener('pagehide', save);
function init() {
  initArt();
  s.sound = false;
  const gap = Date.now() - s.last;
  const before = { ...s.res };
  advance();
  if (gap > 60000) {
    const g = resources.reduce((v, k) => v + Math.floor(s.res[k] - before[k]), 0);
    if (g > 0) {
      addLog('In deiner Abwesenheit kamen ' + g + ' Rohstoffe hinzu.');
      notify('Willkommen zurück · +' + fmt(g) + ' Rohstoffe', 'bag');
    }
  }
  refresh();
  if (!canSave) notify('Speichere deinen Fortschritt über den Export in den Einstellungen.', 'book');
  new ResizeObserver(fitMap).observe(stage);
  let elapsed = 0,
    stamp = dayKey();
  setInterval(() => {
    if (document.hidden) return;
    const prev = [s.hp, s.energy, ...Object.values(s.res)].map(Math.floor).join();
    const liveBefore = [s.tech.done.length, plotsCount(), cityPop(), s.claimed.length].join();
    const finished =
      advance() || [s.tech.done.length, plotsCount(), cityPop(), s.claimed.length].join() !== liveBefore;
    const change = prev !== [s.hp, s.energy, ...Object.values(s.res)].map(Math.floor).join();
    if (finished || stamp !== dayKey()) {
      if (['identity', 'rename'].includes(modal)) {
        renderHud();
        updateLabels();
        updateDock();
        save();
      } else refresh();
      stamp = dayKey();
    } else if (change) {
      renderHud();
      updateLabels();
      if (['house', 'roam', 'storage', 'hero'].includes(modal)) renderDialog();
    }
    if (s.job) {
      $$('[data-count]').forEach((n) => (n.textContent = remaining() + 's'));
      const bar = $('.building i');
      if (bar)
        bar.style.width = clamp((100 * (Date.now() - s.job.start)) / (s.job.end - s.job.start), 0, 100) + '%';
    }
    if (elapsed % 2 === 0) {
      cityRefresh();
      if (modal === 'era') eraRefresh();
      if (modal === 'plots') plotsRefresh();
      const time = $('[data-science-time]');
      if (time && s.tech.project) time.textContent = Math.ceil(s.tech.project.left / 1000) + 's';
    }
    if (++elapsed % 10 === 0) save();
  }, 500);
}
init();
