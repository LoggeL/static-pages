// Typische Spielszenen für Hörtest (index.html) und Offline-Messung (render.html).
// Jede Szene: { dur, setup(a), events: [[t, fn(a)]] } – fn ruft nur Methoden aus CONTRACT.md Abschnitt 7 auf.

const EYE = { x: 0, y: 1.6, z: 0 };
const at = (x, z, y = 1.4) => ({ x, y, z });

const burst = (t0, n, opts, gap = 0.1) => Array.from({ length: n }, (_, i) => [t0 + i * gap, (a) => {
  a.gunshot(opts);
  a.casing({ x: 0.8, y: 0, z: -0.3 }, opts.surface || 'wood', opts.weapon);
}]);

const walk = (t0, n, gap, surface, intensity, gait) => Array.from({ length: n }, (_, i) => [t0 + i * gap, (a) => {
  a.footstep(null, surface, intensity, gait);
}]);

const base = (a, env, amb) => {
  a.setListener(EYE, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
  a.setPlayerState({ exertion: 0, health: 1, stress: 0, crouched: false, holdingBreath: false });
  a.setEnvironment(env);
  a.ambience(amb);
};

export const SCENES = {
  // Einzelschüsse mit viel Luft dahinter: Spektrum, Crest und Nachhall wie STYLE 8
  shot_indoor: {
    dur: 6,
    setup: (a) => base(a, 'room', 'night'),
    events: [...burst(1.0, 1, { weapon: 'rifle' }), ...burst(3.5, 1, { weapon: 'pistol' })],
  },
  burst_indoor: {
    dur: 7,
    setup: (a) => base(a, 'room', 'night'),
    events: [...burst(0.8, 5, { weapon: 'rifle' }), ...burst(2.4, 3, { weapon: 'rifle' }), ...burst(4.2, 3, { weapon: 'pistol' }, 0.22)],
  },
  // Gegnerschuss in 5, 20 und 60 m: Pegelstaffelung
  distance: {
    dur: 9,
    setup: (a) => base(a, 'outdoor', 'day'),
    events: [5, 20, 60].map((d, i) => [1 + i * 2.8, (a) => a.gunshot({ weapon: 'enemy', pos: at(0, -d) })]),
  },
  shot_outdoor: {
    dur: 6,
    setup: (a) => base(a, 'outdoor', 'day'),
    events: [...burst(1.0, 1, { weapon: 'rifle', surface: 'gravel' }), ...burst(3.5, 1, { weapon: 'enemy', pos: at(4, -20) })],
  },
  firefight: {
    dur: 12,
    setup: (a) => base(a, 'outdoor', 'day'),
    events: [
      [0.4, (a) => a.voice(at(6, -22, 1.6), 'contact', 'e1')],
      ...[0, 1, 2].map((i) => [1.4 + i * 0.1, (a) => {
        a.gunshot({ weapon: 'enemy', pos: at(6, -22) });
        a.bulletCrack(at(0.8, -0.5, 1.7));
        a.impact(at(1.5, 1.5, 1.2), 'wood');
      }]),
      [2.0, (a) => a.setPlayerState({ stress: 0.8 })],
      ...burst(2.4, 4, { weapon: 'rifle', surface: 'dirt' }),
      [3.2, (a) => a.voice(at(-15, -30, 1.6), 'combat', 'e2')],
      ...[0, 1, 2, 3].map((i) => [3.8 + i * 0.11, (a) => {
        a.gunshot({ weapon: 'enemy', pos: at(-30, -55) });
        a.impact(at(-1.2, -2, 0), 'dirt');
      }]),
      ...burst(5.2, 3, { weapon: 'rifle', surface: 'dirt' }),
      [5.9, (a) => a.impact(at(6, -22, 1.2), 'flesh')],
      [6.0, (a) => a.voice(at(6, -22, 1.6), 'pain', 'e1')],
      ...burst(6.8, 2, { weapon: 'rifle', surface: 'dirt' }),
      [7.2, (a) => a.voice(at(6, -22, 1.6), 'death', 'e1')],
      [7.5, (a) => a.foley('body_fall', at(6, -22, 0.2))],
      [8.4, (a) => a.voice(at(-15, -30, 1.6), 'search', 'e2')],
      [9.2, (a) => a.playerHurt(0.6, at(-30, -55))],
    ],
  },
  steps_indoor: {
    dur: 10,
    setup: (a) => base(a, 'room', 'night'),
    events: [
      ...walk(0.5, 5, 0.62, 'wood', 0.5, 'walk'),
      ...walk(3.8, 4, 0.8, 'wood', 0.2, 'sneak'),
      ...walk(7.0, 7, 0.34, 'wood', 1, 'sprint'),
      [9.5, (a) => a.footstep(null, 'wood', 1, 'land')],
    ],
  },
  steps_surfaces: {
    dur: 14,
    setup: (a) => base(a, 'outdoor', 'day'),
    events: ['wood', 'concrete', 'tile', 'metal', 'glass', 'dirt', 'grass', 'gravel', 'fabric']
      .flatMap((s, k) => walk(0.4 + k * 1.5, 3, 0.45, s, 0.6, 'walk')),
  },
  reload: {
    dur: 7,
    setup: (a) => base(a, 'room', 'room'),
    events: [
      [0.5, (a) => a.foley('mag_out')],
      [1.4, (a) => a.foley('mag_stow')],
      [2.5, (a) => a.foley('mag_in')],
      [3.4, (a) => a.foley('bolt_release')],
      [4.4, (a) => a.foley('mag_drop', { x: 0.3, y: 0, z: -0.4 })],
      [5.4, (a) => a.foley('dry_fire')],
      [6.0, (a) => a.foley('radio', null)],
    ],
  },
  tinnitus: {
    dur: 16,
    setup: (a) => base(a, 'small', 'room'),
    events: [
      ...burst(0.6, 4, { weapon: 'rifle' }),
      [1.2, (a) => { a.gunshot({ weapon: 'enemy', pos: at(1, -2) }); a.tinnitus(1); }],
      ...walk(2.5, 8, 0.6, 'wood', 0.6, 'walk'),
      [4.0, (a) => a.voice(at(3, -6, 1.6), 'combat', 'e3')],
    ],
  },
  body: {
    dur: 24,
    setup: (a) => base(a, 'room', 'room'),
    events: [
      [6, (a) => a.setPlayerState({ exertion: 0.6, stress: 0.4 })],
      [13, (a) => a.setPlayerState({ exertion: 1, stress: 1, health: 0.25 })],
      [20, (a) => a.setPlayerState({ holdingBreath: true })],
      [22.5, (a) => a.setPlayerState({ holdingBreath: false })],
    ],
  },
  house: {
    dur: 14,
    setup: (a) => base(a, 'room', 'night'),
    events: [
      [0.5, (a) => a.foley('door_creak', at(1, -3))],
      [2.8, (a) => a.foley('door_open', at(1, -3))],
      [4.2, (a) => a.foley('door_kick', at(-2, -5))],
      [5.8, (a) => a.foley('door_slam', at(3, -8))],
      [7.6, (a) => a.foley('glass_break', at(-4, -4))],
      [9.4, (a) => a.foley('door_hit', at(2, -3))],
      [10.4, (a) => a.foley('light_click')],
      [11.0, (a) => a.foley('weapon_raise')],
      [12.0, (a) => a.foley('weapon_switch')],
    ],
  },
  death: {
    dur: 7,
    setup: (a) => base(a, 'room', 'night'),
    events: [
      [0.5, (a) => { a.gunshot({ weapon: 'enemy', pos: at(1, -5) }); a.playerHurt(0.9, at(1, -5)); }],
      [1.1, (a) => { a.gunshot({ weapon: 'enemy', pos: at(1, -5) }); a.playerDeath(); }],
    ],
  },
};

// Szene in Echtzeit (AudioContext) oder offline abspielen
export function playLive(a, name) {
  const s = SCENES[name];
  a.stopAll();
  s.setup(a);
  const ids = s.events.map(([t, fn]) => setTimeout(() => fn(a), 100 + t * 1000));
  return () => ids.forEach(clearTimeout);
}

export async function renderOffline(AudioEngine, name, { baseUrl, seed = 7, tick = 0.05, sr = 48000, progress = {} } = {}) {
  const s = SCENES[name];
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * s.dur), sr);
  const a = new AudioEngine({ context: ctx, baseUrl, seed });
  await a.resume();
  await a.load(() => {});
  s.setup(a);
  const q = (t) => Math.max(128, Math.round((t * sr) / 128) * 128);
  const queue = new Map();
  const put = (t, fn) => {
    const k = q(t);
    if (k >= ctx.length) return;
    if (!queue.has(k)) queue.set(k, []);
    queue.get(k).push(fn);
  };
  for (let t = tick; t < s.dur; t += tick) put(t, () => a.update(tick));
  for (const [t, fn] of s.events) put(t, () => fn(a));
  const errors = [];
  for (const [frame, fns] of queue) {
    ctx.suspend(frame / sr).then(() => {
      progress.t = frame / sr;
      progress.state = 'events';
      for (const fn of fns) {
        try { fn(); } catch (e) { errors.push(String(e.stack || e)); }
      }
      progress.state = 'resumed';
      ctx.resume().catch((e) => errors.push(String(e)));
    }).catch((e) => errors.push(`suspend ${frame}: ${e.message}`));
  }
  progress.state = 'started';
  const buffer = await ctx.startRendering();
  return { buffer, errors, engine: a };
}
