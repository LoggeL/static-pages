// Run after "npm run build". Packages the web build without modifying dist.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
const destination = resolve(process.argv[2] || join(root, 'offline', 'Aschenschwur.html'))
if (!destination.endsWith('.html') || !relative(dist, destination).startsWith('..' + sep)) {
  throw new Error('Wähle eine HTML-Datei außerhalb von dist.')
}

const text = path => readFileSync(join(dist, path), 'utf8')
const base64 = path => readFileSync(join(dist, path)).toString('base64')
const files = (folder, suffix) => {
  const names = readdirSync(join(dist, folder))
    .filter(name => name.endsWith(suffix))
    .sort()
  if (!names.length) throw new Error('Keine ' + suffix + '-Dateien in ' + folder)
  return names
}

// Keep base64 out of the repeated style attributes of tower and spell cards.
// Each image is decoded once. Blob URLs expire with this browser document.
function registerArt(images) {
  const urls = Object.create(null)
  for (const [name, encoded] of Object.entries(images)) {
    const raw = atob(encoded)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
    urls[name] = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }))
  }
  globalThis.__ASCHENSCHWUR_ART__ = urls
  document.currentScript.remove()
}

const art = Object.fromEntries(
  files('art', '.webp').map(name => {
    if (!/^[\w-]+\.webp$/.test(name)) throw new Error('Unerwarteter Bildname ' + name)
    return [name.slice(0, -5), base64('art/' + name)]
  }),
)
const licenses = files('licenses', '.txt')
  .map(name => name + '\n' + text('licenses/' + name))
  .join('\n\n')
const icon = 'data:image/svg+xml;base64,' + base64('sigil.svg')

const html = text('index.html')
const script = html.match(/<script\b[^>]*\bsrc="\.\/(assets\/[\w.-]+\.js)"[^>]*><\/script>/)
const style = html.match(/<link\b[^>]*\bhref="\.\/(assets\/[\w.-]+\.css)"[^>]*>/)
if (!script || !style || files('assets', '.js').length !== 1) {
  throw new Error('Es wird ein einzelnes Vite-Bundle benötigt. Führe erst npm run build aus.')
}
const game = text(script[1])
if (!game.includes('__ASCHENSCHWUR_ART__')) throw new Error('Altes Bundle. Führe npm run build erneut aus.')
const css = text(style[1]).replace(
  /url\(\s*["']?\.\/([\w.-]+\.(woff2?))["']?\s*\)/g,
  (_, name, type) => 'url(data:font/' + type + ';base64,' + base64('assets/' + name) + ')',
)
if (/url\((?!data:)/i.test(css)) throw new Error('Das Stylesheet enthält noch externe Verweise.')

const page = html
  .replace(script[0], '')
  .replace(style[0], () => '<style>' + css + '</style>')
  .replaceAll('./sigil.svg', icon)
  .replace(/<link\b[^>]*rel="preload"[^>]*>/g, '')
if (/\b(?:src|href)=(?!["']data:)/i.test(page)) throw new Error('Die HTML-Datei enthält noch externe Verweise.')

const result = page.replace('</body>', () =>
  [
    '<template id="font-licenses"><pre>' +
      licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</pre></template>',
    '<script>(' + registerArt.toString() + ')(' + JSON.stringify(art) + ')</script>',
    '<script type="module">' + game.replace(/<\/script/gi, '<\\/script') + '</script>',
    '</body>',
  ].join('\n'),
)
mkdirSync(dirname(destination), { recursive: true })
writeFileSync(destination, result)
console.log(
  'Offline-Version gespeichert in ' +
    destination +
    ' (' +
    (Buffer.byteLength(result) / 1048576).toFixed(2) +
    ' MiB)',
)
