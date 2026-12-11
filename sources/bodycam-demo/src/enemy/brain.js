// Verhalten: Patrouille -> stutzen -> nachsehen -> suchen -> Gefecht (Deckung, Hervorlehnen, Stellungswechsel,
// Flankieren, Vorrücken, Unterdrückungsfeuer, Nachladen, Nahkampf). Das Gehirn setzt nur Absichten (intent),
// Bewegung/Zielen/Schießen führen Agent und Gunner aus.
import * as THREE from 'three';
import { ENEMY } from './config.js';
import { updateHiding } from './hiding.js';
import { chooseCover, chooseFlank } from './tactics.js';
import { clamp, damp, makeRng, wrapAngle } from './math.js';

const V = () => new THREE.Vector3();
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Brain {
  constructor(agent, env) {
    this.a = agent;
    this.env = env;
    this.intent = { goal: null, speed: 0, crouch: 0, lean: 0, weapon: 'carry', face: 'move', look: V(), aim: V(), fire: null, extra: null };
    this.state = 'patrol';
    this.t = 0;
    this.tactic = null;
    this.phase = null;
    this.tt = 0;
    this.cover = null;
    this.route = null;
    this.hide = null;
    this.routeIdx = 0;
    this.routeDir = 1;
    this.wait = env.rng.range(0, 2.5);
    // Jede Figur hat ihren eigenen Rhythmus. Der Ablauf bleibt beim Neustart reproduzierbar.
    this.idleRng = makeRng((this.wait * 1e9) ^ agent.id);
    this.linger = this.idleRng.range(0.75, 1.25);
    this.glanceT = this.idleRng.range(0.25, 2.2);
    this.glancing = false;
    this.glance = this.lookOffset = 0;
    this.lift = this.lookLift = 0;
    this.home = agent.pos.clone();
    this.homeYaw = agent.spawnYaw;
    this.stimulus = V();
    this.stimulusStrength = 0;
    this.heardAt = -1;
    this.goalBuf = V();
    this.role = null;
    this.searchPoints = [];
    this.stuck = false;
  }

  set(state) {
    if (this.hide) {
      this.hide = null;
      this.intent.goal = null;
      this.a.repath();
    }
    this.state = state;
    this.a.mode = state;
    this.t = 0;
    this.tactic = null;
    this.phase = null;
    this.cover = null;
    this.intent.extra = null;
    this.intent.lean = 0;
    this.intent.fire = null;
  }

  threat() {
    const s = this.a.senses, sq = this.env.squad;
    return s.lkpTime >= sq.lkpTime - 0.4 ? s.lkp : sq.lkp;
  }
  infoAge() { return this.env.time - Math.max(this.a.senses.lkpTime, this.env.squad.lkpTime); }
  threatEye(h = 1.45) { return V().copy(this.threat()).setY(this.threat().y + h); }
  targetPoint(out) {
    const s = this.a.senses;
    if (s.visible) return out.copy(s.target);
    return out.copy(this.threat()).setY(this.threat().y + 1.05);
  }
  headingPoint(yaw, dist, height, out) {
    return out.set(this.a.pos.x + Math.sin(yaw) * dist, this.a.pos.y + height, this.a.pos.z + Math.cos(yaw) * dist);
  }

  update(dt, player) {
    const a = this.a, s = a.senses, env = this.env;
    this.t += dt;
    this.tt += dt;
    s.suppression = Math.max(0, s.suppression - dt * 0.45);

    if (this.state !== 'combat') {
      if (s.visible) this.enterCombat('seen');
      else if (s.heard && s.heard.time > this.heardAt) this.noise(s.heard);
    }
    if (s.heard) this.heardAt = Math.max(this.heardAt, s.heard.time);

    switch (this.state) {
      case 'patrol': this.patrol(dt); break;
      case 'alert': this.alert(dt); break;
      case 'investigate': this.investigate(dt); break;
      case 'search': this.search(dt); break;
      case 'combat': this.combat(dt, player); break;
    }
  }

  noise(h) {
    const prevStrength = this.stimulusStrength;
    this.stimulus.copy(h.pos);
    this.stimulusStrength = h.strength;
    if (h.kind === 'shot') {
      this.set('investigate');
      this.urgent = true;
      this.env.voice(this.a, 'alert');
      return;
    }
    if (this.state === 'patrol') {
      this.set('alert');
      this.alertTime = this.env.rng.range(1.1, 2.4) / this.env.diff.notice;
      this.env.voice(this.a, 'alert');
    } else if (this.state === 'alert') {
      if (h.strength > 0.45 || (prevStrength > 0.15 && this.t > 0.8)) { this.set('investigate'); this.urgent = false; }
    } else if (this.state === 'search') {
      this.set('investigate');
      this.urgent = true;
    } else {
      this.t = Math.min(this.t, 4);
    }
  }

  // Meldung aus der Gruppe: Position bekannt, ohne selbst gesehen zu haben.
  squadContact(pos, direct) {
    if (this.state === 'combat') return;
    this.stimulus.copy(pos);
    this.stimulusStrength = 1;
    const a = this.a;
    a.senses.lkp.copy(pos);
    a.senses.lkpTime = this.env.time;
    a.senses.awareness = Math.max(a.senses.awareness, 0.6);
    if (direct) this.enterCombat('squad');
    else { this.set('investigate'); this.urgent = true; }
  }

  // ---------- ruhige Zustände ----------
  inDoorway(pos) {
    return this.env.world.doors?.some(d => Math.abs(pos.y - d.center.y) < 1.6 && hdist(pos, d.center) < 0.95);
  }

  // Im Stand kurz zu jemandem schauen, der im selben Raum vorbeigeht.
  passingYaw() {
    const { world, agents } = this.env, a = this.a;
    const room = world.roomAt?.(a.pos);
    if (!room) return null;
    for (const other of agents) {
      if (other === a || !other.alive || other.mode !== 'patrol' || other.vel.lengthSq() < 0.16) continue;
      if (hdist(a.pos, other.pos) > 3 || world.roomAt(other.pos) !== room) continue;
      const yaw = Math.atan2(other.pos.x - a.pos.x, other.pos.z - a.pos.z);
      const rest = this.hide?.yaw ?? (this.route ? this.waitYaw ?? a.anim.bodyYaw : this.homeYaw);
      const turn = wrapAngle(yaw - rest);
      if (Math.abs(turn) < 1.1) return turn;
    }
    return null;
  }

  patrolLook(dt) {
    const a = this.a, I = this.intent, rng = this.idleRng;
    this.glanceT -= dt;
    if (this.glanceT <= 0) {
      // Auf einen kurzen Seitenblick folgt eine längere neutrale Phase.
      if (this.glancing) {
        this.glance = this.lift = 0;
        this.glanceT += rng.range(1.3, 3.8) * this.linger;
      } else {
        const peer = I.goal ? null : this.passingYaw();
        this.glance = peer ?? (rng() < 0.5 ? -1 : 1) * rng.range(0.28, 1);
        this.lift = peer != null ? 0.1 : rng() < 0.32 ? rng.range(-1, -0.55) : rng.range(-0.2, 0.32);
        this.glanceT += rng.range(0.55, 1.3) * this.linger;
      }
      this.glancing = !this.glancing;
    }
    let turn = this.glance, lift = this.lift;
    if (!this.hide && this.route && !I.goal && this.wait < 0.45) {
      // Kurz vor dem Losgehen dreht sich zuerst der Kopf in die neue Richtung.
      const next = this.route[this.routeIdx];
      const yaw = Math.atan2(next.x - a.pos.x, next.z - a.pos.z);
      turn = clamp(wrapAngle(yaw - (this.waitYaw ?? a.anim.bodyYaw)), -1.05, 1.05);
      lift = 0;
    }
    const amount = I.goal ? 0.45 : 1;
    this.lookOffset = damp(this.lookOffset, turn * amount, 9, dt);
    this.lookLift = damp(this.lookLift, lift * amount, 7, dt);
    this.rotate(I.look, this.lookOffset);
    I.look.y += this.lookLift;
  }

  patrol(dt) {
    const a = this.a, I = this.intent, rng = this.idleRng;
    I.weapon = 'carry';
    I.crouch = 0;
    I.face = 'move';
    I.fire = null;
    if (this.hide && updateHiding(this, dt)) return;
    if (this.route) {
      if (this.wait > 0) {
        this.wait -= dt;
        I.goal = null;
        I.speed = 0;
        this.headingPoint(this.waitYaw ?? a.anim.bodyYaw, 4, 1.5, I.look);
      } else {
        const p = this.route[this.routeIdx];
        I.goal = p;
        I.speed = ENEMY.walk * a.perk.pace;
        a.pathAhead(3, I.look).y = a.pos.y + 1.5;
        if (hdist(a.pos, p) < 0.45 || a.stuckGiveUp) {
          const canWait = !a.stuckGiveUp && !this.inDoorway(a.pos);
          a.stuckGiveUp = false;
          const n = this.route.length;
          const turnBack = this.routeIdx + this.routeDir >= n || this.routeIdx + this.routeDir < 0;
          if (turnBack) this.routeDir *= -1;
          this.routeIdx = clamp(this.routeIdx + this.routeDir, 0, n - 1);
          this.wait = canWait && (turnBack || rng() < 0.35) ? rng.range(1.2, 3.8) * this.linger : 0;
          this.waitYaw = a.anim.bodyYaw;
        }
      }
    } else {
      // Posten: stehen, umsehen, ab und zu ein paar Schritte
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = rng.range(6, 15) * this.linger;
        const p = rng() < 0.7 ? this.env.nav.randomNear(this.home, 0.6, 3.2, rng, this.goalBuf, a.bound) : null;
        I.goal = p && !this.inDoorway(p) ? p : null;
      }
      if (I.goal && (hdist(a.pos, I.goal) < 0.4 || a.stuckGiveUp)) { I.goal = null; a.stuckGiveUp = false; this.homeYaw = a.anim.bodyYaw; }
      I.speed = I.goal ? ENEMY.walk * 0.85 * a.perk.pace : 0;
      if (I.goal) a.pathAhead(2.5, I.look).y = a.pos.y + 1.5;
      else this.headingPoint(this.homeYaw, 4, 1.5, I.look);
    }
    I.aim.copy(I.look);
    this.patrolLook(dt);
  }

  rotate(point, ang) {
    if (!ang) return point;
    const a = this.a.pos, dx = point.x - a.x, dz = point.z - a.z;
    const c = Math.cos(ang), s = Math.sin(ang);
    point.x = a.x + dx * c + dz * s;
    point.z = a.z - dx * s + dz * c;
    return point;
  }

  alert() {
    const a = this.a, I = this.intent;
    I.goal = null;
    I.fire = null;
    I.weapon = this.t > 0.3 ? 'ready' : 'carry';
    I.crouch = this.t > 0.6 ? 0.15 : 0;
    I.look.copy(this.stimulus).setY(this.stimulus.y + 1.3);
    // Erst der Kopf, dann der Körper
    if (this.t > 0.45) { I.face = 'aim'; I.aim.copy(I.look); } else { I.face = 'move'; this.headingPoint(a.anim.bodyYaw, 3, 1.4, I.aim); }
    if (this.t > this.alertTime) {
      if (this.stimulusStrength > 0.1 || a.senses.awareness > 0.45) { this.set('investigate'); this.urgent = false; }
      else this.set('patrol');
    }
  }

  // Blick voraus in Laufrichtung (um Ecken), sonst zur Reizquelle.
  cautiousAim(I, toward) {
    const a = this.a;
    const d = toward ? hdist(a.pos, toward) : 99;
    a.pathAhead(3.2, I.aim);
    I.aim.y = a.pos.y + 1.28;
    if (toward && d < 6 && this.env.world.lineOfSight(a.anim.eye, V().copy(toward).setY(toward.y + 1.1))) I.aim.copy(toward).setY(toward.y + 1.1);
    I.look.copy(I.aim);
    I.look.y = a.pos.y + 1.45;
    // Beim Annähern Ecken abtasten
    this.rotate(I.look, Math.sin(this.t * 2.1 + a.id) * 0.55);
  }

  investigate() {
    const a = this.a, I = this.intent;
    const d = hdist(a.pos, this.stimulus);
    I.goal = this.stimulus;
    I.fire = null;
    I.speed = this.urgent && d > 6 ? ENEMY.jog : ENEMY.search;
    I.weapon = this.urgent || d < 10 ? 'aim' : 'ready';
    I.crouch = d < 7 ? 0.2 : 0.06;
    I.face = 'move';
    if (this.t < 0.5 && !this.urgent) { I.goal = null; I.face = 'aim'; I.aim.copy(this.stimulus).setY(this.stimulus.y + 1.3); I.look.copy(I.aim); return; }
    this.cautiousAim(I, this.stimulus);
    if (a.held && this.t > 1) { this.holdPost(this.stimulus); return; }
    if (d < 1.5 || this.t > 20 || a.stuckGiveUp) {
      a.stuckGiveUp = false;
      this.startSearch(this.stimulus);
    }
  }

  // Das Geräusch kam von draußen: an Tür oder Fenster stehen bleiben und von drinnen sichern.
  holdPost(toward) {
    const a = this.a;
    a.held = false;
    this.route = null;
    this.home.copy(a.pos);
    this.homeYaw = Math.atan2(toward.x - a.pos.x, toward.z - a.pos.z);
    this.wait = this.env.rng.range(10, 22);
    a.senses.awareness = Math.min(a.senses.awareness, 0.4);
    this.intent.goal = null;
    this.set('patrol');
  }

  startSearch(around) {
    const rng = this.env.rng;
    this.set('search');
    this.searchPoints = [];
    for (let i = 0; i < 5; i++) {
      const p = this.env.nav.randomNear(around, 1.8, 7.5, rng, undefined, this.a.bound);
      if (p) this.searchPoints.push(p);
    }
    this.phase = 'scan';
    this.tt = 0;
    this.scanTime = rng.range(1.6, 2.6);
    this.scanYaw = this.a.anim.bodyYaw;
    this.searchBudget = rng.range(24, 40);
    this.env.voice(this.a, 'search');
  }

  search() {
    const a = this.a, I = this.intent, rng = this.env.rng;
    I.fire = null;
    I.weapon = 'aim';
    I.face = 'move';
    if (this.phase === 'go') {
      I.goal = this.searchPoints[0];
      I.speed = ENEMY.search * a.perk.pace;
      I.crouch = 0.18;
      this.cautiousAim(I, null);
      if (!I.goal || hdist(a.pos, I.goal) < 0.6 || this.tt > 10 || a.stuckGiveUp) {
        a.stuckGiveUp = false;
        this.searchPoints.shift();
        this.phase = 'scan';
        this.tt = 0;
        this.scanTime = rng.range(1.2, 2.8);
        this.scanYaw = a.anim.bodyYaw;
        if (rng() < 0.4) this.env.voice(a, 'search');
      }
    } else {
      I.goal = null;
      I.face = 'aim';
      I.crouch = a.id % 3 === 0 ? 0.5 : 0.1;
      const yaw = this.scanYaw + Math.sin(this.tt * 1.9) * 1.15 * Math.min(1, this.tt);
      this.headingPoint(yaw, 4, 1.25, I.aim);
      this.headingPoint(yaw + Math.cos(this.tt * 1.9) * 0.4, 4, 1.5, I.look);
      if (this.tt > this.scanTime) {
        this.phase = 'go';
        this.tt = 0;
        if (!this.searchPoints.length || this.t > this.searchBudget) {
          a.senses.awareness = 0.3;
          a.perk.eyes = Math.max(a.perk.eyes, 1.25);
          this.home.copy(a.pos);
          this.homeYaw = a.anim.bodyYaw;
          this.set('patrol');
        }
      }
    }
  }

  // ---------- Gefecht ----------
  enterCombat(reason) {
    const a = this.a, env = this.env, s = a.senses;
    const wasCalm = this.state === 'patrol' || this.state === 'alert';
    this.set('combat');
    this.loseTime = env.rng.range(8, 14);
    this.decideT = wasCalm ? env.rng.range(0.15, 0.45) : 0; // Schreckmoment
    s.awareness = Math.max(s.awareness, 1);
    a.gun.engage(wasCalm);
    if (reason === 'seen') {
      env.voice(a, env.squad.contact ? 'combat' : 'contact');
      env.squad.report(a, s.lkp);
    } else if (reason === 'hit') env.squad.report(a, this.threat());
  }

  onHit(shooterPos) {
    const a = this.a, s = a.senses, env = this.env;
    s.suppression = 1;
    if (this.state !== 'combat') {
      if (shooterPos) { s.lkp.copy(shooterPos); s.lkpTime = env.time; }
      this.enterCombat('hit');
      this.decideT = 0.35;
      return;
    }
    if (this.tactic === 'cover' && this.phase === 'peek') this.toHide();
    else if (this.tactic === 'engage' || this.tactic === 'push' || this.tactic === 'suppress') this.decideT = Math.min(this.decideT, 0.3);
  }

  decide() {
    const a = this.a, env = this.env, s = a.senses, rng = env.rng;
    const threat = this.threat();
    const d = hdist(a.pos, threat);
    const aggr = a.perk.aggression * env.diff.aggression;
    const sinceInfo = this.infoAge();
    const outside = a.bound && !env.indoor(threat); // dann nicht hinterherlaufen
    this.decideT = rng.range(3.5, 6.5);
    this.tt = 0;
    this.intent.extra = null;
    this.intent.lean = 0;

    if (a.gun.reloading || a.gun.mag <= 4 || (a.gun.mag < 12 && !s.visible)) return this.startReload();
    if (d < 3.4 && s.lostFor < 1.2) {
      return !outside && aggr > 0.55 && a.health > 35 ? this.startTactic('rush') : this.startRetreat();
    }
    if (this.role === 'flank' && d > 4.5 && !outside) {
      this.role = null;
      if (this.startFlank()) return;
    }
    if (!outside && (env.squad.playerReloading || (env.squad.pinned && this.role === 'push')) && aggr > 0.35 && d > 4.5 && d < 26 && a.health > 30) {
      this.role = null;
      env.voice(a, 'combat');
      return this.startTactic('push');
    }
    if (s.lostFor > 4 && sinceInfo > 4) {
      if (!outside && (aggr > 0.55 || rng() < 0.4)) return this.startTactic('push');
      return this.startTactic('suppress');
    }
    if (!s.visible && sinceInfo < 3.5 && rng() < 0.3 && a.gun.mag > 12) return this.startTactic('suppress');
    const cover = chooseCover(env, a, threat, this.threatEye(), { exclude: this.lastCover });
    if (cover && (rng() < 0.88 || s.suppression > 0.2)) return this.startCover(cover);
    this.startTactic('engage');
  }

  startTactic(name) {
    this.tactic = name;
    this.tt = 0;
    this.cover = null;
    this.phase = null;
    this.strafeT = this.env.rng.range(0.9, 2);
    this.strafeGoal = null;
    this.stanceCrouch = 0;
    this.duration = this.env.rng.range(2.4, 4.8);
    this.burstMark = this.a.gun.bursts;
  }

  startCover(cover) {
    this.startTactic('cover');
    this.cover = cover;
    this.lastCover = cover.pos;
    this.phase = 'move';
    this.peeks = 0;
    this.maxPeeks = 2 + this.env.rng.int(3);
    this.seenHidden = 0;
  }

  toHide() {
    const rng = this.env.rng;
    this.phase = 'hide';
    this.tt = 0;
    this.hideTime = rng.range(0.55, 1.7) + this.a.senses.suppression * 1.4;
    this.seenHidden = 0;
  }

  startReload() {
    const a = this.a, env = this.env;
    const near = this.tactic === 'cover' && this.cover && hdist(a.pos, this.cover.pos) < 0.5;
    let cover = near ? this.cover : null;
    if (!cover) {
      const c = chooseCover(env, a, this.threat(), this.threatEye(), {});
      if (c && hdist(a.pos, c.pos) < 5.5) cover = c;
    }
    this.startTactic('reload');
    this.cover = cover;
    if (cover) this.lastCover = cover.pos;
    a.gun.startReload();
    env.voice(a, 'reload');
  }

  startRetreat() {
    const a = this.a, env = this.env, threat = this.threat();
    const dx = a.pos.x - threat.x, dz = a.pos.z - threat.z, d = Math.hypot(dx, dz) || 1;
    const base = V().set(a.pos.x + (dx / d) * 3, a.pos.y, a.pos.z + (dz / d) * 3);
    const goal = env.nav.randomNear(base, 0, 2, env.rng, undefined, a.bound) || env.nav.randomNear(a.pos, 2, 5, env.rng, undefined, a.bound);
    this.startTactic('retreat');
    this.strafeGoal = goal;
  }

  startFlank() {
    const a = this.a, env = this.env, threat = this.threat();
    // Achse: von der Bedrohung zum Schwerpunkt der Gruppe
    let x = 0, z = 0;
    for (const o of env.agents) if (o.alive && o.brain.state === 'combat') { x += o.pos.x - threat.x; z += o.pos.z - threat.z; }
    const f = chooseFlank(env, a, threat, this.threatEye(), Math.atan2(x, z));
    if (!f) return false;
    this.startTactic('flank');
    this.strafeGoal = f.goal;
    this.intent.extra = f.extra;
    a.repath();
    env.voice(a, 'combat');
    return true;
  }

  combat(dt, player) {
    const a = this.a, env = this.env, s = a.senses, I = this.intent, rng = env.rng;
    if (player && !player.alive) {
      I.goal = null; I.fire = null; I.weapon = 'ready'; I.crouch = 0; I.face = 'aim';
      if (this.t > 3) this.set('patrol');
      return;
    }
    const sinceInfo = this.infoAge();
    if (sinceInfo > this.loseTime && !s.visible) {
      this.startSearch(this.threat());
      return;
    }
    this.decideT -= dt;
    if (a.gun.mag === 0 && !a.gun.reloading) this.startReload();
    if (!this.tactic) {
      // kurzer Schreck: Waffe hochreißen, Blick zur Bedrohung
      I.goal = null; I.fire = null; I.weapon = 'aim'; I.face = 'aim'; I.crouch = 0.2;
      this.targetPoint(I.aim); I.look.copy(I.aim);
      if (this.decideT <= 0) this.decide();
      return;
    }

    const threat = this.threat();
    const d = hdist(a.pos, threat);
    const visible = s.visible;
    this.targetPoint(I.aim);
    I.look.copy(I.aim);
    I.weapon = 'aim';
    I.lean = 0;
    I.face = 'aim';
    I.fire = null;
    const recent = sinceInfo < 3.5;

    // Spieler steht plötzlich direkt davor
    if (visible && d < 2.8 && this.tactic !== 'rush' && this.tactic !== 'retreat') {
      if (a.perk.aggression * env.diff.aggression > 0.55 && !(a.bound && !env.indoor(threat))) this.startTactic('rush');
      else this.startRetreat();
    }

    switch (this.tactic) {
      case 'engage': {
        this.strafeT -= dt;
        if (this.strafeT <= 0) {
          this.strafeT = rng.range(1.1, 2.4);
          this.stanceCrouch = d > 6 && rng() < 0.45 ? 1 : 0;
          const side = rng() < 0.5 ? 1 : -1, len = rng.range(0.8, 1.8);
          const yaw = Math.atan2(threat.x - a.pos.x, threat.z - a.pos.z) + side * (Math.PI / 2);
          const g = V().set(a.pos.x + Math.sin(yaw) * len, a.pos.y, a.pos.z + Math.cos(yaw) * len);
          const i = env.nav.lookup(Math.round(g.x / env.nav.cell), Math.round(g.z / env.nav.cell), a.pos.y, 0.5);
          this.strafeGoal = i >= 0 && rng() < 0.75 && !(a.bound && !env.indoor(g)) ? g : null;
        }
        I.goal = this.strafeGoal;
        I.speed = this.stanceCrouch ? ENEMY.crouch : ENEMY.strafe;
        I.crouch = this.stanceCrouch;
        I.fire = visible ? 'aimed' : recent ? 'suppress' : null;
        if (this.tt > this.duration || this.decideT <= 0) this.decide();
        break;
      }
      case 'cover': this.coverUpdate(dt, d, visible, recent); break;
      case 'reload': {
        const c = this.cover;
        const away = c ? hdist(a.pos, c.pos) : 0;
        I.goal = c && away > 0.25 ? c.pos : null;
        I.speed = away > 2 && !visible ? ENEMY.jog : ENEMY.strafe;
        I.crouch = c && away < 0.8 ? 1 : d < 9 ? 0.65 : 0.4;
        I.face = away > 3 && !visible ? 'move' : 'aim';
        if (!c && visible && d < 7) {
          // ohne Deckung rückwärts weg
          I.goal = V().set(a.pos.x * 2 - threat.x, a.pos.y, a.pos.z * 2 - threat.z);
          I.speed = ENEMY.back * 0.8;
        }
        if (!a.gun.reloading) {
          if (c && away < 0.5) { this.startCover(c); this.toHide(); this.hideTime = 0.35; }
          else this.decide();
        }
        break;
      }
      case 'push': {
        I.goal = d > 3.8 || !visible ? threat : null;
        I.speed = d > 9 && !visible ? ENEMY.jog : ENEMY.search * 1.35;
        I.crouch = visible ? 0.1 : 0.2;
        if (!visible) {
          if (d > 6 || sinceInfo > 2.5) { I.face = 'move'; this.cautiousAim(I, threat); }
          I.fire = sinceInfo < 2.2 && a.gun.mag > 10 && Math.sin(this.tt * 2.3 + a.id) > 0.3 ? 'suppress' : null;
        } else I.fire = d > 3 ? 'aimed' : 'hip';
        if (visible && d < 6 && this.tt > 1) this.startTactic('engage');
        else if (!visible && d < 1.6) this.startSearch(threat);
        else if (this.tt > 9 || (a.held && this.tt > 2)) this.decide();
        break;
      }
      case 'flank': {
        I.goal = this.strafeGoal;
        const left = hdist(a.pos, I.goal);
        I.speed = visible ? ENEMY.strafe : left > 3 ? ENEMY.run * 0.92 : ENEMY.jog;
        I.crouch = 0.12;
        I.face = visible && d < 12 ? 'aim' : 'move';
        if (!visible) { a.pathAhead(3.5, I.aim).y = a.pos.y + 1.3; I.look.copy(I.aim); if (left < 4) I.look.copy(threat).setY(threat.y + 1.4); }
        I.weapon = visible || left < 2.5 ? 'aim' : 'ready';
        if (visible && d < 10) I.fire = 'hip';
        if (left < 0.5 || this.tt > 11 || a.stuckGiveUp) {
          a.stuckGiveUp = false;
          I.extra = null;
          this.startTactic('engage');
          this.stanceCrouch = rng() < 0.5 ? 1 : 0;
          this.decideT = rng.range(1.5, 3);
        }
        break;
      }
      case 'rush': {
        I.goal = d > 1.9 ? threat : null;
        I.speed = ENEMY.jog;
        I.crouch = 0.15;
        I.fire = visible ? 'hip' : null;
        if (a.health < 35) this.startRetreat();
        else if (s.lostFor > 1 || d > 6 || this.tt > 4) this.decide();
        break;
      }
      case 'retreat': {
        I.goal = this.strafeGoal;
        I.speed = ENEMY.back * 1.15;
        I.crouch = 0.15;
        I.fire = visible ? 'hip' : recent ? 'suppress' : null;
        if (!I.goal || hdist(a.pos, I.goal) < 0.4 || this.tt > 2.8) this.decide();
        break;
      }
      case 'suppress': {
        I.goal = null;
        I.crouch = this.tt > 0.5 && a.id % 2 ? 1 : 0.1;
        if (I.crouch > 0.5 && !env.world.lineOfSight(V().copy(a.pos).setY(a.pos.y + 1.05), this.threatEye(0.9))) I.crouch = 0.1;
        I.fire = visible ? 'aimed' : 'suppress';
        if (this.tt > this.duration || a.gun.mag <= 3) this.decide();
        break;
      }
    }
  }

  coverUpdate(dt, d, visible, recent) {
    const a = this.a, env = this.env, s = a.senses, I = this.intent, rng = env.rng;
    const c = this.cover;
    const away = hdist(a.pos, c.pos);
    if (this.phase === 'move') {
      I.goal = c.pos;
      const close = visible && d < 7;
      I.speed = away > 1.6 ? (close ? ENEMY.strafe * 1.15 : ENEMY.run) : ENEMY.jog * 0.8;
      I.crouch = away < 1.5 ? 0.6 : 0.1;
      I.face = close || away < 1.2 ? 'aim' : 'move';
      if (I.face === 'move') { I.weapon = 'ready'; a.pathAhead(3, I.look).y = a.pos.y + 1.4; I.aim.copy(I.look); }
      else I.fire = visible ? 'hip' : null;
      if (away < 0.22 || (away < 0.5 && this.tt > 1.5)) this.toHide();
      else if (this.tt > 7 || a.stuckGiveUp) { a.stuckGiveUp = false; this.decide(); }
      return;
    }
    if (this.phase === 'hide') {
      I.goal = away > 0.2 ? c.pos : null;
      I.speed = ENEMY.crouch * 1.3;
      I.crouch = c.low ? 1 : 0.25;
      I.weapon = 'ready';
      I.look.copy(this.threat()).setY(this.threat().y + 1.4);
      I.aim.copy(I.look);
      this.seenHidden = visible ? this.seenHidden + dt : 0;
      if (this.seenHidden > 0.55 && this.tt > 0.4) {
        // Deckung schützt nicht mehr: zurückschießen und wechseln
        I.fire = 'hip';
        I.weapon = 'aim';
        if (this.seenHidden > 1.1) this.decide();
        return;
      }
      if (a.gun.mag < 9) { this.startReload(); return; }
      if (this.tt > this.hideTime && s.suppression < 0.75) {
        this.phase = 'peek';
        this.tt = 0;
        this.burstMark = a.gun.bursts;
        this.peekTime = rng.range(1.5, 2.7);
        this.peekHigh = rng() < 0.2;
      }
      return;
    }
    // peek
    I.weapon = 'aim';
    if (c.peek) {
      I.goal = c.peek;
      I.speed = ENEMY.strafe;
      I.lean = c.side * 0.85 * clamp(this.tt * 3, 0, 1);
      I.crouch = c.low ? 1 : this.peekHigh ? 0.7 : 0.1;
    } else {
      I.goal = null;
      I.crouch = 0;
    }
    I.fire = this.tt > 0.22 ? (visible ? 'aimed' : recent ? 'suppress' : null) : null;
    const fired = a.gun.bursts - this.burstMark;
    if (this.tt > this.peekTime || (fired >= 2 && !a.gun.firing) || (fired >= 1 && !a.gun.firing && s.suppression > 0.4)) {
      this.peeks++;
      this.toHide();
      if (this.peeks >= this.maxPeeks || this.decideT <= -4) {
        // Stellungswechsel
        if (this.role === 'flank' && this.startFlank()) { this.role = null; return; }
        this.decide();
      }
    } else if (!visible && !recent && this.tt > 0.8) {
      this.decide();
    }
  }
}
