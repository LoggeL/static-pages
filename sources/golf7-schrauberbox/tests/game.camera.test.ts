import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/game/camera';

describe('what counts as shown on a phone', () => {
  const view = { dir: new THREE.Vector3(-1, 0.2, 0.2).normalize(), distance: 0.5 };
  const point = new THREE.Vector3(-0.6, 0.7, 1.3);

  const rig = new CameraRig(new THREE.PerspectiveCamera(45, 390 / 844, 0.02, 60));
  rig.setViewport(390, 844);
  rig.setInsets({ top: 60, right: 0, bottom: 250, left: 0 });
  rig.flyTo(rig.framing([point], [view], true), true);
  rig.update(0, 0);

  it('sees the point it has just framed', () => {
    expect(rig.shows(point, view)).toBe(true);
  });

  it('does not count a point under or right next to a floating button', () => {
    const free = rig.freeRect();
    const x = free.x + free.width / 2;
    const y = free.y + free.height / 2;
    rig.setKeepOut([{ left: x + 10, top: y - 20, right: x + 70, bottom: y + 20 }]);
    expect(rig.shows(point, view)).toBe(false);
    rig.setKeepOut([{ left: x + 60, top: y - 20, right: x + 120, bottom: y + 20 }]);
    expect(rig.shows(point, view)).toBe(true);
    rig.setKeepOut([]);
  });

  it('can tell a close-up from a proper view', () => {
    expect(rig.shows(point, view, 0.75)).toBe(true);
    // the same direction, much nearer than this part is usually looked at
    expect(rig.shows(point, { dir: view.dir, distance: view.distance * 2 }, 0.75)).toBe(false);
    expect(rig.shows(point, { dir: view.dir, distance: view.distance * 1.5 })).toBe(true);
  });
});
