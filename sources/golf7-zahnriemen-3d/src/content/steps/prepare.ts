/** Access from the wheel arch and below. Neither fluid circuit is opened. */
import type { Step } from '../../core/types';
import { confirm, fx, install, liftTo, numbered, quiz, remove, use } from '../helpers';

export const PREPARE_STEPS: Step[] = [
  {
    id: 'check',
    phase: 'vorbereitung',
    title: 'Zahnriemensatz prüfen',
    summary: 'Gleiche den Motorkennbuchstaben und die Ausführung der Spannrolle mit dem neuen Satz ab.',
    why: 'Der EA288 hat je nach Ausführung eine Spannrolle mit oder ohne Absteckbohrung. Hier hat sie eine Bohrung für den Stift T10265.',
    specs: [
      { label: 'Motor im Modell', value: '1.6 TDI, CLHA' },
      { label: 'Einstellbedingung', value: 'Kalter Motor' },
      { label: 'Werkzeuge', value: 'T10490, zweimal T10492, T10051A, T10264, T10265 und T10060 A' },
    ],
    sources: ['conti65'],
    lift: 'down',
    tasks: [
      confirm('check.code', 'Motorcode CLHA und kalten Motor prüfen'),
      use('check.parts', 'Zahnriemen, Rollen und neue Befestigungen prüfen', 'hand', 'bottom.timingKit', {
        hint: 'Zum Satz gehören hier die Spannrolle, die Umlenkrollen und ihre Befestigungen. Auch die Fixierschraube am Nockenwellenrad wird ersetzt.',
      }),
    ],
  },
  {
    id: 'secure',
    phase: 'vorbereitung',
    title: 'Fahrzeug sichern und Haube öffnen',
    summary: 'Sichere das Auto gegen Wegrollen und unbeabsichtigtes Starten. Nimm die Motorabdeckung ab.',
    why: 'Du drehst die Kurbelwelle später von Hand. Die Zündung bleibt bis zum Probelauf aus.',
    sources: ['own'],
    lift: 'down',
    tasks: [
      use('secure.ignition', 'Leerlauf einlegen, Handbremse anziehen, Zündung aus', 'hand', 'car.ignition', {
        // The engine has stopped between timing marks.
        then: [fx('crankAngle', 180, 0)],
      }),
      remove('secure.hood', 'Motorhaube öffnen', 'hand', 'car.hood'),
      install('secure.fender', 'Kotflügelschoner auflegen', 'hand', 'workshop.fenderCover'),
      remove('secure.battery', 'Minusklemme der Batterie lösen', 'spanner', 'car.batteryClamp'),
      remove('secure.engineCover', 'Motorabdeckung gleichmäßig von den Haltern ziehen', 'hand', 'car.engineCover'),
    ],
  },
  {
    id: 'wheelLoosen',
    phase: 'ablassen',
    title: 'Radschrauben anlösen',
    summary: 'Löse die fünf Radschrauben vorn rechts leicht, solange das Rad Bodenkontakt hat.',
    why: 'Durch den rechten Radkasten erreichst du später den Schwingungsdämpfer und den unteren Zahnriemenschutz.',
    warnings: ['Tragarme an den Aufnahmepunkten ansetzen und den Sitz beim Anheben prüfen.'],
    sources: ['vwSpec'],
    lift: 'down',
    tasks: [
      use('wheelLoosen.bolts', 'Radschrauben vorn rechts anlösen', 'ratchet', numbered('car.wheelBolt', 5)),
      liftTo('wheelLoosen.lift', 'Bühne auf Radhöhe fahren', 'mid'),
    ],
  },
  {
    id: 'wheelOff',
    phase: 'ablassen',
    title: 'Rechtes Vorderrad und Radhausschale abnehmen',
    summary: 'Nimm das Rad ab und löse die Befestigungen der Radhausschale.',
    why: 'Hinter der Schale liegen die Riemenscheiben des Nebenantriebs.',
    sources: ['vwSpec'],
    lift: 'mid',
    tasks: [
      remove('wheelOff.bolts', 'Radschrauben herausdrehen', 'impact', numbered('car.wheelBolt', 5)),
      remove('wheelOff.wheel', 'Rad abnehmen', 'hand', 'car.wheelFR'),
      remove('wheelOff.screws', 'Schrauben der Radhausschale lösen', 'torx', numbered('car.linerScrew', 6)),
      remove('wheelOff.liner', 'Radhausschale herausnehmen', 'hand', 'car.liner'),
      liftTo('wheelOff.lift', 'Bühne ganz hochfahren', 'up'),
    ],
  },
  {
    id: 'undertrayOff',
    phase: 'ablassen',
    title: 'Unterschutz abnehmen',
    summary: 'Löse die untere Motorabdeckung und lege sie mit ihren Schrauben beiseite.',
    why: 'Der Unterschutz verdeckt den Zugang zum Keilrippenriemen. Diesen Riemen legst du später wieder auf.',
    sources: ['own'],
    lift: 'up',
    tasks: [
      remove('undertrayOff.screws', 'Befestigungen des Unterschutzes lösen', 'torx', numbered('bottom.undertrayScrew', 6)),
      remove('undertrayOff.cover', 'Unterschutz abnehmen', 'hand', 'bottom.undertray'),
      quiz(
        'undertrayOff.quiz',
        'Zugang zum Zahnriemen',
        'Warum muss der Keilrippenriemen für diesen Auftrag ab?',
        [
          'Er hält die Nockenwelle auf OT.',
          'Er läuft über den Schwingungsdämpfer vor dem unteren Zahnriemenschutz.',
          'Nur so lässt sich der Kraftstofffilter zur Seite legen.',
        ],
        1,
        'Mit abgenommenem Keilrippenriemen kannst du den Dämpfer und die Spannvorrichtung abbauen. Beide verdecken den unteren Schutz.',
      ),
      liftTo('undertrayOff.lift', 'Bühne für Arbeiten im Motorraum absenken', 'down', 'Das Fahrzeug bleibt auf den Tragarmen.'),
    ],
  },
];
