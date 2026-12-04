/** Loosening the sprockets, relaxing the tensioner, belt and rollers off, new water pump. */
import type { Step } from '../../core/types';
import { CHECK, FROM_MAKERS, confirm, fitNew, fx, install, numbered, quiz, remove, torque, use } from '../helpers';

export const REMOVAL_STEPS: Step[] = [
  {
    id: 'sprockets',
    phase: 'ausbau',
    title: 'Nockenwellen- und Pumpenrad lösen',
    summary: 'Fixierschraube, Zentralschraube und Pumpenmutter nur lösen, nicht herausdrehen.',
    why: 'Die Räder müssen sich später auf ihren Naben verdrehen können, damit sich der neue Riemen gleichmäßig spannt.',
    warnings: [
      'Immer mit Gegenhalter arbeiten – niemals über die Absteckdorne.',
      'Nur etwa eine Vierteldrehung bzw. die Fixierschraube eine halbe Umdrehung lösen.',
    ],
    specs: [
      { label: 'Gegenhalter Nockenwellenrad', value: 'T10172 mit Stiften T10172/11' },
      { label: 'Gegenhalter Pumpenrad', value: 'T10051' },
    ],
    sources: ['gk', 'ina', 'conti73', 'sealey'],
    lift: 'mid',
    tasks: [
      use('sprockets.fixScrew', 'Fixierschraube ½ Umdrehung lösen', 'torx', 'timing.camFixScrew'),
      use('sprockets.camHold', 'Nockenwellenrad mit T10172 gegenhalten', 'counterHold', 'timing.camSprocket'),
      use('sprockets.camBolt', 'Zentralschraube etwa 90° lösen', 'ratchet', 'timing.camBolt'),
      use('sprockets.hppHold', 'Pumpenrad mit T10051 gegenhalten', 'counterHold', 'timing.hppSprocket'),
      use('sprockets.hppNut', 'Mutter des Pumpenrads etwa 90° lösen', 'ratchet', 'timing.hppNut', {
        hint: 'Danach lässt sich der Zahnkranz ein paar Zähne auf der Nabe hin- und herbewegen.',
      }),
      quiz(
        'sprockets.quiz',
        'Warum lose Räder?',
        'Warum werden Nockenwellen- und Pumpenrad vor dem Spannen des neuen Riemens gelöst?',
        [
          'Damit sich die Riemenspannung auf alle Abschnitte des Riemens verteilen kann',
          'Damit man den Riemen leichter über die Bordscheiben hebeln kann',
          'Damit die Kurbelwelle sich beim Spannen mitdrehen kann',
        ],
        0,
        'Bleiben die Räder fest, wird nur ein Riemenstück gespannt. Die Spannrolle läuft an ihren Anschlag, die Anschlagnase kann brechen – Motorschaden. Das ist einer der häufigsten Fehler überhaupt.',
      ),
    ],
  },
  {
    id: 'relax',
    phase: 'ausbau',
    title: 'Spannrolle entspannen',
    summary: 'Mutter lösen, Exzenter zurückdrehen, Rolle abstecken.',
    why: 'Ein entspannter Riemen lässt sich ohne Gewalt abnehmen.',
    warnings: ['Der Spanner steht unter Federkraft.'],
    specs: [
      { label: 'Ausführung im Spiel', value: 'mit Alu-Exzenter und Absteckstift T10265, Schlüssel T10264' },
      { label: 'Andere Ausführung', value: 'schwarzer Exzenter ohne Absteckstift (Schlüssel T10409) – vor dem Arbeiten prüfen' },
    ],
    sources: ['conti65', 'gk', 'sealey'],
    lift: 'mid',
    tasks: [
      use('relax.nut', 'Mutter der Spannrolle lösen', 'spanner', 'timing.tensionerNut'),
      use('relax.back', 'Exzenter gegen den Uhrzeigersinn entspannen', 'tensionerKey', 'timing.tensioner', {
        then: [fx('tensionerPointer', -1)],
      }),
      install('relax.pin', 'Spannrolle mit T10265 abstecken', 'lockSet', 'timing.tensionerPin'),
      use('relax.stop', 'Exzenter im Uhrzeigersinn bis Anschlag drehen', 'tensionerKey', 'timing.tensioner'),
      use('relax.snug', 'Mutter handfest anziehen', 'spanner', 'timing.tensionerNut'),
    ],
  },
  {
    id: 'beltOff',
    phase: 'ausbau',
    title: 'Alten Zahnriemen und Rollen ausbauen',
    summary: 'Riemen abnehmen, dann Spannrolle und beide Umlenkrollen entfernen.',
    why: 'Rollen und Spannrolle verschleißen mit dem Riemen und werden immer mitgetauscht.',
    warnings: [
      'Ab jetzt Kurbelwelle, Nockenwelle und Hochdruckpumpe nicht mehr verdrehen!',
      'Alte Rollen, Muttern und Schrauben nicht wiederverwenden.',
    ],
    sources: ['gk', 'laser', 'pmm', 'vwAt'],
    lift: 'mid',
    tasks: [
      remove('beltOff.belt', 'Zahnriemen abnehmen, am Nockenwellenrad beginnen', 'hand', 'timing.belt'),
      remove('beltOff.pin', 'Absteckstift aus der alten Spannrolle ziehen', 'lockSet', 'timing.tensionerPin'),
      remove('beltOff.tensionerNut', 'Mutter der Spannrolle abschrauben', 'spanner', 'timing.tensionerNut'),
      remove('beltOff.tensioner', 'Spannrolle abziehen', 'hand', 'timing.tensioner'),
      remove('beltOff.lowerNut', 'Mutter der unteren Umlenkrolle lösen', 'ratchet', 'timing.lowerIdlerNut'),
      remove('beltOff.lowerIdler', 'Untere Umlenkrolle abnehmen', 'hand', 'timing.lowerIdler'),
      remove('beltOff.upperBolt', 'Schraube der oberen Umlenkrolle lösen', 'ratchet', 'timing.upperIdlerBolt'),
      remove('beltOff.upperIdler', 'Obere Umlenkrolle abnehmen', 'hand', 'timing.upperIdler'),
    ],
  },
  {
    id: 'waterPump',
    phase: 'ausbau',
    title: 'Wasserpumpe tauschen',
    summary: 'Alte Pumpe mit Kühlmittelventil abbauen, Dichtfläche reinigen, neue Pumpe einbauen.',
    why: 'Die Pumpe wird vom Zahnriemen angetrieben. Ein späterer Defekt hieße: alles noch einmal zerlegen.',
    warnings: [
      'Neue Dichtung nur mit Wasser oder Kühlmittel benetzen – kein Fett, kein Dichtmittel.',
      'Kein Kühlmittel auf Riemenräder und später auf die Ölseite laufen lassen.',
      'Das Kabel des Ventils N489 so verlegen, dass es den Riemen nicht berühren kann.',
    ],
    specs: [
      { label: '3 Pumpenschrauben', value: `neu, 20 Nm + 45° (Pumpenhersteller; eine andere Quelle nennt 15 Nm – ${CHECK})` },
      { label: 'Ventil N489 (falls umbauen)', value: '8 Nm' },
      FROM_MAKERS,
    ],
    sources: ['gk', 'skf', 'ssp'],
    lift: 'mid',
    tasks: [
      install('waterPump.panUnder', 'Auffangbehälter wieder unterstellen', 'hand', 'workshop.coolantPan'),
      remove('waterPump.plugOff', 'Stecker am Kühlmittelventil N489 trennen', 'hand', 'timing.valvePlug'),
      remove('waterPump.boltsOff', 'Drei Pumpenschrauben herausdrehen', 'ratchet', numbered('timing.waterPumpBolt', 3)),
      remove('waterPump.off', 'Wasserpumpe herausziehen, Rest auffangen', 'hand', 'timing.waterPump', {
        then: [fx('coolantPanFill', 0.14)],
      }),
      confirm('waterPump.clean', 'Dichtfläche reinigen, Block abwischen', 'scraper'),
      fitNew('waterPump.on', 'Neue Wasserpumpe mit neuer Dichtung ansetzen', 'hand', 'timing.waterPump', {
        hint: 'Ist das Ventil N489 beim Neuteil nicht vormontiert, wird es von der alten Pumpe umgebaut.',
      }),
      fitNew('waterPump.boltsOn', 'Drei neue Schrauben ansetzen', 'ratchet', numbered('timing.waterPumpBolt', 3)),
      torque('waterPump.torque', 'Pumpe mit 20 Nm + 45° anziehen', numbered('timing.waterPumpBolt', 3), 20, 45),
      install('waterPump.plugOn', 'Stecker N489 aufstecken', 'hand', 'timing.valvePlug'),
      remove('waterPump.pan', 'Auffangbehälter wegnehmen und leeren', 'hand', 'workshop.coolantPan', {
        then: [fx('coolantPanFill', 0)],
      }),
    ],
  },
];
