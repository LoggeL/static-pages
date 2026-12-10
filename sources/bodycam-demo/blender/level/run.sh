#!/bin/zsh
# Level-Pipeline von vorn bis hinten. Aufruf: ./run.sh [stufe ...]  (ohne Angabe: alle)
# Stufen: fetch tex sky build bake post export nav credits
set -e
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
BLENDER=${BLENDER:-/opt/homebrew/bin/blender}
WORK=$(python3 -c 'import common; print(common.WORK)')
RAW=$(python3 -c 'import common; print(common.RAW)')
SAMPLES=${SAMPLES:-512}
stages=(${@:-fetch tex sky build bake post export nav credits})
bl() { "$BLENDER" --background --factory-startup --python-exit-code 1 --python "$@"; }
for s in $stages; do
  echo "== $s"
  case $s in
    fetch)   python3 -I fetch_assets.py "$RAW" ;;
    tex)     python3 textures.py && python3 decals.py && python3 propatlas.py ;;
    sky)     bl sky.py ;;
    build)   bl build.py ;;
    bake)    for mood in day night; do
               "$BLENDER" --background "$WORK/level.blend" --python-exit-code 1 --python bake.py -- --mood $mood --samples $SAMPLES
             done ;;
    post)    bl postlm.py -- ;;
    export)  "$BLENDER" --background "$WORK/level.blend" --python-exit-code 1 --python export.py ;;
    nav)     python3 check_nav.py ;;
    credits) python3 credits.py ;;
  esac
done
