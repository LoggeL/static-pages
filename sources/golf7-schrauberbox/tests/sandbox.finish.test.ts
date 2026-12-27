import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Ghoster } from '../src/render/ghost';
import { Finishes } from '../src/sandbox/finish';
import { DEFAULT_FINISH, nextLook, normalizeFinish, plateCaption } from '../src/sandbox/finishOptions';

describe('Lackiererei', () => {
  it('übernimmt aus einem alten Spielstand nur passende Farben und Schalter', () => {
    expect(normalizeFinish(undefined)).toEqual(DEFAULT_FINISH);
    expect(normalizeFinish({
      paint: '#AA013F', rim: 'rgb(17, 15, 5)', seat: null, surface: 'matte', lights: true,
      plate: '  türbo   7 ', other: 'ignored',
    })).toEqual({ ...DEFAULT_FINISH, paint: '#aa013f', plate: 'TÜRBO 7', surface: 'matte' });
    expect(plateCaption('123456789012')).toBe('1234567890');
    expect(plateCaption('  ')).toBe('GOLF VII');
  });

  it('wechselt acht Lackierungen, ohne den eigenen Schriftzug oder das Licht zu verändern', () => {
    let finish = { ...DEFAULT_FINISH, plate: 'GT 7', lights: 'low' };
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const next = nextLook(finish);
      expect(next).toEqual(normalizeFinish(next));
      expect(next.plate).toBe('GT 7');
      expect(next.lights).toBe('low');
      seen.add(next.paint);
      finish = { ...finish, ...next };
    }
    expect(seen.size).toBe(8);
    expect(nextLook(finish).paint).toBe(nextLook(DEFAULT_FINISH).paint);
  });

  it('erhält Lack und Folie bei Röntgensicht und kann danach die Serie wiederherstellen', () => {
    const car = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({ color: DEFAULT_FINISH.paint, name: 'car.paint' });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(), paint);
    panel.name = 'hoodTop.L';
    car.add(panel);
    const shop = new Finishes(car);
    const original = panel.material;
    const ghost = new Ghoster();
    ghost.set([panel]);
    shop.apply({ ...DEFAULT_FINISH, paint: '#00abcd', surface: 'matte', stripes: 'white' });
    expect(panel.material).not.toBe(original);
    ghost.set([]);
    expect(panel.material).toBe(original);
    expect(panel.material.map).toBeInstanceOf(THREE.DataTexture);
    expect(paint.color.getHexString()).toBe('00abcd');
    shop.apply(DEFAULT_FINISH);
    expect(panel.material.map).toBeNull();
    expect(panel.material.color.getHexString()).toBe('255b91');
    expect(paint.color.getHexString()).toBe('255b91');
    ghost.dispose();
  });

  it('hält die Dekorstreifen auf der Haube und behält die Dachfarbe unabhängig vom Lack', () => {
    const car = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({ color: DEFAULT_FINISH.paint, name: 'car.paint' });
    const bonnet = new THREE.Mesh(new THREE.PlaneGeometry(), paint);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(), paint);
    bonnet.name = 'hoodTop.R';
    roof.name = 'roof.R';
    car.add(bonnet, roof);
    const shop = new Finishes(car);
    shop.apply({ ...DEFAULT_FINISH, paint: '#de320a', stripes: 'white', roof: 'black' });
    const sample = (panel: typeof bonnet, x: number) => {
      const px = (panel.material.map as THREE.DataTexture).image.data as Uint8Array;
      return [...px.slice(4 * x, 4 * x + 3)];
    };
    expect(sample(bonnet, 512)).toEqual([0xde, 0x32, 0x0a]);
    expect(sample(roof, 512)).toEqual([0x18, 0x1b, 0x21]);
    expect(sample(roof, 555)).toEqual([0xf6, 0xf5, 0xf1]);
    expect(sample(bonnet, 555)).toEqual(sample(roof, 555));
    const mapping = bonnet.geometry.getAttribute('uv').array.slice();
    bonnet.rotation.x = -1;
    shop.apply({ ...DEFAULT_FINISH, paint: '#102538', stripes: 'black' });
    expect(bonnet.geometry.getAttribute('uv').array).toEqual(mapping);
    expect(sample(bonnet, 555)).toEqual([0x12, 0x14, 0x19]);
  });

  it('blinkt synchron, schaltet abgezogene Scheinwerfer einzeln ab und setzt alle Effekte zurück', () => {
    const car = new THREE.Group();
    const left = new THREE.Group();
    const right = new THREE.Group();
    left.name = 'car.headlightL';
    right.name = 'car.headlightR';
    car.add(left, right);
    const mirror = new THREE.MeshStandardMaterial({ name: 'car.tailClear' });
    const indicator = new THREE.MeshStandardMaterial({ name: 'car.amber' });
    car.add(new THREE.Mesh(new THREE.PlaneGeometry(), mirror), new THREE.Mesh(new THREE.PlaneGeometry(), indicator));
    const shop = new Finishes(car);
    const lit = () => car.children.filter(o => o instanceof THREE.SpotLight && o.intensity > 0).length;
    shop.apply({ ...DEFAULT_FINISH, lights: 'low', hazard: 'on' });
    expect(lit()).toBe(2);
    expect(mirror.emissive.getHex()).toBeGreaterThan(0);
    expect(indicator.emissive.getHex()).toBeGreaterThan(0);
    left.position.z += 0.1;
    shop.update(0.45);
    expect(lit()).toBe(1);
    expect(mirror.emissive.getHex()).toBe(0);
    expect(indicator.emissive.getHex()).toBe(0);
    right.visible = false;
    shop.update(0.4);
    expect(lit()).toBe(0);
    expect(mirror.emissive.getHex()).toBeGreaterThan(0);
    shop.apply(DEFAULT_FINISH);
    expect(mirror.emissive.getHex()).toBe(0);
  });
});
