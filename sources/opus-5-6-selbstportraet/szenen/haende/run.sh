#!/bin/zsh
# run.sh name args...   schneller Test
cd ${0:h}; n=$1; shift; ../../kit/gpu.sh blender -b --factory-startup -P szene.py -- out=$n $@ 2>&1 | grep -E "px|ZEIT|Error|line" > log_$n.txt
