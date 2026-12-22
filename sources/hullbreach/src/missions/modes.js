import * as THREE from 'three';
import { CLASSES } from '../ship/classes.js';
import { Captain } from '../sim/ai.js';
import { ConvoyCaptain, setCaptain } from './captains.js';
import { Mission, openWay, ring, safe } from './engine.js';
import { FREIGHTERS, PUSH, SKILL, compose, flagship, manned, nameOf, worth, WORTH } from './forces.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

const CRUISE = .64;      // freighters save fuel; this also sets the length of a convoy mission

/** Own ships next to the player, by size. */
export const WINGMEN = { duel: [], squadron: ['destroyer', 'corvette'], fleet: ['cruiser', 'carrier', 'destroyer', 'corvette', 'corvette'] };
export const wingmen = (o) => WINGMEN[o.size || 'squadron'].filter((x) => !(x === 'carrier' && o.ship === 'carrier'));
export const ownFleet = (o) => [{ classId: o.ship, name: nameOf(0, 0), skill: .6, tag: 'fleet', mods: flagship(o) }, ...wingmen(o).map((classId, i) => ({ classId, name: nameOf(0, i + 1), skill: .6, tag: 'fleet' }))];
const pick = (o, duel, squadron, fleet) => ({ duel, squadron, fleet })[o.size || 'squadron'];
export const siteOf = (env, side) => env.sites?.find((s) => s.side === side) || { side, pos: V(side ? 620 : -620, side ? 160 : -160, side ? -2600 : 2600), quat: new THREE.Quaternion().setFromAxisAngle(UP, side ? Math.PI + .5 : .5) };
export const station = (id, env, side, name, more = {}) => { const s = siteOf(env, side < 0 ? -1 : side); return { classId: id, side: Math.max(0, side), name, pos: s.pos, quat: s.quat, skill: .6, tag: 'station', ...more }; };

/** What the station says when it calls for help. */
const DISTRESS = ['', 'Wir stehen unter Beschuss. Wir halten.', 'Ein Schildsegment ist ausgefallen. Haltet sie von uns fern.', 'Mehrere Sektoren ohne Druck. Lange geht das nicht mehr.'];
const distress = (who) => (m, n, x) => { if (n === 'distress' && x.ship.side === 0 && !m.result) m.say(who, DISTRESS[x.level] || DISTRESS[1]); };
const both = (...f) => (m, n, x) => { for (const g of f) g?.(m, n, x); };

/** Hold an own station against waves from changing directions until the relief arrives. */
export function defend(o, env, r, x = {}) {
  const name = x.name || 'Arkona', who = `Leitstand ${name}`, own = x.friends || ownFleet(o), T = x.power ?? worth(own), fort = !x.station || x.station === 'bastion', guns = fort ? Math.min(16, Math.max(3.5, T * .75)) * (x.guns ?? 1) : 0, home = station(x.station || 'bastion', env, 0, name, { skill: .7, ...(fort && { mods: manned('bastion', guns) }) }), foeAt = env.spawn.foe.pos, D = PUSH[o.difficulty], S = T + guns * .55;
  const count = x.waves || pick(o, 4, 5, 5), relief = x.relief || pick(o, 480, 540, 600), degs = [r.range(-20, 20), (r() < .5 ? -1 : 1) * r.range(80, 110)]; for (let i = 2; i < count; i++) degs.push(degs[i - 1] + (r() < .5 ? -1 : 1) * r.range(90, 150));
  const share = x.share || [.4, .48, .56, .63, .7], def = {
    title: x.title || 'Stationsverteidigung', voice: 'OPZ', seed: r.int(1, 1e6), skill: SKILL[o.difficulty],
    objectives: [{ id: 'hold', text: `Station ${name} halten`, keep: 'station' }, { id: 'relief', text: 'Bis zum Entsatz durchhalten', timer: 'relief' }, { id: 'waves', text: 'Angriffswellen abwehren', waves: true, optional: true }, { id: 'escort', text: 'Kein eigenes Schiff verlieren', keep: 'fleet', need: own.length, optional: true }],
    timers: { relief: { s: relief, label: 'Entsatz in' } },
    waves: {
      count, first: 12, gap: 32, patience: 120, max: pick(o, 2, 3, 5),
      make: (n, m) => ({ ids: compose(S * D * pick(o, 1.16, 1, .9) * (share[n] ?? share.at(-1)), r, { max: pick(o, 3, 4, 5) }), at: ring(home.pos, foeAt, degs[n], 3500, r.range(-250, 350)), toward: home.pos, order: (i) => (i % 2 === (n & 1) ? { raid: 'station' } : null), ...x.wave?.(n, m) }),
      onClear: (m, n) => { if (n < count) m.say('OPZ', ['Bild ist klar. Die Nächsten kommen bestimmt.', 'Keine Kontakte mehr. Schilde laden, solange Ruhe ist.', 'Das war die Welle. Position an der Station halten.'][n % 3]); },
    },
    triggers: [
      { when: 1.5, do: [{ say: [who, own.length > 1 ? 'Gut, dass ihr da seid. Bleibt in Reichweite unserer Geschütze, dann schießen wir zusammen.' : 'Gut, dass du da bist. Bleib in Reichweite unserer Geschütze, dann schießen wir zusammen.'] }] },
      { when: (m) => (m.timers.get('relief')?.left ?? 999) < 60, do: [{ say: ['Kreuzer Nordstern', `Nordstern an ${name}: Sprung in einer Minute. Haltet aus.`] }] },
      { when: { failed: 'hold' }, do: [{ lose: `Station ${name} ist verloren` }] },
      { when: { alive: 'friends' }, do: [{ lose: 'Der Verband ist geschlagen' }] },
      { when: { done: 'waves' }, wait: 2, do: [{ done: 'relief' }, { say: [who, `Keine weiteren Kontakte. ${name} steht. Danke.`] }, { win: `Alle Wellen abgewehrt, ${name} hält` }] },
      { when: { timer: 'relief' }, do: (m) => { m.arrive({ ids: ['cruiser', 'destroyer'], side: 0, names: ['Nordstern', 'Isar'], at: ring(home.pos, foeAt, 160, 2200, 300), toward: foeAt, eta: 2.2, who: 'Kreuzer Nordstern', line: 'Nordstern ist da. Wir übernehmen.', tag: 'relief' }); return [{ win: 'Der Entsatz ist eingetroffen' }]; } },
      ...(x.triggers || []),
    ],
    event: both(distress(who), (m, n, e) => { if (n === 'captured' && e.ship === m.all('station')[0] && e.to === 1) m.set('hold', 'failed'); }, x.event),
  };
  Object.assign(def, x.def); return { friends: own, foes: [], stations: [home], reserve: ['cruiser', 'destroyer', 'corvette', ...(S * D * share[Math.min(count, share.length) - 1] > 8 ? ['battleship'] : []), 'carrier'], def };
}

/** Destroy or capture an enemy station before its reinforcements arrive in strength. */
export function assault(o, env, r, x = {}) {
  const name = x.name || 'Ostrog', own = x.friends || ownFleet(o), id = x.station || 'bastion', target = station(id, env, 1, name, { skill: SKILL[o.difficulty] }), D = PUSH[o.difficulty], S = worth(own), at = env.spawn.friend.pos;
  // a lone small ship cannot crack a bastion by itself, so it leads a strike group
  if (!x.friends) for (const c of S < 6 ? ['destroyer', 'destroyer'] : S < 10 ? ['destroyer'] : []) own.push({ classId: c, name: nameOf(0, own.length), skill: .6, tag: 'fleet' });
  const T = x.power ?? worth(own), big = Math.max(...own.map((s) => WORTH[s.classId] || 0)); if (x.mods) target.mods = x.mods; else if (id === 'bastion') target.mods = manned(id, T * D * (x.fort ?? pick(o, .46, .52, .56)) * Math.max(.6, Math.min(1, big / 5)));   // light guns hardly scratch a bastion
  const guard = compose(T * D * (x.guard ?? .34), r, { max: pick(o, 2, 3, 5) }), face = V().copy(at).sub(target.pos).setY(0).normalize(), side = V().crossVectors(face, UP), foeQuat = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), face);
  const foes = guard.map((classId, i) => ({ classId, name: nameOf(1, i), skill: SKILL[o.difficulty], tag: 'guard', quat: foeQuat, pos: V().copy(target.pos).addScaledVector(face, 700).addScaledVector(side, (i % 2 ? 1 : -1) * (320 + Math.ceil(i / 2) * 420)).addScaledVector(UP, r.range(-120, 220)) }));
  const def = {
    title: x.title || 'Stationssturm', voice: 'OPZ', seed: r.int(1, 1e6), skill: SKILL[o.difficulty], foeNames: 0,
    objectives: [{ id: 'station', text: `Station ${name} ausschalten oder kapern`, kill: 'station' }, { id: 'guard', text: 'Geleitschiffe ausschalten', kill: 'guard', optional: true }, { id: 'counter', text: 'Gegenstoß abwehren', manual: true, hidden: true }, { id: 'loss', text: 'Höchstens ein eigenes Schiff verlieren', keep: 'fleet', need: Math.max(1, own.length - 1), optional: true }],
    timers: { help: { s: x.help || 150, label: 'Feindliche Verstärkung in' } },
    triggers: [
      { when: 1.5, do: [{ say: ['Kommodore Brandt', `Ziel ist die Station ${name}. Erst ein Schildsegment brechen, dann die Batterien dahinter. Nicht verzetteln.`] }] },
      { when: { timer: 'help' }, id: 'help', do: (m) => { m.arrive({ ids: compose(T * D * (x.first ?? .24), r, { max: 3 }), at: ring(target.pos, at, r.range(110, 150), 2600, 200), toward: at, tag: 'help' }); m.timer('help2', x.help2 || 170, 'Feindliche Verstärkung in'); } },
      { when: { timer: 'help2' }, do: (m) => { m.arrive({ ids: compose(T * D * (x.second ?? .3), r, { max: 3 }), at: ring(target.pos, at, -r.range(100, 150), 2800, 100), toward: at, tag: 'help' }); } },
      { when: { done: 'guard' }, do: [{ say: ['OPZ', `Das Geleit ist weg. ${name} steht allein.`] }] },
      { when: { hp: 'station', below: .6 }, do: [{ say: ['OPZ', `Bei ${name} brechen ganze Sektoren weg. Weiter auf dieselbe Stelle.`] }] },
      // whoever takes the station has to keep the field: what is left of the enemy comes back for it once
      { when: { done: 'station' }, wait: 1, do: (m) => {
        const got = m.taken = m.all('station')[0]?.side === 0; m.timers.clear(); m.set('counter', 'new'); m.say('Kommodore Brandt', got ? `${name} ist in unserer Hand. Sie werden sie zurückhaben wollen.` : `${name} ist erledigt. Das lassen sie nicht auf sich sitzen, bleibt zusammen.`);
        m.arrive({ ids: compose(T * D * (x.counter ?? .22), r, { max: 3 }), at: ring(target.pos, at, r.range(-60, 60), 3600, 150), toward: target.pos, eta: 16, tag: 'counter' });
      } },
      { when: (m) => m.objective('station').state === 'done' && m.tags.has('counter') && !m.alive('foes').length && !m.coming(1), wait: 1, do: (m) => { m.say('Kommodore Brandt', 'Keine Kontakte mehr. Saubere Arbeit.'); return [{ done: 'counter' }, { win: m.taken ? `${name} ist erobert` : `${name} ist zerstört` }]; } },
      { when: { alive: 'friends' }, do: [{ lose: 'Der Verband ist geschlagen' }] },
      ...(x.triggers || []),
    ],
    event: x.event,
  };
  Object.assign(def, x.def); return { friends: own, foes, stations: [target], reserve: ['cruiser', 'destroyer', 'corvette'], def };
}

/** Freighters cross the map to a jump point; raiders wait along the way. */
export function convoy(o, env, r, x = {}) {
  const own = x.friends || ownFleet(o), D = PUSH[o.difficulty], S = (x.power ?? worth(own)) + 1.2, n = x.freighters || pick(o, 3, 4, 4), need = x.need || Math.ceil(n / 2), dir = V().copy(env.spawn.friend.dir).setY(0).normalize().applyAxisAngle(UP, r.range(.1, .22) * (r() < .5 ? -1 : 1));
  const vmax = CLASSES.freighter.vmax, len = Math.min(13500, Math.max(8000, vmax * CRUISE * 290)), start = safe(env, V().copy(env.spawn.friend.pos).addScaledVector(dir, -2600)); openWay(env, start, dir, len);
  const goal = safe(env, V().copy(start).addScaledVector(dir, len)); dir.copy(goal).sub(start).normalize(); const side = V().crossVectors(dir, UP).normalize(), quat = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), dir), slot = (i) => V().addScaledVector(side, (i % 2 ? 1 : -1) * 210).addScaledVector(dir, -Math.floor(i / 2) * 520);
  const cargo = Array.from({ length: n }, (_, i) => { const at = V().copy(goal).addScaledVector(side, ((i % 4) - 1.5) * 330); return { classId: 'freighter', side: 0, name: FREIGHTERS[i], tag: 'cargo', skill: .4, pos: V().copy(start).add(slot(i)), quat, order: { convoy: at, group: 'cargo', pace: CRUISE } }; });
  const places = [V(0, 40, -900), V(620, 60, -350), V(-620, -40, -350), V(520, 0, 500), V(-520, 80, 500), V(0, 260, 700)]; own.forEach((s, i) => { const p = places[i % places.length]; s.pos = V().copy(start).addScaledVector(side, p.x).addScaledVector(UP, p.y).addScaledVector(dir, -p.z); s.quat = quat; if (i) s.order = { escort: 'cargo', n: i - 1 }; });
  const at = x.ambush || [.13, .37, .6, .8], share = x.share || [.34, .42, .47, .52], degs = at.map((_, i) => (i % 2 ? -1 : 1) * r.range(25, 70) * (i === 2 ? 2 : 1)), who = `Frachter ${FREIGHTERS[0]}`;
  const lead = (m) => { let best = null, bd = 1e9; for (const s of m.alive('cargo')) { const d = s.pos.distanceTo(goal); if (d < bd) { bd = d; best = s; } } return best; }, done = (m) => { const s = lead(m); return s ? 1 - s.pos.distanceTo(goal) / len : m.through ? 1 : 0; };
  const def = {
    title: x.title || 'Geleitzug', voice: 'OPZ', seed: r.int(1, 1e6), skill: SKILL[o.difficulty], progress: done,
    objectives: [{ id: 'through', text: `${need} Frachter zum Sprungpunkt bringen`, through: 'cargo', need }, { id: 'all', text: 'Keinen Frachter verlieren', keep: 'cargo', need: n, optional: true }],
    marks: [{ id: 'jump', label: 'Sprungpunkt', pos: goal }],
    waves: {
      count: at.length, max: 4, due: (m, k) => done(m) >= at[k], eta: 6,
      make: (k, m) => { const s = lead(m) || m.game.player; return { ids: compose(S * D * share[k], r, { max: pick(o, 3, 3, 5), allow: ['battleship', 'cruiser', 'lancer', 'destroyer', 'frigate', 'corvette'] }), at: ring(s.pos, goal, degs[k], 3300, r.range(-200, 300)), toward: s.pos, order: (i) => (i === (k & 1) ? { raid: 'cargo' } : null), ...x.wave?.(k, m) }; },
      onClear: (m, k) => { if (k < at.length && m.alive('cargo').length) m.say(who, ['Danke. Wir halten Kurs.', 'Alle Maschinen laufen noch. Weiter.', 'Kontakt verloren. Wir bleiben zusammen.'][k % 3]); },
    },
    start: (m) => { m.total = n; },
    // at the jump point a freighter needs a while to charge its drive
    tick: (m, dt) => { for (const s of m.alive('cargo')) { const k = m.world.captains.find((q) => q.ship === s); if (!k?.there) continue; if (s.charge === undefined) { s.charge = 16; if (!m.told) { m.told = true; m.say(who, 'Sprungpunkt erreicht. Der Antrieb lädt, gebt uns eine Viertelminute.'); } } else if (s.charge > 0 && (s.charge -= dt) <= 0) m.depart(s, 0, () => { m.through++; }); } },
    event: both((m, e, y) => { if (e === 'death' && m.all('cargo').includes(y.ship) && !m.result) m.say(m.alive('cargo')[0] ? `Frachter ${m.alive('cargo')[0].name}` : 'OPZ', `Wir haben die ${y.ship.name} verloren.`); }, x.event),
    triggers: [
      { when: 1.5, do: [{ say: [who, `${['', '', 'Zwei', 'Drei', 'Vier', 'Fünf'][n] || n} Frachter, voll beladen. Schneller als ${Math.round(vmax * CRUISE / 5) * 5} Meter pro Sekunde wird es nicht.`] }] },
      { when: { failed: 'through' }, do: [{ lose: 'Zu viele Frachter sind verloren' }] },
      { when: { alive: 'friends' }, do: [{ lose: 'Der Geleitschutz ist geschlagen' }] },
      { when: (m) => m.through >= need && !m.alive('cargo').length, do: (m) => { if (m.through === n) m.set('all', 'done'); m.say('Kommodore Brandt', m.through === n ? 'Alle Frachter sind durch. Gut gemacht.' : `${m.through} von ${n} Frachtern sind durch. Das reicht, mehr nicht.`); return [{ win: `${m.through} von ${n} Frachtern sind durch` }]; } },
      ...(x.triggers || []),
    ],
  };
  Object.assign(def, x.def); return { friends: [...own, ...cargo], foes: [], stations: [], reserve: ['destroyer', 'corvette', ...(S * D * share.at(-1) > 4.6 ? ['cruiser'] : [])], def };
}

/** Endless waves with a dockyard behind the fleet. */
export function survival(o, env, r) {
  const own = ownFleet(o), yard = station('dock', env, 0, 'Tessin'), D = PUSH[o.difficulty], S = worth(own), foeAt = env.spawn.foe.pos; let deg = r.range(-25, 25);
  const def = {
    title: 'Letzter Stand', voice: 'OPZ', seed: r.int(1, 1e6), skill: SKILL[o.difficulty], endless: true,
    objectives: [{ id: 'waves', text: 'Wellen überstehen', waves: true }, { id: 'yard', text: 'Werft Tessin halten', keep: 'station', optional: true }],
    waves: {
      count: Infinity, first: 12, gap: 42, patience: 130, max: 4,
      make: (n) => { if (n) deg += (r() < .5 ? -1 : 1) * r.range(60, 140); return { ids: compose((S * .22 + .75) * D * (1 + n * .3 + n * n * .02), r, { max: Math.min(6, 2 + Math.floor(n / 2) + pick(o, 0, 1, 2)) }), at: ring(yard.pos, foeAt, deg, 3700, r.range(-300, 400)), toward: own[0].pos || env.spawn.friend.pos, order: (i) => (n > 1 && i % 3 === 2 ? { raid: 'station' } : null) }; },
      onClear: (m, n) => {
        if (n % 3 === 0) { const id = compose(1 + n * .35, r, { max: 1, allow: ['cruiser', 'destroyer', 'corvette'] }); m.arrive({ ids: id, side: 0, at: ring(yard.pos, foeAt, 180, 900, 260), toward: foeAt, eta: 5, tag: 'fleet', line: 'Ersatz aus der Reserve: {l}.' }); }
        else m.say('Werft Tessin', ['Liegeplatz ist frei. Unter 25 Meter pro Sekunde nehmen die Kräne euch an.', 'Nutzt die Pause. Wir haben noch Munition.', 'Wir flicken, was geht. Kommt längsseits.'][n % 3]);
      },
    },
    triggers: [
      { when: 1.5, do: [{ say: ['Werft Tessin', 'Wir haben Ersatzteile und Munition. Zwischen den Wellen kommt ihr längsseits, langsamer als 25 Meter pro Sekunde.'] }] },
      { when: { failed: 'yard' }, do: [{ say: ['OPZ', 'Die Werft ist weg. Ab jetzt gibt es keinen Nachschub.'] }] },
      { when: { alive: 'friends' }, do: [{ lose: 'Der letzte Stand ist gefallen' }] },
    ],
    event: distress('Werft Tessin'), headline: (m) => (m.cleared === 1 ? 'Eine Welle überstanden' : `${m.cleared || 'Keine'} Wellen überstanden`),
  };
  return { friends: own, foes: [], stations: [yard], reserve: ['cruiser', 'destroyer', 'corvette', 'battleship', 'carrier'], def };
}

/** Meet a formation in open space; further groups follow. x.groups: [{ s | cleared, share, deg, dist, who, say, ids }] */
export function patrol(o, env, r, x = {}) {
  const own = x.friends || ownFleet(o), D = PUSH[o.difficulty], T = x.power ?? worth(own), at = env.spawn.friend.pos, foeAt = env.spawn.foe.pos, groups = x.groups || [];
  const foes = (x.foes || compose(T * D * (x.share ?? .8), r, { max: x.max || 4 })).map((e, i) => ({ ...(typeof e === 'string' ? { classId: e } : e), name: e.name || nameOf(1, i), skill: SKILL[o.difficulty], tag: e.tag || 'foe' }));
  const def = {
    title: x.title, voice: 'OPZ', seed: r.int(1, 1e6), skill: SKILL[o.difficulty],
    objectives: [{ id: 'foes', text: x.text || 'Alle Gegner ausschalten', manual: true }, ...(x.objectives || []), { id: 'loss', text: 'Kein eigenes Schiff verlieren', keep: 'fleet', need: own.length, optional: true }],
    triggers: [
      ...(x.open ? [{ when: 1.5, do: [{ say: x.open }] }] : []),
      ...groups.map((g, i) => ({ id: `group${i}`, when: g.s || ((m) => !m.alive('foes').length && !m.coming(1) && (!i || m.triggers.find((t) => t.id === `group${i - 1}`).fired)), do: (m) => { if (g.say) m.say(...g.say); m.sent = (m.sent || 0) + 1; m.arrive({ ids: g.ids || compose(T * D * g.share, r, { max: g.max || 3 }), at: ring(at, foeAt, g.deg ?? r.range(-80, 80), g.dist || 3600, r.range(-200, 300)), toward: at, tag: g.tag || 'foe', eta: 8, line: g.line }); } })),
      { when: (m) => (m.sent || 0) >= groups.length && !m.alive('foes').length && !m.coming(1), wait: 1.5, do: [{ done: 'foes' }, ...(x.close ? [{ say: x.close }] : []), { win: x.won || 'Das Feld gehört uns' }] },
      { when: { alive: 'friends' }, do: [{ lose: 'Der Verband ist geschlagen' }] },
      ...(x.triggers || []),
    ],
    event: x.event,
  };
  Object.assign(def, x.def); return { friends: own, foes, stations: x.stations || [], reserve: ['destroyer', 'corvette', 'frigate', ...(T * D > 9 ? ['cruiser'] : []), ...(x.reserve || [])], def };
}

/** Read the recorders of drifting wrecks while somebody waits nearby. m.goto() tells test captains where to go. */
export function search(o, env, r, x = {}) {
  const own = x.friends || ownFleet(o), D = PUSH[o.difficulty], T = x.power ?? worth(own), RANGE = 750, NEED = 14, c = env.spawn.friend.pos, foeAt = env.spawn.foe.pos, extra = [V(-900, 120, 300), V(1100, -160, -900), V(-300, 60, -2300)];
  const spots = [...(env.wrecks || []).map((w) => w.pos).filter((p) => p.distanceTo(c) < 6500), ...extra].slice(0, 3).map((p, i) => ({ id: `w${i}`, label: ['Kurier Meise', 'Kreuzer Rügen', 'Tender Amrum'][i], pos: V().copy(p), left: NEED, done: false }));
  const next = (m) => { let best = null, bd = 1e9; for (const s of spots) if (!s.done) { const d = s.pos.distanceTo(m.game.player.pos); if (d < bd) { bd = d; best = s; } } return best; };
  const def = {
    title: x.title, voice: 'OPZ', seed: r.int(1, 1e6), skill: SKILL[o.difficulty],
    objectives: [{ id: 'read', text: 'Schreiber der Wracks auslesen', manual: true }, { id: 'away', text: 'Gegner abschütteln oder ausschalten', manual: true, hidden: true }, { id: 'loss', text: 'Kein eigenes Schiff verlieren', keep: 'fleet', need: own.length, optional: true }],
    marks: spots,
    start: (m) => { m.goto = () => next(m)?.pos || null; const q = m.objective('read'); q.value = 0; q.max = spots.length; },
    tick: (m, dt) => {
      // without the player one of the others does the reading, as long as nobody shoots at it
      if (m.game.player.dead) {
        const s = m.alive('fleet')[0], k = s && m.world.captains.find((c) => c.ship === s), p = m.alive('foes').length ? null : next(m); if (k?.scan && k.scan !== p) setCaptain(m.world, s, new Captain(s)); else if (k && p && !k.scan) setCaptain(m.world, s, new ConvoyCaptain(s, { goal: p.pos, arrive: 480 })).scan = p;
      }
      let near = null; for (const s of spots) if (!s.done && m.alive('fleet').some((f) => f.pos.distanceTo(s.pos) < RANGE)) { near = s; break; }
      if (!near) { m.timers.delete('read'); return; }
      near.left -= dt; m.timers.set('read', { left: near.left, s: NEED, label: `Daten der ${near.label.split(' ')[1]}`, done: false }); if (near.left > 0) return;
      near.done = true; m.timers.delete('read'); m.unmark(near.id); const n = ++m.objective('read').value; m.say('Erster Offizier Okoro', (x.found || [])[n - 1] || 'Daten vollständig.'); if (n >= spots.length) m.set('read', 'done');
    },
    triggers: [
      ...(x.open ? [{ when: 1.5, do: [{ say: x.open }] }] : []),
      ...(x.share || [.45, .62, .7]).map((share, i) => ({ when: (m) => (i ? m.sent >= i && m.objective('read').value >= i && (m.time - m.sentAt > 75 || (!m.alive('foes').length && !m.coming(1))) : m.time > 35 || m.objective('read').value > 0), wait: i ? 4 : 0, do: (m) => { m.sent = i + 1; m.sentAt = m.time; m.arrive({ ids: compose(T * D * share, r, { max: 3 }), at: ring(m.game.player.pos, foeAt, r.range(-150, 150), 3300, r.range(-150, 250)), toward: m.game.player.pos, eta: 8 }); } })),
      { when: { done: 'read' }, do: [{ show: 'away' }] },
      { when: (m) => m.objective('read').state === 'done' && m.sent >= 3 && !m.alive('foes').length && !m.coming(1), wait: 1.5, do: [{ done: 'away' }, { win: 'Die Aufzeichnungen sind gesichert' }] },
      { when: { alive: 'friends' }, do: [{ lose: 'Der Verband ist geschlagen' }] },
    ],
  };
  Object.assign(def, x.def); return { friends: own, foes: [], stations: [], reserve: ['destroyer', 'corvette', 'frigate', 'cruiser'], def };
}

/** Transports leave a habitat one after the other and run for a jump point while raiders go for both. */
export function evacuate(o, env, r, x = {}) {
  const n = x.transports || 4, need = Math.ceil(n / 2), name = x.name, own = x.friends || ownFleet(o), home = siteOf(env, 0).pos, foeAt = env.spawn.foe.pos, goal = safe(env, ring(home, foeAt, r() < .5 ? 118 : -118, x.far || 5200, 150)), names = FREIGHTERS.slice(0, n), gap = x.gap || 62, who = `Leitstand ${name}`;
  const dir = V().copy(goal).sub(home).setY(0).normalize(), quat = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), dir), side = V().crossVectors(dir, UP);
  const cargo = names.map((k, i) => ({ classId: 'freighter', side: 0, name: k, tag: 'cargo', skill: .4, quat, pos: V().copy(home).addScaledVector(dir, 420 + (i % 2) * 260).addScaledVector(side, (i % 2 ? 1 : -1) * (260 + i * 60)).addScaledVector(UP, 240 - i * 60), order: { convoy: V().copy(goal).addScaledVector(side, (i - 1.5) * 300), pace: .9 } }));
  own.forEach((s, i) => { s.pos = V().copy(home).addScaledVector(dir, 700 + (i % 3) * 240).addScaledVector(side, (i % 2 ? 1 : -1) * (i ? 300 + i * 210 : 60)).addScaledVector(UP, 120 + (i % 3) * 90); s.quat = quat; });
  const base = defend(o, env, r, {
    ...x, friends: own, station: 'habitat', share: x.share || [.42, .5, .58, .64], waves: 4, wave: (k) => ({ order: (i) => (i % 2 === 0 ? { raid: k % 2 ? 'station' : 'cargo' } : null) }),
    def: {
      objectives: [{ id: 'through', text: `${need} Transporter zum Sprungpunkt bringen`, through: 'cargo', need }, { id: 'hold', text: `Habitat ${name} halten`, keep: 'station', optional: true }, { id: 'all', text: 'Alle Transporter durchbringen', keep: 'cargo', need: n, optional: true }],
      marks: [{ id: 'jump', label: 'Sprungpunkt', pos: goal }], timers: {},
      start: (m) => { m.total = n; m.gone = 0; for (const c of m.world.captains) if (m.all('cargo').includes(c.ship)) c.wait = true; m.timer('go', 14, 'Nächster Start in'); },
      tick: (m, dt) => {
        if (m.gone < n && m.timers.get('go')?.done) { const s = m.all('cargo')[m.gone++], c = m.world.captains.find((k) => k.ship === s); if (c && !s.dead) { c.wait = false; m.say(`Transporter ${s.name}`, ['Leinen los. Vierhundert Leute an Bord.', 'Wir legen ab. Haltet uns den Rücken frei.', 'Drittes Schiff unterwegs.', 'Letzter Transport. Hinter uns ist niemand mehr.'][m.gone - 1] || 'Wir legen ab.'); } if (m.gone < n) m.timer('go', gap, 'Nächster Start in'); else m.timers.delete('go'); }
        for (const s of m.alive('cargo')) { const k = m.world.captains.find((q) => q.ship === s); if (!k?.there) continue; if (s.charge === undefined) s.charge = 8; else if (s.charge > 0 && (s.charge -= dt) <= 0) m.depart(s, 0, () => { m.through++; }); }
      },
      triggers: [
        { when: 1.5, do: [{ say: [who, `${n} Transporter, einer nach dem anderen. Die Leute sind noch auf dem Weg zu den Schleusen.`] }] },
        { when: { failed: 'through' }, do: [{ lose: 'Zu viele Transporter sind verloren' }] },
        { when: { failed: 'hold' }, do: [{ say: ['OPZ', `${name} ist zerstört. Die restlichen Transporter durchbringen.`] }] },
        { when: { alive: 'friends' }, do: [{ lose: 'Der Verband ist geschlagen' }] },
        { when: (m) => m.through >= need && !m.alive('cargo').length, do: (m) => { if (m.through === n) m.set('all', 'done'); return [{ win: `${m.through} von ${n} Transportern sind in Sicherheit` }]; } },
      ],
    },
  });
  base.friends = [...own, ...cargo]; base.arrival = 'none'; return base;   // everybody is there already
}

export const SCRIPTS = { defend, assault, convoy, survival };
/** A plan as battle.js returns it, with the mission in charge of the rules. */
export function planOf(p) { const mission = new Mission(p.def); return { friends: p.friends, foes: p.foes, stations: p.stations, reserve: [...new Set(p.reserve)], arrival: p.arrival, mission, rules: mission }; }
