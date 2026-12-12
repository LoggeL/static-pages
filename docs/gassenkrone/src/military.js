'use strict';
const unitFace = (i, era = s.era) => `<span class="face unit-face">${pic('u' + era + i)}</span>`;
const miniFacts = (t) =>
  `<span class="unit-facts"><span data-tip="Leben">${icon('heart', 14)} ${t.hp}</span><span data-tip="Schaden">${icon('swords', 14)} ${t.dmg}</span><span data-tip="Mut">${icon('zap', 14)} ${t.cost}</span></span>`;
const roleOf = ['Nahkampf', 'Fernkampf', 'Schwere Truppe'];
function armyRoster() {
  return (
    section('Dein Aufgebot', sum(s.army) + ' / ' + armyMax() + ' Plätze') +
    `<div class="recruits">${soldiers
      .map((m, i) => {
        const locked = s.lv.barracks < m.need;
        return `<article>${cmd('unit:' + i, unitFace(i) + `<span>${m.name} · ${s.army[i]}</span>`, 'roster-portrait', '3D-Modell ansehen · ' + m.name)}
  ${miniFacts(troopStats(i))}${locked ? `<small>Ab Stufe ${m.need}</small>` : bundle(m.price, true)}
  ${priceButton('hire:' + i, 'Ausbilden', m.price, sum(s.army) >= armyMax() || locked)}</article>`;
      })
      .join('')}</div>` +
    line(
      btn('unit:0', icon('rotate-ccw', 16) + ' Einheiten in 3D') +
        btn('open:war', pic('swords') + ' Zur Schlacht', 'blood'),
    )
  );
}
let inspectEra = 0,
  inspectType = 0,
  inspectSpin = 0.58,
  inspectMove = 'stand',
  activeMini = null;
function selectUnit(action, k) {
  if (action === 'unit') {
    inspectEra = s.era;
    inspectType = +k;
    inspectMove = 'stand';
    inspectSpin = 0.53;
    openPanel('units');
  }
  if (action === 'eraView') inspectEra = +k;
  if (action === 'typeView') inspectType = +k;
  if (action === 'pose') inspectMove = k;
}
function unitPanel() {
  const era = inspectEra,
    i = inspectType,
    t = troopStats(i, era),
    m = soldiers[i];
  return [
    'Heerschau',
    'helm',
    `<div class="era-picks">${eras.map((e, j) => cmd('eraView:' + j, e.name, era === j ? 'chosen' : '')).join('')}</div>
  <div class="exhibit"><div class="diorama"><div class="mini-model" tabindex="0" role="img" aria-label="Drehbare Figur. Ziehen oder Pfeiltasten zum Drehen."></div>
  <div class="rotate-hint">${icon('rotate-ccw', 15)} Zum Drehen ziehen</div></div>
  <div class="unit-profile"><div class="kicker">${era === s.era ? 'Dein Heer' : 'Vorschau'} · ${eras[era].name}</div>
  <h2>${unitName(i, era)}</h2><p>${roleOf[i]}</p>
  ${[
    ['Leben', t.hp],
    ['Schaden', t.dmg],
    ['Angriff alle', String(t.delay).replace('.', ',') + ' s'],
    ['Mut', t.cost],
  ]
    .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`)
    .join('')}
  <small>${['Hält den Gegner auf und schafft Platz für die zweite Reihe.', 'Greift aus der zweiten Reihe an. Schütze sie mit Nahkämpfern.', 'Erleidet 28 % weniger Fernschaden und verursacht 42 % mehr Schaden am Tor.'][i]}</small>
  </div></div>
  <div class="pose-picks">${[
    ['stand', 'Stand'],
    ['walk', 'Marsch'],
    ['strike', 'Angriff'],
  ]
    .map(([key, title]) => cmd('pose:' + key, title, inspectMove === key ? 'chosen' : ''))
    .join('')}</div>
  <div class="troop-picks">${soldiers.map((m, j) => cmd('typeView:' + j, unitFace(j, era) + '<span>' + unitName(j, era) + '</span>', j === i ? 'chosen' : '')).join('')}</div>` +
      (era === s.era
        ? line(btn('house:barracks', 'Zur Ausbildung') + primary('open:war', 'Zur Schlacht'))
        : note(
            'Vorschau mit deinen heutigen Boni. Deine Truppen wechseln beim Aufstieg gemeinsam die Epoche.',
          )),
    'wide inspector',
    'house:barracks',
  ];
}
function stopMinis() {
  if (!activeMini) return;
  cancelAnimationFrame(activeMini.req);
  activeMini.stage?.stop();
  activeMini = null;
}
function mountMinis() {
  stopMinis();
  const box = $('.mini-model');
  if (!box) return;
  const stage = Miniatures.display(inspectEra, inspectType, 0, 640, false);
  let fallback;
  if (stage) box.append(stage.canvas);
  else {
    box.innerHTML = '<div class="unit-fallback"></div>';
    fallback = box.firstChild;
    fallback.style.backgroundImage = 'var(--sheet' + inspectEra + ')';
    $('.rotate-hint').textContent = 'Modellansicht ohne WebGL';
  }
  let down = false,
    start = 0,
    last = 0;
  const loop = (t) => {
    if (!activeMini) return;
    if (!document.hidden && t - last >= 32) {
      const time = t / 1000;
      last = t;
      const walk = inspectMove === 'walk',
        hit = inspectMove === 'strike' ? Math.max(0, 0.41 - (time % 1.12)) : 0;
      if (stage)
        stage.render(
          inspectSpin + (s.motion && !down ? 0.178 * sinInspect(time) : 0),
          s.motion || walk || hit ? time : 0,
          walk,
          time * 7,
          hit,
        );
      else {
        const index = hit
          ? 5 + Math.min(2, Math.floor((0.41 - hit) * 7))
          : walk
            ? Math.floor(time * 6) % 5
            : 0;
        fallback.style.backgroundPosition = (index * 100) / 7 + '% ' + (inspectType * 100) / 6 + '%';
      }
    }
    activeMini.req = requestAnimationFrame(loop);
  };
  activeMini = { stage, req: requestAnimationFrame(loop) };
  box.onpointerdown = (e) => {
    down = true;
    box.setPointerCapture(e.pointerId);
    start = e.clientX;
  };
  box.onpointermove = (e) => {
    if (down) {
      inspectSpin += (e.clientX - start) * 0.017;
      start = e.clientX;
    }
  };
  box.onlostpointercapture = box.onpointerup = () => {
    down = false;
  };
  box.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      inspectSpin += e.key === 'ArrowRight' ? 0.2 : -0.2;
    }
  };
}
const sinInspect = (t) => Math.sin(t * 0.85);
function warPanel(i) {
  const place = places[i],
    own = s.owned.includes(i),
    need = place.req.filter((id) => !s.owned.includes(id)),
    diff = difficulty(i);
  const teams = [s.era, place.era]
    .map((era, j) => {
      const ownSquad = !j;
      return `<div class="scout"><div class="kicker">${ownSquad ? 'Dein Heer' : esc(place.foe)}</div><h2>${eras[era].name}</h2>
  <div class="lineup">${soldiers.map((m, k) => `<span data-tip="${unitName(k, era)}">${unitFace(k, era)}<small>${ownSquad ? '× ' + s.army[k] : garrisons[i].ranks.includes(k) ? '✓' : '·'}</small></span>`).join('')}</div>
  <div class="gate-health">${icon('castle', 16)} Tor · ${fmt(ownSquad ? gateHealth() : Math.round(garrisons[i].gate * eraPower[era]))} LP</div></div>`;
    })
    .join('');
  const player = 'Gebiet ' + (i + 1) + ' von 7';
  return [
    place.name,
    own ? 'crest' : 'swords',
    `<div class="matchup">${teams}<span class="duel-mark">${pic('swords')}</span></div>
 <div class="outlook ${diff.tone}"><strong>${own ? 'Übungsschlacht' : diff.label}</strong><span>${player}</span></div>` +
      note(diff.hint) +
      `<div class="tribute"><div>${section(own ? 'Dein Ertrag' : 'Ertrag danach', 'pro Stunde')}${bundle(place.bonus)}</div>
 <div>${section('Siegprämie')}${bundle(spoils(i))}</div></div>` +
      (need.length
        ? note(
            'Der Weg führt über ' +
              need.map(namePlace).join(' und ') +
              '. Erobere zuerst ' +
              (need.length === 1 ? 'dieses Gebiet.' : 'beide Gebiete.'),
          ) + line(btn('open:world', 'Weltkarte') + primary('place:' + need[0], 'Zu ' + namePlace(need[0])))
        : note(
            'Zerstöre das gegnerische Tor in 2:30 Minuten. Die Uhr startet mit deiner ersten Einheit. Du verlierst keine Truppen.',
          ) +
          line(
            btn('open:world', 'Weltkarte') +
              btn('house:barracks', 'Heer') +
              btn('start:' + i, pic('swords') + 'Schlacht starten', 'blood'),
          )),
    'wide challenge',
  ];
}
