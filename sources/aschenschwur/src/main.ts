import './ui/site.css'
import './ui/windows.css'
import './ui/court.css'
import { court, courtLive, courtyardFrame, type CourtUI, type CourtPage } from './ui/court'
import { Steward } from './sim/watch'
import {
  settleCourt,
  canCollect,
  collect,
  unclaimed,
  expand,
  exchange,
  dispatch,
  offer,
  stoke,
  roads,
  offerings,
  buildings,
  reached,
  bindSpirit,
  raiseAltar,
  tithe,
  type Offering,
  type BossOrder,
} from './sim/court'
import type { Doctrine } from './sim/steward'
import { AudioDirector } from './audio'
import { Game } from './sim/game'
import { TICK, type GameEvent } from './sim/model'
import { Vault, parseSave, SAVE_KEY, type Save } from './save'
import { Board, emptyCursor } from './view/board'
import { preload, url } from './view/assets'
import { portraits, portraitTick } from './view/creatures'
import { get, btn, icon } from './ui/ink'
import { header, intent, live, position, siteBox, tip, enemyTip, towerTip } from './ui/hud'
import * as windows from './ui/windows'
import type { Panel } from './ui/windows'
import { shrine, newShrine, type Tab } from './ui/shrine'
import { type Point, clamp } from './data/maps'
import { towers, spells, spellKeys, priorityTypes, type TowerId, type SpellId } from './data/arsenal'
import { foes, foeOrder, isBoss, type Kind, type Boss } from './data/bestiary'
import {
  buy,
  price,
  nodeById,
  lockReason,
  magicSlots,
  towerSlots,
  ownedTower,
  ownedSpell,
} from './data/progression'

document.documentElement.style.setProperty('--fallen', 'url(' + url('fallen') + ')')
const vault = new Vault()
const db = vault.read()
const camp = db.court
const steward = new Steward()
let courtState: CourtUI = { page: 'yard', building: 0 }
let lastCourt = 0,
  lastHofFrame = 0,
  hiddenAt = 0
const p = db.profile,
  o = db.options
let g = new Game(p, db.run || undefined)
const audio = new AudioDirector()
const board = new Board(get<HTMLCanvasElement>('board'), g, o)
const hud = get('hud'),
  modal = get('modal'),
  popup = get('popup'),
  hover = get('hover'),
  sites = get('sites')
let pending: Save | null = null
let stack: Panel[] = []
const page = () => stack.at(-1)
const isOpen = () => !!page()
let shrineState = newShrine()
let foe: Kind = foeOrder[0],
  phase = 1
let item = ''
let countdown = -1,
  realTime = 0,
  lastSave = 0,
  lastLive = 0
let transition = false
let messageId = 0,
  noticeId = 0
let dirty = false
let resumeFocus: HTMLElement | null = null

function message(txt: string, life = 2300) {
  const el = get('message')
  el.textContent = txt
  el.classList.add('show')
  clearTimeout(messageId)
  messageId = window.setTimeout(() => el.classList.remove('show'), life)
}
function notice(head: string, body = '', kind = 'gold', duration = 2100) {
  if (isOpen()) return
  const el = get('notice')
  el.className = kind + ' show'
  el.innerHTML = '<b>' + head + '</b>' + (body ? '<small>' + body + '</small>' : '')
  clearTimeout(noticeId)
  noticeId = window.setTimeout(() => el.classList.remove('show'), duration)
}
function save() {
  if (!dirty || vault.conflict) return
  settleCourt(camp)
  db.run = g.s
  const blocked = vault.unavailable
  if (!vault.write(db)) {
    if (vault.conflict) open('conflict')
    else if (!blocked) message('Speichern blockiert. Im Menü kannst du den Spielstand exportieren.', 5200)
  }
  dirty = false
  lastSave = realTime
}
function commit() {
  dirty = true
  save()
}
function sound() {
  audio.volume(o.mute ? 0 : o.music, o.mute ? 0 : o.effects)
  const name = page()
  audio.scene(
    name === 'court'
      ? 'court'
      : name === 'shrine'
        ? 'shrine'
        : g.s.mode === 'lost'
          ? 'death'
          : g.s.mode === 'combat'
            ? g.s.wave % 5 === 0
              ? 'boss'
              : 'battle'
            : name
              ? 'shrine'
              : 'plan',
    g.s.region,
  )
}
function listen(e: GameEvent) {
  if (e.type === 'sound') audio.play(e.cue, clamp((e.x - 800) / 850, -1, 1))
  else if (e.type === 'embers') camp.embers += e.amount
  else if (e.type === 'transition') {
    transition = true
    dirty = true
  } else if (e.type === 'notice') notice(e.title, e.detail, e.kind, 2500)
  else board.receive(e)
}
function freshHud() {
  get('backdrop').style.backgroundImage = 'url(' + url(g.area.file) + ')'
  hud.innerHTML = header(g, o)
  portraits(hud)
  live(g, remaining())
  updateCourt()
  intent(board, g, o)
  zoomButton()
  markers()
  sound()
}
function markers() {
  sites.innerHTML = g.area.sites
    .map((_, i) => {
      const t = g.towerAt(i)
      return btn(
        'site:' + i,
        '',
        'site-button',
        'aria-label="' +
          (t ? towers[t.kind].name + ' Stufe ' + t.rank : 'Freier Bauplatz ' + (i + 1)) +
          '" data-site="' +
          i +
          '"',
      )
    })
    .join('')
  placeMarkers()
}
function placeMarkers() {
  for (const el of sites.querySelectorAll<HTMLButtonElement>('[data-site]')) {
    const pos = board.screen(g.area.sites[Number(el.dataset.site)])
    el.style.left = pos.x - board.origin.x + 'px'
    el.style.top = pos.y - board.origin.y + 'px'
  }
}
function zoomButton() {
  const el = hud.querySelector<HTMLButtonElement>('.mapzoom')
  if (!el) return
  const zoom = board.zoom > 1.01
  el.innerHTML = icon(zoom ? 'resetZoom' : 'zoom')
  el.dataset.tip = 'plain:' + (zoom ? 'Ganze Karte' : 'Karte vergrößern')
  el.setAttribute('aria-label', el.dataset.tip.slice(6))
}
function newRun() {
  if (g.s.mode !== 'lost') return
  g = new Game(p)
  g.emit = listen
  board.game = g
  board.clear()
  board.magnify(1)
  stack = []
  countdown = -1
  steward.enter(g, camp.orders)
  renderMenu()
  freshHud()
  commit()
}
function advance() {
  if (!transition) return
  transition = false
  cancel()
  countdown = -1
  stack = []
  get('notice').className = ''
  const s = g.s
  steward.enter(g, camp.orders)
  if (s.mode === 'lost') {
    stack = ['lost']
  }
  if (s.mode === 'choice') stack = ['choice']
  if (s.mode === 'ready') {
    if (!steward.active && o.auto && s.cleared && s.wave % 5) countdown = 5
    if (s.plan.reveal)
      notice(
        foes[s.plan.reveal].name,
        (s.wave % 5 ? 'Neu am Tor · ' : 'Bosswelle · ') + foes[s.plan.reveal].one,
        'red',
      )
    else if (s.cleared) notice('Welle ' + s.cleared + ' überstanden', '+' + s.bonus + ' Gold · +3 Glut')
  }
  renderMenu()
  freshHud()
  commit()
}
function renderMenu(keep = false) {
  const before = modal.querySelector('.scrollinner')?.scrollTop || 0
  const old = modal.querySelector('.tabs')?.scrollLeft || 0
  const focusKey = (document.activeElement as HTMLElement)?.dataset?.act
  hideTip()
  const name = page()
  hud.inert = sites.inert = popup.inert = !!name
  document.body.classList.toggle('has-window', !!name)
  if (!name) {
    modal.innerHTML = ''
    modal.hidden = true
    if (resumeFocus?.isConnected) resumeFocus.focus({ preventScroll: true })
    resumeFocus = null
    sound()
    return
  }
  get('notice').className = ''
  let content = ''
  switch (name) {
    case 'court':
      settleCourt(camp)
      content = court(g, camp, courtState, steward.active)
      break
    case 'pause':
      content = windows.pause(g)
      break
    case 'settings':
      content = windows.settings(o, vault.unavailable)
      break
    case 'import':
    case 'conflict':
    case 'confirm':
      content = windows.confirmPanel(g, name)
      break
    case 'guide':
      content = windows.guide()
      break
    case 'forecast':
      content = windows.forecast(g)
      break
    case 'book':
      content = windows.bestiary(g, foe, phase)
      break
    case 'status':
      content = windows.status(g)
      break
    case 'collection':
      content = windows.collection(g, item)
      break
    case 'shrine':
      content = shrine(g, shrineState, camp)
      break
    case 'lost':
      content = windows.results(g)
      break
    case 'choice':
      content = windows.choices(g)
      break
  }
  modal.className = name + '-wrap' + (keep ? ' rerender' : '')
  modal.hidden = false
  modal.innerHTML = content.replace(/(\d) %/g, '$1&nbsp;%')
  if (name === 'court') {
    courtLive(camp)
    courtyardFrame(camp, realTime, o.reduced)
  }
  if (steward.active && (name === 'choice' || name === 'lost')) {
    const node = modal.querySelector(name === 'choice' ? '.earned' : '.loss-links')
    if (node) {
      if (name === 'choice') node.querySelector('.reward-scope')?.remove()
      node.insertAdjacentHTML(
        'beforeend',
        btn(
          'stewardOff',
          icon('shield') + '<span id="stewardTimer"></span>' + icon('close'),
          'stop-in-menu',
          'aria-label="Vogt anhalten"',
        ),
      )
    }
    if (steward.candidate) {
      const selected = modal.querySelector('[data-act="take:' + steward.candidate + '"]')
      selected?.classList.add('planned')
    }
    updateStewardTimer()
  }
  portraits(modal)
  if (name === 'book')
    modal.querySelector('.face.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  const nav = modal.querySelector('.tabs')
  if (nav) {
    if (keep) nav.scrollLeft = old
    nav.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const sc = modal.querySelector('.scrollinner')
  if (sc && keep) sc.scrollTop = before
  const prev =
    keep && focusKey
      ? [...modal.querySelectorAll<HTMLElement>('[data-act]')].find(e => e.dataset.act === focusKey)
      : null
  const el =
    prev ||
    modal.querySelector<HTMLElement>('.choice.planned') ||
    modal.querySelector<HTMLElement>('.close,.choice,.primary')
  el?.focus({ preventScroll: true })
  sound()
}
function open(name: Panel) {
  if (name === 'court' && page() !== 'court') courtState = { page: 'yard', building: 0 }
  if (!stack.length) {
    resumeFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    cancel()
  }
  if (name === 'book') {
    foe = g.s.plan.groups[0].kind
    phase = 1
  }
  if (name === 'shrine') {
    shrineState = newShrine()
    shrineState.focusSet = Math.max(0, Math.floor(p.kit.gear[1] / 4))
  }
  if (name !== page()) {
    if (stack.includes(name)) stack = stack.slice(0, stack.indexOf(name) + 1)
    else stack.push(name)
  }
  renderMenu()
}
function close(home = false) {
  if (!page() || page() === 'conflict') return
  if (page() === 'choice' || page() === 'lost') return
  stack.pop()
  if (home) stack = stack.filter(v => v === 'choice' || v === 'lost')
  if (!page() && g.s.mode === 'lost') stack = ['lost']
  renderMenu()
  audio.play('cancel')
}
function abandon() {
  if (!g.freshPlan && g.s.mode !== 'lost') open('confirm')
}
function error(msg: string) {
  message(msg)
  audio.play('error')
}
function start() {
  if (g.s.mode !== 'ready') return
  if (!g.start()) return error('Baue zuerst einen Turm.')
  advance()
}
function parry() {
  if (g.s.mode !== 'combat') return
  if (g.parry()) live(g, remaining())
}
function saveExport() {
  settleCourt(camp)
  const a = document.createElement('a')
  const blob = new Blob([JSON.stringify({ ...db, run: g.s })], { type: 'application/json' })
  a.href = URL.createObjectURL(blob)
  a.download = 'Aschenschwur-' + new Date().toISOString().slice(0, 10) + '.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2500)
}
get<HTMLInputElement>('import').addEventListener('change', async e => {
  const el = e.currentTarget as HTMLInputElement
  const f = el.files?.[0]
  if (!f) return
  try {
    if (f.size > 1500000) throw Error()
    pending = parseSave(await f.text())
    open('import')
  } catch {
    error('Die Datei enthält keinen gültigen Aschenschwur-Spielstand.')
  } finally {
    el.value = ''
  }
})
const canChange = () => g.s.mode === 'lost' || g.freshPlan
function equipChange() {
  if (g.s.mode !== 'lost') {
    board.clear()
    g.refreshKit()
    steward.enter(g, camp.orders)
    board.magnify(1)
    freshHud()
  }
  commit()
  renderMenu(true)
}
function shrineAction(action: string, id: string) {
  const sh = shrineState,
    kit = p.kit
  if (action === 'tab') {
    sh.tab = id as Tab
    sh.swap = -1
    sh.candidate = ''
    renderMenu()
    return
  }
  if (action === 'set') {
    sh.focusSet = Number(id)
    renderMenu(true)
    return
  }
  if (!canChange()) return error('Ausrüstung kannst du vor der ersten Welle ändern.')
  if (action === 'cancelSwap') {
    sh.candidate = ''
    renderMenu(true)
    return
  }
  if (action === 'swap') {
    if (sh.candidate) {
      sh.swap = Number(id)
      return shrineAction('equip', sh.candidate)
    }
    if (sh.tab === 'units') sh.swap = sh.swap === +id ? -1 : Math.min(+id, kit.towers.length)
    else sh.swap = sh.swap === +id ? -1 : Math.min(+id, kit.spells.length)
    renderMenu(true)
    return
  }
  if (action === 'buy') {
    const n = nodeById[id]
    if (!n) return
    if (!buy(p, id))
      return error(lockReason(p, n) || 'Dir fehlen ' + Math.max(0, price(p, n) - p.souls) + ' Seelen.')
    let note = n.title + ' · ' + (n.costs.length > 1 ? 'Rang ' + p.levels[n.id] : 'Freigeschaltet')
    if (
      (n.tab === 'units' && !kit.towers.includes(id.slice(6) as TowerId)) ||
      (n.tab === 'magic' && !kit.spells.includes(id.slice(6) as SpellId))
    ) {
      note += ' · Zum Ausrüsten oben einen Platz wählen.'
    }
    message(note)
    audio.play('purchase')
    sh.swap = -1
    sh.candidate = ''
    equipChange()
    return
  }
  if (action === 'equip') {
    const unit = sh.tab === 'units'
    const list: string[] = unit ? kit.towers : kit.spells
    if (unit ? !ownedTower(p, id as TowerId) : !ownedSpell(p, id as SpellId)) return
    const cap = unit ? towerSlots(p) : magicSlots(p)
    const ix = list.indexOf(id)
    let target = sh.swap
    if (target < 0) target = list.length
    if (target >= cap) {
      sh.candidate = id
      renderMenu()
      modal.querySelector<HTMLElement>('.slot.active')?.focus({ preventScroll: true })
      return
    }
    if (ix >= 0 && target === list.length)
      return message('Bereits ausgerüstet. Wähle einen anderen Platz zum Tauschen.')
    if (ix >= 0) list[ix] = list[target]
    list[target] = id
    sh.swap = -1
    sh.candidate = ''
  } else if (action === 'bind') {
    const kind = id as Kind
    if (!isBoss(kind) || !p.slain[kind]) return
    kit.echo = kit.echo === kind ? null : kind
  } else if (action === 'wear' && p.levels['gear-' + id]) {
    kit.gear[+id % 4] = +id
  } else if (action === 'unequip') {
    kit.gear[+id] = -1
  } else if (action === 'choosePact' && (+id === 0 || p.levels['pact-' + id])) {
    kit.pact = +id
  } else if (action === 'chooseArea' && (+id === 0 || p.levels['map-' + id])) {
    kit.region = +id
  } else if (action === 'emptyGear') {
    return message('Kaufe oder wähle ein Rüstungsteil aus einem der vier Sets.')
  } else return
  audio.play('equip')
  equipChange()
}

function cancel() {
  popup.hidden = true
  popup.innerHTML = ''
  hideTip()
  board.cursor = emptyCursor()
  board.canvas.classList.remove('target', 'pointer')
  if (get('intent')) intent(board, g, o)
}
function showPopup(site: number) {
  board.cursor.site = site
  board.cursor.build = null
  board.cursor.spell = null
  popup.innerHTML = siteBox(g, site)
  popup.classList.toggle('shop', !g.towerAt(site))
  popup.hidden = false
  positionPopup()
  intent(board, g, o)
}
function positionPopup() {
  const i = board.cursor.site
  if (i < 0 || popup.hidden) return
  const p = board.screen(g.area.sites[i])
  position(popup, { x: p.x, y: p.y - 20 }, clamp(62 * board.sx, 35, 100))
}
function selectTower(id: TowerId) {
  if (!g.editable || g.boss?.cast) return
  const price = g.cost(id)
  if (g.s.gold < price)
    return error('Dir fehlen ' + (price - g.s.gold) + ' Gold für ' + towers[id].name + '.')
  const same = board.cursor.build === id
  const site = board.cursor.site
  if (site >= 0 && !g.towerAt(site)) return make(site, id)
  cancel()
  if (!same) {
    board.cursor.build = id
    audio.play('pick')
  }
  intent(board, g, o)
}
function make(site: number, id: TowerId) {
  if (!g.build(site, id)) return error(g.s.gold < g.cost(id) ? 'Zu wenig Gold.' : 'Hier ist kein Platz frei.')
  cancel()
  live(g, remaining())
  markers()
  commit()
}
function selectSite(site: number) {
  if (g.boss?.cast) return
  const c = board.cursor
  if (!g.editable) return
  if (c.build && !g.towerAt(site)) return make(site, c.build)
  if (c.site === site) {
    cancel()
    return
  }
  cancel()
  showPopup(site)
  audio.play('pick')
}
function upgrade(branch: '' | 'a' | 'b') {
  const t = g.towerAt(board.cursor.site)
  if (!t) return
  if (!g.upgrade(t, branch)) return error('Zu wenig Gold für die Aufwertung.')
  live(g, remaining())
  markers()
  showPopup(t.site)
  commit()
}
function selectSpell(k: SpellId) {
  const s = g.s,
    def = spells[k]
  if (!def) return
  if (s.mode !== 'combat') return message(def.name + ' · ' + def.desc + ' Im Kampf verfügbar.', 3800)
  if (s.cooldown[k]) return error('Noch ' + Math.ceil(s.cooldown[k]!) + ' Sekunden.')
  const same = board.cursor.spell === k
  cancel()
  if (same) return
  if (def.radius) {
    audio.play('pick')
    board.cursor.spell = k
    intent(board, g, o)
  } else cast(k)
}
function cast(k: SpellId, q?: Point) {
  if (!g.cast(k, q))
    return error(k === 'heal' ? 'Die Zuflucht hat bereits alle Leben.' : 'Noch kein Ziel in Sicht.')
  cancel()
  commit()
  live(g, remaining())
}
const remaining = () => (steward.active ? steward.delay : countdown)
function updateStewardTimer() {
  const timer = get('stewardTimer')
  if (!timer) return
  const label =
    (g.s.mode === 'lost' ? 'Neuer Lauf' : 'Vogt wählt Karte ' + (g.s.offer.indexOf(steward.candidate) + 1)) +
    ' in ' +
    Math.ceil(steward.delay) +
    ' s'
  const text = steward.delay > 0 ? label : 'Vogt anhalten'
  if (timer.textContent !== text) timer.textContent = text
}
function updateCourt() {
  settleCourt(camp)
  lastCourt = realTime
  if (page() === 'court') courtLive(camp)
  const badge = hud.querySelector<HTMLElement>('.court-btn i')
  if (badge) {
    badge.hidden = !canCollect(camp)
    const { embers, souls } = unclaimed(camp)
    badge.parentElement!.dataset.tip =
      'plain:Aschenhof (A) · ' +
      (badge.hidden ? 'Glut und Seelen sammeln' : embers + ' Glut und ' + souls + ' Seelen abholen')
  }
  const brake = hud.querySelector<HTMLElement>('.steward-stop')
  if (brake) {
    brake.hidden = !steward.active
    const caption = brake.querySelector('span')!
    const label = g.s.mode === 'ready' && steward.delay < 0 ? 'Vogt wartet' : 'Vogt aktiv'
    if (caption.textContent !== label) caption.textContent = label
    hud.querySelector('.auto')?.classList.toggle('managing', steward.active)
    if (steward.active) {
      const auto = hud.querySelector<HTMLButtonElement>('.auto')!
      auto.dataset.tip = 'plain:Vogt anhalten (V)'
      auto.setAttribute('aria-pressed', 'true')
      auto.setAttribute('aria-label', 'Vogt und automatische Wellen anhalten')
    }
  }
}

function homecoming(since: number) {
  updateCourt()
  if (!since || Date.now() - since < 120000 || !canCollect(camp) || vault.conflict || vault.unavailable)
    return
  const { embers, souls } = unclaimed(camp)
  message('Im Aschenhof warten ' + embers + ' Glut und ' + souls + ' Seelen.', 5400)
}

function startSteward() {
  o.auto = false
  countdown = -1
  steward.active = true
  if (g.s.mode === 'lost') newRun()
  else {
    steward.enter(g, camp.orders)
    freshHud()
    close(true)
    commit()
  }
  message(
    matchMedia('(pointer:coarse)').matches
      ? 'Der Vogt übernimmt. Zum Anhalten oben auf den Vogt tippen.'
      : 'Der Vogt übernimmt die Wacht. Mit V hältst du ihn an.',
    3100,
  )
}
function stopSteward() {
  steward.stop()
  countdown = -1
  freshHud()
  if (isOpen()) renderMenu(true)
  message('Du hast die Wacht übernommen.')
}
function courtAction(action: string, id: string) {
  if (page() !== 'court') return
  const i = Number(id)
  const orders = camp.orders
  const best = reached(g)
  let cue = 'pick'
  if (action === 'courtTab' || action === 'landmark') {
    courtState.page = action === 'landmark' ? 'yard' : (id as CourtPage)
    if (action === 'landmark') courtState.building = i
    audio.play('pick')
    renderMenu(action === 'landmark')
    return
  }
  switch (action) {
    case 'altar':
      if (!raiseAltar(camp, p)) return
      cue = 'expand'
      message('Du kannst jetzt zwei Hofgeister binden.')
      break
    case 'spirit': {
      const spirit = id as Boss
      if (!bindSpirit(camp, p, spirit)) return
      cue = 'equip'
      message(foes[spirit].name + (camp.spirits.includes(spirit) ? ' wirkt im Hof.' : ' ist wieder frei.'))
      break
    }
    case 'collect': {
      const gains = collect(camp, p)
      if (!gains) return
      cue = 'collect'
      message(
        'Abgeholt · +' +
          gains.embers +
          ' Glut' +
          (gains.souls ? ' · +' + gains.souls + ' Seelen' : '') +
          (gains.journeys ? ' · ' + gains.journeys + (gains.journeys === 1 ? ' Reise' : ' Reisen') : ''),
      )
      break
    }
    case 'stoke':
      if (!stoke(camp)) return
      cue = 'stoke'
      message('Fünf Minuten doppelt so viel Glut und Seelen. In 30 Minuten wieder bereit.', 3600)
      break
    case 'expand':
      if (!expand(camp, i, best)) return
      cue = 'expand'
      message(buildings[i].name + ' · Stufe ' + (camp.levels[i] + 1))
      break
    case 'dispatch':
      if (!dispatch(camp, i, best)) return
      cue = camp.routes[i].active ? 'dispatch' : 'cancel'
      message(roads[i].name + (camp.routes[i].active ? ' · Trupp entsandt' : ' · Trupp zurückgerufen'))
      break
    case 'exchange':
      if (!exchange(camp, p, i || 1)) return
      cue = 'collect'
      message(tithe.souls * (i || 1) + ' Seelen für den Schrein')
      break
    case 'offering':
      if (!offer(camp, g, id as Offering)) return
      cue = 'relic'
      freshHud()
      message(offerings[id as Offering].name + ' · Gabe erhalten')
      break
    case 'doctrine':
      orders.doctrine = id as Doctrine
      break
    case 'bossRule':
      orders.bosses = id as BossOrder
      break
    case 'command': {
      const key = id as 'building' | 'casting' | 'relics' | 'repeat'
      orders[key] = !orders[key]
      break
    }
    case 'stewardOn':
      startSteward()
      return
    default:
      return
  }
  if (courtState.page === 'orders') steward.enter(g, orders)
  audio.play(cue)
  commit()
  updateCourt()
  live(g, remaining())
  renderMenu(true)
}

function act(value: string) {
  const [a, k = ''] = value.split(':')
  const t = g.towerAt(board.cursor.site)
  hideTip()
  if (page() === 'court' && !['close', 'shrine', 'stewardOff'].includes(a)) return courtAction(a, k)
  switch (a) {
    case 'stewardOff':
      stopSteward()
      return
    case 'cancel':
      if (g.s.focus && !board.cursor.build && !board.cursor.spell && popup.hidden) g.focus(0)
      cancel()
      return
    case 'site':
      selectSite(Number(k))
      return
    case 'gold':
      message('Gold verdienst du für Abschüsse und überstandene Wellen.')
      return
    case 'pause':
    case 'settings':
    case 'status':
    case 'guide':
    case 'book':
    case 'court':
    case 'shrine':
    case 'forecast':
      audio.play('pick')
      open(a)
      return
    case 'bossGifts':
      open('shrine')
      shrineState.tab = 'echoes'
      renderMenu()
      return
    case 'close':
      close()
      return
    case 'home':
      close(true)
      return
    case 'start':
      start()
      return
    case 'parry':
      parry()
      return
    case 'auto':
      if (steward.active) return stopSteward()
      o.auto = !o.auto
      countdown = o.auto && g.s.mode === 'ready' && g.s.cleared > 0 && g.s.wave % 5 ? 5 : -1
      message(o.auto ? 'Automatischer Start in 5 s · Halt vor Bossen' : 'Automatischer Start aus')
      freshHud()
      commit()
      return
    case 'speed':
      o.speed = o.speed === 3 ? 1 : o.speed + 1
      get('rate').textContent = o.speed + '×'
      get('rate').dataset.selected = String(o.speed)
      audio.play('pick')
      commit()
      return
    case 'zoom':
      board.magnify(board.zoom > 1.01 ? 1 : 1.75, board.center)
      cancel()
      zoomButton()
      placeMarkers()
      return
    case 'build':
      selectTower(k as TowerId)
      return
    case 'make':
      make(board.cursor.site, k as TowerId)
      return
    case 'spell':
      selectSpell(k as SpellId)
      return
    case 'sell':
      if (t) {
        g.sell(t)
        cancel()
        markers()
        live(g, remaining())
        commit()
      }
      return
    case 'aim':
      if (t) {
        g.aim(t, priorityTypes[(priorityTypes.indexOf(t.target) + 1) % priorityTypes.length])
        showPopup(t.site)
        commit()
        audio.play('pick')
      }
      return
    case 'upgrade':
      upgrade(k as '' | 'a' | 'b')
      return
    case 'lockedPath':
    case 'lockedRank':
      open('shrine')
      shrineState.tab = 'paths'
      renderMenu()
      return
    case 'take':
      if (g.take(k)) advance()
      return
    case 'reroll':
      if (g.reroll()) {
        steward.enter(g, camp.orders)
        renderMenu()
        commit()
      }
      return
    case 'collection':
      item = g.s.relics.at(-1) || p.found.at(-1) || 'needle'
      open('collection')
      return
    case 'examine':
      item = k
      renderMenu(true)
      return
    case 'foe':
      open('book')
      foe = k as Kind
      phase = 1
      renderMenu()
      return
    case 'selectFoe':
      foe = k as Kind
      phase = 1
      renderMenu(true)
      return
    case 'phase':
      phase = phase === 1 ? 2 : 1
      renderMenu(true)
      return
    case 'import':
      get<HTMLInputElement>('import').click()
      return
    case 'export':
      saveExport()
      return
    case 'load':
      if (pending) {
        if (vault.write(pending, true)) {
          dirty = false
          location.reload()
        } else error('Der Browser hat den Import blockiert.')
      }
      return
    case 'reload':
      dirty = false
      location.reload()
      return
    case 'fullscreen':
      void (
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      ).catch(() => error('Vollbild ist hier nicht verfügbar.'))
      return
    case 'end':
      abandon()
      return
    case 'finish':
      if (g.finish()) advance()
      return
    case 'again':
      newRun()
      return
    case 'sound':
      o.mute = !o.mute
      sound()
      audio.play('pick')
      freshHud()
      commit()
      return
    case 'toggle': {
      const opt = k as 'auto' | 'numbers' | 'tips' | 'reduced' | 'mute'
      if (opt === 'auto' && steward.active) steward.stop()
      o[opt] = !o[opt]
      sound()
      if (opt === 'auto')
        countdown = o.auto && g.s.mode === 'ready' && g.s.cleared > 0 && g.s.wave % 5 ? 5 : -1
      freshHud()
      renderMenu(true)
      commit()
      return
    }
    default:
      shrineAction(a, k)
  }
}

let tooltip = ''
function hideTip() {
  hover.hidden = true
  tooltip = ''
}
function tooltipAt(html: string, x: number, y: number, offset = 18) {
  if (tooltip !== html) {
    hover.innerHTML = html
    hover.hidden = false
    tooltip = html
  }
  position(hover, { x, y }, offset)
}
const inBoard = (e: PointerEvent) => {
  const { origin, width, height } = board
  return (
    e.clientX >= origin.x &&
    e.clientY >= origin.y &&
    e.clientX <= origin.x + width &&
    e.clientY <= origin.y + height
  )
}
interface Gesture {
  id: number
  x: number
  y: number
  ox: number
  oy: number
  type: 'field' | 'card'
  drag: boolean
  kind?: TowerId
}
let gesture: Gesture | undefined,
  pinch = 0
let suppressUntil = 0
const hands = new Map<number, Point>()
const separation = () => {
  const [a, b] = [...hands.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}
function onDown(e: PointerEvent) {
  audio.unlock()
  if (e.button !== 0 || isOpen()) return
  const el = e.target as HTMLElement
  const card = el.closest<HTMLElement>('#cards [data-pick]')
  if (card || el === board.canvas) {
    hands.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (hands.size === 2) {
      gesture = undefined
      pinch = separation()
      cancel()
      return
    }
    gesture = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      ox: e.clientX,
      oy: e.clientY,
      type: card ? 'card' : 'field',
      drag: false,
      kind: card?.dataset.pick as TowerId,
    }
    if (el === board.canvas) el.setPointerCapture(e.pointerId)
  } else if (!popup.contains(el) && !el.closest('#hud button')) cancel()
}
function onMove(e: PointerEvent) {
  const el = e.target as HTMLElement
  if (!isOpen() && g.boss?.cast && !gesture) return
  const x = e.clientX,
    y = e.clientY
  const point = board.world(x, y)
  if (hands.has(e.pointerId)) hands.set(e.pointerId, { x, y })
  if (pinch && hands.size === 2) {
    const dist = separation()
    const [a, b] = [...hands.values()]
    board.magnify((board.zoom * dist) / Math.max(1, pinch), board.world((a.x + b.x) * 0.5, (a.y + b.y) * 0.5))
    pinch = dist
    placeMarkers()
    zoomButton()
    return
  }
  const act = gesture
  if (act && act.id === e.pointerId) {
    const drag = Math.hypot(x - act.ox, y - act.oy) > 7
    if (drag && !act.drag) {
      act.drag = true
      hideTip()
      if (act.type === 'card' && act.kind) {
        cancel()
        if (g.s.gold >= g.cost(act.kind)) {
          board.cursor.build = act.kind
          intent(board, g, o)
          audio.play('pick')
        }
      }
    }
    if (act.drag) {
      if (act.type === 'field' && board.zoom > 1.01 && !board.cursor.spell && !board.cursor.build) {
        board.pan(x - act.x, y - act.y)
        placeMarkers()
        positionPopup()
      } else if (board.cursor.build || board.cursor.spell) {
        board.cursor.hover = inBoard(e) ? board.hit(point) : -1
        board.cursor.aim = point
      }
      act.x = x
      act.y = y
      return
    }
  }
  if (e.pointerType === 'touch') return
  if (!isOpen() && el === board.canvas) {
    const c = board.cursor
    c.aim = point
    c.hover = board.hit(point)
    const u = c.hover < 0 ? board.foe(point) : undefined
    c.inspect = u?.id || 0
    board.canvas.classList.toggle('pointer', (c.hover >= 0 || !!u) && !c.spell)
    if (u && !c.build && !c.spell && popup.hidden) tooltipAt(enemyTip(g, u), x, y, 28)
    else if (c.hover >= 0 && g.towerAt(c.hover) && popup.hidden && !c.spell && !c.build) {
      const t = g.towerAt(c.hover)!
      tooltipAt(towerTip(g, t.kind, t), x, y, 44)
    } else hideTip()
  } else {
    board.cursor.hover = -1
    board.cursor.inspect = 0
    board.cursor.aim = null
    const code = el.closest<HTMLElement>('[data-tip]')?.dataset.tip
    if (code) {
      const html = tip(g, code)
      if (html && tooltip !== html) audio.play('hover')
      if (html) tooltipAt(html, x, y, 23)
    } else hideTip()
  }
}
function release(e: PointerEvent, abort = false) {
  hands.delete(e.pointerId)
  if (hands.size < 2) pinch = 0
  if (!gesture || gesture.id !== e.pointerId) return
  const action = gesture
  gesture = undefined
  if (isOpen()) return
  if (abort) {
    if (action.drag) cancel()
    return
  }
  const point = board.world(e.clientX, e.clientY)
  const site = inBoard(e) ? board.hit(point) : -1
  const c = board.cursor
  if (action.type === 'card') {
    if (action.drag && action.kind) {
      suppressUntil = performance.now() + 240
      if (site >= 0 && !g.towerAt(site)) make(site, action.kind)
      else {
        cancel()
        message('Ziehe den Turm auf einen freien Sockel.')
      }
    }
    return
  }
  if (action.drag && board.zoom > 1.01 && !c.spell && !c.build) return
  if (c.spell && inBoard(e)) {
    if (point.y < 0 || point.x < 0 || point.x > 1600 || point.y > 900) return
    cast(c.spell, point)
  } else if (site >= 0) {
    selectSite(site)
  } else {
    const u = board.foe(point)
    if (u && !c.build) {
      g.focus(u.id)
      audio.play('pick')
    } else if (!c.build && popup.hidden) g.focus(0)
    cancel()
  }
}
function key(e: KeyboardEvent) {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
  audio.unlock()
  const key = e.key.toLowerCase(),
    target = e.target as HTMLElement
  if (key === ' ' && target.classList.contains('site-button') && !g.boss?.cast) return
  if (key === 'escape') {
    e.preventDefault()
    if (page() === 'shrine' && shrineState.candidate) shrineAction('cancelSwap', '')
    else if (isOpen()) close()
    else if (board.cursor.build || board.cursor.spell || !popup.hidden) cancel()
    else open('pause')
    return
  }
  if (target.tagName === 'INPUT') return
  if (key === 'a' && ['pause', 'lost', 'shrine'].includes(page()!)) {
    open('court')
    return
  }
  if (key === 'a' && page() === 'court') {
    close()
    return
  }
  if (key === 'v' && steward.active && (!page() || ['choice', 'lost', 'court', 'pause'].includes(page()!))) {
    stopSteward()
    return
  }
  if (isOpen()) {
    if (key === 'p' && page() === 'pause') close()
    if (page() === 'choice' && ['1', '2', '3'].includes(key)) act('take:' + g.s.offer[+key - 1])
    if (page() === 'book' && ['arrowleft', 'arrowright'].includes(key)) {
      const i = foeOrder.indexOf(foe),
        j = (i + (key === 'arrowleft' ? -1 : 1) + foeOrder.length) % foeOrder.length
      act('selectFoe:' + foeOrder[j])
      e.preventDefault()
    }
    if (e.key === 'Tab') {
      const buttons = [
        ...modal.querySelectorAll<HTMLElement>('button:not(:disabled),input[type=range]'),
      ].filter(el => !!el.offsetWidth)
      if (e.shiftKey && target === buttons[0]) {
        e.preventDefault()
        buttons.at(-1)?.focus()
      } else if (!e.shiftKey && target === buttons.at(-1)) {
        e.preventDefault()
        buttons[0]?.focus()
      }
    }
    return
  }
  if (key === ' ') {
    e.preventDefault()
    if (g.boss?.cast) parry()
    else if (g.s.mode === 'ready') start()
    else open('pause')
  } else if (+key > 0 && +key <= g.s.kit.towers.length) selectTower(g.s.kit.towers[+key - 1])
  else if (spellKeys.includes(e.key.toUpperCase()))
    selectSpell(g.s.kit.spells[spellKeys.indexOf(e.key.toUpperCase())])
  else if (key === 't') act('speed')
  else if (key === 'm') act('sound')
  else if (key === 'p') open('pause')
  else if (key === 'b') open('book')
  else if (key === 'a') open('court')
  else if (key === 'v') {
    open('court')
    courtState.page = 'orders'
    renderMenu()
  } else if (key === 'h' || key === '?') open('guide')
}
function installInputs() {
  window.addEventListener('keydown', key)
  window.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', e => release(e))
  window.addEventListener('pointercancel', e => release(e, true))
  window.addEventListener('mouseleave', () => {
    hideTip()
    board.cursor.hover = -1
  })
  window.addEventListener('contextmenu', e => {
    if (!isOpen()) {
      e.preventDefault()
      cancel()
    }
  })
  window.addEventListener('click', e => {
    if (performance.now() < suppressUntil) return
    const target = e.target as HTMLElement
    if (target === modal) {
      close()
      return
    }
    const control = target.closest<HTMLElement>('[data-act]')
    if (!control || control.matches(':disabled')) return
    if (isOpen() && !modal.contains(control)) return
    act(control.dataset.act!)
  })
  board.canvas.addEventListener(
    'wheel',
    e => {
      if (isOpen() || (!e.ctrlKey && !e.metaKey)) return
      e.preventDefault()
      board.magnify(board.zoom * Math.exp(-e.deltaY * 0.012), board.world(e.clientX, e.clientY))
      zoomButton()
      placeMarkers()
      positionPopup()
    },
    { passive: false },
  )
  modal.addEventListener('input', e => {
    const ctrl = e.target as HTMLInputElement
    const name = ctrl.dataset.opt as 'music' | 'effects'
    if (!name) return
    o[name] = Number(ctrl.value) / 100
    ctrl.nextElementSibling!.textContent = ctrl.value + ' %'
    sound()
    commit()
  })
  document.addEventListener('fullscreenchange', () => {
    if (page() === 'settings') renderMenu(true)
  })
  window.addEventListener('resize', () => {
    board.resize()
    placeMarkers()
    positionPopup()
    hideTip()
  })
  window.addEventListener('pagehide', () => {
    save()
    audio.suspend()
  })
  window.addEventListener('pageshow', () => audio.resume())
  window.addEventListener('storage', e => {
    if (e.key === SAVE_KEY && e.newValue) {
      try {
        const stamp = JSON.parse(e.newValue).stamp
        if (stamp > vault.last && !vault.conflict) {
          vault.conflict = true
          open('conflict')
        }
      } catch {
        /* Keep the in-memory save if a different tab supplied invalid JSON. */
      }
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now()
      if (!isOpen() && g.s.mode === 'combat') open('pause')
      save()
      audio.suspend()
    } else {
      last = performance.now()
      homecoming(hiddenAt)
      audio.resume()
    }
  })
}
let last = 0,
  carry = 0,
  lastPaint = 0,
  lastMenu = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const elapsed = Math.min(0.18, Math.max(0, (now - last) / 1000))
  last = now
  realTime += elapsed
  if (document.hidden) return
  if (realTime - lastCourt >= (page() === 'court' ? 0.18 : 0.8)) updateCourt()
  if (page() === 'court' && now - lastHofFrame > 31) {
    courtyardFrame(camp, realTime, o.reduced)
    lastHofFrame = now
  }
  if (steward.active && (page() === 'choice' || page() === 'lost')) {
    const action = steward.waiting(g, elapsed)
    if (action === 'pick') act('take:' + steward.candidate)
    else if (action === 'again') newRun()
    else updateStewardTimer()
  }
  const playing = !isOpen()
  let delta = 0
  if (playing && g.s.mode === 'combat') {
    carry += elapsed
    while (carry >= TICK / o.speed && g.s.mode === 'combat') {
      const speed = g.boss?.cast ? 1 : o.speed
      if (carry < TICK / speed) break
      if (steward.active && !board.cursor.spell) steward.battle(g, camp.orders)
      g.step()
      delta += TICK
      carry -= TICK / speed
      dirty = true
    }
    if (g.s.mode !== 'combat') carry = 0
    if (
      !g.s.focus &&
      !board.cursor.spell &&
      !board.cursor.build &&
      get('intent').querySelector('.cancel-target')
    )
      intent(board, g, o)
  } else if (playing && g.s.mode === 'ready') {
    delta = elapsed
    if (steward.active && popup.hidden && !board.cursor.build && !gesture) {
      const step = steward.plan(g, camp.orders, elapsed)
      if (step === 'built') {
        markers()
        intent(board, g, o)
        commit()
      } else if (step === 'start') start()
      else if (step === 'empty') {
        freshHud()
        message('Der Vogt hat angehalten. Baue zuerst einen Turm.')
      }
    } else if (o.auto && countdown > 0 && popup.hidden && !board.cursor.build) {
      countdown -= elapsed
      if (countdown <= 0) {
        countdown = -1
        start()
      }
    }
  }
  if (transition) advance()
  if (dirty && realTime - lastSave > 1.6) save()
  if (playing && g.boss?.cast) {
    if (!popup.hidden) cancel()
    if (!hover.hidden) hideTip()
    get('notice').className = ''
  }
  if (playing && realTime - lastLive > 0.04) {
    lastLive = realTime
    live(g, remaining())
    if (board.cursor.inspect && !g.unit(board.cursor.inspect)) {
      board.cursor.inspect = 0
      hideTip()
    }
  }
  if (isOpen()) {
    if (!o.reduced && now - lastMenu >= 40) {
      for (const pic of modal.querySelectorAll<HTMLCanvasElement>('.live')) portraitTick(pic, realTime)
      lastMenu = now
    }
  }
  if (playing || now - lastPaint > 800) {
    board.render(playing ? elapsed : 0, delta)
    lastPaint = now
  }
}
async function boot() {
  await preload(g.s.region)
  g.emit = listen
  if (g.s.mode === 'choice') stack = ['choice']
  else if (g.s.mode === 'lost') stack = ['lost']
  else if (g.s.mode === 'combat') stack = ['pause']
  freshHud()
  board.render(0, 0)
  renderMenu()
  installInputs()
  homecoming(db.stamp)
  if (!db.stamp && !vault.unavailable) commit()
  if (vault.unavailable) message('Speichern nicht möglich. Nutze den Export im Menü.', 4800)
  get('loading').className = 'done'
  setTimeout(() => get('loading')?.remove(), 450)
  last = performance.now()
  requestAnimationFrame(frame)
  if (import.meta.env.DEV && location.search.includes('test')) {
    Object.assign(window, {
      __test: {
        get game() {
          return g
        },
        board,
        db,
        open,
        act,
        commit,
        advance,
        freshHud,
      },
    })
  }
}
boot().catch(err => {
  console.error(err)
  get('loading').innerHTML =
    '<strong>Aschenschwur</strong><small>Die Karte konnte nicht geladen werden.</small><button class="primary" type="button">Erneut versuchen</button>'
  get('loading').querySelector('button')!.onclick = () => location.reload()
})
