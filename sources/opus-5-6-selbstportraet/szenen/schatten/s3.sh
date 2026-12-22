#!/bin/zsh
# s3.sh quelle ziel [N] [it] : Schlussstufe
cd ${0:h}
nice -n 10 python3 kunst.py fein $1 $2 ${3:-2600} ${4:-700} '{"spill":8,"fuell":3,"kappe":5,"vorn":0.5,"duenn":0.3,"ziel":0.02,"weit":0.3,"rand":0.15,"text":1,"flach":3,"_glatt":0.6}' > $2.log 2>&1
nice -n 10 python3 rast.py $2 >> $2.log 2>&1
