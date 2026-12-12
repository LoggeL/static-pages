import { fresh } from './game.js';

// Hand-picked formations for the normal simulation. Each entry is
// [species, stars, starting hex, ...equipment]. There is no separate AI,
// damage modifier, outcome script, or search when a trial starts.
const trials = {
  4: {
    seed: 3215022,
    relics: [8],
    team: [
      [0, 1, 26, 21],
      [6, 1, 22, 17],
      [2, 1, 24, 12],
      [1, 2, 29, 10],
      [7, 1, 30],
    ],
  },
  9: {
    seed: 7073481,
    relics: [2, 8, 10],
    team: [
      [13, 1, 26, 21],
      [19, 1, 22, 19],
      [7, 2, 41, 23],
      [1, 2, 35, 24],
      [2, 2, 27, 19],
      [14, 1, 36, 24],
    ],
  },
  14: {
    seed: 2103784,
    relics: [2, 5, 6, 8, 11],
    team: [
      [3, 2, 29, 11],
      [15, 2, 26, 13],
      [9, 2, 31, 20],
      [21, 1, 30, 22],
      [5, 2, 23, 18],
      [17, 2, 39, 22],
      [0, 2, 22, 11, 21],
    ],
  },
  19: {
    seed: 6967619,
    training: 9,
    relics: [0, 1, 2, 8, 9],
    team: [
      [20, 2, 25, 9],
      [2, 1, 26, 18],
      [8, 2, 38, 26],
      [6, 1, 23, 19],
      [9, 1, 30, 26],
      [21, 2, 33, 22],
      [13, 2, 22, 9],
      [16, 1, 29, 25, 20],
    ],
  },
  24: {
    seed: 2629050,
    training: 9,
    relics: [0, 2, 5, 6, 8, 10],
    team: [
      [5, 2, 23, 18],
      [11, 2, 22, 7, 21],
      [17, 3, 40, 25],
      [23, 2, 37, 23],
      [2, 2, 25, 13, 19],
      [14, 3, 39, 25],
      [20, 2, 26, 7],
      [21, 2, 36, 24],
    ],
  },
  29: {
    seed: 4993237,
    training: 6,
    relics: [0, 1, 2, 6, 8, 9, 10],
    team: [
      [4, 3, 29, 26, 25],
      [10, 3, 26, 9],
      [16, 3, 31, 24],
      [22, 2, 24, 17, 13],
      [6, 2, 23, 19],
      [18, 2, 30, 23],
      [12, 2, 40, 10, 22],
      [21, 2, 33, 24],
    ],
  },
};

export function trialState(index) {
  if (!Number.isInteger(index) || !trials[index]) throw new RangeError('Keine Bossprobe für diese Welle.');
  const { seed, training = 0, relics, team } = trials[index];
  const roster = team.map(([id, star, pos, ...gear], i) => ({ uid: i + 1, id, star, pos, gear }));
  return {
    ...fresh(seed, 1),
    wave: index,
    won: index,
    uid: roster.length,
    level: roster.length,
    roster,
    training,
    relics: [...relics],
    bag: [],
    shop: [3, 7, 0, 9, 8],
    merges: roster.reduce((n, u) => n + (3 ** (u.star - 1) - 1) / 2, 0),
  };
}
