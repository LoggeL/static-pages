import { CREATURES, FIELD, HALF, WIDTH } from './data.js';
import { inspectFighter } from './combat.js';
import { BAG_LIMIT, GEAR_SLOTS, ITEMS, bonusText, equip, gearStats, recipe } from './gear.js';
import { icon as I } from './icons.js';
import { url, img } from './media.js';
import { money, stars, artStyle, tags } from './ui.js';

export function gearImg(id, cls = '') {
  return `<img draggable="false" class="fg-art ${cls}" src="${url('g' + id)}" alt="${ITEMS[id].name}">`;
}

function button(action, v, html, cls, props = '') {
  return `<button type="button" class="${cls}" data-act="gear-${action}"${v != null ? ' data-v="' + v + '"' : ''} ${props}>${html}</button>`;
}

const labelFor = (item) => item.name + ' · ' + item.desc;
const title = (text) => `aria-label="${text}" title="${text}"`;
const strip = (ids) => ids.map((id) => gearImg(id)).join(I('plus'));
const press = (value) => ' aria-pressed="' + Boolean(value) + '"';

function roster(units, selected) {
  function group(name, members) {
    if (!members.length) return '';
    const cells = members.map((u) => {
      const c = CREATURES[u.id],
        n = u.gear?.length || 0;
      const location =
        u.pos < FIELD
          ? `Eigene Reihe ${Math.floor((u.pos - HALF) / WIDTH) + 1}, Spalte ${(u.pos % WIDTH) + 1}`
          : `Bankplatz ${u.pos - FIELD + 1}`;
      const label = `${c.name}, ${u.star} ${u.star === 1 ? 'Stern' : 'Sterne'}, ${location}, ${n} von ${GEAR_SLOTS} Plätzen belegt`;
      const pips = n ? `<span class="fg-dots">${'<i></i>'.repeat(n)}</span>` : '';
      return button(
        'target',
        u.uid,
        img(u.id, u.star) + stars(u.star) + pips,
        'fg-mon',
        title(label) + press(selected.uid === u.uid) + ` style="${artStyle(c)}"`
      );
    });
    return `<div class="fg-group"><b>${name}</b><div>${cells.join('')}</div></div>`;
  }
  return `<div class="fg-heroes" role="group" aria-label="Monster wählen">
     ${group(
       'Feld',
       units.filter((u) => u.pos < FIELD)
     )}
     ${group(
       'Bank',
       units.filter((u) => u.pos >= FIELD).sort((a, b) => a.pos - b.pos)
     )}
  </div>`;
}

function readout(s, u, slot, picked) {
  const now = inspectFighter(s, u);
  let next = now;
  if (picked) {
    // Apply the real swap / crafting rules to an isolated copy for the preview.
    const copy = { ...u, gear: [...(u.gear || [])] };
    if (equip({ phase: s.phase, roster: [copy], bag: [picked.id] }, u.uid, 0, slot))
      next = inspectFighter(s, copy);
  }
  const labels = [];
  function show(key, icon, name) {
    const from = now[key],
      to = next[key];
    const delta = from === to ? '' : `<b class="${to < from ? 'fg-loss' : ''}">→ ${to}</b>`;
    const description = name + ' ' + from + (delta ? ' auf ' + to : '');
    labels.push(description);
    return `<span title="${description}">${I(icon)}${from}${delta}</span>`;
  }
  const values =
    show('max', 'heart', 'LP') + show('shield', 'shield', 'Startschild') + show('atk', 'attack', 'Angriff');
  const label = `Alle Werte von ${CREATURES[u.id].name} · ${labels.join(' · ')}`;
  return `<button type="button" class="fg-readout" data-act="unit" data-v="${u.uid}" ${title(label)}>
    ${values}${I('info')}
  </button>`;
}

function equipment(s, u, slot, picked) {
  const c = CREATURES[u.id],
    gear = u.gear || [];
  const slots = Array.from({ length: GEAR_SLOTS }, (_, i) => {
    const item = ITEMS[gear[i]];
    if (!item) {
      return button(
        'equip',
        i,
        I('plus'),
        'fg-socket fg-empty',
        picked ? title(picked.name + ' ausrüsten') : 'disabled aria-label="Freier Platz"'
      );
    }
    const selected = slot === i;
    return button(
      'slot',
      selected ? -1 : i,
      gearImg(item.id),
      'fg-socket' + (item.parts ? ' fg-crafted' : ''),
      title(labelFor(item)) + press(selected)
    );
  }).join('');
  return `<section class="fg-wearer" style="${artStyle(c)}">
    <div class="fg-portrait">${img(u.id, u.star)}
      <div><h3>${c.name} ${stars(u.star)}</h3>${tags(c)}</div>
    </div>
    <div class="fg-equipped" role="group" aria-label="Ausrüstung von ${c.name}">${slots}</div>
    ${readout(s, u, slot, picked)}
    ${gear.length ? '<p class="fg-bonuses">' + bonusText(gearStats(u)) + '</p>' : ''}
  </section>`;
}

function bag(s, pick, buying) {
  const list = s.bag || [],
    full = list.length >= BAG_LIMIT;
  const disabled = !buying || full || s.gearBought || s.gold < 4;
  const reason = full ? 'Tasche voll' : s.gearBought ? 'Schon gekauft' : '';
  const label = reason || 'Zufälliges Bauteil für 4 Gold kaufen';
  const buy = button(
    'buy',
    null,
    reason ? I('check') + reason : I('plus') + 'Bauteil ' + money(4),
    'steel fg-buy',
    title(label) + (disabled ? ' disabled' : '')
  );
  const slots = list
    .map((id, i) => {
      const item = ITEMS[id];
      return button(
        'pick',
        pick === i ? -1 : i,
        gearImg(id),
        'fg-socket' + (item.parts ? ' fg-crafted' : ''),
        title(labelFor(item)) + press(pick === i)
      );
    })
    .join('');
  return `<section class="fg-bag">
    <div class="fg-bag-head"><h3>${I('bag')}Tasche</h3>${money(s.gold)}${buy}</div>
    ${
      list.length
        ? `<div class="fg-bag-list" role="group" aria-label="Gegenstand wählen">${slots}</div>`
        : '<p class="fg-none">Die Tasche ist leer. Lege einen Gegenstand ab oder kaufe ein Bauteil.</p>'
    }
    <p class="fg-limit">${
      s.gearBought
        ? 'Nach dem Kampf gibt es ein neues Bauteil zu kaufen.'
        : full
          ? 'Rüste ein Monster aus, um Platz zu schaffen.'
          : s.gold < 4
            ? 'Du brauchst noch ' + (4 - s.gold) + ' Gold für ein zufälliges Bauteil.'
            : 'Ein zufälliges Bauteil pro Vorbereitung.'
    }</p>
  </section>`;
}

function itemSummary(item, pre = '') {
  return `<div class="fg-summary">
    ${gearImg(item.id)}
    <div>${pre ? '<small>' + pre + '</small>' : ''}<b>${item.name}</b>
    <span>${item.desc}</span></div>
  </div>`;
}

function detail(u, slot, item, equipped, pick) {
  if (!item && !equipped) {
    return `<p class="fg-intro">Wähle ein Monster und dann einen Gegenstand in der Tasche. Tippe auf einen belegten Platz, um den Gegenstand abzulegen.</p>`;
  }
  const combineInto = item && equipped && ITEMS[recipe(item.id, equipped.id)];
  const full = u.gear?.length === GEAR_SLOTS;
  let focus = item || equipped,
    caption = '',
    actions = '',
    hint = '';
  if (equipped) {
    actions += button('unequip', slot, 'Ablegen', 'steel', title(equipped.name + ' ablegen'));
    if (item && combineInto) {
      focus = combineInto;
      caption = item.name + ' + ' + equipped.name;
      actions += button('equip', slot, I('spark') + 'Kombinieren', 'gold');
    } else if (item && item.id !== equipped.id) {
      caption = 'Ersetzt ' + equipped.name;
      actions += button('equip', slot, I('swap') + 'Tauschen', 'gold');
    } else {
      caption = 'Angelegt';
      if (equipped.parts) hint = 'Zum Zerlegen zuerst ablegen.';
    }
  } else {
    if (item.parts) {
      caption = item.parts.map((id) => ITEMS[id].name).join(' + ');
      actions += button('dismantle', pick, 'Zerlegen', 'steel', title('Beide Bauteile zurück in die Tasche'));
    }
    if (full) hint = 'Alle Plätze belegt. Wähle einen Gegenstand am Monster.';
    else actions += button('equip', -1, 'Ausrüsten', 'gold');
  }
  return `<div class="fg-detail">
    ${itemSummary(focus, caption)}
    ${actions ? '<div class="fg-actions">' + actions + '</div>' : ''}
    ${hint ? '<p class="fg-explain">' + hint + '</p>' : ''}
  </div>`;
}

function combinations(s, u, pick) {
  const first = s.bag[pick],
    options = new Map();
  function add(id, i, worn) {
    if (options.has(id)) return;
    const made = ITEMS[recipe(first, id)];
    if (!made) return;
    const label = `${ITEMS[first].name} mit ${ITEMS[id].name} zu ${made.name} kombinieren${worn ? ' und direkt ausrüsten' : ''} · ${made.desc}`;
    const html = `<span class="fg-source">${strip([first, id])}${I('right')}${gearImg(made.id)}</span>
      <span class="fg-effect"><b>${made.name}</b><span>${made.desc.split(' · ').join('<br>')}</span></span>
      <span class="fg-do">${I('spark')} ${worn ? 'Am Monster kombinieren' : 'Kombinieren'}</span>`;
    options.set(id, button(worn ? 'equip' : 'combine', i, html, 'fg-match', title(label)));
  }
  s.bag.forEach((id, i) => {
    if (i !== pick) add(id, i, false);
  });
  u.gear?.forEach((id, i) => add(id, i, true));
  if (!options.size) return `<p class="fg-intro">Für eine Kombination brauchst du ein zweites Bauteil.</p>`;
  return `<div class="fg-combos">
    <h4 class="eyebrow">${ITEMS[first].name} kombinieren</h4>
    <div class="fg-matches" data-count="${options.size}">${[...options.values()].join('')}</div>
  </div>`;
}

function guide() {
  const entries = ITEMS.filter((item) => item.parts).map((item) => {
    const pair = item.parts.map((id) => ITEMS[id].name).join(' + ');
    return `<div class="fg-formula" title="${pair}">
      <div class="fg-source">${strip(item.parts)}${I('right')}</div>
      ${itemSummary(item, pair)}
    </div>`;
  });
  return `<details class="fg-manual">
    <summary>${I('book')} Alle ${entries.length} Rezepte ${I('down')}</summary>
    <p>Wähle ein Bauteil in der Tasche. Die Schmiede zeigt dir, was du damit herstellen kannst. Wählst du als zweites Bauteil eines am Monster, bleibt das Ergebnis dort angelegt. In der Tasche kannst du jeden geschmiedeten Gegenstand kostenlos zerlegen.</p>
    <div class="fg-formulas">${entries.join('')}</div>
    <p>Der Startschild richtet sich nach den maximalen LP. Fähigkeitsstärke erhöht Schaden, Heilung und Schilde von Fähigkeiten. Lebensraub heilt um einen Teil des verursachten Schadens.</p>
  </details>`;
}

export function forge(view, s) {
  const u = s.roster.find((x) => x.uid === view.uid) || s.roster[0];
  if (!u) return '<p class="fg-intro">Nimm zuerst ein Monster in dein Team auf.</p>';
  const list = s.bag || [],
    slot = view.slot ?? -1,
    pick = view.pick ?? -1;
  const equipped = ITEMS[u.gear?.[slot]],
    chosen = ITEMS[list[pick]];
  return `${roster(s.roster, u)}
   <div class="fg-columns">${equipment(s, u, slot, chosen)}${bag(s, pick, s.phase === 'prep')}</div>
   ${detail(u, slot, chosen, equipped, pick)}
   ${chosen && !chosen.parts && !equipped ? combinations(s, u, pick) : ''}
   ${guide()}`;
}
