import { $, url, clamp } from './media.js';
import { CREATURES as C, BIOMES, sprite } from './data.js';
import { options } from './storage.js';
import { phaseNames, PHASE_LIMITS } from './skills.js';
import { icon as I } from './icons.js';
const numerals = ['I', 'II', 'III'];
const epithets = [
  'Hüter des Smaragdforsts',
  'Herr der Glutklippen',
  'Wächter des Mondgartens',
  'Schrecken der Gezeitengrotte',
  'Herrin des Gewittergrats',
  'Titan der Kristallkluft',
];
const fmt = new Intl.NumberFormat('de-DE');
export function bossScene(b, wave, trial) {
  const root = $('boss-scene');
  root.replaceChildren();
  $('game').dataset.king = b?.boss ? 'yes' : 'no';
  if (!b?.boss) return;
  const u = b.boss;
  const c = C[u.id],
    tone = BIOMES[b.biome].color;
  root.style.setProperty('--aura', tone);
  const name = trial ? 'Probe' : 'Welle ' + (wave + 1);
  root.innerHTML = `<button class="boss-meter" data-act="unit" data-v="${u.uid}" aria-label="${c.name}, Werte und Phasen">
   <div class="boss-line"><span>${I('crown')}<strong>${c.name}</strong></span>
    <b id="boss-phase"></b><small>${name}</small>
   </div>
   <div class="boss-track"><i id="boss-lost"></i><i id="boss-health"></i><i id="boss-shield"></i>${PHASE_LIMITS.map((n) => `<em style="left:${n * 100}%"></em>`).join('')}<span id="boss-digits"></span></div>
   <div id="boss-cast" hidden><span>${I('spark')}<b></b></span></div>
 </button>
 ${
   options.reduce || !options.bossIntro || !b.intro
     ? ''
     : `<div id="arrival"><div class="banner">
   <div class="arrival-art"><i></i><img alt="" src="${url(sprite(u.id, u.star) + '_cast')}"></div>
   <div class="arrival-title"><p>${I('crown')} ${trial ? 'Probekampf' : 'Bosskampf'} · Welle ${wave + 1}</p>
   <strong>${c.name}</strong><span>${epithets[b.biome]}</span></div>
 </div></div>`
 }`;
  b.lastStage = undefined;
  b.fallen = false;
  b.heroTitle = phaseNames(u.id);
  b.meter = root.firstElementChild;
  b.digits = $('boss-digits');
  b.bar = $('boss-health');
  b.shield = $('boss-shield');
  b.lost = $('boss-lost');
  b.phaseLabel = $('boss-phase');
  b.warning = $('boss-cast');
  b.warningTitle = b.warning.querySelector('b');
  b.card = $('arrival');
  b.trail = 1;
  updateBoss(b);
}
export function updateIntro(b) {
  if (!b.card) return;
  const f = clamp(1 - b.intro / b.duration, 0, 1);
  b.card.style.opacity = Math.min(1, f * 7, (1 - f) * 6.8);
  b.card.style.setProperty('--fly', (1 - Math.min(1, f * 3.4)) ** 3);
  b.card.style.setProperty('--sweep', f);
  if (f === 1) {
    b.card.remove();
    b.card = null;
  }
}
export function updateBoss(b) {
  if (!b?.boss) return;
  const u = b.units.find((x) => x.uid === b.boss.uid);
  if (!u) return;
  const hp = u.hp / u.max,
    cur = u.phase - 1;
  const tell = b.events.findLast((e) => e.type === 'hazard' && b.t < e.t + e.duration && b.t < b.report.time);
  if (b.lastStage !== cur || (!u.hp && !b.fallen)) {
    b.lastStage = cur;
    b.fallen = !u.hp;
    b.meter.classList.toggle('slain', b.fallen);
    b.phaseLabel.textContent = u.hp ? 'Phase ' + numerals[cur] + ' · ' + b.heroTitle[cur] : 'Besiegt';
    if (!options.reduce && b.t)
      b.meter.animate([{ filter: 'brightness(1.7)' }, { filter: 'brightness(1)' }], { duration: 570 });
  }
  b.trail = Math.max(hp, b.trail - (b.t - (b.lastHpAt || 0)) * 0.000125);
  b.lastHpAt = b.t;
  b.lost.style.width = 100 * b.trail + '%';
  b.bar.style.width = 100 * hp + '%';
  b.shield.style.width = 100 * Math.min(1, u.shield / u.max) + '%';
  b.digits.textContent =
    fmt.format(u.hp) + ' / ' + fmt.format(u.max) + (u.shield ? '  +' + fmt.format(u.shield) : '');
  b.warning.hidden = !tell;
  if (tell) {
    b.warningTitle.textContent = tell.name;
    b.warning.style.setProperty('--charge', (100 * (b.t - tell.t)) / tell.duration + '%');
  }
}
