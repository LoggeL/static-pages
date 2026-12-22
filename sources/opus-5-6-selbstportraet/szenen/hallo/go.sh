#!/bin/zsh
# go.sh design name [relax] [pct] [spp]
cd ${0:h}; nice -n 10 python3 build.py $1 $2 ${3:-0} && ../../kit/gpu.sh blender -b --factory-startup -P scene.py -- $2 $2 ${4:-40} ${5:-24} ${6:-1} 2>&1 | grep -E 'BEAUTY|ID|DURCH|Error|Trace|line' ; nice -n 10 python3 quick.py $2
