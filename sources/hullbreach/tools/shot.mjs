/**
 * Headless capture on the real GPU, always muted.
 *   node tools/shot.mjs dev/x.js steps.json [--size 1600x900]
 * steps: [{ "wait": "js expression" }, { "eval": "js" }, { "sleep": 500 }, { "shot": "shots/a.png" }, { "log": "js expression" },
 *         { "key": "KeyW", "down": true }, { "mouse": [x, y], "type": "mousePressed", "button": "left" }]
 * At most two captures run at once, whoever calls: lock files keep parallel callers from starting more GPU browsers. Measurements take both slots.
 */
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, open, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from './build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findBrowser() {
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  const dirs = (await readdir(cache).catch(() => [])).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
  const list = dirs.map((d) => path.join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'));
  for (const p of [...list, '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser']) {
    try { await access(p); return p; } catch {}
  }
  throw new Error('no Chromium found');
}

const SLOTS = [0, 1].map((i) => path.join(os.tmpdir(), `hullbreach-shot-${i}.lock`));
async function take(files) {
  for (;;) {
    for (const file of files) {
      try { const h = await open(file, 'wx'); await h.writeFile(String(process.pid)); await h.close(); return () => rm(file, { force: true }); } catch {
        const age = await stat(file).then((s) => Date.now() - s.mtimeMs).catch(() => 0);
        const pid = Number(await readFile(file, 'utf8').catch(() => '')); let gone = false; if (pid && age > 1000) try { process.kill(pid, 0); } catch (e) { gone = e.code === 'ESRCH'; }   // the holder was killed: signal 0 only asks
        if (gone || (!pid && age > 240000)) await rm(file, { force: true });   // a long measurement keeps its slot as long as it lives
      }
    }
    await sleep(200 + Math.random() * 200);
  }
}
async function lock(exclusive) {
  if (!exclusive) return take(SLOTS);
  const a = await take([SLOTS[0]]), b = await take([SLOTS[1]]); return async () => { await b(); await a(); };
}

export async function capture(entry, steps, { width = 1600, height = 900, timeout = 90000, exclusive = false } = {}) {
  const html = entry.endsWith('.html') ? await readFile(entry, 'utf8') : await bundle(entry);
  const release = await lock(exclusive);
  const dir = await mkdtemp(path.join(os.tmpdir(), 'hullbreach-'));
  const page = path.join(dir, 'page.html');
  await writeFile(page, html);
  const child = spawn(await findBrowser(), ['--headless=new', '--mute-audio', '--no-first-run', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
    '--remote-debugging-port=0', `--user-data-dir=${path.join(dir, 'p')}`, `--window-size=${width},${height}`, '--force-device-scale-factor=1', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const errors = [], logs = [];
  try {
    let port = 0;
    for (let i = 0; i < 400 && !port; i++) { port = Number((await readFile(path.join(dir, 'p/DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0]) || 0; if (!port) await sleep(50); }
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pending = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled') { const t = `${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`; (m.params.type === 'error' ? errors : logs).push(t); }
    };
    const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed');
      return r.result?.result?.value;
    };
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `file://${page}` });
    await sleep(200);
    for (const s of steps) {
      if (s.wait) {
        const end = Date.now() + (s.timeout || timeout); let ok = false;
        while (Date.now() < end) { ok = await evaluate(`!!(${s.wait})`).catch(() => false); if (ok) break; if (errors.length && s.failFast !== false && errors.some((x) => /Error|ERROR/.test(x))) break; await sleep(100); }
        if (!ok) { errors.push(`wait failed: ${s.wait}`); break; }
      }
      if (s.eval) await evaluate(`(async()=>{${s.eval}})()`);
      if (s.log) console.log(s.log.slice(0, 60), '=>', JSON.stringify(await evaluate(s.log)));
      if (s.key) await send('Input.dispatchKeyEvent', { type: s.down === false ? 'keyUp' : 'keyDown', code: s.key, key: s.key.replace(/^Key|^Digit/, '').toLowerCase() });
      if (s.mouse) await send('Input.dispatchMouseEvent', { type: s.type || 'mouseMoved', x: s.mouse[0], y: s.mouse[1], button: s.button || 'none', clickCount: 1 });
      if (s.sleep) await sleep(s.sleep);
      if (s.shot) {
        const r = await send('Page.captureScreenshot', { format: 'png' });
        const file = path.resolve(root, s.shot); await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, Buffer.from(r.result.data, 'base64'));
      }
    }
    ws.close();
  } finally {
    child.kill('SIGKILL'); await sleep(150);
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
    await release();
  }
  return { errors, logs };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [entry, stepsArg, ...rest] = process.argv.slice(2);
  const i = rest.indexOf('--size');
  const [width, height] = i >= 0 ? rest[i + 1].split('x').map(Number) : [1600, 900];
  const steps = JSON.parse(stepsArg.trim().startsWith('[') ? stepsArg : await readFile(stepsArg, 'utf8'));
  const { errors, logs } = await capture(entry, steps, { width, height });
  if (logs.length) console.log(logs.slice(-20).join('\n'));
  if (errors.length) { console.error(`ERRORS\n${errors.slice(0, 12).join('\n').slice(0, 5000)}`); process.exitCode = 1; }
}
