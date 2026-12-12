import {
  away,
  buildings,
  canCollect,
  capacity,
  flameLeft,
  HOUR,
  offerings,
  reached,
  recharge,
  roads,
  tithe,
  trips,
  unclaimed,
  value,
  altarCost,
  spirits,
  spiritSlots,
  spiritCount,
  production,
  expectedIncome,
  type Court,
  type Offering,
  type Orders,
} from '../sim/court'
import { bosses, foes } from '../data/bestiary'
import { portrait } from '../view/creatures'
import type { Game } from '../sim/game'
import { paintCourt } from '../view/court-life'
import { url } from '../view/assets'
import { btn, closeButton, coals, corners, digits, edge, get, icon, souls } from './ink'

const pages = { yard: 'Hof', routes: 'Streifzüge', spirits: 'Geister', gifts: 'Gaben', orders: 'Vogt' }
export type CourtPage = keyof typeof pages
export type CourtUI = { page: CourtPage; building: number }
const landmarks = [
  { x: 22, y: 83, h: 31, icon: 'flame' },
  { x: 30, y: 40.5, h: 35, icon: 'well' },
  { x: 78, y: 84, h: 35, icon: 'vault' },
  { x: 74, y: 40, h: 36, icon: 'gate' },
]
export function clockText(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000)),
    m = Math.floor(s / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (m >= 60 ? Math.floor(m / 60) + ':' : '') + pad(m % 60) + ':' + pad(s % 60)
}
function duration(ms: number) {
  const min = ms / 60_000
  return min < 60 ? min + ' Min.' : min / 60 + ' Std.'
}
function mark(c: Court, active: number, i: number, best: number) {
  const { x, y, h } = landmarks[i]
  const { name, costs, gates } = buildings[i]
  const level = c.levels[i]
  const ready = c.embers >= costs[level] && best >= gates[level]
  return btn(
    'landmark:' + i,
    '<span class="landmark-name"><b>' + (level + 1) + '</b>' + name + (ready ? icon('up') : '') + '</span>',
    'landmark' + (i === active ? ' active' : ''),
    `aria-label="${name}, Stufe ${level + 1}" aria-pressed="${active === i}" style="--x:${x}%;--y:${y}%;--h:${h}%"`,
  )
}
function yard(g: Game, c: Court, index: number) {
  const best = reached(g)
  const b = buildings[index],
    level = c.levels[index],
    cost = b.costs[level]
  const maxed = level >= b.costs.length,
    gate = b.gates[level]
  const locked = !maxed && gate > best
  const to = ['gifts', 'shrine', 'routes', 'routes'][index]
  const link = to === 'shrine' ? 'shrine' : 'courtTab:' + to
  const labels = ['Gaben ansehen', 'Zum Schrein', 'Streifzüge planen', 'Trupps entsenden']
  const upgrade = maxed
    ? '<div class="built">' + icon('tick') + 'Voll ausgebaut</div>'
    : locked
      ? '<div class="built dormant">' + icon('lock') + 'Welle ' + gate + ' überstehen</div>'
      : btn(
          'expand:' + index,
          icon('up') + 'Ausbauen' + coals(digits(cost)),
          'secondary expand',
          'aria-label="' + b.name + ' für ' + cost + ' Glut ausbauen" ' + (c.embers < cost ? 'disabled' : ''),
        )
  return `<div class="yard">
    <div class="village">
      <img src="${url('aschenhof')}" alt="Über dem Tal liegen Quell, Wachhaus, Köhlerei und Gewölbe rings um das Hoffeuer." width="1672" height="941">
      <canvas id="villageLife" aria-hidden="true"></canvas>
      ${landmarks.map((_, i) => mark(c, index, i, best)).join('')}
      ${btn('stoke', '<span class="landmark-name">' + icon('flame') + '<span id="stokeLabel">Feuer schüren</span></span>', 'landmark stoke', 'id="stoke" data-tip="plain:Fünf Minuten doppelte Produktion im Hof. Alle 30 Minuten verfügbar." aria-label="Feuer schüren. Fünf Minuten doppelte Produktion. Alle 30 Minuten verfügbar." style="--x:50%;--y:61%;--h:19%"')}
    </div>
    <aside class="workshop">
      <div class="workshop-title">
        <span class="emblem">${icon(landmarks[index].icon)}</span>
        <div><small>Stufe ${level + 1} von ${b.rates.length}</small><h2>${b.name}</h2></div>
      </div>
      <div class="rank-stones" aria-hidden="true">${b.rates.map((_, i) => '<i class="' + (i <= level ? 'lit' : '') + '"></i>').join('')}</div>
      <p>${b.text}</p>
      <div class="increment">
        <b>${value(c, index)}</b>${maxed ? '' : icon('arrow') + '<strong>' + b.rates[level + 1] + '</strong>'}
        <span>${b.unit}</span>
      </div>
      <div class="workshop-foot">
        ${upgrade}
        ${!maxed && !locked && c.embers < cost ? '<small class="shortfall">Noch ' + digits(cost - c.embers) + ' Glut nötig</small>' : ''}
        ${btn(link, labels[index] + icon('right'), 'simple')}
      </div>
    </aside>
  </div>`
}
const bar = (name: string) => '<div class="gauge"><i id="' + name + '"></i></div>'
function patrols(g: Game, c: Court) {
  return `<div class="expeditions">
    <div class="expedition-title"><h3>${icon('flag')} ${away(c)} / ${value(c, 3)} Trupps unterwegs</h3>
      <p>Die Trupps brechen nach jeder Rückkehr erneut auf. Ein Rückruf pausiert den Weg.</p>
    </div>
    <div class="road-cards">${roads
      .map((r, i) => {
        const active = c.routes[i].active
        const locked = reached(g) < r.gate,
          full = !active && away(c) >= value(c, 3)
        const action = locked
          ? '<span class="road-lock">' + icon('lock') + 'Ab Welle ' + r.gate + '</span>'
          : full
            ? btn('landmark:3', icon('gate') + 'Wachhaus', 'secondary')
            : btn(
                'dispatch:' + i,
                icon(active ? 'pause' : 'flag') + (active ? 'Zurückrufen' : 'Entsenden'),
                active ? 'secondary' : 'primary',
              )
        return `<article class="road ${active ? 'deployed' : ''} ${locked ? 'veiled' : ''}">
        <div class="road-picture" style="background-image:url(${url('streifzuege')});background-position:${i * 50}% 45%"></div>
        <span class="path-length">${icon('time')} ${duration(r.time)}</span>
        ${corners}
        <div class="road-body">
          <h3>${r.name}</h3>
          <p>${r.text}</p>
          <div class="road-pay">${coals('+' + r.embers)} ${r.souls ? souls('+' + r.souls) : ''}<span>pro Reise</span></div>
          <div class="road-progress"><span id="travel${i}"></span><span id="trips${i}"></span></div>
          ${bar('route' + i)}
          ${action}
        </div>
      </article>`
      })
      .join('')}</div>
  </div>`
}
function gifts(g: Game, c: Court) {
  const taken = g.s.offering
  const ready = g.s.mode === 'ready'
  return `<div class="gifts">
    <div class="expedition-title">
      <h3>${icon('chalice')} Gaben der Glut</h3>
      <p>${taken ? offerings[taken].name + ' wurde gewährt. Im nächsten Lauf kannst du neu wählen.' : 'Wähle in einer Bauphase eine Gabe. Sie gilt nur für den aktuellen Lauf.'}</p>
    </div>
    <div class="offerings">${(Object.keys(offerings) as Offering[])
      .map((id, i) => {
        const f = offerings[id]
        const text = taken === id ? icon('tick') + 'Erhalten' : 'Nehmen ' + coals(f.cost)
        return `<article class="offering ${taken === id ? 'selected' : ''}">
        ${corners}
        <div class="gift-image gift${i}" style="background-image:url(${url('gaben')})"></div>
        <h3>${f.name}</h3>
        <p>${f.effect}</p>
        ${btn('offering:' + id, text, 'secondary', 'aria-label="' + f.name + ' für ' + f.cost + ' Glut" ' + (taken || c.embers < f.cost || !ready ? 'disabled' : ''))}
      </article>`
      })
      .join('')}</div>
    <div class="sacrifice"><span>Du kannst überschüssige Glut gegen Seelen tauschen.</span>
      ${[1, 10, 100]
        .filter(n => n === 1 || c.embers >= n * tithe.embers)
        .map(n =>
          btn(
            n === 1 ? 'exchange' : 'exchange:' + n,
            coals(digits(tithe.embers * n)) +
              icon('arrow') +
              souls(tithe.souls * n) +
              (n === 1 ? '<span>Tauschen</span>' : ''),
            'secondary',
            'aria-label="' +
              tithe.embers * n +
              ' Glut gegen ' +
              tithe.souls * n +
              ' Seelen tauschen" ' +
              (c.embers < tithe.embers * n ? 'disabled' : ''),
          ),
        )
        .join('')}
    </div>
  </div>`
}

function ghosts(g: Game, c: Court) {
  const slots = spiritSlots(c)
  const full = c.spirits.length === slots
  const next = full ? foes[c.spirits[0]].name : ''
  const unlocked = spiritCount(g.p)
  return `<div class="spirits">
    <div class="expedition-title"><h3>${icon('relic')} Hofgeister · ${c.spirits.length} / ${slots}</h3>
      <p>${full ? 'Beim Wechsel löst du zuerst ' + next + ' ab.' : 'Besiege einen Boss, um seinen Geist an den Hof zu binden.'} Dein Kampf-Echo bleibt frei.</p></div>
    <div class="spirit-list">${bosses
      .map(id => {
        const active = c.spirits.includes(id),
          available = !!g.p.slain[id]
        const text = active ? 'Lösen' : full ? 'Wechseln' : 'Binden'
        const action = available
          ? btn(
              'spirit:' + id,
              icon(active ? 'tick' : 'plus') + text,
              'spirit-action',
              'aria-label="' + foes[id].name + ' · ' + text + '" aria-pressed="' + active + '"',
            )
          : '<small>' + icon('lock') + 'Welle ' + foes[id].debut + ' · Boss besiegen</small>'
        return `<article class="ghost ${!available ? 'dormant' : active ? 'bound' : ''}">
        <div>${portrait(id, active ? 'live' : '', active ? 2 : 1)}</div>
        <section><h3>${foes[id].name}</h3><p>${spirits[id]}</p>${action}</section>
      </article>`
      })
      .join('')}</div>
    <div class="altar">${
      c.altar
        ? icon('tick') + 'Zweiter Geisterplatz freigeschaltet'
        : (unlocked < 2
            ? 'Für den zweiten Platz musst du zwei verschiedene Bosse besiegen.'
            : 'Ein zweiter Platz lässt zwei Geister gleichzeitig wirken.') +
          btn(
            'altar',
            'Zweiter Platz ' + coals(digits(altarCost)),
            'secondary',
            unlocked < 2 || c.embers < altarCost ? 'disabled' : '',
          )
    }</div>
  </div>`
}

const doctrines = {
  balance: ['Ausgleich', 'Wählt passende Elemente gegen die nächste Welle.'],
  siege: ['Belagerung', 'Setzt auf Blitz und schwere Treffer gegen einzelne Gegner.'],
  frost: ['Frost', 'Bremst ganze Gruppen und trifft sie mit Flächenschaden.'],
}
const bossRules = {
  stop: ['Anhalten', 'Wartet vor jedem Boss auf deinen Start.'],
  known: ['Bekannte', 'Wartet, wenn du den Boss noch nie besiegt oder die Welle noch nie überstanden hast.'],
  all: ['Alle', 'Startet auch Bosswellen, die du noch nie gesehen hast.'],
}
function choiceGroup(id: string, selected: string, options: Record<string, string[]>) {
  return (
    '<div class="order-picks">' +
    Object.entries(options)
      .map(([v, item]) =>
        btn(
          id + ':' + v,
          item[0],
          v === selected ? 'current' : '',
          'aria-pressed="' + (v === selected) + '"',
        ),
      )
      .join('') +
    '</div><p>' +
    options[selected][1] +
    '</p>'
  )
}
function orders(o: Orders) {
  const toggle = (id: 'building' | 'casting' | 'relics' | 'repeat', label: string) =>
    btn(
      'command:' + id,
      '<span>' + label + '</span><i class="toggle"></i>',
      'toggle-row',
      'role="switch" aria-checked="' + o[id] + '"',
    )
  return `<div class="marshal">
    <article style="--vogt:url(${url('vogt')})">
      <div><h2>Der Vogt</h2><p>Ich halte die Wacht, solange du hier bist. Die Parade überlasse ich dir.</p></div>
    </article>
    <div class="orders">
      <div><h3>Strategie</h3>${choiceGroup('doctrine', o.doctrine, doctrines)}</div>
      <div class="order-switches">
        ${toggle('building', 'Türme bauen und ausbauen')}
        ${toggle('casting', 'Zauber wirken')}
        ${toggle('relics', 'Relikte wählen')}
        ${toggle('repeat', 'Nach Niederlage neu starten')}
      </div>
      <div><h3>Bosswellen</h3>${choiceGroup('bossRule', o.bosses, bossRules)}</div>
      <p class="order-hint">Der Vogt startet Wellen und darf Gold ausgeben. Seelen und Glut bleiben dir. Beim Tabwechsel pausiert der Kampf. Nach dem Neuladen übernimmst du.</p>
    </div>
  </div>`
}

export function court(g: Game, c: Court, ui: CourtUI, enabled: boolean) {
  const name = ui.page
  const screen =
    name === 'yard'
      ? yard(g, c, ui.building)
      : name === 'routes'
        ? patrols(g, c)
        : name === 'gifts'
          ? gifts(g, c)
          : name === 'spirits'
            ? ghosts(g, c)
            : orders(c.orders)
  return `<section class="court tab-${name}" role="dialog" aria-modal="true" aria-label="Aschenhof">
    ${corners}
    <header>
      <h1>${icon('camp')}Aschenhof</h1>
      <nav class="tabs" aria-label="Aschenhof">${Object.entries(pages)
        .map(([key, text]) =>
          btn('courtTab:' + key, text, key === name ? 'active' : '', 'aria-pressed="' + (name === key) + '"'),
        )
        .join('')}</nav>
      <div class="court-balance">
        <span aria-label="${c.embers} Glut">${coals(digits(c.embers))}</span>
        ${btn('shrine', souls(digits(g.p.souls)), 'soul-link', 'aria-label="Zum Schrein, ' + g.p.souls + ' Seelen"')}
      </div>
      ${closeButton()}
    </header>
    <div class="scrollinner court-body">${screen}</div>
    <footer>
      ${
        name === 'orders'
          ? `<div class="orders-footer">
        <span>${enabled ? 'Der Vogt hält die Wacht.' : 'Alle Befehle bleiben gespeichert.'}</span>
        ${btn(
          enabled ? 'stewardOff' : 'stewardOn',
          icon(enabled ? 'pause' : 'play') +
            (enabled ? 'Vogt anhalten' : g.s.mode === 'lost' ? 'Mit Vogt neu starten' : 'Vogt einsetzen'),
          enabled ? 'secondary' : 'primary',
        )}
      </div>`
          : `<div class="hourly" data-tip="plain:Aktueller Stundenertrag samt Hofgeistern und Streifzügen. Die Feuerschale verdoppelt nur die Arbeit im Hof.">
        <small id="productionLabel">Ertrag pro Stunde</small>
        <div>${coals('<b id="coalRate"></b>')}${souls('<b id="soulRate"></b>')}</div>
      </div>
      <div class="reservoir">
        <div><span id="capText"></span><span id="capTime"></span></div>
        ${bar('capGauge')}
        <small id="nextText"></small>
      </div>
      <div class="bounty">
        <small>Im Gewölbe</small>
        <div>${coals('<b id="owedCoal"></b>')}${souls('<b id="owedWater"></b>')}</div>
      </div>
      ${btn('collect', edge + 'Abholen', 'primary', 'id="collect" aria-label="Alle Erträge abholen"')}`
      }
    </footer>
  </section>`
}

function text(id: string, s: string) {
  const el = get(id)
  if (el && el.textContent !== s) el.textContent = s
}
function fill(id: string, ratio: number) {
  const el = get(id)
  if (el) el.style.width = 100 * ratio + '%'
}
function until(c: Court, numerator: number, rate: number) {
  const work = (HOUR - (numerator % HOUR)) / rate
  return work - Math.min(work / 2, flameLeft(c))
}
// Update live labels without recreating focused controls every second.
export function courtLive(c: Court) {
  const boost = flameLeft(c),
    cd = recharge(c),
    cap = capacity(c),
    full = c.stored >= cap
  const haul = unclaimed(c)
  const claim = get<HTMLButtonElement>('collect')
  if (!claim) return
  claim.disabled = !canCollect(c)
  const rate = production(c),
    income = expectedIncome(c)
  text('productionLabel', boost ? 'Doppelt im Hof · ' + clockText(boost) : 'Pro Stunde · auch offline')
  text('coalRate', '+' + digits(income.embers))
  text('soulRate', '+' + digits(income.souls))
  text('owedCoal', digits(haul.embers))
  text('owedWater', digits(haul.souls))
  text('capText', full ? 'Gewölbe voll' : 'Speicher · ' + value(c, 2) + ' Std.')
  text('capTime', full ? '' : 'Voll in ' + clockText(cap - c.stored))
  fill('capGauge', c.stored / cap)
  const remaining = cap - c.stored
  const emberTime = Math.min(until(c, c.coal, rate.embers), income.nextEmber)
  const soulTime = Math.min(until(c, c.water, rate.souls), income.nextSoul)
  const times = []
  if (emberTime <= remaining) times.push('Glut in ' + clockText(emberTime))
  if (soulTime <= remaining) times.push('Seele in ' + clockText(soulTime))
  text('nextText', full ? 'Abholen, um weiterzusammeln.' : times.join(' · ') || 'Gewölbe fast voll')
  const fire = get<HTMLButtonElement>('stoke')
  if (fire) {
    fire.disabled = !!cd || full
    fire.classList.toggle('burning', !!boost)
    text(
      'stokeLabel',
      full ? 'Gewölbe voll' : boost ? '2× · ' + clockText(boost) : cd ? clockText(cd) : 'Feuer schüren',
    )
  }
  if (get('route0'))
    c.routes.forEach((r, i) => {
      const n = trips(c, i),
        trip = roads[i],
        left = trip.time - (r.work % trip.time)
      text(
        'travel' + i,
        full && r.active
          ? 'Gewölbe voll'
          : r.active
            ? 'Rückkehr in ' + clockText(left)
            : r.work
              ? 'Pausiert · ' + clockText(left)
              : 'Im Lager',
      )
      text('trips' + i, n ? n + ' × Beute' : '')
      fill('route' + i, full && r.active ? 1 : 1 - left / trip.time)
    })
}
export function courtyardFrame(c: Court, seconds: number, reduced: boolean) {
  const canvas = get<HTMLCanvasElement>('villageLife')
  if (!canvas) return
  const width = Math.min(2300, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio)))
  if (!width) return
  if (canvas.width !== width || canvas.dataset.initial === undefined) {
    canvas.width = width
    canvas.height = Math.round((width * 941) / 1672)
    canvas.dataset.initial = '1'
  } else if (reduced && canvas.dataset.fire === String(!!flameLeft(c))) return
  canvas.dataset.fire = String(!!flameLeft(c))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(width / 1672, 0, 0, canvas.height / 941, 0, 0)
  ctx.clearRect(0, 0, 1672, 941)
  paintCourt(ctx, reduced ? 8 : seconds, { stoked: !!flameLeft(c), guards: away(c), levels: c.levels })
}
