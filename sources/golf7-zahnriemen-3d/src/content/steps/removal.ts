/** The crank is locked first. The cam and pump pins follow belt removal. */
import type { Step } from '../../core/types';
import { fitNew, fx, install, quiz, remove, use } from '../helpers';

export const REMOVAL_STEPS: Step[] = [
  {
    id: 'relax',
    phase: 'ausbau',
    title: 'Spannrolle entspannen',
    summary: 'Verdrehe den Exzenter, bis der Absteckstift passt. Stelle die gesicherte Rolle dann an den Rechtsanschlag.',
    why: 'So lässt sich der Zahnriemen ohne Hebel von den Riemenrädern nehmen.',
    specs: [
      { label: 'Spannrolle mit Bohrung', value: 'Winkelschlüssel T10264 und Absteckstift T10265' },
      { label: 'Variante ohne Bohrung', value: 'Bei dieser Ausführung entfällt der Stift. Hier wird die Variante mit Bohrung gezeigt.' },
    ],
    sources: ['conti65'],
    lift: 'mid',
    tasks: [
      use('relax.nut', 'Mutter der Spannrolle lösen', 'spanner', 'timing.tensionerNut'),
      use('relax.back', 'Exzenter mit T10264 gegen den Uhrzeigersinn drehen', 'tensionerKey', 'timing.tensioner', {
        then: [fx('tensionerPointer', -1)],
      }),
      install('relax.pin', 'Spannrolle mit T10265 abstecken', 'lockSet', 'timing.tensionerPin'),
      use('relax.stop', 'Exzenter im Uhrzeigersinn bis zum Anschlag drehen', 'tensionerKey', 'timing.tensioner', {
        then: [fx('tensionerPointer', -0.55)],
      }),
      use('relax.snug', 'Mutter von Hand anziehen', 'hand', 'timing.tensionerNut'),
    ],
  },
  {
    id: 'beltOff',
    phase: 'ausbau',
    title: 'Zahnriemen abnehmen',
    summary: 'Halte das Nockenwellenrad mit T10051A und löse seine Zentralschraube um eine Vierteldrehung.',
    why: 'Der Gegenhalter nimmt das Lösemoment am Rad auf. Die Kurbelwelle bleibt auf OT fixiert.',
    warnings: ['Die Kurbelwelle bleibt bei abgenommenem Zahnriemen stehen.'],
    sources: ['own'],
    lift: 'mid',
    tasks: [
      use('beltOff.camHold', 'Nockenwellenrad mit T10051A gegenhalten', 'counterHold', 'timing.camSprocket'),
      use('beltOff.camBolt', 'Zentralschraube am Nockenwellenrad um 90° lösen', 'ratchet', 'timing.camBolt'),
      remove('beltOff.belt', 'Entspannten Zahnriemen abnehmen', 'hand', 'timing.belt'),
    ],
  },
  {
    id: 'sprockets',
    phase: 'ausbau',
    title: 'Nockenwelle und Pumpennabe abstecken',
    summary: 'Stecke den Mitnehmer der Nockenwelle ab und ersetze die Fixierschraube. Löse dann das Pumpenrad und sichere die Nabe.',
    why: 'Die Naben bleiben in Position. Die Riemenräder brauchen Spiel, damit sich die Spannung später gleichmäßig verteilt.',
    warnings: ['Zum Gegenhalten immer T10051A verwenden. Die Absteckstifte sind dafür ungeeignet.'],
    specs: [
      { label: 'T10492', value: 'Je ein Stift für den Mitnehmer der Nockenwelle und die Nabe der Hochdruckpumpe' },
      { label: 'Fixierschraube', value: 'Neu, zunächst bis zur Anlage eindrehen' },
    ],
    sources: ['ina'],
    lift: 'mid',
    tasks: [
      install('sprockets.camLock', 'T10492 durch den Mitnehmer der Nockenwelle stecken', 'lockSet', 'timing.camLock', {
        hint: 'Der Stift reicht in die Bohrung im Nockenwellengehäuse. Falls nötig das Rad mit T10051A ausrichten.',
      }),
      remove('sprockets.fixScrew', 'Alte Fixierschraube aus dem Langloch drehen', 'torx', 'timing.camFixScrew'),
      fitNew('sprockets.fixNew', 'Neue Fixierschraube bis zur Anlage eindrehen', 'torx', 'timing.camFixScrew'),
      use('sprockets.hppHold', 'Pumpenrad mit T10051A gegenhalten', 'counterHold', 'timing.hppSprocket'),
      use('sprockets.hppNut', 'Mutter am Pumpenrad etwa 90° lösen', 'ratchet', 'timing.hppNut'),
      use('sprockets.align', 'Pumpenrad mit T10051A zur Bohrung ausrichten', 'counterHold', 'timing.hppSprocket'),
      install('sprockets.pumpLock', 'Zweiten T10492 durch die Pumpennabe stecken', 'lockSet', 'timing.pumpLock', {
        hint: 'Der Stift greift in die Bohrung im Halter für Nebenaggregate.',
      }),
      quiz(
        'sprockets.quiz',
        'Spiel an den Riemenrädern',
        'Warum müssen sich beide Räder trotz abgesteckter Naben noch bewegen können?',
        [
          'Damit sich die Kurbelwelle mitdrehen kann.',
          'Damit sich die Spannung auf alle Riemenabschnitte verteilt.',
          'Damit sich die Absteckstifte beim Spannen von selbst lösen.',
        ],
        1,
        'Bei festen Rädern spannt sich zunächst nur ein Abschnitt. Der Riemen bleibt an anderer Stelle lose und kann den Spanner später bis an den Anschlag treiben.',
      ),
    ],
  },
  {
    id: 'rollerOff',
    phase: 'ausbau',
    title: 'Alte Rollen abnehmen',
    summary: 'Baue die Spannrolle und beide Umlenkrollen des Riemensatzes aus.',
    why: 'Im Modell bekommt der neue Zahnriemen einen kompletten Rollensatz. Die Kühlmittelpumpe bleibt eingebaut.',
    sources: ['gk', 'own'],
    lift: 'mid',
    tasks: [
      remove('beltOff.pin', 'Absteckstift der alten Spannrolle herausziehen', 'lockSet', 'timing.tensionerPin'),
      remove('beltOff.tensionerNut', 'Mutter der Spannrolle abschrauben', 'spanner', 'timing.tensionerNut'),
      remove('beltOff.tensioner', 'Spannrolle abziehen', 'hand', 'timing.tensioner'),
      remove('beltOff.lowerNut', 'Mutter der unteren Umlenkrolle lösen', 'ratchet', 'timing.lowerIdlerNut'),
      remove('beltOff.lowerIdler', 'Untere Umlenkrolle abnehmen', 'hand', 'timing.lowerIdler'),
      remove('beltOff.upperBolt', 'Schraube der oberen Umlenkrolle lösen', 'ratchet', 'timing.upperIdlerBolt'),
      remove('beltOff.upperIdler', 'Obere Umlenkrolle abnehmen', 'hand', 'timing.upperIdler'),
    ],
  },
];
