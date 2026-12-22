/**
 * What the three graphics levels mean, in one place: 0 low, 1 medium, 2 high.
 * ratio   largest device pixel ratio of the canvas
 * scale   linear share of the canvas resolution the scene is drawn at; the last pass scales it up. Dynamic resolution goes below that, never under MIN_SCALE of the canvas
 * samples multisampling; 0 smooths edges in the last pass instead
 * bloom   levels of the bloom pyramid; slices, steps: ambient occlusion, 0 = off
 * shadow  size of the map, soft: 4x4 filter instead of one hardware fetch, slack: metres the picture may drift before the map is drawn again, every: longest time in frames,
 *         props: smallest prop that casts a shadow, in metres
 * props   a prop smaller than this many pixels is not drawn
 * hull    share of the distance up to which hulls show their small parts
 */
export const QUALITY = [
  { ratio: 1, scale: .8, samples: 0, bloom: 5, slices: 0, steps: 0, shadow: { size: 1536, soft: false, slack: .5, every: 8, props: 5 }, props: 2.2, hull: .45 },
  { ratio: 1.25, scale: 1, samples: 2, bloom: 6, slices: 1, steps: 5, shadow: { size: 2048, soft: true, slack: .2, every: 4, props: 2.5 }, props: 1.5, hull: .8 },
  { ratio: 1.6, scale: 1, samples: 4, bloom: 7, slices: 2, steps: 6, shadow: { size: 4096, soft: true, slack: .07, every: 2, props: 0 }, props: 1, hull: 1 },
];
export const MIN_SCALE = .55;
