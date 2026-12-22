#!/bin/zsh
# Finale in Abschnitten, fertige Bilder werden uebersprungen
cd ${0:h}
K=../../kit/gpu.sh; B=(blender -b --factory-startup -P scene.py --); G='BASE|POS|ID |MOND|FIG|rror|line'
$K $B base 100 192 2>&1 | grep -E $G
for v in 0 9 18; do e=$((v+9)); [[ $e -gt 25 ]] && e=25; $K $B mond 160 $v $e 25 2>&1 | grep -E $G; done
for v in 0 20 40; do $K $B fig 100 128 $(seq -s, $v $((v+19)) | sed 's/,$//') 2>&1 | grep -E $G; done
echo FERTIG
