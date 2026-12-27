import { icon } from './dom';
import { ICONS } from './icons';

/** Small, single-stroke dashboard symbols. Drawn on the same grid as the guided tools. */
const shapes = {
  ...ICONS,
  home: 'M2.5 10 12 2.8 21.5 10M5 8.5v12h5V14h4v6.5h5v-12',
  back: 'M20 12H4m7-7-7 7 7 7',
  undo: 'M9 5 3 10l6 5M3 10h10c5 0 7 2 8 8',
  redo: 'M15 5l6 5-6 5m6-5H11c-5 0-7 2-8 8',
  rev: '<path d="M3 18a9.5 9.5 0 1 1 18 0M5 9l2 1m5-5v2m7 2-2 1"/><path class="sb-needle" d="M12 15 7 13"/><circle cx="12" cy="15" r="1"/>',
  options: 'M4 6h16M4 12h16M4 18h16',
  parts: 'm3 6.7 9-4.3 9 4.3-9 4.4-9-4.4zm0 5.3 9 4.3 9-4.3M3 17.2l9 4.4 9-4.4',
  tray: 'M3 13h5l1.5 3h5l1.5-3h5m-18 0 3-8h12l3 8v6H3zM9 9h6',
  design: 'm13 4 2-2 4 4-2 2M8 21H3l6-6m1-9 8 8-7 7h-1L3 14v-1l7-7zm-5.5 6.5h12m4 3.5c-1.6 2-2 2.7-2 3.5a2 2 0 0 0 4 0c0-.8-.4-1.5-2-3.5z',
  views: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0Z',
  save: 'M4 3h12l5 5v13H3V3Zm3 0v7h9V3M7 21v-7h10v7',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  scenes: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM17.5 14v7M14 17.5h7',
  engine: 'M1.5 10v6m0-3H5m0-4h3l2-3h5l2 3h2v3h1.5l1.5-2v8l-1.5-2H19v2h-9l-3-3H5zM10 3h5m-2.5 0v3',
  lift: 'M3 6v14m18-14v14M2 20h3m14 0h3M5.5 14h13M6 11V8l2-2.5L9 3h6l1 2.5L18 8v3H6Zm.5-3h11M12 17v4m-2-2 2-2 2 2',
  hood: 'M3 16v-6l3.5-4h5l4.5 5h4l1.5 2v3H20m-4 0H9m-4 0H3m2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm11 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM3 10h9.5m3.5 1 5-5',
  doors: 'M4 12 9 5h10a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Zm0 0h16m-6 3.5h3',
  front: 'M4.5 18H3v-6l2-3 2-5h10l2 5 2 3v6h-1.5m-15 0h15M5 9h14m-13 4 2 .5m10-.5-2 .5m-6 2h4M5 18v2m14-2v2',
  tail: 'M3 17V9l2-4h14l2 4v8H3ZM4 9h16M4 13h3M20 13h-3M10 14h4M5 17v2m14-2v2',
  wheel: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm4 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0Zm5 0v-5m0 5-4 3m4-3 4 3',
  cabin: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm0-1h5l2-1h4l2 1h5M4 14h4l2 2v4m10-6h-4l-2 2v4m-2-7h.01',
  timing: 'M5 4c3-2 6-1 7 1l8 9a4 4 0 0 1-5 6L5 13a5 5 0 0 1 0-9ZM6 8a1.8 1.8 0 1 0 3.6 0A1.8 1.8 0 1 0 6 8Zm11 8.5h.01',
  tools: 'M14 4a5 5 0 0 0-1.8 6.2L3.8 18.6A1.8 1.8 0 1 0 6.4 21l8.4-8.4a5 5 0 0 0 6.2-6.1l-3.2 3.2-3.2-3.2 3.2-3.2A5 5 0 0 0 14 4Z',
  bolt: 'M12 2.5 20.25 7v10L12 21.5 3.75 17V7L12 2.5Zm-3.5 9.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0Z',
  inspect: 'm3.5 7 8.5-4.5L20.5 7v10L12 21.5 3.5 17zm0 0 8.5 4.5L20.5 7M12 11.5v10',
  remove: 'M12 3v12m-5-7 5-5 5 5M4 14v6h16v-6',
  install: 'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0Zm12 5 6 6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  unlock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0m-4 8v2',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  drag: 'M5 8a10 10 0 0 1 14 0m0-4v4h-4M2 13c4-3 6-3 10 0l1 1 6-2a2 2 0 0 1 2 3l-9 6-6-3H2m8-3 3 1 2-2',
} as const;

export type GarageIcon = keyof typeof shapes;
export const symbol = (name: GarageIcon): SVGSVGElement => icon(shapes[name], 'sb-icon');
