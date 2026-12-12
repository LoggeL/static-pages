# Kindenheim 3D

Build in this directory with Node.js, npm and Python 3 with Pillow and WebP support.
The polygon test uses Node 24 to import TypeScript directly.

```sh
npm ci
npm run build
node scripts/test_polygon_grid.mjs
python3 scripts/check_web_build.py
npm run preview
```

The Vite build reads the original models, textures and geodata from
`../../public/kindenheim-3d/` when local Blender output and geodata are absent.
Keep those files intact. They also let the browser fall back to individual GLBs.
The audio clips are part of the source tree. See [recording credits](public/audio/credits.txt).

The production HTML lists content-hashed packs. Geometry and shared image data
load concurrently. The first frame uses a small terrain atlas and lower resolution
materials. Higher texture levels arrive after the loading screen according to
the initial quality setting. Save-Data skips those upgrades. Sound starts on
the first user input. The dev server loads the original assets directly, so use
the production build for performance tests.

To update the static site after testing, sync only the two Kindenheim exports.
Both receive the same build. GitHub Pages serves the copy under `docs/`.

```sh
rsync -ac --delete dist/ ../../public/kindenheim-3d/
rsync -ac --delete dist/ ../../docs/kindenheim-3d/
```
