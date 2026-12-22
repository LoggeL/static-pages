#!/bin/zsh
# Finale in Abschnitten: je Abschnitt ein gpu.sh-Aufruf, fertige Bilder werden übersprungen
cd ${0:h}
[ -f final3id.npy ] || ../../kit/gpu.sh blender -b --factory-startup -P szene2.py -- "$(cat teilid.json)" 2>&1 | grep -E "^ID|rror"
for c in 0 1 2 3; do ../../kit/gpu.sh blender -b --factory-startup -P szene2.py -- "$(cat teil$c.json)" 2>&1 | grep -E "^F |rror"; echo "Teil $c fertig"; done
echo ALLES
