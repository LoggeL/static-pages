import { config, keyPrompt, resetPrompt } from './settings.js';
import { duelPicker } from './duels.js';
import { KEY_BINDINGS } from './keys.js';
import { shortcut } from './preferences.js';
import { forge, gearImg } from './forge.js';
import { ITEMS } from './gear.js';
import { inspectFighter } from './combat.js';
import { CREATURES as C, TYPES as T, waveAt, STORY, BIOMES, MODES, RELICS, FIELD, traits } from './data.js';
import * as G from './game.js';
import { options, journal } from './storage.js';
import { icon as I } from './icons.js';
import { img, relicImg, url } from './media.js';
import {
  money,
  tags,
  traitTag,
  stars,
  hearts,
  infoCard,
  phaseGuide,
  traitInfo,
  odds,
  payout,
  artStyle,
  iconBtn,
} from './ui.js';
export const button = (act, html, cls = 'steel', v, extra = '') =>
  `<button class="${cls}" data-act="${act}" ${v !== undefined ? 'data-v="' + v + '"' : ''} ${extra}>${html}</button>`;
export function panel(title, body, cls = '', canBack = true, subtitle = '') {
  return `<section class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${title}" tabindex="-1">
  <header>${canBack ? iconBtn(canBack === 'back' ? 'left' : 'close', 'back', canBack === 'back' ? 'Zurück' : 'Schließen', 'tiny close') : ''}${subtitle ? `<div class="eyebrow">${subtitle}</div>` : ''}<h2>${title}</h2></header>
  <div class="sheet-inner">${body}</div></section>`;
}
const kicker = (name) => `<h4 class="eyebrow">${name}</h4>`;
const mini = (u, extra = '') =>
  `<span class="mini ${extra}" style="${artStyle(C[u.id])}">${img(u.id, u.star)}${u.star > 1 ? stars(u.star) : ''}</span>`;
const divider = () => '<div class="ornament"><i></i></div>';
const meter = (num, val, cls = '') =>
  `<div class="meter ${cls}"><i style="width:${(100 * num) / Math.max(1, val)}%"></i></div>`;
function rosterLine(units) {
  return `<div class="roster-line">${units.map((u) => button('unit', mini(u) + `<span>${C[u.id].name}</span>`, 'unit-dot', u.uid)).join('')}</div>`;
}
function team(s, units) {
  const board = units.filter((u) => !u.enemy),
    bench = s.roster.filter((u) => u.pos >= FIELD);
  return `${kicker('Auf dem Feld · ' + board.length + ' / ' + G.cap(s))}${rosterLine(board)}${bench.length ? divider() + kicker('Bank · ' + bench.length + ' / 8') + rosterLine(bench) : ''}
 ${divider()}${kicker('Gegner · ' + waveAt(s.wave).name)}${rosterLine(units.filter((u) => u.enemy))}
 ${s.relics.length ? divider() + kicker('Relikte') + button('relics', s.relics.map(relicImg).join(''), 'relic-row') : ''}
 ${s.last ? button('stats', I('stats') + ' Letzter Kampf', 'steel center-btn') : ''}`;
}
function synergies(s, id) {
  const list = traits(s.roster),
    t = list[id];
  return `<div class="choices trait-choices">${[0, 6]
    .map(
      (start, i) =>
        `<div>${list
          .slice(start, i ? 10 : 6)
          .map((x) =>
            button(
              'pick-trait',
              traitTag(x.id) + `<b>${x.count}</b>`,
              'chip ' + (id === x.id ? 'current' : ''),
              x.id
            )
          )
          .join('')}</div>`
    )
    .join('')}</div>
 ${traitInfo(t)}<div class="type-grid">${C.filter((c) => c.cost && (c.role === id || c.element === id))
   .map((c) =>
     button(
       'dex',
       img(c.id) + `<span>${c.name}</span>`,
       'type-member ' + (t.contributors.includes(c.id) ? 'in' : ''),
       c.id
     )
   )
   .join('')}</div>`;
}
function relics(s) {
  return `<p class="intro">Du erhältst fünf Relikte in der Kampagne. Ab Welle 20 kannst du nach jedem Boss ein weiteres wählen, bis alle zwölf aktiv sind. Sie wirken für dein ganzes Team.</p>
  <div class="collection">${[...RELICS]
    .sort((a, b) => Number(s.relics.includes(b.id)) - Number(s.relics.includes(a.id)))
    .map(
      (r) => `<div class="relic-item ${s.relics.includes(r.id) ? 'in' : ''}">${relicImg(r.id)}
  <div><b>${r.name} ${s.relics.includes(r.id) ? I('check') : ''}</b><p>${r.desc}</p></div></div>`
    )
    .join('')}</div>`;
}
export function book(filter = -1) {
  const found = journal.found.filter(Boolean).length;
  return `<div class="book-head"><span>${I('paw')} ${found} von 24 Arten gesammelt</span><div class="book-filters">
 ${button('filter', 'Alle', 'chip ' + (filter === -1 ? 'current' : ''), -1)}
 ${T.slice(0, 6)
   .map((t) =>
     button(
       'filter',
       I('t' + t.id),
       'chip ' + (filter === t.id ? 'current' : ''),
       t.id,
       'aria-label="' + t.name + '"'
     )
   )
   .join('')}</div></div>
 <div class="dex-grid">${C.filter((c) => c.cost && [c.element, -1].includes(filter))
   .map(
     (
       c
     ) => `<button data-act="dex" data-v="${c.id}" class="dex-entry ${journal.found[c.id] ? 'seen' : ''}" style="${artStyle(c)}">
 ${I('t' + c.element)}${img(c.id)}<b>${c.name}</b>${journal.found[c.id] ? stars(journal.found[c.id]) : '<small>' + money(c.cost) + '</small>'}</button>`
   )
   .join('')}</div>
 <p class="muted foot">Die Sterne zeigen deine höchste bisher erreichte Entwicklung. Wähle eine Art für Details.</p>`;
}
function dex(s, id, star) {
  const c = C[id];
  return `<div class="evolution">${[1, 2, 3].map((n) => `<button data-act="stage" data-v="${n}" class="evo-card ${n === star ? 'current' : ''}" style="${artStyle(c)}">${img(id, n)}${stars(n)}<small>${[0, 1, 3, 9][n]}× ${c.name}</small></button>`).join(I('right'))}</div>
 ${infoCard({ id, star }, s)}<div class="desc-row">${money(c.cost)} je Basisform <span>Im Kader · ${G.copies(s, id)} ${G.copies(s, id) === 1 ? 'Basisform' : 'Basisformen'}</span></div>
 <div class="footer-actions">${button('trait', traitTag(c.element) + I('right'), 'steel', c.element)}${button('trait', traitTag(c.role) + I('right'), 'steel', c.role)}</div>`;
}
function map(s, idx, battle) {
  const page = Math.floor(idx / STORY) * STORY,
    w = waveAt(idx);
  const regions = [0, 5, 10].map((i) => BIOMES[waveAt(page + i).biome]);
  const area = BIOMES[w.biome];
  const r = w.reward;
  const reward =
    r === 'relic'
      ? 'Relikt wählen'
      : r === 'friend'
        ? 'Monster anwerben'
        : r === 'end'
          ? 'Endlosmodus freischalten'
          : (w.boss ? 8 : 5) + ' Gold';
  const trial = w.boss && idx < 30 && !battle && s.phase === 'prep';
  return `<div class="route-header">
  ${button('route', I('left'), 'steel', page - STORY, 'aria-label="Vorige 15 Wellen" ' + (page === 0 ? 'disabled' : ''))}
  <span>${page === 0 ? 'Kampagne' : 'Endlosmodus'} · ${page + 1} bis ${page + STORY}</span>
  ${button('route', I('right'), 'steel', page + STORY, 'aria-label="Nächste 15 Wellen"')}
  </div>
  <div class="path">${regions
    .map(
      (b, group) => `<div class="path-region" style="--image:url(${url(b.key)})">
 <b>${b.name}</b><div class="path-levels">${[0, 1, 2, 3, 4]
   .map((i) => {
     const n = page + group * 5 + i;
     return button(
       'view-wave',
       i === 4 ? I('crown') : n < s.won ? I('check') : n + 1,
       'level-node ' +
         (n < s.won ? 'done ' : '') +
         (n === s.wave ? 'now ' : '') +
         (idx === n ? 'current' : ''),
       n,
       'aria-label="Welle ' + (n + 1) + '" aria-pressed="' + (idx === n) + '"'
     );
   })
   .join('')}</div></div>`
    )
    .join('')}</div>
  <div class="foes">${kicker(area.name + ' · Welle ' + (idx + 1))}<h3>${w.name}</h3>
  <div class="roster-line">${w.foes.map((u, k) => button('preview', mini(u) + `<span>${C[u.id].name}</span>`, 'unit-dot', idx * 10 + k)).join('')}</div></div>
  <div class="map-reward">${I(r === 'relic' ? 'gem' : r === 'friend' ? 'paw' : r === 'end' ? 'trophy' : 'coin')}${reward}${G.dropsGear(idx) ? ' · Bauteil' : ''}</div>
  ${trial ? `<div class="trial-footer">${button('boss-trial', I('play') + ' Boss testen', 'gold', idx)}<small>Probekampf mit einem fertigen Team. Deine Reise bleibt unverändert.</small></div>` : ''}
  <div class="route-bottom">${idx === s.wave ? 'Aktuelle Welle' : button('route', I('flag') + ' Zurück zu Welle ' + (s.wave + 1), 'route-current', s.wave)}
   <span>${idx < STORY ? 'Nach Welle 15 kannst du weiterspielen.' : 'Jede fünfte Welle ist ein Bosskampf.'}</span></div>`;
}
function how(s, page) {
  const topics = ['Einstieg', 'Typen', 'Shop', 'Steuerung', 'Schmiede', 'Bosse'];
  const sections = [
    `<div class="guide">
 <div>${img(0, 2)}<p><b>Drei werden eins</b>Drei Monster der gleichen Art und Sternstufe verschmelzen automatisch. Kaufe zu Beginn das Monster mit den goldenen Pfeilen. Feld und Bank zählen zusammen.</p></div>
 <div>${img(2)}<p><b>Hüter vor, Magier zurück</b>Ziehe deine Monster auf die unteren drei Reihen. Du kannst auch ein Monster und dann sein Ziel antippen. Nur dein Team auf dem Feld kämpft.</p></div>
 <div>${img(1)}<p><b>15 Wellen, dann auf Wunsch endlos</b>Dein Team kämpft automatisch und nutzt bei 100 Mana seine Fähigkeiten. Nach 22 Sekunden steigt der Schaden. Tippe im Kampf ein Monster an, um seine aktuellen Werte zu sehen.</p></div>
 <div>${I('heart')}<p><b>Jedes Herz ist ein Versuch</b>Nach jedem Kampf sind alle Monster wieder fit. Verlierst du, kostet das ein Herz. Mit den zusätzlichen 4 Gold kannst du dich für dieselbe Welle verstärken.</p></div></div>`,
    `<p>Jeder Pfeil zeigt, gegen welches Element du 25 % mehr Schaden machst. Das gilt auch für deine Gegner.</p><div class="cycles">${[
      [0, 2, 1, 0],
      [3, 4, 5, 3],
    ]
      .map((ids) => '<div>' + ids.map((i) => traitTag(i)).join(I('right')) + '</div>')
      .join('')}</div>
 <p class="intro">Zwei verschiedene Arten mit gleichem Element oder gleicher Rolle schalten den ersten Bonus frei. Jede Art auf dem Feld zählt einmal. Weitere Arten verstärken den Bonus.</p>
 <div class="pair-demo">${mini({ id: 0, star: 1 })} + ${mini({ id: 3, star: 1 })} ${I('right')} ${traitTag(6)} 2/2</div>
 ${button('alltraits', 'Alle Synergien ' + I('right'), 'steel center-btn')}`,
    `<div class="guide">
 <div>${I('coin')}<p><b>Gold und Zinsen</b>Ein Sieg gibt 5 Gold, ein Boss 8. Für je 10 gespartes Gold gibt es 1 Gold extra, bis zu 3. Du kannst Monster zum vollen Kaufwert verkaufen.</p></div>
 <div>${I('xp')}<p><b>Mehr Plätze im Team</b>Jede Stufe vergrößert dein Team um einen Platz. Siege geben 2 EP. Für 4 Gold kannst du 4 EP kaufen. Ab Stufe 8 bringen 4 Gold im Training dauerhaft 3 % mehr Leben und Angriff für dein Team.</p></div>
 <div>${I('lock')}<p><b>Angebote sichern</b>Nach jeder Welle gibt es neue Angebote. Das Schloss hält die übrigen Karten eine Runde lang fest. Erneuern kostet 2 Gold und löst die Sperre.</p></div>
 <div>${relicImg(2)}<p><b>Belohnungen</b>Nach bestimmten Wellen kannst du ein Monster anwerben oder ein Relikt auswählen. Ein Relikt wirkt bis zum Ende der Reise.</p></div></div>`,
    `<p class="intro">Kaufe mit einem Klick auf eine Karte. Neue Monster ziehen direkt aufs Feld, wenn Platz ist. Weitere Exemplare gehen zuerst auf die Bank. Ein Rechtsklick oder das Info-Symbol zeigt die Werte.</p>
 <div class="keys">${[
   ...KEY_BINDINGS.map(({ action, label }) => [shortcut(options.keys, action), label]),
   ['1 bis 5', 'Monster im Shop kaufen'],
   ['Esc', 'Fenster schließen oder Auswahl lösen'],
 ]
   .map(([key, text]) => `<div><kbd>${key}</kbd>${text}</div>`)
   .join('')}</div>`,
    `<div class="guide">
 <div>${gearImg(0)}<p><b>Bis zu drei Items pro Monster</b>Zieh ein Item aus der Tasche direkt aufs Monster oder wähle in der Schmiede zuerst das Monster, dann die Ausrüstung. Die Vorschau zeigt sofort, wie sich die Werte ändern.</p></div>
 <div>${gearImg(6)}<p><b>Zwei Bauteile ergeben ein Item</b>Sechs Grundteile ergeben 21 Rezepte. Wähle zwei Teile in der Schmiede aus, auch zweimal das gleiche. Fertige Items kannst du kostenlos zerlegen.</p></div>
 <div>${gearImg(2)}<p><b>Beute</b>In der Kampagne erhältst du nach jedem Sieg ein Teil, im Endlosmodus nach jeder geraden Welle. Ein weiteres kannst du pro Vorbereitung für 4 Gold kaufen. Ist die Tasche voll, gibt es statt der Beute 2 Gold.</p></div>
 <div>${I('bag')}<p><b>Nichts geht verloren</b>Beim Verkauf wandert Ausrüstung zurück in die Tasche. Eine Entwicklung übernimmt bis zu drei Items. Der Rest geht in die Tasche.</p></div></div>`,
    `<div class="guide">
 <div>${img(24)}<p><b>Ein Boss alle fünf Wellen</b>Bei 68 % und 34 % Leben beginnt eine neue Phase. Markierte Felder zeigen an, wo der nächste Angriff trifft. Die Details siehst du beim Klick auf den Boss.</p></div>
 <div>${img(26)}<p><b>Endlos ab Welle 16</b>Nach dem Sieg über Astravor kannst du mit deinem Team, deinen Herzen und deiner Ausrüstung weiterreisen. In drei neuen Gebieten warten Tiefenflut, Sturmfeder und Bruchhorn.</p></div>
 <div>${img(31)}<p><b>Stärkere Gegner</b>Jede weitere Welle gibt deinem Team 2 % mehr Leben und Angriff. Deine Gegner wachsen schneller und erhalten mehr Sterne. Schilde und Fähigkeiten werden mit Leben oder Angriff stärker.</p></div>
 <div>${I('crown')}<p><b>Bosse testen</b>Öffne über die Wellenanzeige die Karte und wähle eine Krone in den ersten 30 Wellen. In der Vorbereitung kannst du alle sechs Bosse mit einem vorgegebenen Team ausprobieren.</p></div>
 </div>`,
  ];
  return `<div class="tabs help-tabs">${topics.map((x, i) => button('topic', x, 'chip ' + (page === i ? 'current' : ''), i)).join('')}</div>${sections[page]}`;
}
function filePanel(state, confirm = false, invalid = false, hasRun = true) {
  const err = invalid
    ? '<p role="alert" class="file-error">Diese Datei ist kein gültiger Fabelhain-Spielstand. Deine Reise bleibt unverändert.</p>'
    : '';
  const input = '<input id="save-file" type="file" accept=".json,application/json" hidden>';
  const upload = button('upload', I('upload') + ' Datei laden');
  if (!hasRun && !confirm)
    return `<p class="intro">Du hast noch keine Reise begonnen. Hier kannst du einen Fabelhain-Spielstand als JSON-Datei laden.</p>${err}<div class="footer-actions">${upload}</div>${input}`;
  const canExport = state.phase === 'prep';
  const travel = BIOMES[waveAt(state.wave).biome];
  const board = G.active(state),
    team = board.length ? board : state.roster;
  const description = confirm
    ? (hasRun ? 'Beim Laden wird die aktuelle Reise ersetzt. ' : '') +
      'Alle entdeckten Monster und die jeweils besten Rekorde bleiben erhalten.'
    : !canExport
      ? 'Eine Reise kannst du in der Vorbereitung exportieren. Hier kannst du jederzeit einen Spielstand laden.'
      : 'Speichere deine Reise mit Monsterbuch und Rekorden als Datei. Du kannst sie in einem anderen Browser oder auf einem anderen Gerät laden.';
  const actions = confirm
    ? button('back', 'Abbrechen') +
      button('restore', I('check') + (hasRun ? ' Reise ersetzen' : ' Reise laden'), 'gold')
    : (canExport ? button('download', I('download') + ' Exportieren') : '') + upload;
  return `${kicker(MODES[state.mode].name + ' · ' + travel.name + ' · Welle ' + (state.wave + 1))}
  <div class="final-art" style="--image:url(${url(travel.key)})">${team.map((u) => img(u.id, u.star)).join('')}</div>
  <div class="outcome"><span>${hearts(state)}</span><span>${money(state.gold)}</span><span>Stufe ${state.level}</span></div>
  <p class="intro">${description}</p>
  ${err}
  <div class="footer-actions">${actions}</div>
  ${confirm ? '' : input}`;
}
function start(s, mode, starter, hasRun) {
  return `<p class="intro">Wähle dein Startteam und die Schwierigkeit für 15 Wellen. Nach dem Finale kannst du endlos weiterspielen.</p><div class="modes">
 ${MODES.map((m, i) => button('mode', `<b>${m.name}</b><span>${I('heart').repeat(m.hearts)}</span><small>Rekord · ${journal.best[i]} Siege</small>`, 'mode ' + (i === mode ? 'current' : ''), i, `aria-pressed="${i === mode}"`)).join('')}</div>
 <p class="muted foot">${MODES[mode].desc}</p>
 <div class="modes starters">${G.STARTS.map((a, i) => button('starter', `<span>${a.units.map((id) => img(id)).join('')}</span><b>${a.name}</b>`, 'mode ' + (i === starter ? 'current' : ''), i, `aria-pressed="${i === starter}"`)).join('')}</div>
 <p class="muted foot">${hasRun && s.phase !== 'defeat' ? 'Die laufende Reise wird ersetzt. ' : ''}Dein Monsterbuch und deine Rekorde bleiben erhalten.</p>
 ${button('restart', I('play') + ' Reise beginnen', 'gold center-btn')}`;
}
export function stats(s, enemy = false, metric = 0, last = s.last) {
  const columns = [
    [
      ['damage', 'Schaden'],
      ['skillDamage', 'Fähigkeit'],
      ['casts', 'Einsätze'],
    ],
    [
      ['healing', 'Heilung'],
      ['shielding', 'Schilde'],
      ['blocked', 'Geblockt'],
    ],
    [
      ['taken', 'Verloren'],
      ['hp', 'Rest-LP'],
      ['max', 'Max. LP'],
    ],
  ][metric];
  const sortKey = columns[0][0];
  const rows = last.units.filter((u) => u.enemy === enemy).sort((a, b) => b[sortKey] - a[sortKey]);
  const main = Math.max(1, ...rows.map((u) => u[sortKey]));
  const num = (n) => n.toLocaleString('de-DE');
  const desc = [
    'Schaden durch Fähigkeiten zählt zum Gesamtschaden.',
    'Schilde enthalten auch den Startschild. Geblockt zählt den abgefangenen Schaden.',
    'Verlorene LP ohne geblockten Schaden. Heilung kann diesen Wert über das LP-Maximum steigen lassen.',
  ][metric];
  return `<div class="tabs">${['Mein Team', 'Gegner'].map((x, i) => button('stat-side', x, 'chip ' + (i === Number(enemy) ? 'current' : ''), i)).join('')}</div>
 <div class="tabs score-tabs">${['Angriff', 'Schutz', 'Leben'].map((x, i) => button('stat-tab', x, 'chip ' + (i === metric ? 'current' : ''), i)).join('')}</div>
 <table class="score"><thead><tr><th>Monster</th>${columns.map(([, label]) => '<th>' + label + '</th>').join('')}</tr></thead><tbody>
 ${rows.map((u) => `<tr><th>${mini(u)}<span>${C[u.id].name}</span></th>${columns.map(([key], i) => `<td>${num(u[key])}${i === 0 ? meter(u[key], main) : ''}</td>`).join('')}</tr>`).join('')}
 </tbody></table><p class="muted foot">${desc}</p><p class="muted foot">Welle ${last.wave + 1} · ${last.win ? 'Sieg' : 'Niederlage'} nach ${(last.time / 1000).toFixed(1).replace('.', ',')} Sekunden</p>`;
}
export function results(s) {
  const a = s.last,
    end = s.phase !== 'result',
    w = waveAt(s.wave);
  const won = a.win,
    king = w.boss;
  const title = end
    ? won
      ? 'Hain gerettet!'
      : 'Reise beendet'
    : won
      ? king
        ? 'Boss besiegt!'
        : 'Welle geschafft!'
      : 'Welle verloren';
  const badge = I(end && won ? 'trophy' : won ? 'crown' : 'heart');
  const loot = s.reward,
    good = loot?.type === 'friend';
  const mvp = a.units.filter((u) => !u.enemy).sort((a, b) => b.damage - a.damage)[0];
  const next = end ? '' : won ? 'Weiter zu Welle ' + (s.wave + 2) : 'Erneut vorbereiten';
  const opp = BIOMES[waveAt(s.wave + 1).biome];
  const part =
    a.loot != null
      ? `<span class="loot-chip">${gearImg(a.loot)}+1 ${ITEMS[a.loot].name}</span>`
      : a.extra
        ? `<span class="loot-chip">Tasche voll ${money('+' + a.extra)}</span>`
        : '';
  const incomes = `<div class="outcome">${won ? '' : `<span>${I('heart')} −1</span>`}
   ${
     !end
       ? `<span>${money('+' + a.bounty)}${a.bonus ? '<small>davon ' + a.bonus + ' Gold Zinsen</small>' : ''}</span>${won && (s.level < 8 || a.levels) ? `<span>${I('xp')}+2 EP</span>` : ''}${a.levels ? `<span>Stufe ${s.level}!</span>` : ''}`
       : `<span>${I('flag')} ${s.won} ${s.won === 1 ? 'Welle' : 'Wellen'} geschafft</span><span>${I('star')} ${s.merges} ${s.merges === 1 ? 'Entwicklung' : 'Entwicklungen'}</span>`
   }${part}</div>`;
  const featured = mvp
    ? `<div class="mvp">${mini(mvp)}<div><b>${C[mvp.id].name}</b><small>${mvp.damage} Schaden</small></div>${button('stats', I('stats') + ' Kampfbericht', 'steel')}</div>`
    : '';
  let body = '';
  if (end) {
    body = `<div class="final-art" style="--image:url(${url(BIOMES[w.biome].key)})">${G.active(s)
      .map((u) => img(u.id, u.star))
      .join('')}</div>
  <p class="intro">${won ? 'Astravor ist besiegt! Im Endlosmodus behältst du dein Team und deine Ausrüstung. Drei neue Gebiete und immer stärkere Gegner warten.' : 'Dir sind die Herzen ausgegangen. Dein Monsterbuch bleibt für die nächste Reise erhalten.'}</p>${incomes}${featured}
  ${won ? button('continue-endless', I('right') + ' Endlosmodus · Welle 16', 'gold center-btn') : ''}
  <div class="footer-actions">${button('book', I('book') + ' Monsterbuch')}${button('new', I('restart') + ' Neue Reise', won ? 'steel' : 'gold')}</div>`;
  } else if (loot) {
    body = `${incomes}${divider()}${kicker(good ? 'Ein Monster anwerben' : 'Ein Relikt wählen')}
  <div class="reward-cards ${good ? 'friends' : ''}">${loot.items
    .map((id) => {
      const c = C[id],
        item = RELICS[id];
      const full = good && !G.fits(s, id);
      return `<button data-act="advance" data-v="${id}" class="prize" style="${good ? artStyle(c) : ''}" ${full ? 'disabled' : ''}>
    ${good ? img(id) : relicImg(id)}<b>${good ? c.name : item.name}</b>
    ${good ? tags(c) + `<small>${full ? 'Bank voll' : G.owned(s, id) === 2 ? 'Sofort entwickeln' : G.owned(s, id) + ' / 3 Basisformen'}</small>` : `<p>${item.desc}</p>`}
    <span class="pick">${good ? 'Anwerben' : 'Wählen'} ${I('right')}</span></button>`;
    })
    .join('')}</div>
  <div class="footer-actions">${button('stats', I('stats') + ' Bericht')}${good ? button('advance', 'Stattdessen ' + money(3), 'steel', -2) : ''}</div>
  ${king ? `<p class="muted foot">Nächstes Gebiet · ${opp.name}</p>` : ''}`;
  } else {
    body = `${incomes}${featured}
   ${!won ? `<p class="intro">Dein Team ist wieder fit. ${s.hearts === 1 ? 'Du hast noch ein Herz.' : 'Du hast noch ' + s.hearts + ' Herzen.'} ${G.active(s).length < G.cap(s) ? 'Du hast noch Platz auf dem Feld.' : 'Stell Hüter nach vorn, damit Magier und Heiler geschützt sind.'}</p>` : ''}
   ${button('advance', next + I('right'), 'gold center-btn', -1)}`;
  }
  const desc = MODES[s.mode].name + ' · Welle ' + (s.wave + 1) + ' · ' + w.name;
  return panel(
    title,
    body,
    'result ' + (loot ? 'wide ' : '') + (end ? 'final ' : '') + (won ? 'win' : 'loss'),
    false,
    desc
  ).replace(
    '<header>',
    '<header>' +
      button('home', I('house'), 'result-home', undefined, 'aria-label="Hauptmenü" title="Hauptmenü"') +
      '<div class="result-badge">' +
      badge +
      '</div>'
  );
}
export function dialog(view, s, units, battle, saved, back) {
  const { key, v = 0, star = 1 } = view;
  let name,
    html,
    cls = '';
  switch (key) {
    case 'unit': {
      const u = units.find((x) => x.uid === v) || G.byUid(s, v);
      if (!u) return '';
      name = u.uid < 0 ? 'Gegner' : u.pos < FIELD ? 'Im Team' : 'Auf der Bank';
      const boss = C[u.id].boss;
      html =
        infoCard(u, s, false, battle && u.max != null ? 'live' : '') +
        (boss ? phaseGuide(u.id, battle ? u.phase : 0) : '');
      cls = 'compact ' + (boss ? 'boss-detail' : 'geared');
      if (!battle && s.phase === 'prep' && u.uid > 0)
        html += button(
          'forge',
          I('bag') + ' Ausrüsten · ' + (u.gear || G.byUid(s, u.uid).gear).length + '/3',
          'gold center-btn',
          u.uid
        );
      if (!battle && s.phase === 'prep' && u.uid > 0)
        html += `<div class="footer-actions">${button('choose-unit', I('swap') + ' Versetzen', 'steel', u.uid)}${button('sell-unit', 'Verkaufen ' + money(G.saleValue(u)), 'steel sell', u.uid)}</div>`;
      break;
    }
    case 'preview': {
      const i = Math.floor(v / 10),
        u = waveAt(i).foes[v % 10],
        boss = C[u.id].boss;
      html = infoCard(inspectFighter({ ...s, wave: i }, u), s) + (boss ? phaseGuide(u.id) : '');
      name = 'Welle ' + (i + 1);
      cls = 'compact ' + (boss ? 'boss-detail' : 'geared');
      break;
    }
    case 'trial-summary': {
      const a = view.last,
        w = waveAt(v),
        id = w.foes.find((u) => C[u.id].boss).id;
      name = 'Probekampf beendet';
      cls = 'trial-done';
      html = `<div class="trial-cover" style="--image:url(${url(BIOMES[w.biome].key)})">${img(id)}<div>${kicker('Welle ' + (v + 1))}<h3>${C[id].name}</h3>${a.win ? 'Sieg' : 'Niederlage'} nach ${(a.time / 1000).toFixed(1).replace('.', ',')} Sekunden</div></div>
       <p class="intro">Dein Team und dein Spielstand bleiben unverändert.</p>
       <div class="footer-actions">${button('trial-map', I('flag') + ' Boss wählen', 'steel', v)}${button('trial-stats', I('stats') + ' Bericht')}</div>
       ${button('back', I('right') + (view.home ? ' Zum Hauptmenü' : ' Zurück zur Reise'), 'gold center-btn')}`;
      break;
    }
    case 'inspect': {
      const id = s.shop[v];
      if (id == null) return '';
      name = 'Im Shop';
      cls = 'compact';
      html =
        infoCard({ id }, s, true) + button('buy-modal', 'Kaufen ' + money(C[id].cost), 'gold center-btn', v);
      break;
    }
    case 'forge':
      name = 'Schmiede';
      html = forge(view, s);
      cls = 'wide forge';
      break;
    case 'options':
      name = 'Einstellungen';
      cls = 'preferences';
      html = config(view, s, saved, battle);
      break;
    case 'duels':
      name = 'Bossarena';
      cls = 'wide duel-picker';
      html = duelPicker();
      break;
    case 'reset-options':
    case 'reset-keys':
      name = 'Standardwerte wiederherstellen?';
      html = resetPrompt(key === 'reset-keys');
      break;
    case 'rebind':
      name = 'Taste ändern';
      html = keyPrompt(v);
      cls = 'compact';
      break;
    case 'confirm-sell': {
      const u = G.byUid(s, v);
      if (!u) return '';
      name = C[u.id].name + ' verkaufen?';
      cls = 'compact';
      html = `<p class="intro">Du bekommst ${money(G.saleValue(u))}.${u.gear.length ? ' Die Ausrüstung wandert zurück in deine Tasche.' : ''}</p>
      <div class="footer-actions">${button('back', 'Abbrechen')}${button('accept-sell', 'Verkaufen ' + money(G.saleValue(u)), 'gold', v)}</div>`;
      break;
    }
    case 'files':
      name = 'Spielstand';
      html = filePanel(s, false, view.invalid, view.hasRun);
      break;
    case 'restore':
      name = 'Spielstand laden?';
      html = filePanel(view.incoming.run, true, false, view.hasRun);
      break;
    case 'team':
      name = 'Aufstellung';
      html = team(s, units);
      cls = 'wide';
      break;
    case 'new':
      name = 'Neue Reise';
      html = start(s, view.mode, view.starter, view.hasRun);
      cls = 'wide';
      break;
    case 'help':
      name = 'Spielregeln';
      html = how(s, v);
      break;
    case 'odds':
      name = 'Stufe ' + s.level;
      html = odds(s);
      break;
    case 'income':
      name = 'Gold und Zinsen';
      html = payout(s);
      cls = 'compact';
      break;
    case 'map':
      name = 'Deine Reise';
      html = map(s, v, battle);
      cls = 'wide journey';
      break;
    case 'relics':
      name = 'Relikte';
      html = relics(s);
      cls = 'wide';
      break;
    case 'trait':
      name = 'Synergien';
      html = synergies(s, v);
      break;
    case 'stats':
      name = 'Kampfbericht';
      html = stats(s, !!v, view.metric, view.last);
      cls = 'report';
      break;
    case 'book':
      name = 'Monsterbuch';
      html = book(v);
      cls = 'library';
      break;
    case 'dex':
      name = C[v].name;
      html = dex(s, v, star);
      break;
    default:
      return '';
  }
  return panel(name, html, cls, back ? 'back' : true);
}
