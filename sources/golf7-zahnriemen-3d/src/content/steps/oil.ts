/**
 * The oil side: crankshaft sprocket, oil pan, front sealing flange, oil pump, oil-bath belt,
 * cleaning, sealant, tightening stages, curing time, new drain plug.
 * Mostly after the Škoda manual for the same engine.
 */
import type { Step } from '../../core/types';
import {
  CHECK,
  FROM_SKODA,
  confirm,
  fitNew,
  fx,
  install,
  liftTo,
  numbered,
  put,
  quiz,
  remove,
  torque,
  use,
  wait,
} from '../helpers';

const SUMP_BOLTS = numbered('bottom.sumpBolt', 18);
const GEARBOX_BOLTS = numbered('bottom.gearboxBolt', 3);
const FLANGE_BOLTS = numbered('bottom.flangeBolt', 6);
const PUMP_BOLTS = numbered('bottom.pumpBolt', 3);

export const OIL_STEPS: Step[] = [
  // ---- removal ----------------------------------------------------------------
  {
    id: 'crankSprocketOff',
    phase: 'oelAus',
    title: 'Kurbelwellenrad ausbauen',
    summary: 'Kurbelwellenstopp abnehmen, Rad gegenhalten, Zentralschraube lösen und Rad abziehen.',
    why: 'Hier beginnt die Ölseite (Tausch vorbeugend, nicht vorgeschrieben). Das Rad sitzt vor dem vorderen Dichtflansch – ohne Ausbau kommt der Flansch nicht über den Zapfen.',
    warnings: [
      'Der Kurbelwellenstopp ist kein Gegenhalter – nimm das passende Gegenhaltewerkzeug.',
      'Kurbelwelle nicht verdrehen. Dorn 3359 und Stift T10492 bleiben stecken.',
      'Die Zentralschraube ist ein Einwegteil.',
    ],
    specs: [
      { label: 'Gegenhalter', value: '3415 (T30004)' },
      { label: 'Zentralschraube war angezogen mit', value: '180 Nm + 135° – entsprechend schwer löst sie sich' },
    ],
    sources: ['skodaRlf', 'own'],
    lift: 'mid',
    tasks: [
      remove('crankSprocketOff.lock', 'Kurbelwellenstopp T10490 abnehmen', 'lockSet', 'timing.crankLock'),
      use('crankSprocketOff.hold', 'Gegenhalter 3415 am Kurbelwellenrad ansetzen', 'counterHold', 'timing.crankSprocket'),
      remove('crankSprocketOff.bolt', 'Zentralschraube lösen und entsorgen', 'xzn', 'timing.crankBolt'),
      remove('crankSprocketOff.sprocket', 'Kurbelwellenrad abziehen', 'hand', 'timing.crankSprocket'),
      liftTo('crankSprocketOff.lift', 'Bühne ganz hochfahren', 'up'),
    ],
  },
  {
    id: 'sumpOff',
    phase: 'oelAus',
    title: 'Ölwanne ausbauen',
    summary: 'Stecker und Dämmschale ab, drei Getriebeschrauben und 18 Wannenschrauben lösen, Wanne absenken.',
    why: 'Ölpumpe und Ölpumpenriemen liegen in der Ölwanne.',
    warnings: [
      'Erst alle drei Getriebeschrauben heraus – wer mit Schraube hebelt, bricht den Alu-Guss.',
      'Keinen Schraubendreher zwischen die Dichtflächen treiben, höchstens leichte Schläge mit dem Gummihammer.',
      'Die Wanne nie am Kabel des Ölstandsgebers hängen lassen.',
    ],
    specs: [{ label: 'Werkzeug Getriebeschrauben', value: 'langer Innensechskant T10058' }],
    sources: ['skodaRlf', 'secondary'],
    lift: 'up',
    tasks: [
      install('sumpOff.pan', 'Ölauffangwanne für das Restöl unterstellen', 'hand', 'workshop.oilDrainPan'),
      remove('sumpOff.plug', 'Stecker am Ölstandsgeber G266 abziehen', 'hand', 'bottom.sensorPlug'),
      remove('sumpOff.insulation', 'Dämmschale der Ölwanne abclipsen', 'hand', 'bottom.sumpInsulation'),
      remove('sumpOff.gearbox', 'Drei Schrauben zum Getriebe herausdrehen', 'allen', GEARBOX_BOLTS, {
        hint: 'Die drei werden gern vergessen – sie sitzen am Getriebeende der Wanne.',
      }),
      remove('sumpOff.bolts', '18 Wannenschrauben über Kreuz lösen', 'ratchet', SUMP_BOLTS, {
        hint: 'Vier davon sitzen am Riemenende und gehen in den Dichtflansch.',
      }),
      remove('sumpOff.sump', 'Wanne aus der Dichtung lösen und absenken', 'hand', 'bottom.sump'),
      install('sumpOff.bench', 'Ölwanne auf die Werkbank legen', 'hand', 'bottom.benchSump'),
      remove('sumpOff.baffle', 'Schwallblech entnehmen', 'hand', 'bottom.baffle'),
    ],
  },
  {
    id: 'flangeOff',
    phase: 'oelAus',
    title: 'Vorderen Dichtflansch ausbauen',
    summary: 'Sechs Flanschschrauben lösen und den Flansch mit Wellendichtring abziehen.',
    why: 'Dahinter liegen Antriebsrad und Riemen der Ölpumpe. Beim Riemenwechsel ist der Flansch immer neu fällig.',
    warnings: [
      'Lauffläche am Kurbelwellenzapfen und Dichtfläche am Block nicht zerkratzen.',
      'Gemeint ist der vordere Flansch auf der Riemenseite – er hat kein Geberrad.',
    ],
    specs: [{ label: 'Flanschschrauben in den Block', value: `6 (nach Abbildung im Škoda-Leitfaden; ${CHECK})` }],
    sources: ['skodaRlf', 'conti81'],
    lift: 'up',
    tasks: [
      remove('flangeOff.bolts', 'Sechs Flanschschrauben über Kreuz lösen', 'torx', FLANGE_BOLTS),
      remove('flangeOff.flange', 'Dichtflansch abziehen und entsorgen', 'hand', 'bottom.frontFlange'),
    ],
  },
  {
    id: 'oilPumpOff',
    phase: 'oelAus',
    title: 'Ölpumpe und alten Riemen ausbauen',
    summary: 'Drei Pumpenschrauben lösen, Pumpe abnehmen, Riemen, Dichtring und Passhülsen entfernen.',
    why: 'Der Riemen läuft ohne Spanner: Seine Spannung entsteht allein durch die Lage der Pumpe.',
    warnings: [
      'Die Schraube am Ölpumpenrad niemals lösen!',
      'Pumpenschrauben, Dichtring und Passhülsen werden erneuert.',
    ],
    specs: [{ label: 'Antrieb', value: 'Öl- und Vakuumpumpe in einem Gehäuse, Zahnriemen im Ölbad' }],
    sources: ['skodaRlf', 'ssp', 'conti81'],
    lift: 'up',
    tasks: [
      quiz(
        'oilPumpOff.quiz',
        'Finger weg – wovon?',
        'Welche Schraube darfst du beim Ausbau der Ölpumpe auf keinen Fall lösen?',
        [
          'Die Schraube am Zahnriemenrad der Ölpumpe',
          'Die Befestigungsschraube am ausladenden Arm der Pumpe',
          'Die beiden Schrauben auf der gegenüberliegenden Gehäuseseite',
        ],
        0,
        'Die drei Schrauben, die die Pumpe am Block halten, kommen heraus. Das Pumpenrad bleibt unangetastet auf seiner Welle – seine Schraube wird nicht gelöst.',
      ),
      remove('oilPumpOff.bolts', 'Drei Pumpenschrauben herausdrehen', 'torx', PUMP_BOLTS),
      remove('oilPumpOff.pump', 'Ölpumpe abnehmen, Riemen vom Rad heben', 'hand', 'bottom.oilPump'),
      remove('oilPumpOff.belt', 'Alten Riemen über den Zapfen abziehen', 'hand', 'bottom.oilBelt', {
        hint: 'Auf Risse und fehlende Zähne prüfen. Abrieb gehört nicht ins Ansaugsieb.',
      }),
      remove('oilPumpOff.seals', 'Dichtring und Passhülsen entnehmen', 'hand', ['bottom.pumpGasket', 'bottom.dowelSleeves']),
    ],
  },
  {
    id: 'clean',
    phase: 'oelAus',
    title: 'Dichtflächen reinigen',
    summary: 'Alte Dichtmittelreste an Block und Wanne vollständig entfernen und entfetten.',
    why: 'Flüssigdichtung hält nur auf sauberem, fettfreiem Metall. Reste führen zu Lecks, Krümel verstopfen das Ansaugsieb.',
    warnings: [
      'Handschuhe und Schutzbrille tragen – Dichtungsentferner ist aggressiv.',
      'Offenen Motor abdecken, damit nichts hineinfällt.',
    ],
    specs: [
      { label: 'Block', value: 'Flachschaber und chemischer Entferner' },
      { label: 'Ölwanne', value: 'rotierende Kunststoffbürste' },
    ],
    sources: ['skodaRlf', 'secondary'],
    lift: 'up',
    tasks: [
      confirm('clean.cover', 'Offenen Motor gegen Schmutz abdecken'),
      remove('clean.block', 'Dichtmittelreste am Motorblock entfernen', 'scraper', 'bottom.residueBlock', {
        interaction: { type: 'hold', seconds: 3, label: 'Dichtfläche am Block wird gereinigt' },
      }),
      remove('clean.sump', 'Dichtfläche der Ölwanne säubern', 'scraper', 'bottom.residueSump', {
        interaction: { type: 'hold', seconds: 3, label: 'Dichtfläche der Wanne wird gereinigt' },
      }),
      confirm('clean.degrease', 'Entfetten, Abdeckung weg, Ansaugsieb prüfen', 'scraper'),
    ],
  },

  // ---- refitting --------------------------------------------------------------
  {
    id: 'oilPumpOn',
    phase: 'oelEin',
    title: 'Neuen Riemen und Ölpumpe einbauen',
    summary: 'Passhülsen und Dichtring neu, Riemen auflegen, Pumpe einhängen und festziehen.',
    why: 'Die Passhülsen legen den Abstand zur Kurbelwelle fest – und damit die Spannung des Riemens.',
    warnings: [
      'Den neuen Riemen nicht knicken, nicht verdrehen und an keiner Kante beschädigen.',
      'Fehlt eine Passhülse, sitzt die Pumpe schief und der Riemen läuft falsch.',
    ],
    specs: [
      { label: '3 Pumpenschrauben', value: 'neu, 10 Nm + 180° (Škoda-Leitfaden)' },
      { label: 'Abweichend laut ContiTech', value: `Innen-Torx 12 Nm + 180°, Außensechskant 10 Nm + 180° (${CHECK})` },
      { label: 'Herkunft der Werte', value: 'Škoda-Leitfaden zum gleichen Motor bzw. Riemenhersteller' },
    ],
    sources: ['skodaRlf', 'conti81', 'ssp'],
    lift: 'up',
    tasks: [
      fitNew('oilPumpOn.seals', 'Neue Passhülsen und neuen Dichtring einsetzen', 'hand', [
        'bottom.dowelSleeves',
        'bottom.pumpGasket',
      ]),
      use('oilPumpOn.route', 'Riemen auflegen, dann Pumpe einhängen', 'hand', ['bottom.oilBelt', 'bottom.oilPump'], {
        interaction: { type: 'route', drives: 'oilBeltProgress' },
        then: [put('bottom.oilBelt', 'new'), put('bottom.oilPump')],
        hint: 'Erst über den Zapfen auf das Kurbelwellenrad, dann um das Pumpenrad. Ein paar Milliliter Öl in die Saugseite verhindern den Trockenlauf (Werkstattpraxis).',
      }),
      fitNew('oilPumpOn.bolts', 'Drei neue Pumpenschrauben ansetzen', 'torx', PUMP_BOLTS),
      torque('oilPumpOn.torque', 'Pumpenschrauben mit 10 Nm + 180° anziehen', PUMP_BOLTS, 10, 180),
    ],
  },
  {
    id: 'flangeOn',
    phase: 'oelEin',
    title: 'Neuen Dichtflansch montieren',
    summary: 'Führungshülse aufstecken, Dichtraupe auftragen, Flansch innerhalb von 5 Minuten montieren.',
    why: 'Der Flansch dichtet die Kurbelwelle und die Stirnseite ab. Die Hülse führt die Dichtlippe unbeschädigt auf den Zapfen.',
    warnings: [
      'Dichtlippe nicht berühren, nicht ölen und nicht fetten.',
      'Ab dem Auftragen der Dichtraupe läuft die Frist: höchstens 5 Minuten bis zur Montage.',
      'Einmal angesetzt, den Flansch nicht wieder abziehen oder verschieben.',
    ],
    specs: [
      { label: 'Dichtraupe', value: '2–3 mm, innen an den Schraubaugen entlang' },
      { label: 'Flanschschrauben', value: '13 Nm, über Kreuz in Stufen' },
      { label: 'Flanschschrauben erneuern?', value: `im Škoda-Leitfaden nicht angegeben, Händler empfehlen neue (${CHECK})` },
      { label: 'Dichtmittel', value: 'Silikon-Dichtmittel laut Teilekatalog; Verfallsdatum prüfen' },
      FROM_SKODA,
    ],
    sources: ['skodaRlf', 'conti81', 'secondary'],
    lift: 'up',
    tasks: [
      install('flangeOn.sleeve', 'Führungshülse T10053/1 aufstecken', 'assemblyTool', 'bottom.guideSleeve'),
      install('flangeOn.bench', 'Neuen Flansch auf der Werkbank bereitlegen', 'hand', 'bottom.benchFlange'),
      quiz(
        'flangeOn.quiz',
        'Wie viel Dichtmittel?',
        'Warum darf die Dichtraupe nicht dicker als etwa 3 mm sein?',
        [
          'Überschüssiges Dichtmittel quillt nach innen und kann das Ansaugsieb der Ölpumpe verstopfen',
          'Eine dicke Raupe härtet zu schnell aus und wird dann rissig wie Glas',
          'Das ist nur eine Sparmaßnahme – mehr dichtet immer besser',
        ],
        0,
        'Was beim Anziehen herausgedrückt wird, kann sich lösen und im Ölsieb landen. Dann fehlt Öldruck – ein Motorschaden durch „viel hilft viel“.',
      ),
      use('flangeOn.bead', 'Dichtraupe 2–3 mm auf den Flansch ziehen', 'sealantGun', 'bottom.benchFlange', {
        interaction: { type: 'hold', seconds: 4, label: 'Dichtraupe gleichmäßig ziehen' },
        then: [fx('flangeBead', 1)],
      }),
      remove('flangeOn.take', 'Flansch aufnehmen – die 5 Minuten laufen', 'hand', 'bottom.benchFlange'),
      fitNew('flangeOn.flange', 'Flansch über die Hülse gerade aufschieben', 'assemblyTool', 'bottom.frontFlange', {
        hint: 'So weit schieben, bis die Passstifte in den Bohrungen des Blocks sitzen. Nicht verkanten.',
      }),
      remove('flangeOn.sleeveOff', 'Führungshülse abnehmen', 'assemblyTool', 'bottom.guideSleeve'),
      install('flangeOn.bolts', 'Sechs Schrauben bis zur Anlage eindrehen', 'torx', FLANGE_BOLTS),
      torque('flangeOn.torque', 'Flansch über Kreuz mit 13 Nm anziehen', FLANGE_BOLTS, 13, undefined, {
        then: [fx('flangeBead', 0, 0)],
        hint: 'In Stufen und abwechselnd gegenüberliegende Schrauben. Die vier unteren Schrauben folgen mit der Ölwanne.',
      }),
    ],
  },
  {
    id: 'sumpOn',
    phase: 'oelEin',
    title: 'Ölwanne mit neuer Dichtraupe ansetzen',
    summary: 'Schwallblech einlegen, Raupe auftragen und die Wanne innerhalb von 5 Minuten ansetzen.',
    why: 'Die Wanne hat keine Formdichtung. Dicht wird sie nur durch eine durchgehende Raupe auf sauberer Fläche.',
    warnings: [
      'Raupe ohne Unterbrechung, innen an den Schraubenlöchern vorbei; am Dichtflansch besonders sorgfältig.',
      'Nach dem Auftragen höchstens 5 Minuten bis zum Ansetzen.',
    ],
    specs: [{ label: 'Dichtraupe', value: '2–3 mm' }],
    sources: ['skodaRlf'],
    lift: 'up',
    tasks: [
      install('sumpOn.baffle', 'Schwallblech einlegen', 'hand', 'bottom.baffle'),
      use('sumpOn.bead', 'Dichtraupe 2–3 mm um die Wanne ziehen', 'sealantGun', 'bottom.benchSump', {
        interaction: { type: 'hold', seconds: 5, label: 'Dichtraupe umlaufend ziehen' },
        then: [fx('sealantBead', 1)],
      }),
      remove('sumpOn.take', 'Wanne von der Werkbank holen', 'hand', 'bottom.benchSump'),
      install('sumpOn.sump', 'Wanne ansetzen, bündig zum Getriebe ausrichten', 'hand', 'bottom.sump'),
      install('sumpOn.bolts', '18 Wannenschrauben eindrehen', 'ratchet', SUMP_BOLTS),
      install('sumpOn.gearbox', 'Drei Getriebeschrauben ansetzen', 'allen', GEARBOX_BOLTS),
    ],
  },
  {
    id: 'sumpTorque',
    phase: 'oelEin',
    title: 'Ölwanne in drei Stufen anziehen',
    summary: 'Erst 1–18 mit 5 Nm, dann die Getriebeschrauben mit 40 Nm, zuletzt 1–18 mit 13 Nm.',
    why: 'So legt sich die Wanne zuerst an den Block an, richtet sich dann am Getriebe aus und wird erst danach endfest. In anderer Reihenfolge steht sie unter Spannung und wird undicht.',
    warnings: [
      'Reihenfolge der Schrauben 1–18 einhalten.',
      'Nach dem Anziehen die Wanne nicht mehr verschieben.',
    ],
    specs: [
      { label: 'Stufe 1', value: 'Schrauben 1–18: 5 Nm' },
      { label: 'Stufe 2', value: 'Getriebeschrauben: 40 Nm' },
      { label: 'Stufe 3', value: 'Schrauben 1–18: 13 Nm' },
      { label: 'Wannenschrauben erneuern?', value: `kein Erneuerungsvermerk gefunden (${CHECK})` },
      FROM_SKODA,
    ],
    sources: ['skodaRlf'],
    lift: 'up',
    tasks: [
      torque('sumpTorque.stage1', 'Stufe 1: Schrauben 1–18 mit 5 Nm', SUMP_BOLTS, 5, undefined, { ordered: true }),
      torque('sumpTorque.stage2', 'Stufe 2: Getriebeschrauben mit 40 Nm', GEARBOX_BOLTS, 40),
      torque('sumpTorque.stage3', 'Stufe 3: Schrauben 1–18 mit 13 Nm', SUMP_BOLTS, 13, undefined, {
        ordered: true,
        then: [fx('sealantBead', 0, 0)],
      }),
    ],
  },
  {
    id: 'sumpFinish',
    phase: 'oelEin',
    title: 'Anschlüsse, neue Ablassschraube, Aushärten',
    summary: 'Stecker und Dämmschale montieren, neue Ablassschraube einsetzen, Dichtmittel aushärten lassen.',
    why: 'Frisches Dichtmittel braucht Zeit. Zu früh eingefülltes Öl unterwandert die Raupe.',
    warnings: [
      'Öl frühestens 30 Minuten nach der Wannenmontage einfüllen.',
      'Altöl und Filter fachgerecht entsorgen.',
    ],
    specs: [
      { label: 'Neue Ablassschraube', value: '30 Nm' },
      { label: 'Aushärtezeit vor dem Befüllen', value: 'ca. 30 Minuten' },
      FROM_SKODA,
    ],
    sources: ['skodaRlf', 'secondary'],
    lift: 'up',
    tasks: [
      install('sumpFinish.plug', 'Stecker G266 aufstecken, bis er rastet', 'hand', 'bottom.sensorPlug'),
      install('sumpFinish.insulation', 'Dämmschale der Ölwanne einclipsen', 'hand', 'bottom.sumpInsulation'),
      fitNew('sumpFinish.drain', 'Neue Ölablassschraube eindrehen', 'ratchet', 'bottom.drainPlug'),
      torque('sumpFinish.drainTorque', 'Ablassschraube mit 30 Nm anziehen', 'bottom.drainPlug', 30),
      remove('sumpFinish.pan', 'Altöl wegbringen und entsorgen', 'hand', 'workshop.oilDrainPan', {
        then: [fx('oilPanFill', 0)],
      }),
      wait('sumpFinish.cure', 'Dichtmittel 30 Minuten aushärten lassen', 6, 'Zeitraffer: 30 Minuten Aushärtezeit', {
        hint: 'In der Werkstatt arbeitest du in dieser Zeit am Steuertrieb weiter – eingefüllt wird ohnehin erst ganz am Ende.',
      }),
      liftTo('sumpFinish.lift', 'Bühne auf Radhöhe fahren', 'mid'),
    ],
  },
  {
    id: 'crankSprocketOn',
    phase: 'oelEin',
    title: 'Kurbelwellenrad mit neuer Schraube montieren',
    summary: 'Rad aufschieben, neue Zentralschraube mit 180 Nm + 135° anziehen, Kurbelwelle wieder arretieren.',
    why: 'Diese Schraube hält den gesamten Steuertrieb. Nur Moment plus Drehwinkel bringen die nötige Vorspannkraft.',
    warnings: [
      'Kontaktflächen ölfrei, Gewinde und Bund der neuen Schraube nicht ölen.',
      'Mit dem Gegenhalter halten – niemals mit dem Kurbelwellenstopp.',
      'Den Drehwinkel messen, nicht schätzen.',
    ],
    specs: [
      { label: 'Zentralschraube', value: 'neu, 180 Nm + 135° (Winkel auch in 90° + 45°)' },
      { label: 'Gegenhalter', value: '3415 (T30004)' },
      FROM_SKODA,
    ],
    sources: ['skodaRlf'],
    lift: 'mid',
    tasks: [
      install('crankSprocketOn.sprocket', 'Kurbelwellenrad aufschieben', 'hand', 'timing.crankSprocket', {
        hint: 'Es passt nur in einer Stellung auf die Kurbelwelle.',
      }),
      fitNew('crankSprocketOn.bolt', 'Neue Zentralschraube trocken ansetzen', 'hand', 'timing.crankBolt'),
      use('crankSprocketOn.hold', 'Gegenhalter 3415 ansetzen', 'counterHold', 'timing.crankSprocket'),
      torque('crankSprocketOn.torque', '180 Nm, dann 135° weiterdrehen', 'timing.crankBolt', 180, 135),
      install('crankSprocketOn.lock', 'T10490 wieder setzen – Stift in den neuen Flansch', 'lockSet', 'timing.crankLock'),
    ],
  },
];
