#!/bin/zsh
# fein.sh name... : D<n> -> F<n> -> S<n> -> eingerastet S<n>_r
cd ${0:h}
for i in $@; do
nice -n 10 python3 kunst.py fein D$i F$i 1600 700 '{"spill":3,"fuell":2,"kappe":3,"vorn":0.4,"duenn":0.4,"ziel":0.05,"weit":0.5,"rand":0.15,"text":1,"flach":3}' > F$i.log 2>&1
nice -n 10 python3 kunst.py fein F$i S$i 2600 700 '{"spill":8,"fuell":3,"kappe":5,"vorn":0.3,"duenn":0.3,"ziel":0.02,"weit":0.3,"rand":0.15,"text":1,"flach":3,"_glatt":0.6}' > S$i.log 2>&1
nice -n 10 python3 rast.py S$i >> S$i.log 2>&1
done
