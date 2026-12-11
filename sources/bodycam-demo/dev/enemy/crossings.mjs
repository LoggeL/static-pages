// Regression test for opposing pedestrians on the shipped house mesh.
// Run with node sources/bodycam-demo/dev/enemy/crossings.mjs
import assert from 'node:assert/strict';
import { makeRng } from '../../src/enemy/math.js';
import { EnemyManager } from '../../src/enemy/manager.js';
import { Agent } from '../../src/enemy/agent.js';
import { world, nav, indoor, v, scenarios } from './house.js';
let log = [];
for (const door of world.doors) {
  const open = door.open.bind(door);
  door.open = (pos, speed, ...rest) => {
    log.push(door.name);
    open(pos, speed, ...rest);
  };
}
function walk(pairs, hz = 60, length = 10) {
  for (const d of world.doors) d.reset();
  nav.penalty.fill(0);
  nav.penalized.clear();
  nav.doorPen.fill(0);
  // Give the steering code fixed destinations so random routines cannot mask a blocked doorway.
  const agents = [],
    env = { agents, world, nav, indoor, rng: makeRng(137), time: 0, pathBudget: 2, doorOpened() {} };
  let count = 0,
    minSeparation = Infinity;
  log = [];
  for (const [[x, z], [gx, gz], speed = 1.15] of pairs) {
    const pos = v(x, 0, z),
      goal = v(gx, 0, gz);
    const yaw = Math.atan2(gx - x, gz - z);
    let o = Object.assign(Object.create(Agent.prototype), {
      env,
      id: agents.length,
      alive: true,
      pos,
      vel: v(),
      brain: { state: 'patrol', intent: { goal, speed, crouch: 0, face: 'move' } },
      anim: { bodyYaw: yaw, crouch: { x: 0 }, fHip: { x: 0 } },
      path: null,
      pathGoal: v(),
      pathIdx: 0,
      bound: indoor(pos),
      repathT: 0,
      stuckT: 0,
      stuckCount: 0,
      stuckRef: pos.clone(),
      nudge: v(),
      nudgeT: 0,
      waitAt: v(),
      doorWait: 0,
      doorCool: 0,
      knock: v(),
      goal,
    });
    agents.push(o);
  }
  const m = { env, enemies: agents, doorRefresh: [], doorBy: [] };
  env.doorOpened = (p) => m.doorBy.push({ x: p.x, z: p.z, t: env.time });
  for (const d of world.doors)
    d.events = {
      emit(event, data) {
        if (event === 'door:moved') EnemyManager.prototype.onDoor.call(m, data);
      },
    };
  let dt = 1 / hz;
  for (let i = 0; i < length * hz; i++) {
    world.update(dt, agents);
    env.time += dt;
    env.pathBudget = 2;
    nav.decay(dt);
    for (let n = m.doorRefresh.length - 1; n >= 0; n--)
      if (m.doorRefresh[n].at <= env.time) {
        nav.refreshDoors(m.doorRefresh[n].pos);
        m.doorRefresh.splice(n, 1);
      }
    EnemyManager.prototype.separate.call({ enemies: agents, env });
    for (let n = 0; n < agents.length; n++) {
      const a = agents[(i + n) % agents.length];
      a.steer(dt, null);
      if (a.vel.lengthSq() > 0.1) a.anim.bodyYaw = Math.atan2(a.vel.x, a.vel.z);
      if (!a.reached && a.pos.distanceTo(a.goal) < 0.35) {
        a.reached = true;
        count++;
        a.brain.intent.goal = null;
      }
    }
    if (agents.length === 2) minSeparation = Math.min(minSeparation, agents[0].pos.distanceTo(agents[1].pos));

    if (count === agents.length) break;
  }
  const short = (a) => +a.toFixed(2);
  return {
    count,
    t: short(env.time),
    opens: log,
    end: agents.map((o) => [short(o.pos.x), short(o.pos.z)]),
    gap: short(minSeparation),
  };
}

let passed = 0,
  total = 0;
for (const [name, route] of Object.entries(scenarios)) {
  const rs = [];
  for (const speed of [0.98, 1.15, 1.26])
    for (const hz of [30, 60, 90])
      for (const reverse of [0, 1]) {
        const f = [...route, speed],
          r = [...route.slice().reverse(), speed],
          result = walk(reverse ? [r, f] : [f, r], hz, name === 'bedshop' ? 35 : 10);
        rs.push({ ...result, hz, speed, reverse });
      }
  const success = rs.filter((r) => r.count === 2);
  passed += success.length;
  total += rs.length;
  console.log(
    name,
    success.length,
    '/',
    rs.length,
    'max.time',
    Math.max(...rs.map((r) => r.t)),
    'max.open',
    Math.max(...rs.map((r) => r.opens.length)),
    'min.gap',
    Math.min(...rs.map((r) => r.gap)),
  );
  for (const r of rs) {
    assert.equal(r.count, 2, JSON.stringify({ name, ...r }));
    assert.ok(r.gap >= 0.48, 'overlap: ' + JSON.stringify({ name, ...r }));
    const hallway = ['frontHall', 'hall', 'gallery'].includes(name);
    if (hallway) assert.equal(r.opens.length, 0, name);
    else assert.ok(r.opens.length >= 1 && r.opens.length <= 4, 'door cycles: ' + JSON.stringify({ name, ...r }));
  }
}
console.log('opposing arrivals', passed, 'of', total);
console.log(
  'bedroom 60Hz',
  walk([
    [
      [0, -3.5],
      [2.3, -3.45],
    ],
    [
      [2.3, -3.45],
      [0, -3.5],
    ],
  ]),
);
