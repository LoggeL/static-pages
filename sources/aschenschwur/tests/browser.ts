/* Run after npm run build. All state, including live-site checks, stays
   inside disposable browser contexts. No writes to the site or user profile. */
import assert from 'node:assert/strict'
import { chromium, webkit, firefox, type Page, type Browser } from 'playwright'
import { preview } from 'vite'
import { Game } from '../src/sim/game'
import { blank, SAVE_KEY, type Save } from '../src/save'
import { planWave } from '../src/sim/waves'
import { HOUR, foundCourt, offerings, roads, value } from '../src/sim/court'

const server = process.env.GAME_URL
  ? null
  : await preview({ appType: 'mpa', base: './', preview: { host: '127.0.0.1', port: 0, open: false } })
const url = process.env.GAME_URL || server!.resolvedUrls!.local[0]
const failures: string[] = []
let page: Page
const click = async (action: string) => {
  const button = page.locator('[data-act="' + action + '"]:visible').last()
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await button.tap()
  else await button.click()
}
const read = async (): Promise<Save> => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), SAVE_KEY)
async function init(browser: Browser, save: Save, phone = false) {
  page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    hasTouch: phone,
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror', err => failures.push(err.message))
  page.on('response', resp => {
    if (resp.status() >= 400) failures.push(resp.status() + ' ' + resp.url())
    // A cached 304 response may omit its Content-Type. A preview server
    // returning an HTML fallback for a missing image is still an error.
    const type = resp.headers()['content-type']
    if (resp.status() === 200 && /\.webp$/.test(resp.url()) && type && !type.startsWith('image/')) {
      failures.push('Invalid image content type at ' + resp.url())
    }
  })
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem(key)) {
        localStorage.setItem(key, value)
        sessionStorage.setItem(key, '1')
      }
    },
    [SAVE_KEY, JSON.stringify(save)],
  )
  await page.goto(url)
  await page.waitForSelector('#cards')
  await page.waitForSelector('#loading', { state: 'detached' })
  assert.ok(await page.evaluate(() => !Object.hasOwn(window, '__test')))
}
async function background(selector: string) {
  const ok = await page.locator(selector).evaluate(async el => {
    const css = getComputedStyle(el, '::before').backgroundImage
    const src = css.match(/url\([\x22']?([^\x22')]+)['\x22]?\)/)?.[1]
    if (!src || !(src.startsWith('blob:') || src.startsWith(new URL('./art/', document.baseURI).href)))
      return false
    const img = new Image()
    img.src = src
    await img.decode()
    return img.naturalWidth >= 1000
  })
  assert.ok(ok, 'Missing artwork in ' + selector)
}
const site = async (i: number) => {
  const r = await page.locator('[data-site="' + i + '"]').boundingBox()
  assert.ok(r)
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}
async function hit(i: number) {
  const pt = await site(i)
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(pt.x, pt.y)
  else await page.mouse.click(pt.x, pt.y)
}
async function placement(browser: Browser, phone = false) {
  const save = blank()
  save.options.mute = true
  await init(browser, save, phone)
  await hit(1)
  await click('make:fire')
  if (phone) {
    await click('build:frost')
    await hit(4)
  } else {
    const origin = await page.locator('[data-act="build:frost"]').boundingBox()
    assert.ok(origin)
    const p = await site(4)
    await page.mouse.move(origin.x + origin.width * 0.5, origin.y + origin.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(p.x, p.y, { steps: 10 })
    await page.mouse.up()
    await page.waitForTimeout(300)
  }
  assert.equal((await read()).run?.towers.length, 3)
  assert.equal((await read()).run?.gold, 5)
  await hit(1)
  await click('sell')
  assert.equal((await read()).run?.gold, 100)
  await hit(0)
  await click('upgrade')
  await click('cancel')
  assert.equal((await read()).run?.towers[0].rank, 2)
  await click('forecast')
  await click('foe:pilgrim')
  await click('selectFoe:saint')
  await background('.painting')
  await click('phase')
  assert.match(await page.locator('.phase').innerText(), /II/)
  await click('close')
  await click('close')
  await click('pause')
  await click('settings')
  await click('toggle:reduced')
  await click('close')
  await click('close')
  await click('start')
  await page.waitForTimeout(600)
  await click('spell:meteor')
  const board = await page.locator('#board').boundingBox()
  assert.ok(board)
  const q = { x: board.x + board.width * 0.11, y: board.y + board.height * 0.37 }
  if (phone) await page.touchscreen.tap(q.x, q.y)
  else await page.mouse.click(q.x, q.y)
  assert.equal((await read()).run!.spells, 1)
  await click('pause')
  await click('end')
  await click('finish')
  await page.waitForSelector('.ending')
  await background('.loss')
  await click('again')
  assert.equal((await read()).profile.runs, 1)
  await page.close()
}
async function counter(browser: Browser, phone = false) {
  const data = blank()
  data.options.mute = true
  data.options.speed = 3
  const g = new Game(data.profile, undefined, 41)
  g.s.gold = 300
  g.build(1, 'fire')
  g.build(4, 'frost')
  g.s.wave = 5
  g.s.cleared = 4
  g.s.plan = planWave(5, g.s.seed)
  data.run = g.s
  await init(browser, data, phone)
  await click('start')
  await page.waitForSelector('#boss:not([hidden])')
  await hit(3)
  await page.waitForSelector('#boss.parry-open', { timeout: 15000 })
  assert.ok(
    await page.locator('#boss .counter b').evaluate(el => getComputedStyle(el).color === 'rgb(23, 13, 7)'),
  )
  assert.ok(await page.locator('#popup').isHidden())
  if (phone) await click('parry')
  else await page.keyboard.press('Space')
  await click('pause')
  await page.waitForTimeout(1700)
  assert.equal((await read()).run!.parries, 1)
  const state = (await read()).run!
  await page.reload()
  await page.waitForSelector('.pause-options')
  assert.deepEqual((await read()).run, state)
  await click('close')
  await page.waitForTimeout(350)
  await click('pause')
  await click('end')
  await click('finish')
  assert.ok((await read()).profile.souls > 0)
  await page.close()
}
async function equipment(browser: Browser, phone = false) {
  const save = blank()
  save.options.mute = true
  const p = save.profile
  p.souls = 1500
  p.best = 16
  p.slain.bell = 1
  await init(browser, save, phone)
  await click('shrine')
  await background('.sanctuary')
  await click('buy:might')
  await click('tab:history')
  await click('collection')
  assert.equal(await page.locator('.specimen').count(), 39)
  await click('examine:torch')
  assert.match(await page.locator('.exhibit').innerText(), /Fackel der Büßer/i)
  await click('close')
  await click('tab:spaces')
  await click('buy:gloves')
  await click('buy:ring')
  await click('tab:gear')
  for (let i = 0; i < 4; i++) await click('buy:gear-' + i)
  await click('tab:units')
  await click('buy:tower-plague')
  await click('equip:plague')
  assert.ok(await page.locator('.slot.active').first().isVisible())
  await click('swap:0')
  await click('tab:magic')
  await click('buy:spell-heal')
  await click('swap:1')
  await click('equip:heal')
  await click('tab:echoes')
  await click('bind:bell')
  await click('tab:regions')
  await click('buy:map-1')
  await click('chooseArea:1')
  await click('home')
  await page.reload()
  await page.waitForSelector('#cards')
  const d = await read()
  assert.equal(d.run!.kit.echo, 'bell')
  assert.equal(d.run!.region, 1)
  assert.equal(d.run!.max, 26)
  assert.equal(d.profile.kit.towers[0], 'plague')
  assert.equal(d.profile.kit.spells[1], 'heal')
  assert.equal(d.run!.towers[0].kind, 'plague')
  assert.ok((await page.locator('.place').textContent())!.includes('Reifsee'))
  await page.close()
}
// A real page reload, with the time since the last session represented in
// the save. No development hooks or changes to the computer clock required.
async function homestead(browser: Browser, phone: boolean) {
  const data = blank()
  data.options.mute = true
  data.profile.best = 10
  data.profile.slain.bell = 1
  const c = (data.court = foundCourt(Date.now() - 9 * HOUR))
  c.routes[0].active = true
  const n = Math.floor((value(c, 2) * HOUR) / roads[0].time)
  const expected = value(c, 2) * value(c, 0) + n * roads[0].embers
  await init(browser, data, phone)
  await click('court')
  assert.equal(await page.locator('#capText').innerText(), 'Gewölbe voll')
  assert.equal(await page.locator('#owedCoal').textContent(), String(expected))
  assert.ok(
    await page.locator('.village img').evaluate(async el => {
      const img = el as HTMLImageElement
      await img.decode()
      return img.naturalWidth >= 1200
    }),
  )
  assert.ok(await page.locator('#villageLife').evaluate(el => (el as HTMLCanvasElement).width > 280))
  await click('collect')
  let state = await read()
  assert.equal(state.court.embers, c.embers + expected)
  assert.equal(state.court.claimed.journeys, n)
  assert.equal(state.profile.souls, value(c, 2) * value(c, 1))
  assert.ok(await page.locator('#collect').isDisabled())
  await click('courtTab:spirits')
  await click('spirit:bell')
  assert.equal((await read()).court.spirits[0], 'bell')
  assert.equal(await page.locator('#coalRate').textContent(), '+300')
  assert.equal(await page.locator('#soulRate').textContent(), '+9')
  await click('courtTab:yard')
  await click('stoke')
  await click('landmark:0')
  await click('expand:0')
  await click('landmark:3')
  await click('expand:3')
  await click('courtTab:routes')
  await click('dispatch:1')
  state = await read()
  assert.deepEqual(state.court.levels, [1, 0, 0, 1])
  assert.deepEqual(
    state.court.routes.map(x => x.active),
    [true, true, false],
  )
  assert.ok(state.court.fired > 0)
  await click('courtTab:gifts')
  await click('offering:heart')
  assert.ok(await page.locator('[data-act="offering:purse"]').isDisabled())
  await click('exchange')
  const after = await read()
  assert.equal(after.run!.max, 25)
  assert.equal(after.court.embers, state.court.embers - offerings.heart.cost - 300)
  await click('courtTab:orders')
  await click('doctrine:frost')
  await click('command:casting')
  await click('bossRule:stop')
  await click('stewardOn')
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)!).run.towers.length >= 2, SAVE_KEY)
  await click('stewardOff')
  await page.reload()
  await page.waitForSelector('#cards')
  const loaded = await read()
  assert.equal(loaded.run!.offering, 'heart')
  assert.equal(loaded.run!.max, 25)
  assert.equal(loaded.court.embers, after.court.embers)
  assert.deepEqual(loaded.court.spirits, ['bell'])
  assert.equal(loaded.profile.souls, after.profile.souls)
  assert.equal(loaded.court.orders.doctrine, 'frost')
  assert.equal(loaded.court.orders.casting, false)
  assert.equal(loaded.court.orders.bosses, 'stop')
  assert.ok(await page.locator('.steward-stop').isHidden())
  await click('court')
  assert.ok(await page.locator('#stoke').isDisabled())
  assert.match((await page.locator('#productionLabel').textContent()) || '', /Doppel/)
  await click('shrine')
  await click('tab:history')
  assert.match(await page.locator('.court-history').innerText(), /120 Reisen/)
  await click('tab:talents')
  await click('buy:health')
  await click('home')
  assert.equal((await read()).run!.max, 27)
  await page.close()
}
async function stewardChoice(browser: Browser, phone: boolean) {
  const data = blank()
  data.options.mute = true
  data.options.speed = 3
  const g = new Game(data.profile, undefined, 31)
  g.s.wave = 2
  g.s.cleared = 1
  g.s.plan = planWave(2, g.s.seed)
  data.run = g.s
  await init(browser, data, phone)
  await click('court')
  await click('courtTab:orders')
  await click('stewardOn')
  await page.waitForSelector('.choice.planned', { timeout: 27000 })
  const marked = page.locator('.choice.planned')
  assert.equal(await marked.evaluate(el => document.activeElement === el), true)
  const id = (await marked.getAttribute('data-act'))!.split(':')[1]
  assert.ok(await page.locator('.earned .coals').isVisible())
  await page.waitForSelector('.choice-panel', { state: 'detached', timeout: 9000 })
  const state = await read()
  assert.deepEqual(state.run!.relics, [id])
  assert.equal(state.run!.wave, 3)
  assert.equal(state.court.embers, data.court.embers + 3)
  await click('stewardOff')
  assert.ok(await page.locator('.steward-stop').isHidden())
  await page.close()
}
try {
  const variants =
    process.env.ENGINE === 'webkit'
      ? [webkit]
      : process.env.ENGINE === 'chromium'
        ? [chromium]
        : process.env.ENGINE === 'firefox'
          ? [firefox]
          : [chromium, webkit]
  for (const engine of variants) {
    const browser = await engine.launch({ headless: true })
    try {
      const phone = engine === webkit
      await placement(browser, phone)
      console.log(engine.name(), 'placement, spells and retirement OK')
      await counter(browser, phone)
      console.log(engine.name(), 'counter, pause, autosave and resume OK')
      await equipment(browser, phone)
      console.log(engine.name(), 'talents, kit, gear and map selection OK')
      await homestead(browser, phone)
      console.log(engine.name(), 'offline production, expeditions, gifts and steward controls OK')
      await stewardChoice(browser, phone)
      console.log(engine.name(), 'automatic construction, battle, relic decision and manual override OK')
    } finally {
      await browser.close()
    }
  }
  assert.deepEqual(failures, [])
} finally {
  await server?.close()
}
