// Pulses are [start in seconds, duration, water per second]. A spring adds
// [branch, fraction of channel length] to place its inflow beyond the gate.
// Rain is a total, distributed over the entire wave on the two branches.
export const CAMPAIGN_LENGTH = 12;

const weather = {
  '': ['Clear', 'All towers work at full strength.'],
  silt: ['Silt', 'Pumps draw 35% less water unless they have a screen.'],
  warm: ['Heat', 'Frost slows water 35% less unless the tower has rime.'],
  cold: ['Deep freeze', 'Boilers evaporate 30% less water.'],
  rush: ['Rapids', 'Fast water leaves less time to drain it. Mills thrive here.'],
};

function wave(name, hint, speed, hazard, pulses, rain = 0, springs = []) {
  const sources = pulses.concat(springs);
  return {
    name,
    hint,
    speed,
    hazard,
    pulses,
    rain,
    springs,
    duration: Math.max(...sources.map(([start, length]) => start + length)),
    total: rain + sources.reduce((sum, [, length, rate]) => sum + length * rate, 0),
  };
}

// Preserve the first three learning encounters, then teach rain, rapids,
// individual springs, air temperature and silt in separate encounters.
const valley = [
  wave('First trickle', 'Two gentle surges. Try a pump beside each fork.', 103, '', [
    [0, 4.4, 11],
    [6.7, 3.8, 12],
  ]),
  wave('Twin crests', 'Slap the first crest upstream to give the pumps another pass.', 115, '', [
    [0, 4.7, 17],
    [6.5, 4.4, 18],
  ]),
  wave('Spring melt', 'Two peaks ride a steady flow. Slow the current near a boiler.', 112, '', [
    [0, 12, 16],
    [3, 2, 9],
    [8, 2, 9],
  ]),
  wave(
    'Cloudburst',
    'Rain feeds both forks past the gate. Cover the bend where they meet.',
    118,
    '',
    [
      [0, 6, 16],
      [8, 4.5, 18],
    ],
    85,
  ),
  wave('Flash flood', 'Save the whirlpool for the middle crest. It carries the most water.', 155, 'rush', [
    [0, 3.2, 25],
    [5, 3.6, 36],
    [10, 3.5, 27],
  ]),
  wave(
    'Hidden spring',
    'A lower spring opens at 4s. Send the main flow up while it runs.',
    123,
    '',
    [
      [0, 12, 22],
      [8, 3, 16],
    ],
    24,
    [[4, 6, 14, 2, 0.39]],
  ),
  wave(
    'Mudslide',
    'The upper bend fills first. Try a grove beside the spring.',
    119,
    'silt',
    [
      [0, 6, 31],
      [8, 6, 38],
    ],
    0,
    [[0, 5, 17, 1, 0.51]],
  ),
  wave(
    'Hot springs',
    'Both springs run during the lull at the gate. Keep a boiler near the join.',
    137,
    'warm',
    [
      [0, 5, 40],
      [10, 5, 42],
    ],
    40,
    [
      [4, 5, 15, 1, 0.31],
      [6, 4, 17, 2, 0.56],
    ],
  ),
  wave(
    'First frost',
    'A late spring pours into the upper bend. Keep a pump downstream.',
    129,
    'cold',
    [
      [0, 15, 33],
      [3, 4, 19],
    ],
    60,
    [[10, 5, 15, 1, 0.63]],
  ),
  wave(
    'Thunder run',
    'A lower spring opens as the second crest hits. Route that crest up.',
    166,
    'rush',
    [
      [0, 5, 47],
      [6, 5, 53],
      [12, 4, 42],
    ],
    105,
    [[6, 4, 18, 2, 0.47]],
  ),
  wave(
    'Red river',
    'Silt arrives with two surges. The lower spring outlasts the upper one.',
    139,
    'silt',
    [
      [0, 7, 49],
      [9, 7, 56],
    ],
    60,
    [
      [2, 5, 16, 1, 0.27],
      [11, 5, 17, 2, 0.44],
    ],
  ),
  wave(
    'The deluge',
    'Three peaks, two springs and steady rain. Save a whirlpool for the join.',
    158,
    'rush',
    [
      [0, 18, 33],
      [0, 3, 22],
      [7, 4, 22],
      [15, 3, 31],
    ],
    119,
    [
      [4, 5, 16, 2, 0.52],
      [11, 5, 16, 1, 0.47],
    ],
  ),
];

// The upper chute is fast. Side inflows on the long lower path make
// sending everything down it a poor default once the gorge starts to fill.
const canyon = [
  wave('Dry wash', 'The upper chute is fast. Route the first two crests down the long bend.', 108, '', [
    [0, 3, 15],
    [6, 4, 13],
  ]),
  wave(
    'Seepage',
    'A spring feeds the lower bend. Give it a tower or turn the gate up.',
    112,
    '',
    [[0, 10, 13]],
    0,
    [[3, 4, 8, 2, 0.42]],
  ),
  wave('Clay banks', 'Silt clogs pumps. Feed the short, heavy crests to a boiler.', 111, 'silt', [
    [0, 3, 24],
    [5, 3, 26],
    [10, 3, 23],
  ]),
  wave(
    'Copper chute',
    'The first crest starts halfway down the upper chute. Guard the join.',
    148,
    'rush',
    [
      [2, 6, 21],
      [10, 4, 22],
    ],
    0,
    [[0, 3, 17, 1, 0.49]],
  ),
  wave(
    'Sunbaked',
    'The lower spring runs for 10s. Give it room while the gate is open.',
    124,
    'warm',
    [
      [0, 4, 28],
      [7, 4, 34],
    ],
    0,
    [[1, 10, 9, 2, 0.35]],
  ),
  wave(
    'Rust falls',
    'Rain and silt arrive together. Place a grove where the streams meet.',
    126,
    'silt',
    [
      [0, 12, 24],
      [6, 3, 14],
    ],
    90,
  ),
  wave(
    'Box canyon',
    'An upper spring gives way to a lower one. Switch the gate as they trade.',
    141,
    '',
    [[0, 14, 26]],
    0,
    [
      [0, 6, 11, 1, 0.38],
      [7, 6, 12, 2, 0.55],
    ],
  ),
  wave(
    'Rockslide',
    'Two short jets erupt near the join. Keep a whirlpool for the second.',
    159,
    'rush',
    [
      [0, 5, 36],
      [6, 7, 40],
    ],
    0,
    [
      [2, 2, 32, 1, 0.61],
      [10, 2, 35, 2, 0.68],
    ],
  ),
  wave(
    'Dry lightning',
    'Four sharp crests test storage. Alternate routes so each bank can drain.',
    151,
    'warm',
    [
      [0, 3, 51],
      [4, 3, 55],
      [8, 3, 48],
      [12, 3, 56],
    ],
    70,
  ),
  wave(
    'Red dust',
    'The lower channel carries silt from two springs. Bolster its far end.',
    138,
    'silt',
    [
      [0, 8, 38],
      [9, 7, 41],
    ],
    60,
    [
      [0, 9, 11, 2, 0.23],
      [8, 8, 12, 2, 0.59],
    ],
  ),
  wave(
    'Spillway',
    'Rain falls between two heavy crests. Watch the upper chute at 9s.',
    166,
    'rush',
    [
      [0, 6, 58],
      [11, 6, 62],
    ],
    116,
    [[9, 6, 22, 1, 0.46]],
  ),
  wave(
    'Canyon breach',
    'The lower bank breaks twice. Use the clear gap between bursts to drain it.',
    153,
    'silt',
    [
      [0, 18, 39],
      [6, 5, 22],
    ],
    58,
    [
      [0, 5, 16, 2, 0.39],
      [6, 6, 15, 1, 0.36],
      [13, 5, 18, 2, 0.54],
    ],
  ),
];

// A short outlet rewards separate lines of defense on both arms. Side
// inflows from the ice often arrive before the first crest from the gate.
const alpine = [
  wave(
    'Snowmelt',
    'Both banks thaw before the gate opens. Try a pump on each branch.',
    105,
    '',
    [[3, 6, 11]],
    0,
    [
      [0, 3, 5, 1, 0.19],
      [0, 3, 5, 2, 0.19],
    ],
  ),
  wave(
    'Blue ice',
    'Cold weakens boilers. Watch for the late crest on the lower run.',
    118,
    'cold',
    [
      [0, 5, 14],
      [7, 4, 15],
    ],
    0,
    [[7, 4, 7, 2, 0.32]],
  ),
  wave(
    'Split glacier',
    'The upper branch thaws first. Send the first gate pulse down.',
    120,
    '',
    [
      [0, 4, 19],
      [7, 4, 20],
    ],
    0,
    [
      [0, 4, 8, 1, 0.31],
      [6, 4, 8, 2, 0.33],
    ],
  ),
  wave(
    'Sky river',
    'Steady rain on the ice. Keep a pump on each side of the island.',
    123,
    'cold',
    [[0, 12, 15]],
    90,
  ),
  wave(
    'Ice shelf',
    'A quick pair of bursts hits the upper branch. Aim a whirlpool there.',
    160,
    'rush',
    [[0, 11, 22]],
    0,
    [
      [1, 2, 21, 1, 0.41],
      [7, 2, 26, 1, 0.41],
    ],
  ),
  wave(
    'Warm front',
    'Both springs peak between gate pulses. Spend that gap draining the banks.',
    128,
    'warm',
    [
      [0, 4, 34],
      [10, 4, 36],
    ],
    0,
    [
      [4, 6, 12, 1, 0.48],
      [4, 6, 12, 2, 0.48],
    ],
  ),
  wave(
    'Glacier flour',
    'Cloudy meltwater slows the pumps. Spread your boilers along both banks.',
    127,
    'silt',
    [[0, 14, 27]],
    42,
    [
      [2, 4, 10, 2, 0.27],
      [9, 4, 10, 1, 0.4],
    ],
  ),
  wave(
    'Cold snap',
    'The lower spring keeps running after the gate shuts. Protect the last bend.',
    139,
    'cold',
    [
      [0, 6, 34],
      [7, 5, 37],
    ],
    40,
    [
      [0, 5, 14, 1, 0.42],
      [9, 7, 14, 2, 0.5],
    ],
  ),
  wave(
    'White rush',
    'Both springs hit at once. Slow the main surge before it catches them.',
    163,
    'rush',
    [
      [0, 5, 47],
      [6, 6, 44],
    ],
    0,
    [
      [4, 5, 20, 1, 0.37],
      [4, 5, 20, 2, 0.4],
    ],
  ),
  wave(
    'Rain on snow',
    'Both slopes shed water for 14s. Save a whirlpool for the late crest.',
    140,
    'warm',
    [
      [0, 6, 41],
      [10, 6, 42],
    ],
    120,
    [
      [1, 14, 8, 1, 0.26],
      [1, 14, 8, 2, 0.24],
    ],
  ),
  wave(
    'Deep winter',
    'Watch the springs at 0s, 5s and 10s. Send gate water to the other fork.',
    145,
    'cold',
    [[0, 16, 43]],
    0,
    [
      [0, 5, 18, 1, 0.39],
      [5, 5, 20, 2, 0.46],
      [10, 5, 19, 1, 0.59],
    ],
  ),
  wave(
    'Glacier break',
    'The last two springs open near the dam. Keep your whirlpool in reserve.',
    158,
    'rush',
    [
      [0, 8, 42],
      [9, 9, 46],
    ],
    108,
    [
      [0, 6, 10, 1, 0.24],
      [0, 6, 11, 2, 0.26],
      [12, 5, 14, 1, 0.66],
      [12, 5, 14, 2, 0.65],
    ],
  ),
];

const campaigns = {
  valley: { waves: valley, current: [1, 1, 1, 1] },
  canyon: { waves: canyon, current: [1, 1.22, 0.91, 1] },
  alpine: { waves: alpine, current: [1, 0.96, 1.09, 1] },
};

export function forecast(n, mapId = 'valley', difficulty = 'normal') {
  const { waves, current } = campaigns[mapId] ?? campaigns.valley;
  const extra = Math.max(0, n - CAMPAIGN_LENGTH);
  // Revisit six different flood shapes in overtime. Normalize the inflow
  // before scaling so the first overtime wave cannot be easier by volume.
  const source = waves[extra ? 6 + ((extra - 1) % 6) : n - 1];
  const expert = difficulty === 'expert';
  const scale =
    (1 + 0.045 * Math.max(0, Math.min(CAMPAIGN_LENGTH, n) - 4)) *
    (expert ? 1.15 : 1) *
    (extra ? (waves[CAMPAIGN_LENGTH - 1].total / source.total) * 1.09 ** Math.min(extra, 120) : 1);
  const [hazardName, hazardHint] =
    source.rain && !source.hazard
      ? ['Rain', 'Water falls on both forks past the gate.']
      : weather[source.hazard];
  return {
    name: extra ? 'Overtime ' + extra : source.name,
    hint: source.hint,
    speed: Math.min(205, Math.round((source.speed + extra * 3) * (expert ? 1.05 : 1))),
    pulses: source.pulses.map((p) => p.slice()),
    duration: source.duration,
    volume: source.total * scale,
    rain: source.rain,
    scale,
    hazard: source.hazard,
    hazardName,
    hazardHint,
    springs: source.springs.map((s) => s.slice()),
    current: current.slice(),
  };
}

// Integrate the overlap of each rectangular inflow with this tick. Partial
// ticks at either end of a pulse neither add nor lose water at high speed.
function overlap(t, end, start, duration) {
  return Math.max(0, Math.min(end, start + duration) - Math.max(t, start));
}

export function inject(g, dt) {
  const { f, paths, time, rainCells } = g;
  if (time >= f.duration || dt <= 0) return;
  const end = time + dt;
  let amount = 0;
  for (const [start, length, rate] of f.pulses) {
    amount += overlap(time, end, start, length) * rate * f.scale;
  }
  paths[0].cells[0].h += amount;
  for (const [start, length, rate, pathId, frac] of f.springs) {
    const water = overlap(time, end, start, length) * rate * f.scale;
    if (water <= 0) continue;
    const branch = paths[pathId].cells;
    branch[Math.floor(frac * branch.length)].h += water;
    amount += water;
  }
  if (f.rain) {
    const rain = (f.rain * f.scale * overlap(time, end, 0, f.duration)) / f.duration;
    const perCell = rain / rainCells.length;
    for (const c of rainCells) c.h += perCell;
    amount += rain;
  }
  g.injected += amount;
}
