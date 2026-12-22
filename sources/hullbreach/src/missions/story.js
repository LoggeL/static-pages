import { PUSH, compose, manned, nameOf } from './forces.js';
import { assault, convoy, defend, evacuate, patrol, search, station } from './modes.js';

/**
 * The campaign: a border war over the jump gate at the Ereignishorizont. Eight missions, the last one depends on what happened at the gate.
 * { id, name, place, map, at: [x, y] on the star chart (0..100), size, plan: fighting value the mission expects, reward,
 *   brief(state) => sentences, make(o, env, r, x) => { friends, foes, stations, reserve, def }, after(state, m, won) sets flags, log: [won, lost] }
 * x = { friends, power } is handed on to the scripts in modes.js. Flags live in state.flags and change later missions.
 */
const BRANDT = 'Kommodore Brandt', OKORO = 'Erster Offizier Okoro', WOLKOW = 'Kapitän Wolkow', F = (s) => s.flags;

export const STORY = [
  {
    id: 'posten', name: 'Funkstille', place: 'Thalassa', map: 'orbit', at: [12, 62], size: 'duel', plan: 2, reward: 8,
    brief: () => ['Vor vier Tagen hat das Direktorat den Vertrag über das Sprungtor gekündigt. Seitdem antwortet der Horchposten über Thalassa nicht mehr.', 'Du führst die Korvette Aldebaran, die Elbe fliegt mit dir. Mehr Schiffe hat Kommodore Brandt nicht frei.', 'Stell fest, wer im Orbit steht, und räum ihn. Die Aufklärung rechnet mit einer Patrouille und einer zweiten dahinter.'],
    make: (o, env, r, x) => patrol(o, env, r, { ...x, title: 'Funkstille', text: 'Patrouillen im Orbit ausschalten', share: .5, max: 1, groups: [{ share: .55, max: 2, deg: r.range(-70, 70), dist: 4200, say: [OKORO, 'Die haben noch einen Notruf abgesetzt. Da kommt gleich jemand.'] }, { share: .72, max: 2, deg: r.range(110, 200), dist: 4200, say: [OKORO, 'Noch eine Gruppe, diesmal hinter uns. Dann haben wir ihre ganze Wache gesehen.'] }], open: [OKORO, 'Kein Peilsignal vom Posten, nur Trümmer. Zwei Kilometer voraus stehen Schiffe des Direktorats.'], close: [BRANDT, 'Der Orbit gehört uns. Kommt zurück, wir haben zu tun.'], won: 'Der Orbit über Thalassa ist frei' }),
    log: ['Der Orbit über Thalassa ist frei. Der Horchposten war schon zerstört.', 'Thalassa blieb umkämpft. Der Horchposten ist verloren.'],
  },
  {
    id: 'geleit', name: 'Geleitzug nach Koros', place: 'Koros', map: 'rings', at: [27, 33], size: 'duel', plan: 3.4, reward: 10,
    brief: () => ['Koros hat Reaktorstoff für zwei Wochen. Danach stehen dort die Schiffe still, und die Station Arkona gleich mit.', 'Drei Frachter bringen Nachschub durch die Ringe. Das Direktorat kennt die Route und wird Raider schicken.', 'Zwei Frachter müssen ankommen. Jeder, der durchkommt, bringt auch Munition und Ersatzteile für Arkona mit.'],
    make: (o, env, r, x) => convoy(o, env, r, { ...x, title: 'Geleitzug nach Koros', freighters: 3, need: 2, share: [.27, .33, .38, .43] }),
    after: (s, m, won) => { F(s).cargo = won ? m.through : 0; },
    log: ['Der Geleitzug hat Koros erreicht.', 'Der Geleitzug kam nicht durch. Arkona muss mit dem auskommen, was da ist.'],
  },
  {
    id: 'arkona', name: 'Arkona hält', place: 'Thalassa', map: 'orbit', at: [38, 72], size: 'squadron', plan: 5, reward: 13,
    brief: (s) => ['Die Station Arkona deckt den Weg zu unseren Kolonien. Ihr Leitstand zählt seit gestern Aufklärer, heute kamen die ersten Sprungsignaturen.', F(s).cargo >= 3 ? 'Weil alle Frachter angekommen sind, hat Arkona volle Magazine und jede Batterie besetzt.' : F(s).cargo === 2 ? 'Mit dem Nachschub aus dem Geleitzug sind die meisten Batterien wieder einsatzbereit.' : 'Ohne den Nachschub sind viele Batterien der Station kalt. Rechne nicht mit ihr.', 'Halt die Station, bis der Kreuzer Nordstern eintrifft.'],
    make: (o, env, r, x) => defend(o, env, r, { ...x, title: 'Arkona hält', waves: 4, relief: 450, guns: [.7, .7, 1, 1.3][F(x.state).cargo || 0] }),
    after: (s, m, won) => { F(s).arkona = won; },
    log: ['Arkona steht noch. Die Nordstern hat die Wache übernommen.', 'Arkona ist gefallen. Der Weg zu den Kolonien liegt offen.'],
  },
  {
    id: 'friedhof', name: 'Drei Schreiber', place: 'Schiffsfriedhof', map: 'graveyard', at: [49, 27], size: 'squadron', plan: 6.5, reward: 12,
    brief: () => ['Vor zehn Jahren ist hier ein Verband beim Durchgang durch das Tor zerrissen worden. In den Schreibern der Wracks stehen die letzten bekannten Kenndaten des Tores.', 'Bring ein Schiff auf siebenhundert Meter an jedes der drei Wracks und warte dort, bis die Daten gelesen sind.', 'Das Direktorat sucht dasselbe. Ihr werdet nicht lange allein sein.'],
    make: (o, env, r, x) => search(o, env, r, { ...x, title: 'Drei Schreiber', share: [.38, .48, .58], open: [OKORO, 'Drei Wracks tragen noch lesbare Schreiber. Auf siebenhundert Meter heran, dann brauche ich vierzehn Sekunden.'], found: ['Der erste ist vollständig. Noch zwei.', 'Lesbar, aber voller Lücken. Der letzte muss es bringen.', 'Das sind die Kenndaten. Hier hält uns nichts mehr.'] }),
    after: (s, m, won) => { F(s).codes = won; },
    log: ['Die Kenndaten des Tores sind gesichert.', 'Die Schreiber sind in der Hand des Direktorats.'],
  },
  {
    id: 'veilheim', name: 'Veilheim räumen', place: 'Veil-Nebel', map: 'nebula', at: [58, 68], size: 'squadron', plan: 8.5, reward: 16,
    brief: (s) => [F(s).arkona === false ? 'Seit Arkona gefallen ist, liegt Veilheim offen da. Sechzehnhundert Menschen sitzen in einem Habitat ohne eigene Geschütze.' : 'Das Direktorat umgeht Arkona durch den Nebel. Auf seinem Weg liegt Veilheim, ein Habitat mit sechzehnhundert Menschen und ohne Geschütze.', 'Vier Transporter legen nacheinander ab und laufen zum Sprungpunkt. Mindestens zwei müssen es schaffen.', 'Die Angreifer gehen abwechselnd auf das Habitat und auf die Transporter.'],
    make: (o, env, r, x) => evacuate(o, env, r, { ...x, title: 'Veilheim räumen', name: 'Veilheim', share: F(x.state).arkona === false ? [.46, .54, .62, .7] : [.4, .47, .54, .6] }),
    after: (s, m, won) => { F(s).saved = m.through; if (won && m.through >= 3) { F(s).volunteers = true; join(s, 'frigate', 'Veilheim'); } },
    log: ['Veilheim ist geräumt.', 'In Veilheim sind zu viele geblieben.'], extra: (s) => (F(s).volunteers ? 'Eine Besatzung aus Freiwilligen hat sich mit der Fregatte Veilheim deinem Verband angeschlossen.' : ''),
  },
  {
    id: 'kessel', name: 'Raffinerie Kessel', place: 'Schweif', map: 'comet', at: [70, 42], size: 'squadron', plan: 11, reward: 17,
    brief: (s) => ['Die Raffinerie Kessel zieht mit einem Kometen und macht aus seinem Eis Treibstoff. Fast alle Schiffe des Direktorats am Tor tanken dort.', F(s).codes ? 'Mit den Kenndaten hat Okoro den Funkverkehr mitgelesen. Die erste Verstärkung steht weiter weg, als sie glauben machen wollen.' : 'Wie schnell Verstärkung eintrifft, weiß niemand. Rechne mit wenig Zeit.', 'Die Raffinerie selbst wehrt sich kaum, ihr Geleit umso mehr. Halt Abstand, wenn die Tanks hochgehen.'],
    make: (o, env, r, x) => assault(o, env, r, { ...x, title: 'Raffinerie Kessel', name: 'Kessel', station: 'refinery', mods: { shield: 2, armor: 1.6 }, guard: .62, first: .36, second: .34, counter: .36, help: F(x.state).codes ? 190 : 110 }),
    after: (s, m, won) => { F(s).fuel = won; F(s).refinery = !!m.taken; },
    log: ['Kessel liefert nichts mehr an das Direktorat.', 'Kessel arbeitet weiter. Am Tor stehen frische Schiffe.'],
  },
  {
    id: 'tor', name: 'Das Tor', place: 'Ereignishorizont', map: 'blackhole', at: [84, 20], size: 'squadron', plan: 14, reward: 22,
    brief: (s) => ['Hinter dem Tor liegen die Werften des Direktorats. Davor steht die Station Ostrog.', F(s).fuel ? 'Seit Kessel ausgefallen ist, bekommt Ostrog nur noch Schiffe, die mit halben Tanks fliegen.' : 'Kessel hat den Verband am Tor voll versorgt. Es werden viele sein.', 'Schalte Ostrog aus. Wenn du die Station mit einem Enterkommando nimmst, schießt sie beim Gegenangriff auf unserer Seite.'],
    make: (o, env, r, x) => { const k = F(x.state).fuel ? 1 : 1.3; return assault(o, env, r, { ...x, title: 'Das Tor', name: 'Ostrog', fort: .52, guard: .34 * k, first: .24 * k, second: .3 * k, counter: .26 * k, triggers: [{ when: { hp: 'station', below: .8 }, do: [{ say: [WOLKOW, 'Hier Wolkow auf der Tyrann. Ostrog, haltet durch. Ich bin auf dem Weg.'] }] }] }); },
    after: (s, m, won) => { F(s).gate = won; F(s).ostrog = !!m.taken; },
    log: ['Das Tor ist in unserer Hand.', 'Der Angriff auf Ostrog ist gescheitert.'],
  },
  {
    id: 'durchbruch', name: 'Tyrann', place: 'Ereignishorizont', map: 'blackhole', at: [91, 52], size: 'fleet', plan: 18, reward: 0, final: true, when: (s) => F(s).gate !== false,
    brief: (s) => ['Kapitän Wolkow kommt mit dem Schlachtschiff Tyrann und allem, was das Direktorat an der Grenze noch hat. Er will das Tor zurück.', F(s).ostrog ? 'Ostrog trägt jetzt unsere Kennung. Ein Teil der Batterien schießt wieder, und du kannst dich in ihren Schutz stellen.' : 'Ostrog ist nur noch ein Wrack. Zwischen Wolkow und dem Tor steht allein dein Verband.', 'Fällt die Tyrann, ist der Krieg vorbei. Der Rest wird ohne sie nicht weiterkämpfen.'],
    make: (o, env, r, x) => {
      const T = x.power * PUSH[o.difficulty], foes = compose(T * .5, r, { max: 4 }).map((classId, i) => ({ classId, name: nameOf(1, i + 5) })), far = (k) => env.spawn.foe.pos.clone().multiplyScalar(k);
      return patrol(o, env, r, {
        ...x, title: 'Tyrann', foes, reserve: ['battleship'], stations: F(x.state).ostrog ? [station('bastion', env, 0, 'Ostrog', { mods: manned('bastion', 4) })] : [], open: [WOLKOW, 'Aldebaran, ihr steht zwischen mir und meinem Tor. Das ist die einzige Warnung.'],
        def: {
          objectives: [{ id: 'van', text: 'Vorhut aufhalten', kill: 'foe' }, { id: 'flag', text: 'Schlachtschiff Tyrann ausschalten', kill: 'flag', hidden: true }, { id: 'loss', text: 'Höchstens zwei Schiffe verlieren', keep: 'fleet', need: Math.max(1, x.friends.length - 2), optional: true }],
          triggers: [
            { when: 1.5, do: [{ say: [WOLKOW, 'Aldebaran, ihr steht zwischen mir und meinem Tor. Das ist die einzige Warnung.'] }] },
            { id: 'tyrann', when: { any: [120, { done: 'van' }] }, do: [{ show: 'flag' }, { say: [WOLKOW, 'Genug. Ich komme selbst.'] }, { arrive: () => ({ ids: [{ classId: 'battleship', name: 'Tyrann', mods: { shield: 1.35, armor: 1.2, repair: 1.5 } }], at: far(1.5), toward: env.spawn.friend.pos, tag: 'flag' }) }, { arrive: () => ({ ids: compose(T * .24, r, { max: 3 }), at: far(1.7), toward: env.spawn.friend.pos, tag: 'escort', silent: true }) }] },
            { when: { hp: 'flag', below: .7 }, do: [{ say: [WOLKOW, 'Zweite Gruppe, sofort zu mir.'] }, { arrive: (m) => ({ ids: compose(T * .24, r, { max: 3 }), at: far(1.5).setX(m.all('flag')[0].pos.x + 1800), toward: m.game.player.pos, tag: 'escort' }) }] },
            { when: { done: 'flag' }, wait: 2, do: [{ say: [BRANDT, 'Die Tyrann ist weg. Ihre Schiffe drehen ab. Lasst sie gehen.'] }, { win: 'Die Tyrann ist zerstört, das Tor gehalten' }] },
            { when: { alive: 'friends' }, do: [{ lose: 'Der Verband ist geschlagen' }] },
          ],
        },
      });
    },
    log: ['Die Tyrann ist zerstört, das Tor gehalten.', 'Wolkow hat das Tor zurück.'],
  },
  {
    id: 'nachhut', name: 'Nachhut', place: 'Thalassa', map: 'orbit', at: [82, 80], size: 'squadron', plan: 10, reward: 0, final: true, home: true, when: (s) => F(s).gate === false,
    brief: (s) => ['Der Angriff auf das Tor ist gescheitert. Das Direktorat stößt nach, und die Kolonien werden geräumt.', F(s).arkona ? 'Arkona bleibt als letzte Station besetzt, bis die Transporter weg sind. Ihr Leitstand hat abgelehnt, als Erster zu gehen.' : 'Von Arkona ist nur die Werft Tessin geblieben. Dort sammeln sich die letzten Transporter.', 'Halt neun Minuten durch. Danach springt der letzte Transporter, und dein Verband mit ihm.'],
    make: (o, env, r, x) => { const st = F(x.state).arkona !== false, name = st ? 'Arkona' : 'Tessin'; return defend(o, env, r, { ...x, title: 'Nachhut', name, station: st ? 'bastion' : 'dock', guns: .9, waves: 5, relief: 540, def: { timers: { relief: { s: 540, label: 'Letzter Transport in' } }, objectives: [{ id: 'relief', text: 'Den Abzug decken', timer: 'relief' }, { id: 'hold', text: `Station ${name} halten`, keep: 'station' }, { id: 'waves', text: 'Alle Angriffe abwehren', waves: true, optional: true }], triggers: [
      { when: 1.5, do: [{ say: [BRANDT, 'Zwölf Transporter, neun Minuten. Mehr verlange ich nicht mehr von euch.'] }] }, { when: 300, do: [{ say: [BRANDT, 'Sieben sind weg. Weiter so.'] }] }, { when: { failed: 'hold' }, do: [{ lose: `${name} ist verloren, die letzten Transporter mit ihr` }] }, { when: { alive: 'friends' }, do: [{ lose: 'Der Verband ist geschlagen' }] },
      { when: { any: [{ timer: 'relief' }, { done: 'waves' }] }, wait: 1, do: [{ done: 'relief' }, { say: [BRANDT, 'Der letzte ist gesprungen. Kommt nach Hause.'] }, { win: 'Alle Transporter sind weg' }] }] } }); },
    log: ['Die Kolonien sind geräumt, niemand ist zurückgeblieben.', 'Die Nachhut wurde überrannt.'],
  },
];

/** A ship joins the task force without being paid for. */
export function join(state, cls, name) { if (state.fleet.length < 5) state.fleet.push({ id: state.next++, name, cls, hull: 1, crew: 1 }); }

/** Epilogue, chosen by the last mission and by what is left. */
export function ending(s) {
  const n = s.fleet.length + 1, last = s.log.at(-1), left = n === 1 ? 'Von deinem Verband ist nur die Aldebaran übrig.' : `Dein Verband kehrt mit ${['', '', 'zwei', 'drei', 'vier', 'fünf', 'sechs'][n] || n} Schiffen zurück.`, saved = F(s).saved >= 3 ? 'Aus Veilheim haben fast alle überlebt.' : F(s).saved === 2 ? 'Aus Veilheim hat die Hälfte überlebt.' : 'Von Veilheim spricht in den Kolonien niemand gern.';
  if (last.id === 'durchbruch') return { title: 'Das Tor bleibt offen', text: ['Drei Wochen nach dem Ende der Tyrann unterschreibt das Direktorat einen neuen Vertrag. Das Tor wird gemeinsam verwaltet.', `${left} ${saved}`, F(s).ostrog ? 'Ostrog bekommt eine gemischte Besatzung. Kommodore Brandt schlägt dich als Kommandant vor, du lehnst ab.' : 'Die Trümmer von Ostrog werden noch Jahre um das Tor treiben.'] };
  return { title: 'Die Grenze verschiebt sich', text: ['Das Direktorat behält das Tor und bekommt leere Kolonien. Im Frühjahr wird verhandelt.', `${left} ${saved}`, 'Zwölf Transporter sind durchgekommen. In der Randflotte zählt man seitdem anders, was ein Sieg ist.'] };
}
