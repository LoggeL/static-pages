// Run the same upgrade checks against the standalone file, a local web build
// or the real deployment. Each run uses an isolated browser context.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { inspectFighter } from '../src/combat.js';
import { CREATURES as C, waveAt } from '../src/data.js';
import { recipe } from '../src/gear.js';
import { validSave } from '../src/game.js';
const addr =
  process.env.FABELHAIN_URL ||
  pathToFileURL(resolve(process.env.FABELHAIN_OUTPUT || 'dist/Fabelhain.html')).href;
const read = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('fabelhain-run-1')));
const issues = [];
async function check(browser, mobile) {
  const page = await browser.newPage({
    hasTouch: mobile,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    reducedMotion: 'no-preference',
    locale: 'de-DE',
  });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('response', (resp) => {
    if (resp.status() >= 400) issues.push([resp.status(), resp.url()]);
  });
  const btn = (act, v, root = page) =>
    root
      .locator('[data-act="' + act + '"]' + (v == null ? '' : '[data-v="' + v + '"]'))
      .filter({ visible: true })
      .first();
  const click = async (...args) => {
    const a = btn(...args);
    await (mobile ? a.tap() : a.click());
  };
  const panel = page.locator('#modal');
  const inside = (a, v) => click(a, v, panel);
  const back = () => inside('back');
  const resume = async () => {
    await page.locator('#entry').waitFor({ state: 'hidden' });
    const title = page.locator('#title-screen');
    await click('resume', null, title);
    await title.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.querySelector('#forest')?.naturalWidth > 0);
    await page.evaluate(() => document.fonts.ready);
  };
  await page.goto(addr, { waitUntil: 'domcontentloaded' });
  await resume();
  const name = browser.browserType().name() + ' ' + (mobile ? 'Touch' : 'Maus');
  const initial = await read(page);
  assert.equal(initial.v, 2);
  assert.equal(initial.wave, 0);
  assert.equal(initial.bag.length, 4);
  if (!mobile) {
    const first = page.locator('[data-gear-index="0"]'),
      other = page.locator('[data-gear-index="1"]');
    await first.dragTo(other, { steps: 10 });
    assert.equal((await read(page)).bag.length, 3);
    const target = await page.locator('[data-pos="29"]').boundingBox();
    const pos = await first.boundingBox();
    await page.mouse.move(pos.x + pos.width / 2, pos.y + pos.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 9 });
    await page.mouse.up();
    assert.equal((await read(page)).roster[0].gear.length, 1);
    await first.click();
    await panel.locator('.sheet.forge').waitFor();
    await back();
    await click('undo');
    await click('undo');
    assert.deepEqual(await read(page), initial);
  }
  await click('forge');
  await inside('gear-target', 2);
  await inside('gear-combine', 1);
  const id = recipe(initial.bag[0], initial.bag[1]);
  assert.equal((await read(page)).bag.length, 3);
  await inside('gear-equip', -1);
  const state = await read(page);
  assert.ok(validSave(state));
  const hero = state.roster[1],
    values = inspectFighter(state, hero);
  assert.deepEqual(hero.gear, [id]);
  assert.ok(values.shield > 0);
  await inside('unit', hero.uid);
  const card = panel.locator('.unit-info');
  assert.equal(await card.locator('.statline b').count(), 8);
  assert.equal(await card.locator('.statline b').nth(1).textContent(), String(values.shield));
  await back();
  await inside('gear-buy');
  assert.equal((await read(page)).gold, initial.gold - 4);
  assert.ok(await btn('gear-buy', null, panel).isDisabled());
  await back();
  const saved = await read(page);
  await page.reload();
  await resume();
  assert.deepEqual(await read(page), saved);
  await click('speed', 3);
  for (const index of mobile ? [19, 29] : [4, 9, 14, 19, 24, 29]) {
    const king = waveAt(index).foes.find((u) => C[u.id].boss);
    await click('map');
    if (index >= 15) await inside('route', 15);
    await inside('view-wave', index);
    await inside('preview', index * 10 + waveAt(index).foes.indexOf(king));
    assert.equal(await panel.locator('.phase-guide>div').count(), 3);
    assert.doesNotMatch(await panel.innerText(), /NaN|undefined|Infinity/);
    await back();
    await inside('boss-trial');
    await page.locator('.boss-meter').waitFor();
    assert.match(await page.locator('.boss-meter').innerText(), new RegExp(C[king.id].name));
    assert.deepEqual(await read(page), saved);
    if (index === 29) {
      await page.locator('#arrival').waitFor({ state: 'detached' });
      await page.locator('#boss-cast').waitFor();
      await click('pause');
      const t = await page.locator('#timer').innerText();
      await page.locator('.boss-meter').click();
      assert.equal(await panel.locator('.phase-guide .now').count(), 1);
      assert.doesNotMatch(await panel.innerText(), /NaN|undefined|Infinity/);
      await back();
      await page.locator('.live-unit').first().click();
      assert.match(await panel.innerText(), /gewirkt/);
      await back();
      assert.equal(await page.locator('#timer').innerText(), t);
      await click('pause');
      await page.waitForFunction(() =>
        document.querySelector('#boss-phase')?.textContent.includes('Phase III')
      );
    } else await click('skip');
    await panel.locator('.trial-done').waitFor();
    await inside('trial-stats');
    for (const v of [0, 1, 2]) {
      await inside('stat-tab', v);
      assert.doesNotMatch(await panel.innerText(), /NaN|undefined|Infinity/);
    }
    await inside('stat-side', 1);
    assert.equal(await panel.locator('tbody tr').count(), waveAt(index).foes.length);
    await back();
    await back();
    assert.deepEqual(await read(page), saved);
    assert.equal(await page.locator('#game').getAttribute('data-biome'), '0');
  }
  assert.deepEqual(issues, []);
  console.log(name, 'Ausrüstung, Werte, Probekämpfe, Phasen, Bericht und Spielstand OK');
  await page.close();
}
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    await check(browser, engine === webkit);
  } finally {
    await browser.close();
  }
}
