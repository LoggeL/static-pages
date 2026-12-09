const paths = {
  next:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  external:'<path d="M6 18 18 6M6 6h12v12"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  check:'<path d="m4 13 5 5L20 6"/>',
  menu:'<path d="M3 5h18M3 12h18M3 19h18"/>',
  list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2" stroke-width="2.4"/>',
  qr:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v4m-7 3h3m4 0h-.1M6.5 6.5h.01M17.5 6.5h.01M6.5 17.5h.01"/>',
  share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10.5 6.5-4m-7 7 7 4"/>',
  mute:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM16 9l6 6m0-6-6 6"/>',
  voice:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM15 8a6 6 0 0 1 0 8m3.3-11a10 10 0 0 1 0 14"/>',
  play:'<path d="M6.5 4.9a1.6 1.6 0 0 1 2.4-1.4l12 7.1a1.6 1.6 0 0 1 0 2.8l-12 7.1a1.6 1.6 0 0 1-2.4-1.4z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="4.6"/>',
  replay:'<path d="M3 5v6h6M3 11a9 9 0 1 1 1 6"/>',
  link:'<path d="m10 13.8 4.1-4.1M7 10l-2 2a5 5 0 1 0 7 7l2-2m-4-10 2-2a5 5 0 1 1 7 7l-2 2"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>',
  expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  zoom:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5M7 10.5h7M10.5 7v7"/>',
  research:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5M3 10.5h15M10.5 3c-4 4-4 11 0 15M10.5 3c4 4 4 11 0 15"/>',
  unzoom:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5M7 10.5h7"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  mic:'<rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-4 0h8"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  headphone:'<path d="M3 13v-2a9 9 0 0 1 18 0v2M3 13h4v8H5a2 2 0 0 1-2-2zm18 0h-4v8h2a2 2 0 0 0 2-2z"/>',
  slides:'<path d="M3 4h18M5 4v13h14V4M12 17v4m-4 0h8M8 9h8m-8 4h4"/>',
  plus:'<path d="M4 12h16M12 4v16"/>',
  note:'<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8m-8 4h5"/>',
  screen:'<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M12 18v3m-4 0h8"/>',
  phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18.5h2"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  book:'<path d="M12 20C9 18 5 18 2 18V4c4 0 7 .1 10 2 3-2 6-2 10-2v14c-3 0-7 0-10 2ZM12 6v14"/>',
  cursor:'<path d="M4 4l16 6-7 3-3 7zM13 13l7 7"/>',
  bulb:'<path d="M8.5 16c0-3-3.5-3-3.5-8a7 7 0 0 1 14 0c0 5-3.5 5-3.5 8zM9 19h6m-5 3h4"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  cards:'<rect x="7" y="5" width="13" height="16" rx="2"/><path d="M3 17V4a2 2 0 0 1 2-2h10m-5 8h7m-7 4h5"/>',
  mark:'<path d="M4 14V8m4 10V5m4 16V3m4 14V7m4 7v-4" stroke-width="2.5"/>'
};
export const icon = name => `<svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;

// Small illustrations for the four chapter shortcuts.
const sketches = [
  '<path fill="#fff" d="M12 10l27-4 4 33-27 4z"/><path d="M20 8l5 32m-15-24 6-1m-5 8 6-1m-5 8 6-1m9-12 9-1m-8 6 7-1"/><path d="M42 7l3-4m-1 10 4-1"/>',
  '<path fill="#fff" d="M6 14h15l4 5h17l-3 20H8z"/><path fill="#fff" d="M13 22l1-15 17 2 4 5-1 10"/><path d="M30 9v6l5-1m-16 0 7 1m-7 4 10 1"/><path fill="var(--pastel)" d="m7 39 5-17h33l-6 17z"/><path d="M32 29h6"/>',
  '<g transform="rotate(13 24 24)"><rect x="16" y="5" width="16" height="25" rx="8" fill="#fff"/><path d="M11 21v1a13 13 0 0 0 26 0v-1M24 35v7m-7 0h14M16 14h5m-5 5h5m6-5h5m-5 5h5"/></g><path d="m38 12 4-4m-2 10 6-1M8 13l-4-3"/>',
  '<path fill="#fff" d="M7 8h34v25H7z"/><path d="M4 8h40M24 33v5m-8 5 8-5 8 5M13 17h8m-8 5h5m10 5v-6m5 6V16"/><path fill="var(--pastel)" d="m12 28 9-2-4 6 2 4-6-1-4 3z"/>'
];
export const sketch = n => `<span class="sketch s${n}"><svg width="48" height="48" fill="none" viewBox="0 0 48 48" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${sketches[n]}</svg></span>`;
