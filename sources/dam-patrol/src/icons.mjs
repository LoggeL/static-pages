const svg = (body, view = '0 0 64 64') =>
  '<svg width="100%" height="100%" viewBox="' +
  view +
  '" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">' +
  body +
  '</svg>';
const p = (d, f = '#fff5cd', s = '#43221b', w = 3) =>
  '<path d="' + d + '" stroke-width="' + w + '" stroke="' + s + '" fill="' + f + '"/>';
const disc = (x, y, r, f, s = 'none', w = 3) =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" fill="' +
  f +
  '" stroke="' +
  s +
  '" stroke-width="' +
  w +
  '"/>';
const crest =
  p(
    'M5 41 Q3 27 16 17 Q34 3 51 18 Q59 25 58 34 Q54 26 44 26 Q35 27 38 36 Q41 42 46 39 Q54 38 59 42 L61 49 Q52 57 42 53 Q34 59 23 54 Q14 58 4 52Z',
    '#1d8adc',
    '#132631',
    4,
  ) +
  p(
    'M7 39Q13 17 35 17Q48 17 53 24Q35 18 30 33C27 43 41 52 56 44Q46 51 36 49Q18 53 7 39',
    '#33dcff',
    'none',
  ) +
  p(
    'M7 35Q13 14 35 13Q52 14 56 26Q47 15 38 22Q33 18 29 24Q25 23 22 28Q13 27 7 35M6 44Q19 50 28 44Q39 50 56 42Q41 56 28 48Q13 55 6 44',
    '#f6ffff',
    'none',
  ) +
  disc(12, 13, 3, '#ceffff', '#112838', 2) +
  disc(44, 33, 3, '#eaffff', '#112838', 2);
export const icons = {
  coin: svg(
    disc(32, 34, 28, '#b36318', '#452113', 4) +
      disc(32, 30, 27, '#ffb000', '#713914', 2.5) +
      disc(32, 29, 25, '#ffc01e', '#ffe564', 3) +
      disc(32, 30, 18, '#ee9316', '#b9610d', 2.5) +
      p('M32 13L38 23L49 25L41 34L43 45L32 40L21 45L23 34L15 25L26 23Z', '#ffdf32', '#c4660a', 2) +
      p('M17 25L27 23L32 14L33 30Z M12 20Q16 9 31 8Q18 12 12 20', '#fff9bd', 'none') +
      p('M48 4L51 11L58 14L51 16L48 24L46 16L39 14L46 11Z', '#fffce4', 'none'),
  ),
  heart: svg(
    p('M32 59C26 57 4 42 3 26C1 7 21 1 32 14C44 0 63 8 61 26Q60 41 32 59Z', '#c92a32', '#411c1c', 4) +
      p('M32 50Q6 35 7 22Q8 10 20 10Q27 11 32 19Q45 3 54 16Q63 30 32 50Z', '#ff4e4b', 'none') +
      p('M11 24Q11 12 22 15L23 18Q17 17 15 24Z M37 19Q45 10 51 17Q44 15 37 19', '#ffebc0', 'none') +
      disc(14, 28, 2, '#fff0c9'),
  ),
  lock: svg(
    p('M16 32V21C16 -1 48 -1 48 21V32', 'none', '#532f18', 12) +
      p('M16 32V21C16 -1 48 -1 48 21V32', 'none', '#fff1bb', 6) +
      p('M10 25H54Q58 25 58 30V53Q58 59 52 59H12Q6 59 6 53V30Q6 25 10 25Z', '#ffcd48', '#563219', 4) +
      disc(32, 40, 6, '#54351e') +
      p('M32 40V48', 'none', '#54351e', 6),
  ),
  wave: svg(crest),
  flag: svg(
    p('M15 57L15 9M6 56H24', 'none', '#44271a', 10) +
      p('M15 57L15 9M6 56H24', 'none', '#fee48a', 5) +
      p('M17 10C29 2 43 20 60 10L50 24L57 38C40 45 31 23 17 32Z', '#ff5540', '#4b2419', 4) +
      disc(15, 8, 5, '#ffcc42', '#522715'),
  ),
  sound: svg(
    p('M8 24H19L35 11V54L19 41H8Z') + p('M43 23Q53 32 43 41M50 15Q67 32 50 49', 'none', '#fff6da', 5.5),
  ),
  mute: svg(p('M6 24H17L33 11V54L17 41H6Z') + p('M43 24L58 40M58 24L43 40', 'none', '#fff6da', 6)),
  pause: svg(
    '<rect x="12" y="9" width="15" height="46" rx="4" fill="#fff5cd"/><rect x="37" y="9" width="15" height="46" rx="4" fill="#fff5cd"/>',
  ),
  play: svg(p('M16 10Q16 4 22 8L55 29Q60 32 55 36L22 57Q16 60 16 54Z', '#fffbd9', '#28571b', 4)),
  close: svg(p('M15 15L49 49M15 49L49 15', 'none', '#fff5cd', 11)),
  plus: svg(p('M32 9V55M9 32H55', 'none', '#fff1be', 10)),
  fast: svg(p('M5 13L32 32L5 51Z M32 13L59 32L32 51Z', '#fff1be', 'none')),
  vortex: svg(
    disc(32, 32, 31, '#09429d') +
      disc(32, 32, 25, '#087fe3') +
      disc(32, 32, 15, '#531baf') +
      p(
        'M32 32Q28 23 43 22Q57 22 59 40Q50 62 26 58Q49 51 48 36Q47 24 32 32M32 32Q34 42 20 43Q4 41 4 24Q12 4 37 5Q17 14 16 26Q16 40 32 32',
        '#4ef5fc',
        'none',
      ) +
      p(
        'M29 34Q18 35 21 24Q24 10 47 7Q56 11 61 25Q45 11 33 21Q26 26 29 34M35 30Q46 28 43 41Q40 56 17 57Q7 51 3 37Q19 53 31 43Q39 38 35 30',
        '#edfeff',
        'none',
      ) +
      p('M10 15Q24 0 40 5M11 46Q3 36 6 25M53 52Q61 44 60 28', 'none', '#70fff5', 2.5) +
      disc(15, 17, 3, '#fff') +
      disc(48, 50, 2, '#fff'),
  ),
  slap: svg(
    p('M24 50C-8 26 14 8 27 5C44 0 60 13 52 28Q46 40 38 46L34 55Z', '#653722', '#381d21', 4) +
      p('M19 38Q1 23 25 8Q42 2 49 17L25 44Z', '#ac6636', 'none') +
      p('M12 19L36 42M23 10L46 32M36 8L50 20M16 35L42 9M13 25L30 8M23 41L51 15', 'none', '#562d23', 2.5) +
      p(
        'M7 57L15 52Q7 49 3 40Q15 41 20 45Q14 37 16 32L31 48Q38 38 40 38L39 47Q47 39 61 40Q57 48 47 51L57 56Q38 64 7 57Z',
        '#31d7fa',
        '#073558',
        2.6,
      ) +
      p('M12 45L27 53L40 50L55 44Q49 52 31 56Z', '#efffff', 'none') +
      disc(53, 32, 3, '#ddffff', '#103245', 1.8),
  ),
  up: svg(p('M8 31L32 8L56 31H45V54H19V31Z', '#fff5cd', '#28401b', 4)),
  tick: svg(p('M7 33L24 49L56 14', 'none', '#fff5cd', 10)),
  fork: svg(p('M7 32H23Q36 32 45 13M23 32Q36 32 45 51M32 13H46V26M32 51H46V38', 'none', '#fff6cb', 6)),
};
export const second = {
  mill: [45, 27, 416, 468],
  cistern: [562, 17, 404, 473],
  star: [1063, 41, 434, 425],
  map: [25, 586, 462, 383],
  compass: [555, 530, 377, 474],
  hammer: [1047, 527, 451, 478],
};
export const atlas = {
  ...second,
  pump: [34, 3, 452, 484],
  frost: [551, 0, 410, 487],
  boiler: [1078, 0, 410, 488],
  grove: [10, 502, 477, 517],
  beaver: [487, 503, 529, 515],
  pad: [1046, 749, 444, 264],
};
export function sprite(key, c) {
  const [x, y, w, h] = atlas[key];
  return (
    '<span class="sprite ' +
    (c || '') +
    '" style="' +
    (second[key] ? 'background-image:var(--works);' : '') +
    'aspect-ratio:' +
    w +
    '/' +
    h +
    ';background-size:' +
    (1536 / w) * 100 +
    '% ' +
    (1024 / h) * 100 +
    '%;background-position:' +
    (x / (1536 - w)) * 100 +
    '% ' +
    (y / (1024 - h)) * 100 +
    '%" aria-hidden="true"></span>'
  );
}
export const ico = (key, c = '') => '<span class="ico ' + c + '">' + icons[key] + '</span>';
