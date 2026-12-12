// node build.mjs [Zielpfad]. Die erzeugte HTML-Datei läuft ohne Server.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = process.argv[2] || 'Gassenkrone.html';
const read = (path) => fs.readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const embed = (url, type) =>
  'data:' +
  type +
  ';base64,' +
  fs.readFileSync(fileURLToPath(new URL(url, import.meta.url))).toString('base64');
const assets = Object.fromEntries(
  fs
    .readdirSync(fileURLToPath(new URL('art', import.meta.url)))
    .filter((k) => k.endsWith('.webp'))
    .map((k) => [k.split('.')[0], embed('art/' + k, 'image/webp')]),
);
const css = ['style', 'city', 'plots', 'eras', 'panels', 'kingdom', 'military']
  .map((k) => read(k + '.css'))
  .join('\n')
  .replace(/fonts\/[\w-]+\.woff2/g, (f) => embed(f, 'font/woff2'));
const lic = ['cinzel', 'source-sans-3', 'lucide', 'three']
  .map((k) => read('licenses/' + k + '.txt'))
  .join('\n\n');
let html = read('index.html')
  .replace('art/crown.webp', assets.crown)
  .replace(/<link rel="stylesheet" href="(?!style\.)[^"]+\.css">/g, '')
  .replace(
    '<link rel="stylesheet" href="style.css">',
    () => '<style>' + css + '</style>\n<script>window.packed=' + JSON.stringify(assets) + '</script>',
  )
  .replace(
    /<script src="(src\/[\w-]+\.js)"><\/script>/g,
    (_, src) => '<script>\n' + read(src) + '\n</script>',
  )
  .replace('</body>', () => '<!--\n' + lic + '\n-->\n</body>');
fs.writeFileSync(out, html);
console.log(out, (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB');
