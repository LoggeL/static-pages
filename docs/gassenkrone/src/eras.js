'use strict';

// Jeder Zweig verbindet eine Grundlage mit einer Vertiefung. Die numerischen IDs
// bleiben auch nach dem Aufstieg stabil, damit sich ältere Studien nachholen lassen.
const eras = [
  {
    name: 'Steinzeit',
    art: 'stone',
    hall: 2,
    people: 8,
    troops: 0,
    lands: 1,
    studies: 2,
    fee: { gold: 45, wood: 40, iron: 22, food: 24 },
    names: ['Fischfang', 'Holzernte', 'Fährtenlesen', 'Tauschhandel', 'Steinschliff', 'Fellschutz'],
  },
  {
    name: 'Bronzezeit',
    art: 'bronze',
    hall: 4,
    people: 12,
    troops: 7,
    lands: 3,
    studies: 3,
    fee: { gold: 80, wood: 70, iron: 44, food: 48 },
    names: ['Bewässerung', 'Flößerei', 'Hornsignale', 'Fernhandel', 'Gussformen', 'Leibgarde'],
  },
  {
    name: 'Eisenzeit',
    art: 'ironTown',
    hall: 6,
    people: 16,
    troops: 8,
    lands: 5,
    studies: 4,
    fee: { gold: 145, wood: 119, iron: 75, food: 85 },
    names: ['Ackerpflug', 'Waldpflege', 'Feldzeichen', 'Münzprägung', 'Rennofen', 'Wagenburg'],
  },
  {
    name: 'Mittelalter',
    art: 'town',
    names: ['Fruchtwechsel', 'Sägemühle', 'Heraldik', 'Zünfte', 'Bauhütten', 'Ritterorden'],
  },
];
const eraPaths = [
  { name: 'Versorgung', focus: { gold: 8 } },
  { name: 'Handwerk', focus: { wood: 8 } },
  { name: 'Heer', focus: { hp: 3 } },
];
const eraTechs = eras.flatMap((era, age) => {
  const scale = [1, 2, 3.5, 5][age];
  const baseCosts = [
    { gold: 12, wood: 14 },
    { gold: 10, food: 12 },
    { gold: 12, iron: 8 },
    { wood: 16, food: 12 },
    { wood: 12, iron: 14 },
    { iron: 12, food: 16 },
  ];
  const effects = [
    { food: 20 + 2 * age },
    { wood: 18 + 2 * age },
    { damage: 7 + age },
    { gold: 15 + 3 * age },
    { iron: 18 + 2 * age, build: 5 + age },
    { hp: 8 + age, hero: 5 + age },
  ];
  return era.names.map((name, index) => ({
    id: age * 6 + index,
    name,
    age,
    path: index % 3,
    parent: index >= 3 ? age * 6 + index - 3 : null,
    icon: ['food', 'wood', 'flag', 'gold', 'iron', 'crest'][index],
    seconds: 8 + age * 5 + (index >= 3 ? 6 : 0),
    cost: Object.fromEntries(Object.entries(baseCosts[index]).map(([k, v]) => [k, v * scale])),
    effects: effects[index],
  }));
});
function eraBlank() {
  return { done: [], project: null, focus: eras.map(() => null) };
}
function eraValid(tech, era = eras.length - 1) {
  if (!Number.isInteger(era) || era < 0 || era >= eras.length) return false;
  if (
    !tech ||
    !Array.isArray(tech.done) ||
    tech.done.length > eraTechs.length ||
    !Array.isArray(tech.focus) ||
    tech.focus.length !== eras.length
  )
    return false;
  const done = new Set(tech.done);
  const known = (id) => Number.isInteger(id) && id >= 0 && id < (era + 1) * 6;
  const legal = (id) => known(id) && (eraTechs[id].parent === null || done.has(eraTechs[id].parent));
  if (done.size !== tech.done.length || !tech.done.every(legal)) return false;
  if (
    !tech.focus.every(
      (path, age) =>
        path === null ||
        (Number.isInteger(path) && path >= 0 && path < eraPaths.length && done.has(age * 6 + 3 + path)),
    )
  )
    return false;
  const p = tech.project;
  return (
    p === null ||
    !!(
      p &&
      legal(p.id) &&
      !done.has(p.id) &&
      Number.isFinite(p.left) &&
      p.left > 0 &&
      p.left <= eraTechs[p.id].seconds * 1000
    )
  );
}
function eraResearchCount(index) {
  return s.tech.done.filter((id) => eraTechs[id].age === index).length;
}
function techBonus(key) {
  let bonus = 0;
  for (const id of s.tech.done) {
    const t = eraTechs[id];
    if (t.age <= s.era) bonus += t.effects[key] || 0;
  }
  for (let i = 0; i <= s.era; i++) {
    const path = s.tech.focus[i];
    if (path !== null) bonus += eraPaths[path].focus[key] || 0;
  }
  return bonus;
}
function eraRequirements() {
  const target = eras[s.era];
  if (s.era === eras.length - 1) return [];
  const count = eraResearchCount(s.era),
    people = cityPop();
  return [
    {
      label: buildings.hall.name,
      now: s.lv.hall,
      max: target.hall,
      action: 'house:hall',
      icon: 'house',
      hint: `${buildings.hall.name} auf Stufe ${target.hall} ausbauen`,
    },
    {
      label: 'Einwohner',
      now: people,
      max: target.people,
      action: 'city:tab-supply',
      icon: 'users',
      hint:
        target.people - people === 1
          ? 'Noch eine Person einladen'
          : `Noch ${target.people - people} Personen einladen`,
    },
    {
      label: 'Forschung',
      now: count,
      max: target.studies,
      action: 'era:tree',
      icon: 'book-open',
      hint:
        count + 1 === target.studies
          ? 'Eine Erfindung erforschen'
          : `${target.studies - count} Erfindungen erforschen`,
    },
    ...(target.troops
      ? [
          {
            label: 'Truppen',
            now: sum(s.army),
            max: target.troops,
            action: 'house:barracks',
            icon: 'shield',
            hint: `Heer auf ${target.troops} Einheiten vergrößern`,
          },
        ]
      : []),
    {
      label: 'Gebiete',
      now: s.owned.length,
      max: target.lands,
      action: 'open:world',
      icon: 'flag',
      hint: target.lands === 1 ? 'Erstes Gebiet erobern' : `${target.lands} Gebiete einnehmen`,
    },
  ];
}
function eraProgress() {
  const current = eras[s.era],
    next = eras[s.era + 1];
  if (!next)
    return {
      now: s.owned.length,
      max: 7,
      ready: false,
      next: s.owned.length === 7 ? 'Grenzmark vereint' : 'Alle sieben Gebiete einnehmen',
    };
  const goals = eraRequirements(),
    missing = goals.find((g) => g.now < g.max);
  const now = goals.filter((g) => g.now >= g.max).length + Number(canPay(current.fee));
  const max = goals.length + 1;
  return {
    now,
    max,
    ready: now === max,
    next: missing ? missing.hint : now === max ? `${next.name} beginnen` : 'Rohstoffe für den Aufstieg sammeln',
  };
}
function eraComplete() {
  const t = eraTechs[s.tech.project.id];
  s.tech.project = null;
  s.tech.done.push(t.id);
  if (t.parent !== null && s.tech.focus[t.age] === null) s.tech.focus[t.age] = t.path;
  const text = `${t.name} erforscht`;
  addLog(text + ' · ' + eraEffects(t.effects, t.age));
  notify(text, t.icon);
  chime('reward');
}
function eraNextMs() {
  return s.tech.project?.left ?? Infinity;
}
function eraTick(ms) {
  const p = s.tech.project;
  if (!p || ms <= 0) return false;
  p.left -= ms;
  if (p.left > 0) return false;
  eraComplete();
  return true;
}
function eraAct(k) {
  if (k === 'advance') {
    if (!eraProgress().ready || !pay(eras[s.era].fee)) return;
    s.era++;
    const text = eras[s.era].name + ' erreicht';
    addLog(text + '. Deine Siedlung und dein Heer sind aufgestiegen.');
    openPanel('town');
    notify(text, 'crown');
    chime('reward');
    return;
  }
  if (k === 'finish') {
    if (s.tech.project && pay({ gem: 1 })) eraComplete();
    return;
  }
  if (k === 'cancel') {
    if (s.tech.project) {
      const t = eraTechs[s.tech.project.id];
      gain(t.cost);
      s.tech.project = null;
      notify('Forschung abgebrochen. Du erhältst die Rohstoffe zurück.', 'bag');
    }
    return;
  }
  if (k === 'tree') {
    openPanel('era', 'tree-' + s.era);
    return;
  }
  const action = /^(show|learn|focus|totals)-(\d+)$/.exec(k);
  if (!action) return;
  const index = Number(action[2]);
  if (action[1] === 'show' || action[1] === 'totals') {
    if (index < eras.length) openPanel('era', action[1] + '-' + index);
    return;
  }
  const tech = eraTechs[index];
  if (!tech || tech.age > s.era) return;
  if (action[1] === 'focus') {
    if (tech.parent !== null && s.tech.done.includes(index)) s.tech.focus[tech.age] = tech.path;
    return;
  }
  if (
    s.tech.project ||
    s.tech.done.includes(index) ||
    (tech.parent !== null && !s.tech.done.includes(tech.parent)) ||
    !pay(tech.cost)
  )
    return;
  s.tech.project = { id: index, left: tech.seconds * 1000 };
  addLog(tech.name + ' wird erforscht.');
}
function eraEffectLabel(k, viewedAge = s.era) {
  const labels = { hero: 'Heldenangriff', damage: 'Truppenschaden', hp: 'Truppenleben', build: 'Bautempo' };
  return labels[k] || (viewedAge > s.era ? goodsName(k, viewedAge) : goods[k]);
}
function eraEffects(effects, viewedAge = s.era) {
  return Object.entries(effects)
    .map(([k, v]) => `+${v} % ${eraEffectLabel(k, viewedAge)}`)
    .join(' · ');
}

// Die Schaltflächen bleiben während des Countdowns stehen. Die Hauptschleife
// aktualisiert nur Sekunden und Balken, bis sich Forschung oder Ziele ändern.
let eraLastStamp = '';
function eraStamp() {
  return JSON.stringify([
    s.era,
    s.tech.done,
    s.tech.focus,
    s.tech.project?.id,
    s.res.gem >= 1,
    s.lv.hall,
    cityPop(),
    sum(s.army),
    s.owned.length,
    eraTechs.map((t) => Object.entries(t.cost).map(([k, v]) => s.res[k] >= v)),
    Object.entries(eras[s.era].fee || {}).map(([k, v]) => s.res[k] >= v),
  ]);
}
function eraRefresh() {
  if (modal !== 'era') return;
  if (eraLastStamp !== eraStamp()) {
    renderDialog();
    return;
  }
  const p = s.tech.project;
  if (!p) return;
  const seconds = Math.ceil(p.left / 1000) + ' s';
  for (const item of document.querySelectorAll('[data-era-time]')) item.textContent = seconds;
  const bar = document.querySelector('[data-era-meter] i');
  if (bar) bar.style.width = 100 - p.left / (10 * eraTechs[p.id].seconds) + '%';
}
function eraTimeline(selected) {
  return `<div class="er-timeline" role="group" aria-label="Zeitalter">
    ${eras
      .map((e, i) => {
        const locked = i > s.era,
          live = i === s.era;
        const badge = live ? 'Aktuell' : locked ? 'Vorschau' : eraResearchCount(i) + ' / 6';
        const text = `<span class="er-paint" style="--portrait-art:var(--${e.art})"></span>
        <span class="er-stamp">${icon(live ? 'flag' : locked ? 'lock-keyhole' : 'check', 13)}<span>${badge}</span></span>
        <strong>${e.name}</strong>`;
        return cmd(
          'era:show-' + i,
          text,
          'er-age' + (selected === i ? ' viewed' : '') + (locked ? ' future' : ''),
          '',
          false,
          `aria-label="${e.name} · ${badge}" aria-pressed="${i === selected}"`,
        );
      })
      .join('')}
  </div>`;
}
function eraTotals(show) {
  const current = s.era;
  const totals = ['food', 'wood', 'iron', 'gold', 'build', 'damage', 'hp', 'hero']
    .map((key) => {
      const value = techBonus(key);
      const label = eraEffectLabel(key);
      return `<div class="er-stat"><span>${label}</span><b>${value ? '+' + value + ' %' : '0 %'}</b></div>`;
    })
    .join('');
  return `<div class="er-left"><h3>Forschungsboni</h3>
    <p>Alle dauerhaften Vorteile deiner Erfindungen.</p>
    <div class="er-values">${totals}</div>
    ${buttonBack()}
  </div>`;
  function buttonBack() {
    if (current === 3) return btn('open:world', icon('map', 17) + 'Zur Weltkarte');
    return btn('era:show-' + show, icon('chevron-left', 16) + 'Zum Aufstieg');
  }
}
function eraGoalView(selected) {
  const here = eras[s.era],
    next = eras[s.era + 1];
  if (!next) return eraTotals(selected);
  const goals = eraRequirements(),
    progress = eraProgress();
  const gate =
    typeof gateHealth === 'function'
      ? `<p>${icon('shield', 15)} Torleben <b>${fmt(gateHealth())} ${icon('arrow-right', 13)} ${fmt(gateHealth(s.lv.hall, s.era + 1))}</b></p>`
      : '<p>Deine Truppen und das Tor werden stärker.</p>';
  const list = goals
    .map((g) => {
      const complete = g.now >= g.max;
      return cmd(
        g.action,
        `${icon(complete ? 'check' : g.icon, 17)}<span>${g.label}</span>
      <b>${g.now} / ${g.max}</b>${icon('chevron-right', 14)}`,
        'er-goal' + (complete ? ' met' : ''),
      );
    })
    .join('');
  return `<section class="er-left">
    <div class="er-target"><div class="kicker">Nächstes Zeitalter</div><h3>${next.name}
      <span>${progress.now} / ${progress.max}</span></h3>${gate}</div>
    <div class="er-goals">${list}</div>
    <div class="er-payment">
      ${cmd(
        'open:storage',
        icon(canPay(here.fee) ? 'check' : 'backpack', 16) +
          '<span>Aufstiegskosten</span>' +
          icon('chevron-right', 14),
        'er-fee' + (canPay(here.fee) ? ' met' : ''),
      )}
      ${bundle(here.fee, true)}
    </div>
    ${primary('era:advance', icon('chevrons-up', 18) + next.name + ' beginnen', !progress.ready)}
    <small class="er-reward">${progress.ready ? 'Alle Voraussetzungen erfüllt.' : 'Nächster Schritt · ' + progress.next}</small>
  </section>`;
}
function eraStudyItem(t) {
  const locked = t.age > s.era,
    done = s.tech.done.includes(t.id),
    studying = s.tech.project?.id === t.id;
  const depends = t.parent !== null && !s.tech.done.includes(t.parent);
  const focus = t.parent !== null && s.tech.focus[t.age] === t.path;
  const status = studying ? 'studying' : done ? 'known' : locked || depends ? 'locked' : 'free';
  let action = 'era:learn-' + t.id,
    enabled = false,
    foot,
    mark = '';
  if (done) {
    mark = icon('check', 15);
    if (t.parent === null) foot = 'Erforscht';
    else {
      const boost = eraEffects(eraPaths[t.path].focus);
      action = 'era:focus-' + t.id;
      enabled = !focus;
      foot = (focus ? icon('star', 15) + ' Aktiv · ' : 'Wählen · ') + boost;
    }
  } else if (studying) {
    foot = `<span data-era-time>${Math.ceil(s.tech.project.left / 1000)} s</span> verbleibend`;
    mark = icon('timer', 15);
  } else if (locked || depends) {
    foot = locked ? 'Ab ' + eras[t.age].name : 'Nach ' + eraTechs[t.parent].name;
    mark = icon('lock-keyhole', 15);
  } else {
    enabled = canPay(t.cost) && !s.tech.project;
    foot = `${bundle(t.cost, true)}<span class="er-duration">${icon('timer', 13)} ${t.seconds} s</span>`;
  }
  const content = `<span class="er-tech-line">${pic(t.icon)}<strong>${t.name}</strong>${mark}</span>
    <span class="er-effect">${eraEffects(t.effects, t.age)}</span>
    <span class="er-foot">${foot}</span>`;
  return cmd(action, content, 'er-tech ' + status + (focus ? ' chosen' : ''), '', !enabled, studyLabel());
  function studyLabel() {
    const label = done
      ? t.parent === null
        ? 'Erforscht'
        : focus
          ? 'Aktiver Schwerpunkt'
          : 'Als Schwerpunkt wählen'
      : studying
        ? 'In Arbeit'
        : enabled
          ? 'Erforschen'
          : depends || locked
            ? 'Gesperrt'
            : 'Noch nicht verfügbar';
    return `aria-label="${t.name} · ${eraEffects(t.effects, t.age)} · ${label}"`;
  }
}
function eraCurrentStudy() {
  const p = s.tech.project;
  if (!p) return '';
  const t = eraTechs[p.id],
    total = t.seconds * 1000;
  return `<div class="er-current">
    <div><strong>${t.name}</strong><b data-era-time>${Math.ceil(p.left / 1000)} s</b>
      <div data-era-meter>${meter(total - p.left, total, 'green')}</div>
    </div>
    ${btn('era:finish', 'Sofort ' + bundle({ gem: 1 }), '', s.res.gem < 1)}
    ${cmd('era:cancel', icon('x', 16), 'tiny', 'Abbrechen und Rohstoffe zurückholen')}
  </div>`;
}
function eraResearchView(selected) {
  const count = eraResearchCount(selected);
  const future = selected > s.era;
  const tree = eraPaths
    .map((path, i) => {
      const root = eraTechs[6 * selected + i];
      const learned = s.tech.done.includes(root.id);
      return `<div class="er-branch ${learned ? 'learned' : ''}" role="group" aria-label="${path.name}">
      ${eraStudyItem(root)}
      <span class="er-link">${icon('chevron-right', 16)}</span>
      ${eraStudyItem(eraTechs[root.id + 3])}
    </div>`;
    })
    .join('');
  let intro = 'Wähle eine Erfindung. Ihre Wirkung bleibt beim Aufstieg erhalten.';
  if (future)
    intro = `Die Erfindungen werden ${selected === 3 ? 'im Mittelalter' : 'in der ' + eras[selected].name} verfügbar.`;
  else if (count === 6) intro = 'Alle sechs Erfindungen erforscht. Du kannst deinen Schwerpunkt wechseln.';
  else if (s.tech.project) intro = 'Während der Forschung kannst du bauen und kämpfen.';
  const mastery = s.tech.focus[selected];
  const guidance =
    mastery === null
      ? 'Deine erste fertige Reihe wird zum Schwerpunkt und gibt einen zusätzlichen Bonus.'
      : `Schwerpunkt · ${eraPaths[mastery].name} · ${eraEffects(eraPaths[mastery].focus)}. Du kannst eine andere fertige Reihe wählen.`;
  return `<section class="er-right">
    <h3>${eras[selected].name}<span>${count} / 6 erforscht</span></h3>
    <p>${intro}</p>
    ${eraCurrentStudy()}
    <div class="er-tree">${tree}</div>
    <div class="er-guidance">${icon('star', 16)}<span>${guidance}</span></div>
    ${s.era < 3 ? cmd('era:totals-' + selected, icon('list', 15) + ' Alle Forschungsboni', 'er-sum') : ''}
  </section>`;
}
function eraPanel(value = '') {
  const selection = /^(show|tree|totals)-([0-3])$/.exec(value);
  const index = selection ? Number(selection[2]) : s.era;
  const totals = selection?.[1] === 'totals';
  const first = selection?.[1] === 'tree';
  eraLastStamp = eraStamp();
  const left = totals ? eraTotals(index) : eraGoalView(index);
  const right = eraResearchView(index);
  const text = eraTimeline(index) + `<div class="er-sections ${first ? 'er-first' : ''}">${left}${right}</div>`;
  return ['Zeitalter & Forschung', 'book', text, 'era-panel'];
}
