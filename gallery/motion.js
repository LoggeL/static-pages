// Natural image coordinates, in pixels. All times are in seconds of visible animation.
export const width = 2172;
export const height = 724;
function smooth(value) {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}

// Fit the left arc between the logo and the headline. On tablets, start
// the dive later and make it shallower to avoid a sharp turn at the title.
export function routes(lane) {
  const tight = smooth((132 - lane) / 96);
  const high = Math.max(28, lane - 34);
  return {
    1: [[-400, lane + 15], [300, lane - 2], [875 + 40 * tight, high],
      [1047 + 65 * tight, 184 - 51 * tight], [1230, 96], [1520, 173], [1900, 197], [2600, 99]],
    "-1": [[-400, lane - 10], [380, lane + 4], [915, high], [1270, 258],
      [1650, 166], [2210, 195], [2600, 225]],
  };
}

export function altitude(x, ship) {
  const path = ship.routes[ship.direction];
  for (let i = 1; i < path.length; i++) {
    const [end, y] = path[i];
    if (x > end) continue;
    const [start, from] = path[i - 1];
    return from + (y - from) * smooth((x - start) / (end - start));
  }
  return path.at(-1)[1];
}

export function advance(ship, dt, left, right) {
  // Wait for the exhaust to clear the *visible* crop before turning around.
  const speed = ship.direction === 1 ? 184 : -215;
  ship.x += speed * dt;
  if (ship.x > right + 340) ship.direction = -1;
  if (ship.x < left - 340) ship.direction = 1;
}

// A gesture has a short wind-up, a hold and a softer release.
function gesture(t, duration, rise, fall) {
  return smooth(t / rise) * smooth((duration - t) / fall);
}

export function pose(time, ship, sinceWave, sinceHello) {
  const wave = gesture(sinceWave, 2.85, .56, .64);
  const hello = gesture(sinceHello, 2.4, .45, .55);
  const watching = smooth((ship.x - 945) / 400) * smooth((1880 - ship.x) / 260);
  const nod = (time + 7) % 17;
  const kick = gesture((time + .1) % 9.5, 5, 1, 1.5);
  const blink = Math.max(...[.56, 4.9, 5.26, 9.3, 12.8].map(t => gesture(time % 14 - t, .19, .075, .095)));

  return {
    wave,
    wiggle: Math.sin(sinceWave * 8.5) * wave,
    hello,
    blink,
    smile: gesture(sinceWave - .5, 1.8, .15, .16),
    pitch: .018 * Math.sin(time * 2.3) + .28 * watching + .07 * wave - .18 * hello
      - .23 * gesture(nod, 1.75, .48, .55) - .08 * gesture(nod - 1.95, .6, .2, .4),
    lookX: (smooth((ship.x - 970) / 790) * 11 - 4) * watching + 3 * hello,
    lookY: -6 * watching + 6 * gesture(nod, 1.8, .45, .6),
    swing: (.055 + .24 * kick + .09 * wave) * Math.sin(time * 4.2),
    kick,
  };
}
