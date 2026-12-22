import * as THREE from 'three';
import { buildClass } from '../ship/generate.js';
import { Hull } from '../ship/hull.js';
import { save, settle } from '../campaign.js';
import { CampaignScreen } from '../ui/campaign.js';
import { MissionHud } from '../ui/missions.js';

const RECORD = 'hullbreach.survival', a = new THREE.Vector3(), b = new THREE.Vector3();
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage may be blocked */ } };

/**
 * Objectives, waves, reinforcements and the campaign. The rules live in src/missions/engine.js; this file ties them to the picture.
 * game.mission is the running Mission or null; its marks and objectives may be read by others, for example by the tactical map.
 */
export class Missions {
  constructor(game) { this.game = game; game.mission = null; this.hudView = new MissionHud(game.ui); this.warmed = []; this.tidyT = 0;
    const ui = game.ui; this.campaign = new CampaignScreen(ui, { launch: (o) => game.start(o), menu: () => ui.showMenu() }); ui.on.campaign = () => this.campaign.enter();
  }

  start(o, plan) {
    const G = this.game, W = G.world, list = [...plan.friends, ...plan.foes, ...plan.stations].map((x, i) => [x, W.ships[i]]), m = G.mission = plan.mission || null; this.o = o; this.record = null;
    if (!m) { this.hudView.reset(null); return; }
    m.start(G, list); if (m.def.endless) this.record = read(RECORD); this.hudView.reset(m, this.record); this.tidyT = 0;
  }

  event(n, x) {
    const G = this.game, m = G.mission; if (!m) return; m.event(n, x);
    // whoever has nobody to shoot at gets the first new arrival as a target
    if (n === 'jumpIn' && x.ship.side) { const t = G.player.target; if (!G.player.dead && (!t || t.gone)) { G.player.target = x.ship; G.player.aimCell = -1; } }
  }

  /** Classes that arrive later are drawn once behind the loading screen, so that their geometry is on the graphics card. */
  warm(on) {
    const G = this.game; if (!on) { for (const h of this.warmed) { G.views.get(h)?.dispose(); G.views.delete(h); } this.warmed.length = 0; return; }
    const seen = new Set([...G.views.keys()].map((h) => h.cls)), d = G.env.spawn.friend.dir; let k = 0;
    for (const id of G.plan.reserve) { const cls = buildClass(id); if (seen.has(cls)) continue; seen.add(cls); const h = new Hull(cls, 1, 1), v = G.addView(h); v.allInterior = true; v.build(0); a.copy(G.player.pos).addScaledVector(d, 900 + k++ * 60); v.setPose(0, a.x, a.y, a.z, b0); this.warmed.push(h); }
  }

  hud(H, dt) {
    const m = this.game.mission; if (!m || this.game.free) return;
    for (const k of m.marks) { const p = k.pos || m.alive(k.tag)[0]?.pos; if (p) H.add?.({ id: k.id, side: 0, pos: p }, 'point', k.label); }
    this.hudView.update(m, dt); if ((this.tidyT -= dt) <= 0) { this.tidyT = 4; this.tidy(); }
  }

  /** After many waves the field is full of wrecks. The oldest ones that nobody is looking at go. */
  tidy() {
    const G = this.game, W = G.world, cam = G.camera; let n = 0, old = null; cam.getWorldDirection(b);
    for (const s of W.ships) { if (!s.dead) continue; n++; if (W.time - s.deadAt < 50 || s === G.player || s === G.specAt || s.fixed) continue; a.copy(s.pos).sub(cam.position); const d = a.length(); if ((d > 5200 || (d > 900 && a.dot(b) < 0)) && (!old || s.deadAt < old.deadAt)) old = s; }
    if (n > 6 && old) G.removeShip(old);
  }

  /** Called when the result is shown. */
  end(stats) {
    const G = this.game, m = G.mission; if (!m) return; stats.mission = m.summary(); this.hudView.reset(null);
    if (m.def.endless) { const best = this.record?.n || 0, n = m.cleared; if (n > best) write(RECORD, { n, ship: this.o.ship, time: Math.round(m.time) }); stats.mission.note = n > best ? (best ? `Neuer Bestwert, bisher ${best}.` : 'Dein erster Eintrag als Bestwert.') : `Dein Bestwert steht bei ${best}.`; stats.mission.endless = true; }
    if (this.o.mode === 'campaign') { save(settle(this.o.campaign, m, this.o.mission)); stats.mission.next = { text: 'Zum Feldzug', run: () => { G.quit(); this.campaign.enter(); } }; }
  }

  clear() { this.game.mission = null; this.hudView.reset(null); this.warmed.length = 0; }
}
const b0 = new THREE.Quaternion();
