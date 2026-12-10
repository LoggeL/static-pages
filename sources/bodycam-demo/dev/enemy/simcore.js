// Deterministischer Dauertest: Gefechtsrunden (8 Gegner, laufender Spieler) und viele einzelne Tode.
// Läuft in Node (sim.mjs, Platzhalter) und im Browser (?scene=sim, echtes Modell).
import * as THREE from 'three';
import { EnemyManager } from '../../src/enemy/manager.js';
import { createTestWorld, createEvents } from './testworld.js';
import { makeRng, rayCapsule } from '../../src/enemy/math.js';
import { B } from '../../src/enemy/rig.js';
import { J } from '../../src/enemy/ragdoll.js';

const DT = 1 / 60;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const UP = V(0, 1, 0);
const JOINT_BONE = {
  pelvis: B.hips, chest: B.chest, headBase: B.head, shL: B.upperarmL, elL: B.forearmL, wrL: B.handL,
  shR: B.upperarmR, elR: B.forearmR, wrR: B.handR, hipL: B.thighL, knL: B.shinL, anL: B.footL,
  hipR: B.thighR, knR: B.shinR, anR: B.footR,
};

class Samples {
  constructor() { this.v = []; }
  add(x) { this.v.push(x); }
  stats(digits = 3) {
    if (!this.v.length) return null;
    const s = [...this.v].sort((a, b) => a - b);
    const q = p => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(digits);
    return { n: s.length, mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(digits), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +s[s.length - 1].toFixed(digits) };
  }
}

function checkFinite(a) {
  for (const b of a.bones) {
    const q = b.quaternion, p = b.position;
    if (!Number.isFinite(q.x + q.y + q.z + q.w + p.x + p.y + p.z)) return b.name;
  }
  return Number.isFinite(a.pos.x + a.pos.y + a.pos.z) ? null : 'pos';
}

function checkCorpse(a, world, out) {
  const r = a.ragdoll;
  let minGap = 1, inside = 0;
  for (let i = 0; i < r.x.length; i++) {
    const p = r.x[i];
    const g = world.groundHeight(p.x, p.z, p.y + 0.3);
    if (g != null) minGap = Math.min(minGap, p.y - g - r.r[i]);
    const probe = p.clone();
    if (world.collideSphere(probe, r.r[i] * 0.4) && probe.distanceTo(p) > 0.03) inside++;
  }
  out.floorGap.add(minGap);
  if (minGap < -0.04) out.belowFloor++;
  out.insideSolid.add(inside);
  let stretch = 0;
  for (const l of r.links) if (l.min === l.max && l.k >= 1) stretch = Math.max(stretch, Math.abs(r.x[l.i].distanceTo(r.x[l.j]) - l.max) / l.max);
  out.boneStretch.add(stretch);
  // Knie: nie nach hinten durchgebogen
  const px = r.x[J.hipL].clone().sub(r.x[J.hipR]).normalize();
  const py = r.x[J.spine].clone().sub(r.x[J.pelvis]);
  py.addScaledVector(px, -py.dot(px)).normalize();
  const pz = V().crossVectors(px, py);
  for (const l of r.legs) {
    const dir = r.x[l.kn].clone().sub(r.x[l.hip]).normalize();
    const fwd = pz.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(py.clone().negate(), dir));
    const m = r.x[l.an].clone().sub(r.x[l.hip]).multiplyScalar(-l.a / (l.a + l.b)).add(r.x[l.kn]).sub(r.x[l.hip]);
    out.kneeForward.add(m.dot(fwd));
  }
  // Sichtbares Skelett gegen Physik: wie weit weichen die Gelenke ab?
  const qBody = r.qBody, gp = r.groupPos;
  let dev = 0;
  for (const [name, bone] of Object.entries(JOINT_BONE)) {
    const e = r.pose.P[bone].clone().applyQuaternion(qBody).add(gp).distanceTo(r.x[J[name]]);
    out.jointError[name] = Math.max(out.jointError[name] || 0, +e.toFixed(3));
    dev = Math.max(dev, e);
  }
  out.meshError.add(dev);
  out.restHeight.add(Math.max(...r.x.map(p => p.y)) - (world.groundHeight(r.x[0].x, r.x[0].z, r.x[0].y + 0.3) ?? 0));
}

const corpseStats = () => ({
  floorGap: new Samples(), belowFloor: 0, insideSolid: new Samples(), boneStretch: new Samples(), kneeForward: new Samples(),
  meshError: new Samples(), restHeight: new Samples(), sleepTime: new Samples(), notAsleep: 0, forced: 0, forcedSpeed: new Samples(), jointError: {},
});
const corpseReport = c => ({
  floorGapMin: c.floorGap.v.length ? +Math.min(...c.floorGap.v).toFixed(3) : null, belowFloor: c.belowFloor, notAsleep: c.notAsleep,
  sleepTime: c.sleepTime.stats(2), insideSolidPoints: c.insideSolid.stats(2), boneStretch: c.boneStretch.stats(),
  kneeForwardMin: c.kneeForward.v.length ? +Math.min(...c.kneeForward.v).toFixed(3) : null, meshError: c.meshError.stats(), highestPoint: c.restHeight.stats(2), forcedToSleep: c.forced, forcedSpeed: c.forcedSpeed.stats(2), jointError: c.jointError,
});

function randomHit(rng, a) {
  const zone = rng.pick(['torso', 'torso', 'torso', 'head', 'arm', 'leg']);
  const y = { torso: 1.25, head: 1.65, arm: 1.2, leg: 0.5 }[zone];
  const ang = rng.range(0, Math.PI * 2);
  const dir = V(Math.cos(ang), rng.range(-0.25, 0.15), Math.sin(ang)).normalize();
  return { hit: { enemy: a, zone, point: a.pos.clone().setY(a.pos.y + y), side: rng() < 0.5 ? 1 : -1 }, dir };
}

// ---------- Gefechtsrunde ----------
function battle({ gltf, seed, seconds, difficulty, out, makeWorld = createTestWorld, pickGoal }) {
  const rng = makeRng(seed * 977 + 5);
  const events = createEvents();
  events.record = true;
  const world = makeWorld(events);
  const m = new EnemyManager({ scene: new THREE.Scene(), world, events, assets: { enemyGltf: gltf }, difficulty, seed });
  const spawns = [...world.level.spawnEnemies];
  for (let i = spawns.length - 1; i > 0; i--) { const k = rng.int(i + 1); [spawns[i], spawns[k]] = [spawns[k], spawns[i]]; }
  m.spawn(spawns.slice(0, 8), { patrols: world.level.patrols });

  const player = { position: V(...world.level.spawnPlayer.pos), eye: V(), velocity: V(), crouched: false, alive: true, lightOn: false, reloading: false };
  let path = null, idx = 0, wait = 1, speed = 1.4, shootT = 3, now = 0;
  const track = m.enemies.map(() => ({ feet: [null, null], toes: [null, null], planted: [false, false], stuck: 0, lastPos: V(), firstSee: -1, firstShot: false }));
  const pairs = new Map();

  events.on('enemy:shot', ({ origin, dir, enemy }) => {
    const i = m.enemies.indexOf(enemy), t = track[i];
    const wall = world.raycast(origin, dir, 120);
    const feet = player.position.clone().setY(player.position.y + 0.25);
    const top = player.position.clone().setY(player.position.y + (player.crouched ? 1.05 : 1.65));
    let d = rayCapsule(origin, dir, feet, top, 0.24);
    if (d >= 0 && wall && wall.distance < d) d = -1;
    out.shots++;
    if (d >= 0) out.hits++;
    else {
      const closest = origin.clone().addScaledVector(dir, Math.max(0, player.eye.clone().sub(origin).dot(dir))).distanceTo(player.eye);
      if (closest < 1.0) out.nearMisses++;
    }
    out.range.add(origin.distanceTo(player.eye));
    if (t && !t.firstShot) {
      t.firstShot = true;
      out.firstShots++;
      if (d >= 0) out.firstShotHits++;
      if (t.firstSee >= 0) out.sightToShot.add(now - t.firstSee);
    }
  });

  const play = () => {
    for (let frame = 0; frame < seconds * 60; frame++) {
      now = frame * DT;
      // Spieler: läuft zu zufälligen Punkten, bleibt ab und zu stehen
      player.velocity.set(0, 0, 0);
      wait -= DT;
      if (wait <= 0 && !path) {
        const goal = pickGoal ? pickGoal(m.env.nav, rng) : m.env.nav.randomNear(V(rng.range(-7, 7), 0, rng.range(-5, 12)), 0, 3, rng);
        path = goal && m.env.nav.findPath(player.position, goal, {});
        idx = 0;
        speed = rng.pick([1.4, 1.4, 2.8, 0.9]);
        player.crouched = speed < 1;
        if (!path || !path.length) { path = null; wait = 0.5; }
      }
      if (path) {
        const p = path[idx];
        const d = hdist(p, player.position);
        if (d < 0.2) { idx++; if (idx >= path.length) { path = null; wait = rng.range(0.5, 5); } }
        else {
          player.velocity.set((p.x - player.position.x) / d * speed, 0, (p.z - player.position.z) / d * speed);
          player.position.addScaledVector(player.velocity, DT);
          world.collideCapsule(player.position, 0.25, 1.7);
          for (const door of world.doors) if (!door.isOpen() && hdist(door.center, player.position) < 1.1) door.open(player.position, 1.5);
          if (frame % Math.round(36 / speed) === 0) events.emit('player:footstep', { pos: player.position.clone(), loudness: player.crouched ? 0.15 : speed > 2 ? 0.9 : 0.5 });
        }
      }
      const g = world.groundHeight(player.position.x, player.position.z, player.position.y + 0.6);
      if (g != null) player.position.y = g;
      player.eye.copy(player.position).setY(player.position.y + (player.crouched ? 1.1 : 1.65));

      // Spieler schießt gelegentlich auf Sichtbare
      shootT -= DT;
      if (shootT <= 0) {
        shootT = rng.range(0.4, 4);
        const seen = m.enemies.filter(a => a.alive && hdist(a.pos, player.position) < 25 && world.lineOfSight(player.eye, a.pos.clone().setY(a.pos.y + 1.3)));
        if (seen.length) {
          const a = rng.pick(seen);
          const dir = a.pos.clone().setY(a.pos.y + rng.range(0.4, 1.8)).sub(player.eye).normalize();
          dir.x += rng.gauss() * 0.03; dir.y += rng.gauss() * 0.02; dir.z += rng.gauss() * 0.03;
          dir.normalize();
          events.emit('player:shot', { origin: player.eye.clone(), dir });
          const wall = world.raycast(player.eye, dir, 80);
          const hit = m.hitscan(player.eye, dir, 80);
          if (hit && (!wall || wall.distance > hit.distance)) {
            out.playerHits++;
            if (m.damage(hit, 34, dir)?.killed) out.kills++;
          } else if (wall) events.emit('bullet:impact', { point: wall.point.clone(), normal: wall.normal.clone() });
        }
      }

      world.update(DT);
      const alive = m.aliveCount;
      if (frame === 0) for (const k of Object.keys(world.stats || {})) world.stats[k] = 0;
      const t0 = performance.now();
      m.update(DT, player);
      const ms = performance.now() - t0;
      if (frame > 120) {
        if (ms > 2) { out.slow++; if (ms > out.worstFrame.ms) out.worstFrame = { ms: +ms.toFixed(1), seed, t: +now.toFixed(2) }; }
        out.ms.add(ms);
        if (alive === 8) out.msFull.add(ms);
      }
      out.frames++;

      for (let i = 0; i < m.enemies.length; i++) {
        const a = m.enemies[i], t = track[i];
        const bad = checkFinite(a);
        if (bad) { out.nan.push({ seed, now, id: a.id, bad }); return; }
        if (!a.alive) continue;
        if (t.firstSee < 0 && a.senses.visible) t.firstSee = now;

        // Füße: stehende Füße dürfen nicht rutschen; Spreizung
        const q = new THREE.Quaternion().setFromAxisAngle(UP, a.anim.bodyYaw);
        const feet = [B.footL, B.footR].map(b => a.anim.pose.P[b].clone().applyQuaternion(q).add(a.anim.groupPos));
        // Beim Abrollen wandert das Fußgelenk um den liegenden Ballen: gerutscht ist nur, wenn beide wandern.
        const toes = [B.toeL, B.toeR].map(b => a.anim.pose.P[b].clone().applyQuaternion(q).add(a.anim.groupPos));
        for (let k = 0; k < 2; k++) {
          const planted = a.anim.feet[k].planted;
          if (planted && t.planted[k] && frame > 60) out.slide.add(Math.min(hdist(feet[k], t.feet[k]), hdist(toes[k], t.toes[k])));
          t.planted[k] = planted;
          t.feet[k] = feet[k];
          t.toes[k] = toes[k];
        }
        if (frame > 60) {
          const sep = hdist(feet[0], feet[1]);
          out.footSep.add(sep);
          if (sep > out.worstSep.sep) out.worstSep = { sep: +sep.toFixed(2), seed, now: +now.toFixed(1), id: a.id, speed: +Math.hypot(a.vel.x, a.vel.z).toFixed(2), state: a.brain.state, tactic: a.brain.tactic, crouched: a.brain.intent.crouch };
        }

        // Hänger: will irgendwohin, kommt aber nicht voran
        const I = a.brain.intent;
        const want = I.goal && hdist(I.goal, a.pos) > 0.7 && I.speed > 0.1;
        if (want && hdist(a.pos, t.lastPos) < 0.004) t.stuck += DT; else t.stuck = Math.max(0, t.stuck - DT * 4);
        t.lastPos.copy(a.pos);
        if (t.stuck > 4) {
          out.hangs.push({ seed, now: +now.toFixed(1), id: a.id, state: a.brain.state, tactic: a.brain.tactic, pos: a.pos.toArray().map(v => +v.toFixed(2)), goal: I.goal.toArray().map(v => +v.toFixed(2)),
            next: a.path?.slice(Math.max(0, a.pathIdx - 1), a.pathIdx + 3).map(p => [+p.x.toFixed(2), +p.z.toFixed(2)]), vel: [+a.vel.x.toFixed(2), +a.vel.z.toFixed(2)],
            doors: world.doors.filter(d => hdist(d.center, a.pos) < 2).map(d => ({ id: d.id, c: [+d.center.x.toFixed(2), +d.center.z.toFixed(2)], h: [+d.pivot.position.x.toFixed(2), +d.pivot.position.z.toFixed(2)], angle: +d.angle.toFixed(2), latched: d.latched })) });
          t.stuck = -20;
        }

        // Durch Wände / unter den Boden
        if (frame % 10 === 0) {
          const probe = a.pos.clone();
          world.collideCapsule(probe, 0.18, 1.5);
          out.penetration.add(hdist(probe, a.pos));
          const gy = world.groundHeight(a.pos.x, a.pos.z, a.pos.y + 0.6);
          if (gy != null) out.groundError.add(Math.abs(a.pos.y - gy));
        }
        for (let k = i + 1; k < m.enemies.length; k++) {
          const o = m.enemies[k];
          if (!o.alive) continue;
          const key = i * 100 + k;
          const d = hdist(a.pos, o.pos);
          if (d < 0.4) {
            const n = (pairs.get(key) || 0) + 1;
            pairs.set(key, n);
            if (n === 45) out.overlaps.push({ seed, now: +now.toFixed(1), ids: [a.id, o.id], d: +d.toFixed(2) });
          } else pairs.delete(key);
          out.minPair = Math.min(out.minPair, d);
        }
      }
    }
  };
  play();

  for (const k of Object.keys(world.stats || {})) out.queries[k] = (out.queries[k] || 0) + world.stats[k];
  for (const [name, p] of events.log) {
    const key = name === 'enemy:voice' ? `voice:${p.type}` : name;
    out.events[key] = (out.events[key] || 0) + 1;
  }
  // Rest töten und Leichen prüfen
  for (const a of m.enemies) {
    if (!a.alive) continue;
    const { hit, dir } = randomHit(rng, a);
    m.damage(hit, 500, dir);
  }
  player.alive = false;
  for (let f = 0; f < 60 * 9; f++) { world.update(DT); m.update(DT, player); }
  for (const a of m.enemies) {
    if (!a.ragdoll.asleep) out.corpses.notAsleep++;
    checkCorpse(a, world, out.corpses);
    const bad = checkFinite(a);
    if (bad) out.nan.push({ seed, id: a.id, bad, corpse: true });
  }
  m.dispose();
}

// ---------- viele einzelne Tode ----------
function deathStress({ gltf, seed, count, out, makeWorld = createTestWorld, pickGoal }) {
  const rng = makeRng(seed * 131 + 17);
  const events = createEvents();
  const world = makeWorld(events);
  const m = new EnemyManager({ scene: new THREE.Scene(), world, events, assets: { enemyGltf: gltf }, seed });
  const player = { position: V(-60, 0, -60), eye: V(-60, 1.7, -60), velocity: V(), crouched: false, alive: false, lightOn: false };
  m.buildNav(world.level.spawnEnemies.map(s => ({ pos: s.pos })), world.level.patrols);
  for (let n = 0; n < count; n++) {
    // Zufälliger Platz, auch nah an Wänden und Möbeln
    let p = null;
    for (let k = 0; k < 50 && !p; k++) p = pickGoal ? pickGoal(m.env.nav, rng) : m.env.nav.randomNear(V(rng.range(-9, 11), 0, rng.range(-9, 11)), 0, 2.5, rng);
    if (!p) continue;
    m.spawn([{ pos: [p.x, p.y, p.z], yaw: rng.range(0, 6.28) }], { patrols: [] });
    const a = m.enemies[m.enemies.length - 1];
    a.brain.update = () => {};
    const I = a.brain.intent;
    const goal = m.env.nav.randomNear(p, 1, 5, rng);
    const moving = rng() < 0.6 && !!goal;
    I.goal = moving ? goal.clone() : null;
    I.speed = rng.pick([1.15, 2.4, 3.9]);
    I.weapon = rng.pick(['carry', 'ready', 'aim']);
    I.crouch = rng() < 0.25 ? 1 : 0;
    I.face = moving && I.speed > 2 ? 'move' : 'aim';
    I.aim.set(p.x + rng.range(-5, 5), 1.3, p.z + rng.range(-5, 5));
    I.look.copy(I.aim);
    const warm = 20 + rng.int(71);
    for (let f = 0; f < warm; f++) { world.update(DT); m.update(DT, player); }
    const { hit, dir } = randomHit(rng, a);
    m.damage(hit, 500, dir);
    let slept = -1;
    for (let f = 0; f < 60 * 8; f++) {
      m.update(DT, player);
      if (a.ragdoll.asleep && a.weaponBody.asleep) { slept = f * DT; break; }
    }
    if (slept < 0) out.corpses.notAsleep++;
    else out.corpses.sleepTime.add(slept);
    if (a.ragdoll.asleep && a.ragdoll.age > 6.4) {
      out.corpses.forced++; out.corpses.forcedSpeed.add(a.ragdoll.speed);
    }
    checkCorpse(a, world, out.corpses);
    const bad = checkFinite(a);
    if (bad) out.nan.push({ seed, n, bad, corpse: true });
    const w = a.weaponBody.pos;
    const gy = world.groundHeight(w.x, w.z, w.y + 0.3);
    if (!Number.isFinite(w.y) || (gy != null && w.y < gy - 0.08)) out.weaponBelowFloor++;
    out.deaths++;
    // Leiche entfernen, damit die Liste klein bleibt
    a.dispose();
    m.enemies.pop();
  }
  m.dispose();
}

export function runSim({ gltf, rounds = 4, seconds = 90, deaths = 200, seed = 1, difficulty = 'normal', makeWorld, pickGoal } = {}) {
  const out = {
    frames: 0, shots: 0, hits: 0, nearMisses: 0, firstShots: 0, firstShotHits: 0, playerHits: 0, kills: 0, deaths: 0, weaponBelowFloor: 0,
    minPair: 99, slow: 0, worstFrame: { ms: 0 }, nan: [], hangs: [], overlaps: [], events: {}, queries: {}, worstSep: { sep: 0 },
    ms: new Samples(), msFull: new Samples(), range: new Samples(), sightToShot: new Samples(), slide: new Samples(), footSep: new Samples(),
    penetration: new Samples(), groundError: new Samples(), corpses: corpseStats(),
  };
  const t0 = performance.now();
  for (let r = 0; r < rounds; r++) battle({ gltf, seed: seed + r, seconds, difficulty, out, makeWorld, pickGoal });
  if (deaths) deathStress({ gltf, seed, count: deaths, out, makeWorld, pickGoal });
  return {
    config: { rounds, seconds, deaths, seed, difficulty, wallClockS: +((performance.now() - t0) / 1000).toFixed(1) },
    nan: out.nan.slice(0, 5), nanCount: out.nan.length,
    performanceMs: { all: out.ms.stats(), eightAlive: out.msFull.stats(), framesOver2ms: out.slow, worstFrame: out.worstFrame },
    queriesPerFrame: Object.fromEntries(Object.entries(out.queries).map(([k, v]) => [k, +(v / Math.max(1, out.frames)).toFixed(1)])),
    combat: {
      shots: out.shots, hitRate: +(out.hits / Math.max(1, out.shots)).toFixed(3), nearMissRate: +(out.nearMisses / Math.max(1, out.shots)).toFixed(3),
      firstShots: out.firstShots, firstShotHits: out.firstShotHits, sightToFirstShotS: out.sightToShot.stats(2), range: out.range.stats(1),
      playerHits: out.playerHits, killsByPlayer: out.kills,
    },
    movement: {
      plantedFootSlideM: out.slide.stats(4), footSeparationM: out.footSep.stats(2), widestStance: out.worstSep,
      wallPenetrationM: out.penetration.stats(), groundErrorM: out.groundError.stats(),
      hangs: out.hangs.slice(0, 6), hangCount: out.hangs.length, overlaps: out.overlaps.slice(0, 6), overlapCount: out.overlaps.length,
      minEnemyDistance: +out.minPair.toFixed(2),
    },
    corpses: { deaths: out.deaths, weaponBelowFloor: out.weaponBelowFloor, ...corpseReport(out.corpses) },
    events: out.events,
  };
}
