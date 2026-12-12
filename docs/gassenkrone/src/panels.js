'use strict';
const row = (image, title, desc, action = '', cls = '') =>
  `<div class="row ${cls}">${image}<div class="row-text"><strong>${title}</strong>${desc ? '<div>' + desc + '</div>' : ''}</div>${action}</div>`;
const btn = (a, t, cls = '', off = false, tip = '') => cmd(a, t, 'btn ' + cls, tip, off);
const primary = (a, t, off = false) => btn(a, t, 'primary', off);
const section = (label, info = '') => `<h3>${label}<span>${info}</span></h3>`;
const line = (items) => `<div class="buttons">${items}</div>`;
const note = (t) => `<p class="note">${t}</p>`;
const energyCost = (v) => `<span class="energy">${icon('zap', 15)} ${v}</span>`;
const priceButton = (a, t, cost, off = false) => btn(a, t, '', off || !canPay(cost));
let previousModal = '';
let portraitPick = 0;
function showResult(title, text, reward, go, label, win = true) {
  showResultData = { title, text, reward, go, label, win };
  modal = 'result';
  detail = '';
}
function openPanel(what, id = '') {
  $('#tip').hidden = true;
  if (what === 'town' || what === 'world') {
    mode = what;
    zoom = 1;
    panX = panY = 0;
    dismiss();
    renderStage();
    return;
  }
  if (what === 'log') s.read = 1;
  if (what === 'identity') portraitPick = s.portrait;
  if (what === 'war') id = nextPlace() < 0 ? places.length - 1 : nextPlace();
  modal = what;
  detail = id;
}
function dismiss() {
  stopMinis();
  modal = '';
  detail = '';
  previousModal = '';
  document.body.append($('#toast'), $('#tip'));
  if (dialog.open) dialog.close();
  dialog.textContent = '';
}
function renderDialog() {
  if (!modal) return;
  const key = modal + '-' + detail,
    isNew = previousModal !== key;
  const oldScroll = isNew ? 0 : $('.panel-content')?.scrollTop || 0;
  const ledgerOpen = !isNew && dialog.querySelector('.bh-ledger[open]');
  const ledgerFocus = !isNew && document.activeElement?.matches('.bh-ledger summary');
  const active = !isNew && dialog.contains(document.activeElement) ? document.activeElement.dataset.do : '';
  const [title, symbol, content, cls = '', back = ''] = panelContents();
  previousModal = key;
  const toasts = $('#toast'),
    tip = $('#tip');
  dialog.className = cls;
  dialog.innerHTML = `<div class="panel"><div class="panel-title">${back ? cmd(back, icon('chevron-left', 21), 'tool', 'Zurück') : ''}${pic(symbol)}<h2 id="modalHeading">${title}</h2>${cmd('close', icon('x', 21), 'tool close', 'Schließen')}</div><div class="panel-content">${content}</div></div>`;
  dialog.append(toasts, tip);
  if (!dialog.open) dialog.showModal();
  if (ledgerOpen) dialog.querySelector('.bh-ledger')?.setAttribute('open', '');
  $('.panel-content').scrollTop = oldScroll;
  if (isNew) dialog.querySelector('#rename')?.focus();
  else if (ledgerFocus) dialog.querySelector('.bh-ledger summary')?.focus({ preventScroll: true });
  else if (active)
    dialog.querySelector('[data-do="' + CSS.escape(active) + '"]')?.focus({ preventScroll: true });
  mountMinis();
}
// Auch nach einem Epochenwechsel bleiben die Gebäude-IDs der laufenden
// Bauaufträge stabil. Für alle sichtbaren Texte gilt die aktuelle Epoche.
const countFinds = () => fmt(s.res.bottle) + ' ' + (s.res.bottle === 1 ? fundName() : goods.bottle);
const netRateText = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n)) + ' / h';

function buildCard(id) {
  const b = buildings[id],
    n = s.lv[id],
    cap = eraCap(),
    job = s.job;
  const summary = `<div class="building-summary">${pic(b.icon)}<div>
    <div class="kicker">${eras[s.era].name} · Stufe ${n}</div><strong>${b.effect(n)}</strong></div></div>`;
  let next;
  if (job?.id === id) {
    next =
      `<div class="build-time"><span>${icon('hammer')} Ausbau auf Stufe ${n + 1} · <b data-count>${remaining()}s</b></span>${meter(Date.now() - job.start, job.end - job.start, 'building')}</div>` +
      line(primary('finish', 'Sofort fertig ' + bundle({ gem: 1 }), s.res.gem < 1));
  } else if (n >= 8) {
    next = `<div class="next"><span>${icon('check', 16)} Vollständig ausgebaut</span></div>`;
  } else if (n >= cap) {
    const target = eras.find((_, age) => eraCap(age) > n);
    next = cmd(
      'open:era',
      icon('lock-keyhole', 17) +
        '<span>Stufe ' +
        (n + 1) +
        ' ab ' +
        target.name +
        '</span><b>Forschung</b>' +
        icon('chevron-right', 16),
      'bh-link',
    );
  } else if (n >= buildLimit(id)) {
    next = cmd(
      'house:hall',
      icon('lock-keyhole', 17) +
        '<span>Für Stufe ' +
        (n + 1) +
        ' brauchst du</span><b>' +
        buildings.hall.name +
        ' auf Stufe ' +
        n +
        '</b>' +
        icon('chevron-right', 16),
      'bh-link',
    );
  } else {
    const cost = costBuild(id);
    const action = job
      ? btn('house:' + job.id, icon('hammer', 16) + buildings[job.id].name + ' im Bau')
      : primary('build:' + id, 'Ausbauen ' + icon('timer', 16) + ' ' + timeBuild(id) + ' s', !canPay(cost));
    const preview =
      id === 'hall'
        ? '+2 Wohnplätze · +' + fmt(gateHealth(n + 1) - gateHealth(n)) + ' Torleben'
        : b.effect(n + 1);
    next = `<div class="next"><span>${icon('chevrons-up', 16)} Stufe ${n + 1}</span> ${preview}</div>
      <div class="purchase">${bundle(cost, true)}${action}</div>`;
    if (!job && !canPay(cost)) {
      const missing = Object.entries(cost)
        .filter(([k, v]) => v > s.res[k])
        .map(([k, v]) => fmt(Math.ceil(v - s.res[k])) + ' ' + goods[k])
        .join(', ');
      next += cmd(
        'open:storage',
        icon('backpack', 16) +
          '<span>Es fehlen ' +
          missing +
          '</span><b>Handeln</b>' +
          icon('chevron-right', 16),
        'bh-link bh-missing',
      );
    }
  }
  return '<div class="buildbox bh-building">' + summary + next + '</div>';
}

function hallOverview() {
  const jump = (route, img, label, status) =>
    cmd(route, pic(img) + '<strong>' + label + '</strong><small>' + status + '</small>', 'bh-jump');
  const progress = eraProgress();
  const routes =
    jump('open:city', 'bag', 'Einwohner', cityPop() + ' / ' + cityCapacity() + ' Plätze') +
    jump('open:plots', 'tools', 'Bauviertel', plotsSummary()) +
    jump(
      'open:era',
      'book',
      'Forschung',
      s.era === eras.length - 1
        ? s.tech.done.length + ' Erfindungen'
        : progress.ready
          ? 'Aufstieg bereit'
          : progress.now + ' / ' + progress.max + ' Ziele',
    );
  const links = Object.entries(buildings)
    .filter(([k]) => k !== 'hall')
    .map(([k, b]) => cmd('house:' + k, pic(b.icon) + '<span>' + b.name + '</span><em>' + s.lv[k] + '</em>'))
    .join('');
  return (
    `<div class="bh-routes">${routes}</div>` +
    section('Gebäude', esc(s.town)) +
    `<div class="town-list bh-houses">${links}${cmd('open:storage', pic('bag') + 'Lager' + icon('chevron-right', 15))}</div>` +
    line(btn('open:rename', icon('pencil', 15) + ' Siedlung umbenennen', 'subtle'))
  );
}

function exchangePanel() {
  const value = s.res.bottle * bottlePrice();
  return (
    section(['Am Feuer', 'Tauschhandel', 'Im Schankraum', 'An der Theke'][s.era], countFinds()) +
    row(
      pic('bottle'),
      s.era === 3 ? 'Pfand abgeben' : 'Funde eintauschen',
      bottlePrice() + ' ' + goods.gold + ' je ' + fundName(),
      value ? btn('sell', 'Alle für ' + bundle({ gold: value })) : btn('open:roam', 'Zum Streifzug'),
    ) +
    row(
      pic('food'),
      'Warmes Essen',
      '+50 Leben und +45 Energie',
      priceButton('eat', 'Essen ' + bundle({ food: 20 }), { food: 20 }, s.hp >= maxHp() && s.energy >= 100),
    ) +
    row(
      pic('potion'),
      'Heiltrank',
      'Heilt 65 Leben im Kampf.',
      priceButton('buyPotion', 'Kaufen ' + bundle({ gold: 35 }), { gold: 35 }),
    ) +
    (value ? line(btn('open:roam', 'Zum Streifzug ' + icon('chevron-right', 16))) : '')
  );
}

function facilityLedger(id) {
  const key = cityTrades.find((k) => citySites[k] === id);
  const gross = production()[key];
  const costs = key === 'food' ? cityUsePerHour() : 0;
  const net = gross - costs;
  const base = baseRate(key, s.lv[id]);
  const work = cityExtra(key) * s.city.crew[key];
  const plots = cityPlotBonus(key);
  const land = s.owned.reduce((total, i) => total + (places[i].bonus[key] || 0), 0);
  const bonus = gross - base - work - plots - land;
  const entry = (label, amount, route = '') => {
    const item = `<span>${label}${route ? icon('chevron-right', 13) : ''}</span><b>${netRateText(amount)}</b>`;
    return route ? cmd(route, item, 'bh-entry') : '<div class="bh-entry">' + item + '</div>';
  };
  return `<details class="bh-ledger">
    <summary>${pic(key)}<span>${goods[key]} · Bilanz</span>
      <b class="${net < 0 ? 'bh-negative' : 'bh-positive'}">${netRateText(net)}</b>${icon('chevron-down', 16)}</summary>
    ${entry(buildings[id].name, base)}
    ${entry(s.city.crew[key] + ' ' + cityJobName(key), work, 'open:city')}
    ${entry('Bauviertel', plots, 'open:plots')}
    ${entry('Eroberte Gebiete', land, 'open:world')}
    ${entry('Forschung +' + techBonus(key) + ' % · Stamm +' + clanBonus(key === 'gold' ? 0 : 2) + ' %', bonus)}
    ${costs ? entry('Rationen für ' + cityPop() + ' Einwohner', -costs, 'city:tab-supply') : ''}
    </details>`;
}

function housePanel(id) {
  const b = buildings[id],
    n = s.lv[id];
  let body = buildCard(id) + note(b.text);
  if (['wood', 'smith', 'pub', 'farm'].includes(id)) body += cityHouse(id) + facilityLedger(id);
  if (id === 'pub') {
    body += exchangePanel();
  } else if (id === 'barracks') {
    body += armyRoster();
  } else if (id === 'smith') {
    body +=
      section('Ausrüstung verstärken') +
      slots
        .map((g, i) => {
          const max = s.gear[i] >= n * 2,
            cost = costGear(i);
          return row(
            pic(g.icon),
            g.name + ' <em>+' + s.gear[i] + '</em>',
            max
              ? n === 8
                ? 'Höchste Stufe erreicht'
                : b.name + ' Stufe ' + (n + 1) + ' nötig'
              : '+' + g.step + ' ' + g.stat + '<br>' + bundle(cost, true),
            priceButton('craft:' + i, 'Verstärken', cost, max),
          );
        })
        .join('') +
      line(btn('open:hero', 'Zum Helden ' + icon('chevron-right', 16)));
  } else if (id === 'hall') {
    body += hallOverview();
  } else {
    const key = id === 'wood' ? 'wood' : 'food';
    body += row(pic('bag'), fmt(s.res[key]) + ' ' + goods[key], 'Im Lager', btn('open:storage', 'Handeln'));
    if (key === 'food') {
      body += cmd(
        'city:tab-supply',
        icon('users', 16) +
          '<span>' +
          cityPop() +
          ' Einwohner verbrauchen ' +
          fmt(cityUsePerHour()) +
          ' / h</span><b>Rationen</b>' +
          icon('chevron-right', 16),
        'bh-link' + (production().food < cityUsePerHour() ? ' bh-missing' : ''),
      );
    }
  }
  return [b.name, b.icon, body, id === 'barracks' ? 'wide army-house' : 'house'];
}

function heroPanel() {
  const hero = `<div class="hero-strip">${face(s.portrait)}<div><div class="kicker">Stufe ${s.lvl}</div><h2>${esc(s.name)}</h2><small>${s.xp} / ${nextLevel()} Erfahrung</small>${meter(s.xp, nextLevel())}</div>${cmd('open:identity', icon('pencil'), 'tool', 'Held bearbeiten')}</div>`;
  return [
    'Held',
    'helm',
    hero +
      `<div class="facts"><div>${icon('heart')} ${fmt(s.hp)} / ${maxHp()} Leben</div><div>${icon('zap')} ${fmt(s.energy)} / 100 Energie</div></div>` +
      section('Attribute', s.points + ' freie Punkte') +
      `<div class="talents">${[attack(), armor(), maxHp()].map((v, i) => `<div><small>${slots[i].stat}</small><strong>${v}</strong>${cmd('talent:' + i, icon('plus', 15), 'tiny', '+' + [2, 1, 12][i] + ' ' + slots[i].stat, !s.points)}</div>`).join('')}</div>` +
      section('Ausrüstung') +
      slots
        .map((g, i) =>
          row(
            pic(g.icon),
            g.name + ' <em>+' + s.gear[i] + '</em>',
            '+' + s.gear[i] * g.step + ' ' + g.stat,
            btn('house:smith', buildings.smith.name),
          ),
        )
        .join('') +
      section('Rucksack') +
      `<div class="purchase">${bundle({ bottle: s.res.bottle, potion: s.res.potion, gem: s.res.gem })}${btn('house:pub', buildings.pub.name)}</div>` +
      note(
        'Alle 6 Sekunden gewinnst du 1 Energie zurück. Außerhalb eines Heldenkampfs erhältst du alle 4 Sekunden 1 Leben. Jede Stufe gibt dir zwei Punkte und füllt beide Vorräte auf.',
      ),
  ];
}
const gatheringPlace = () => ['Am Seeufer', 'Am Marktplatz', 'Am Handelsweg', 'In der Altstadt'][s.era];
function roamPanel() {
  const m = enemy();
  const target = s.street
    ? 5 - s.street.left.length + ' von 5 gefunden'
    : 'Finde fünf ' + goods.bottle + ' im Bild.';
  const streetAction = s.street ? 'Weitersuchen' : goods.bottle + ' sammeln ' + energyCost(6);
  const foe = s.hunt
    ? m.name + ' · ' + s.hunt.hp + ' Leben übrig'
    : m.name + ' · ' + m.max + ' Leben · ' + s.stats.hunts + ' Siege';
  const low = !s.hunt && (s.energy < 10 || s.hp < 10);
  return [
    'Streifzug',
    'boot',
    `<div class="facts"><div>${icon('heart')} ${fmt(s.hp)} / ${maxHp()} Leben</div><div>${icon('zap')} ${fmt(s.energy)} / 100 Energie</div></div>
    <div class="expedition alley"><h2>${gatheringPlace()}</h2><p>${target}</p>${primary('street', streetAction, !s.street && s.energy < 6)}</div>
    <div class="expedition forest"><h2>Runenwald</h2><p>${foe}</p>${primary('hunt', s.hunt ? 'Kampf fortsetzen' : 'Herausfordern ' + energyCost(10), low)}</div>` +
      (low
        ? note(
            'Du brauchst 10 Leben und 10 Energie für einen neuen Kampf. Eine warme Mahlzeit hilft dir weiter.',
          )
        : '') +
      row(
        pic('bottle'),
        countFinds() + ' im Rucksack',
        bottlePrice() + ' ' + goods.gold + ' je ' + fundName(),
        btn('house:pub', buildings.pub.name),
      ),
    'wide',
  ];
}
const bottlePos = [
  [6, 77],
  [19, 62],
  [24, 88],
  [35, 72],
  [45, 60],
  [55, 81],
  [61, 51],
  [71, 74],
  [83, 60],
  [94, 78],
];
function streetPanel() {
  const r = s.street,
    n = 5 - r.left.length;
  const found = r.left
    .map((i) =>
      cmd(
        'pick:' + i,
        pic('bottle'),
        'found',
        fundName() + ' einsammeln',
        false,
        `style="left:${bottlePos[i][0]}%;top:${bottlePos[i][1]}%;rotate:${((i % 3) - 1) * 21}deg"`,
      ),
    )
    .join('');
  return [
    gatheringPlace(),
    'boot',
    `<div class="street-head"><strong>Finde alle fünf ${goods.bottle}.</strong><span>${n} / 5</span></div>
    <div class="street">${found}</div>` +
      row(
        pic('bag'),
        countFinds() + ' im Rucksack',
        'Tauschwert · ' + fmt(s.res.bottle * bottlePrice()) + ' ' + goods.gold,
        btn('house:pub', buildings.pub.name),
      ),
    'huge',
    'open:roam',
  ];
}
function huntPanel() {
  const h = s.hunt,
    m = enemy(),
    charged = h.turn % 3 === 1;
  const fighter = (i, name, hp, max) =>
    `<div>${face(i)}<strong>${esc(name)}</strong>${meter(hp, max, 'red', fmt(hp) + ' / ' + max)}</div>`;
  return [
    'Runenwald',
    'swords',
    `<div class="duel">${fighter(s.portrait, s.name, s.hp, maxHp())}${pic('swords')}${fighter(m.face, m.name, h.hp, h.max)}</div>
 <div class="turn"><strong class="${charged ? 'danger' : ''}">${charged ? 'Schwerer Angriff! Jetzt blocken.' : 'Der Gegner greift normal an.'}</strong><p>${esc(h.msg)}</p></div>
 <div class="moves">
 ${btn('fight:hit', pic('blade') + 'Angriff', 'blood')}
 ${btn('fight:guard', pic('crest') + 'Blocken')}
 ${btn('fight:ult', pic('gem') + 'Runenhieb ' + h.focus + '/2', '', h.focus < 2)}
 ${btn('fight:heal', pic('potion') + 'Trank × ' + s.res.potion, '', !s.res.potion || s.hp >= maxHp())}
 </div>` +
      note(
        'Angriff und Blocken bauen Fokus auf. Ein Block gegen einen schweren Angriff kontert sofort und lädt den Runenhieb ganz auf.',
      ) +
      line(btn('flee', 'Fliehen')),
    'wide',
    'open:roam',
  ];
}
function questPanel() {
  const q = activeQuests();
  return [
    'Aufträge',
    'scroll',
    section('Die Gassenkrone', s.claimed.length + ' / ' + questList.length + ' erfüllt') +
      meter(s.claimed.length, questList.length) +
      (q.length
        ? q
            .map(
              (a) =>
                `<div class="quest"><h3>${a.name}<span>${a.val} / ${a.goal}</span></h3><p>${a.txt}</p><div class="purchase">${bundle(a.reward)}${a.val === a.goal ? primary('claim:' + a.id, 'Abholen') : btn(a.go, 'Zum Ziel ' + icon('chevron-right', 16))}</div></div>`,
            )
            .join('')
        : '<div class="centerpiece">' +
          pic('crown') +
          '<h2>Die Krone gehört dir.</h2><p>Alle Aufträge sind erfüllt. Die Grenzmark ist vereint.</p></div>'),
  ];
}
function clanPanel() {
  const id = s.clan;
  if (id < 0)
    return [
      'Stamm',
      'crest',
      note(
        'Wähle einen der drei Stämme der Grenzmark. Jeder Stamm bietet dir einen eigenen Vorteil. Die anderen Mitglieder werden vom Spiel gesteuert.',
      ) +
        clans
          .map((c, i) =>
            row(
              pic(c.icon),
              c.name,
              '+' + (15 + 3 * s.contrib[i]) + ' % ' + c.desc,
              btn('join:' + i, 'Beitreten'),
            ),
          )
          .join(''),
    ];
  const c = clans[id],
    cost = { wood: 60, iron: 40, food: 55 },
    t = s.contrib[id];
  return [
    c.name,
    'crest',
    `<div class="hero-strip clan">${pic('crest')}<div><div class="kicker">Stamm · Rang ${t + 1}</div><h2>${c.name}</h2><span>+${clanBonus(id)} % ${c.desc}</span></div></div>` +
      section('Stammeshalle', t + ' / 5 Beiträge') +
      meter(t, 5) +
      (t < 5
        ? note('Mit jedem Beitrag erhöht sich der Bonus deines Stammes um 3 Prozentpunkte.') +
          `<div class="purchase">${bundle(cost, true)}${primary('donate', 'Beitragen', !canPay(cost))}</div>`
        : note('Eure Halle ist voll ausgebaut.')) +
      section('Mitglieder') +
      row(face(s.portrait), esc(s.name), 'Du · Stufe ' + s.lvl) +
      row(face(4), 'Ylva', 'Späherin · computergesteuert') +
      row(face(5), 'Jorund', 'Hauptmann · computergesteuert') +
      line(btn('leave', 'Stamm wechseln')),
  ];
}
function storagePanel() {
  const prod = production(),
    use = cityUsePerHour(),
    net = prod.food - use;
  const labels = resources
    .map((k) => {
      const route = k === 'gem' ? 'open:roam' : 'house:' + citySites[k];
      const label = k === 'gem' ? 'Streifzug' : buildings[citySites[k]].name;
      const desc =
        k === 'food'
          ? `<span class="${net < 0 ? 'danger' : 'bh-positive'}">${netRateText(net)} netto</span><br>${fmt(prod.food)} Ertrag · ${fmt(use)} Verbrauch`
          : prod[k]
            ? netRateText(prod[k])
            : 'Aus Kämpfen, Aufträgen und der Truhe';
      return row(pic(k), goods[k] + ' <em>' + fmt(s.res[k]) + '</em>', desc, btn(route, label));
    })
    .join('');
  const warning =
    net < 0
      ? cmd(
          'city:tab-supply',
          icon('triangle-alert', 16) +
            '<span>' +
            (s.res.food > 0
              ? 'Bei dieser Bilanz reicht die Nahrung noch ' + cityClock((s.res.food / -net) * cityHour) + '.'
              : 'Deine Nahrung ist aufgebraucht.') +
            '</span><b>Rationen</b>' +
            icon('chevron-right', 16),
          'bh-link bh-missing',
        )
      : '';
  const trades = ['wood', 'iron', 'food']
    .map((k) =>
      row(
        pic(k),
        '50 ' + goods[k],
        '',
        line(
          priceButton('buy:' + k, 'Kauf ' + bundle({ gold: 45 }), { gold: 45 }) +
            priceButton('trade:' + k, 'Verkauf ' + bundle({ gold: 24 }), { [k]: 50 }),
        ),
      ),
    )
    .join('');
  return [
    'Lager & Handel',
    'bag',
    section('Stundenbilanz', eras[s.era].name) +
      labels +
      warning +
      section(s.era === 0 ? 'Tauschplatz' : 'Markt', goods.gold) +
      trades +
      note(
        'Nach einer Pause erhältst du bis zu acht Stunden Ertrag. Deine Einwohner verbrauchen auch in dieser Zeit Nahrung.',
      ),
    'bh-stock',
  ];
}

function fieldGuide() {
  const article = (action, graphic, title, description) =>
    cmd(
      action,
      pic(graphic) +
        '<span><strong>' +
        title +
        '</strong><small>' +
        description +
        '</small></span>' +
        icon('chevron-right', 17),
      'bh-guide-item',
    );
  return [
    'Spielanleitung',
    'book',
    section('Deine Siedlung', eras[s.era].name) +
      article(
        'house:hall',
        'townIcon',
        buildings.hall.name,
        'Du kannst jeweils ein Gebäude im Zentrum ausbauen. Nebengebäude liegen höchstens eine Stufe über der Zentrale. In dieser Epoche erreichst du Stufe ' +
          eraCap() +
          '.',
      ) +
      article(
        'open:city',
        'food',
        'Einwohner versorgen',
        'Deine Stadt wächst, solange Plätze frei sind und für jeden Einwohner zwei Nahrung im Lager liegen. Größere Rationen heben die Stimmung und beschleunigen den Zuzug.',
      ) +
      article(
        'city:tab-shift',
        'wood',
        'Berufe und Einsätze',
        'Teile bis zu vier Arbeitskräfte für einen Einsatz ein. Sie erwirtschaften weiter den Stundenertrag und liefern zusätzliche Waren. Jeder Helfer im Bautrupp spart zwei Sekunden pro Einsatz.',
      ) +
      article(
        'open:plots',
        'tools',
        'Bauviertel',
        'Nutze das passende Gelände. Neben einem ' +
          ['Tauschplatz', 'Markt', 'Markt', 'Handelshof'][s.era] +
          ' bringen Holz, ' +
          goods.iron +
          ' und Nahrung 25 % mehr Ertrag. Im Viertel kannst du drei Aufträge vormerken.',
      ) +
      article(
        'open:era',
        'book',
        'Zeitalter & Forschung',
        'Erforsche Technologien und wähle einen Schwerpunkt. In der Stadt leitest du den Aufstieg ein. Deine Truppen übernehmen die neue Ausrüstung sofort.',
      ) +
      section('Auf Reisen') +
      article(
        'open:roam',
        'boot',
        gatheringPlace(),
        'Sammle fünf ' +
          goods.bottle +
          ' und tausche die Funde gegen ' +
          goods.gold +
          '. Besiege Gegner im Runenwald für Rohstoffe und Splitter.',
      ) +
      article(
        'open:hero',
        'helm',
        'Held',
        'Verteile nach jedem Stufenaufstieg zwei Punkte. Dein Angriff verstärkt den Runensturm. Dein Schutz erhöht die Lebenspunkte der Truppen.',
      ) +
      article(
        'open:quests',
        'scroll',
        'Aufträge',
        'Hole verdiente Belohnungen ab, um Platz für neue Aufgaben zu schaffen. Der Tagesschatz wartet ab Mitternacht wieder auf dich.',
      ) +
      section('Kampf um die Grenzmark', s.owned.length + ' / ' + places.length + ' Gebiete') +
      article(
        'open:world',
        'map',
        'Weltkarte',
        'Eroberte Gebiete liefern stündlich Rohstoffe. Deine Nachbarn kämpfen in ihrem eigenen Zeitalter. Gegen weiter entwickelte Gegner lohnt sich zuerst der eigene Aufstieg.',
      ) +
      article(
        'house:barracks',
        'swords',
        buildings.barracks.name,
        'Bilde Einheiten aus. Mit der ersten Einheit beginnt die Schlacht. Du hast 150 Sekunden, um das gegnerische Tor einzureißen. Dein Heer bleibt danach erhalten.',
      ) +
      `<dl class="bh-keys"><dt>1 · 2 · 3</dt><dd>Einheit losschicken, sobald du genug Mut hast.</dd><dt>R</dt><dd>Runensturm gegen alle Gegner im Feld.</dd><dt>E</dt><dd>Ansturm für 35 Ruhm. Deine Einheiten erhalten 8 Sekunden lang 40 % mehr Tempo und 35 % mehr Schaden.</dd><dt>Leertaste</dt><dd>Pausieren oder weiterspielen.</dd></dl>` +
      note('Alle Befehle gibt es auch als Schaltflächen. Du spielst gegen den Computer.'),
    'bh-guide',
    'open:settings',
  ];
}

function panelContents() {
  switch (modal) {
    case 'house':
      return housePanel(detail);
    case 'hero':
      return heroPanel();
    case 'storage':
      return storagePanel();
    case 'roam':
      return roamPanel();
    case 'street':
      return streetPanel();
    case 'hunt':
      return huntPanel();
    case 'clan':
      return clanPanel();
    case 'quests':
      return questPanel();
    case 'place':
    case 'war':
      return warPanel(+detail);
    case 'chest': {
      const avail = s.chest !== dayKey();
      return [
        'Tagesschatz',
        'chest',
        `<div class="centerpiece">${pic('chest')}<h2>${avail ? 'Deine Truhe ist bereit.' : 'Für heute geplündert'}</h2><p>${avail ? 'Einmal am Tag wartet eine gefüllte Truhe auf dich.' : 'Ab Mitternacht kannst du den nächsten Schatz abholen.'}</p>${bundle(treasure)}${line(avail ? primary('collect', 'Truhe öffnen') : btn('close', 'Schließen'))}</div>`,
        'small',
      ];
    }
    case 'result': {
      const r = showResultData;
      return [
        r.title,
        r.win ? 'crown' : 'helm',
        `<div class="centerpiece">${pic(r.win ? 'chest' : 'helm')}<h2>${r.title}</h2><p>${esc(r.text)}</p>${bundle(r.reward)}</div>` +
          line(btn('close', 'Schließen') + primary(r.go, r.label)),
        'small',
      ];
    }
    case 'rename':
    case 'identity': {
      const who = modal === 'identity';
      return [
        who ? 'Held bearbeiten' : 'Siedlung umbenennen',
        who ? 'helm' : 'townIcon',
        (who
          ? `<div class="pick-face">${[0, 1, 2].map((n) => cmd('portrait:' + n, face(n), n === portraitPick ? 'picked' : '', 'Porträt ' + (n + 1))).join('')}</div>`
          : '') +
          `<label for="rename">Name ${who ? 'des Helden' : 'der Siedlung'}</label><input id="rename" maxlength="16" autocomplete="off" type="text" value="${esc(who ? s.name : s.town)}">` +
          line(btn('close', 'Abbrechen') + primary('rename', 'Übernehmen')),
        'small',
        who ? 'open:hero' : '',
      ];
    }
    case 'log':
      return [
        'Nachrichten',
        'book',
        s.log
          .map((e) =>
            row(
              icon('scroll-text', 22),
              esc(e.msg),
              new Date(e.time).toLocaleString('de-DE', {
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              }),
            ),
          )
          .join(''),
      ];
    case 'settings':
      return [
        'Einstellungen',
        'tools',
        row(
          icon(s.sound ? 'volume-2' : 'volume-x', 22),
          'Spieltöne',
          'Beim Öffnen immer stumm.',
          btn('audio', s.sound ? 'Ausschalten' : 'Einschalten'),
        ) +
          row(
            icon('wind', 22),
            'Bewegung',
            'Umgebung und Übergänge',
            btn('motion', s.motion ? 'Ausschalten' : 'Einschalten'),
          ) +
          row(
            icon('book-open', 22),
            'Spielanleitung',
            'Wie du die Grenzmark eroberst.',
            btn('open:help', 'Lesen'),
          ) +
          section('Spielstand', eras[s.era].name) +
          note(
            canSave
              ? 'Der Browser speichert deine Siedlung automatisch. Zum Wechsel auf ein anderes Gerät kannst du eine Datei exportieren.'
              : 'Der Browserspeicher ist nicht verfügbar oder beschädigt. Sichere deinen Spielstand als Datei.',
          ) +
          line(
            btn('export', icon('download', 16) + ' Exportieren') +
              btn('import', icon('upload', 16) + ' Importieren'),
          ) +
          line(btn('open:reset', 'Neues Spiel', 'subtle')),
        'small',
      ];
    case 'reset':
    case 'restore': {
      const reset = modal === 'reset';
      return [
        reset ? 'Neu anfangen?' : 'Spielstand laden?',
        'book',
        note(
          reset
            ? 'Dein bisheriger Spielstand wird gelöscht. Du kannst ihn vorher als Datei exportieren.'
            : 'Du ersetzt deinen Fortschritt durch die Siedlung ' +
                esc(restoreData.town) +
                ' von ' +
                esc(restoreData.name) +
                ' (' +
                eras[restoreData.era].name +
                ').',
        ) +
          line(
            btn('open:settings', 'Abbrechen') +
              btn(reset ? 'reset' : 'restore', reset ? 'Zurücksetzen' : 'Laden', 'blood'),
          ),
        'small',
        'open:settings',
      ];
    }
    case 'help':
      return fieldGuide();
    case 'city':
      return cityPanel(detail);
    case 'plots':
      return plotsPanel(detail);
    case 'era':
      return eraPanel(detail);
    case 'units':
      return unitPanel(detail);
  }
  throw new Error('Unbekannter Bereich');
}
