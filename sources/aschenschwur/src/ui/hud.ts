import {
  type TowerId,
  type SpellId,
  spellIds,
  spellKeys,
  towers,
  spells,
  priorities,
  rNum,
  elements,
} from '../data/arsenal'
import { foes, type Kind } from '../data/bestiary'
import { relicArt } from '../view/relics'
import { relicById } from '../data/relics'
import { type Point, clamp } from '../data/maps'
import { type Game, resistance, relentless } from '../sim/game'
import { TELEGRAPH, type Unit, type Tower } from '../sim/model'
import { omens } from '../sim/waves'
import type { Board } from '../view/board'
import type { Options } from '../save'
import { towerArt, crest, magic, soul, coin } from '../view/assets'
import { get, btn, ibtn, icon, divider, edge, money, shortcut, corners, digits, percent } from './ink'
import { portrait } from '../view/creatures'

export function arsenal(g: Game, small = false) {
  return g.s.kit.towers
    .map((id, i) => {
      const def = towers[id],
        el = elements[def.element],
        price = g.cost(id)
      return btn(
        (small ? 'make:' : 'build:') + id,
        edge +
          '<span class="artwell">' +
          towerArt(id) +
          '</span>' +
          (!small ? shortcut(String(i + 1)) : '') +
          '<span class="tname">' +
          def.name +
          '</span>' +
          money(price),
        'tower-card ' + (small ? 'mini ' : '') + (price > g.s.gold ? 'poor' : ''),
        'style="--tone:' +
          el.color +
          '" aria-label="' +
          def.name +
          ' für ' +
          price +
          ' Gold" data-tip="tower:' +
          id +
          '" data-cost="' +
          price +
          '" data-pick="' +
          id +
          '"',
      )
    })
    .join('')
}

export function header(g: Game, o: Options) {
  const s = g.s,
    combat = s.mode === 'combat',
    boss = s.wave % 5 === 0,
    ring = s.plan.omen
  const label = boss ? 'Bosswelle' : 'Welle'
  const warning = ring ? omens[ring].name : boss ? foes[s.plan.reveal!].name : ''
  const groups = s.plan.groups
  const head = groups[0].kind
  const weak = Object.entries(foes[head].res)
    .filter(([, v]) => v < 0)
    .sort((a, b) => a[1] - b[1])
    .map(([k]) => elements[k as keyof typeof elements].name)
  const spotlight = s.plan.reveal || head
  const scouting =
    groups.length === 1
      ? '<b>' + groups[0].count + ' × ' + foes[head].name + '</b>'
      : '<b>' + s.plan.sum + ' Gegner</b>'
  const warningText =
    groups.length === 1
      ? 'Schwach gegen ' + weak.slice(0, 2).join(' und ')
      : ring
        ? omens[ring].name
        : 'Vorneweg · ' + foes[spotlight].name
  return `
    <div id="vitals">
      ${btn('status', crest + '<span id="protection" hidden>' + icon('shield') + '<b id="guardTime"></b></span>', 'coat', 'aria-label="Lauf und Ausrüstung" data-tip="run"')}
      <div class="vital-body">
        ${btn('status', '<span class="hprow"><b>Zuflucht</b><span id="life"></span></span><i class="life-gauge"><i id="hp"></i></i>', 'health', 'data-tip="heart"')}
        <div class="resources">
          ${btn('gold', coin + '<span id="gold"></span>', 'res', 'aria-label="Gold" data-tip="gold"')}
          <i class="separator"></i>
          ${btn('shrine', soul + '<span id="souls"></span>', 'res soul-res', 'aria-label="Seelen und Schrein" data-tip="souls"')}
        </div>
      </div>
    </div>
    <div class="ticker ${boss ? 'blood' : ''}">
      ${btn('forecast', divider(label + ' <b>' + s.wave + '</b>') + '<span class="place">' + g.area.name + (warning ? ' <i></i> ' + warning : '') + ' ' + icon('down') + '</span>', 'wave', 'data-tip="forecast" aria-label="Welle ' + s.wave + ' ansehen"')}
      ${combat ? '<div class="wave-rail"><i id="waveFill"></i></div>' : ''}
    </div>
    <nav id="controls" aria-label="Menü">
      ${btn('court', icon('camp') + '<span>Aschenhof</span><i hidden></i>', 'shrine-btn court-btn', 'aria-label="Aschenhof" data-tip="plain:Aschenhof · Glut und Seelen sammeln (A)"')}
      ${btn('shrine', icon('shrine') + '<span>Schrein</span>', 'shrine-btn', 'aria-label="Schrein" data-tip="shrine"')}
      ${ibtn('book', 'book', 'Bestiarium')}
      ${ibtn('sound', o.mute ? 'mute' : 'sound', o.mute ? 'Ton einschalten' : 'Ton ausschalten', 'volume')}
      ${ibtn('pause', 'gear', 'Menü & Einstellungen')}
    </nav>
    ${btn('stewardOff', icon('shield') + '<span>Vogt</span>' + icon('close'), 'steward-stop', 'hidden aria-label="Vogt anhalten" data-tip="plain:Vogt anhalten (V)"')}
    <div id="mobile-forecast">
      ${btn('forecast', portrait(spotlight) + '<span>' + scouting + '<small>' + warningText + '</small></span>' + icon('right'), 'mob-group')}
    </div>
    <div id="tools">
      ${ibtn('guide', 'help', 'Spielhilfe')}
      ${ibtn('zoom', 'zoom', 'Karte vergrößern', 'mapzoom')}
    </div>
    <div id="keeps">
      ${
        s.relics.length
          ? btn(
              'status',
              s.relics
                .slice(-5)
                .map(id => '<i data-tip="relic:' + id + '">' + relicArt(id) + '</i>')
                .join('') + (s.relics.length > 5 ? '<b>+' + (s.relics.length - 5) + '</b>' : ''),
              'relic-row',
              'aria-label="Relikte ansehen" data-tip="run"',
            )
          : ''
      }
    </div>
    <div class="dock" data-count="${s.kit.towers.length}" data-spells="${s.kit.spells.length}">
      <div class="spell-bank">
        <div class="group-title">${divider('Zauber')}</div>
        <div class="spell-list">
          ${s.kit.spells.map((id, i) => btn('spell:' + id, '<i class="orb">' + magic(spellIds.indexOf(id)) + '<i class="cool"></i><b></b></i>' + shortcut(spellKeys[i]), 'spell', 'aria-label="' + spells[id].name + '" data-spell="' + id + '" data-tip="spell:' + id + '" style="--tone:' + spells[id].hue + '"')).join('')}
        </div>
      </div>
      <div class="tower-bank">
       <div id="intent"></div>
       <div id="cards" role="group" aria-label="Türme bauen">${arsenal(g)}</div>
      </div>
      <div class="advance">
        <div class="threat">
          ${btn('forecast', icon('mask') + '<span id="incoming">' + s.plan.sum + ' Gegner</span>' + icon('right'), 'enemy-count', 'aria-label="Gegnervorschau" data-tip="forecast"')}
          <i class="separator"></i>
          ${btn('speed', icon('faster') + '<b id="rate" data-selected="' + o.speed + '">' + o.speed + '×</b>', 'speed', 'aria-label="Spieltempo" data-tip="plain:Spieltempo wechseln (T)"')}
          ${btn('auto', icon('loop'), 'auto ' + (o.auto ? 'enabled' : ''), 'aria-label="Automatische Wellen" aria-pressed="' + o.auto + '" data-tip="plain:Automatischer Start ' + (o.auto ? 'an' : 'aus') + '"')}
        </div>
        ${btn(combat ? 'pause' : 'start', edge + icon(combat ? 'pause' : 'play') + '<span id="launch">' + (combat ? 'Pausieren' : 'Welle starten') + '</span>', 'primary launch ' + (combat ? 'combat' : ''), 'aria-label="' + (combat ? 'Pausieren' : 'Welle starten') + '"')}
      </div>
    </div>
    <div id="boss" hidden>
      <div class="boss-meta"><span id="bossTitle"></span><span id="bossValue"></span></div>
      <div class="boss-health"><i></i><i id="bossFill"></i></div>
      <div id="bossCast" hidden>
        <div class="cast-rail"><i id="zone"></i><i id="needle"></i></div>
        ${btn('parry', '<span id="bossCue"></span><b>Kontern</b>' + shortcut('Leertaste'), 'counter')}
      </div>
    </div>`
}
export function intent(b: Board, g: Game, o: Options) {
  const cur = b.cursor,
    s = g.s
  const spell = cur.spell,
    t = cur.build
  let txt = ''
  if (spell) txt = spells[spell].name + ' · Ziel auf dem Weg wählen'
  else if (t) txt = towers[t].name + ' · Bauplatz wählen'
  else if (cur.site >= 0) txt = ''
  else if (!s.towers.length && s.mode === 'ready') txt = 'Baue mindestens einen Turm.'
  else if (g.freshPlan && o.tips && !g.p.runs && s.towers.length < 3)
    txt = 'Wähle einen Bauplatz oder ziehe einen Turm auf das Feld.'
  else if (s.mode === 'ready' && o.tips && s.wave === 2 && !g.p.runs)
    txt = 'Klicke auf einen Turm, um ihn aufzuwerten.'
  else if (s.mode === 'ready' && o.tips && s.wave === 3 && !g.p.runs)
    txt = 'Eisenwachen sind schwach gegen Blitz.'
  else if (s.mode === 'ready' && s.wave % 5 === 0) txt = 'Kontere im goldenen Zeitfenster.'
  else if (s.mode === 'combat' && s.focus) txt = 'Fokus · ' + foes[g.unit(s.focus)?.kind ?? 'pilgrim'].name
  const msg = get('intent')
  msg.innerHTML = txt
    ? t || spell || s.focus
      ? btn('cancel', txt + icon('close'), 'cancel-target')
      : '<span>' + txt + '</span>'
    : ''
  msg.hidden = !txt
  for (const el of get('hud').querySelectorAll<HTMLElement>('[data-pick]'))
    el.classList.toggle('picked', cur.build === el.dataset.pick)
  for (const el of get('hud').querySelectorAll<HTMLElement>('[data-spell]'))
    el.classList.toggle('picked', cur.spell === el.dataset.spell)
  b.canvas.classList.toggle('target', !!(cur.build || cur.spell))
}
const update = (id: string, v: string) => {
  const el = get(id)
  if (el?.textContent !== v) el.textContent = v
}
export function live(g: Game, auto: number) {
  const s = g.s,
    boss = g.boss
  update('gold', digits(s.gold))
  const soulsText = digits(g.p.souls) + (s.mode !== 'lost' && g.earned ? ' +' + digits(g.earned) : '')
  update('souls', soulsText)
  get('vitals').classList.toggle('long-tally', soulsText.length + digits(s.gold).length > 8)
  update('life', s.health + ' / ' + s.max)
  get('hp').style.width = percent(s.health / s.max).replace(' ', '')
  get('vitals').classList.toggle('danger', s.health / s.max <= 0.28)
  const blocks = s.mode === 'combat' ? s.blocks : g.b.guard
  get('protection').hidden = !s.ward && !blocks
  update('guardTime', s.ward > 0 ? Math.ceil(s.ward) + ' s' : String(blocks))
  get('vitals').classList.toggle('guarded', s.ward > 0)
  for (const el of document.querySelectorAll<HTMLElement>('[data-cost]'))
    el.classList.toggle('poor', s.gold < Number(el.dataset.cost))
  for (const el of get('hud').querySelectorAll<HTMLElement>('[data-spell]')) {
    const id = el.dataset.spell as SpellId
    const cd = s.cooldown[id] || 0
    el.classList.toggle('spent', cd > 0)
    el.querySelector('b')!.textContent = cd > 0 ? String(Math.ceil(cd)) : ''
    el.style.setProperty('--cd', (cd / g.cooldown(id)) * 360 + 'deg')
  }
  if (s.mode === 'combat') {
    const left = s.plan.sum - s.cursor + g.alive
    update('incoming', left + ' übrig')
    get('waveFill').style.width = Math.min(100, Math.max(0, ((s.cursor - g.alive) / s.plan.sum) * 100)) + '%'
  } else if (s.mode === 'ready') update('launch', auto > 0 ? 'Start in ' + Math.ceil(auto) : 'Welle starten')
  get('boss').hidden = !boss || s.mode !== 'combat'
  if (!boss) update('rate', get('rate').dataset.selected + '×')
  if (boss) {
    const u = boss,
      def = foes[u.kind]
    update(
      'bossTitle',
      def.name +
        ' · ' +
        (u.phase === 2 ? 'II' : 'I') +
        (u.kind === 'serpent' && u.flipped ? ' · Gehäutet' : '') +
        (u.timer === -1 && u.cast ? ' · Geschützt' : ''),
    )
    update(
      'bossValue',
      digits(Math.ceil(u.hp)) + ' / ' + digits(u.max) + (u.shield ? ' +' + digits(u.shield) : ''),
    )
    get('bossFill').style.width = (u.hp / u.max) * 100 + '%'
    get('bossCast').hidden = !u.cast
    get('rate').textContent = (u.cast ? 1 : get('rate').dataset.selected || '1') + '×'
    get('boss').classList.toggle('parry-open', !!u.cast && u.cast <= g.parryTime && !s.parryLock)
    get('boss').classList.toggle('failed', !!s.parryLock)
    if (u.cast) {
      get('zone').style.width = (g.parryTime / TELEGRAPH) * 100 + '%'
      get('needle').style.left = (1 - u.cast / TELEGRAPH) * 100 + '%'
      update('bossCue', s.parryLock ? 'Zu früh' : u.cast <= g.parryTime ? 'Jetzt!' : def.cast!)
    }
  }
}

export function resistInfo(id: Kind, g?: Game, unit?: Unit) {
  const u = unit || { kind: id, flipped: false, shred: 0, phase: 1 }
  const keys = (Object.keys(elements) as Array<keyof typeof elements>).map(k => ({
    k,
    v: resistance(u, k, g?.s),
  }))
  return (
    '<div class="resists">' +
    ['Schwäche', 'Resistenz']
      .map((key, i) => {
        const a = keys.filter(r => (i ? r.v > 0 : r.v < 0)).sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
        return (
          '<div class="' +
          (i ? 'hard' : 'weak') +
          '"><small>' +
          key +
          '</small><div>' +
          (a
            .map(
              ({ k, v }) =>
                '<span><i style="background:' +
                elements[k].color +
                '"></i>' +
                elements[k].name +
                ' ' +
                Math.abs(v) +
                ' %</span>',
            )
            .join('') || 'Keine') +
          '</div></div>'
        )
      })
      .join('') +
    '</div>'
  )
}

export function towerStats(g: Game, id: TowerId, t?: Tower) {
  const def = towers[id],
    rank = t?.rank || 1,
    branch = t?.branch || ''
  const amt = digits(g.hit(id, rank, branch)),
    interval = (t ? g.interval(t) : def.interval / g.b.speed).toFixed(2).replace('.', ',')
  const range = digits(g.range(id, rank, branch))
  return (
    '<div class="stats"><span>' +
    icon('swords') +
    amt +
    '</span><span>' +
    icon('time') +
    interval +
    ' s</span><span>' +
    icon('range') +
    range +
    '</span></div>'
  )
}
export function towerTip(g: Game, id: TowerId, t?: Tower) {
  const def = towers[id],
    el = elements[def.element]
  return (
    '<div class="title-line"><b>' +
    def.name +
    (t ? ' ' + rNum[t.rank] : '') +
    '</b>' +
    (!t ? money(g.cost(id)) : '') +
    '</div>' +
    '<small style="color:' +
    el.color +
    '">' +
    el.name +
    ' · ' +
    def.title +
    '</small>' +
    towerStats(g, id, t) +
    '<p>' +
    def.desc +
    '</p>' +
    (t?.branch ? '<p>' + def[t.branch][0] + ' · ' + def[t.branch][1] + '</p>' : '')
  )
}

export function tip(g: Game, code: string) {
  const [type, id] = code.split(':')
  switch (type) {
    case 'tower':
      return towerTip(g, id as TowerId)
    case 'spell': {
      const k = id as SpellId,
        def = spells[k]
      return (
        '<div class="title-line"><b>' +
        def.name +
        '</b><small>' +
        Math.ceil(g.cooldown(k)) +
        ' s</small></div><p>' +
        def.desc +
        '</p><em>' +
        (def.radius ? 'Auf der Karte zielen.' : 'Wirkt sofort.') +
        ' Nur im Kampf.</em>'
      )
    }
    case 'run': {
      const blocks = g.s.mode === 'combat' ? g.s.blocks : g.b.guard
      const msg =
        g.s.ward > 0
          ? 'Für ' + Math.ceil(g.s.ward) + ' s unverwundbar.'
          : blocks
            ? 'Die Zuflucht wehrt ' +
              (blocks === 1 ? 'den nächsten Durchbruch' : blocks + ' Durchbrüche') +
              ' ab.'
            : ''
      return (
        '<b>Dein Lauf</b><p>Relikte, Rüstung und alle aktiven Boni ansehen.</p>' +
        (msg ? '<em>' + msg + '</em>' : '')
      )
    }
    case 'heart':
      return '<b>Die Zuflucht</b><p>Wird das Licht ausgelöscht, endet der Lauf. Deine Seelen bleiben.</p>'
    case 'gold':
      return '<b>Gold</b><p>Bezahle Bauten und Aufwertungen in diesem Lauf. Abschüsse und überstandene Wellen bringen Nachschub.</p>'
    case 'souls':
      return (
        '<b>Seelen</b><p>' +
        digits(g.p.souls) +
        ' im Schrein. ' +
        (g.s.mode === 'lost' ? '' : g.earned + ' kommen nach diesem Lauf dazu. ') +
        'Schalte damit dauerhaft neue Fähigkeiten frei.</p>'
      )
    case 'shrine':
      return '<b>Schrein</b><p>Türme, Zauber und Ausrüstung freischalten. Vor der ersten Welle kannst du deinen Schwur wechseln.</p>'
    case 'forecast':
      return (
        '<b>Welle ' +
        g.s.wave +
        '</b>' +
        g.s.plan.groups.map(gr => '<p>' + gr.count + ' × ' + foes[gr.kind].name + '</p>').join('') +
        '<em>Details und Resistenzen ansehen</em>'
      )
    case 'relic':
      return '<b>' + relicById[id].name + '</b><p>' + relicById[id].effect + '</p>'
    case 'plain':
      return '<span>' + id + '</span>'
    default:
      return ''
  }
}
export function enemyTip(g: Game, u: Unit) {
  const def = foes[u.kind]
  return (
    '<div class="title-line"><b>' +
    def.name +
    '</b><small>' +
    digits(u.hp) +
    ' LP</small></div><p>' +
    def.trait +
    '</p>' +
    resistInfo(u.kind, g, u) +
    '<em>' +
    (relentless(u) ? 'Raserei · unaufhaltsam' : 'Klick setzt den Zielfokus') +
    '</em>'
  )
}
export function siteBox(g: Game, site: number) {
  const t = g.towerAt(site)
  const close = ibtn('cancel', 'close', 'Schließen', 'close')
  if (!t)
    return corners + close + '<h3>Turm errichten</h3><div class="build-list">' + arsenal(g, true) + '</div>'
  const def = towers[t.kind],
    limit = g.rankLimit
  let upgrades = ''
  if (t.rank < limit) {
    const cost = g.cost(t.kind, t.rank + 1)
    if (t.rank === 2) {
      upgrades = (['a', 'b'] as const)
        .map(x => {
          const lock = x === 'b' && !g.p.levels['path-' + t.kind]
          const data = def[x]
          return btn(
            lock ? 'lockedPath' : 'upgrade:' + x,
            '<span><i class="branch-art">' +
              towerArt(t.kind, x) +
              '</i><b>' +
              data[0] +
              '</b>' +
              (lock ? icon('lock') : money(cost)) +
              '</span><small>' +
              data[1] +
              (lock ? ' Im Schrein freischaltbar.' : '') +
              '</small>',
            'branch ' + (lock ? 'locked' : ''),
            lock ? '' : 'data-cost="' + cost + '"',
          )
        })
        .join('')
    } else {
      const increase = digits(g.hit(t.kind, t.rank + 1, t.branch))
      upgrades = btn(
        'upgrade',
        icon('up') + '<span>Stufe ' + rNum[t.rank + 1] + ' · ' + increase + ' Schaden</span>' + money(cost),
        'upgrade',
        'data-cost="' + cost + '"',
      )
    }
  } else if (limit < 5)
    upgrades = btn('lockedRank', icon('lock') + 'Baukunst ' + rNum[limit + 1] + ' im Schrein', 'rank-lock')
  else upgrades = '<small class="maxed">Höchste Stufe erreicht</small>'
  return (
    corners +
    close +
    '<div class="tower-summary">' +
    towerTip(g, t.kind, t) +
    '</div>' +
    '<div class="scoreline">' +
    t.kills +
    (t.kills === 1 ? ' Abschuss' : ' Abschüsse') +
    ' · ' +
    digits(t.dmg) +
    ' Schaden</div>' +
    '<div class="enhance">' +
    upgrades +
    '</div><div class="foot-actions">' +
    btn(
      'aim',
      icon('focus') + priorities[t.target] + ' ' + icon('right'),
      'aim',
      'aria-label="Zielpriorität ändern"',
    ) +
    btn('sell', icon('sell') + 'Verkauf ' + money(g.refund(t)), 'sell') +
    '</div>'
  )
}
export function position(el: HTMLElement, p: Point, dy = 0) {
  const w = innerWidth,
    h = innerHeight,
    a = el.offsetWidth,
    b = el.offsetHeight
  const toRight = p.x < w * 0.5
  let x = toRight ? p.x + dy : p.x - a - dy,
    y = p.y - b * 0.5
  if (x + a > w || x < 0) {
    x = p.x - a / 2
    y = p.y - b - dy > 4 ? p.y - b - dy : p.y + dy
  }
  el.style.left = clamp(x, 10, w - a - 10) + 'px'
  el.style.top = clamp(y, 10, h - b - 10) + 'px'
}
