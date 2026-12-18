/**
 * Entry point for BA3000 "Welches Grau war's?" (future-skills-3d).
 * Bundled as a self-contained offline IIFE (works via file:// and GitHub Pages).
 */

import { createStore } from './state.js';
import { Stage3D } from './engine/stage3d.js';
import { createPresentationShell } from './shell.js';
import * as verifiedData from './data/verified-sources.js';

import s01 from './slides/s01.js';
import s02 from './slides/s02.js';
import s03 from './slides/s03.js';
import s04 from './slides/s04.js';
import s05 from './slides/s05.js';
import s06 from './slides/s06.js';
import s07 from './slides/s07.js';
import s08 from './slides/s08.js';
import s09 from './slides/s09.js';
import s10 from './slides/s10.js';

function boot() {
  const rootEl = document.getElementById('app');
  if (!rootEl) {
    console.error('[future-skills-3d] Missing #app root element.');
    return;
  }

  const store = createStore();
  const slides = [s01, s02, s03, s04, s05, s06, s07, s08, s09, s10];

  createPresentationShell({
    rootEl,
    store,
    createStage: (canvasEl) => new Stage3D(canvasEl, store),
    rawSlides: slides,
    verifiedData
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
