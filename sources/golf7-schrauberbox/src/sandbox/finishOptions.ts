/** Serializable settings for the paint shop. The first entry in each palette is stock. */
export type Finish = Record<string, string>;
type Option = readonly [value: string, label: string];

export const PALETTES = {
  paint: [
    ['#255b91', 'Atlantikblau'], ['#fafafa', 'Alpinweiß'], ['#929da5', 'Titansilber'],
    ['#15171a', 'Tiefschwarz'], ['#ce2029', 'Kirschrot'], ['#f35b15', 'Kupferorange'],
    ['#ffc420', 'Sonnengelb'], ['#14614c', 'Racinggrün'], ['#21c4bb', 'Lagune'],
    ['#2953ea', 'Ultramarin'], ['#8942c8', 'Amethyst'],
  ],
  rim: [
    ['#bfc6ce', 'Silber'], ['#30353f', 'Graphit'], ['#161719', 'Schwarz'],
    ['#c79754', 'Bronze'], ['#f3f5f8', 'Weiß'],
  ],
  caliper: [
    ['#5c6067', 'Gussgrau'], ['#ea242f', 'Rot'], ['#ffb20e', 'Gelb'],
    ['#07a9d8', 'Cyan'], ['#97dc31', 'Limette'],
  ],
  seat: [
    ['#2b2f37', 'Anthrazit'], ['#aa5934', 'Cognac'], ['#d3bf9e', 'Sand'],
    ['#9b2934', 'Bordeaux'], ['#234982', 'Marineblau'],
  ],
} as const satisfies Record<string, readonly Option[]>;

export const OPTIONS = {
  surface: [['metallic', 'Metallic'], ['gloss', 'Glanz'], ['matte', 'Matt']],
  stripes: [['none', 'Ohne'], ['white', 'Weiß'], ['black', 'Schwarz']],
  lights: [['off', 'Aus'], ['day', 'Tagfahrlicht'], ['low', 'Abblendlicht']],
  roof: [['stock', 'Wagenfarbe'], ['black', 'Schwarzes Dach']],
  tint: [['stock', 'Serie'], ['clear', 'Klare Scheiben']],
  hazard: [['off', 'Aus'], ['on', 'Warnblinker']],
} as const satisfies Record<string, readonly Option[]>;

export const DEFAULT_FINISH: Finish = Object.freeze({
  plate: 'GOLF VII',
  ...Object.fromEntries(Object.entries({ ...PALETTES, ...OPTIONS }).map(([key, choices]) => [key, choices[0][0]])),
});

/** Display plates use the same short caption on the front and back. */
export function plateCaption(value: string): string {
  return value.slice(0, 32).toUpperCase().replace(/[^A-ZÄÖÜ0-9 .!&+_-]/g, '').trim().replace(/ +/g, ' ').slice(0, 10).trim() || DEFAULT_FINISH.plate;
}

/** Keep saves and custom colour inputs confined to known choices and six-digit sRGB values. */
export function normalizeFinish(raw: unknown): Finish {
  const clean = { ...DEFAULT_FINISH };
  if (!raw || typeof raw !== 'object') return clean;
  const data = raw as Record<string, unknown>;
  if (typeof data.plate === 'string') clean.plate = plateCaption(data.plate);
  for (const key of Object.keys(PALETTES)) {
    const value = data[key];
    if (typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)) clean[key] = value.toLowerCase();
  }
  for (const [key, choices] of Object.entries(OPTIONS)) {
    const value = data[key];
    if (typeof value === 'string' && choices.some(([choice]) => choice === value)) clean[key] = value;
  }
  return clean;
}

/** Coordinated starting points. Preserve the driver's lighting and glass settings. */
const LOOKS = [
  ['#ce2029', 'gloss', 'white', 'stock', '#f3f5f8', '#ea242f', '#2b2f37'],
  ['#14614c', 'metallic', 'none', 'black', '#c79754', '#ffb20e', '#aa5934'],
  ['#21c4bb', 'gloss', 'black', 'stock', '#161719', '#ea242f', '#2b2f37'],
  ['#929da5', 'matte', 'none', 'black', '#30353f', '#97dc31', '#9b2934'],
  ['#2953ea', 'metallic', 'white', 'stock', '#c79754', '#ffb20e', '#234982'],
  ['#ffc420', 'gloss', 'black', 'stock', '#161719', '#ea242f', '#2b2f37'],
  ['#15171a', 'matte', 'none', 'stock', '#c79754', '#ffb20e', '#d3bf9e'],
  ['#fafafa', 'gloss', 'none', 'black', '#161719', '#ea242f', '#9b2934'],
] as const;

export function nextLook(finish: Finish): Finish {
  const index = LOOKS.findIndex(([paint]) => finish.paint === paint);
  const [paint, surface, stripes, roof, rim, caliper, seat] = LOOKS[(index + 1) % LOOKS.length];
  return { ...finish, paint, surface, stripes, roof, rim, caliper, seat };
}
