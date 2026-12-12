import { type TowerId, towers, rNum } from '../data/arsenal'
import { foes, foeOrder, foeIds, bosses, isBoss, type Kind } from '../data/bestiary'
import { maps } from '../data/maps'
import { echoes } from '../data/echoes'
import { feats, gear, gearSlots, pacts } from '../data/progression'
import { relicArt } from '../view/relics'
import { relicById, relics } from '../data/relics'
import { bossPower, type Game } from '../sim/game'
import { omens, scaling } from '../sim/waves'
import type { Options } from '../save'
import { magic, soul, crest, towerArt, url, armorArt } from '../view/assets'
import { portrait } from '../view/creatures'
import { btn, icon, closeButton, money, souls, divider, corners, percent, digits, shortcut } from './ink'
import { resistInfo } from './hud'
import { coals } from './ink'
import { offerings, waveEmbers } from '../sim/court'
export type Panel =
  | 'court'
  | 'pause'
  | 'settings'
  | 'confirm'
  | 'guide'
  | 'book'
  | 'status'
  | 'forecast'
  | 'shrine'
  | 'choice'
  | 'lost'
  | 'import'
  | 'conflict'
  | 'collection'
export const labelOf = (g: Game) => g.area.name + ' · Welle ' + g.s.wave
export const frame = (body: string, cls = '', canClose = true) =>
  '<section role="dialog" aria-modal="true" class="window ' +
  cls +
  '">' +
  corners +
  (canClose ? closeButton() : '') +
  body +
  '</section>'
export const title = (kicker: string, heading: string) =>
  '<div class="cap">' + divider(kicker) + '<h2>' + heading + '</h2></div>'
export const token = (i: string, label: string, value: string | number) =>
  '<div class="token">' + icon(i) + '<div><small>' + label + '</small><b>' + value + '</b></div></div>'
export function pause(g: Game) {
  return frame(
    `
  <div class="pause-crest">${crest}</div>
  ${title('Aschenschwur', g.s.mode === 'combat' ? 'Pausiert' : 'Deine Wacht')}
  <p>${labelOf(g)}</p>
  <div class="pause-options">
    ${btn('close', icon('play') + 'Weiterspielen', 'primary')}
    ${btn('status', icon('relic') + 'Dein Lauf', 'secondary')}
    ${btn('court', icon('camp') + 'Aschenhof', 'secondary')}
    ${btn('shrine', icon('shrine') + 'Schrein', 'secondary')}
    ${btn('book', icon('book') + 'Bestiarium', 'secondary')}
    ${btn('guide', icon('help') + 'Spielhilfe', 'secondary')}
    ${btn('settings', icon('gear') + 'Einstellungen', 'secondary')}
    ${!g.freshPlan ? btn('end', icon('flag') + 'Lauf beenden', 'quit') : ''}
  </div>
  <div class="quiet">Rekord · ${g.p.best} ${g.p.best === 1 ? 'Welle' : 'Wellen'}</div>`,
    'pause small-frame',
  )
}
export function settings(o: Options, problem: boolean) {
  const slide = (title: string, key: 'music' | 'effects') =>
    '<label class="volume-bar">' +
    title +
    '<input aria-label="' +
    title +
    '" type="range" min="0" max="100" step="1" value="' +
    Math.round(o[key] * 100) +
    '" data-opt="' +
    key +
    '"><output>' +
    percent(o[key]) +
    '</output></label>'
  const toggle = (label: string, key: 'mute' | 'reduced' | 'numbers' | 'auto' | 'tips', flip = false) =>
    btn(
      'toggle:' + key,
      '<span>' + label + '</span><i class="toggle"></i>',
      'toggle-row',
      'role="switch" aria-checked="' + (flip ? !o[key] : o[key]) + '"',
    )
  return frame(
    `
    ${title('Aschenschwur', 'Einstellungen')}
    <div class="scrollinner">
      ${toggle('Ton', 'mute', true)}${slide('Musik', 'music')}${slide('Effekte', 'effects')}
      <div class="separate"></div>
      ${toggle('Bewegung reduzieren', 'reduced')}${toggle('Schadenszahlen', 'numbers')}${toggle('Hinweise zum Einstieg', 'tips')}${toggle('Wellen automatisch starten', 'auto')}
      ${document.fullscreenEnabled ? btn('fullscreen', icon('expand') + (document.fullscreenElement ? 'Vollbild verlassen' : 'Vollbild'), 'simple') : ''}
      <div class="separate"></div>
      <h3>Spielstand</h3>
      <p class="quiet">${problem ? 'Automatisches Speichern ist blockiert. Sichere deinen Stand über den Export.' : 'Der Spielstand bleibt in diesem Browser. Eine exportierte Datei enthält deinen aktuellen Lauf und alle Freischaltungen.'}</p>
      <div class="actions">
        ${btn('export', icon('export') + 'Exportieren', 'secondary')}
        ${btn('import', icon('import') + 'Importieren', 'secondary')}
      </div>
    </div>`,
    'settings small-frame',
  )
}
export function confirmPanel(g: Game, mode: 'confirm' | 'import' | 'conflict') {
  const load = mode === 'import',
    conflict = mode === 'conflict'
  return frame(
    `
    ${title('Aschenschwur', load ? 'Stand übernehmen?' : conflict ? 'Anderer Spielstand' : 'Wacht beenden?')}
    <p>${load ? 'Die Datei ersetzt deinen aktuellen Lauf und alle Freischaltungen. Du kannst vorher eine Kopie sichern.' : conflict ? 'Ein zweiter Tab hat einen neueren Stand gespeichert. Hier ist das Spiel pausiert. Lade den neueren Stand oder exportiere erst diese Kopie.' : 'Der Lauf endet hier. Deine ' + g.earned + ' gesammelten Seelen und verdiente Prämien gehen an den Schrein. Gold und Relikte verfallen.'}</p>
    <div class="actions">
      ${load || conflict ? btn('export', icon('export') + 'Kopie sichern', 'secondary') : btn('close', 'Weiterspielen', 'secondary')}
      ${btn(load ? 'load' : conflict ? 'reload' : 'finish', load ? 'Übernehmen' : conflict ? 'Neu laden' : 'Beenden', load ? 'danger-btn' : 'primary')}
    </div>`,
    'confirm small-frame',
    !conflict,
  )
}
export function guide() {
  return frame(
    `
    ${title('Aschenschwur', 'Die erste Wacht')}
    <div class="scrollinner">
      <div class="guide-grid">
        <article><span>${towerArt('bow')}</span><div><h3>Beschütze die Zuflucht</h3>
        <p>Die Toten kommen links durch das rote Tor. Erreichen sie das Licht rechts, verlierst du Leben. Wähle einen freien Sockel und einen Turm oder ziehe den Turm direkt dorthin. Innenkurven bieten lange Schussbahnen.</p>
        <p>Du startest mit 245 Gold samt Bau des ersten Turms aus deinem Deck. In der Bauphase kannst du neue Ausgaben durch einen Verkauf vollständig zurückholen. Für ältere Bauten erhältst du 75 %.</p></div></article>
        <article><span>${towerArt('storm')}</span><div><h3>Kenne deinen Feind</h3>
        <p>Öffne über die Wellenzahl die Vorschau. Die Eisenwache widersteht Stahl. Blitze durchdringen ihre Platten. Klicke einen Feind an, um ihn für alle Türme in Reichweite zu markieren.</p>
        <p>Über einen gebauten Turm änderst du das Ziel oder wertest ihn auf. Auf Stufe III wählst du einen Pfad. Der zweite lässt sich im Schrein erlernen.</p></div></article>
        <article><span>${magic(1)}</span><div><h3>Nutze Reaktionen</h3>
        <p>Feuer und Frost erzeugen einen Dampfstoß. Gift und Blitz entladen sich. Licht auf zerschlagene Rüstung oder Schatten auf einen Fluch lösen den Bannbruch aus. Das bringt zusätzlichen Schaden, der Resistenzen umgeht.</p>
        <p>Zauber sind im Kampf verfügbar. Tippe auf das Symbol und für Flächenzauber auf das Ziel. Die Abklingzeit sinkt nach Wellen um weitere 5 Sekunden.</p></div></article>
        <article><span>${magic(7)}</span><div><h3>Triff den goldenen Moment</h3>
        <p>Alle fünf Wellen erscheint ein Boss. Warte, bis die Marke im goldenen Bereich ist. Drücke dann <b>Kontern</b> oder die Leertaste. Ein zu früher Versuch verbraucht die Parade. Ein Treffer unterbricht, betäubt und macht den Boss für 4 Sekunden verwundbar.</p>
        <p>Bei halbem Leben verwandelt sich der Boss und wehrt während des Übergangs 90 % des Schadens ab. Nach 45 Sekunden auf dem Weg widerstehen Gegner Frost und Rückstoß. Bei Bossen greift diese Raserei nach 75 Sekunden.</p></div></article>
        <article><span>${soul}</span><div><h3>Was dir bleibt</h3>
        <p>Wenn die Zuflucht fällt oder du einen Lauf beendest, nimmst du alle Seelen mit. Kaufe im Schrein dauerhafte Talente, Rüstungen, neue Gebiete und mehr. Ändere dort vor Welle 1 deine Ausrüstung. Eine Änderung am Startpaket setzt die Bauphase zurück.</p>
        <p>Relikte und Gold gelten nur für diesen Lauf. Besiegst du einen Boss, erhältst du sein Echo dauerhaft. Binde im Schrein vor dem nächsten Lauf eines davon. Nach Welle 30 kehren die Bosse in immer stärkeren Zyklen zurück.</p></div></article>
        <article><span>${magic(8)}</span><div><h3>Der Aschenhof</h3>
        <p>Im Aschenhof sammeln sich Glut und Seelen, auch bei geschlossenem Spiel. Hole den Vorrat ab, bevor das Gewölbe voll ist. Mit Glut baust du Gebäude aus oder kaufst in der Bauphase eine Gabe für diesen Lauf. Jede Welle bringt zusätzlich 3 Glut, jede Bosswelle 15.</p>
        <p>Schüre das Feuer für fünf Minuten doppelten Ertrag im Hof. Schicke Trupps auf Streifzüge und binde besiegte Bosse als Hofgeister. Den zweiten Platz kannst du mit Glut kaufen. Der Vogt übernimmt auf Wunsch im offenen Spiel deine Wacht. Nur du kannst Bossangriffe parieren.</p></div></article>
        <article><span>${magic(11)}</span><div><h3>Steuerung</h3>
        <div class="keys">
          <div>${shortcut('1 bis 6')} Turm wählen</div>
          <div>${shortcut('Q E R F')} Zauber wirken</div>
          <div>${shortcut('Leertaste')} Welle starten oder kontern</div>
          <div>${shortcut('P')} Pause ${shortcut('T')} Tempo</div>
          <div>${shortcut('A')} Aschenhof ${shortcut('V')} Vogt</div>
          <div>${shortcut('Esc')} Zurück oder Pause</div>
        </div>
        <p>Vergrößere die Karte mit der Lupe oder mit zwei Fingern. Ziehe zum Verschieben. Ein erneuter Tipp auf die Lupe zeigt die ganze Karte.</p></div></article>
      </div>
    </div>
    <footer>${btn('close', 'Zurück zur Wacht', 'primary')}</footer>`,
    'guide large-frame',
  )
}
export function forecast(g: Game) {
  const s = g.s,
    plan = s.plan,
    isBattle = s.mode === 'combat'
  const boss = s.wave % 5 === 0,
    newOne = plan.reveal
  return frame(
    `
    ${title(g.area.name, 'Welle ' + s.wave)}
    <div class="scrollinner">
      ${plan.omen ? '<aside class="omen">' + icon('flame') + '<div><b>' + omens[plan.omen].name + '</b> · ' + omens[plan.omen].desc + '</div></aside>' : ''}
      ${boss ? '<aside class="omen">' + icon('shield') + '<div>Kontere im goldenen Zeitfenster mit <b>Leertaste</b> oder einem Tipp auf <b>Kontern</b>.</div></aside>' : ''}
      <div class="waves">
      ${plan.groups
        .map(group => {
          const id = group.kind,
            def = foes[id],
            active = g.s.units.find(u => u.kind === id && u.hp > 0)
          const hp =
            def.hp *
            scaling(s.wave) *
            g.b.foeHP *
            g.area.armor *
            (isBoss(id) ? bossPower(s.wave) : 1) *
            (plan.list.find(e => e.kind === id)?.scale || 1)
          return (
            '<article>' +
            btn(
              'foe:' + id,
              portrait(id, plan.groups.length === 1 ? 'live' : ''),
              'foe-art',
              'aria-label="' + def.name + ' im Bestiarium"',
            ) +
            '<div><div class="title-line"><h3>' +
            group.count +
            ' × ' +
            def.name +
            '</h3>' +
            (id === newOne && !g.p.seen[id] ? '<small>Neu</small>' : '') +
            '</div>' +
            '<small class="quiet">' +
            (isBoss(id) ? def.one + ' · ' : '') +
            digits(hp) +
            ' LP · ' +
            def.loss +
            ' Schaden' +
            (group.elite ? ' · ' + group.elite + ' Elite' : '') +
            '</small><p>' +
            def.trait +
            '</p>' +
            resistInfo(id, g, active) +
            '</div></article>'
          )
        })
        .join('')}
      </div>
    </div>
    <footer>${btn('book', icon('book') + 'Bestiarium', 'secondary')}${btn(isBattle ? 'close' : 'start', icon('play') + (isBattle ? 'Weiterspielen' : 'Welle starten'), 'primary')}</footer>`,
    'forecast mid-frame',
  )
}
export function bestiary(g: Game, id: Kind, phase: number) {
  const p = g.p,
    def = foes[id],
    boss = isBoss(id)
  const roster = (list: Kind[]) =>
    list
      .map(k =>
        btn(
          'selectFoe:' + k,
          portrait(k) + '<span>' + foes[k].debut + '</span>',
          'face ' + (k === id ? 'active ' : '') + (p.seen[k] ? '' : 'unseen'),
          'aria-label="' + foes[k].name + '" data-tip="plain:' + foes[k].name + '"',
        ),
      )
      .join('')
  return frame(
    `
    <div class="book-title">${icon('book')}<h2>Bestiarium</h2><span>${foeIds.filter(k => p.seen[k]).length} von ${foeIds.length} begegnet</span></div>
    <div class="scrollinner codex">
      <div class="painting" style="--land:url(${url(maps[Math.min(2, Math.floor((def.debut - 1) / 10))].file)})">
        ${portrait(id, 'live', phase)}
        ${boss ? btn('phase', icon('loop') + 'Gestalt ' + rNum[phase], 'phase') : ''}
      </div>
      <article class="entry">
        <div class="overline">${boss ? 'Boss' : 'Gegner'} · Welle ${def.debut}</div>
        <h2>${def.name}</h2><h4>${def.one}</h4>
        <p>${def.trait}</p>
        ${boss ? '<p class="mechanic"><b>' + def.cast + ' II</b> · ' + def.second + '</p>' : ''}
        ${resistInfo(id)}
        <div class="facts">${token('heart', 'Durchbruch', def.loss)}${token('swords', 'Besiegt', p.slain[id] || 0)}${token('mask', 'Begegnet', p.seen[id] || 0)}</div>
        <em>${def.story}</em>
        ${boss ? '<p class="mechanic"><b>' + (p.slain[id] ? 'Echo erhalten' : 'Beute') + ' · ' + echoes[id].name + '</b> ' + echoes[id].desc + '</p>' : ''}
      </article>
    </div>
    <div class="roster">${roster(foeOrder.filter(k => !isBoss(k)))}<i></i>${roster([...bosses])}</div>`,
    'bestiary wide-frame',
  )
}
export function choices(g: Game) {
  const s = g.s,
    boss = s.cleared % 5 === 0
  return frame(
    `
    ${title('Welle ' + s.cleared + ' überstanden', boss ? 'Vermächtnis der Gefallenen' : 'Wähle ein Relikt')}
    <div class="earned">Wellenlohn ${money(s.bonus)} ${s.embers ? coals(waveEmbers(s.cleared)) : ''} <span class="reward-scope">Relikt für diesen Lauf</span></div>
    <div class="relics">
      ${s.offer
        .map((id, i) => {
          const r = relicById[id]
          return btn(
            'take:' + id,
            corners +
              shortcut(String(i + 1)) +
              '<span class="relic-art">' +
              relicArt(r.id) +
              '</span><span class="relic-detail">' +
              '<small>' +
              (r.kind === 'boss' ? 'Vermächtnis' : r.kind === 'secret' ? 'Verboten' : 'Relikt') +
              '</small><b>' +
              r.name +
              '</b><span>' +
              r.effect +
              '</span></span><i>Wählen</i>',
            'choice ' + r.kind,
          )
        })
        .join('')}
    </div>
    <footer>${btn('status', icon('relic') + 'Dein Lauf', 'simple')}${s.rerolls ? btn('reroll', icon('redo') + 'Neu ziehen (' + s.rerolls + ')', 'secondary') : ''}</footer>`,
    'choice-panel large-frame',
    false,
  )
}
export function results(g: Game) {
  const s = g.s,
    p = g.p
  const best = Object.entries(s.byTower).sort((a, b) => b[1] - a[1])[0]
  const last = s.lastLeak && foes[s.lastLeak]
  const gifts = bosses.filter(
    id => s.defeated.includes(id) && p.slain[id] === s.defeated.filter(k => k === id).length,
  )
  return frame(
    `
    <div class="ending">
     <div class="overline">${g.area.name} · Lauf ${p.runs}</div>
     <h1>${s.retreat ? 'Wacht beendet' : 'Die Zuflucht ist gefallen'}</h1>
     <div class="summary">${s.cleared} ${s.cleared === 1 ? 'Welle' : 'Wellen'} überstanden ${s.record ? ' · Neuer Rekord' : ''}</div>
     <div class="facts">${token('mask', 'Besiegt', s.kills)}${token('swords', 'Bosse', s.bossKills)}${token('shield', 'Paraden', s.parries)}${token('flame', 'Reaktionen', s.combos)}</div>
     ${best ? '<p class="top-tower">Stärkster Turm · ' + towers[best[0] as TowerId].name + ' (' + digits(best[1]) + ' Schaden)</p>' : ''}
     ${last && !s.retreat ? '<aside class="omen">' + icon('info') + '<div><b>' + last.name + '</b> · ' + last.trait + '</div></aside>' : ''}
     <div class="spoils">
       <div><small>Für den Schrein</small>${souls('+' + s.gain)}</div>
       <div class="reward-list">${gifts.map(id => btn('bossGifts', icon('relic') + 'Neues Echo · ' + echoes[id].name + ' ' + icon('right'), 'simple')).join('')}${
         s.feats
           .map(k => {
             const f = feats.find(f => f.id === k)!
             return '<span>' + icon('trophy') + f.title + ' +' + f.reward + '</span>'
           })
           .join('') || '<span>Seelen aus dieser Wacht</span>'
       }</div>
     </div>
     <div class="actions">${btn('shrine', icon('shrine') + 'Zum Schrein', 'primary')}${btn('again', icon('redo') + 'Neuer Lauf', 'secondary')}</div>
     <div class="loss-links">${btn('court', icon('camp') + 'Aschenhof ' + (s.embers ? coals('+' + s.embers) : ''), 'simple')}${btn('status', 'Rückblick ' + icon('right'), 'simple')}</div>
    </div>`,
    'loss',
    false,
  )
}
export function status(g: Game) {
  const s = g.s,
    b = g.b,
    kit = s.kit
  return frame(
    `
    ${title(g.area.name, 'Dein Lauf')}
    <div class="scrollinner">
    <div class="facts">${token('flag', 'Geschafft', s.cleared)}${token('mask', 'Besiegt', s.kills)}${token('swords', 'Schaden', digits(s.damage))}${token('shield', 'Paraden', s.parries)}${token('flame', 'Reaktionen', s.combos)}</div>
    <div class="status-columns"><article>
      <h3>${pacts[kit.pact].name}</h3>
      <p class="quiet">${kit.pact ? pacts[kit.pact].desc : 'Du kämpfst ohne einen zusätzlichen Schwur.'}</p>
      ${s.offering ? '<p class="line"><span>Gabe des Hofs</span><b>' + offerings[s.offering].name + '</b></p>' : ''}
      <div class="loadout">${kit.gear.map((item, i) => '<span data-tip="plain:' + (item >= 0 ? gear[item].name + ' · ' + gear[item].desc : gearSlots[i] + ' frei') + '">' + (item >= 0 ? armorArt(item) : icon('plus')) + '</span>').join('')}</div>
      ${s.mode === 'combat' && s.ward ? '<div class="line"><span>Unverwundbar</span><b>' + Math.ceil(s.ward) + ' s</b></div>' : ''}
      ${(s.mode === 'combat' ? s.blocks : b.guard) ? '<div class="line"><span>Schutz vor Durchbrüchen</span><b>' + (s.mode === 'combat' ? s.blocks : b.guard) + '</b></div>' : ''}
      ${['Turmschaden', 'Angriffstempo', 'Reichweite', 'Volltrefferchance', 'Gegen Bosse', 'Zauberkraft', 'Zauberpause', 'Seelen'].map((l, i) => '<div class="line"><span>' + l + '</span><b>' + percent([b.damage, b.speed, b.range, b.crit, b.boss, b.power, b.cooldown, b.souls * g.area.reward][i]) + '</b></div>').join('')}
      <div class="separate"></div><h3>Schaden nach Turm</h3>
      ${
        Object.entries(s.byTower)
          .sort((a, b) => b[1] - a[1])
          .map(
            ([k, v]) =>
              '<div class="line"><span>' +
              towers[k as TowerId].name +
              '</span><b>' +
              digits(v) +
              '</b></div>',
          )
          .join('') || '<p class="quiet">Noch kein Treffer</p>'
      }
    </article>
    <article>
      ${kit.echo ? '<h3>Echo · ' + echoes[kit.echo].name + '</h3><div class="relic-item">' + portrait(kit.echo, '', 2) + '<p>' + echoes[kit.echo].desc + '</p></div><div class="separate"></div>' : ''}
      <div class="catalog-link"><h3>Relikte · ${s.relics.length}</h3>${btn('collection', 'Sammlung ' + icon('right'), 'simple')}</div>
      ${
        s.relics
          .map(k => {
            const r = relicById[k]
            return (
              '<div class="relic-item">' +
              relicArt(r.id) +
              '<div><b>' +
              r.name +
              '</b><p>' +
              r.effect +
              '</p></div></div>'
            )
          })
          .join('') ||
        '<p class="quiet">Nach Welle 2 wählst du dein erstes Relikt. Alle fünf Wellen wartet ein Vermächtnis.</p>'
      }
    </article></div>
    </div>
    <footer>${btn('shrine', icon('shrine') + 'Schrein', 'secondary')}${btn('close', 'Zurück', 'primary')}</footer>`,
    'status mid-frame',
  )
}

export function collection(g: Game, id: string) {
  const item = relicById[id] || relics[0]
  const owned = g.p.found.includes(item.id)
  const carrying = g.s.relics.filter(k => k === item.id).length
  const header = { common: 'Relikte', secret: 'Verbotene Reliquien', boss: 'Vermächtnisse' }
  const source = {
    common:
      'Nach der zweiten und vierten Welle jedes Zyklus. Dein Turmdeck bestimmt, welche Relikte zur Wahl stehen.',
    secret: g.p.levels.legacy
      ? 'Kann nach einer normalen Welle unter den Relikten sein.'
      : 'Im Schrein unter Baukunst freizuschalten.',
    boss: 'Nach jeder überstandenen Bosswelle.',
  }
  return frame(
    `
    ${title(g.p.found.length + ' von ' + relics.length + ' gefunden', 'Reliktsammlung')}
    <div class="gallery-body">
      <article class="exhibit">
        <div class="relic-art">${relicArt(item.id)}</div>
        <div>
          <div class="overline">${carrying ? 'Im Lauf · ' + carrying + ' ×' : owned ? 'Gefunden' : 'Noch unentdeckt'}</div>
          <h3>${item.name}</h3>
          <p>${item.effect}</p>
          <p class="quiet">${source[item.kind]}</p>
        </div>
      </article>
      <div class="scrollinner gallery-grid">
        ${(['common', 'secret', 'boss'] as const)
          .map(kind => {
            const entries = relics.filter(r => r.kind === kind)
            return (
              '<h3>' +
              header[kind] +
              ' <small>' +
              entries.filter(r => g.p.found.includes(r.id)).length +
              ' / ' +
              entries.length +
              '</small></h3><div>' +
              entries
                .map(r =>
                  btn(
                    'examine:' + r.id,
                    relicArt(r.id) + (g.p.found.includes(r.id) ? icon('tick') : ''),
                    'specimen ' + (r === item ? 'current ' : '') + (g.p.found.includes(r.id) ? 'seen' : ''),
                    'aria-label="' + r.name + '" aria-pressed="' + (r === item) + '"',
                  ),
                )
                .join('') +
              '</div>'
            )
          })
          .join('')}
      </div>
    </div>`,
    'gallery large-frame',
  )
}
