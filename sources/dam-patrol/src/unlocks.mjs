// Permanent unlocks are a separate ledger from each region's checkpoint.
// A player can retry a challenge, but a completed one never pays twice.
export const tracks = [
  {
    name: 'Engineering',
    color: '#b87515',
    nodes: [
      [
        'mill',
        'Water mill',
        'mill',
        2,
        'Build a mill to convert flowing water into power for nearby towers.',
      ],
      [
        'bank',
        'Reserve fund',
        'coin',
        4,
        'Earn 10% interest on coins held at the end of each wave, up to 14 coins.',
      ],
      [
        'precision',
        'Clean sweep',
        'hammer',
        4,
        'A leak-free wave earns another 14 coins. Spend early to protect the bonus.',
      ],
      [
        'dynamo',
        'Thunder gate',
        'fork',
        8,
        'Your first two gate turns during a wave each remove up to 14 water near the fork. Time them to hit a crest.',
      ],
    ],
  },
  {
    name: 'Safeguards',
    color: '#17818a',
    nodes: [
      [
        'cistern',
        'Cistern',
        'cistern',
        2,
        'Unlock a storage tower that catches peaks. Build a pump nearby to empty its tank faster.',
      ],
      [
        'spill',
        'Spillway',
        'wave',
        4,
        'An emergency drain catches the first 8 water that would hit the dam each wave.',
      ],
      [
        'crew',
        'Repair crew',
        'heart',
        4,
        'Repair 5 dam points after surviving a wave with less than 10 damage.',
      ],
      [
        'backwash',
        'Backwash',
        'compass',
        8,
        'Once per wave, the first damaging leak sends the last stretch of river roaring back upstream.',
      ],
    ],
  },
  {
    name: 'Rivercraft',
    color: '#5a52be',
    nodes: [
      [
        'chill',
        'Cold snap',
        'slap',
        2,
        'Every tail slap leaves a patch of ice that slows water for 2.5 seconds.',
      ],
      [
        'echo',
        'Echo slap',
        'frost',
        4,
        'A slap on either fork also strikes the same point on the other fork.',
      ],
      [
        'wake',
        'Still waters',
        'vortex',
        4,
        'Each whirlpool leaves a smaller drain at its starting point for 4 seconds. Drag the main one away.',
      ],
      [
        'mirror',
        'Twin tides',
        'map',
        8,
        'While your whirlpool is on a fork, a second vortex follows its position on the opposite fork.',
      ],
    ],
  },
];
export const research = Object.fromEntries(
  tracks.flatMap(({ nodes }, r) =>
    nodes.map(([id, name, icon, cost, desc], i) => [
      id,
      {
        id,
        name,
        icon,
        cost,
        desc,
        r,
        i,
        needs: i === 0 ? [] : i === 3 ? [nodes[1][0], nodes[2][0]] : [nodes[0][0]],
      },
    ]),
  ),
);
const tasks = [
  ['Dry boots', 'Stop the wave without a leak.', (g) => g.leaked < 0.5],
  ['Gatekeeper', 'Turn the gate while water flows through it.', (g) => g.wetTurns > 0],
  ['Hands off', 'Clear the wave without using a whirlpool.', (g) => g.casts === 0],
  ['Watch the banks', 'Keep damage under 6 points.', (g) => g.leaked < 6],
  ['Slap relay', 'Land two tail slaps this wave.', (g) => g.slaps >= 2],
  ['Savings', 'Keep at least 35 coins until the wave ends.', (g) => g.lowestCoins >= 35],
  ['Quick thinker', 'Switch the gate twice while water flows through it.', (g) => g.wetTurns >= 2],
  [
    'Team effort',
    'Finish with four different tower types.',
    (g) => new Set(g.towers.filter(Boolean).map((t) => t.kind)).size >= 4,
  ],
  ['Ice breaker', 'Finish with less than 10 damage and no tail slaps.', (g) => g.leaked < 10 && !g.slaps],
  ['Full steam', 'Use a whirlpool and turn the gate as water flows.', (g) => g.casts > 0 && g.wetTurns > 0],
  ['Flood insurance', 'Keep 50 coins in reserve throughout the wave.', (g) => g.lowestCoins >= 50],
  ['Master engineer', 'Stop every leak in the final flood.', (g) => g.leaked < 0.5],
];
export function challenge(n) {
  const [name, desc, pass] = tasks[(n - 1) % tasks.length];
  return { name, desc, pass };
}
export function emptyProfile() {
  return { skills: [], records: {}, current: 'valley:normal' };
}
export function slotKey(g) {
  return g.mapId + ':' + g.difficulty;
}
export function readProfile(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {}
  const p = emptyProfile();
  if (data?.records && typeof data.records === 'object') {
    for (const [key, r] of Object.entries(data.records)) {
      if (
        !/^(valley|canyon|alpine):(normal|expert)$/.test(key) ||
        !r ||
        !Number.isInteger(r.best) ||
        r.best < 0
      )
        continue;
      p.records[key] = {
        best: r.best,
        objectives: (r.objectives | 0) & 4095,
        perfect: (r.perfect | 0) & 4095,
      };
    }
    if (/^(valley|canyon|alpine):(normal|expert)$/.test(data.current)) p.current = data.current;
    if (Array.isArray(data.skills)) for (const id of data.skills) learn(p, id);
  }
  return p;
}
export function wins(p) {
  return Object.values(p.records).reduce((n, r) => n + Math.min(12, r.best), 0);
}
export function stars(p) {
  const bonus = Object.values(p.records).reduce(
    (s, r) => s + (r.objectives || 0).toString(2).split('1').length - 1,
    0,
  );
  return 2 + wins(p) + bonus - p.skills.reduce((n, id) => n + research[id].cost, 0);
}
export function reachable(p, node) {
  return !node.needs.length || node.needs.some((id) => p.skills.includes(id));
}
export function learn(p, id) {
  const node = research[id];
  if (!node || !node.cost || !reachable(p, node) || p.skills.includes(id) || stars(p) < node.cost)
    return false;
  p.skills.push(id);
  return true;
}
export function award(p, g) {
  if (g.practice || !g.last) return 0;
  const { wave, goal, leaked } = g.last;
  const before = stars(p),
    rec = (p.records[slotKey(g)] ??= { best: 0, objectives: 0, perfect: 0 });
  rec.best = Math.max(wave, rec.best);
  if (wave <= 12) {
    if (goal) rec.objectives |= 1 << (wave - 1);
    if (leaked < 0.5) rec.perfect |= 1 << (wave - 1);
  }
  return stars(p) - before;
}
export const mapCost = { valley: 0, canyon: 3, alpine: 7 };
