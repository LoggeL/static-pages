// Run against the shipped, fully offline HTML. The only setup is a fresh,
// seeded save before each journey. All game actions use the on-screen UI.
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';
import { fresh, validSave } from '../src/game.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const file = resolve(root, process.env.FABELHAIN_OUTPUT || 'dist/Fabelhain.html');
const fixture = JSON.parse(await readFile(new URL('./victory.json', import.meta.url), 'utf8'));
const runKey = 'fabelhain-run-1';
const initial = fresh(fixture.seed, fixture.mode, fixture.starter);
try {
  await access(file);
} catch {
  throw Error('Spieldatei fehlt. Zuerst npm run build ausführen. Pfad ' + file);
}

function controls(page) {
  const button = (cmd, n) =>
    page.locator('[data-act="' + cmd + '"]' + (n === undefined ? '' : '[data-v="' + n + '"]'));
  const click = (cmd, n) => button(cmd, n).click();
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), runKey);
  async function phase(expected) {
    await page.waitForFunction(
      ([key, phase]) => JSON.parse(localStorage.getItem(key))?.phase === phase,
      [runKey, expected]
    );
    if (expected === 'prep') await button('fight').waitFor();
    if (expected === 'result') await page.locator('[data-act="advance"]').first().waitFor();
    if (expected === 'victory' || expected === 'defeat')
      await page.locator('#game[data-phase="' + expected + '"]').waitFor();
    const s = await saved();
    assert.ok(validSave(s), 'Ungültiger Spielstand beim Wechsel zu ' + expected);
    assert.equal(s.phase, expected);
    return s;
  }
  async function reloadAndResume() {
    await page.reload();
    await page.locator('#entry').waitFor({ state: 'hidden' });
    const title = page.locator('#title-screen');
    await title.locator('button[data-act="resume"]').click();
    await title.waitFor({ state: 'hidden' });
  }
  async function start() {
    await page.evaluate(([key, run]) => localStorage.setItem(key, JSON.stringify(run)), [runKey, initial]);
    await reloadAndResume();
    const s = await phase('prep');
    assert.equal(s.seed, fixture.seed);
    assert.equal(s.wave, 0);
    assert.equal(s.hearts, 3);
    assert.equal(await button('buy').count(), 5);
    assert.equal(await page.locator('#bench [data-slot]').count(), 8);
    await page.waitForFunction(() => document.querySelector('#forest')?.naturalWidth > 0);
  }
  async function reload(s) {
    await reloadAndResume();
    assert.deepEqual(await phase(s.phase), s, 'Das Laden hat den Stand oder die Belohnung verändert.');
  }
  async function play(expected, skip = true) {
    await click('fight');
    await button('skip').waitFor();
    if (skip) await click('skip');
    else {
      // Let the first combat really play through, including the live timer.
      await page.waitForFunction(() => /^[1-9]/.test(document.querySelector('#timer')?.textContent || ''));
    }
    return phase(expected);
  }
  async function advance(choice) {
    await click('advance', choice ?? -1);
    return phase('prep');
  }
  return { button, click, phase, start, reload, play, advance };
}

async function victory(page) {
  const ui = controls(page);
  await ui.start();
  for (const { wave, actions, reward } of fixture.rounds) {
    const prep = await ui.phase('prep');
    assert.equal(prep.wave + 1, wave);
    assert.equal(prep.won, wave - 1);
    assert.equal(await page.locator('#game').getAttribute('data-biome'), String(Math.floor((wave - 1) / 5)));
    for (const [op, index] of actions) {
      if (op === 'buy') {
        await ui.click('buy', index);
        await ui.button('buy', index).waitFor({ state: 'detached' });
      } else if (op === 'raise') {
        await ui.click('xp');
      } else throw Error('Unbekannte Aktion ' + op);
    }
    if (wave === 1) {
      assert.equal(await page.locator('#bench [data-uid]').count(), 0);
      assert.match(await page.locator('#hexes [data-pos="29"]').getAttribute('aria-label'), /Zundri.*2/);
      await ui.click('speed', 3);
      assert.equal(await ui.button('speed', 3).getAttribute('aria-pressed'), 'true');
    }
    const result = await ui.play(wave === 15 ? 'victory' : 'result', wave !== 1);
    assert.equal(result.last.win, true, 'Niederlage in Welle ' + wave);
    assert.equal(result.won, wave);
    assert.equal(result.hearts, 3);
    assert.equal(result.last.wave, wave - 1);
    assert.ok(result.last.time > 0 && result.last.units.some((u) => !u.enemy && u.damage > 0));
    if (wave === 2 || wave === 3 || wave === 15) await ui.reload(result);
    if (wave === 15) {
      assert.equal(result.relics.length, 5);
      assert.equal(result.merges, 8);
      assert.equal(result.last.bounty, 0);
      assert.equal(result.bag.length, 19);
      await ui.click('continue-endless');
      const beyond = await ui.phase('prep');
      assert.equal(beyond.wave, 15);
      assert.equal(beyond.won, 15);
      assert.equal(beyond.hearts, result.hearts);
      assert.deepEqual(beyond.roster, result.roster);
      assert.deepEqual(beyond.bag, result.bag);
      assert.equal(beyond.gold, result.gold + beyond.last.bounty);
      assert.equal(await page.locator('#game').getAttribute('data-biome'), '3');
      await ui.reload(beyond);
      const nextWave = await ui.play('result');
      assert.equal(nextWave.last.wave, 15);
      assert.ok(nextWave.last.units.some((u) => u.damage > 0));
      await ui.reload(nextWave);
      return;
    }
    const next = await ui.advance(reward);
    assert.equal(next.wave, wave);
    if (result.reward?.type === 'relic') assert.ok(next.relics.includes(reward));
    assert.equal(next.reward, null);
  }
  assert.fail('Letzte Welle fehlt.');
}

// The same seed without any purchases clears the first wave and loses three
// times in wave two. Reopening the report must not spend another heart.
async function defeat(page) {
  const ui = controls(page);
  await ui.start();
  const first = await ui.play('result');
  assert.equal(first.last.win, true);
  let prep = await ui.advance(null);
  for (const hearts of [2, 1, 0]) {
    const loss = await ui.play(hearts ? 'result' : 'defeat');
    assert.equal(loss.last.win, false);
    assert.equal(loss.wave, 1);
    assert.equal(loss.won, 1);
    assert.equal(loss.hearts, hearts);
    assert.equal(loss.gold, prep.gold + (hearts ? 4 : 0));
    assert.equal(loss.reward, null);
    if (hearts === 2 || hearts === 0) await ui.reload(loss);
    if (hearts) {
      prep = await ui.advance(null);
      assert.equal(prep.wave, 1);
      assert.equal(prep.hearts, hearts);
    }
  }
}

async function check(engine) {
  const browser = await engine.launch({ headless: true });
  const label = engine.name() + ' ' + browser.version();
  const errors = [];
  let page;
  try {
    const context = await browser.newContext({
      offline: true,
      viewport: { width: 1440, height: 900 },
      locale: 'de-DE',
    });
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text().slice(0, 350));
    });
    page.on('request', (req) => {
      if (/^https?:/.test(req.url())) errors.push('Externer Zugriff ' + req.url());
    });
    await page.goto(pathToFileURL(file).href);
    // The first journey is seeded before entering the game.
    await page.locator('#entry').waitFor({ state: 'hidden' });
    await page.locator('#title-screen').waitFor();
    await victory(page);
    console.log(label + ' · Kampagne, Belohnungen, Endlosmodus und Neuladen bestanden');
    await defeat(page);
    assert.deepEqual(errors, []);
    console.log(label + ' · Niederlagen, Wiederholungen und Spielende bestanden');
  } catch (error) {
    const detail =
      page &&
      (await page
        .evaluate((key) => {
          const s = JSON.parse(localStorage.getItem(key));
          return {
            wave: s?.wave + 1,
            phase: s?.phase,
            hearts: s?.hearts,
            screen: document.querySelector('#game')?.dataset.phase,
          };
        }, runKey)
        .catch(() => null));
    console.error(label, detail, errors.slice(0, 5));
    throw error;
  } finally {
    await browser.close();
  }
}
for (const engine of [chromium, webkit]) await check(engine);
