'use strict';

// Gespeicherte Arbeitskräfte bleiben an die Aufgabe, nicht an den Namen des
// Gebäudes gebunden. Beim Epochenwechsel bleiben alle Zuteilungen erhalten.
const cityTrades = ['food', 'wood', 'iron', 'gold'];
const cityJobs = [...cityTrades, 'build'];
const citySites = { food: 'farm', wood: 'wood', iron: 'smith', gold: 'pub', build: 'hall' };
const cityRations = [
  { title: 'Sparsam', food: 7, morale: -21 },
  { title: 'Normal', food: 14, morale: 0 },
  { title: 'Üppig', food: 24, morale: 20 },
];
const cityHour = 3600000;
const cityRanks = [0, 2, 5, 9, 14];

function cityBlank() {
  return {
    pop: 6,
    crew: { food: 2, wood: 1, iron: 1, gold: 1, build: 0 },
    ration: 1,
    growth: 0,
    orders: { food: 0, wood: 0, iron: 0, gold: 0 },
    shift: null,
  };
}

function cityValid(c) {
  const count = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  if (!c || !count(c.pop, 6, 200) || !count(c.ration, 0, cityRations.length - 1)) return false;
  if (!Number.isFinite(c.growth) || c.growth < 0 || c.growth >= 1) return false;
  if (!cityJobs.every((k) => count(c.crew?.[k], 0, c.pop))) return false;
  if (cityJobs.reduce((n, k) => n + c.crew[k], 0) > c.pop || c.crew.build > 5) return false;
  if (!cityTrades.every((k) => count(c.orders?.[k], 0, 10000000))) return false;
  const a = c.shift;
  if (a === null) return true;
  return (
    !!a &&
    cityTrades.includes(a.key) &&
    count(a.crew, 1, Math.min(4, c.crew[a.key])) &&
    count(a.reward, 1, 2000) &&
    count(a.total, 1000, 120000) &&
    Number.isFinite(a.left) &&
    a.left > 0 &&
    a.left <= a.total
  );
}

function cityPop() {
  return s.city.pop;
}
function cityCapacity() {
  return 8 + 4 * s.era + 2 * (s.lv.hall - 1) + cityPlotBonus('housing');
}
function cityFree() {
  return cityJobs.reduce((count, key) => count - s.city.crew[key], cityPop());
}
function cityRoom(key) {
  if (key === 'build') return 5;
  return 2 + s.era + s.lv[citySites[key]] * 2;
}
function cityLocked(key) {
  return s.city.shift?.key === key ? s.city.shift.crew : 0;
}
function cityUsePerHour() {
  return cityPop() * cityRations[s.city.ration].food;
}
function cityMorale() {
  const bonus = cityPlotBonus('mood') + 3 * s.lv.pub + 2 * s.lv.farm;
  const morale = 60 + bonus + cityRations[s.city.ration].morale;
  return Math.min(100, Math.max(0, morale));
}
function cityReserve() {
  return 2 * cityPop();
}
function cityGrowthMs() {
  // Gut versorgte Haushalte ziehen schneller zu. Eine volle Stadt oder ein
  // knapper Vorrat unterbricht den Zuzug, ohne den Fortschritt zu löschen.
  return Math.max(25, 120 + 2 * (cityPop() - 6) - cityMorale()) * 1000;
}
function cityArrivalCount() {
  return Math.max(0, Math.min(cityCapacity() - cityPop(), 2));
}
function cityArrivalCost() {
  const n = cityArrivalCount();
  return { wood: (6 + Math.floor(cityPop() / 3)) * n, food: (12 + Math.floor(cityPop() / 2)) * n };
}
function cityBuildFactor() {
  return (100 - 8 * Math.min(5, s.city.crew.build)) / 100;
}
function cityExtra(key) {
  const base = { food: 108, wood: 95, iron: 68, gold: 60 }[key];
  return Math.round(base * (1 + 0.18 * (s.lv[citySites[key]] - 1) + 0.12 * s.era));
}
function cityProduction(out) {
  const gross = { ...out };
  for (const key of cityTrades) gross[key] = (gross[key] || 0) + cityExtra(key) * s.city.crew[key];
  return gross;
}

function cityRank(key) {
  return cityRanks.filter((level) => s.city.orders[key] >= level).length - 1;
}

function cityOrder(key) {
  const crew = Math.min(4, s.city.crew[key]);
  const cost = {
    food: { wood: 4 + crew * 2 },
    wood: { food: 4 + crew * 2 },
    iron: { food: 4 + crew, wood: 3 + crew },
    gold: { wood: 7 + crew * 2 },
  }[key];
  const base = { food: 21, wood: 21, iron: 15, gold: 13 }[key];
  const skill = 1 + 0.13 * cityRank(key) + 0.1 * (s.lv[citySites[key]] - 1) + 0.14 * s.era;
  const reward = Math.round(base * (1 + 0.62 * crew) * skill);
  const total = (36 - Math.min(5, s.city.crew.build) * 2) * 1000;
  return { key, cost, crew, reward, total };
}

// Ein abgeschlossener Einsatz wird genau einmal verbucht, auch nach dem Laden.
// Die Prämie steht beim Start fest. Dadurch kann ein Gebäudeausbau während des
// Einsatzes die bereits zugesagte Menge nicht verändern.
function cityEndShift() {
  const c = s.city;
  const { key, reward } = c.shift;
  c.shift = null;
  c.orders[key]++;
  s.res[key] += reward;
  const text = 'Einsatz abgeschlossen · +' + reward + ' ' + goods[key];
  addLog(text);
  notify(text, key);
}

function cityTick(ms) {
  if (!(ms > 0 && Number.isFinite(ms))) return;
  const c = s.city;
  // produce() hat die Bruttoernte für den ganzen Zeitraum schon verbucht.
  // Nur Nahrung hängt dynamisch von Einzügen und einer Lieferung ab.
  const gross = production().food;
  const before = c.pop;
  const cap = cityCapacity();
  s.res.food = Math.max(0, s.res.food - (gross * ms) / cityHour);
  let left = ms;
  while (left > 0) {
    const rate = (gross - cityUsePerHour()) / cityHour;
    const reserve = cityReserve();
    const growthTime = cityGrowthMs();
    let span = Math.min(left, c.shift?.left ?? Infinity);
    // Bei leerer Speisekammer beginnt die Zuzugszeit erst, wenn die nächste
    // Mahlzeit für alle gesichert ist. Auch der umgekehrte Fall zählt anteilig.
    const short = Math.max(0, reserve - s.res.food);
    const wait = short === 0 ? 0 : rate > 0 ? short / rate : Infinity;
    const fedUntil = rate < 0 ? Math.max(0, (s.res.food - reserve) / -rate) : Infinity;
    if (c.pop < cap) {
      const arrival = wait + (1 - c.growth) * growthTime;
      if (arrival <= fedUntil) span = Math.min(span, arrival);
      const fed = Math.max(0, Math.min(span, fedUntil) - wait);
      c.growth += fed / growthTime;
    }
    s.res.food = Math.max(0, s.res.food + rate * span);
    if (c.growth >= 1 - 1e-10 && c.pop < cap) {
      c.pop++;
      c.growth = 0;
    }
    if (c.shift) {
      c.shift.left -= span;
      if (c.shift.left < 1e-6) cityEndShift();
    }
    left -= span;
  }
  if (c.pop !== before) {
    const n = c.pop - before;
    const text =
      n === 1 ? 'Neu zugezogen · 1 freie Arbeitskraft' : 'Neu zugezogen · ' + n + ' freie Arbeitskräfte';
    addLog(text);
    notify(text, 'food');
  }
}

function cityAssign(key, delta) {
  if (!cityJobs.includes(key)) return;
  const crew = s.city.crew;
  const value = crew[key] + delta;
  if (value < cityLocked(key) || value > cityRoom(key) || (delta > 0 && cityFree() < delta)) return;
  crew[key] = value;
}

// Das Verteilen ändert nur die noch unbeschäftigten Personen. Ein zweiter
// Befehl für eine vollständige Neuverteilung ist dadurch nicht erforderlich.
function cityDistribute() {
  const priorities = ['food', 'wood', 'iron', 'gold', 'build'];
  const weights = [3, 3, 2, 2, 1];
  while (cityFree() > 0) {
    let pick = '',
      best = Infinity;
    priorities.forEach((key, i) => {
      const crew = s.city.crew[key];
      const score = crew / weights[i];
      if (score < best && crew < cityRoom(key)) {
        best = score;
        pick = key;
      }
    });
    if (!pick) break;
    cityAssign(pick, 1);
  }
}

function cityAct(k) {
  const c = s.city;
  const [action, key] = String(k).split('-');
  switch (action) {
    case 'tab':
      if (['crew', 'supply', 'shift'].includes(key)) openPanel('city', key);
      break;
    case 'more':
      cityAssign(key, 1);
      break;
    case 'less':
      cityAssign(key, -1);
      break;
    case 'auto':
      cityDistribute();
      break;
    case 'ration':
      if (['0', '1', '2'].includes(key)) c.ration = Number(key);
      break;
    case 'invite': {
      const count = cityArrivalCount();
      if (count && pay(cityArrivalCost())) {
        c.pop += count;
        const text = count === 1 ? 'Eine Person ist eingezogen.' : 'Zwei Personen sind eingezogen.';
        addLog(text);
        notify(text, 'food');
      }
      break;
    }
    case 'send': {
      if (!cityTrades.includes(key) || c.shift || !c.crew[key]) break;
      const { cost, ...order } = cityOrder(key);
      if (pay(cost)) c.shift = { ...order, left: order.total };
      break;
    }
  }
}

// Anzeige und Bedienung
function cityBadge() {
  const hint = cityFree() ? cityFree() + ' frei' : 'alle beschäftigt';
  return cmd(
    'open:city',
    icon('users', 17) + '<span data-city-count>' + cityPop() + ' / ' + cityCapacity() + '</span>',
    'city-badge',
    'Stadtverwaltung · ' + cityPop() + ' Einwohner · ' + hint,
  );
}
function cityJobName(key) {
  return {
    food: s.era === 0 ? 'Sammler' : 'Erntehelfer',
    wood: s.era === 0 ? 'Holzsammler' : 'Holzfäller',
    iron: 'Handwerker',
    gold: 'Händler',
    build: 'Bautrupp',
  }[key];
}
function cityJobPic(key) {
  return pic(key === 'build' ? 'tools' : key);
}
function cityFormat(n) {
  return (n < 0 ? '−' : '+') + fmt(Math.abs(n));
}
function cityJobYield(key, crew) {
  return key === 'build' ? '−' + 8 * crew + ' % Bauzeit' : '+' + fmt(cityExtra(key) * crew) + ' / h';
}
function cityHouse(id) {
  const key = cityJobs.find((k) => citySites[k] === id);
  if (!key) return '';
  const count = s.city.crew[key];
  return cmd(
    'open:city',
    icon('users', 16) +
      '<span>' +
      cityJobName(key) +
      ' · ' +
      count +
      ' / ' +
      cityRoom(key) +
      '</span>' +
      '<b>' +
      (count ? cityJobYield(key, count) : 'Zuteilen') +
      '</b>' +
      icon('chevron-right', 15),
    'city-house',
    'Berufe verwalten',
  );
}
function cityClock(ms) {
  const secs = Math.max(0, Math.ceil(ms / 1000));
  if (secs >= 3600) return Math.floor(secs / 3600) + ' h ' + Math.floor((secs % 3600) / 60) + ' min';
  return secs < 60 ? secs + ' s' : Math.floor(secs / 60) + ' min ' + String(secs % 60).padStart(2, '0') + ' s';
}
function cityGrowthHint() {
  if (cityPop() >= cityCapacity()) return 'Alle Plätze belegt';
  if (s.res.food < cityReserve()) return 'Zuzug ab ' + cityReserve() + ' ' + goods.food;
  return 'Zuzug in ' + cityClock((1 - s.city.growth) * cityGrowthMs());
}
function cityHeader(rates) {
  const net = rates.food - cityUsePerHour();
  const status = (title, graphic, value, tone = '') =>
    '<div class="city-stat ' +
    tone +
    '">' +
    graphic +
    '<span><strong>' +
    value +
    '</strong><small>' +
    title +
    '</small></span></div>';
  return (
    '<div class="city-census">' +
    status('Einwohner', icon('users', 24), cityPop() + ' / ' + cityCapacity()) +
    status('Stimmung', icon('heart', 23), cityMorale() + ' %') +
    status(goods.food + ' / h', pic('food'), cityFormat(net), net >= 0 ? 'is-good' : 'is-bad') +
    '<div class="city-arrivals">' +
    icon('footprints', 16) +
    '<span data-city-growth>' +
    cityGrowthHint() +
    '</span>' +
    meter(cityPop() >= cityCapacity() ? 1 : s.city.growth, 1, 'green') +
    '</div></div>'
  );
}
function cityTabs(current) {
  return (
    '<div class="city-tabs">' +
    [
      ['crew', 'users', 'Berufe'],
      ['supply', 'wheat', 'Versorgung'],
      ['shift', 'timer', 'Einsätze'],
    ]
      .map(([key, image, name]) =>
        cmd(
          'city:tab-' + key,
          icon(image, 16) + name + (key === 'shift' && s.city.shift ? '<i></i>' : ''),
          '',
          '',
          false,
          'aria-pressed="' + (current === key) + '"',
        ),
      )
      .join('') +
    '</div>'
  );
}
function cityWorkPanel() {
  const free = cityFree();
  const heading =
    free === 0 ? 'Alle beschäftigt' : free + (free === 1 ? ' freie Arbeitskraft' : ' freie Arbeitskräfte');
  const role = (key) => {
    const n = s.city.crew[key],
      max = cityRoom(key),
      locked = cityLocked(key);
    const label = cityJobName(key);
    const sub =
      key === 'build' ? 'Je 8 % kürzere Bauzeit' : 'Je +' + cityExtra(key) + ' ' + goods[key] + ' /&nbsp;h';
    const info = '<span><b>' + label + '</b><small>' + sub + '</small></span>';
    const go = cmd(
      'house:' + citySites[key],
      cityJobPic(key) + info + icon('chevron-right', 14),
      'city-go',
      buildings[citySites[key]].name + ' öffnen',
    );
    return (
      '<div class="city-job">' +
      go +
      '<span class="city-yield">' +
      (n ? cityJobYield(key, n) : 'Unbesetzt') +
      (locked ? '<small>' + locked + ' im Einsatz</small>' : '') +
      '</span>' +
      '<div class="city-stepper">' +
      cmd('city:less-' + key, icon('minus', 15), '', label + ' abziehen', n <= locked) +
      '<span>' +
      n +
      '<small> / ' +
      max +
      '</small></span>' +
      cmd('city:more-' + key, icon('plus', 15), '', label + ' zuteilen', !free || n >= max) +
      '</div></div>'
    );
  };
  return (
    '<div class="city-line"><h3>' +
    heading +
    '</h3>' +
    btn('city:auto', 'Freie verteilen', '', !free) +
    '</div>' +
    '<div class="city-joblist">' +
    cityJobs.map(role).join('') +
    '</div>' +
    '<p class="city-advice">' +
    (free
      ? 'Mit + teilst du eine Person zu. Ein Klick auf den Beruf öffnet das zugehörige Gebäude.'
      : 'Zieh eine Person mit − ab und teile sie mit + neu zu. Der Bautrupp beschleunigt neue Bauvorhaben.') +
    '</p>'
  );
}
function cityFoodHint(rates) {
  const deficit = cityUsePerHour() - rates.food;
  if (deficit <= 0) return 'Die Ernte deckt den Bedarf.';
  if (s.res.food <= 0) return 'Vorrat leer. Teile mehr Leute für die Ernte ein.';
  return 'Vorrat für ' + cityClock((s.res.food * cityHour) / deficit) + '.';
}
function citySupplyPanel(rates) {
  const count = cityArrivalCount();
  const price = cityArrivalCost();
  const toUse = cityUsePerHour();
  const ration = (r, i) =>
    cmd(
      'city:ration-' + i,
      '<b>' +
        r.title +
        '</b><span>' +
        r.food * cityPop() +
        ' / h</span>' +
        '<small>' +
        (r.morale ? cityFormat(r.morale) + ' Stimmung' : 'Grundbedarf') +
        '</small>',
      '',
      '',
      false,
      'aria-pressed="' + (s.city.ration === i) + '"',
    );
  const housing = 8 + s.era * 4;
  return (
    '<div class="city-line"><h3>Verpflegung</h3>' +
    cmd(
      'open:storage',
      pic('food') + '<span data-city-food>' + fmt(s.res.food) + '</span> im Lager ' + icon('chevron-right', 15),
      'city-link',
    ) +
    '</div><div class="city-rations">' +
    cityRations.map(ration).join('') +
    '</div><p class="city-advice"><b>Ernte +' +
    fmt(rates.food) +
    ' / h · Bedarf ' +
    fmt(toUse) +
    ' / h</b> <span data-city-stock>' +
    cityFoodHint(rates) +
    '</span></p>' +
    '<div class="city-housing"><h3>Wohnraum <span>' +
    (cityCapacity() - cityPop()) +
    ' Plätze frei</span></h3><div class="city-sources"><span>Grundplätze <b>' +
    housing +
    '</b></span><span>' +
    buildings.hall.name +
    ' <b>+' +
    (s.lv.hall - 1) * 2 +
    '</b></span><span>Viertel <b>+' +
    cityPlotBonus('housing') +
    '</b></span></div>' +
    '<p class="city-advice">Gute Stimmung beschleunigt den Zuzug. Halte dafür ' +
    cityReserve() +
    ' ' +
    goods.food +
    ' im Lager. Für bessere Stimmung baue ' +
    buildings.pub.name +
    ' und ' +
    buildings.farm.name +
    ' aus.</p>' +
    (count
      ? '<div class="city-line">' +
        bundle(price, true) +
        primary('city:invite', (count === 2 ? '2 Personen' : '1 Person') + ' einladen', !canPay(price)) +
        '</div>'
      : '<div class="city-line"><span>Für weiteren Zuzug brauchst du Platz.</span>' +
        btn('house:hall', buildings.hall.name) +
        '</div>') +
    '</div>'
  );
}
function cityShiftName(key) {
  return {
    food: s.era ? 'Ernte einholen' : 'Beeren sammeln',
    wood: 'Holz schlagen',
    iron: s.era ? 'Erz abbauen' : 'Steine brechen',
    gold: 'Waren tauschen',
  }[key];
}
function cityShiftPanel() {
  const shift = s.city.shift;
  const intro = shift
    ? '<div class="city-expedition"><span>' +
      cityShiftName(shift.key) +
      ' ' +
      bundle({ [shift.key]: shift.reward }) +
      '</span><b data-city-timer>' +
      cityClock(shift.left) +
      '</b>' +
      meter(shift.total - shift.left, shift.total, 'green') +
      '</div>'
    : '<p class="city-advice">Schick bis zu vier Leute auf einen Einsatz. Ihr normaler Ertrag läuft weiter. Du kannst sie nach ihrer Rückkehr neu zuteilen.</p>';
  const job = (key) => {
    const plan = cityOrder(key),
      rank = cityRank(key),
      n = s.city.orders[key],
      next = cityRanks[rank + 1];
    const label = shift?.key === key ? 'Unterwegs' : plan.crew ? cityClock(plan.total) : 'Zuteilen';
    const action = plan.crew
      ? btn(
          'city:send-' + key,
          (shift?.key === key ? '' : icon('play', 13)) + label,
          '',
          !!shift || !canPay(plan.cost),
          cityShiftName(key) + ' · ' + label,
        )
      : btn('city:tab-crew', label);
    const progress = next ? n + ' / ' + next : 'Maximum';
    return (
      '<div class="city-shift">' +
      cityJobPic(key) +
      '<span><b>' +
      cityShiftName(key) +
      '</b><small>Rang ' +
      (rank + 1) +
      ' · ' +
      progress +
      '</small></span>' +
      '<span class="city-team">' +
      icon('users', 15) +
      plan.crew +
      '</span>' +
      '<span class="city-price">' +
      (plan.crew
        ? bundle(plan.cost, true) + icon('arrow-right', 15) + bundle({ [key]: plan.reward })
        : '<small>Niemand zugeteilt</small>') +
      '</span>' +
      action +
      '</div>'
    );
  };
  return (
    intro +
    '<div class="city-joblist">' +
    cityTrades.map(job).join('') +
    '</div>' +
    '<p class="city-advice">Jeder höhere Rang erhöht den Ertrag dieses Einsatzes um 13 % des Grundwerts. Pro Person im Bautrupp sparst du zwei Sekunden.</p>'
  );
}
function cityStamp() {
  return JSON.stringify([
    cityPop(),
    cityCapacity(),
    cityMorale(),
    s.city.shift?.key,
    s.res.food < cityReserve(),
    canPay(cityArrivalCost()),
    ...cityTrades.map((k) => canPay(cityOrder(k).cost)),
  ]);
}
let lastCityStamp = '';
function cityPanel(current = '') {
  const rates = production();
  const tab = ['supply', 'shift'].includes(current) ? current : 'crew';
  const content =
    tab === 'crew' ? cityWorkPanel() : tab === 'supply' ? citySupplyPanel(rates) : cityShiftPanel();
  lastCityStamp = cityStamp();
  const links =
    '<div class="city-links">' +
    cmd('open:plots', icon('house', 17) + ' Bauviertel ' + icon('chevron-right', 15)) +
    cmd('open:era', icon('book-open', 17) + ' Forschung ' + icon('chevron-right', 15)) +
    '</div>';
  return [
    'Stadtverwaltung',
    buildings.hall.icon,
    '<div class="city-board">' + cityHeader(rates) + cityTabs(tab) + content + links + '</div>',
    'city-dialog',
  ];
}
function cityRefresh() {
  const live = (selector, value) => {
    const target = document.querySelector(selector);
    if (target && target.textContent !== value) target.textContent = value;
  };
  live('[data-city-count]', cityPop() + ' / ' + cityCapacity());
  if (!document.querySelector('.city-board')) return;
  if (lastCityStamp !== cityStamp()) {
    renderDialog();
    return;
  }
  live('[data-city-growth]', cityGrowthHint());
  live('[data-city-food]', fmt(s.res.food));
  if (document.querySelector('[data-city-stock]')) live('[data-city-stock]', cityFoodHint(production()));
  const arrival = document.querySelector('.city-arrivals .meter i');
  if (arrival) arrival.style.width = (cityPop() >= cityCapacity() ? 100 : 100 * s.city.growth) + '%';
  const shift = s.city.shift;
  if (!shift) return;
  live('[data-city-timer]', cityClock(shift.left));
  const bar = document.querySelector('.city-expedition .meter i');
  if (bar) bar.style.width = 100 * (1 - shift.left / shift.total) + '%';
}
