/* Run after npm run build. All state, including live-site checks, stays
   inside disposable browser contexts. No writes to the site or user profile. */
import assert from 'node:assert/strict'
import { chromium, webkit, firefox, type Page, type Browser } from 'playwright'
import { preview } from 'vite'
import { Game } from '../src/sim/game'
import { blank, SAVE_KEY, type Save } from '../src/save'
import { planWave } from '../src/sim/waves'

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
  await page.waitForSelector('#boss.window', { timeout: 15000 })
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
    } finally {
      await browser.close()
    }
  }
  assert.deepEqual(failures, [])
} finally {
  await server?.close()
}
