"""Darf der Turm hoeher werden? Seitliches Nachgeben, Kerbspannung in Etage 1 bei 30 N und Knickfaktor nach Monaten fuer groessere Etagenzahlen.
Aufruf: python hoeher.py <modellordner> <ausgabe.json> <Etagenzahlen, z. B. 8,9>"""
import sys, json, time
from pathlib import Path
import numpy as np, scipy.linalg as sl
ziel, aus, zahlen = sys.argv[1], sys.argv[2], [int(x) for x in sys.argv[3].split(',')]
sys.argv = ['spannung.py', ziel, '', '0.5']                         # legt das feine Netz an der Kerbe an, rechnet aber noch nichts
import spannung as K, rechnen as A
out = []; t0 = time.time()
for n in zahlen:
    et = A.etagen(n); t = A.turm(et); w = A.schub(t, (10,0,0))[1]; r10 = float(t.rest)
    sp = {f: K.groesste(t, A.schub(t, F)[0]) for f, F in (('x30',(30,0,0)),('y30',(0,30,0)))}; r30 = float(t.rest)
    d = A.turm(et, 0.5); KG = d.kg(d.pfosten(d.N)).toarray(); M = d.K.toarray()-KG
    ev = sl.eigh(-KG, (M+M.T)/2, eigvals_only=True, subset_by_index=[d.n-1, d.n-1])
    out.append(dict(etagen=n, x10=round(float(w[0]), 2), **{f: {k: v[0] for k, v in s.items()} for f, s in sp.items()}, reserve_stoss=round(min(34/max(s['xy'][0] for s in sp.values()), 23/max(s['z'][0] for s in sp.values())), 2), knick=round(float(1/ev[0]), 1), rest=[r10, r30]))
    print(f'{time.time()-t0:.0f} s', out[-1], flush=True); Path(aus).write_text(json.dumps(out, indent=1))
