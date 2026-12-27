import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PROCEDURE } from '../src/content/procedure';
import { PARTS, TOOL_IDS } from '../src/core/manifest';
import type { PartHandle } from '../src/core/types';
import { accessOnly, actionLabel, makeCatalog, planChange } from '../src/sandbox/catalog';
import type { FreeInfo, FreePart } from '../src/sandbox/parts';

const handle = (id: string): PartHandle => ({
  id,
  object: new Group(),
  anchor: new Vector3(),
  view: { dir: new Vector3(1, 0, 0), distance: 0.3 },
});

function extra(id: string, needs: string[] = [], options: Partial<FreeInfo> = {}): FreePart {
  return { ...handle(id), free: { label: id, zone: 'body', needs, ...options } };
}

// Stand in for the renderer here. Shared parts, obstructions and tool choices
// come from the production data. The fixtures represent the extra model hooks.
const stock = PARTS.map(({ id }) => handle(id));
const added = [
  extra('car.caliperFR', ['car.wheelFR'], { zone: 'wheels' }),
  extra('car.brakeDiscFR', ['car.caliperFR'], { zone: 'wheels' }),
  extra('car.doorFL', [], { hinge: true }),
  extra('car.doorCarrierFL', ['car.doorFL']),
  extra('car.mirrorL'),
  extra('car.windowFL', [], { hinge: true }),
  extra('car.seatFL', ['car.doorCarrierFL'], { zone: 'cabin' }),
  extra('car.hoodCarrier', ['car.hood']),
  extra('car.tailgate', [], { hinge: true }),
  extra('car.tailgateCarrier', ['car.tailgate']),
  extra('car.parcelShelf', ['car.tailgate'], { zone: 'cabin' }),
  extra('car.fuseBoxLid', ['car.hood'], { zone: 'engine' }),
  extra('car.relay1', ['car.fuseBoxLid'], { zone: 'engine' }),
];
const catalog = makeCatalog(PARTS, [...stock, ...added], PROCEDURE);

const toggle = (removed: Set<string>, id: string): void => {
  if (!removed.delete(id)) removed.add(id);
};

function change(removed: Set<string>, id: string): string[] {
  const plan = planChange(catalog, removed, id);
  for (const part of plan) toggle(removed, part);
  return plan;
}

describe('Free workshop inventory', () => {
  it('only offers mounted model parts, not tools, check markers, placeholders or separate controls', () => {
    const actual = makeCatalog(PARTS, [handle('car.hood'), handle('car.diagPort'), handle('car.ignition'),
      handle('timing.tensionPointer'), handle('timing.camLock'), handle('bottom.benchSump'),
      handle('workshop.liftButton'), handle('unknown')], PROCEDURE);
    expect([...actual.keys()]).toEqual(['car.hood']);
    expect(catalog.size).toBeGreaterThan(130);
    for (const [id, info] of catalog) {
      expect(TOOL_IDS).toContain(info.tool);
      expect(info.label).toBeTruthy();
      expect(actionLabel(id, info, true)).not.toBe(actionLabel(id, info, false));
      for (const required of info.needs ?? []) expect(catalog.has(required)).toBe(true);
    }
  });

  it('exposes extra part metadata without mutating its dependencies or requiring absent blockers', () => {
    const part = extra('car.lid', ['car.hood', 'car.hood', 'unknown']);
    const actual = makeCatalog(PARTS, [part, handle('car.hood')], PROCEDURE);
    expect(actual.get(part.id)?.needs).toEqual(['car.hood']);
    expect(part.free.needs).toEqual(['car.hood', 'car.hood', 'unknown']);
    expect(PROCEDURE.blockedBy['timing.crankSprocket']).toContain('timing.crankLock');
    expect(catalog.get('timing.crankSprocket')?.needs).not.toContain('timing.crankLock');
  });

  it('gives attached parts the right verbs and keeps them out of the tray', () => {
    const clamp = { ...handle('car.batteryClamp'), hideWhenRemoved: false };
    const info = makeCatalog(PARTS, [clamp], PROCEDURE).get(clamp.id)!;
    expect(info).toMatchObject({ kind: 'control', tool: 'spanner' });
    expect(actionLabel(clamp.id, info, false)).toBe('Abklemmen');
    expect(actionLabel('car.hood', catalog.get('car.hood')!, true)).toBe('Schließen');
    expect(catalog.get('timing.auxTensioner')).toMatchObject({ kind: 'control', tool: 'spanner' });
    expect(catalog.get('car.linerScrew1')).toMatchObject({ tool: 'torx' });
    expect(catalog.get('timing.belt')).toMatchObject({ zone: 'timing', tool: 'hand' });
  });
});

describe('Free disassembly and reassembly', () => {
  it('can remove a wheel directly after its five bolts, then refit a missing brake before the wheel', () => {
    const off = new Set(['car.wheelBolt2']);
    expect(change(off, 'car.wheelFR')).toEqual([
      'car.wheelBolt1', 'car.wheelBolt3', 'car.wheelBolt4', 'car.wheelBolt5', 'car.wheelFR',
    ]);
    expect(change(off, 'car.brakeDiscFR')).toEqual(['car.caliperFR', 'car.brakeDiscFR']);
    expect(change(off, 'car.wheelBolt2')).toEqual(['car.brakeDiscFR', 'car.caliperFR', 'car.wheelFR', 'car.wheelBolt2']);
    expect(off.size).toBe(4);
  });

  it('releases the timing drive once per fastener, even through multiple converging paths', () => {
    const off = new Set<string>();
    const plan = change(off, 'timing.camSprocket');
    expect(plan).toContain('timing.coverClip3');
    expect(plan).toEqual(expect.arrayContaining(['timing.auxTensioner', 'timing.auxBelt', 'timing.mountBracket']));
    expect(plan.indexOf('timing.auxTensioner')).toBeLessThan(plan.indexOf('timing.auxBelt'));
    expect(plan.indexOf('timing.mountBracket')).toBeLessThan(plan.indexOf('timing.belt'));
    expect(plan.slice(-4)).toEqual(['timing.belt', 'timing.camFixScrew', 'timing.camBolt', 'timing.camSprocket']);
    expect(off.size).toBe(plan.length);
    expect(change(off, 'timing.belt')).toContain('timing.camSprocket');
    expect(change(off, 'timing.coverClip1')).toEqual(['timing.upperCover', 'timing.coverClip1']);
    expect(off.has('timing.coverClip2')).toBe(true);
  });

  it('keeps oil work local to the underside unless the front flange is needed', () => {
    const off = new Set<string>();
    const oil = change(off, 'bottom.oilPump');
    expect(oil.every(id => id.startsWith('bottom.'))).toBe(true);
    expect(oil.filter(id => id.startsWith('bottom.sumpBolt'))).toHaveLength(18);
    expect(oil).toEqual(expect.arrayContaining(['bottom.sump', 'bottom.baffle', 'bottom.drainPlug']));
    expect(oil.indexOf('bottom.sump')).toBeLessThan(oil.indexOf('bottom.baffle'));
    expect(change(off, 'bottom.oilBelt')).toContain('bottom.frontFlange');
    expect(change(off, 'bottom.undertray')).toContain('bottom.oilPump');
    expect(off.has('bottom.oilBelt')).toBe(false);
  });

  it('leaves a removed relay on the bench when closing the hood, then reopens it for refit', () => {
    const off = new Set<string>();
    expect(change(off, 'car.relay1')).toEqual(['car.hood', 'car.fuseBoxLid', 'car.relay1']);
    expect(change(off, 'car.hood')).toEqual(['car.hood']);
    expect(change(off, 'car.fuseBoxLid')).toEqual(['car.hood', 'car.relay1', 'car.fuseBoxLid']);
    expect(off).toEqual(new Set(['car.hood']));
  });

  it('stows protruding pieces and restores mount bolts before closing the hood', () => {
    const off = new Set<string>();
    change(off, 'timing.mountBracket');
    change(off, 'timing.dipstick');
    change(off, 'car.fuelFilter');
    const close = change(off, 'car.hood');
    expect(close).toContain('car.coolantTank');
    expect(close).toContain('timing.dipstick');
    expect(close).toContain('car.fuelFilter');
    expect(close.filter(id => id.startsWith('timing.mountBolt'))).toHaveLength(5);
    expect(close.at(-1)).toBe('car.hood');
    expect(off.has('car.engineCover')).toBe(true);
  });

  it.each([
    ['car.hood', 'car.engineCover'],
    ['car.tailgate', 'car.parcelShelf'],
  ])('allows work with %s detached and refits the hinge before closing', (hinge, part) => {
    const off = new Set<string>();
    const carrier = hinge + 'Carrier';
    expect(change(off, carrier)).toEqual([hinge, carrier]);
    expect(change(off, part)).toEqual([part]);
    expect(change(off, hinge)).toEqual([carrier, hinge]);
    expect(off).toEqual(new Set([part]));
    expect(change(off, part)).toEqual([hinge, part]);
  });

  it('lets a door close while a seat is out, and remounts an absent door before moving its glass', () => {
    const off = new Set<string>();
    expect(change(off, 'car.seatFL')).toEqual(['car.doorFL', 'car.doorCarrierFL', 'car.seatFL']);
    expect(change(off, 'car.doorFL')).toEqual(['car.doorCarrierFL', 'car.doorFL']);
    expect(off).toEqual(new Set(['car.seatFL']));
    expect(change(off, 'car.seatFL')).toEqual(['car.doorFL', 'car.doorCarrierFL', 'car.seatFL']);
    expect(change(off, 'car.windowFL')).toEqual(['car.doorCarrierFL', 'car.windowFL']);
    expect(change(off, 'car.doorCarrierFL')).toEqual(['car.doorCarrierFL']);
    expect(change(off, 'car.mirrorL')).toEqual(['car.doorCarrierFL', 'car.mirrorL']);
  });

  it('returns no partial plan for missing targets or impossible cycles in either direction', () => {
    const cycle = new Map<string, FreeInfo>([
      ['a', extra('a', ['b']).free],
      ['b', extra('b', ['c']).free],
      ['c', extra('c', ['b']).free],
    ]);
    expect(planChange(cycle, new Set(), 'unknown')).toEqual([]);
    expect(planChange(cycle, new Set(), 'a')).toEqual([]);
    expect(planChange(cycle, new Set(cycle.keys()), 'b')).toEqual([]);
  });

  it('finds an individually executable, reversible path from stock to every model handle', () => {
    for (const id of catalog.keys()) {
      const off = new Set<string>();
      const plan = planChange(catalog, off, id);
      expect(plan.at(-1), id).toBe(id);
      expect(off.size).toBe(0);
      for (const step of [...plan, ...plan.slice().reverse()]) {
        expect(planChange(catalog, off, step), id).toEqual([step]);
        toggle(off, step);
      }
      expect(off.size).toBe(0);
    }
  });

  it('never leaves structural fasteners attached to a removed part after arbitrary play', () => {
    const ids = [...catalog.keys()];
    const off = new Set<string>();
    for (let i = 0; i < ids.length * 3; i++) {
      const target = ids[(i * 37 + 13) % ids.length];
      const plan = change(off, target);
      expect(plan.at(-1), target).toBe(target);
      expect(new Set(plan).size).toBe(plan.length);
      for (const part of off) {
        for (const needed of catalog.get(part)!.needs!) {
          if (!accessOnly(needed, part) && !off.has(needed)) throw new Error(`${target} left ${needed} on ${part}`);
        }
      }
    }
  });
});
