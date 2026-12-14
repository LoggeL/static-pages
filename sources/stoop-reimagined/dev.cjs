#!/usr/bin/env node
/* Live preview: rebuilds on every source change and refreshes the open browser.
   node sources/stoop-reimagined/dev.cjs [port]   (default 5599) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const os = require('os');

const SRC = __dirname;
const OUT = path.join(os.tmpdir(), 'stoop-live'); // never public/: that is the deploy build
const PORT = +process.argv[2] || 5599;
const clients = new Set();
const pending = new Set();
let timer = null;
let lastBuild = 0;

const build = done => execFile('python3', ['-I', path.join(SRC, 'build.py'), '--out', OUT], (err, out, errOut) => {
  if (err) console.error(errOut || err.message); else console.log(out.trim());
  done?.(err);
});

function schedule(file) {
  pending.add(file);
  if (timer) return; // throttle, so steady writes cannot starve the rebuild
  timer = setTimeout(() => {
    timer = null;
    const cssOnly = [...pending].every(f => f.endsWith('.css'));
    pending.clear();
    lastBuild = Date.now();
    build(err => { if (!err) for (const res of clients) res.write(`data: ${cssOnly ? 'css' : 'reload'}\n\n`); });
  }, Math.max(1200, 5000 - (Date.now() - lastBuild)));
}

fs.watch(SRC, { recursive: true }, (event, file) => {
  if (file && /^(parts|css|js|assets|editor)[\\/]|^shell\.html$/.test(file)) schedule(file);
});

const client = `
<style>#__live{position:fixed;left:10px;bottom:10px;z-index:9999;font:600 11px/1 system-ui;background:#12121ee6;color:#f6f1ea;border:1px solid #ffffff2a;border-radius:99px;padding:7px 11px;pointer-events:none}</style>
<div id="__live"></div>
<script>
(() => {
  const pill = document.getElementById('__live'), KEY = '__live_pos';
  const sections = () => [...document.querySelectorAll('main > section[id]')];
  const show = note => pill.textContent = '● live · ' + (sections().length ? sections().length + '/11 chapters · ' : '') + (note || new Date().toLocaleTimeString());
  show();
  history.scrollRestoration = 'manual';
  const pos = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  if (pos) addEventListener('load', () => {
    const el = pos.id && document.getElementById(pos.id), root = document.documentElement;
    root.style.scrollBehavior = 'auto';
    scrollTo(0, el ? el.getBoundingClientRect().top + scrollY + pos.off : pos.y);
    root.style.scrollBehavior = '';
  });
  addEventListener('pagehide', () => {
    const cur = sections().filter(s => s.getBoundingClientRect().top <= 1).pop();
    sessionStorage.setItem(KEY, JSON.stringify(cur ? { id: cur.id, off: -cur.getBoundingClientRect().top, y: scrollY } : { y: scrollY }));
  });
  const es = new EventSource('/__live');
  es.onmessage = e => {
    if (e.data !== 'css') return location.reload();
    document.querySelectorAll('link[rel=stylesheet]').forEach(l => { const u = new URL(l.href); u.searchParams.set('t', Date.now()); l.href = u; });
    show();
  };
  es.onerror = () => show('server stopped');
})();
</script>
`;

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/__live') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write('retry: 2000\n\n');
    clients.add(res);
    return req.on('close', () => clients.delete(res));
  }
  if (p === '/editor') { res.writeHead(302, { location: '/editor/' }); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(OUT, p);
  if (!file.startsWith(OUT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  if (path.basename(file) === 'index.html') return res.end(fs.readFileSync(file, 'utf8').replace('</body>', client + '</body>'));
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => {
  build(() => console.log(`live preview on http://localhost:${PORT}/`));
});
