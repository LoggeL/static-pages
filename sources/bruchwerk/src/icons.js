const paths={
  plan:'<path d="M4 3v18M9 3v18m5-18v18m5-18v18" opacity=".45"/><path d="M3 5h6v3H3zM8 11h7v3H8zm6 6h7v3h-7z" fill="currentColor"/>',
  undo:'<path d="M8 4 2.5 9.5 8 15m-4.5-5.5H15a6 6 0 0 1 0 12h-2"/>',
  lock:'<path d="M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v3"/>',
  guide:'<circle cx="12" cy="12" r="9.4"/><path d="m12 7 .01.2M12 11v6"/>',
  chart:'<path d="M3 3v18h18M6 17v-6m6 6V3m6 14V8"/>',
  stack:'<path d="m3 7 9-4.5L21 7l-9 4.5zM3 12l9 4.5 9-4.5M3 17l9 4.5 9-4.5"/>',
  map:'<path d="m3 5.5 6-2 6 2 6-2v15l-6 2-6-2-6 2zM9 3.5v15M15 5.5v15"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  next:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  back:'<path d="M20 12H4m7 7-7-7 7-7"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  sound:'<path d="M2 9h4l5-5v16l-5-5H2zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  stress:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5v5M7.5 19.5v-5l4.5-2.5"/>',
  settings:'<circle cx="12" cy="12" r="3.3"/><path d="m9.7 2-.4 2.2-2 .95-2.01-1.08-2.7 3.9 1.73 1.68-.24 2.21-2.02 1.04 1.16 4.61 2.41-.03 1.51 1.59-.44 2.02 4.53 1.24 1.03-1.98 2.27-.42 1.67 1.56 3.87-2.86-1-2.04 1.01-2.04 2.03-.35V9.36l-2.17-.52-.93-1.98.96-2.06-3.98-2.66-1.63 1.51-2.04-.58L12.03 2z" transform="translate(.5 1) scale(.93 .9)"/>',
  sliders:'<path d="M4 5h4m4 0h8M4 12h10m4 0h2M4 19h2m4 0h10"/><circle cx="10" cy="5" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="19" r="2"/>',
  fullscreen:'<path d="M8.2 3H3v5.2M15.8 3H21v5.2M3 15.8V21h5.2M21 15.8V21h-5.2"/>',
  window:'<path d="M3 8h5V3m8 0v5h5m-5 13v-5h5M3 16h5v5"/>',
  help:'<circle cx="12" cy="12" r="9.4"/><path d="M9 9a3 3 0 1 1 4.4 2.66C12.2 12.26 12 13 12 14m0 3h.01"/>',
  reset:'<path d="M3 10a9 9 0 1 1 1.35 7.09M3 4v6h6"/>',
  pause:'<path fill="currentColor" stroke="none" d="M5 4h5v16H5zm9 0h5v16h-5z"/>',
  play:'<path fill="currentColor" d="m6 4 14 8-14 8z"/>',
  slow:'<path d="M13 4a8 8 0 1 1-7.5 10.83M6.7 7.1 13 12l4.1-4M2 10h4M1 6h2m6-4h5"/><circle fill="currentColor" cx="13" cy="12" r=".8"/>',
  bolt:'<path fill="currentColor" stroke-width="1" d="M14 1 3 14h7l-1 9L21 9h-8l1-8Z"/>',
  replay:'<path d="M4 9a8.6 8.6 0 1 1 .8 8M4 4v5h5"/><path fill="currentColor" stroke="none" d="m10 8 6.4 4-6.4 4z"/>',
  recenter:'<path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1"/>',
  camera:'<path d="M2 8a2 2 0 0 1 2-2h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4.3"/>',
  close:'<path d="m5 5 14 14m0-14L5 19"/>',
  star:'<path d="m12 2 3.1 6.38 7 1.01-5.1 4.92 1.2 7.02-6.2-3.34-6.2 3.34L7 14.31 1.9 9.39l7-1.01z"/>',
  pointer:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M5 10h14m-7-8v8"/><path d="M12 2v8H5V9a7 7 0 0 1 7-7" fill="currentColor" stroke="none"/>',
  drag:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M5 10h14m-7-8v8"/><path d="M12 2v8h7V9a7 7 0 0 0-7-7" fill="currentColor" stroke="none"/>',
  wheel:'<rect x="5" y="2" width="14" height="20" rx="7"/><path stroke-width="2.8" d="M12 6v4"/>',
  move:'<path d="M2 12h20M12 2v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3m-6 14 3 3 3-3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  minus:'<path d="M5 12h14"/>',
  hide:'<path d="M3 3l18 18M10.8 5a12 12 0 0 1 11 7l-2.4 3.3M6.6 6.6Q3.5 8.46 2 12q6.3 10.2 15.1 5.1"/><path d="M9.6 9.6a3.4 3.4 0 0 0 4.8 4.8"/>',
  flag:'<path d="M5 22V3m0 1c6-4 9 4 16 0v10c-7 4-10-4-16 0"/>',
  touch:'<path d="M7.4 13V5a1.6 1.6 0 0 1 3.2 0v6l7.5 1a2.1 2.1 0 0 1 1.9 2.4L19 21H9l-5.5-6.5a1.7 1.7 0 0 1 2.4-2.4z"/>'
}
export function icon(name,klass=''){
  return '<svg class="icon '+klass+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>'
}
export function stars(n){
  return '<span class="stars" aria-label="'+n+' von 3 Sternen">'+[1,2,3].map(i=>icon('star',i<=n?'lit':'')).join('')+'</span>'
}
