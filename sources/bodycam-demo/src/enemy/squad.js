// Gemeinsames Wissen der Gruppe: letzte bekannte Position, Meldungen mit Verzögerung, Rollen (Flanke,
// Vorstoß), Begrenzung gleichzeitig "scharfer" Schützen, Erkennen von Nachladepausen des Spielers.
import * as THREE from 'three';

export class Squad {
  constructor(env) {
    this.env = env;
    this.lkp = new THREE.Vector3();
    this.lkpTime = -1e9;
    this.contact = false;
    this.pinned = false;
    this.playerReloading = false;
    this.reloadUntil = 0;
    this.lastPlayerShot = -1e9;
    this.shotCount = 0;
    this.playerPos = new THREE.Vector3();
    this.pending = [];
    this.roleT = 1;
    this.tokenT = 0;
    this.tokens = new Set();
    this.flankT = 0;
  }

  report(agent, pos) {
    const env = this.env;
    const fresh = env.time - this.lkpTime > 6;
    this.lkp.copy(pos);
    this.lkpTime = env.time;
    for (const o of env.agents) {
      if (o === agent || !o.alive || o.brain.state === 'combat') continue;
      const d = o.pos.distanceTo(agent.pos);
      if (d > (fresh ? 26 : 32)) continue;
      if (this.pending.some(p => p.agent === o)) continue;
      this.pending.push({ agent: o, at: env.time + env.rng.range(0.4, 1.1) + d * 0.035, direct: d < 15 });
    }
  }

  playerShot(origin) {
    const t = this.env.time;
    if (t - this.lastPlayerShot > 3) this.shotCount = 0;
    this.shotCount++;
    this.lastPlayerShot = t;
    this.playerPos.copy(origin);
  }

  hasToken(agent) { return this.tokens.has(agent); }

  update(dt, player) {
    const env = this.env, t = env.time;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if (t < p.at) continue;
      this.pending.splice(i, 1);
      if (p.agent.alive) p.agent.brain.squadContact(this.lkp, p.direct);
    }
    let seen = false, firing = 0;
    for (const a of env.agents) {
      if (!a.alive) continue;
      if (a.senses.visible) { seen = true; this.lkp.copy(a.senses.lkp); this.lkpTime = t; }
      if (a.brain.intent.fire && (a.gun.firing || a.gun.pause > 0)) firing++;
    }
    this.contact = t - this.lkpTime < 3;
    // Nachladen: Angabe der Engine, sonst nach langem Feuer plötzlich Stille.
    if (this.shotCount >= 23 && t - this.lastPlayerShot > 0.85) { this.reloadUntil = t + 2.2; this.shotCount = 0; }
    this.playerReloading = !!player?.reloading || t < this.reloadUntil;
    this.pinned = this.contact && firing > 0 && t - this.lastPlayerShot > 1.8;

    // Nur wenige schießen zugleich präzise, der Rest streut (fair, aber gefährlich).
    this.tokenT -= dt;
    if (this.tokenT <= 0) {
      this.tokenT = 0.5;
      const list = env.agents.filter(a => a.alive && a.senses.visible)
        .sort((a, b) => (this.tokens.has(b) - this.tokens.has(a)) || b.senses.seenFor - a.senses.seenFor);
      this.tokens = new Set(list.slice(0, env.diff.accurate));
    }

    this.roleT -= dt;
    this.flankT -= dt;
    if (this.roleT > 0) return;
    this.roleT = 1.1;
    const fighters = env.agents.filter(a => a.alive && a.brain.state === 'combat');
    if (fighters.length < 2) return;
    const free = fighters.filter(a => a.brain.tactic !== 'flank' && a.brain.tactic !== 'rush' && !a.gun.reloading);
    if (!free.length) return;
    if (this.flankT <= 0 && !fighters.some(a => a.brain.tactic === 'flank')) {
      const f = free.filter(a => a.pos.distanceTo(this.lkp) > 4.5)
        .sort((a, b) => (b.perk.aggression + (b.senses.visible ? 0 : 0.5)) - (a.perk.aggression + (a.senses.visible ? 0 : 0.5)))[0];
      if (f) {
        f.brain.role = 'flank';
        this.flankT = env.rng.range(5, 9);
        if (!f.senses.visible) f.brain.decideT = Math.min(f.brain.decideT, 0.4);
      }
    }
    if (this.pinned || this.playerReloading) {
      const p = free.filter(a => a.brain.role !== 'flank').sort((a, b) => a.pos.distanceTo(this.lkp) - b.pos.distanceTo(this.lkp))[0];
      if (p && p.perk.aggression * env.diff.aggression > 0.35) {
        p.brain.role = 'push';
        if (this.playerReloading) p.brain.decideT = Math.min(p.brain.decideT, 0.25);
      }
    }
  }
}
