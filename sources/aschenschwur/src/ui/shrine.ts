import {
  towerIds,
  spellIds,
  towers,
  spells,
  spellKeys,
  elements,
  type TowerId,
  type SpellId,
} from '../data/arsenal'
import { maps } from '../data/maps'
import {
  feats,
  gear,
  gearSlots,
  pacts,
  sets,
  gearCount,
  type Profile,
  price,
  lockReason,
  nodes,
  nodeById,
  type Node,
  ownedTower,
  ownedSpell,
  magicSlots,
  towerSlots,
  statsFor,
} from '../data/progression'
import { echoes } from '../data/echoes'
import { bosses, foes } from '../data/bestiary'
import { portrait } from '../view/creatures'
import { relics } from '../data/relics'
import { type Game } from '../sim/game'
import type { Court } from '../sim/court'
import { magic, armorArt, towerArt, url } from '../view/assets'
import { btn, icon, arrow, souls, coals, closeButton, money, digits, percent } from './ink'
const tabs = {
  talents: 'Talente',
  units: 'Türme',
  paths: 'Baukunst',
  magic: 'Zauber',
  spaces: 'Plätze',
  gear: 'Rüstung',
  echoes: 'Echos',
  pacts: 'Schwüre',
  regions: 'Gebiete',
  history: 'Chronik',
}
export type Tab = keyof typeof tabs
export interface ShrineState {
  tab: Tab
  swap: number
  candidate: string
  focusSet: number
}
export const newShrine = (): ShrineState => ({ tab: 'talents', swap: -1, candidate: '', focusSet: 0 })
const cardImage = (inner: string) => '<div class="node-art">' + inner + '</div>'
const owned = '<span class="owned">' + icon('tick') + 'Erlernt</span>'
const chosen = '<span class="owned">' + icon('tick') + 'Aktiv</span>'
function shop(p: Profile, can: boolean, id: string, used = owned) {
  const n = nodeById[id]
  if (!n || price(p, n) === undefined) return used
  const cost = price(p, n),
    locked = lockReason(p, n)
  if (locked) return '<span class="prereq">' + icon('lock') + locked + '</span>'
  return btn(
    'buy:' + id,
    souls(cost) + '<span>' + (n.costs.length > 1 ? 'Erhöhen' : 'Freischalten') + '</span>',
    'buy ' + (p.souls < cost ? 'expensive' : ''),
    'aria-label="' + n.title + ' für ' + cost + ' Seelen kaufen" ' + (can ? '' : 'disabled'),
  )
}
function row(iconHtml: string, name: string, text: string, action: string, extra = '', rank = '') {
  return (
    '<article class="node ' +
    extra +
    '">' +
    cardImage(iconHtml) +
    '<div class="node-detail"><div class="node-head"><h4>' +
    name +
    '</h4>' +
    rank +
    '</div><p>' +
    text +
    '</p><div class="node-footer">' +
    action +
    '</div></div></article>'
  )
}
function nodeCard(p: Profile, can: boolean, n: Node) {
  const multi = n.costs.length > 1,
    lvl = p.levels[n.id] || 0
  const rank = multi ? '<span class="rank">' + lvl + ' / ' + n.costs.length + '</span>' : ''
  const ownedAll = lvl >= n.costs.length
  const art = n.id.startsWith('path-') ? towerArt(n.id.slice(5) as TowerId, 'b') : magic(n.icon)
  return row(
    art,
    n.title,
    n.desc,
    shop(p, can, n.id),
    ownedAll ? 'done' : lockReason(p, n) ? 'dark' : '',
    rank,
  )
}
export function equipment(
  p: Profile,
  kind: 'units' | 'magic',
  { swap, candidate }: ShrineState,
  can: boolean,
) {
  const isTower = kind === 'units'
  const active: string[] = isTower ? p.kit.towers : p.kit.spells
  const cap = isTower ? towerSlots(p) : magicSlots(p)
  const ids: string[] = isTower ? [...towerIds] : [...spellIds]
  const art = (id: string) => (isTower ? towerArt(id as TowerId) : magic(ids.indexOf(id)))
  const name = (id: string) => (isTower ? towers[id as TowerId].name : spells[id as SpellId].name)
  const prompt = candidate
    ? 'Wo soll ' + name(candidate) + ' hin? ' + btn('cancelSwap', 'Abbrechen', 'simple')
    : swap >= 0
      ? 'Wähle unten einen Ersatz für Platz ' + (swap + 1) + '.'
      : 'Zum Tauschen kannst du erst eine Karte oder einen Platz wählen.'
  const swapBar =
    '<div class="swap-box"><div class="swap-label"><h3>' +
    (isTower ? 'Aktive Türme' : 'Aktive Zauber') +
    '</h3><span>' +
    prompt +
    '</span></div><div class="equipped">' +
    Array.from({ length: cap }, (_, i) =>
      btn(
        'swap:' + i,
        '<i>' +
          (active[i] ? art(active[i]) : icon('plus')) +
          '</i><span>' +
          (isTower ? i + 1 : spellKeys[i]) +
          '</span>',
        'slot ' + (candidate || i === swap ? 'active' : ''),
        'aria-label="Platz ' +
          (i + 1) +
          (active[i] ? ' · ' + name(active[i]) : '') +
          '" ' +
          (can ? '' : 'disabled'),
      ),
    ).join('') +
    (cap < (isTower ? 6 : 4)
      ? btn(
          'tab:spaces',
          icon('lock'),
          'slot lockslot',
          'aria-label="Platz freischalten" data-tip="plain:Plätze freischalten"',
        )
      : '') +
    '</div></div>'
  return (
    swapBar +
    '<div class="node-grid">' +
    ids
      .map(id => {
        const t = towers[id as TowerId],
          sp = spells[id as SpellId],
          activeIdx = active.indexOf(id)
        const unlocked = isTower ? ownedTower(p, id as TowerId) : ownedSpell(p, id as SpellId)
        let action = shop(p, can, (isTower ? 'tower-' : 'spell-') + id)
        const title = name(id)
        if (unlocked) {
          action =
            candidate === id
              ? btn('cancelSwap', 'Abbrechen', 'equip')
              : activeIdx >= 0 && swap < 0
                ? chosen
                : btn(
                    'equip:' + id,
                    swap >= 0
                      ? swap === activeIdx
                        ? 'Behalten'
                        : 'Platz ' + (swap + 1) + ' belegen'
                      : active.length < cap
                        ? 'Ausrüsten'
                        : 'Austauschen',
                    'equip',
                    can ? '' : 'disabled',
                  )
        }
        const description = isTower
          ? '<b style="color:' +
            elements[t.element].color +
            '">' +
            elements[t.element].name +
            '</b> · ' +
            t.desc
          : sp.desc
        return row(
          art(id),
          title,
          description,
          action,
          activeIdx >= 0 ? 'done' : '',
          isTower ? money(t.cost) : '<span class="rank">' + sp.cd + ' s</span>',
        )
      })
      .join('') +
    '</div>'
  )
}
function armor(p: Profile, focus: number, can: boolean) {
  const selected = sets[focus],
    count = gearCount(p, focus)
  return (
    '<div class="rig"><div class="rig-title"><h3>Angelegt</h3><span>Die Rüstung deiner Figur folgt dem Brustteil.</span></div><div class="loadout">' +
    p.kit.gear
      .map((id, i) => {
        const lock = (i === 2 && !p.levels.gloves) || (i === 3 && !p.levels.ring)
        return btn(
          lock ? 'tab:spaces' : id < 0 ? 'emptyGear' : 'unequip:' + i,
          '<i>' +
            (id < 0 ? icon(lock ? 'lock' : 'plus') : armorArt(id)) +
            '</i><small>' +
            gearSlots[i] +
            '</small>',
          'gear-slot',
          'data-tip="plain:' +
            (lock ? 'Platz freischalten' : id < 0 ? 'Leer' : gear[id].name + ' · ' + gear[id].desc) +
            '" aria-label="' +
            (id >= 0 ? gear[id].name + ' ablegen' : gearSlots[i]) +
            '"',
        )
      })
      .join('') +
    '</div></div><div class="set-select">' +
    sets
      .map((s, i) =>
        btn('set:' + i, s.name + '<small>' + gearCount(p, i) + '/4</small>', i === focus ? 'active' : ''),
      )
      .join('') +
    '</div>' +
    '<div class="set-bonuses"><span class="' +
    (count >= 2 ? 'yes' : '') +
    '"><b>2 Teile</b> ' +
    selected.two +
    '</span><span class="' +
    (count >= 4 ? 'yes' : '') +
    '"><b>4 Teile</b> ' +
    selected.four +
    '</span></div><div class="node-grid">' +
    gear
      .slice(focus * 4, focus * 4 + 4)
      .map((obj, i) => {
        const idx = focus * 4 + i,
          active = p.kit.gear[i] === idx
        const action = shop(
          p,
          can,
          'gear-' + idx,
          active ? chosen : btn('wear:' + idx, 'Anlegen', 'equip', can ? '' : 'disabled'),
        )
        return row(
          armorArt(idx),
          obj.name,
          obj.desc,
          action,
          active ? 'done' : '',
          '<span class="rank">' + gearSlots[i] + '</span>',
        )
      })
      .join('') +
    '</div>'
  )
}
function echoList(p: Profile, can: boolean) {
  return (
    '<p class="lead">Besiege einen Boss, um sein Echo zu erhalten. Vor jedem Lauf kannst du ein Echo an dich binden.</p><div class="node-grid">' +
    bosses
      .map(id => {
        const active = p.kit.echo === id,
          unlocked = !!p.slain[id],
          boss = foes[id],
          echo = echoes[id]
        const action = unlocked
          ? (active ? chosen : '') +
            btn('bind:' + id, active ? 'Lösen' : 'Binden', 'equip', can ? '' : 'disabled')
          : btn('foe:' + id, icon('lock') + boss.name + ' besiegen ' + arrow, 'prereq')
        return row(
          portrait(id, active ? 'live' : '', 2),
          echo.name,
          '<b>' + boss.name + '</b> · ' + echo.desc,
          action,
          active ? 'done' : !unlocked ? 'dark' : '',
          '<span class="rank">Welle ' + boss.debut + '</span>',
        )
      })
      .join('') +
    '</div>'
  )
}
function journal(p: Profile, c: Court) {
  return (
    '<div class="chronicle"><div class="journal-stats">' +
    [
      ['Wachten', p.runs],
      ['Feinde', p.kills],
      ['Paraden', p.parries],
      ['Seelen', p.earned],
      ['Relikte', p.found.length + ' / ' + relics.length],
    ]
      .map(([k, v]) => '<div><small>' + k + '</small><b>' + v + '</b></div>')
      .join('') +
    '</div>' +
    '<div class="court-history">' +
    btn('court', icon('camp') + 'Aschenhof ' + arrow, 'simple') +
    '<span>Abgeholt ' +
    coals(digits(c.claimed.embers)) +
    ' ' +
    souls(digits(c.claimed.souls)) +
    ' · ' +
    digits(c.claimed.journeys) +
    (c.claimed.journeys === 1 ? ' Reise' : ' Reisen') +
    '</span></div>' +
    '<div class="catalog-link"><h3>Erinnerungen · ' +
    p.trophies.length +
    ' / ' +
    feats.length +
    '</h3>' +
    btn('collection', 'Reliktsammlung ' + arrow, 'simple') +
    '</div><p class="quiet">Die Prämie erhältst du einmalig am Ende deiner Wacht.</p><div class="node-grid">' +
    feats
      .map(f =>
        row(
          magic(f.icon),
          f.title,
          f.desc,
          p.trophies.includes(f.id)
            ? '<span class="owned">' + icon('tick') + 'Erhalten</span>'
            : souls('+' + f.reward),
          p.trophies.includes(f.id) ? 'done' : '',
        ),
      )
      .join('') +
    '</div>' +
    (p.history.length
      ? '<h3>Letzte Wachten</h3>' +
        p.history
          .map(
            l =>
              '<div class="line"><span>' +
              maps[l.region].name +
              '</span><span>' +
              l.waves +
              (l.waves === 1 ? ' Welle' : ' Wellen') +
              '</span><span>' +
              l.kills +
              (l.kills === 1 ? ' Feind' : ' Feinde') +
              '</span>' +
              souls(l.souls) +
              '</div>',
          )
          .join('')
      : '') +
    '</div>'
  )
}
export function shrine(g: Game, state: ShrineState, c: Court) {
  const p = g.p,
    kit = p.kit,
    b = statsFor(p),
    can = g.freshPlan || g.s.mode === 'lost'
  const tab = state.tab,
    hero = sets[Math.max(0, Math.floor(kit.gear[1] / 4))]
  let content = ''
  switch (tab) {
    case 'units':
    case 'magic':
      content = equipment(p, tab, state, can)
      break
    case 'gear':
      content = armor(p, state.focusSet, can)
      break
    case 'echoes':
      content = echoList(p, can)
      break
    case 'history':
      content = journal(p, c)
      break
    case 'pacts':
      content =
        '<p class="lead">Ein Schwur gilt für den ganzen Lauf. Du kannst ihn vor jeder Wacht wechseln.</p><div class="node-grid">' +
        pacts
          .map((a, i) =>
            row(
              magic(a.icon),
              a.name,
              a.desc,
              shop(
                p,
                can,
                'pact-' + i,
                kit.pact === i ? chosen : btn('choosePact:' + i, 'Schwören', 'equip', can ? '' : 'disabled'),
              ),
              kit.pact === i ? 'done' : '',
            ),
          )
          .join('') +
        '</div>'
      break
    case 'regions':
      content =
        '<div class="regions">' +
        maps
          .map(
            (area, i) =>
              '<article class="region ' +
              (i === kit.region ? 'done' : '') +
              '"><img src="' +
              url(area.file) +
              '" alt="' +
              area.name +
              '"><div><h3>' +
              area.name +
              '</h3><small>Rekord ' +
              p.records[i] +
              ' · Seelen ' +
              percent(area.reward) +
              '</small><p>' +
              area.text +
              '</p>' +
              shop(
                p,
                can,
                'map-' + i,
                kit.region === i
                  ? chosen
                  : btn('chooseArea:' + i, 'Auswählen', 'equip', can ? '' : 'disabled'),
              ) +
              '</div></article>',
          )
          .join('') +
        '</div>'
      break
    default:
      content =
        (tab === 'paths'
          ? '<p class="lead">Auf Stufe III wählst du einen von zwei Pfaden. Die zweite Spezialisierung jedes Turms kannst du hier erlernen.</p>'
          : tab === 'talents'
            ? '<p class="lead">Deine Talente bleiben über alle Läufe erhalten.</p>'
            : '') +
        '<div class="node-grid">' +
        nodes
          .filter(n => n.tab === tab)
          .map(n => nodeCard(p, can, n))
          .join('') +
        '</div>'
  }
  return `<section class="sanctuary" role="dialog" aria-modal="true" aria-label="Schrein" style="--hall:url(${url(hero.bg)})">
    <div class="shrine-side">
      <div class="shrine-heading"><div class="overline">Aschenschwur</div><h1>Schrein</h1></div>
      <div class="shrine-body">
        <h3>${pacts[kit.pact].name}</h3>
        ${btn('tab:regions', maps[kit.region].name + arrow, 'map-link')}
        <div class="base-stats"><span>${icon('heart')}${b.life}</span>${money(b.gold + 65)}<span>${icon('swords')}${percent(b.damage)}</span></div>
      </div>
    </div>
    <div class="archive">
      <header><span>Rekord · Welle ${p.best}</span>${souls(digits(p.souls))}${closeButton()}</header>
      <nav class="tabs">${Object.entries(tabs)
        .map(([k, n]) => btn('tab:' + k, n, k === tab ? 'active' : '', 'aria-pressed="' + (k === tab) + '"'))
        .join('')}</nav>
      ${!can ? '<div class="view-note">' + icon('lock') + '<span>Käufe und Ausrüstung sind zwischen den Läufen möglich.</span>' + btn('end', 'Lauf beenden ' + arrow, 'simple') + '</div>' : ''}
      <div class="scrollinner shopgrid">${content}</div>
      <footer>
        <span class="quiet">${can ? (g.freshPlan ? 'Änderungen setzen die erste Bauphase zurück.' : 'Deine Käufe werden automatisch gespeichert.') : 'In diesem Lauf gesammelt'}${!can ? ' ' + souls(g.earned) : ''}</span>
        ${btn(g.s.mode === 'lost' ? 'again' : 'home', icon('play') + (g.s.mode === 'lost' ? 'Neuer Lauf' : g.freshPlan ? 'Zur Wacht' : 'Weiterspielen'), 'primary')}
      </footer>
    </div>
  </section>`
}
