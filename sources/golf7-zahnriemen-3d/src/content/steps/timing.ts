/** New rollers, new belt, tensioning, pre-torque, two revolutions, check, final torque, check again. */
import type { Step } from '../../core/types';
import { CHECK, FROM_MAKERS, confirm, fitNew, install, liftTo, quiz, remove, torque, use } from '../helpers';

const LOCKS = ['timing.crankLock', 'timing.camLock', 'timing.pumpLock'];

export const TIMING_STEPS: Step[] = [
  {
    id: 'rollers',
    phase: 'riemenNeu',
    title: 'Neue Umlenkrollen und Spannrolle',
    summary: 'Beide Umlenkrollen festziehen, die neue Spannrolle entspannt und nur handfest montieren.',
    why: 'Die Spannrolle bleibt beweglich, bis der Riemen liegt und eingestellt ist.',
    warnings: [
      'Anlageflächen sauber und trocken.',
      'Die Blechnase der Spannrolle muss in ihrer Aussparung am Motor sitzen.',
    ],
    specs: [
      { label: 'Umlenkrollen', value: `neu, je 20 Nm (Pumpenhersteller; Drehwinkel nirgends genannt – ${CHECK})` },
      { label: 'Spannrolle', value: 'neue Mutter vorerst nur handfest' },
      FROM_MAKERS,
    ],
    sources: ['gk', 'sealey', 'conti65'],
    lift: 'mid',
    tasks: [
      fitNew('rollers.upper', 'Neue obere Umlenkrolle ansetzen', 'hand', 'timing.upperIdler'),
      fitNew('rollers.upperBolt', 'Neue Schraube eindrehen', 'ratchet', 'timing.upperIdlerBolt'),
      fitNew('rollers.lower', 'Neue untere Umlenkrolle aufsetzen', 'hand', 'timing.lowerIdler'),
      fitNew('rollers.lowerNut', 'Neue Mutter aufschrauben', 'ratchet', 'timing.lowerIdlerNut'),
      torque('rollers.torque', 'Beide Umlenkrollen mit 20 Nm anziehen', ['timing.upperIdlerBolt', 'timing.lowerIdlerNut'], 20),
      fitNew('rollers.tensioner', 'Neue Spannrolle aufsetzen, Blechnase einrasten', 'hand', 'timing.tensioner', {
        hint: 'Neue und alte Rolle vorher vergleichen: Im Riemensatz kann auch die andere Bauart liegen.',
      }),
      install('rollers.pin', 'Spannrolle entspannt abstecken (T10265)', 'lockSet', 'timing.tensionerPin'),
      fitNew('rollers.nut', 'Neue Mutter nur handfest aufdrehen', 'hand', 'timing.tensionerNut'),
    ],
  },
  {
    id: 'beltOn',
    phase: 'riemenNeu',
    title: 'Neuen Zahnriemen auflegen',
    summary: 'Ausgangsstellung prüfen und den Riemen in der richtigen Reihenfolge auflegen.',
    why: 'Die Räder stehen am Rechtsanschlag ihrer Langlöcher bzw. Naben. So bleibt beim Spannen Verstellweg übrig.',
    warnings: [
      'Riemen nicht knicken und nicht mit Hebeln über die Räder zwingen.',
      'Kein Öl und kein Kühlmittel auf Riemen oder Räder.',
      'Die Zähne am Kurbelwellenrad dürfen beim Weiterlegen nicht verrutschen.',
    ],
    specs: [
      { label: 'Reihenfolge', value: 'Kurbelwelle, untere Umlenkrolle, Spannrolle, Nockenwelle, obere Umlenkrolle, Hochdruckpumpe, Wasserpumpe' },
      { label: 'Wasserpumpe', value: 'glatte Scheibe – läuft auf dem Riemenrücken' },
    ],
    sources: ['sealey', 'pmm', 'ssp', 'ina'],
    lift: 'mid',
    tasks: [
      use('beltOn.locks', 'Alle drei Arretierungen kontrollieren', 'hand', LOCKS),
      use('beltOn.stops', 'Beide Räder im Uhrzeigersinn bis Anschlag drehen', 'hand', ['timing.camSprocket', 'timing.hppSprocket'], {
        hint: 'Nur der Zahnkranz dreht sich, die abgesteckte Nabe bleibt stehen. Die Räder dürfen nicht kippeln.',
      }),
      use(
        'beltOn.route',
        'Riemen auflegen: Kurbelwelle zuerst, Wasserpumpe zuletzt',
        'hand',
        [
          'timing.crankSprocket',
          'timing.lowerIdler',
          'timing.tensioner',
          'timing.camSprocket',
          'timing.upperIdler',
          'timing.hppSprocket',
          'timing.waterPump',
        ],
        {
          interaction: { type: 'route', drives: 'timingBeltProgress' },
          then: [{ do: 'install', part: 'timing.belt', condition: 'new' }],
          hint: 'Von unten nach oben und einmal herum: zuerst das Kurbelwellenrad, ganz zum Schluss die glatte Scheibe der Wasserpumpe.',
        },
      ),
      use('beltOn.mark', 'Montagemarke an der Hochdruckpumpe prüfen', 'hand', 'timing.hppMark', {
        hint: 'Die obere Marke muss über dem Schaft des Absteckstifts stehen. Fluchtet sie mit dem Stift, liegt der Riemen falsch.',
      }),
    ],
  },
  {
    id: 'tension',
    phase: 'riemenNeu',
    title: 'Riemen spannen',
    summary: 'Absteckstift ziehen, Exzenter drehen, bis der Zeiger in der Kerbe steht, Mutter festziehen.',
    why: 'Zu locker springt der Riemen über, zu stramm verschleißen Riemen, Lager und Pumpe.',
    warnings: [
      'Nur bei kaltem Motor spannen.',
      'Beim Anziehen der Mutter darf sich der Exzenter nicht mitdrehen.',
    ],
    specs: [{ label: 'Mutter Spannrolle', value: 'neu, 20 Nm + 45°' }, FROM_MAKERS],
    sources: ['gk', 'sealey'],
    lift: 'mid',
    tasks: [
      use('tension.loosen', 'Mutter der Spannrolle lösen, Blechnase prüfen', 'spanner', 'timing.tensionerNut'),
      remove('tension.pin', 'Absteckstift T10265 ziehen', 'lockSet', 'timing.tensionerPin'),
      use('tension.set', 'Exzenter drehen, bis der Zeiger in der Kerbe steht', 'tensionerKey', 'timing.tensioner', {
        interaction: { type: 'tension' },
      }),
      torque('tension.torque', 'Exzenter halten, Mutter 20 Nm + 45°', 'timing.tensionerNut', 20, 45),
      use('tension.check', 'Zeigerstellung kontrollieren', 'hand', 'timing.tensionPointer'),
    ],
  },
  {
    id: 'preTorque',
    phase: 'riemenNeu',
    title: 'Räder unter Spannung voranziehen',
    summary: 'Nockenwellenrad leicht gegen den Uhrzeigersinn unter Zug halten und beide Räder voranziehen.',
    why: 'Die Räder werden bei straffen Riementrümen leicht fixiert, damit die Steuerzeiten für die Probedrehung halten.',
    warnings: ['Die Absteckwerkzeuge stecken noch. Fixierschraube noch nicht anziehen.'],
    specs: [
      { label: 'Voranzug beider Räder', value: `20 Nm (eine Anleitung beginnt mit 10 Nm – ${CHECK})` },
    ],
    sources: ['pmm', 'sealey', 'secondary'],
    lift: 'mid',
    tasks: [
      use('preTorque.camHold', 'Nockenwellenrad mit T10172 unter Zug halten', 'counterHold', 'timing.camSprocket'),
      torque('preTorque.cam', 'Zentralschraube mit 20 Nm voranziehen', 'timing.camBolt', 20),
      use('preTorque.hppHold', 'Pumpenrad mit T10051 halten', 'counterHold', 'timing.hppSprocket'),
      torque('preTorque.hpp', 'Mutter des Pumpenrads mit 20 Nm voranziehen', 'timing.hppNut', 20),
    ],
  },
  {
    id: 'turnCheck',
    phase: 'riemenNeu',
    title: 'Zwei Umdrehungen und Steuerzeiten prüfen',
    summary: 'Alle Werkzeuge raus, Motor zweimal durchdrehen und prüfen, ob sich alles wieder abstecken lässt.',
    why: 'Erst nach zwei Kurbelwellen-Umdrehungen hat sich der Riemen gesetzt und jedes Rad steht wieder in seiner Ausgangslage.',
    warnings: [
      'Vor dem Drehen alle Absteckwerkzeuge entfernen.',
      'Nur in Motordrehrichtung. Zu weit gedreht? Zwei weitere Umdrehungen – nicht zurück.',
      'Widerstand beim Drehen: sofort aufhören und die Ursache suchen.',
    ],
    specs: [
      { label: 'Nockenwellendorn 3359', value: 'muss sich einstecken lassen' },
      { label: 'Stift Hochdruckpumpe', value: 'ca. 1 mm Versatz zulässig' },
      { label: 'Spannzeiger', value: `in der Kerbe; kleine Abweichung ist normal (${CHECK})` },
    ],
    sources: ['sealey'],
    lift: 'mid',
    tasks: [
      remove('turnCheck.unlock', 'Alle drei Absteckwerkzeuge entfernen', 'lockSet', LOCKS),
      use('turnCheck.turn', 'Motor zwei Umdrehungen durchdrehen', 'crankSocket', 'timing.crankBolt', {
        interaction: { type: 'crank', turns: 2 },
        hint: 'Am echten Motor: kurz vor OT anhalten, T10490 ansetzen und langsam bis zum Einrasten weiterdrehen.',
      }),
      install('turnCheck.crank', 'Kurbelwellenstopp T10490 setzen', 'lockSet', 'timing.crankLock'),
      install('turnCheck.cam', 'Nockenwellendorn 3359 einstecken', 'lockSet', 'timing.camLock'),
      install('turnCheck.pump', 'Pumpenstift T10492 einstecken', 'lockSet', 'timing.pumpLock'),
      use('turnCheck.pointer', 'Spannzeiger kontrollieren', 'hand', 'timing.tensionPointer'),
      quiz(
        'turnCheck.quiz',
        'Der Dorn passt nicht',
        'Nach zwei Umdrehungen sitzt der Kurbelwellenstopp, aber der Nockenwellendorn lässt sich nicht einstecken. Was jetzt?',
        [
          'Steuerzeit korrigieren: Rad lösen, Nockenwelle passend stellen und abstecken, neu anziehen, wieder zweimal drehen und prüfen',
          'Den Dorn mit leichten Hammerschlägen hineintreiben',
          'So lassen – die paar Grad regelt das Motorsteuergerät aus',
        ],
        0,
        'Lässt sich der Dorn nicht zwanglos einstecken, stimmt die Steuerzeit nicht. Korrigieren und vollständig neu prüfen – nie erzwingen und nie so starten.',
      ),
    ],
  },
  {
    id: 'finalTorque',
    phase: 'riemenNeu',
    title: 'Riemenräder endfest anziehen',
    summary: 'Absteckwerkzeuge ziehen und beide Räder mit Gegenhalter endfest anziehen, dann die Fixierschraube.',
    why: 'Die Absteckdorne halten die Anzugsmomente nicht aus. Deshalb hält jetzt ausschließlich der Gegenhalter.',
    warnings: ['Absteckdorne niemals als Gegenhalter benutzen.'],
    specs: [
      { label: 'Zentralschraube Nockenwellenrad', value: '100 Nm' },
      { label: 'Mutter Hochdruckpumpenrad', value: '95 Nm' },
      { label: 'Fixierschraube', value: '9 Nm' },
      FROM_MAKERS,
    ],
    sources: ['gk', 'sealey'],
    lift: 'mid',
    tasks: [
      remove('finalTorque.unlock', 'Absteckwerkzeuge wieder ziehen', 'lockSet', LOCKS),
      use('finalTorque.camHold', 'Nockenwellenrad mit T10172 gegenhalten', 'counterHold', 'timing.camSprocket'),
      torque('finalTorque.cam', 'Zentralschraube mit 100 Nm anziehen', 'timing.camBolt', 100),
      use('finalTorque.hppHold', 'Pumpenrad mit T10051 gegenhalten', 'counterHold', 'timing.hppSprocket'),
      torque('finalTorque.hpp', 'Mutter mit 95 Nm anziehen', 'timing.hppNut', 95),
      torque('finalTorque.fix', 'Fixierschraube mit 9 Nm anziehen', 'timing.camFixScrew', 9),
    ],
  },
  {
    id: 'finalCheck',
    phase: 'riemenNeu',
    title: 'Abschlusskontrolle',
    summary: 'Noch einmal zwei Umdrehungen, abstecken, prüfen – dann restlos alle Werkzeuge entfernen.',
    why: 'Beim Endanzug kann sich etwas verdreht haben. Diese Kontrolle ist die letzte Gelegenheit, das ohne Schaden zu merken.',
    warnings: ['Ein vergessener Dorn oder Kurbelwellenstopp kann beim Starten den Motor zerstören.'],
    sources: ['sealey', 'own'],
    lift: 'mid',
    tasks: [
      use('finalCheck.turn', 'Motor erneut zwei Umdrehungen drehen', 'crankSocket', 'timing.crankBolt', {
        interaction: { type: 'crank', turns: 2 },
      }),
      install('finalCheck.lock', 'Alle drei Arretierungen setzen', 'lockSet', LOCKS, { ordered: true }),
      use('finalCheck.pointer', 'Spannzeiger ein letztes Mal prüfen', 'hand', 'timing.tensionPointer'),
      remove('finalCheck.unlock', 'Alle Absteckwerkzeuge entfernen', 'lockSet', LOCKS),
      confirm('finalCheck.count', 'Werkzeuge zählen: Liegt alles wieder im Koffer?'),
      liftTo('finalCheck.lift', 'Bühne ablassen', 'down', 'Ohne Rad bleibt das Auto auf den Tragarmen.'),
    ],
  },
];
