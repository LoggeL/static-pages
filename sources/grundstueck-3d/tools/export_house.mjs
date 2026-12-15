#!/usr/bin/env node
// Exportiert das Haus aus src/views/model/ als GLB (three.js GLTFExporter in einem stummen
// Headless-Chrome, gesteuert über das DevTools-Protokoll; keine zusätzlichen npm-Pakete).
//
// Alles neu erzeugen (aus sources/grundstueck-3d, in dieser Reihenfolge):
//   1. node tools/export_house.mjs
//        → public/Hausentwurf-214.glb, public/blender/haus.glb, Zwischenstand für Blender
//   2. blender --background --factory-startup --python tools/blender_render.py
//        → public/blender/{aussen,eg,og,eg-blick,og-blick}.webp, public/blender/Wohnhaus-214.blend
//
// Optionen: --url <laufender Dev-Server, z. B. http://localhost:5173/> (sonst eigener, kurzlebiger)
//           --work <Zwischenordner> (Standard: $TMPDIR/wohnhaus-214-render; für Schritt 2 gleich angeben)
//           CHROME=<Pfad zu Chrome/Chromium>
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const work = path.resolve(option('work') || path.join(os.tmpdir(), 'wohnhaus-214-render'));
// Chrome, Chromium, Brave oder – falls nichts installiert ist – ein vorhandener Playwright-Download
function findChrome() {
  const fixed = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  const downloads = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().reverse() : [];
  const cached = downloads.map((d) => path.join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'));
  return [...fixed.slice(0, 2), ...cached, ...fixed.slice(2)].find((p) => existsSync(p));
}
const chromePath = process.env.CHROME || findChrome();
if (!chromePath) throw new Error('Chrome nicht gefunden, bitte CHROME=<Pfad> setzen.');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server = null;
let chrome = null;
let profile = null;

async function startServer() {
  const given = option('url');
  if (given) return given;
  const { createServer } = await import('vite');
  // eigener Cache, damit ein parallel laufender Dev-Server nicht gestört wird
  server = await createServer({ root, logLevel: 'warn', cacheDir: path.join(work, 'vite'), server: { host: '127.0.0.1', port: 5287 } });
  await server.listen();
  return server.resolvedUrls.local[0];
}

async function startChrome() {
  profile = await mkdtemp(path.join(os.tmpdir(), 'export-chrome-'));
  chrome = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--mute-audio',
    '--no-first-run', '--no-default-browser-check', '--use-angle=metal', 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 300; i++) {
    if (existsSync(portFile)) {
      const port = (await readFile(portFile, 'utf8')).split('\n')[0];
      const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = pages.find((p) => p.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    }
    await sleep(100);
  }
  throw new Error('Chrome hat keine DevTools-Verbindung geöffnet.');
}

async function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === 'Runtime.exceptionThrown') console.error('[Seite]', msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      console.error('[Seite]', msg.params.args.map((a) => a.value ?? a.description).join(' '));
    }
    const waiter = pending.get(msg.id);
    if (!waiter) return;
    pending.delete(msg.id);
    if (msg.error) waiter.reject(new Error(msg.error.message));
    else waiter.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return { send, evaluate, close: () => socket.close() };
}

try {
  await mkdir(work, { recursive: true });
  const base = await startServer();
  const page = await connect(await startChrome());
  await page.send('Runtime.enable');
  await page.send('Page.enable');
  await page.send('Page.navigate', { url: new URL('dev/export.html', base).href });
  let ready = false;
  for (let i = 0; i < 600 && !ready; i++) {
    await sleep(200);
    ready = await page.evaluate('window.__ready === true').catch(() => false);
  }
  if (!ready) throw new Error('Export-Seite wurde nicht fertig.');

  const outputs = [
    ['house', path.join(root, 'public', 'Hausentwurf-214.glb')],
    ['web', path.join(root, 'public', 'blender', 'haus.glb')],
    ['render', path.join(work, 'render.glb')],
    ['meta', path.join(work, 'render.json')],
  ];
  for (const [target, file] of outputs) {
    const length = await page.evaluate(`window.__export(${JSON.stringify(target)}).then((s) => (window.__data = s).length)`);
    const chunks = [];
    const step = 4 << 20;
    for (let at = 0; at < length; at += step) chunks.push(await page.evaluate(`window.__data.slice(${at}, ${at + step})`));
    await writeFile(file, Buffer.from(chunks.join(''), 'base64'));
    console.log(`${target.padEnd(7)} ${((await stat(file)).size / 1e6).toFixed(2)} MB  ${file}`);
  }
  page.close();
} finally {
  if (chrome) {
    const gone = new Promise((r) => chrome.once('exit', r));
    chrome.kill();
    await Promise.race([gone, sleep(3000)]);
  }
  if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  if (server) await server.close();
}
