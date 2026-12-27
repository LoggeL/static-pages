import { planChange } from './catalog';
import { bareHub, DOOR, stock, supported, togglePart, WHEEL, type Catalog, type GarageState } from './session';
import type { SandboxPreset, SandboxView } from './ui';

export const SCENES: SandboxView['presets'] = [
  { id: 'stock', title: 'Komplett', detail: 'Alle Teile eingebaut, dein Design bleibt.' },
  { id: 'engine', title: 'Unter der Haube', detail: 'Haube offen und Motorabdeckung ab.' },
  { id: 'brakes', title: 'Bremse vorn', detail: 'Beide Vorderräder liegen neben der Bühne.' },
  { id: 'timing', title: 'Offener Steuertrieb', detail: 'Zahnriemen und Rollen zum Durchdrehen freigelegt.' },
  { id: 'strip', title: 'Rohbau', detail: 'Räder, Anbauteile und Innenraum zerlegt. Bau ihn wieder auf.' },
];

type Motion =
  | { kind: 'part'; ids: string[]; remove: boolean }
  | { kind: 'support'; fit: boolean }
  | { kind: 'lift'; to: GarageState['lift'] };
export interface Operation { next: GarageState; motions: Motion[] }

function independent(catalog: Catalog, id: string, ids: string[]): boolean {
  const part = catalog.get(id);
  const isSmall = (k?: string) => k === 'bolt' || k === 'nut';
  if (!isSmall(part?.kind)) return false;
  return ids.every(i => isSmall(catalog.get(i)?.kind) && !part?.needs?.includes(i) && !catalog.get(i)?.needs?.includes(id));
}

/** Resolve the access path once. Each step is reversible, including attached controls and hinges. */
export function assemble(catalog: Catalog, current: GarageState, ids: string[]): Operation {
  let next = current;
  const motions: Motion[] = [];
  if (current.lift === 'down' && ids.some(id => WHEEL.test(id) || catalog.get(id)?.zone === 'bottom')) {
    next = { ...next, lift: ids.some(id => catalog.get(id)?.zone === 'bottom') ? 'up' : 'mid' };
    motions.push({ kind: 'lift', to: next.lift });
  }
  for (const id of ids) {
    if (!catalog.has(id)) continue;
    const before = supported(next.removed);
    next = togglePart(next, id);
    const after = supported(next.removed);
    if (!before && after) motions.push({ kind: 'support', fit: true });
    const remove = next.removed.has(id);
    const prev = motions.at(-1);
    // Fasteners with no dependency on each other can spin out together in assisted mode.
    if (prev?.kind === 'part' && prev.remove === remove && prev.ids.length < 6 && independent(catalog, id, prev.ids)) {
      prev.ids.push(id);
    } else {
      motions.push({ kind: 'part', ids: [id], remove });
    }
    if (before && !after) motions.push({ kind: 'support', fit: false });
  }
  return { next, motions };
}

export function doors(catalog: Catalog, state: GarageState): Operation {
  const available = [...catalog.keys()].filter(id => DOOR.test(id) && !state.removed.has(id.replace('door', 'doorCarrier')));
  const open = available.some(id => !state.removed.has(id));
  const ids = available.filter(id => open !== state.removed.has(id) && planChange(catalog, state.removed, id).length === 1);
  const next = ids.reduce(togglePart, state);
  return { next, motions: ids.length ? [{ kind: 'part', ids, remove: open }] : [] };
}

const STARTS: Record<SandboxPreset, string[]> = {
  stock: [],
  engine: ['car.hood', 'car.engineCover'],
  brakes: ['car.wheelFR', 'car.wheelFL'],
  timing: ['timing.upperCover', 'timing.lowerCover', 'timing.mountBracket'],
  strip: [
    'car.wheelFR', 'car.wheelFL', 'car.wheelRR', 'car.wheelRL', 'car.hood', 'car.engineCover',
    'car.frontBumper', 'car.rearBumper', 'car.headlightR', 'car.headlightL', 'car.frontFenderR', 'car.frontFenderL',
    'car.grille', 'car.doorCarrierFL', 'car.doorCarrierFR', 'car.doorCarrierRL', 'car.doorCarrierRR',
    'car.seatFL', 'car.seatFR', 'car.airbox', 'bottom.undertray', 'car.tailgate', 'car.parcelShelf',
  ],
};

export function sceneState(catalog: Catalog, current: GarageState, id: SandboxPreset): GarageState {
  let next: GarageState = { ...stock(), finish: current.finish };
  for (const part of STARTS[id]) {
    if (!catalog.has(part) || next.removed.has(part)) continue;
    next = planChange(catalog, next.removed, part).reduce(togglePart, next);
  }
  if (bareHub(next.removed)) next = { ...next, lift: 'mid' };
  return next;
}
