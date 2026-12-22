/**
 * Stage for beam, decoys and mines inside the real game, stepped by hand.
 *   await stage({ ship, foe, dist, yaw, map, open })   two ships that hold still; the first turret of each becomes a lance unless the class has one
 *   run(seconds)      simulation and pictures at 60 per second
 *   look([x, y, z], [x, y, z] | null)   free camera; null gives it back to the game
 *   shootAt([x, y, z], [x, y, z])       pull the trigger of the lance and drag the crosshair from one point of the enemy frame to the other
 */
import * as THREE from 'three';
import '../src/main.js';
import { Captain } from '../src/sim/ai.js';
import { GROUP_ORDER } from '../src/sim/gunnery.js';
import { WEAPONS } from '../src/sim/weapons.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
let eye = null, at = null, line = null;
const put = (s, pos, yaw) => { s.body.pos.copy(pos); s.body.quat.setFromAxisAngle(UP, yaw); s.body.vel.set(0, 0, 0); s.body.omega.set(0, 0, 0); s.body.sync(); s.input.throttle = 0; };
const lance = (s) => { let t = s.turrets.find((x) => x.type === 'beam'); if (t) return t; t = s.turrets[0]; t.type = 'beam'; t.w = WEAPONS.beam; t.m = { ...t.m, arc: 9 }; t.cool = 0; s.groups = GROUP_ORDER.filter((g) => s.turrets.some((x) => x.type === g)); return t; };
Object.assign(window, {
  THREE, WEAPONS, V, lance, put, Captain,
  async stage({ ship = 'cruiser', foe = 'cruiser', dist = 1800, yaw = Math.PI / 2, map = 'orbit', open = false, more = [], keep = false } = {}) {
    const g = window.game; g.manualLoop = true; g.meter = () => {}; await g.start({ ship, map, size: 'duel', difficulty: 'normal', now: true, seed: 5 }); const W = g.world;
    const drop = [...W.ships].filter((s) => s.side); for (const s of drop) g.removeShip(s); g.score.foesMax = 0; const T = g.spawnShip({ classId: foe, side: 1, pos: V(), quat: new THREE.Quaternion(), name: 'Karkow', seed: 9 }), P = g.player;
    for (const m of more) g.spawnShip({ side: 1, pos: V(...m.pos), quat: new THREE.Quaternion().setFromAxisAngle(UP, m.yaw || 0), name: m.name || 'Sable', seed: 12, classId: m.classId, ...m.opt });
    put(P, V(0, 0, dist), 0); put(T, V(), yaw); W.asteroids.length = 0; if (!keep) { W.captains.length = 0; for (const s of W.ships) { s.holdFire = true; for (const t of s.turrets) if (t.type === 'pdc') t.alive = false; } }
    if (open) { T.shield.q.fill(0); T.shield.down.fill(9999); } P.target = T; g.yaw = 0; g.pitch = -.04; Object.assign(window, { P, T, W, L: lance(P) }); P.manual = 'beam';
    if (!g.features.stage) { g.features.stage = { camera: (C) => { if (!eye) return false; C.fov = 55; C.near = 1; C.position.copy(eye); C.up.copy(UP); C.lookAt(at); return true; } }; g.features.push(g.features.stage); }
    const aim = g.aimFrame.bind(g); g.aimFrame = () => { aim(); if (line) { const k = window.L.phase === 2 ? 1 - window.L.left / WEAPONS.beam.burn : 0; P.aim.lerpVectors(line[0], line[1], k); T.body.toWorld(P.aim, P.aim); g.input.fire = window.L.phase === 0 && !window.L.shot; if (window.L.phase) window.L.shot = true; } };
  },
  run(s) { const g = window.game; for (let i = 0; i < Math.round(s * 60); i++) { g.endT = null; if (g.state === 'end') g.state = 'battle'; g.frame(1 / 60); } },
  look(e, a) { eye = e && V(...e); at = a && V(...a); },
  shootAt(a, b) { line = a && [V(...a), V(...b)]; window.L.shot = false; window.L.cool = 0; },
});
