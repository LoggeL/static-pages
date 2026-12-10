// Aufnahmen aus allen Räumen (Augenhöhe 1,4 m, 82° vFOV).
// Aufruf: node views.mjs <mood> <zielordner> [namen,...] [--url http://127.0.0.1:8954/]
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = await import('playwright-core');

const [mood = 'day', outDir = '.', only = '', extra = ''] = process.argv.slice(2);
const H = 1.4, G = -0.16;
// yaw: Blick = (-sin yaw, 0, -cos yaw)
const look = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
const v = (name, x, z, tx, tz, o = {}) => ({ name, pos: [x, o.y ?? H, z], yaw: look(x, z, tx, tz), ...o });

export const VIEWS = [
  v('start', 0, 10.2, 0, 0, { y: G + H }),
  v('veranda', -2.4, 4.6, 0.8, 0, { y: G + H }),
  v('foyer', 0.45, -0.9, -0.45, -2.4),
  v('foyer_zurueck', 0.0, -2.2, -0.6, 0),
  v('flur', 0.1, -2.9, -0.05, -12),
  v('flur_ende', 0.0, -11.6, 0.1, -3),
  v('wohnzimmer', -1.5, -0.6, -4.6, -4.4),
  v('wohnzimmer_kamin', -3.6, -1.6, -2.0, -5.8),
  v('wohnzimmer_sofa', -6.0, -4.8, -2.2, -2.2),
  v('kueche', -4.9, -6.3, -2.6, -11.5),
  v('kueche_zurueck', -1.7, -11.2, -5.5, -7.2),
  v('schlafzimmer', 1.5, -3.3, 4.6, -0.9),
  v('schlafzimmer_nord', 4.4, -0.8, 2.4, -4.4),
  v('bad', 1.5, -5.3, 4.6, -6.8, { pitch: -12 }),
  v('treppe', 1.2, -7.65, 4.0, -8.5),
  v('dunkel', 1.4, -10.0, 4.0, -11.7),
  v('werkstatt', 6.3, -4.0, 11.5, -9.8),
  v('werkstatt_tor', 12.9, -6.6, 7.0, -9.6),
  v('werkstatt_werkbank', 9.6, -6.6, 6.8, -3.2),
  v('hof_sued', 12.0, 9.5, 2.0, -1.0, { y: G + H }),
  v('hof_west', -11.8, 2.0, -5.0, -7.0, { y: G + H }),
  v('hof_nord', 5.0, -17.5, -4.0, -11.0, { y: G + H }),
  v('hof_ost', 18.0, -2.0, 12.0, -9.0, { y: G + H }),
  v('zaun', -6.0, 7.0, -14.0, 6.0, { y: G + H }),
  // Nahaufnahmen: Nähte, Lichtlecks, Kanten
  v('detail_flurwand', 0.45, -6.2, -0.95, -7.4, { pitch: -14 }),
  v('detail_wohnecke', -5.6, -4.6, -7.1, -5.8, { pitch: -12 }),
  v('detail_kueche', -5.4, -10.2, -3.4, -12.3, { pitch: -14 }),
  v('detail_veranda', 2.6, 1.7, 0.2, 0.2, { y: G + H }),
  v('detail_bett', 3.0, -2.6, 4.9, -3.9, { pitch: -18 }),
  v('treppe_front', 1.2, -8.45, 5.0, -8.6),
];

if (process.argv[1].endsWith('views.mjs')) {
  const url = (extra.startsWith('url=') ? extra.slice(4) : 'http://127.0.0.1:8954/') + '?mood=' + mood +
    (extra && !extra.startsWith('url=') ? '&' + extra : '');
  const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
  const browser = await chromium.launch({
    executablePath: exe, headless: true,
    args: ['--headless=new', '--use-angle=metal', '--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) logs.push(`[http ${r.status()}] ${r.url()}`); });
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__ready', null, { timeout: 120000 });
    console.log('stats', JSON.stringify(await page.evaluate('window.stats')));
    fs.mkdirSync(outDir, { recursive: true });
    const names = only && only !== 'all' ? only.split(',') : null;
    for (const view of VIEWS) {
      if (names && !names.includes(view.name)) continue;
      const info = await page.evaluate((q) => window.view(q), view);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(outDir, `${view.name}_${mood}.jpg`), type: 'jpeg', quality: 90 });
      console.log(view.name, 'exp', info.exposure.toFixed(2), 'calls', info.calls, 'tris', info.tris);
    }
  } catch (e) {
    console.log('ERROR', e.message);
  }
  for (const l of logs.slice(0, 30)) console.log(l);
  await browser.close();
}
