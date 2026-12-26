/** Repeat the timing check before final torque and once more afterwards. */
import type { Step, Task } from '../../core/types';
import { confirm, fitNew, fx, install, quiz, remove, torque, use } from '../helpers';
import { GK_EXAMPLE } from '../sources';

const CHECK_LOCKS = ['timing.crankLock', 'timing.camLock'];
const SETUP_LOCKS = [...CHECK_LOCKS, 'timing.pumpLock'];

// Each check ends with crank and cam locked. The pump hub is inspected, not forced onto a pin.
function checkTiming(id: string): Task[] {
  return [
    use(id + '.turn', 'Kurbelwelle zweimal in Motordrehrichtung drehen', 'crankSocket', 'timing.crankBolt', {
      interaction: { type: 'crank', turns: 2 },
      hint: 'OT langsam anfahren. Im Modell endet die Drehung automatisch dort.',
    }),
    install(id + '.crank', 'Kurbelwelle mit T10490 auf OT arretieren', 'lockSet', 'timing.crankLock', {
      hint: 'Kurz vor OT ansetzen. Beim Weiterdrehen muss der Zapfen in die Bohrung am Dichtflansch gleiten.',
    }),
    install(id + '.cam', 'Sitz des T10492 am Nockenwellenmitnehmer prüfen', 'lockSet', 'timing.camLock'),
    use(id + '.pump', 'Arretierpunkt der Hochdruckpumpe ansehen', 'hand', 'timing.hppMark', {
      hint: 'Eine geringe Abweichung an der Pumpennabe ist möglich. Der Nockenwellenstift muss dagegen ohne Kraft passen.',
    }),
    use(id + '.pointer', 'Zeiger zwischen den Zungen der Grundplatte prüfen', 'hand', 'timing.tensionPointer'),
  ];
}

export const TIMING_STEPS: Step[] = [
  {
    id: 'rollers',
    phase: 'riemenNeu',
    title: 'Neuen Rollensatz montieren',
    summary: 'Setze die Umlenkrollen ein. Prüfe den Stehbolzen der Spannrolle und richte die Grundplatte aus.',
    why: 'Die Nase der Grundplatte greift in eine Vertiefung am Zylinderkopf. Erst dann bleibt die Platte beim Verstellen des Exzenters in Position.',
    specs: [
      { label: 'Beide Umlenkrollen', value: 'Je 20 Nm' },
      { label: 'Spannrolle', value: 'T10265 eingesetzt, Rechtsanschlag, neue Mutter handfest' },
      GK_EXAMPLE,
    ],
    sources: ['gk'],
    lift: 'mid',
    tasks: [
      fitNew('rollers.upper', 'Neue obere Umlenkrolle ansetzen', 'hand', 'timing.upperIdler'),
      fitNew('rollers.upperBolt', 'Neue Schraube eindrehen', 'ratchet', 'timing.upperIdlerBolt'),
      fitNew('rollers.lower', 'Neue untere Umlenkrolle aufsetzen', 'hand', 'timing.lowerIdler'),
      fitNew('rollers.lowerNut', 'Neue Mutter aufschrauben', 'ratchet', 'timing.lowerIdlerNut'),
      torque('rollers.torque', 'Beide Umlenkrollen mit 20 Nm anziehen', ['timing.upperIdlerBolt', 'timing.lowerIdlerNut'], 20),
      confirm('rollers.stud', 'Stehbolzen auf festen Sitz und Schäden prüfen'),
      fitNew('rollers.tensioner', 'Neue Spannrolle einsetzen und Grundplatte einrasten', 'hand', 'timing.tensioner', {
        then: [fx('tensionerPointer', -1)],
      }),
      install('rollers.pin', 'Spannrolle mit T10265 arretieren', 'lockSet', 'timing.tensionerPin'),
      use('rollers.stop', 'Exzenter bis zum Rechtsanschlag drehen', 'tensionerKey', 'timing.tensioner', {
        then: [fx('tensionerPointer', -0.55)],
      }),
      fitNew('rollers.nut', 'Neue Mutter handfest aufdrehen', 'hand', 'timing.tensionerNut'),
    ],
  },
  {
    id: 'beltOn',
    phase: 'riemenNeu',
    title: 'Neuen Zahnriemen auflegen',
    summary: 'Richte beide Riemenräder aus. Beginne an der Kurbelwelle und lege den Riemen zuletzt über die Kühlmittelpumpe.',
    why: 'Zur gleichmäßigen Verteilung der Riemenspannung brauchen die Räder Verstellweg in beide Richtungen.',
    warnings: ['Die Anlageflächen von Rädern, Mitnehmer und Pumpennabe müssen ölfrei sein.'],
    specs: [
      { label: 'Auflegereihenfolge', value: 'Kurbelwelle, Spannrolle, Nockenwelle, Umlenkrolle, Hochdruckpumpe, Kühlmittelpumpe' },
      { label: 'Fixierschraube', value: 'In der unteren Hälfte des Langlochs, ohne Anschlag' },
      { label: 'Pumpenrad', value: 'Etwa mittig im Verstellbereich zum Absteckstift' },
    ],
    sources: ['ina'],
    lift: 'mid',
    tasks: [
      use('beltOn.locks', 'Kurbelwellenfixierung und beide Absteckstifte prüfen', 'hand', SETUP_LOCKS),
      use('beltOn.stops', 'Beide Räder im Uhrzeigersinn bis zum Anschlag drehen', 'hand', ['timing.camSprocket', 'timing.hppSprocket'], {
        then: [fx('sprocketAdjustment', 1, 0.38)],
        hint: 'Die Räder sollen leichtgängig sein, ohne zu kippen. Die abgesteckten Naben bleiben stehen.',
      }),
      use(
        'beltOn.route',
        'Zahnriemen in sechs Schritten auflegen',
        'hand',
        [
          'timing.crankSprocket',
          'timing.tensioner',
          'timing.camSprocket',
          'timing.upperIdler',
          'timing.hppSprocket',
          'timing.waterPump',
        ],
        {
          interaction: { type: 'route', drives: 'timingBeltProgress' },
          then: [{ do: 'install', part: 'timing.belt', condition: 'new' }],
          hint: 'Vom Kurbelwellenrad über die Spannrolle zur Nockenwelle. Dann über die obere Umlenkrolle zur Hochdruckpumpe und zur Kühlmittelpumpe.',
        },
      ),
      use('beltOn.cam', 'Nockenwellenrad am Linksanschlag halten', 'hand', 'timing.camSprocket', {
        then: [fx('sprocketAdjustment', 0, 0.36)],
        hint: 'Das Nockenwellenrad von Hand gegen den Uhrzeigersinn an den Anschlag drehen und dort halten.',
      }),
      use('beltOn.slot', 'Lage der Fixierschraube im Langloch prüfen', 'hand', 'timing.camFixScrew', {
        hint: 'Sie soll zwischen Mitte und unterem Ende des Langlochs sitzen. Nach dem Spannen braucht sie Platz zu beiden Enden.',
      }),
      use('beltOn.mark', 'Pumpenrad auf mittlere Stellung zum Stift prüfen', 'hand', 'timing.hppMark'),
      quiz(
        'beltOn.quiz',
        'Verstellweg prüfen',
        'Am Pumpenrad steht der Absteckstift bereits am Ende des Verstellbereichs. Wie geht es weiter?',
        [
          'Die Spannrolle stärker anziehen.',
          'Den Absteckstift schon jetzt ziehen.',
          'Den Riemen am Pumpenrad umsetzen und die Stellung erneut prüfen.',
        ],
        2,
        'Nach dem Spannen braucht das Pumpenrad Abstand zu beiden Anschlägen. Dasselbe gilt für die Fixierschraube im Langloch der Nockenwelle.',
      ),
    ],
  },
  {
    id: 'tension',
    phase: 'riemenNeu',
    title: 'Zahnriemen spannen',
    summary: 'Löse die Mutter, ziehe den Absteckstift und stelle den Zeiger mit T10264 mittig zwischen die Zungen.',
    why: 'Die Stellung des Zeigers an der Grundplatte zeigt die Riemenspannung am kalten Motor.',
    warnings: ['Beim Einstellen darf sich die Mutter nicht mitdrehen. Beim Festziehen den Exzenter halten.'],
    specs: [{ label: 'Neue Mutter der Spannrolle', value: '20 Nm und 45°' }, GK_EXAMPLE],
    sources: ['gk'],
    lift: 'mid',
    tasks: [
      use('tension.base', 'Sitz der Grundplatte in der Vertiefung prüfen', 'hand', 'timing.tensioner'),
      use('tension.loosen', 'Mutter der Spannrolle lösen', 'spanner', 'timing.tensionerNut'),
      remove('tension.pin', 'Absteckstift T10265 ziehen', 'lockSet', 'timing.tensionerPin'),
      use('tension.set', 'Exzenter drehen, bis der Zeiger mittig steht', 'tensionerKey', 'timing.tensioner', {
        interaction: { type: 'tension' },
      }),
      torque('tension.torque', 'Exzenter halten und Mutter mit 20 Nm + 45° anziehen', 'timing.tensionerNut', 20, 45),
      use('tension.check', 'Zeigerstellung kontrollieren', 'hand', 'timing.tensionPointer'),
      use('tension.travel', 'Verbleibenden Verstellweg beider Räder prüfen', 'hand', ['timing.camFixScrew', 'timing.hppMark']),
    ],
  },
  {
    id: 'preTorque',
    phase: 'riemenNeu',
    title: 'Nockenwellenrad und Pumpenrad voranziehen',
    summary: 'Halte das Nockenwellenrad mit T10051A gegen den Uhrzeigersinn unter leichter Vorspannung.',
    why: 'Der Voranzug hält die Riemenräder für die ersten Prüfungen in ihrer Stellung. Die kleine Fixierschraube bleibt auf Anlage.',
    specs: [{ label: 'Voranzug', value: 'Nockenwellenschraube und Pumpenmutter je 20 Nm' }],
    sources: ['own'],
    lift: 'mid',
    tasks: [
      use('preTorque.camHold', 'Nockenwellenrad mit T10051A vorspannen', 'counterHold', 'timing.camSprocket'),
      torque('preTorque.cam', 'Zentralschraube mit 20 Nm voranziehen', 'timing.camBolt', 20),
      torque('preTorque.hpp', 'Vorspannung halten, Pumpenmutter mit 20 Nm anziehen', 'timing.hppNut', 20),
    ],
  },
  {
    id: 'turnCheck',
    phase: 'riemenNeu',
    title: 'Steuerzeiten prüfen',
    summary: 'Entferne beide Stifte und die Kurbelwellenfixierung. Drehe den Motor von Hand zweimal durch und prüfe die Bezugspositionen.',
    why: 'Nach zwei Kurbelwellenumdrehungen hat die Nockenwelle genau eine Umdrehung gemacht. Ihr Mitnehmer muss sich wieder abstecken lassen.',
    warnings: ['Bei unerwartetem Widerstand anhalten. Den Stift nie mit Kraft einsetzen.'],
    specs: [
      { label: 'Nockenwelle', value: 'T10492 muss passen' },
      { label: 'Hochdruckpumpe', value: 'Kleine Abweichung am Arretierpunkt möglich' },
      { label: 'Spannrollenzeiger', value: 'Mittig zwischen den Zungen, seitlich maximal 5 mm Versatz bei der Kontrolle' },
    ],
    sources: ['own'],
    lift: 'mid',
    tasks: [
      remove('turnCheck.unlock', 'Beide T10492 und die Fixierung T10490 entfernen', 'lockSet', SETUP_LOCKS),
      ...checkTiming('turnCheck'),
      quiz(
        'turnCheck.quiz',
        'Die Nockenwelle lässt sich nicht abstecken',
        'T10490 sitzt, aber der Stift am Nockenwellenmitnehmer passt nicht. Was folgt?',
        [
          'Den Endanzug ausführen, weil die Kurbelwelle auf OT steht.',
          'Die Steuerzeiten korrigieren und die Prüfung wiederholen.',
          'Den Stift an der Hochdruckpumpe als Ersatz einsetzen.',
        ],
        1,
        'Die Korrektur hängt von der Lage des Zapfens zur Bohrung im Dichtflansch ab. Im Modell passen die Steuerzeiten bereits.',
      ),
    ],
  },
  {
    id: 'repeatCheck',
    phase: 'riemenNeu',
    title: 'Einstellung vor dem Endanzug bestätigen',
    summary: 'Entferne die beiden Werkzeuge und wiederhole die OT-Prüfung nach zwei weiteren Umdrehungen.',
    why: 'Erst wenn sich der Mitnehmer auch beim zweiten Durchgang arretieren lässt, folgt der Endanzug der Räder.',
    sources: ['own'],
    lift: 'mid',
    tasks: [
      remove('repeatCheck.unlock', 'Nockenwellenstift und Kurbelwellenfixierung entfernen', 'lockSet', CHECK_LOCKS),
      ...checkTiming('repeatCheck'),
      quiz(
        'repeatCheck.quiz',
        'OT beim Prüfen überschritten',
        'Beim normalen Prüflauf hast du über OT hinausgedreht. Wie erreichst du die Prüfstellung wieder?',
        [
          'Zwei weitere Umdrehungen in Motordrehrichtung und OT langsam anfahren.',
          'Die Kurbelwelle mit eingesetztem Stift zurückdrücken.',
          'Die Nockenwelle allein weiterdrehen.',
        ],
        0,
        'Für den Prüflauf setzt du T10490 kurz vor OT an. Der Zapfen rastet beim langsamen Weiterdrehen in Motordrehrichtung ein.',
      ),
    ],
  },
  {
    id: 'finalTorque',
    phase: 'riemenNeu',
    title: 'Riemenräder endgültig festziehen',
    summary: 'Ziehe den Nockenwellenstift. Halte jedes Rad beim Festziehen mit T10051A.',
    why: 'Das Anzugsmoment geht in den Gegenhalter. Die Fixierschraube im Langloch folgt erst nach der letzten Kontrolle.',
    specs: [
      { label: 'Zentralschraube Nockenwellenrad', value: '100 Nm' },
      { label: 'Mutter Hochdruckpumpenrad', value: '95 Nm' },
      GK_EXAMPLE,
    ],
    sources: ['gk'],
    lift: 'mid',
    tasks: [
      remove('finalTorque.unlock', 'Absteckstift der Nockenwelle ziehen', 'lockSet', 'timing.camLock'),
      use('finalTorque.camHold', 'Nockenwellenrad mit T10051A gegenhalten', 'counterHold', 'timing.camSprocket'),
      torque('finalTorque.cam', 'Zentralschraube mit 100 Nm anziehen', 'timing.camBolt', 100),
      use('finalTorque.hppHold', 'Pumpenrad mit T10051A gegenhalten', 'counterHold', 'timing.hppSprocket'),
      torque('finalTorque.hpp', 'Pumpenmutter mit 95 Nm anziehen', 'timing.hppNut', 95),
      remove('finalTorque.crank', 'Kurbelwellenfixierung vor dem Drehen entfernen', 'lockSet', 'timing.crankLock'),
    ],
  },
  {
    id: 'finalCheck',
    phase: 'riemenNeu',
    title: 'Steuerzeiten nach dem Endanzug kontrollieren',
    summary: 'Prüfe die Stellung der Wellen und den Spannzeiger ein letztes Mal. Ziehe anschließend die neue Fixierschraube fest.',
    why: 'Die Abschlusskontrolle zeigt, ob die Einstellung auch nach dem Festziehen stimmt.',
    specs: [{ label: 'Neue Fixierschraube', value: '9 Nm' }, GK_EXAMPLE],
    sources: ['gk'],
    lift: 'mid',
    tasks: [
      ...checkTiming('finalCheck'),
      remove('finalCheck.unlock', 'Nockenwellenstift und Kurbelwellenfixierung entfernen', 'lockSet', CHECK_LOCKS),
      torque('finalTorque.fix', 'Neue Fixierschraube mit 9 Nm anziehen', 'timing.camFixScrew', 9),
      confirm('finalCheck.count', 'Alle Absteckwerkzeuge aus dem Steuertrieb entfernt?'),
    ],
  },
];
