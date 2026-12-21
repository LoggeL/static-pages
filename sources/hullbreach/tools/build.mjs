import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Bundle one entry into a single self-contained HTML string. */
export async function bundle(entry, { minify = false, title = 'Hullbreach' } = {}) {
  const out = await build({
    entryPoints: [path.resolve(root, entry)], bundle: true, write: false, minify, format: 'iife', target: 'es2022',
    loader: { '.css': 'text', '.glsl': 'text', '.png': 'dataurl', '.woff2': 'dataurl' }, legalComments: 'none', logLevel: 'warning', absWorkingDir: root,
  });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const html = await readFile(path.join(root, 'src/index.html'), 'utf8');
  const license = `<!-- Enthält three.js.\n${(await readFile(path.join(root, 'node_modules/three/LICENSE'), 'utf8')).trim()}\n-->\n`;
  return html.replace('<!--TITLE-->', () => title).replace('<!--BUNDLE-->', () => `${license}<script>${js}</script>`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const play = process.argv.includes('--play'), serve = play || process.argv.includes('--serve');   // --play keeps serving this one build, --serve rebuilds on every reload
  await mkdir(path.join(root, 'dist'), { recursive: true });
  const html = await bundle('src/main.js', { minify: true });
  await writeFile(path.join(root, 'dist/index.html'), html);
  console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
  if (serve) {
    const port = Number(process.env.PORT || 5188);
    http.createServer(async (req, res) => {
      if (new URL(req.url, 'http://x').pathname !== '/') { res.writeHead(404).end(); return; }
      try {
        const page = play ? html : await bundle('src/main.js');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(page);
      } catch (error) { res.writeHead(500, { 'content-type': 'text/plain' }).end(String(error)); }
    }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
  }
}
