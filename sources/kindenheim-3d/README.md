# Kindenheim 3D

Build in this directory with Node.js, npm and Python 3 with Pillow and WebP support.
The geometry and boxing tests use Node 24 to import TypeScript directly.

```sh
npm ci
npm run build
node scripts/test_polygon_grid.mjs
node scripts/test_boxing.mjs
node scripts/test_boxers.mjs
python3 scripts/check_web_build.py
npm run preview
```

The Vite build reads the original models from `originals/` and the manifests,
textures and geodata from `../../public/kindenheim-3d/` when local Blender output
and geodata are absent. Keep those files intact. The export ships only the packs,
so a pack that fails to load has no individual GLBs to fall back to.
The texture benchmark parameters `texBudget=off` and `texCaps` bypass the packs and
therefore only work on the dev server.
The audio clips are part of the source tree. See [recording credits](public/audio/credits.txt).

The production HTML lists content-hashed packs. Geometry and shared image data
load concurrently. The first frame uses a small terrain atlas and lower resolution
materials. Higher texture levels arrive after the loading screen according to
the initial quality setting. Save-Data skips those upgrades. Sound starts on
the first user input. The dev server loads the original assets directly, so use
the production build for performance tests.

The comparison mode ships official aerial images only (DOP20, dl-de/by-2-0). Do not
publish Google Maps or Street View captures there. `keepClear` in the reference
manifest lists viewpoints that vegetation and lamps must not block.

## Jonny's Kindenheim scene

Stand 208 is the default world. Press K to search the map or open `#starthof`
to visit the farm on Raiffeisenstraße. Select "Hier losfahren" to start at
the open gate. The original world remains available via Klassik in settings
or `?welt=klassik`.

The production build includes the 2,048 m square around the game's UTM centre.
Five packs hold the base meshes, with 44 more loaded by distance and quality
level. The terrain, building, road, concrete and water materials use the
viewer's image data and shader code. The game supplies its time of day,
vehicle physics, traffic, vegetation meshes and collision shapes. The farm
has dedicated colliders for the open machine hall, driveway and boundaries.
See [map credits](public/karte.txt).

The checked-in assets are sufficient for normal builds. To regenerate them
from the original Stand 208 archive, use Python 3 with NumPy from this directory.
The importers read data and GLSL without running the viewer.

```sh
python3 scripts/import_jonny.py /path/to/Kindenheim-3D-Viewer.zip
python3 scripts/import_models.py /path/to/Kindenheim-3D-Viewer.zip
python3 scripts/test_jonny.py
```

## Farm boxing

Jonny's courtyard at Triftstraße 3 loads on approach, on J or via `#jonny`.
Enter starts the round. Use A for a jab, D for a cross and hold Space to guard.
Release the guard to counter. Escape returns to the parked tractor and the tour.
Touch controls follow the same timing. The first player to five points wins.
After 45 seconds the score decides the result.

## Publish

To update the static site after testing, sync only the two Kindenheim exports.
Both receive the same build. GitHub Pages serves the copy under `docs/`.

```sh
rsync -ac --delete dist/ ../../public/kindenheim-3d/
rsync -ac --delete dist/ ../../docs/kindenheim-3d/
```
