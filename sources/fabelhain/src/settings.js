import { icon as I } from './icons.js';
import { options as o, journal, preferencesSaved } from './storage.js';
import { shortcut } from './preferences.js';
import { KEY_BINDINGS } from './keys.js';
import { STARTS, active } from './game.js';
import { BIOMES, MODES, waveAt } from './data.js';
import { img, url } from './media.js';
const tabs = [
  ['game', 'play', 'Spiel'],
  ['display', 'screen', 'Anzeige'],
  ['audio', 'music', 'Ton'],
  ['keys', 'keys', 'Tasten'],
  ['save', 'save', 'Spielstand'],
];
const heading = (text) => `<h3 class="prefs-heading">${text}</h3>`;
const words = (title, desc = '') =>
  `<span class="prefs-words"><b>${title}</b>${desc ? ' <small>' + desc + '</small>' : ''}</span>`;
const toggle = (key, title, desc = '', state = o[key]) =>
  `<button type="button" class="config-line pref-toggle" data-act="toggle" data-v="${key}" aria-pressed="${!!state}">${words(title, desc)}<span class="switch"></span></button>`;
const range = (key, title, icon) =>
  `<label class="volume pref-slide">${I(icon)}<span>${title}</span><input aria-label="${title}" name="${key}" type="range" min="0" max="100" step="1" value="${o[key]}" style="--value:${o[key]}%"><output>${o[key]} %</output></label>`;
const choices = (
  key,
  title,
  list,
  desc = '',
  block = false
) => `<div class="pref-pick${block ? ' stacked' : ''}" data-pref="${key}">${words(title, desc)}
 <div class="pref-select" role="group" aria-label="${title}">${list
   .map((name, i) => {
     const n = key === 'speed' ? i + 1 : i;
     return `<button type="button" data-act="setting" data-v="${key}-${n}" aria-pressed="${o[key] === n}">${name}</button>`;
   })
   .join('')}</div></div>`;
const action = (key, label, icon, cls = 'steel') =>
  `<button class="${cls}" data-act="${key}">${I(icon)}${label}</button>`;
const last = (home) => `<div class="prefs-footer">
 ${home ? `<span data-storage="true" class="prefs-saved">${preferencesSaved ? I('check') + ' Automatisch gespeichert' : 'Nur in diesem Tab'}</span>` : action('home', 'Hauptmenü', 'house', 'steel')}
 ${action('back', 'Fertig', 'check', 'gold')}
</div>`;
function gamePage() {
  return `${heading('Kämpfe')}
  ${choices('speed', 'Kampftempo', ['1×', '2×', '3×'])}
  ${toggle('bossIntro', 'Bossauftritt', 'Zeigt den Boss vor Kampfbeginn.')}
  ${toggle('autoReport', 'Kampfbericht öffnen', 'Zeigt nach jedem Kampf die Statistik zuerst.')}
  ${toggle('pauseHidden', 'Bei Tabwechsel pausieren')}
  ${toggle('confirmSell', 'Verkauf bestätigen')}
  ${heading('Vorgaben für neue Reisen')}
  ${choices(
    'mode',
    'Schwierigkeit',
    MODES.map((m) => m.name),
    '',
    true
  )}
  ${choices(
    'starter',
    'Startteam',
    STARTS.map((t) => t.name),
    '',
    true
  )}
  <p class="pref-note">Die Auswahl gilt für neue Reisen und den Schnellstart.</p>`;
}
function displayPage() {
  const canFull = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  return `${heading('Grafik')}
 ${choices('quality', 'Qualität', ['Sparsam', 'Normal', 'Hoch'], '', false)}
 ${range('grid', 'Hexraster', 'formation')}
 ${canFull ? toggle('full', 'Vollbild', '', document.fullscreenElement || document.webkitFullscreenElement) : ''}
 ${toggle('particles', 'Partikeleffekte', 'Warnfelder der Bosse bleiben sichtbar.')}
 ${toggle('reduce', 'Weniger Bewegung', 'Beruhigt Animationen und verkürzt Bossauftritte.')}
 ${heading('Auf dem Spielfeld')}
 ${toggle('colorblind', 'Teamfarben und Symbole', 'Blauer Kreis für dein Team, oranges Dreieck für Gegner.')}
 ${toggle('values', 'Lebenspunkte einblenden')}
 ${toggle('numbers', 'Schaden, Heilung und Schilde', 'Zeigt Zahlen bei jedem Treffer.')}
 ${toggle('castLabels', 'Namen von Fähigkeiten')}
 ${choices('hints', 'Hinweise mit der Maus', ['Aus', 'Sofort', 'Normal', 'Spät'], '', true)}`;
}
function audioPage() {
  return `${heading('Lautstärke')}
 ${toggle('mute', 'Stumm')}
 ${range('master', 'Gesamt', 'speaker')}
 ${range('music', 'Musik', 'music')}
 ${range('sfx', 'Kampfeffekte', 'bolt')}
 ${range('ui', 'Menütöne', 'gear')}
 ${toggle('menuMusic', 'Musik im Hauptmenü')}
 <div class="audio-demo"><button class="steel" data-act="test-audio" data-v="sfxTest">${I('play')}Kampfton</button><button class="steel" data-act="test-audio" data-v="uiTest">${I('play')}Menüton</button></div>
 <p class="pref-note" aria-live="polite" id="sound-hint">${o.mute || !o.master ? 'Der Ton ist ausgeschaltet.' : 'Mit den beiden Hörproben kannst du die Lautstärke vergleichen.'}</p>`;
}
function keysPage() {
  return `${heading('Tastenbelegung')}
  <p class="pref-note">Wähle eine Aktion und drücke die gewünschte Taste. Bereits belegte Tasten tauschen ihre Funktion.</p>
  <div class="key-list">${KEY_BINDINGS.map(({ action, label }) => `<button type="button" class="key-choice" data-act="rebind" data-v="${action}"><span>${label}</span><kbd>${shortcut(o.keys, action)}</kbd></button>`).join('')}</div>
  <p class="pref-note"><b>Fest belegt</b> · 1 bis 5 für Shopkäufe, Esc zum Schließen und Strg/⌘ + Z für Rückgängig.</p>
  ${action('reset-keys', 'Tasten zurücksetzen', 'undo', 'steel key-defaults')}`;
}
function savePage(s, view, battle, saved) {
  const wave = waveAt(s.wave),
    biome = BIOMES[wave.biome];
  const roster = active(s);
  const state = view.practice
    ? 'Eigene Reise'
    : view.parked
      ? 'Kampf pausiert'
      : s.phase === 'defeat'
        ? 'Reise beendet'
        : s.phase === 'victory'
          ? 'Kampagne geschafft'
          : s.phase === 'result'
            ? 'Ergebnis offen'
            : battle
              ? 'Im Kampf'
              : MODES[s.mode].name;
  const text = view.practice
    ? 'Im Probekampf bleibt dein Spielstand unverändert. Kehre zum Laden oder Speichern ins Hauptmenü zurück.'
    : view.parked
      ? 'Der Kampf bleibt in diesem Tab angehalten. Nach einem Neuladen und beim Export gilt der Stand vor dem Kampf.'
      : battle
        ? 'Kehre für einen Import ins Hauptmenü zurück.'
        : !view.hasRun
          ? 'Du hast noch keine Reise begonnen. Starte mit einem neuen Team oder lade eine Spielstandsdatei.'
          : saved
            ? 'Deine Reise wird in diesem Browser automatisch gesichert. Mit einer Datei kannst du sie auf ein anderes Gerät übertragen.'
            : 'Der Browser blockiert das Speichern. Exportiere deine Reise während der Vorbereitung als Datei.';
  return `${heading('Deine Reise')}
 ${
   view.hasRun
     ? `<div class="pref-trip" style="--picture:url(${url(biome.key)})">
 <div><small>${state}</small><b>Welle ${s.wave + 1} · ${biome.name}</b></div>
 <div>${(roster.length ? roster : s.roster).map((u) => img(u.id, u.star)).join('')}</div></div>`
     : ''
 }
 <p class="pref-note">${text}</p>
 ${battle ? '' : `<div class="pref-save-links">${action('files', view.hasRun ? 'Datei verwalten' : 'Datei laden', 'save')}${action('new', 'Neue Reise', 'map')}</div>`}
 ${heading('Rekorde')}
 <div class="records">${MODES.map((m, i) => `<div>${I('trophy')}<span>${m.name}</span><b>${journal.best[i]} ${journal.best[i] === 1 ? 'Sieg' : 'Siege'}</b></div>`).join('')}</div>
 <div class="pref-save-links">${action('help', 'Spielregeln', 'help')}${action('book', 'Monsterbuch', 'book')}</div>`;
}
export function config(view, s, saved, battle) {
  const tab = view.tab || 'game';
  const page =
    {
      game: gamePage,
      display: displayPage,
      audio: audioPage,
      keys: keysPage,
      save: () => savePage(s, view, battle, saved),
    }[tab] || gamePage;
  return `<div class="settings-grid">
  <nav class="settings-tabs" aria-label="Einstellungsbereiche">
   ${tabs.map(([id, icon, label]) => `<button class="settings-tab" data-act="settings-tab" data-v="${id}" aria-pressed="${id === tab}">${I(icon)}<span>${label}</span></button>`).join('')}
   <button class="settings-defaults" data-act="reset-options">${I('restart')}Standardwerte</button>
  </nav>
  <div class="prefs-area"><div class="prefs-page" tabindex="0" aria-label="${tabs.find((t) => t[0] === tab)[2]}">
   ${page()}
   <button class="settings-defaults" data-act="reset-options">${I('restart')}Standardwerte</button>
  </div><button class="scroll-settings" data-act="more-settings" aria-label="Weitere Einstellungen anzeigen" title="Weiter nach unten">${I('right')}</button></div>
 </div>${last(view.home)}`;
}
export function keyPrompt(binding) {
  const item = KEY_BINDINGS.find((k) => k.action === binding);
  return `<div class="key-request">${I('keys')}<h3>${item.label}</h3><span>Aktuell <kbd>${shortcut(o.keys, binding)}</kbd></span><p>Drücke die gewünschte Taste.</p>
 <input id="key-input" type="text" aria-label="Neue Taste" placeholder="Neue Taste" autocomplete="off" autocapitalize="off" spellcheck="false" autocorrect="off">
 <p role="alert" id="bad-key"></p>${action('back', 'Abbrechen', 'close')}</div>`;
}
export function resetPrompt(forKeys) {
  return `<p class="intro">${forKeys ? 'Damit gelten wieder die ursprünglichen Tastenkürzel.' : 'Ton, Anzeige, Spieloptionen und Tastenbelegung werden auf die Standardwerte zurückgesetzt.'} Deine Reise, das Monsterbuch und deine Rekorde bleiben erhalten.</p><div class="footer-actions">${action('back', 'Abbrechen', 'close')}<button class="gold" data-act="accept-reset" data-v="${forKeys ? 'keys' : 'all'}">${I('restart')}Zurücksetzen</button></div>`;
}
