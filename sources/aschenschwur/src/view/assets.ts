import type { TowerId } from '../data/arsenal'
import { maps } from '../data/maps'

interface Structure {
  sheet: string
  rect: [number, number, number, number]
  anchor: [number, number]
  base: number
  nozzle: [number, number]
  accent: string
}
const first = 'towers-1b',
  second = 'towers-2'
function sprite(
  sheet: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  base: number,
  ex: number,
  ey: number,
  accent: string,
): Structure {
  return {
    sheet,
    rect: [x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16],
    anchor: [cx, cy],
    base,
    nozzle: [ex, ey],
    accent,
  }
}
export const art: Record<TowerId, Structure> = {
  bow: sprite(first, 197, 143, 470, 507, 332, 468, 222, 201, 161, '#e08441'),
  fire: sprite(first, 800, 70, 1041, 508, 920, 467, 240, 921, 185, '#ff760b'),
  frost: sprite(first, 208, 728, 460, 1118, 333, 1078, 251, 333, 765, '#6be8ff'),
  storm: sprite(first, 795, 718, 1047, 1118, 921, 1077, 252, 917, 807, '#b576ff'),
  sun: sprite(second, 169, 52, 474, 544, 322, 494, 305, 322, 149, '#ffd961'),
  plague: sprite(second, 776, 52, 1063, 543, 919, 494, 287, 920, 157, '#95fa11'),
  bell: sprite(second, 170, 640, 490, 1162, 330, 1111, 320, 332, 1003, '#fa39d5'),
  mortar: sprite(second, 716, 725, 1102, 1161, 909, 1100, 386, 788, 762, '#ffab58'),
}
const special: Record<'a' | 'b', Record<TowerId, Structure>> = {
  a: {
    bow: sprite('a1', 101, 107, 550, 551, 327, 488, 302, 101, 121, '#e08441'),
    fire: sprite('a1', 735, 12, 1104, 552, 919, 487, 317, 920, 127, '#ff760b'),
    frost: sprite('a1', 132, 582, 523, 1157, 329, 1087, 342, 327, 690, '#6be8ff'),
    storm: sprite('a1', 662, 612, 1178, 1155, 920, 1086, 346, 918, 755, '#b576ff'),
    sun: sprite('a2', 76, 11, 572, 559, 323, 502, 334, 325, 150, '#ffd961'),
    plague: sprite('a2', 689, 17, 1174, 557, 932, 501, 335, 934, 105, '#95fa11'),
    bell: sprite('a2', 98, 579, 566, 1182, 323, 1108, 409, 362, 1002, '#fa39d5'),
    mortar: sprite('a2', 663, 627, 1182, 1183, 910, 1102, 491, 804, 744, '#ffab58'),
  },
  b: {
    bow: sprite('b1', 143, 122, 460, 527, 336, 486, 241, 145, 124, '#ffbf57'),
    fire: sprite('b1', 794, 72, 1051, 526, 922, 483, 256, 916, 190, '#fc5e1b'),
    frost: sprite('b1', 199, 693, 455, 1132, 326, 1090, 255, 326, 702, '#93f1ff'),
    storm: sprite('b1', 799, 690, 1047, 1131, 923, 1089, 247, 923, 700, '#b376ff'),
    sun: sprite('b2', 167, 9, 511, 576, 336, 520, 326, 337, 150, '#ffe173'),
    plague: sprite('b2', 765, 15, 1075, 576, 919, 520, 308, 877, 116, '#96fa10'),
    bell: sprite('b2', 137, 597, 536, 1210, 334, 1146, 372, 336, 775, '#ca50ff'),
    mortar: sprite('b2', 668, 631, 1148, 1213, 908, 1139, 478, 775, 845, '#ffab58'),
  },
}
export const variant = (id: TowerId, branch: '' | 'a' | 'b' = '') => (branch ? special[branch][id] : art[id])
// Resolve against the game document before putting a URL in a custom
// property. Otherwise CSS may resolve it relative to the bundled stylesheet
// in assets/. The portable HTML supplies its own blob URLs.
const embeddedArt = (globalThis as { __ASCHENSCHWUR_ART__?: Record<string, string> }).__ASCHENSCHWUR_ART__
const artRoot = new URL('./art/', document.baseURI).href
export const url = (name: string) => embeddedArt?.[name] ?? artRoot + name + '.webp'
const images = new Map<string, HTMLImageElement>()
export const texture = (file: string) => {
  let old = images.get(file)
  if (!old) {
    old = new Image()
    old.src = url(file)
    images.set(file, old)
  }
  return old
}
export function ready(file: string) {
  const img = texture(file)
  if (img.complete && img.naturalWidth) return Promise.resolve(img)
  return img.decode().then(() => img)
}
export async function preload(area: number) {
  await Promise.all([maps[area].file, first, second, 'emblems', 'insignia-spaced'].map(ready))
  for (const name of [
    'armor',
    'shrine',
    'a1',
    'b1',
    'a2',
    'b2',
    'relics1',
    'relics2',
    'relics3',
    ...maps.map(m => m.file),
  ])
    texture(name)
}
const atlas = (file: string, [x, y, w, h]: number[], cls: string, fit = 'x') => {
  // A fixed aspect ratio isolates a piece of the texture without separate
  // image requests. Background position is relative to the remaining space.
  const X = (x * 100) / (1254 - w),
    Y = (y * 100) / (1254 - h)
  return (
    '<span class="sprite ' +
    cls +
    ' ' +
    fit +
    '" aria-hidden="true" style="aspect-ratio:' +
    w +
    '/' +
    h +
    ';background-image:url(' +
    url(file) +
    ');background-position:' +
    X +
    '% ' +
    Y +
    '%;background-size:' +
    125400 / w +
    '% ' +
    125400 / h +
    '%"></span>'
  )
}
export const crest = atlas('emblems', [65, 64, 512, 518], 'crest')
export const coin = atlas('emblems', [711, 163, 447, 355], 'coin')
export const soul = atlas('emblems', [66, 630, 492, 596], 'soul')
export function towerArt(id: TowerId, branch: '' | 'a' | 'b' = '') {
  const a = variant(id, branch)
  return atlas(a.sheet, a.rect, 'tower-art', 'y')
}
const centers = [
  [162, 157],
  [475, 157],
  [783, 157],
  [1092, 156],
  [160, 453],
  [470, 452],
  [778, 456],
  [1096, 454],
  [159, 753],
  [472, 750],
  [772, 746],
  [1096, 755],
  [160, 1041],
  [473, 1035],
  [779, 1033],
  [1092, 1039],
]
export function magic(idx: number) {
  const [x, y] = centers[idx]
  return atlas('insignia-spaced', [x - 112, y - 112, 224, 224], 'magic')
}
export function armorArt(idx: number) {
  const x = [0, 314, 627, 940, 1254],
    y = [0, 310, 623, 928, 1254],
    r = Math.floor(idx / 4),
    c = idx % 4
  return atlas('armor', [x[c], y[r], x[c + 1] - x[c], y[r + 1] - y[r]], 'armor-art')
}
