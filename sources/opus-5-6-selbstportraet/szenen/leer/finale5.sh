#!/bin/zsh
# rendert Grundbild und Cursor-Lagen in Abschnitten unter 3 Minuten, zwischen den Abschnitten kommen andere dran
# finale5.sh <ordner> <cfg> <samples>
cd ${0:h}
for i in {1..14}; do
  NAME=$1 CFG=$2 PCT=100 SMP=$3 IDS=2 LAGEN=lagen.json BUDGET=150 ../../kit/gpu.sh blender -b --factory-startup -P s5.py > $1_$i.log 2>&1
  tail -3 $1_$i.log | cut -c1-160; grep -E "Error|Traceback" $1_$i.log && exit 1
  grep -q FERTIG $1_$i.log && exit 0; sleep 6
done; exit 1
