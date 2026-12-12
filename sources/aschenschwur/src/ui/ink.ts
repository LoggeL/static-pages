import { coin, soul } from '../view/assets'
const strokes: Record<string, string> = {
  camp: 'M3 19l17 3m1-3L4 22M4 13h16l-2 4H6zM9 10C5 6 13 5 12 1c5 4 2 5 5 7m-5 2 1-3',
  gate: 'M3 21V4h3v3h3V4h2v7h2V4h2v3h3V4h3v17H3ZM9 21v-4a3 3 0 0 1 6 0v4M7 11v2m10-2v2',
  chalice: 'M5 4h14l-2 7q-5 7-10 0L5 4ZM12 14v5M7 21l5-2 5 2ZM6 7h12M12 9v1',
  route: 'M3 4l6-2 6 3 6-2v17l-6 2-6-3-6 2zM9 2v17M15 5v17M5 15l4-4 5 2 4-5',
  well: 'M3 14c-1-3 19-3 18 0v4c0 3-18 3-18 0zM3 14c0 3 18 3 18 0M6 4v8M18 4v8M4 5l8-4 8 4M12 6v3',
  vault: 'M3 20V10a9 9 0 0 1 18 0v10ZM6 20v-9a6 6 0 1 1 12 0v9m-6-13v3m-3 3h6m-3-3v6',
  menu: 'M5 6h14M3 12h18M5 18h14',
  sound: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8M18.5 4.5q7 7.5 0 15',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6M22 9l-6 6',
  book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15 M5 8l4 .7M5 11l4 .7M15 9l4-1M15 12l4-1',
  shrine:
    'M2 21h20M4 20v-8l3 2v-4l5-6 5 6v4l3-2v8M12 4V1M8 20v-5q0-2 4-5 4 3 4 5v5M12 15v5M1.5 8l2.5 4M22.5 8 20 12',
  gear: 'M10 2h4l.7 2.4 2 .8 2.3-1.1 2.7 3-1.2 2.1.7 1.8 1.6.4v3l-2.2.7-.9 1.8 1.1 2-2.6 2.6-2.4-1.2-1.5.7-.5 2h-4l-.7-2.2-1.8-.7-2.1 1-2.7-2.7 1.1-2.2-.8-1.8-2-.7v-3.5l2.3-.6.7-1.8-1-2.1 2.6-2.5 2.1 1.1 1.9-.8Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  help: 'M8 8a4 4 0 1 1 6 3.5c-1.6.9-2 1.5-2 3M12 18v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  pin: 'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  mask: 'M12 2c-6 0-9 4-9 9 0 4 3 5 5 5l1 5h6l1-5c3 0 5-2 5-5 0-5-3-9-9-9Z M7 10l3 1-1 2-2-1zM17 10l-3 1 1 2 2-1zM12 14v1M12 19v2',
  swords:
    'M4 3l4 1 12 13-3 3L4 7zM14 20l6-6M18 18l4 4M9 14l-5 5 1 1 6-5M4 14l6 6M2 22l4-4M13 8l4-4 4-1-1 4-4 4',
  focus: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 2v6m0 8v6M2 12h6m8 0h6M12 12h.2',
  range: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 12l8-8M17 4h3v3M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  play: 'M6 3l14 9-14 9z',
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  faster: 'M3 5l9 7-9 7zM12 5l9 7-9 7z',
  close: 'M5 5l14 14m0-14L5 19',
  back: 'M11 5l-7 7 7 7 M4 12h16',
  right: 'M8 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  up: 'M5 12l7-7 7 7M5 19l7-7 7 7',
  plus: 'M4 12h16M12 4v16',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  tick: 'M4 12l5 5L20 6',
  redo: 'M4 8a9 9 0 1 1 0 8M4 3v6h6',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  zoom: 'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0M17 17l5 5M7 11h8M11 7v8',
  resetZoom: 'M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5',
  expand: 'M3 8V3h5M16 3h5v5M3 16v5h5M21 16v5h-5',
  export: 'M12 2v14M6 10l6 6 6-6M4 16v5h16v-5',
  import: 'M12 16V2M6 8l6-6 6 6M4 16v5h16v-5',
  sell: 'M6 4h12l-3 4q13 13-3 13T9 8ZM8 9h8M12 12v5M10 15h4',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  loop: 'M3 12a9 9 0 0 1 16-6l2 3M21 4v5h-5M21 12a9 9 0 0 1-16 6l-2-3M3 20v-5h5',
  flame:
    'M12 22C-1 16 7 7 7 7s0 4 3 4c3-3 1-9 1-9 9 6 6 11 6 11 2 0 2-3 2-3s5 9-7 12Zm0 0c-1-2-4-4 0-8 0 4 4 3 0 8Z',
  relic: 'M12 2l8 7-8 13L4 9Z M4 9h16M12 2 9 9l3 13 3-13Z',
  flag: 'M5 22V2m1 2C11 1 14 9 21 5l-2 5 2 4c-6 4-10-4-15-1',
  heart: 'M12 21S2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-10 13-10 13Z',
  trophy: 'M6 3h12c0 8-2 12-6 12S6 11 6 3ZM6 5H2q0 7 6 7M18 5h4q0 7-6 7M12 15v4M7 21q5-4 10 0Z',
  shield: 'M12 2l9 4c-1 8-3 13-9 16-6-3-8-8-9-16Z M12 6v12M8 11h8',
  info: 'M12 11v6M12 7v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
}
export function icon(name: string) {
  return (
    '<svg class="icon glyph-' +
    name +
    '" viewBox="0 0 24 24" fill="' +
    (['play', 'pause', 'faster'].includes(name) ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    strokes[name] +
    '"/></svg>'
  )
}
export function ornament() {
  return '<svg class="ornament" viewBox="0 0 160 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M1 12h93l12-4h14l10 4 9-4 8 4 5-4 6 4-6 4-5-4-8 4-9-4-10 4h-14l-12-4M84 12l22 2 13-2 10-6M129 18l-10-6h-13"/><path d="m138 9 3 3-3 3-3-3zM86 10l11 2-11 2-16-2Zm66-1 4 3-4 3-3-3Z" fill="currentColor"/></svg>'
}
export const divider = (label: string) =>
  '<div class="divider">' + ornament() + '<span>' + label + '</span>' + ornament() + '</div>'
export const money = (n: number | string) => '<span class="money">' + coin + n + '</span>'
export const souls = (n: number | string) => '<span class="souls">' + soul + n + '</span>'
export const coals = (n: number | string) => '<span class="coals">' + icon('flame') + n + '</span>'
export const shortcut = (key: string) => '<kbd>' + key + '</kbd>'
export const edge = '<i class="edge" aria-hidden="true"></i>'
export const digits = (n: number) => Math.round(n).toLocaleString('de-DE')
export const percent = (n: number) => Math.round(n * 100) + ' %'
export const join = (xs: string[]) => xs.join('')
export const btn = (act: string, text: string, cls = '', extra = '') =>
  '<button type="button" class="' + cls + '" data-act="' + act + '" ' + extra + '>' + text + '</button>'
export const ibtn = (act: string, i: string, label: string, cls = '') =>
  btn(act, icon(i), 'round ' + cls, 'aria-label="' + label + '" data-tip="plain:' + label + '"')
export const closeButton = () => ibtn('close', 'close', 'Schließen', 'close')
export const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const arrow = icon('right')
export const corners = '<i class="corners" aria-hidden="true"></i>'
