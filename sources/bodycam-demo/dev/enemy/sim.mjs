// Dauertest ohne Browser (Platzhaltermodell, weil das echte GLB Draco-komprimiert ist):
//   node sources/bodycam-demo/dev/enemy/sim.mjs [rounds=4] [seconds=90] [deaths=200] [seed=1] [difficulty=normal]
// Mit dem echten Modell im Browser: index.html?scene=sim
import { runSim } from './simcore.js';
import { createPlaceholderEnemy } from './placeholder.js';

const opts = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')).map(([k, v]) => [k, +v || v]));
const result = runSim({ gltf: createPlaceholderEnemy(), ...opts });
console.log(JSON.stringify(result, null, 1));
const m = result.movement, c = result.corpses;
const failed = [
  result.nanCount && 'NaN', c.belowFloor && 'Leiche unter Boden', c.notAsleep && 'Leiche kommt nicht zur Ruhe',
  c.weaponBelowFloor && 'Waffe unter Boden', m.hangCount && 'Hänger',
].filter(Boolean);
console.log(failed.length ? `FEHLGESCHLAGEN: ${failed.join(', ')}` : 'BESTANDEN');
process.exit(failed.length ? 1 : 0);
