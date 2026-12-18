// Build: bündelt Engine + Folien mit esbuild.
//   node build.mjs                      → ../../public/future-skills-3d-opus (uebung.html, app.js, app.css, fonts/, uebung-offline.html)
//   node build.mjs --only s04 --out DIR → nur eine Folie (Einzeltest)
//   node build.mjs --watch --out DIR    → neu bauen bei Änderungen
import * as esbuild from 'esbuild';
import { readdirSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = opt('--only')?.split(',').map((s) => s.trim());
const out = resolve(opt('--out') || join(here, '../../public/future-skills-3d-opus'));
const watch = args.includes('--watch');
const noOffline = args.includes('--no-offline') || !!only;

const slideFiles = () =>
  readdirSync(join(here, 'src/slides'))
    .filter((f) => /^s\d\d\.js$/.test(f))
    .sort()
    .filter((f) => !only || only.includes(f.replace('.js', '')));

const virtualSlides = {
  name: 'virtual-slides',
  setup(b) {
    b.onResolve({ filter: /^virtual:slides$/ }, () => ({ path: 'slides', namespace: 'virtual' }));
    b.onLoad({ filter: /.*/, namespace: 'virtual' }, () => {
      const files = slideFiles();
      const code =
        files.map((f, i) => `import m${i} from './slides/${f}';`).join('\n') +
        `\nexport default [${files.map((_, i) => `m${i}`).join(', ')}];\n`;
      return { contents: code, resolveDir: join(here, 'src'), watchFiles: files.map((f) => join(here, 'src/slides', f)), watchDirs: [join(here, 'src/slides')] };
    });
  },
};

const common = {
  entryPoints: { app: join(here, 'src/main.js') },
  bundle: true,
  format: 'iife',
  target: ['es2020', 'chrome100', 'safari15', 'firefox100'],
  minify: true,
  legalComments: 'none',
  plugins: [virtualSlides],
  logLevel: 'warning',
};

function html({ css, js, inline }) {
  const tpl = readFileSync(join(here, 'src/index.html'), 'utf8');
  if (!inline) return tpl.replace('<!--CSS-->', '<link rel="stylesheet" href="./app.css" />').replace('<!--JS-->', '<script src="./app.js" defer></script>');
  return tpl
    .replace('<!--CSS-->', () => `<style>${css}</style>`)
    .replace('<!--JS-->', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`)
    .replace(/<link rel="(icon|preload)"[^>]*>\n?/g, '');
}

async function buildOnce() {
  mkdirSync(out, { recursive: true });
  for (const f of ['app.js', 'app.css']) rmSync(join(out, f), { force: true });
  await esbuild.build({
    ...common,
    outdir: out,
    loader: { '.woff2': 'file' },
    assetNames: 'fonts/[name]',
  });
  writeFileSync(join(out, opt('--out') ? 'index.html' : 'uebung.html'), html({ inline: false }));
  if (!noOffline) {
    const r = await esbuild.build({ ...common, write: false, outdir: out, loader: { '.woff2': 'dataurl' } });
    const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text;
    const css = r.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '';
    writeFileSync(join(out, opt('--out') ? 'praesentation-offline.html' : 'uebung-offline.html'), html({ css, js, inline: true }));
  }
  if (existsSync(join(here, 'static'))) {
    for (const f of readdirSync(join(here, 'static'))) writeFileSync(join(out, f), readFileSync(join(here, 'static', f)));
  }
  console.log(`gebaut: ${slideFiles().join(', ') || '(keine Folien)'} → ${out}`);
}

if (watch) {
  const ctx = await esbuild.context({ ...common, outdir: out, loader: { '.woff2': 'file' }, assetNames: 'fonts/[name]' });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, opt('--out') ? 'index.html' : 'uebung.html'), html({ inline: false }));
  await ctx.watch();
  console.log('watch …', out);
} else {
  await buildOnce();
}
