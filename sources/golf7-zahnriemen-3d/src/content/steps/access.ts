/** Making room in the bay, auxiliary drive, TDC and locking, engine support and mount. */
import type { Step } from '../../core/types';
import { CHECK, FROM_MAKERS, install, liftTo, numbered, quiz, remove, use } from '../helpers';

export const ACCESS_STEPS: Step[] = [
  {
    id: 'room',
    phase: 'zugang',
    title: 'Platz am rechten Kotflügel schaffen',
    summary: 'Kraftstofffilter, Waschwasser-Einfüllrohr und Ausgleichsbehälter zur Seite legen.',
    why: 'Oberer Riemenschutz, Abfangbrücke und Motorlager brauchen diesen Raum. Alles bleibt möglichst angeschlossen.',
    warnings: [
      'Kraftstoffleitungen nicht knicken und möglichst nicht öffnen.',
      'Offene Anschlüsse sofort verschließen.',
    ],
    specs: [{ label: 'Halter Kraftstofffilter (Einbau)', value: '2 Schrauben und 1 Mutter, je 8 Nm' }],
    sources: ['gk', 'pmm', 'sealey'],
    lift: 'down',
    tasks: [
      remove('room.filterScrews', 'Halter des Kraftstofffilters lösen', 'ratchet', [
        'car.fuelFilterBolt1',
        'car.fuelFilterBolt2',
        'car.fuelFilterNut',
      ]),
      use('room.fuelLines', 'Kraftstoffleitungen ausclipsen, Kupplungen zu lassen', 'hand', ['car.fuelLineA', 'car.fuelLineB']),
      quiz(
        'room.fuelQuiz',
        'Und wenn die Kraftstoffleitungen doch offen waren?',
        'Du hast eine Schnellkupplung am Kraftstofffilter getrennt. Was ist vor dem ersten Motorstart nötig?',
        [
          'Das Kraftstoffsystem mit dem Diagnosetester füllen und entlüften',
          'Nichts – der Anlasser pumpt die Luft schon durch',
          'Nur den Kraftstofffilter von außen abwischen',
        ],
        0,
        'Läuft die Hochdruckpumpe trocken, kann sie zerstört werden. Deshalb: Tester anschließen und die Kraftstofffördereinheit ansteuern, bevor du startest. Bleiben die Leitungen zu, entfällt das – wie in diesem Auftrag.',
      ),
      remove('room.filter', 'Kraftstofffilter samt Leitungen zur Seite legen', 'hand', 'car.fuelFilter'),
      remove('room.washer', 'Einfüllrohr für Waschwasser abziehen', 'hand', 'car.washerNeck'),
      use('room.tankClamp', 'Schlauchschelle am Ausgleichsbehälter lösen', 'clampPliers', 'car.coolantTank'),
      remove('room.tank', 'Ausgleichsbehälter zur Seite legen', 'hand', 'car.coolantTank'),
    ],
  },
  {
    id: 'sensors',
    phase: 'zugang',
    title: 'Abgasgeber und oberen Riemenschutz abbauen',
    summary: 'Geber G495 und G505 aus dem Weg nehmen, dann den oberen Zahnriemenschutz abclipsen.',
    why: 'Erst ohne oberen Schutz sind Nockenwellen- und Hochdruckpumpenrad sichtbar.',
    warnings: [
      'Druckleitung des G505 nicht knicken und den Geber nicht an heiße Teile legen.',
      'Hitzeschutzmanschette am G505 öffnen und beim Einbau wieder schließen.',
    ],
    specs: [
      { label: 'Abgastemperaturgeber G495 (Einbau)', value: '45 Nm' },
      { label: 'G505 / Halter der Druckleitung (Einbau)', value: '8 Nm / 5 Nm' },
      FROM_MAKERS,
    ],
    sources: ['gk', 'pmm', 'sealey'],
    lift: 'down',
    tasks: [
      remove('sensors.g495', 'Abgastemperaturgeber G495 herausdrehen', 'spanner', 'timing.g495'),
      remove('sensors.plug', 'Stecker am Differenzdruckgeber G505 trennen', 'hand', 'timing.g505Plug'),
      remove('sensors.screws', 'Schrauben von Geber und Druckleitung lösen', 'ratchet', [
        'timing.g505Screw',
        'timing.g505PipeScrew',
      ]),
      remove('sensors.g505', 'G505 mit Leitung zur Seite legen', 'hand', 'timing.g505'),
      remove('sensors.clips', 'Drei Clips des Riemenschutzes entriegeln', 'hand', numbered('timing.coverClip', 3)),
      remove('sensors.cover', 'Oberen Zahnriemenschutz abnehmen', 'hand', 'timing.upperCover'),
      liftTo('sensors.lift', 'Bühne auf Radhöhe fahren', 'mid'),
    ],
  },
  {
    id: 'auxBelt',
    phase: 'zugang',
    title: 'Keilrippenriemen abnehmen',
    summary: 'Spannarm wegschwenken, abstecken und den Riemen abnehmen.',
    why: 'Der Keilrippenriemen läuft vor dem Zahnriemenschutz über den Schwingungsdämpfer und ist deshalb zuerst dran.',
    warnings: ['Der Spannarm steht unter Federkraft. Finger aus dem Riementrieb.'],
    specs: [{ label: 'Absteckstift', value: 'T10060 A (andere Anleitungen nennen 3 bzw. 4 mm Stifte)' }],
    sources: ['sealey', 'laser', 'gk', 'ssp'],
    lift: 'mid',
    tasks: [
      use('auxBelt.swing', 'Spannarm gegen den Uhrzeigersinn schwenken', 'spanner', 'timing.auxTensioner', {
        hint: 'Die Richtung gilt mit Blick auf die Riemenseite.',
      }),
      install('auxBelt.pin', 'Spannarm mit T10060 A abstecken', 'lockSet', 'timing.auxLockPin'),
      remove('auxBelt.off', 'Keilrippenriemen abnehmen', 'hand', 'timing.auxBelt'),
    ],
  },
  {
    id: 'damper',
    phase: 'zugang',
    title: 'Schwingungsdämpfer und unteren Schutz abbauen',
    summary: 'Dämpfer abschrauben, AGR-Rohr vom Motorlager lösen und den unteren Zahnriemenschutz abnehmen.',
    why: 'Dahinter liegen Kurbelwellenrad, untere Umlenkrolle und Wasserpumpe.',
    warnings: [
      'Die Zentralschraube der Kurbelwelle bleibt jetzt fest – nur die vier Dämpferschrauben lösen.',
      'Die Dämpferschrauben sind Einwegteile.',
    ],
    specs: [
      { label: 'Gegenhalten', value: '19-mm-Vielzahn an der Zentralschraube' },
      { label: 'Schrauben unterer Schutz', value: 'hier 4 – je nach Quelle auch 5' },
    ],
    sources: ['gk', 'sealey', 'pmm'],
    lift: 'mid',
    tasks: [
      use('damper.hold', 'An der Zentralschraube gegenhalten', 'xzn', 'timing.crankBolt'),
      remove('damper.bolts', 'Vier Dämpferschrauben herausdrehen', 'ratchet', numbered('timing.damperBolt', 4)),
      remove('damper.off', 'Schwingungsdämpfer abnehmen', 'hand', 'timing.damper'),
      remove('damper.egr', 'AGR-Rohr vom Motorlager lösen', 'ratchet', ['timing.egrNut', 'timing.egrScrew']),
      remove('damper.coverBolts', 'Schrauben des unteren Schutzes lösen', 'torx', numbered('timing.lowerCoverBolt', 4)),
      remove('damper.cover', 'Unteren Zahnriemenschutz abnehmen', 'hand', 'timing.lowerCover', {
        hint: 'Frühe Motoren haben innen eine Montagenase, die dabei abbrechen kann. Bruchstücke entfernen.',
      }),
    ],
  },
  {
    id: 'tdc',
    phase: 'abstecken',
    title: 'Auf OT drehen und dreifach abstecken',
    summary: 'Motor in Drehrichtung auf OT stellen, dann Kurbelwelle, Nockenwelle und Hochdruckpumpe arretieren.',
    why: 'Die Steuerzeiten werden festgehalten, solange der alte Riemen noch alles synchron hält.',
    warnings: [
      'Nur an der Kurbelwelle und nur in Motordrehrichtung drehen (Blick auf die Riemenseite: im Uhrzeigersinn).',
      'Absteckwerkzeuge sind niemals Gegenhalter.',
      'Lassen sich Kurbelwellenstopp und Nockenwellendorn nicht gemeinsam setzen, stimmt die Steuerzeit nicht.',
    ],
    specs: [
      { label: 'Kurbelwelle', value: 'T10490' },
      { label: 'Nockenwelle', value: 'Absteckdorn 3359' },
      { label: 'Hochdruckpumpe', value: 'T10492 (ca. 1–2 mm Versatz gelten als unkritisch)' },
    ],
    sources: ['gk', 'sealey', 'laser'],
    lift: 'mid',
    tasks: [
      use('tdc.turn', 'Motor in Drehrichtung auf OT drehen', 'crankSocket', 'timing.crankBolt', {
        // 180° -> 720°: only every second revolution of the crank lines up the camshaft as well
        interaction: { type: 'crank', turns: 1.5 },
        hint: 'Kurz vor OT stehen Führungszapfen am Kurbelwellenrad und Gabel der Nockenwellennabe etwa auf 7 Uhr vor ihren Bohrungen.',
      }),
      quiz(
        'tdc.quiz',
        'Gabel steht falsch herum',
        'Angenommen, die Kurbelwelle steht richtig, aber die Gabel der Nockenwellennabe sitzt genau gegenüber der Bohrung. Was tust du?',
        [
          'Die Kurbelwelle in Drehrichtung eine volle Umdrehung weiterdrehen',
          'Die Nockenwelle am Zentralschraubenkopf eine halbe Umdrehung nachdrehen',
          'Die Kurbelwelle eine halbe Umdrehung zurückdrehen',
        ],
        0,
        'Zwei Kurbelwellen-Umdrehungen sind eine Nockenwellen-Umdrehung. Nach genau einer weiteren Runde steht die Nockenwelle richtig. Nie zurückdrehen und nie an Nockenwelle oder Pumpe drehen.',
      ),
      install('tdc.crankLock', 'Kurbelwellenstopp T10490 setzen', 'lockSet', 'timing.crankLock', {
        hint: 'Werkzeug auf das Kurbelwellenrad stecken und den Stift in die Tasche im Dichtflansch schieben.',
      }),
      install('tdc.camLock', 'Nockenwelle mit Dorn 3359 abstecken', 'lockSet', 'timing.camLock'),
      install('tdc.pumpLock', 'Hochdruckpumpe mit T10492 abstecken', 'lockSet', 'timing.pumpLock'),
      liftTo('tdc.lift', 'Bühne ablassen', 'down', 'Ohne Rad bleibt das Auto auf den Tragarmen.'),
    ],
  },
  {
    id: 'mountOff',
    phase: 'abstecken',
    title: 'Motor abfangen, Lager und Stütze ausbauen',
    summary: 'Abfangbrücke von oben ansetzen, dann Motorlager rechts und Motorstütze ausbauen.',
    why: 'Der Zahnriemen läuft zwischen Motorstütze und Motorblock – ohne Ausbau bekommst du ihn nicht heraus.',
    warnings: [
      'Erst die Abfangbrücke, dann die erste Lagerschraube.',
      'Niemals an der Ölwanne abstützen: Sie trägt keine Last und wird gleich ausgebaut.',
      'Alle Schrauben von Lager und Stütze werden erneuert.',
    ],
    specs: [
      { label: 'Abfangbrücke', value: '10-222 A mit Haken/Schäkel an der Hebeöse' },
      { label: 'Anzahl Lagerschrauben', value: `5 (${CHECK})` },
    ],
    sources: ['pmm', 'sealey', 'secondary'],
    lift: 'down',
    tasks: [
      install('mountOff.bridge', 'Abfangbrücke 10-222 A ansetzen', 'hand', 'timing.supportBridge', {
        hint: 'Auflager auf die Kotflügelfalze, Spindel in die Hebeöse des Motors.',
      }),
      use('mountOff.tension', 'Spindel anziehen, bis das Lager entlastet ist', 'spanner', 'timing.supportBridge'),
      remove('mountOff.mountBolts', 'Schrauben des Motorlagers herausdrehen', 'ratchet', numbered('timing.mountBolt', 5)),
      remove('mountOff.mount', 'Motorlager herausheben', 'hand', 'timing.engineMount'),
      use('mountOff.lower', 'Motor an der Spindel etwas absenken', 'spanner', 'timing.supportBridge', {
        hint: 'Nur so weit, bis die Schrauben der Motorstütze zugänglich sind.',
      }),
      remove('mountOff.bracketBolts', 'Schrauben der Motorstütze herausdrehen', 'ratchet', numbered('timing.bracketBolt', 3)),
      remove('mountOff.bracket', 'Motorstütze zur Seite nehmen', 'hand', 'timing.mountBracket', {
        hint: 'Je nach Platz lässt sie sich nicht ganz aus dem Motorraum heben – zur Seite reicht.',
      }),
      liftTo('mountOff.lift', 'Bühne auf Radhöhe fahren', 'mid'),
    ],
  },
];
