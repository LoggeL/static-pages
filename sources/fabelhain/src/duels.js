import { BIOMES, BOSS_IDS, CREATURES } from './data.js';
import { PATTERNS } from './skills.js';
import { icon } from './icons.js';
import { img, url } from './media.js';

export function duelPicker() {
  const cards = BOSS_IDS.map((id, i) => {
    const region = BIOMES[i];
    const boss = CREATURES[id];
    const wave = (i + 1) * 5;
    const threat = PATTERNS[id].name;
    return `<button type="button" class="duel-card" data-act="boss-trial" data-v="${wave - 1}"
      style="--arena:url(${url(region.key)});--tint:${region.color}"
      aria-label="Probekampf gegen ${boss.name}, Welle ${wave}, ${region.name}. ${threat}">
      <span class="duel-location"><span>${icon('crown')}<span class="duel-wave">Welle</span> ${wave}</span>${region.name}</span>
      <span class="duel-portrait">${img(id)}</span>
      <span class="duel-label">
        <strong>${boss.name}</strong>
        <span class="duel-skill">${icon('t' + boss.element)}${threat}</span>
      </span>
      <span class="duel-play">${icon('play')}</span>
    </button>`;
  });
  return `<p class="intro duel-explainer"><span>Teste die Bosse mit einem festen Team.</span> <span>Dein Spielstand bleibt unverändert.</span></p>
    <div class="duel-grid">${cards.join('')}</div>`;
}
