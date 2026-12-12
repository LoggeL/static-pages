// Cross-engine UI checks on the assembled local file, without app-only hooks.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validSave } from '../src/game.js';
const pageURL = pathToFileURL(resolve(process.env.FABELHAIN_OUTPUT || 'dist/Fabelhain.html')).href;
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('fabelhain-run-1')));
const config = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('fabelhain-options-1')));
const hit = (scope, act, v) =>
  scope
    .locator('[data-act="' + act + '"]' + (v == null ? '' : '[data-v="' + v + '"]'))
    .filter({ visible: true })
    .last();
const spot = async (page, n) => {
  const node = page.locator(n >= 42 ? '[data-slot="' + n + '"]' : '[data-pos="' + n + '"]');
  const r = await node.boundingBox();
  return [r.x + r.width * 0.5, r.y + r.height * 0.5];
};
async function test(browser, width, height, touch = false) {
  const name = browser.browserType().name() + ' ' + width + '×' + height;
  const ctx = await browser.newContext({
    hasTouch: touch,
    offline: true,
    viewport: { width, height },
    locale: 'de-DE',
  });
  const errors = [];
  const page = await ctx.newPage();
  page.setDefaultTimeout(5200);
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text());
  });
  const modal = page.locator('#modal'),
    panel = async (name) => {
      await modal.locator('h2').filter({ hasText: name }).waitFor();
      return modal;
    };
  const click = async (k, v, scope = page) => {
    const a = hit(scope, k, v);
    if (touch) await a.tap();
    else await a.click();
  };
  const resume = async () => {
    await page.locator('#entry').waitFor({ state: 'hidden' });
    const title = page.locator('#title-screen');
    await click('resume', null, title);
    await title.waitFor({ state: 'hidden' });
    await page.locator('#stage').waitFor();
  };
  const settingsTab = (name) => click('settings-tab', name, modal);
  const cell = async (n) => {
    const [x, y] = await spot(page, n);
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const drag = async (n1, n2) => {
    const a = await spot(page, n1),
      b = await spot(page, n2);
    await page.mouse.move(...a);
    await page.mouse.down();
    await page.mouse.move(...b, { steps: 9 });
    await page.mouse.up();
  };
  const loc = async (uid, pos) => {
    const s = await state(page);
    assert.ok(validSave(s));
    assert.equal(s.roster.find((u) => u.uid === uid).pos, pos);
  };
  try {
    await page.goto(pageURL);
    await resume();
    const init = await state(page);
    assert.ok(validSave(init));
    await cell(29);
    await page.locator('.selection').waitFor();
    await cell(30);
    await loc(1, 30);
    await cell(42);
    await page.locator('.selection').waitFor();
    await cell(30);
    await loc(4, 30);
    await loc(1, 42);
    await click('undo');
    await loc(1, 30);
    await loc(4, 42);
    if (!touch) {
      await drag(30, 45);
      await loc(1, 45);
      await drag(45, 24);
      await loc(2, 45);
      await loc(1, 24);
      await drag(24, 8);
      await loc(1, 24);
      await drag(45, 24);
      await drag(45, 29);
      await loc(1, 29);
      await page.locator('[data-preview="2"]').hover();
      await page.locator('#tip').waitFor();
      assert.match(await page.locator('#tip').innerText(), /Zundri/);
      await hit(page, 'buy', 2).click({ button: 'right' });
      await panel('Im Shop');
      await click('buy-modal', 2);
      assert.equal((await state(page)).merges, 1);
      await click('undo');
    }
    await cell(42);
    await click('sell');
    assert.equal((await state(page)).gold, 9);
    await click('undo');
    assert.equal((await state(page)).gold, 8);
    await click('lock');
    assert.equal((await state(page)).locked, true);
    await click('lock');
    assert.equal((await state(page)).locked, false);
    await click('lock');
    await click('buy', 2);
    assert.equal((await state(page)).merges, 1);
    assert.equal((await state(page)).gold, 7);
    await click('buy', 4);
    assert.deepEqual((await state(page)).shop, [3, 7, null, 4, null]);
    await page.reload();
    await resume();
    assert.equal((await state(page)).merges, 1);
    assert.equal((await state(page)).locked, true);
    await click('fight');
    await click('pause');
    const timer = await page.locator('#timer').innerText();
    await page.waitForTimeout(140);
    assert.equal(await page.locator('#timer').innerText(), timer);
    await click('speed', 2);
    await click('pause');
    await click('skip');
    await panel('Welle geschafft');
    await click('stats');
    await panel('Kampfbericht');
    await click('stat-side', 1);
    await click('back');
    await click('advance', -1);
    let save = await state(page);
    assert.deepEqual(save.shop, [3, 7, null, 4, null]);
    assert.equal(save.locked, false);
    await click('xp');
    assert.equal((await state(page)).level, 5);
    await click('roll');
    assert.equal((await state(page)).gold, save.gold - 6);
    await click('book');
    await panel('Monsterbuch');
    await click('filter', 1);
    assert.equal(await page.locator('.dex-entry').count(), 4);
    await click('dex', 1);
    await panel('Quelli');
    await click('stage', 3);
    await click('trait', 1, modal);
    await panel('Synergien');
    await click('pick-trait', 6);
    await click('back');
    await click('back');
    await click('back');
    await click('map');
    await panel('Deine Reise');
    await click('view-wave', 14);
    await click('preview', 140);
    await panel('Welle 15');
    await click('back');
    await click('back');
    await click('help');
    await panel('Spielregeln');
    for (const n of [1, 2, 3]) await click('topic', n);
    await click('back');
    await click('options');
    await panel('Einstellungen');
    await settingsTab('display');
    await click('toggle', 'values', modal);
    assert.equal((await config(page)).values, false);
    await click('toggle', 'values', modal);
    assert.equal((await config(page)).values, true);
    await click('toggle', 'reduce', modal);
    await settingsTab('audio');
    await click('toggle', 'mute', modal);
    assert.equal((await config(page)).mute, true);
    const before = await state(page);
    await settingsTab('save');
    await click('files', null, modal);
    await panel('Spielstand');
    const [download] = await Promise.all([page.waitForEvent('download'), click('download')]);
    assert.equal(download.suggestedFilename(), 'Fabelhain-Welle-2.json');
    const bytes = await readFile(await download.path());
    assert.deepEqual(JSON.parse(bytes).run, before);
    await click('back');
    await click('new', null, modal);
    await panel('Neue Reise');
    await click('mode', 0);
    await click('starter', 2);
    await click('restart');
    const restart = await state(page);
    assert.equal(restart.hearts, 5);
    assert.equal(restart.gold, 8);
    assert.equal(restart.starter, 2);
    assert.equal(restart.wave, 0);
    assert.ok(validSave(restart));
    assert.equal(restart.relics.length, 0);
    await click('options');
    await settingsTab('save');
    await click('files', null, modal);
    const choose = async (buffer) => {
      const [file] = await Promise.all([page.waitForEvent('filechooser'), click('upload')]);
      await file.setFiles({ name: 'Fabelhain.json', mimeType: 'application/json', buffer });
    };
    await choose(Buffer.from('not a valid save'));
    await modal.getByRole('alert').waitFor();
    assert.deepEqual(await state(page), restart);
    await choose(bytes);
    await panel('Spielstand laden?');
    assert.deepEqual(await state(page), restart);
    await click('back', null, modal);
    assert.deepEqual(await state(page), restart);
    await choose(bytes);
    await panel('Spielstand laden?');
    await click('restore');
    assert.deepEqual(await state(page), before);
    await page.reload();
    await resume();
    assert.deepEqual(await state(page), before);
    assert.equal((await config(page)).values, true);
    assert.equal(await modal.isVisible(), false);
    assert.deepEqual(errors, []);
    console.log(name, 'OK');
  } catch (e) {
    console.error(name, errors, await state(page));
    throw e;
  } finally {
    await ctx.close();
  }
}
for (const engine of [chromium, webkit]) {
  const b = await engine.launch({ headless: true });
  try {
    await test(b, 1366, 768);
    await test(b, 390, 844, true);
  } finally {
    await b.close();
  }
}
