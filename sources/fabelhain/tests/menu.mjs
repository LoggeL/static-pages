// Title, settings and a parked battle. These scenarios run with isolated browser storage.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fresh, validSave } from '../src/game.js';
import { exportRun } from '../src/transfer.js';
import { preferences } from '../src/preferences.js';

const url =
  process.env.FABELHAIN_URL ||
  pathToFileURL(resolve(process.env.FABELHAIN_OUTPUT || 'dist/Fabelhain.html')).href;
const read = (page, name) =>
  page.evaluate((n) => JSON.parse(localStorage.getItem('fabelhain-' + n + '-1')), name);
async function check(engine, touch) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      locale: 'de-DE',
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 720 },
      hasTouch: touch,
      reducedMotion: 'no-preference',
      offline: !process.env.FABELHAIN_URL,
    });
    page.setDefaultTimeout(15500);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('response', (resp) => {
      if (resp.status() >= 400) errors.push([resp.status(), resp.url()]);
    });
    const settings = () => read(page, 'options');
    const run = () => read(page, 'run');
    const book = () => read(page, 'book');
    const modal = page.locator('#modal'),
      title = page.locator('#title-screen');
    const button = (act, v, base = page) =>
      base
        .locator('[data-act="' + act + '"]' + (v == null ? '' : '[data-v="' + v + '"]'))
        .filter({ visible: true })
        .last();
    const click = async (...args) => {
      const a = button(...args);
      await (touch ? a.tap() : a.click());
    };
    const back = () => click('back', null, modal);
    const tab = (name) => click('settings-tab', name, modal);
    const toggle = (key) => click('toggle', key, modal);
    const set = async (value) => {
      await click('setting', value, modal);
      assert.equal(await button('setting', value, modal).getAttribute('aria-pressed'), 'true');
    };
    const key = (value) => page.keyboard.press(value);
    const loaded = async () => {
      await page.locator('#entry').waitFor({ state: 'hidden' });
      await title.waitFor();
      assert.ok(await page.locator('#stage').isHidden());
      await page.waitForFunction(() => document.querySelector('.title-art img')?.naturalWidth > 0);
      assert.equal(await modal.isVisible(), false);
    };
    const reload = async () => {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await loaded();
    };
    const label = () => title.locator('#title-cta').textContent();
    const ramp = async (name, amount) => {
      const slider = modal.locator('input[name="' + name + '"]');
      await slider.fill(String(amount));
      assert.equal((await settings())[name], amount);
      assert.equal(await slider.locator('..').locator('output').textContent(), amount + ' %');
    };
    const openMenu = async () => {
      await click('options');
      await click('home');
      await title.waitFor();
    };
    const noRun = async () => {
      assert.equal(await run(), null);
      assert.equal(await book(), null);
    };
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await loaded();
    assert.equal(await label(), 'Schnellstart');
    assert.equal(await title.locator('#title-count').innerText(), '0 / 24');
    await noRun();
    await click('files');
    assert.equal(await modal.locator('[data-act=download]').count(), 0);
    await back();
    await click('book');
    await modal.locator('.sheet.library').waitFor();
    await back();
    await click('help');
    await back();
    await click('new');
    await click('mode', 2);
    await click('starter', 1);
    await back();
    await noRun();
    // Even a complete trial before the first start may not create a journey.
    await click('duels');
    assert.equal(await modal.locator('.duel-card').count(), 6);
    await click('boss-trial', 4);
    await page.locator('#arrival').waitFor();
    await click('skip');
    await modal.locator('.trial-done').waitFor();
    await click('trial-stats');
    await modal.locator('.report').waitFor();
    await back();
    await click('trial-map');
    await modal.locator('.duel-picker').waitFor();
    await back();
    await noRun();
    await click('options');
    assert.equal(await modal.locator('.settings-tab').count(), 5);
    await set('mode-0');
    await set('starter-2');
    await set('speed-2');
    await toggle('bossIntro');
    await toggle('autoReport');
    await toggle('confirmSell');
    await tab('audio');
    await ramp('master', 72);
    await ramp('music', 14);
    await ramp('sfx', 65);
    await ramp('ui', 38);
    await toggle('menuMusic');
    await click('test-audio', 'sfxTest');
    await click('test-audio', 'uiTest');
    await toggle('mute');
    await click('test-audio', 'sfxTest');
    assert.match(await page.locator('#sound-hint').innerText(), /Stumm/);
    await tab('display');
    await set('quality-0');
    await set('hints-1');
    await ramp('grid', 28);
    assert.equal((await settings()).mute, true, 'Das Raster beeinflusst den Ton nicht.');
    await toggle('particles');
    await toggle('colorblind');
    await toggle('values');
    await toggle('numbers');
    await toggle('castLabels');
    await tab('audio');
    await ramp('master', 43);
    assert.equal((await settings()).mute, false);
    await tab('keys');
    await click('more-settings');
    await page.waitForFunction(() => document.querySelector('.prefs-page')?.scrollTop > 15);
    assert.equal(await modal.locator('.key-choice').count(), 12);
    await click('rebind', 'roll');
    await key('3');
    assert.match(await modal.locator('#bad-key').innerText(), /reserviert/);
    await key('f');
    assert.equal((await settings()).keys.xp, 'd');
    assert.equal((await settings()).keys.roll, 'f');
    await click('rebind', 'options');
    await modal.locator('#key-input').fill('p');
    assert.equal((await settings()).keys.options, 'p');
    await click('rebind', 'book');
    await key('Escape');
    assert.equal((await settings()).keys.book, 'b');
    await click('reset-keys');
    await back();
    assert.equal((await settings()).keys.options, 'p');
    await tab('save');
    assert.equal(await modal.locator('.pref-trip').count(), 0);
    await back();
    assert.match(await title.locator('#title-info').innerText(), /Entspannt.*Wolkenpfad/);
    await noRun();
    const configured = await settings();
    await reload();
    await noRun();
    assert.deepEqual(await settings(), configured);
    await key('p');
    await tab('game');
    assert.equal(await button('setting', 'starter-2').getAttribute('aria-pressed'), 'true');
    await key('Escape');
    await click('resume');
    const first = await run();
    assert.ok(validSave(first));
    assert.equal(first.mode, 0);
    assert.equal(first.hearts, 5);
    assert.equal(first.starter, 2);
    assert.equal(await button('speed', 2).getAttribute('aria-pressed'), 'true');
    assert.match(await button('roll').getAttribute('data-hint'), /\(F\)/);
    await click('team');
    await click('unit', 1, modal);
    await click('sell-unit', 1);
    assert.deepEqual(await run(), first);
    await back();
    await click('sell-unit', 1);
    await click('accept-sell', 1);
    assert.equal((await run()).roster.length, 3);
    await click('undo');
    assert.deepEqual(await run(), first);
    await key('d');
    assert.equal((await run()).gold, first.gold - 4);
    await key('Control+z');
    assert.deepEqual(await run(), first);
    await openMenu();
    assert.equal(await label(), 'Weiterspielen');
    await click('new');
    await click('mode', 2);
    await back();
    assert.deepEqual(await run(), first);
    await click('resume');
    await click('speed', 1);
    await click('fight');
    await page.waitForFunction(() => document.querySelector('#timer')?.innerText !== '0,0 s');
    await click('pause');
    const moment = await page.locator('#timer').innerText();
    const records = await book();
    await openMenu();
    assert.equal(await label(), 'Kampf fortsetzen');
    await click('duels');
    await click('boss-trial', 29);
    await page.locator('.boss-meter').waitFor();
    assert.equal(await page.locator('#arrival').count(), 0);
    await click('skip');
    await modal.locator('.report').waitFor();
    await back();
    await back();
    assert.deepEqual(await run(), first);
    assert.deepEqual(await book(), records);
    assert.equal(await label(), 'Kampf fortsetzen');
    await click('duels');
    await click('boss-trial', 9);
    await openMenu();
    assert.equal(await label(), 'Kampf fortsetzen');
    await click('resume');
    assert.equal(await page.locator('#timer').innerText(), moment);
    assert.match(await page.locator('#pause').innerText(), /Weiter/);
    await click('skip');
    await modal.locator('.report').waitFor();
    const completed = await run();
    assert.equal(completed.phase, 'result');
    await back();
    await click('home');
    await reload();
    assert.deepEqual(await run(), completed);
    await click('files');
    assert.equal(await modal.locator('[data-act=download]').count(), 0);
    await back();
    await click('resume');
    await modal.locator('.result').waitFor();
    await click('advance');
    const next = await run();
    assert.equal(next.wave, 1);
    await click('fight');
    await openMenu();
    await reload();
    assert.equal(await label(), 'Weiterspielen');
    assert.match(await title.locator('#title-info').innerText(), /Welle 2/);
    assert.deepEqual(await run(), next);
    await click('options');
    await tab('keys');
    await click('reset-keys');
    await click('accept-reset', 'keys');
    assert.equal((await settings()).keys.options, 'o');
    assert.equal((await settings()).grid, 28);
    const collection = await book();
    await click('reset-options');
    await click('accept-reset', 'all');
    assert.deepEqual(await book(), collection);
    assert.deepEqual(await settings(), preferences());
    assert.deepEqual(await run(), next);
    await back();
    const archived = fresh(157, 2, 1);
    const portable = exportRun(archived, { found: Array(24).fill(0), best: [0, 0, 0] });
    await click('files');
    await modal
      .locator('#save-file')
      .setInputFiles({ name: 'Test.json', mimeType: 'application/json', buffer: Buffer.from(portable) });
    await button('restore').waitFor();
    assert.deepEqual(await run(), next);
    await click('restore');
    await reload();
    assert.deepEqual(await run(), archived);
    assert.equal((await settings()).starter, 0);
    assert.equal((await settings()).mode, 1);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      touch ? 'Touch' : 'Maus',
      'Hauptmenü, Optionen, Tastatur, Spielstand und Bossarena OK'
    );
  } finally {
    await browser.close();
  }
}
await Promise.all([check(chromium, false), check(webkit, true)]);
