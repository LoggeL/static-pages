#!/bin/zsh
# Abschnitte zu 14 Bildern (hoechstens rund 3 Minuten), je ein gpu.sh-Aufruf; fertige Bilder werden uebersprungen
cd ${0:h}
for ((a=0; a<151; a+=14)); do b=$((a+14)); ((b>151)) && b=151
  FRAMES=$a,$b,300 ../../kit/gpu.sh blender -b --factory-startup -P scene.py -- final final 100 48 2 2>&1 | grep -E 'BILD|Error|Trace|line'; echo "ABSCHNITT $a-$b $(date +%T)"; done
echo ENDE
