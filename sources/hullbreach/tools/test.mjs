/** Runs every tools/*-test.mjs, four at a time, and prints only what failed. A failed one gets a second run alone, because time limits also suffer from other programs; that is reported. `node tools/test.mjs shield walk` picks some. */
import { spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url)), pick = process.argv.slice(2);
const files = (await readdir(dir)).filter((f) => f.endsWith('-test.mjs') && (!pick.length || pick.some((p) => f.startsWith(p)))).sort(); let bad = 0;
const again = [];
const run = (f, last = false) => new Promise((done) => {
  const t = performance.now(), c = spawn(process.execPath, [path.join(dir, f)], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
  c.on('close', (code) => { const s = `${((performance.now() - t) / 1000).toFixed(1)} s`; if (code && !last) { again.push(f); console.log(`noch mal ${f} ${s}: ${out.split('\n').filter((l) => /^(FEHL|not ok|.*[Ee]rror)/.test(l)).slice(0, 2).join(' | ').slice(0, 200)}`); done(); return; }
    if (code) bad++; console.log(`${code ? 'FEHL' : 'ok  '} ${f} ${s}${last ? ' (zweiter Lauf, allein)' : ''}`); if (code) console.log(out.split('\n').slice(-30).join('\n')); done(); });
});
await Promise.all([0, 1, 2, 3].map(async () => { while (files.length) await run(files.shift()); }));
for (const f of again) await run(f, true);
process.exitCode = bad ? 1 : 0;
