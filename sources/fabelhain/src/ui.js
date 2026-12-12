import {
  CREATURES as C,
  TYPES as T,
  waveAt,
  STORY,
  training,
  BIOMES,
  MODES,
  RELICS,
  STARS,
  RATES,
  SLOTS,
  FIELD,
  bonusLabel,
  traits,
} from './data.js';
import * as G from './game.js';
import { options } from './storage.js';
import { shortcut } from './preferences.js';
import { gearImg } from './forge.js';
import { ITEMS } from './gear.js';
import { inspectFighter } from './combat.js';
import { skillText, bossPhases, phaseNames } from './skills.js';
import { icon as I } from './icons.js';
import { $, img, relicImg } from './media.js';
export const stars = (n = 1) => `<span class="stars">${I('star').repeat(n)}</span>`;
export const money = (n) => `<span class="money">${I('coin')}${n}</span>`;
export const traitTag = (id, title = true) =>
  `<span class="tag" style="--trait:${T[id].color}">${I('t' + id)}${title ? `<span>${T[id].name}</span>` : ''}</span>`;
export const tags = (c) => `<div class="tags">${traitTag(c.element)}${traitTag(c.role)}</div>`;
export function hearts(s) {
  const total = MODES[s.mode].hearts;
  return `<span class="hearts" aria-label="${s.hearts} von ${total} Herzen">${Array.from({ length: total }, (_, i) => I('heart', i < s.hearts ? '' : 'lost')).join('')}</span>`;
}
export function iconBtn(key, action, label, cls = '', attrs = '') {
  return `<button type="button" class="icon-btn ${cls}" data-act="${action}" aria-label="${label}" data-hint="${label}" ${attrs}>${I(key)}</button>`;
}
export const artStyle = (c) =>
  `--type:${T[c.element].color};--hue:${['#b4442b', '#197bc4', '#428245', '#bc7915', '#763ebe', '#a86329'][c.element]};--base:${['#401925', '#102c5d', '#0e3734', '#55291b', '#301947', '#392532'][c.element]};--edge:${['#e1c276', '#afbdcc', '#62d8bd', '#6fa5fa', '#c786ff'][c.cost]}`;
export function traitRows(s) {
  const list = traits(s.roster)
    .filter((t) => t.count)
    .sort((a, b) => b.tier - a.tier || b.count - a.count || a.id - b.id);
  return list
    .map((t) => {
      const next = t.steps[t.tier] || t.steps[2];
      return `<button class="trait-row ${t.tier ? 'lit' : ''}" style="--t:${t.color}" data-act="trait" data-v="${t.id}" data-trait="${t.id}" aria-label="${t.name} ${t.count} von ${next}">
    <span class="trait-icon">${I('t' + t.id)}</span><span class="trait-name">${t.name}</span>
    <span class="counter">${t.count}<small>/${next}</small></span></button>`;
    })
    .join('');
}
export function top(s) {
  const wave = waveAt(s.wave),
    bg = BIOMES[wave.biome];
  const stage = s.wave % 5;
  const points = Array.from(
    { length: 5 },
    (_, i) =>
      `<span class="step ${i === stage ? 'now' : i < stage ? 'past' : ''}">${i === 4 ? I('crown') : i < stage ? I('check') : '<i></i>'}</span>`
  ).join('');
  $('hud').innerHTML =
    `<button class="brand" data-act="map" aria-label="Fabelhain, Reiseverlauf. ${s.hearts} ${s.hearts === 1 ? 'Herz' : 'Herzen'}" data-hint="Reiseverlauf">
  ${I('crest')}<span><strong>Fabelhain</strong>${hearts(s)}</span></button>
  <button class="chapter ${wave.boss ? 'boss' : ''}" data-act="map" aria-label="Welle ${s.wave + 1}${s.wave >= STORY ? ' im Endlosmodus' : ' von 15'}, ${bg.name}. Karte öffnen" data-hint="${wave.name} · Reiseverlauf">
  <span class="plaque"><span class="area">${bg.name}</span><span class="wave">${wave.boss ? I('crown') : ''}Welle ${s.wave + 1}<small>${s.wave >= STORY ? ' · ∞' : ' / 15'}</small></span></span>
  <span class="steps">${points}</span></button>
  <nav>${iconBtn('book', 'book', 'Monsterbuch', 'book') + iconBtn('help', 'help', 'Spielregeln', 'help') + iconBtn(options.mute ? 'mute' : 'speaker', 'mute', options.mute ? 'Ton einschalten' : 'Ton aus', 'sound') + iconBtn('gear', 'options', 'Einstellungen')}</nav>`;
  $('traits').innerHTML =
    `<div class="panel synergies"><button class="panel-title" data-act="alltraits">${I('formation')}Synergien</button><div class="trait-list">${traitRows(s) || '<small>Setze Monster ein</small>'}</div></div>`;
  $('traits').className = traits(s.roster).filter((t) => t.count).length > 7 ? 'crowded' : '';
}
function kit(s) {
  const items = s.bag,
    limit = items.length > 6 ? 5 : 6;
  const gears = items
    .slice(0, limit)
    .map(
      (id, i) =>
        `<button class="quick-item ${ITEMS[id].parts ? 'crafted' : ''}" data-gear-index="${i}" data-act="bag-item" data-v="${i}" aria-label="${ITEMS[id].name} in der Schmiede öffnen">${gearImg(id)}</button>`
    )
    .join('');
  return `<section class="panel toolkit">
  <button class="panel-title" data-act="forge">${I('bag')}Schmiede</button>
  ${items.length ? `<div class="quick-grid q${items.length}">${gears}${items.length > 6 ? `<button class="quick-item more" data-act="forge">+${items.length - limit}</button>` : ''}</div>` : '<div class="kit-empty">Tasche leer</div>'}
  <button class="steel kit-open" data-act="forge" data-hint="Ausrüsten und kombinieren (${shortcut(options.keys, 'forge')})">${items.length ? 'Ausrüsten' : 'Öffnen'} ${I('right')}</button>
  ${
    s.relics.length
      ? `<button data-act="relics" class="kit-relics" aria-label="${s.relics.length} Relikte">
   ${s.relics
     .slice(-3)
     .map((id) => `<span data-relic="${id}">${relicImg(id)}</span>`)
     .join('')}${s.relics.length > 3 ? '<b>+' + (s.relics.length - 3) + '</b>' : '<b>Relikte</b>'}
  </button>`
      : ''
  }</section>`;
}
const slotIcons = (gear = []) =>
  Array.from({ length: 3 }, (_, i) => `<span>${gear[i] == null ? I('plus') : gearImg(gear[i])}</span>`).join(
    ''
  );
export function right(s, selected, battle = false) {
  const u = selected != null ? G.byUid(s, selected) : null;
  if (u && !battle) {
    const c = C[u.id],
      stats = inspectFighter(s, u),
      bench = u.pos >= FIELD;
    $('right').innerHTML = `<div class="panel selection">
   <div class="sel-top"><button class="tiny" data-act="unit" data-v="${u.uid}" aria-label="Eigenschaften">${I('info')}</button>${stars(u.star)}<button class="tiny" data-act="clear" aria-label="Auswahl aufheben">${I('close')}</button></div>
   <button data-act="unit" data-v="${u.uid}" class="sel-avatar" style="${artStyle(c)}">${img(c.id, u.star)}<b>${c.name}</b></button>${tags(c)}
   <button class="sel-figures" data-act="unit" data-v="${u.uid}" aria-label="Alle Werte von ${c.name}">
    <span>${I('heart')}${stats.max}</span><span>${I('shield')}${stats.shield}</span><span>${I('attack')}${stats.atk}</span>
   </button>
   <button class="sel-gear" data-act="forge" data-v="${u.uid}" aria-label="${c.name} ausrüsten"><span class="gear-row">${slotIcons(u.gear)}</span>${I('bag')}<b>Ausrüsten</b></button>
   <div class="sel-actions"><button class="steel" data-act="switch">${I('swap')}${bench ? 'Aufstellen' : 'Auf die Bank'}</button>
   <button class="steel sell" data-act="sell">Verkaufen ${money(G.saleValue(u))}</button></div>
   <span class="pick-note">Feld zum Versetzen oder Tauschen wählen</span></div>`;
  } else if (!battle) $('right').innerHTML = kit(s);
  else if (s.relics.length) {
    $('right').innerHTML =
      `<div class="panel trinkets"><button class="panel-title" data-act="relics">Relikte</button>${s.relics
        .slice(-4)
        .map(
          (id) =>
            `<button class="trinket" data-act="relics" data-relic="${id}" aria-label="${RELICS[id].name}">${relicImg(id)}</button>`
        )
        .join('')}</div>`;
  } else $('right').innerHTML = '';
  if (battle) $('status').innerHTML = '';
  else
    $('status').innerHTML =
      `<div class="mobile-panel">${iconBtn('formation', 'alltraits', 'Synergien', 'mobile-traits')}${iconBtn('bag', 'forge', 'Schmiede · Ausrüsten', 'mobile-forge', `data-count="${s.bag.length}"`)}</div>`;
}
export function speed() {
  return `<div class="speed" role="group" aria-label="Kampftempo">${[1, 2, 3].map((n) => `<button data-act="speed" data-v="${n}" aria-pressed="${options.speed === n}" aria-label="${n}-faches Kampftempo">${n}×</button>`).join('')}</div>`;
}
export function bench(s, selected, undo, battle = false) {
  const count = G.active(s).length;
  $('bench').innerHTML =
    `<div class="team-box"><button data-act="team" class="team" aria-label="Dein Team, ${count} von ${G.cap(s)}">${I('team')}<span>Team</span> <b>${count}<em>/${G.cap(s)}</em></b></button>
 ${undo && !battle ? iconBtn('undo', 'undo', 'Rückgängig (' + shortcut(options.keys, 'undo') + ')', 'undo') : ''}</div>
 <div class="bench-row" aria-label="Bank">${Array.from({ length: SLOTS }, (_, i) => {
   const pos = i + FIELD,
     u = G.find(s, pos);
   return `<button class="slot ${u ? 'has' : ''} ${u && u.uid === selected ? 'picked' : ''}" data-slot="${pos}" aria-label="Bank ${i + 1}${u ? ', ' + C[u.id].name + ' Stufe ' + u.star : ', frei'}" ${u ? 'data-uid="' + u.uid + '"' : ''} ${battle ? 'disabled' : ''}>
 ${u ? img(u.id, u.star) + stars(u.star) + (u.gear?.length ? `<span class="slot-gear">${I('bag')}${u.gear.length}</span>` : '') : I('paw')}</button>`;
 }).join('')}</div> <div class="tempo">${speed()}</div>`;
}
export function shopCard(s, id, slot) {
  if (id === null) return `<div class="sold" aria-label="Verkauft">${I('check')}<small>Gekauft</small></div>`;
  const c = C[id],
    pair = G.owned(s, id) === 2,
    poor = s.gold < c.cost,
    full = !G.fits(s, id);
  return `<div class="offering ${pair ? 'pair' : ''} ${poor || full ? 'poor' : ''}" style="${artStyle(c)}" data-preview="${slot}">
 <button class="card" data-act="buy" data-v="${slot}" aria-label="${c.name} kaufen, ${c.cost} Gold${pair ? ', entwickelt sich sofort' : ''}" aria-disabled="${poor || full}">
 <div class="card-scene"><div class="shine"></div>${img(id, 1, 'portrait')}</div>
 <span class="price">${money(c.cost)}</span>${pair ? `<span class="evolve">${I('up') + I('up')}</span>` : ''}
 <div class="card-caption"><b>${c.name}</b>${tags(c)}</div></button>
 <button class="card-more" data-act="inspect" data-v="${slot}" aria-label="${c.name} ansehen">${I('info')}</button></div>`;
}
export function shop(s) {
  const need = G.levelCost(s),
    bar = need ? (s.xp / need) * 100 : 100,
    n = G.rollCost(s),
    squad = G.active(s);
  $('dock').className = 'shop';
  $('dock').innerHTML = `<div class="economy">
  <button class="wealth" data-act="income" data-hint="Gold und Zinsen">${money(s.gold)}<span class="gain">+${G.income(s)}</span></button>
  <button class="level" data-act="odds" aria-label="Stufe ${s.level} · Chancen im Shop">
   <span>Stufe ${s.level}</span><small>${need ? s.xp + ' / ' + need + ' EP' : '+' + training(s) + ' %'}</small><div class="meter"><i style="width:${bar}%"></i></div></button>
  <button class="xp-btn steel" data-act="xp" data-hint="${need ? '4 EP kaufen' : 'Training · +3 % LP und Angriff'} (${shortcut(options.keys, 'xp')})" aria-disabled="${s.gold < 4}">${I(need ? 'xp' : 'up')}<span>${need ? '+4 EP' : 'Training'}</span>${money(4)}</button>
 </div>
 <div class="market" aria-label="Monster kaufen">${s.shop.map((id, i) => shopCard(s, id, i)).join('')}</div>
 <div class="action-box">
  <div class="shop-controls"><button class="steel re-roll" data-act="roll" data-hint="Shop erneuern (${shortcut(options.keys, 'roll')})" aria-disabled="${s.gold < n}">${I('refresh')}<span>Erneuern</span> ${n ? money(n) : '<b>Gratis</b>'}</button>
  ${iconBtn(s.locked ? 'lock' : 'unlock', 'lock', s.locked ? 'Shop entsperren' : 'Angebot für die nächste Welle behalten', 'steel locker', `aria-pressed="${s.locked}"`)}</div>
  <button class="gold fight" data-act="fight" aria-disabled="${!squad.length}">${I('play')}Kampf starten</button>
 </div>`;
}
export function battleDock(units) {
  $('dock').className = 'battle';
  $('dock').innerHTML =
    `<div class="fight-clock"><div>${I('clock')} <b id="timer">0,0 s</b></div><div class="team-lives"><span id="living"></span></div></div>
 <div class="live-group"><div class="live-title">Dein Team <span>Schaden</span></div><div class="live-units">${units
   .filter((u) => !u.enemy)
   .map(
     (u) =>
       `<button class="live-unit" data-act="unit" data-v="${u.uid}" aria-label="${C[u.id].name}, aktuelle Werte" id="live${u.uid}" style="${artStyle(C[u.id])}">${img(u.id, u.star)}<b>0</b><div class="meter"><i></i></div></button>`
   )
   .join('')}</div></div>
 <div class="action-box play-box"><button class="steel" data-act="skip">${I('next')}Überspringen</button><button class="gold" data-act="pause" id="pause">${I('pause')}Pause</button></div>`;
}
export function updateBattle(b) {
  const u = b.units.filter((u) => !u.enemy);
  const max = Math.max(1, ...u.map((i) => i.damage));
  $('timer').textContent = (Math.min(b.t, b.report.time) / 1000).toFixed(1).replace('.', ',') + ' s';
  $('living').textContent =
    u.filter((x) => x.hp > 0).length + ' gegen ' + b.units.filter((x) => x.enemy && x.hp > 0).length;
  for (const x of u) {
    const el = $('live' + x.uid);
    if (!el) continue;
    el.querySelector('b').textContent = x.damage;
    el.querySelector('i').style.width = (x.damage / max) * 100 + '%';
    el.classList.toggle('out', x.hp <= 0);
  }
}
const percent = (n) => Math.round(100 * n) + ' %';
const compactNumber = (n) => (n >= 100000 ? Math.round(n / 1000) + 'k' : n.toLocaleString('de-DE'));
export function infoCard(unit, s, offer = false, mode = '') {
  const { id } = unit,
    c = C[id],
    count = G.owned(s, id);
  let u = unit,
    upgrade = false;
  const member = unit.uid > 0 ? G.byUid(s, unit.uid) : null;
  if (offer) {
    const ps = { ...s, roster: s.roster.map((x) => ({ ...x })), bag: [...s.bag] };
    const next = G.add(ps, id);
    u = inspectFighter(ps, next?.unit || unit);
    upgrade = !!next?.merges;
  } else if (unit.max === undefined) {
    u = inspectFighter(unit.uid ? s : { ...s, roster: [], training: 0, relics: [], wave: 0 }, unit);
  }
  const star = u.star || 1,
    power = STARS[star],
    next = T[T[c.element].strong],
    live = mode === 'live';
  const n = compactNumber;
  const metric = (icon, text, value, more = false) =>
    `<span class="${more ? 'buff' : ''}">${I(icon)}<b>${value}</b><small>${text}</small></span>`;
  const superpower = c.role === 9 ? u.support : u.skill;
  const worn = member?.gear || [];
  const state = live && u.hp !== u.max ? n(u.hp) + '/' + n(u.max) : n(u.max);
  const hit = u.weak > unit.now ? Math.round(u.atk * 0.75) : u.atk;
  const effects = [
    u.stun > unit.now ? 'Betäubt' : '',
    u.burn > unit.now ? 'Brennt' : '',
    u.haste > unit.now ? 'Tempo +35 %' : '',
    u.weak > unit.now ? 'Angriff −25 %' : '',
  ].filter(Boolean);
  const showEffects = effects.length ? `<span class="effects">${effects.join(' · ')}</span>` : '';
  return `<div class="unit-info" style="${artStyle(c)}">
 <div class="info-heading"><span class="headshot">${img(id, star)}</span><div><h3>${c.name} ${c.boss ? I('crown') : stars(star)}</h3>${tags(c)}${showEffects}</div></div>
 <div class="statline extended">
 ${metric('heart', 'Leben', state, u.max > Math.round(c.hp * power))}
 ${metric('shield', 'Schild', n(u.shield), u.shield > 0)}
 ${metric('attack', 'Angriff', n(hit), hit > Math.round(c.atk * power))}
 ${metric('clock', 'Pro Sek.', (1000 / u.delay).toFixed(2).replace('.', ','), u.delay < c.delay)}
 ${metric('spark', 'Fähigkeit', percent(superpower), superpower > 1)}
 ${metric('gem', 'Mana', u.mana + '/100', u.mana > 8)}
 ${metric('range', 'Reichw.', u.range)}
 ${metric('bolt', 'Kritisch', u.crit + ' %', u.crit > 0)}
 </div>
 <div class="stat-foot"><span>+${u.energy} Mana je Angriff</span><span>${u.drain ? 'Lebensraub ' + u.drain + ' %' : Math.round((1000 * hit) / u.delay) + ' Schaden/s'}</span></div>
 <div class="power"><b>${I('spark')}${c.spell}</b><p>${skillText(u)}</p></div>
 ${worn.length ? `<div class="info-gear">${worn.map((i) => `<span>${gearImg(i)}${ITEMS[i].name}</span>`).join('')}</div>` : ''}
 ${live ? `<div class="stat-foot live-info"><span>${u.casts}× gewirkt</span><span>${n(u.damage)} Schaden</span><span>${n(u.healing)} Heilung</span></div>` : ''}
 <div class="advantage">+25 % Schaden gegen ${traitTag(next.id)}</div>
 ${offer ? `<div class="owned">${upgrade ? 'Nach dem Kauf ' + stars(star) : 'Basisformen im Kader · ' + count + '/3'}</div>` : ''}</div>`;
}
export function phaseGuide(id, phase = 0) {
  const names = phaseNames(id);
  return `<div class="phase-guide">${bossPhases(id)
    .map(
      (p, i) =>
        `<div class="${phase === i + 1 ? 'now' : ''}"><b>${['100', '68', '34'][i]} % · ${names[i]}</b><span>${p}</span></div>`
    )
    .join('')}</div>`;
}
export function traitInfo(t) {
  return `<div class="trait-info"><h3>${traitTag(t.id)} <small>${t.count} im Team</small></h3>
 ${t.steps.map((n, i) => `<div class="trait-step ${t.tier === i + 1 ? 'lit' : ''}"><b>${n}</b><span>${bonusLabel(t, i)}</span></div>`).join('')}
 <div class="lineup">${C.filter((c) => !c.wild && (c.element === t.id || c.role === t.id))
   .map((c) => `<span class="${t.contributors.includes(c.id) ? 'owned-portrait' : ''}">${img(c.id)}</span>`)
   .join('')}</div>
 <small>Jede Art zählt einmal. Monster auf der Bank zählen nicht.</small></div>`;
}
export function odds(s) {
  return `<p>Bis Stufe 8 schaltet jede Stufe einen Platz frei. Danach erhöhen 4 Gold im Training die maximalen LP und den Angriff deines Teams um weitere 3 %.</p><p class="training-info">Training +${s.training} % · Endlosbonus +${training(s) - s.training} %</p>
 <table><thead><tr><th>Stufe</th>${[1, 2, 3, 4].map((n) => `<th>${money(n)}</th>`).join('')}</tr></thead><tbody>
 ${RATES.map((a, i) => `<tr class="${s.level === i + 4 ? 'lit' : ''}"><th>${i + 4}</th>${a.map((p) => `<td>${p} %</td>`).join('')}</tr>`).join('')}</tbody></table>
 <p class="muted">Das sind die Grundchancen je Platz. Monster aus deinem Kader tauchen zusätzlich als bevorzugte Angebote auf.</p>`;
}
export function payout(s) {
  return `<div class="earnings"><p>Für je 10 gespartes Gold bekommst du nach einem Sieg 1 Gold Zinsen, höchstens 3.${s.wave === 14 ? ' Nach Welle 15 erhältst du deine Prämie beim Einstieg in den Endlosmodus.' : ''}</p>
 <div>Aktuell ${money(s.gold)}</div>${`<div>Sieg ${money(G.baseIncome(s))}</div><div>Zinsen ${money(G.interest(s))}</div><div class="total">Einkommen ${money(G.income(s))}</div>`}</div>`;
}
