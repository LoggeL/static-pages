import * as THREE from 'three';
import { shared } from '../render/material.js';
import { DOCK_SPEED } from '../sim/station.js';
import { pct } from '../ui/dom.js';
import { ServiceLine } from '../ui/stations.js';

const DISTRESS = [null, ['wird angegriffen', 'warn'], ['meldet: Schild gebrochen', 'crit'], ['meldet schwere Schäden', 'crit']];

/** Docking, repair and other services of stations for the ships around them. The work itself happens in src/sim/station.js. */
export class Stations {
  constructor(game) { this.game = game; this.line = new ServiceLine(game.ui); this.lamps = []; this.t = 0; this.told = -99; }

  start() { this.t = 0; this.told = -99; for (const s of this.game.world.ships) this.light(s); }
  clear() { this.line.reset(); for (const l of this.lamps) { l.mesh.removeFromParent(); l.mesh.geometry.dispose(); l.mesh.material.dispose(); } this.lamps.length = 0; }

  event(n, x) {
    const g = this.game, P = g.player;
    if (n === 'dock') { if (x.ship !== P) return; g.audio.play(x.on ? 'dock_on' : 'dock_off', { own: true }); if (x.on) g.ui.message(`${x.station.name} versorgt dich, bleib in der Nähe`, 'good'); else g.ui.message(x.station.dead ? `${x.station.name} ist verloren` : 'Versorgung beendet', x.station.dead ? 'crit' : 'info'); this.t = 0; } else if (n === 'distress') { const [t, level] = DISTRESS[x.level]; if (x.ship.side === P.side) g.ui.message(`${x.ship.name} ${t}`, level); else if (x.level > 1) g.ui.message(`${x.ship.name}: ${x.level === 2 ? 'Schild gebrochen' : 'schwer beschädigt'}`, 'good'); } else if (n === 'tank') { if (x.ship === P || x.ship.pos.distanceTo(P.pos) < 1200) { if ((this.tankT ?? -99) + 5 < g.world.time || this.tankT > g.world.time) { this.tankT = g.world.time; g.ui.message('Treibstofftank getroffen. Abstand halten!', 'crit'); } } } else if (n === 'jumpIn' && x.ship) this.light(x.ship);
  }

  /** Does the ship have anything to gain from a yard? */
  needs(s) { if (s.ammoLevel() < .97) return true; for (const r of s.comp.rooms) if (!r.lost && r.type !== 'hangar' && (r.breach > 0 || r.shock > .1 || r.hp < .95)) return true; return false; }

  hud(H, dt) {
    if ((this.t -= dt) > 0) return; this.t = .25; const g = this.game, P = g.player, W = g.world; if (g.mode !== 'ship' || P.dead || P.fixed) { this.line.set(''); return; }
    const st = P.served;
    if (st) { const S = P.shield, low = S.cap && (S.down.some((x) => x > 0) || S.q.some((x) => x < .97)), a = P.care.ammo, l = [P.care.mending ? 'Rumpf wird repariert' : low ? 'Schilde werden geladen' : '', a < .995 ? `Munition ${pct(a)}` : ''].filter(Boolean); this.line.set(`${st.name}: ${l.length ? l.join(', ') : 'Alles instand gesetzt'}`); return; }
    const near = W.serviceFor(P, 4000); if (!near || !this.needs(P)) { this.line.set(''); return; }
    const state = near.serviceState(P); if (state === 'fast') { this.line.set(`${near.name}: Zum Andocken unter ${DOCK_SPEED} m/s bremsen`, true); return; }
    this.line.set(''); if (W.time > this.told + 90 || W.time < this.told) { this.told = W.time; g.ui.message(`${near.name} versorgt dich: unter ${Math.round(near.reach() / 10) * 10} m und ${DOCK_SPEED} m/s`, 'info'); }
  }

  /** Two rows of running lights lead into every dock of an own station. One draw call per station. */
  light(s) {
    const docks = s.fixed && s.side === 0 && s.cls.docks; if (!docks || !docks.length || this.lamps.some((l) => l.ship === s)) return; const pos = [], phase = [], N = 9, d = new THREE.Vector3(), r = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const k of docks) { d.set(...k.dir).normalize(); r.crossVectors(d, Math.abs(d.y) > .9 ? r.set(1, 0, 0) : up).normalize(); for (let i = 0; i < N; i++) for (const e of [-1, 1]) { const t = 14 + i * 13, w = 13 + i * 1.5; pos.push(k.pos[0] + d.x * t + r.x * w * e, k.pos[1] + d.y * t + r.y * w * e, k.pos[2] + d.z * t + r.z * w * e); phase.push(i / N); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uOn: { value: 1 }, uScale: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aPhase; uniform float uTime, uOn, uScale; varying float vI; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); float k = fract(uTime * 0.55 + aPhase); float run = smoothstep(0.75, 0.95, k) * (1.0 - smoothstep(0.95, 1.0, k)); gl_Position = projectionMatrix * p; float s = uScale * 1.5 / max(1.0, -p.z); gl_PointSize = clamp(s, 2.0, 60.0); vI = uOn * (0.35 + 5.0 * run) * min(1.0, s * s * 0.25 + 0.15); }',
      fragmentShader: 'varying float vI; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.6, 0.2) * vI * pow(1.0 - r, 2.0) * 3.0, 1.0); }' });
    const mesh = new THREE.Points(geo, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.game.scene.add(mesh); this.lamps.push({ ship: s, mesh });
  }

  present() { for (const { ship: s, mesh } of this.lamps) { const on = !s.dead && !s.left && !s.away && s.power > .15; mesh.visible = on; if (!on) continue; mesh.matrix.makeRotationFromQuaternion(s.body.quat).setPosition(s.body.origin); mesh.matrixWorldNeedsUpdate = true; const u = mesh.material.uniforms; u.uOn.value = s.side === 0 ? Math.min(1, s.power * 1.5) : 0; u.uScale.value = this.game.h * this.game.renderer.getPixelRatio() / (2 * Math.tan(this.game.camera.fov * Math.PI / 360)); } }
}
