// Eine Spielpartie ohne DOM: Gelände, Wasser, Wesen und Mond. Läuft so auch in Node (Tests, Bots).
import { DT } from '../config.js';
import { Terrain } from '../sim/terrain.js';
import { FluidSim } from '../sim/fluid.js';
import { World } from './entities.js';
import { Moon } from './moon.js';

const SETTLE_STEPS = 75; // Meer beruhigen und Boote aufschwimmen lassen, bevor man es sieht

function seeded(text) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSession(level, { emit = () => {} } = {}) {
  let live = false;
  const send = (name, data) => {
    if (live) emit(name, data);
  };
  const terrain = new Terrain();
  const sim = new FluidSim(terrain);
  const world = new World({ sim, terrain, emit: send });
  level.build({ terrain, sim, world, rng: seeded(level.id) });
  const moon = new Moon(level.tools);
  for (let i = 0; i < SETTLE_STEPS; i++) {
    sim.step(DT);
    world.update(DT, moon);
  }
  live = true;

  let time = 0;
  return {
    level,
    terrain,
    sim,
    world,
    moon,
    get time() {
      return time;
    },
    // control: { tx, ty, primary, secondary } – genau ein fester Zeitschritt
    step(control) {
      moon.update(control, { sim, terrain, emit: send }, DT);
      sim.step(DT);
      world.update(DT, moon);
      time += DT;
    },
  };
}
