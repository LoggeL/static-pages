import { describe, expect, it } from 'vitest';
import { EngineRun, IDLE_RPM } from '../src/core/engineRun';
import { planChange } from '../src/sandbox/catalog';
import { DEFAULT_FINISH } from '../src/sandbox/finishOptions';
import { assemble, doors, sceneState } from '../src/sandbox/plan';
import { engineBlock, GarageHistory, hasGarageSave, Parking, stock, togglePart, type Catalog } from '../src/sandbox/session';

const catalog: Catalog = new Map([
  ['car.hood', { label: 'Haube', zone: 'body', hinge: true }],
  ['car.doorFL', { label: 'Fahrertür', zone: 'body', hinge: true }],
  ['car.doorFR', { label: 'Beifahrertür', zone: 'body', hinge: true }],
  ['car.doorCarrierFL', { label: 'Tür', zone: 'body', needs: ['car.doorFL'] }],
  ['car.seatFL', { label: 'Sitz', zone: 'cabin', needs: ['car.doorCarrierFL'] }],
  ['car.engineCover', { label: 'Deckel', zone: 'engine', needs: ['car.hood'] }],
  ['timing.mountBolt1', { label: 'Motorlagerschraube', zone: 'engine', needs: ['car.hood'], kind: 'bolt' }],
  ['timing.belt', { label: 'Zahnriemen', zone: 'timing', needs: ['timing.mountBolt1'] }],
  ['car.wheelBolt1', { label: 'Schraube 1', zone: 'wheels', kind: 'bolt' }],
  ['car.wheelBolt2', { label: 'Schraube 2', zone: 'wheels', kind: 'bolt' }],
  ['car.wheelFR', { label: 'Rad', zone: 'wheels', needs: ['car.wheelBolt1', 'car.wheelBolt2'] }],
]);

function memory() {
  const values = new Map<string, string>([['golf7-zr.save.check', 'guide']]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

describe('Free workshop session', () => {
  it('keeps a wheel, all fasteners and the automatic lift as one undoable operation across reloads', () => {
    const store = memory();
    const garage = new GarageHistory(catalog, () => store);
    expect(hasGarageSave(() => store)).toBe(false);
    const plan = planChange(catalog, garage.current.removed, 'car.wheelFR');
    const { next, motions } = assemble(catalog, garage.current, plan);
    expect(motions).toEqual([
      { kind: 'lift', to: 'mid' },
      { kind: 'part', remove: true, ids: ['car.wheelBolt1', 'car.wheelBolt2'] },
      { kind: 'part', remove: true, ids: ['car.wheelFR'] },
    ]);
    garage.commit(next);
    garage.commit({ ...next, finish: { ...next.finish, paint: '#cda321' } });
    garage.commit({ ...garage.current });
    expect(garage.move('undo')).toBe(true);
    expect(hasGarageSave(() => store)).toBe(true);
    const resumed = new GarageHistory(catalog, () => store);
    expect(resumed.current).toEqual(next);
    expect(resumed.move('undo')).toBe(true);
    expect(resumed.current).toEqual(stock());
    expect(resumed.move('undo')).toBe(false);
    expect(resumed.move('redo')).toBe(true);
    expect(resumed.move('redo')).toBe(true);
    expect(resumed.current.finish.paint).toBe('#cda321');
    resumed.move('undo');
    resumed.commit(togglePart(resumed.current, 'car.hood'));
    expect(resumed.canRedo).toBe(false);
    expect(store.getItem('golf7-zr.save.check')).toBe('guide');
  });

  it('repairs outdated structural saves without opening a door or hood for removed interior parts', () => {
    const store = memory();
    store.setItem('golf7.schrauberbox.v1', JSON.stringify({
      version: 1, current: {
        removed: ['car.wheelFR', 'car.seatFL', 'car.engineCover', 'old-id', 7],
        finish: { paint: 'red', plate: 'Test*/<', surface: 'velvet' }, lift: 'down', angle: -180,
      }, past: [null, 8, {}],
    }));
    const g = new GarageHistory(catalog, () => store);
    expect(g.current.removed).toEqual(new Set(['car.wheelFR', 'car.wheelBolt1', 'car.wheelBolt2', 'car.seatFL', 'car.engineCover']));
    expect(g.current).toMatchObject({ lift: 'mid', angle: 540, finish: { ...DEFAULT_FINISH, plate: 'TEST' } });
    expect(g.canUndo).toBe(false);
  });

  it('works with missing, corrupt and write-protected browser storage', () => {
    const fail = (): never => { throw new Error('Storage unavailable'); };
    const store = memory();
    store.setItem('golf7.schrauberbox.v1', 'invalid');
    for (const storage of [fail, () => ({ ...store, setItem: fail })]) {
      const g = new GarageHistory(catalog, storage);
      expect(g.current).toEqual(stock());
      expect(hasGarageSave(storage)).toBe(false);
      g.commit(togglePart(g.current, 'car.hood'));
      expect(g.canUndo).toBe(true);
      expect(g.move('undo')).toBe(true);
      expect(g.current).toEqual(stock());
    }
  });

  it('keeps the most recent 90 complete operations, falling back to the current car if storage fills up', () => {
    const store = memory();
    const g = new GarageHistory(catalog, () => store);
    for (let i = 0; i < 111; i++) g.commit(togglePart(g.current, 'car.hood'));
    const copy = new GarageHistory(catalog, () => store);
    let count = 0;
    while (copy.move('undo')) count++;
    expect(count).toBe(90);
    const small = { ...store, setItem(key: string, value: string) {
      if (value.includes('"past"')) throw new Error('Full');
      store.setItem(key, value);
    } };
    const last = new GarageHistory(catalog, () => small);
    last.commit({ ...stock(), angle: 360 });
    const check = new GarageHistory(catalog, () => small);
    expect(check.current.angle).toBe(360);
    expect(check.canUndo).toBe(false);
  });

  it('fits a support before a mount is loosened and keeps it until the last bolt is back', () => {
    const path = planChange(catalog, new Set(), 'timing.belt');
    const off = assemble(catalog, stock(), path);
    expect(off.motions[1]).toEqual({ kind: 'support', fit: true });
    expect(engineBlock(off.next.removed, catalog)).toMatch(/Motorlagerschraube/);
    const refit = assemble(catalog, off.next, planChange(catalog, off.next.removed, 'timing.mountBolt1'));
    expect(refit.motions.at(-1)).toEqual({ kind: 'support', fit: false });
    expect(engineBlock(refit.next.removed, catalog)).toBeNull();
  });

  it('retains the paint when changing scenes and never opens a detached door', () => {
    const initial = { ...stock(), finish: { ...DEFAULT_FINISH, paint: '#f60042' } };
    const engine = sceneState(catalog, initial, 'engine');
    expect(engine.finish).toEqual(initial.finish);
    expect(engineBlock(engine.removed, catalog)).toBeNull();
    const detached = togglePart(togglePart(engine, 'car.doorFL'), 'car.doorCarrierFL');
    const op = doors(catalog, detached);
    expect(op.motions).toEqual([{ kind: 'part', ids: ['car.doorFR'], remove: true }]);
    expect(doors(catalog, op.next).next).toEqual(detached);
  });
});

describe('Accelerator', () => {
  it('does nothing with the engine off and returns to idle after a tap', () => {
    const run = new EngineRun();
    run.rev();
    run.update(0.4);
    expect(run.rpm).toBe(0);
    run.setRunning(true, true);
    run.rev();
    run.update(0.4);
    expect(run.rpm).toBeGreaterThan(3000);
    run.update(5);
    expect(run.rpm).toBe(IDLE_RPM);
  });

  it('waits for ignition, limits repeated taps and releases the throttle on shutdown', () => {
    const run = new EngineRun();
    run.setRunning(true);
    run.rev();
    run.update(0.4);
    expect(run.rpm).toBeLessThan(IDLE_RPM);
    for (let i = 0; i < 32; i++) {
      run.rev();
      run.update(0.2);
      expect(run.rpm).toBeLessThanOrEqual(3600);
    }
    expect(run.rpm).toBeGreaterThan(3500);
    run.setRunning(false);
    run.update(0.6);
    expect(run.rpm).toBe(0);
    run.setRunning(true);
    run.update(3);
    expect(run.rpm).toBe(IDLE_RPM);
  });
});

describe('Personal parking spaces', () => {
  it('stores three separate local cars, filters remote thumbnail links and keeps a restored seat out', () => {
    const store = memory();
    const garage = new Parking(catalog, () => store);
    expect(garage.all).toEqual([null, null, null]);
    expect(garage.save(0, togglePart(stock(), 'car.seatFL'), 'data:image/jpeg;base64,abc=')).toBe(true);
    expect(garage.save(1, togglePart(stock(), 'car.wheelFR'), 'https://example.com/image.jpg')).toBe(true);
    expect(garage.save(2, { ...stock(), angle: 360 }, '')).toBe(true);
    expect(garage.save(3, stock(), '')).toBe(false);
    const copy = new Parking(catalog, () => store);
    expect(copy.all[0]?.state.removed).toEqual(new Set(['car.seatFL']));
    expect(copy.all[0]?.thumbnail).toMatch(/^data:image/);
    expect(copy.all[1]?.state.lift).toBe('mid');
    expect(copy.all[1]?.thumbnail).toBe('');
    expect(copy.all[2]?.state.angle).toBe(360);
    expect(copy.remove(1)).toBe(true);
    expect(copy.remove(-1)).toBe(false);
    expect(new Parking(catalog, () => store).all.map(Boolean)).toEqual([true, false, true]);
    expect(hasGarageSave(() => store)).toBe(false);
    expect(store.getItem('golf7-zr.save.check')).toBe('guide');
  });

  it('drops the thumbnail before giving up and preserves the previous car on failure', () => {
    const store = memory();
    const parking = new Parking(catalog, () => ({ ...store, setItem(key, value) {
      if (value.includes('data:image') || value.includes('car.hood')) throw new Error('Full');
      store.setItem(key, value);
    } }));
    const first = { ...stock(), angle: 180 };
    expect(parking.save(0, first, 'data:image/jpeg;base64,abc=')).toBe(true);
    expect(parking.all[0]?.thumbnail).toBe('');
    expect(parking.save(0, togglePart(stock(), 'car.hood'), '')).toBe(false);
    expect(parking.all[0]?.state).toEqual(first);
    expect(new Parking(catalog, () => store).all[0]?.state).toEqual(first);
  });
});
