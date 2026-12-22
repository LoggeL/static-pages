#!/bin/zsh
# Warteschlange für ALLE Blender-Läufe, Tests wie Finale: gpu.sh blender -b --factory-startup -P szene.py …
# Es rechnet immer nur einer, mit niedriger Priorität und höchstens 6 CPU-Threads.
# Läufe kurz halten (höchstens etwa 3 Minuten), Finale in Abschnitte teilen, damit die anderen dazwischenkommen.
L=../../work/.gpu
while ! mkdir $L 2>/dev/null; do p=$(cat $L/pid 2>/dev/null); if [[ -n $p ]] && ! kill -0 $p 2>/dev/null; then rm -rf $L; else sleep 2; fi; done
echo $$ > $L/pid; echo "$PWD: $*" > $L/job; trap 'rm -rf '$L EXIT INT TERM
if [[ $1 == blender ]]; then shift; nice -n 10 blender -t 6 "$@"; else nice -n 10 "$@"; fi
