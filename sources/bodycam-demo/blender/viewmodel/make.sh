#!/bin/zsh
# Baut viewmodel.glb und die Muendungsfeuer-Sprites komplett neu.
# Aufruf: ./make.sh <arbeitsordner ausserhalb des Repos>   (Zwischenstaende .blend/.npz/.png landen dort)
# Braucht: Blender 5.2 (/opt/homebrew/bin/blender), python3 mit numpy und Pillow. Laufzeit ca. 7 min.
set -e
H=${0:A:h}
ROOT=${H:h:h:h:h}
W=${1:?Arbeitsordner angeben}
B=/opt/homebrew/bin/blender
A=$ROOT/public/bodycam-demo/assets
mkdir -p $W $A/models $A/textures
$B -b --factory-startup --python $H/build.py -- $W                        # Geometrie, UV, AO
python3 -I $H/textures.py $W                                              # PBR-Texturen
$B -b --factory-startup $W/stage1.blend --python $H/export.py -- $W $W/viewmodel_raw.glb   # Posen, GLB
python3 $H/postprocess.py $W $W/viewmodel_raw.glb $A/models/viewmodel.glb # Pose-Clips, Ankerkontrolle
python3 $H/fx_muzzle.py $A/textures
# Kontrolle (optional): Blender-Renderings
#   $B -b --factory-startup $W/stage2.blend --python $H/render_checks.py -- $W $W/render
# three.js-Pruefseite: testpage.js mit esbuild buendeln, viewmodel.glb und three/examples/jsm/libs/draco/ danebenlegen.
