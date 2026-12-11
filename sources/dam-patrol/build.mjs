import { readFileSync as file, writeFileSync as write, mkdirSync as mkdir } from 'node:fs';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
process.chdir(dirname(fileURLToPath(import.meta.url)));
const read = (path) => file(path, 'utf8');
const b64 = (path) => file(path).toString('base64');
const font = (id, n) =>
  b64('node_modules/@fontsource/' + id + '/files/' + id + '-latin-' + n + '-normal.woff2');
const css = read('src/style.css')
  .replace('FONTDISPLAY', font('lilita-one', 400))
  .replace('FONTBODY', font('nunito', 800));
const result = await build({
  absWorkingDir: process.cwd(),
  entryPoints: ['src/app.mjs'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  write: false,
});
const code = result.outputFiles[0].text
  .replace('VALLEY_SRC', 'data:image/png;base64,' + b64('art/valley.png'))
  .replace('CREW_SRC', 'data:image/png;base64,' + b64('art/crew.png'));
const licenses = ['lilita-one', 'nunito']
  .map((k) => read('node_modules/@fontsource/' + k + '/LICENSE'))
  .join('\n');
const html =
  read('src/index.html')
    .replace('/*CSS*/', () => css)
    .replace('/*SCRIPTS*/', () => code) +
  '\n<!-- Font licenses\n' +
  licenses +
  '\n-->\n';
const out = resolve(process.argv[2] || '../outputs');
mkdir(out, { recursive: true });
write(out + '/Dam-Patrol.html', html);
console.log('Built', out + '/Dam-Patrol.html', Math.round(html.length / 1024) + ' KiB');
