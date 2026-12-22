import * as THREE from 'three';
import { CLASSES } from '../ship/classes.js';
import { text } from '../ui/dom.js';
import { TrainingBar } from '../ui/training.js';
import { Missions } from './missions.js';

const STORE = 'hullbreach.training', f = new THREE.Vector3();

/** The training ground in the browser: key U, the bar, lessons done so far. Everything that happens out there lives in src/missions/training.js.
 * Listed before Missions, so that the objective block knows a new step before it paints it. */
export class Training {
  constructor(game) {
    this.game = game; this.ground = null; const { ui } = game, G = () => this.ground, pause = ui.showPause;
    ui.showPause = (free) => { pause.call(ui, free); if (this.ground && !free) text(ui.pause.leave, 'Übung beenden'); };
    this.bar = new TrainingBar(ui, {
      lesson: (id) => { const g = G(); if (g.lesson?.def.id === id) { g.leave(); return; } g.begin(id); this.close(); }, option: (k, on) => G().set(k, on), reset: () => { G().resetTargets(); ui.message('Ziele werden zurückgesetzt', 'info'); }, close: () => this.close(),
      repair: () => { G().renew(); ui.message(`${game.player.name} ist wie neu`, 'good'); }, swap: (classId) => { const g = G(); g.leave(); g.renew({ classId }); ui.message(`Du führst jetzt: ${CLASSES[classId].kind} ${game.player.name}`, 'info'); }, call: (id, n, level) => { G().leave(); if (G().call(id, n, level)) ui.message('Gegner springen in wenigen Sekunden ein', 'warn'); }, dismiss: () => G().dismiss(),
    });
  }
  get isOpen() { return this.game.overlay === 'training'; }
  open() { if (this.game.openOverlay('training')) this.bar.open(true); }
  close() { if (!this.isOpen) return; this.bar.open(false); this.game.closeOverlay(); }

  start(o, plan) {
    const G = this.game, g = this.ground = o.mode === 'training' ? plan.mission.ground : null; this.bar.attach(G.features.find((x) => x instanceof Missions).hudView.list, g, o.ship); if (!g) return;
    try { g.done = new Set(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch { /* storage may be blocked */ } g.onDone = () => { try { localStorage.setItem(STORE, JSON.stringify([...g.done])); } catch { /* storage may be blocked */ } };
    G.player.forward(f); G.yaw = Math.atan2(-f.x, -f.z); this.version = -1;
  }

  event(n, x) { this.ground?.event(n, x); }
  press(k) { if (!this.ground) return false; if (k === 'KeyU') { if (this.isOpen) this.close(); else this.open(); return true; } if (this.isOpen && k === 'Escape') { this.close(); return true; } return false; }

  hud(H, dt) {
    const g = this.ground; if (!g) return; if (this.game.overlay !== 'training' && !this.bar.node.hidden) this.bar.open(false);
    if (g.version !== this.version) { this.version = g.version; const v = this.game.features.find((x) => x instanceof Missions).hudView; v.reset(g.m); v.update(g.m, 1); }   // a new step has other objectives
    this.bar.update(g, dt);
  }
  clear() { this.ground = null; this.bar.attach(null, null); }
}
