/** The free workshop uses the actual model handles. Guided tasks and their order remain independent. */
import type { PartDef, PartHandle, PartId, PartKind, Procedure, ToolId } from '../core/types';
import type { FreeInfo, FreePart, Zone } from './parts';

type Catalog = ReadonlyMap<PartId, FreeInfo>;

// Finished catalogues are immutable for the session. Index reverse edges once,
// because the HUD asks for a refit plan for every loose part on each refresh.
const behind = new WeakMap<Catalog, Map<PartId, PartId[]>>();

function reverseEdges(catalog: Catalog): Map<PartId, PartId[]> {
  const edges = new Map<PartId, PartId[]>();
  for (const [part, info] of catalog) {
    for (const blocker of info.needs ?? []) {
      if (accessOnly(blocker, part)) continue;
      const list = edges.get(blocker) ?? [];
      list.push(part);
      edges.set(blocker, list);
    }
  }
  return edges;
}

// Some assemblies can be dismantled further here than in the timing belt job.
// These edges supplement the shared physical obstructions, never the task order.
const additional: Record<string, string[]> = {
  'timing.auxTensioner': ['car.liner', 'bottom.undertray'],
  'timing.auxBelt': ['timing.auxTensioner'],
  'timing.egrScrew': ['car.liner'],
  'timing.egrNut': ['car.liner'],
  'timing.camBolt': ['timing.belt'],
  'timing.camFixScrew': ['timing.belt'],
  'timing.camSprocket': ['timing.belt', 'timing.camFixScrew', 'timing.camBolt'],
  'timing.hppNut': ['timing.belt'],
  'timing.hppSprocket': ['timing.belt', 'timing.hppNut'],
  'timing.valvePlug': ['timing.lowerCover'],
};

const labels: Record<string, string> = {
  'bottom.undertray': 'Unterfahrschutz',
  'bottom.sensorPlug': 'Stecker am Ölstandsgeber',
  'bottom.frontFlange': 'Dichtflansch vorn',
  'bottom.filterDrainScrew': 'Ablassschraube am Ölfilter',
  'bottom.oilPump': 'Öl- und Vakuumpumpe',
  'bottom.dowelSleeves': 'Passhülsen der Ölpumpe',
  'bottom.oilBelt': 'Zahnriemen der Ölpumpe',
  'car.coolantCap': 'Deckel am Ausgleichsbehälter',
  'car.coolantTank': 'Ausgleichsbehälter',
  'car.coolantTankPlug': 'Stecker am Ausgleichsbehälter',
  'car.coolantHoseClip': 'Klammer am Kühlerschlauch',
  'car.washerNeck': 'Einfüllrohr der Waschanlage',
  'car.batteryClamp': 'Batterieklemme (Minus)',
  'timing.g505PipeScrew': 'Schraube der Druckleitung',
  'timing.g505Screw': 'Schraube am G505',
  'timing.g505Plug': 'Stecker am G505',
  'timing.g505': 'Differenzdruckgeber G505',
  'timing.auxBracket': 'Spannvorrichtung des Nebenantriebs',
  'timing.auxTensioner': 'Spannarm des Nebenantriebs',
  'timing.valvePlug': 'Stecker am Kühlmittelventil',
  'timing.damper': 'Schwingungsdämpfer',
  'timing.belt': 'Zahnriemen',
  'timing.crankSprocket': 'Kurbelwellenrad',
};

const details: Record<string, string> = {
  'car.hood': 'Die Gasfeder hält die Haube geöffnet. Darunter liegen Motor, Luftfilter und Batterie.',
  'timing.oilFillCap': 'Durch die Aussparung in der Abdeckung kommst du direkt an den Deckel.',
  'timing.dipstick': 'Zieh am gelben Ring. Am unteren Ende des Stabs siehst du die beiden Markierungen für den Ölstand.',
  'car.engineCover': 'Die Abdeckung sitzt auf Haltern über dem Zylinderkopf.',
  'car.coolantTank': 'Der Behälter schwenkt mit den angeschlossenen Schläuchen über den Motor.',
  'car.coolantHose': 'Die Metallklammer hält den Schlauch am unteren Anschluss des Kühlers.',
  'car.fuelFilter': 'Die Leitungen bleiben am Filter, wenn er zur Seite wandert.',
  'car.fuelLineA': 'Mit ausgeclipster Leitung kann der Ausgleichsbehälter zur Seite schwenken.',
  'car.fuelLineB': 'Der Halter fixiert die Kraftstoffleitung am Filter.',
  'car.wheelFR': 'Hinter dem Rad liegen die Bremse und der Zugang zum Riementrieb.',
  'car.liner': 'Die Schale trennt den Radkasten vom Nebenantrieb.',
  'car.batteryClamp': 'Das Massekabel verbindet den Minuspol mit der Karosserie.',
  'timing.upperCover': 'Hier liegen die Zahnräder der Nockenwelle und der Hochdruckpumpe.',
  'timing.lowerCover': 'Hinter dieser Schale sitzt das Kurbelwellenrad.',
  'timing.mountBracket': 'Die mittlere Schraube bleibt beim Herausnehmen in der Stütze.',
  'timing.bracketBolt2': 'Die gelöste Schraube fährt mit der Motorstütze heraus.',
  'timing.engineMount': 'Das rechte Motorlager verbindet die Motorstütze mit der Karosserie.',
  'timing.g495': 'Der Temperaturfühler steckt im Abgasstrom. Beim Lösen dreht sich die Mutter um den Fühler.',
  'timing.g505': 'Die Druckleitung ist zusätzlich am oberen Riemenschutz befestigt.',
  'timing.damper': 'Auf dem Außenring läuft der Keilrippenriemen.',
  'timing.auxTensioner': 'Der Spannarm schwenkt gegen die Feder und gibt den Keilrippenriemen frei.',
  'timing.camBolt': 'In der freien Werkstatt lässt sich die Zentralschraube ganz herausdrehen.',
  'timing.auxBelt': 'Dieser Riemen treibt Generator und Klimakompressor an.',
  'timing.belt': 'Der Riemen hat 145 Zähne und verbindet die Kurbelwelle mit der Nockenwelle und der Hochdruckpumpe.',
  'timing.camSprocket': 'Durch die Aussparungen im Rad siehst du die Nabe der Nockenwelle.',
  'timing.crankSprocket': 'Das kleine Zahnrad unten an der Kurbelwelle treibt den Zahnriemen an.',
  'timing.hppSprocket': 'Über dieses Rad treibt der Zahnriemen die Hochdruckpumpe der Einspritzanlage an.',
  'timing.tensioner': 'Am gelben Zeiger liest du die Stellung der Spannrolle ab.',
  'timing.waterPump': 'Das Laufrad der Kühlmittelpumpe sitzt hinter dem Riemenrad.',
  'bottom.undertray': 'Sechs Schrauben halten die Abdeckung unter dem Motor.',
  'bottom.drainPlug': 'Unter dem Schraubenkopf sitzt der Dichtring der Ölablassschraube.',
  'bottom.filterElement': 'Das gefaltete Filterpapier sitzt im Gehäuse über dem Deckel.',
  'bottom.sump': 'Hinter der Ölwanne siehst du das Schwallblech und den Ansaugbereich der Ölpumpe.',
  'bottom.frontFlange': 'Der Dichtflansch sitzt unmittelbar hinter dem Kurbelwellenrad.',
  'bottom.oilBelt': 'Dieser zweite Zahnriemen läuft im Öl und treibt die Ölpumpe an.',
};

const coverClip = /^timing\.coverClip[123]$/;
const mountBolt = /^timing\.mountBolt[1-5]$/;
const wheelBolt = /^car\.wheelBolt([1-5])$/;

function zoneFor({ module, id }: PartDef): Zone {
  if (id === 'car.hood') return 'body';
  if (/^car\.(wheel|liner)/.test(id)) return 'wheels';
  if (module === 'bottom' || id.startsWith('car.coolantHose')) return 'bottom';
  if (module === 'timing' && !/^timing\.(oilFillCap|dipstick|g49|g50|egr|mount|bracket|engineMount)/.test(id)) return 'timing';
  return 'engine';
}

function freeLabel({ id, label }: PartDef): string {
  const bolt = wheelBolt.exec(id);
  if (bolt) return `Radschraube ${bolt[1]} vorn rechts`;
  if (mountBolt.test(id)) return `Motorlagerschraube ${id.slice(-1)}`;
  if (id.startsWith('bottom.gearboxBolt')) return `Ölwannenschraube am Getriebe ${id.slice(-1)}`;
  if (coverClip.test(id)) return `Clip am Riemenschutz ${id.slice(-1)}`;
  return labels[id] ?? label;
}

function defaultTool(id: string, kind: PartKind): ToolId {
  if (id.startsWith('bottom.flangeBolt') || id.startsWith('bottom.sumpBolt')) return 'torx';
  if (id === 'bottom.filterCap' || kind === 'bolt' || kind === 'nut') return 'ratchet';
  return 'hand';
}

/** Only actionable parts make it into the tray. Check markers, bench duplicates,
 * special tools, ignition and lift controls are managed outside this catalogue. */
export function makeCatalog(defs: PartDef[], handles: PartHandle[], procedure: Procedure): Map<string, FreeInfo> {
  const catalog = new Map<string, FreeInfo>();
  const byId = new Map(defs.map((def) => [def.id, def]));
  const tools = new Map<string, ToolId>();
  for (const step of procedure.steps) {
    for (const task of step.tasks) {
      if (task.each === 'remove') for (const id of task.targets) tools.set(id, task.tool);
    }
  }

  for (const handle of handles) {
    const { id } = handle;
    const def = byId.get(id);
    const extra = (handle as Partial<FreePart>).free;
    if (def?.initial === 'removed') continue;
    if (extra) {
      const kind = extra.hinge || handle.hideWhenRemoved === false ? 'control' : extra.kind ?? def?.kind ?? 'component';
      const needs = [...(extra.needs ?? [])];
      // The hood might have been closed after removing e.g. the fuse box lid.
      if (extra.zone === 'engine') needs.unshift('car.hood');
      catalog.set(id, { ...extra, kind, needs, tool: extra.tool ?? defaultTool(id, kind) });
      continue;
    }
    if (!def || def.kind === 'tool' || def.module === 'workshop') continue;
    if (def.kind === 'check' && id !== 'timing.dipstick') continue;
    if (def.kind === 'control' && !coverClip.test(id)) continue;

    const hinge = id === 'car.hood' || coverClip.test(id);
    const zone = zoneFor(def);
    const retained = hinge || handle.hideWhenRemoved === false || id === 'timing.dipstick' || id === 'timing.auxTensioner';
    const needs = [...(procedure.blockedBy[id] ?? []), ...(additional[id] ?? [])];
    if ((zone === 'engine' && !id.startsWith('timing.egr')) || needs.includes('car.engineCover')) needs.unshift('car.hood');
    const info: FreeInfo = {
      label: freeLabel(def),
      zone,
      kind: retained ? 'control' : def.kind,
      tool: wheelBolt.test(id) ? 'ratchet' : tools.get(id) ?? defaultTool(id, def.kind),
      needs,
      hinge,
      detail: details[id],
    };
    catalog.set(id, info);
  }
  // Shared obstruction lists can refer to tools that aren't installed or
  // optional assemblies. Never make a player find a non-existent blocker.
  for (const [id, info] of catalog) {
    info.needs = [...new Set(info.needs)].filter((part) => part !== id && catalog.has(part));
  }
  behind.set(catalog, reverseEdges(catalog));
  return catalog;
}

/** German verbs match what actually happens to a retained or loose part. */
export function actionLabel(id: string, info: FreeInfo, removed: boolean): string {
  if (id === 'timing.auxTensioner') return removed ? 'Spannen' : 'Entlasten';
  if (id === 'timing.bracketBolt2') return removed ? 'Anziehen' : 'Lösen';
  if (id === 'timing.dipstick') return removed ? 'Einstecken' : 'Herausziehen';
  if (id.startsWith('car.window') && info.hinge) return removed ? 'Hochfahren' : 'Absenken';
  if (id.startsWith('car.backrest')) return removed ? 'Aufstellen' : 'Umklappen';
  if (info.hinge) return removed ? 'Schließen' : 'Öffnen';
  if (id === 'car.fuelFilter' || id === 'car.coolantTank') return removed ? 'Einsetzen' : 'Beiseitelegen';
  if (id === 'car.batteryClamp' || id === 'car.batteryPositive') return removed ? 'Anklemmen' : 'Abklemmen';
  if (id.endsWith('Cap')) return removed ? 'Aufschrauben' : 'Abschrauben';
  if (id.endsWith('Plug') && info.kind !== 'bolt') return removed ? 'Anstecken' : 'Abziehen';
  if (id === 'car.coolantHose') return removed ? 'Aufstecken' : 'Abziehen';
  if (id === 'car.coolantHoseClip') return removed ? 'Einsetzen' : 'Herausziehen';
  if (id === 'car.fuelLineA' || id === 'car.fuelLineB') return removed ? 'Einclipsen' : 'Ausclipsen';
  if (info.kind === 'control') return removed ? 'Befestigen' : 'Lösen';
  if (info.kind === 'bolt') return removed ? 'Eindrehen' : 'Herausdrehen';
  if (info.kind === 'nut') return removed ? 'Aufschrauben' : 'Abschrauben';
  if (info.kind === 'belt') return removed ? 'Auflegen' : 'Abnehmen';
  return removed ? 'Einbauen' : 'Ausbauen';
}

// Doors, hatches and the hood provide temporary access. Closing the hood can
// leave an air filter on the bench, but cannot go through the support bridge
// or through the tank/filter laid across the engine. A lock clip, by contrast,
// has to stay open until the part underneath it is back.
export function accessOnly(blocker: string, part: string): boolean {
  if (blocker === 'car.hood') {
    return !mountBolt.test(part) && !['car.hoodCarrier', 'car.coolantTank', 'car.fuelFilter', 'timing.dipstick'].includes(part);
  }
  if (blocker === 'car.tailgate') return part !== 'car.tailgateCarrier';
  if (/^car\.door[FR][LR]$/.test(blocker)) return part !== 'car.doorCarrier' + blocker.slice(-2);
  if (/^car\.doorCarrier[FR][LR]$/.test(blocker)) return part === 'car.seat' + blocker.slice(-2);
  return blocker === 'car.fuelDoor';
}

/** A hinge or its nested parts can only be moved when the assembly is on the car. */
function carrierFor(id: string): string | null {
  if (id === 'car.hood' || id === 'car.tailgate') return id + 'Carrier';
  const child = /^car\.(?:mirror|window|door)([FR]?[LR])$/.exec(id);
  return child ? 'car.doorCarrier' + child[1].padStart(2, 'F') : null;
}

/**
 * Return individual toggles, each exactly once, with the selected part last.
 * E.g. remove a wheel via its bolts, or refit a missing hub before the wheel.
 * Unknown IDs and impossible (cyclic) plans fail without any partial changes.
 */
export function planChange(catalog: Catalog, removed: ReadonlySet<string>, id: string): string[] {
  if (!catalog.has(id)) return [];
  let dependents = behind.get(catalog);
  const order: string[] = [];
  const active = new Set<string>();
  const changed = new Set<string>();
  const isOff = (key: string) => removed.has(key) !== changed.has(key);

  function visit(key: string, takeOff: boolean): boolean {
    if (isOff(key) === takeOff) return true;
    const info = catalog.get(key);
    if (!info || active.has(key) || changed.has(key)) return false;
    active.add(key);
    const carrier = carrierFor(key);
    if (carrier && isOff(carrier) && !visit(carrier, false)) return false;
    // On installation follow reverse edges first so a bolt cannot be
    // inserted into a missing component or hide an incomplete assembly.
    if (!takeOff) {
      dependents ??= reverseEdges(catalog);
      for (const missing of dependents.get(key) ?? []) {
        if (!visit(missing, false)) return false;
      }
    }
    for (const needed of info.needs ?? []) {
      if ((takeOff || accessOnly(needed, key)) && !visit(needed, true)) return false;
    }
    active.delete(key);
    changed.add(key);
    order.push(key);
    return true;
  }
  return visit(id, !removed.has(id)) ? order : [];
}
