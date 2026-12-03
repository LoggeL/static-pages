// Baut aus src/ eine einzige, eigenständige HTML-Seite.
//   node sources/creepshow-villa/build.mjs                      → public/ und docs/creepshow-villa/index.html
//   node sources/creepshow-villa/build.mjs --nur s3 --ziel x.html → Vorschau einer einzelnen Station
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = dirname(fileURLToPath(import.meta.url));
const src = join(hier, 'src');
const lies = (...teile) => (existsSync(join(...teile)) ? readFileSync(join(...teile), 'utf8') : '');
const argument = name => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : null; };
const nur = argument('--nur');
const ziel = argument('--ziel');

const esc = s => String(s).replace(/[&<>"]/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[z]);
const ROEMISCH = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function buehne(inhalt, label) {
  return `<div class="buehne__rahmen" role="group" aria-label="${esc(label)}">
        <div class="buehne__szene">${inhalt}</div>
        <div class="buehne__licht" data-licht="normal"></div>
        <svg class="buehne__fx" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>
        <div class="buehne__blitz"></div>
        <div class="buehne__vorhang buehne__vorhang--l"></div><div class="buehne__vorhang buehne__vorhang--r"></div>
        <div class="buehne__volant"></div><div class="buehne__rampe"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="buehne__blasen" aria-live="polite"></div>
      </div>`;
}

function regie(knoepfe) {
  return `<div class="regie">
        <div class="untertitel" aria-live="polite"></div>
        <div class="regie__reihe"><div class="regie__knoepfe">${knoepfe}</div><button type="button" class="cs-knopf cs-knopf--leise" data-vonvorn>↺ Von vorn</button></div>
        <p class="regie__status" aria-live="polite"></p>
      </div>`;
}

function station(ordner) {
  const meta = JSON.parse(lies(ordner, 'meta.json'));
  const szene = lies(ordner, 'scene.html');
  const knoepfe = lies(ordner, 'regie.html');
  const technik = (meta.technik || []).map(t => `<li data-art="${esc(t.art)}">${esc(t.text)}</li>`).join('');
  const zitate = (meta.zitate || []).map(z => `<li>„${esc(z.text)}“<span>${esc(z.wer)}</span></li>`).join('');
  const html = `<section class="station" id="${meta.id}" data-station="${meta.id}" style="--akzent:${esc(meta.farbe)}" aria-labelledby="${meta.id}-titel">
    <header class="station__kopf">
      <span class="station__nr" aria-hidden="true">${ROEMISCH[meta.nr]}</span>
      <p class="station__raum">${esc(meta.raum)}</p>
      <h2 id="${meta.id}-titel">${esc(meta.titel)}</h2>
      <p class="station__szenen">${esc(meta.szenen)}</p>
    </header>
    <div class="buehne">
      ${buehne(szene, `Bühne: ${meta.titel}`)}
      ${regie(knoepfe)}
    </div>
    <article class="programm">
      <p class="programm__anleitung">☞ ${esc(meta.anleitung)}</p>
      <p class="programm__teaser">${esc(meta.teaser)}</p>
      ${zitate ? `<ul class="programm__zitate">${zitate}</ul>` : ''}
      ${meta.drusilla ? `<p class="programm__drusilla"><span><b>Drusilla flüstert</b>${esc(meta.drusilla)}</span></p>` : ''}
      ${technik ? `<ul class="programm__technik" aria-label="Aus dem Regiebuch: Licht, Ton und Requisiten">${technik}</ul>` : ''}
    </article>
  </section>`;
  return { meta, html };
}

function skript(code, name) {
  if (!code.trim()) return '';
  try { new Function(code); } catch (f) { throw new Error(`Syntaxfehler in ${name}: ${f.message}`); }
  return `/* === ${name} === */\n(function () {\n${code}\n})();\n`;
}

const stationenDir = join(src, 'stations');
const ordner = existsSync(stationenDir)
  ? readdirSync(stationenDir, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(stationenDir, d.name, 'meta.json'))).map(d => d.name).sort()
  : [];
const gewaehlt = nur ? ordner.filter(n => n === nur || n.startsWith(nur + '-')) : ordner;
if (nur && !gewaehlt.length) throw new Error(`Keine Station „${nur}“ gefunden (meta.json vorhanden?)`);

const stationen = gewaehlt.map(n => Object.assign(station(join(stationenDir, n)), { ordner: n }));

// Rahmenteile: Prolog, Hausplan, Pause, Schlussvorhang
const rahmenDir = join(src, 'shell');
const teil = name => {
  const html = lies(rahmenDir, `${name}.html`);
  return html.replace(/\{\{BUEHNE:([a-z]+)\}\}/g, (_, n) => buehne(lies(rahmenDir, `${n}.scene.svg`), `Bühne: ${n}`))
    .replace(/\{\{REGIE:([a-z]+)\}\}/g, (_, n) => regie(lies(rahmenDir, `${n}.regie.html`)));
};

const akt = n => stationen.filter(s => s.meta.akt === n).map(s => s.html).join('\n');
const inhalt = nur
  ? stationen.map(s => s.html).join('\n')
  : [teil('prolog'), teil('haus'), akt(1), teil('pause'), akt(2), teil('schluss')].join('\n');

const lampen = [
  ['prolog', 'Prolog'], ['haus', 'Das Haus'],
  ...stationen.filter(s => s.meta.akt === 1).map(s => [s.meta.id, s.meta.titel]), ['pause', 'Pause'],
  ...stationen.filter(s => s.meta.akt === 2).map(s => [s.meta.id, s.meta.titel]), ['schluss', 'Schlussvorhang']
].map(([id, t]) => `<a href="#${id}" data-lampe="${id}" aria-label="${esc(t)}"><span>${esc(t)}</span></a>`).join('');

const css = [
  lies(src, 'core', 'base.css'),
  nur ? '' : lies(rahmenDir, 'shell.css'),
  ...stationen.map(s => `/* === ${s.ordner} === */\n${lies(stationenDir, s.ordner, 'style.css')}`)
].join('\n');

const js = [
  skript(lies(src, 'core', 'figuren.js'), 'figuren.js'),
  skript(lies(src, 'core', 'engine.js'), 'engine.js'),
  nur ? '' : skript(lies(rahmenDir, 'shell.js'), 'shell.js'),
  ...stationen.map(s => skript(lies(stationenDir, s.ordner, 'script.js'), `${s.ordner}/script.js`)),
  'CS.boot();'
].join('\n');

const seite = lies(src, 'page.html')
  .replace('{{CSS}}', () => css)
  .replace('{{LAMPEN}}', () => (nur ? '' : lampen))
  .replace('{{INHALT}}', () => inhalt)
  .replace('{{JS}}', () => js.replace(/<\/script/gi, '<\\/script'));

const ziele = ziel
  ? [resolve(ziel)]
  : ['public', 'docs'].map(o => resolve(hier, '..', '..', o, 'creepshow-villa', 'index.html'));
for (const z of ziele) {
  mkdirSync(dirname(z), { recursive: true });
  writeFileSync(z, seite);
}
console.log(`${stationen.length} Station(en), ${(seite.length / 1024).toFixed(0)} KB → ${ziele.join(', ')}`);
