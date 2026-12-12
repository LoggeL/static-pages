import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { icon } from './src/icons.js';
process.chdir(dirname(fileURLToPath(import.meta.url)));
const debug = process.argv.includes('--debug');
const web = process.argv.includes('--web');
const webDir = process.env.FABELHAIN_WEB_DIR || 'dist/web';
const filename = web ? join(webDir, 'index.html') : process.env.FABELHAIN_OUTPUT || 'dist/Fabelhain.html';
const scripts = await build({
  entryPoints: ['src/index.js'],
  define: { 'import.meta.FABELHAIN_WEB': String(web) },
  bundle: true,
  minify: !debug,
  format: 'iife',
  target: 'safari16',
  write: false,
  legalComments: 'none',
});
const styles = await build({
  entryPoints: ['src/styles.css'],
  bundle: true,
  minify: !debug,
  write: false,
  target: 'safari16',
});
const art = {};
if (web) await fs.mkdir(join(webDir, 'art'), { recursive: true });
for (const name of (await fs.readdir('assets')).sort()) {
  if (!name.endsWith('.webp')) continue;
  const key = name.slice(0, -5);
  const bytes = await fs.readFile(join('assets', name));
  if (web) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(key)) throw Error('Ungültiger Web-Grafikname: ' + name);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    // Relative URLs work at the site root and on subpaths without a configurable base URL.
    const path = `art/${key}.${hash}.webp`;
    await fs.writeFile(join(webDir, path), bytes);
    art[key] = path;
  } else {
    art[key] = bytes.toString('base64');
  }
}
const fonts = [
  ['Nunito', '@fontsource-variable/nunito', 'nunito-latin-wght-normal', '200 1000'],
  ['Alegreya', '@fontsource-variable/alegreya', 'alegreya-latin-wght-normal', '400 900'],
  ['Cinzel', '@fontsource/cinzel', 'cinzel-latin-800-normal', '800'],
];
let fontCSS = '',
  licenses = '';
for (const [family, pkg, stem, weight] of fonts) {
  const pkgPath = 'node_modules/' + pkg;
  const body = await fs.readFile(pkgPath + '/files/' + stem + '.woff2');
  fontCSS += `@font-face{font-family:${family};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${body.toString('base64')}) format("woff2")}`;
  licenses += '\n' + family + '\n' + (await fs.readFile(pkgPath + '/LICENSE', 'utf8')) + '\n';
}
let page = await fs.readFile('src/page.html', 'utf8');
page = page
  .replace('<!--CREST-->', Buffer.from(icon('crest')).toString('base64'))
  .replace('<!--ART-->', () => `<script>const ART=${JSON.stringify(art)};</script>`)
  .replace('<!--CSS-->', () => `<style>${fontCSS + styles.outputFiles[0].text}</style>`)
  .replace(
    '<!--APP-->',
    () => `<script>${scripts.outputFiles[0].text.replaceAll('</script>', '<\\/script>')}</script>`
  )
  .replace('<!--LICENSES-->', () => `<script type="text/plain" id="font-licenses">${licenses}</script>`);
await fs.mkdir(dirname(resolve(filename)), { recursive: true });
await fs.writeFile(filename, page);
console.log(
  filename,
  Math.round(Buffer.byteLength(page) / 1024) + ' KiB',
  Object.keys(art).length + ' Grafiken'
);
