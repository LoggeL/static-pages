import { url } from './assets'

const stock = [
  'needle',
  'hearth',
  'nail',
  'coil',
  'pupil',
  'lamb',
  'grace',
  'rune',
  'purse',
  'fervor',
  'bellows',
  'seal',
  'oil',
  'embers',
  'chisel',
  'hungry',
  'crack',
  'throne',
  'stormglass',
  'stash',
  'shadow',
  'ruby',
  'bounty',
  'fair',
  'fullmoon',
  'torrent',
  'mantle',
  'mercy',
  'rain',
  'altar',
  'burden',
  'blessing',
  'crow',
  'torch',
  'weight',
  'scales',
  'charcoal',
  'song',
  'tooth',
]
// Each slot occupies a square inside a painted sheet. Positions are relative
// to the free space left over by the crop, as expected by CSS backgrounds.
const sheets = [
  {
    file: 'relics1',
    size: 1254,
    crops: [
      [166, 170, 260],
      [471, 148, 292],
      [773, 172, 286],
      [1097, 158, 310],
      [152, 458, 284],
      [469, 448, 288],
      [764, 474, 312],
      [1089, 455, 236],
      [169, 775, 292],
      [471, 756, 304],
      [783, 751, 286],
      [1087, 767, 290],
      [176, 1074, 274],
      [468, 1063, 274],
      [759, 1069, 302],
      [1083, 1070, 290],
    ],
  },
  {
    file: 'relics2',
    size: 1254,
    crops: [
      [167, 163, 250],
      [473, 163, 292],
      [781, 158, 268],
      [1094, 162, 274],
      [169, 459, 280],
      [473, 463, 274],
      [776, 466, 274],
      [1099, 462, 272],
      [162, 775, 244],
      [469, 768, 270],
      [782, 790, 296],
      [1116, 779, 272],
      [158, 1076, 246],
      [465, 1091, 302],
    ],
  },
  {
    file: 'relics3',
    size: 1254,
    crops: [
      [213, 207, 310],
      [627, 199, 342],
      [1041, 216, 364],
      [224, 601, 402],
      [626, 604, 362],
      [1044, 611, 362],
      [208, 1005, 374],
      [623, 966, 366],
      [1054, 996, 390],
    ],
  },
]
export function relicArt(id: string) {
  const n = stock.indexOf(id)
  if (n < 0) return ''
  const sheet = n < 16 ? 0 : n < 30 ? 1 : 2
  const i = n - [0, 16, 30][sheet]
  const { size, crops, file } = sheets[sheet]
  const [x, y, span] = crops[i]
  const left = ((x - span / 2) * 100) / (size - span)
  const top = ((y - span / 2) * 100) / (size - span)
  return (
    '<span class="sprite magic x" aria-hidden="true" style="aspect-ratio:1;background-image:url(' +
    url(file) +
    ');background-position:' +
    left +
    '% ' +
    top +
    '%;background-size:' +
    (size * 100) / span +
    '% auto"></span>'
  )
}
