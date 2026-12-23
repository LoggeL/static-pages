"""Sammelt die Ergebnisse aus ergebnisse/ zu statik.json fuer Webseite, Pruefprotokoll und Bericht. Aufruf: python zusammenfassen.py"""
import json
from pathlib import Path
H = Path(__file__).parent; E = H/'ergebnisse'; L = lambda n: json.loads((E/n).read_text()); man = json.loads((H.parent/'model/manifest.json').read_text())
FEST = dict(xy=34.0, z=23.0); r = lambda x, n=1: round(float(x), n)
def stand(name, kipp, gramm, hoehe, spiel):
    ru, st = L(name+'_ruhe.json'), L(name+'_stoss.json'); d, f = ru['dauer']['etagen'], ru['frisch']['etagen']; t = next(z for z in kipp if z['etagen'] == len(d))
    luft = [(spiel[a['geraet']]-b['durchhang'], a['geraet'], b['geraet']) for a, b in zip(d, d[1:])]; w = min(luft)
    sp = [L(name+'_spannung.json'), L(name+'_spannung_fein.json')]      # Etage 1 mit feinem Netz an der Kerbe, zwei Feinheiten, der groessere Wert zaehlt
    gr = lambda *faelle: {k: max(x[a][k][0] for x in sp for a in faelle) for k in FEST}; reserve = lambda w: r(min(FEST[k]/w[k] for k in FEST))
    ruhe, stoss = reserve(gr('ruhe')), reserve(gr('x30','y30'))
    return dict(gramm=gramm, hoehe=hoehe, reserve_ruhe=ruhe, reserve_stoss=stoss, spannung_max=gr('ruhe'), spannung_stoss=gr('x30','y30'), knicken=ru['dauer']['knick_faktor'], hz=ru['frisch']['frequenz_hz'][0],
        kipp_voll=t['voll_n'], kipp_oben=t['oben_n'], kipp_leer=t['leer_n'], auszug_oben=t['auszug_nur_oben']['sicherheit'], auszug_unten=t['auszug_unten_zwei_belegt']['sicherheit'],
        luft=r(w[0]), luft_wo=[w[1], w[2]], luft_je=[[a, b, r(v)] for v, a, b in luft], durchhang=max(e['durchhang'] for e in d), seite10=dict(st['voll']['x'])[10], tiefe10=dict(st['voll']['y'])[10],
        seite=[[0,0]]+st['voll']['x'], tiefe=[[0,0]]+st['voll']['y'], pfosten_n=max(e['pfosten_max_n'] for e in f), aufstuetzen=st['aufstuetzen_150'], herausziehen=st['herausziehen'],
        etagen=[dict(etage=a['etage'], geraet=a['geraet'], frisch=a['durchhang'], dauer=b['durchhang'], steif_frisch=a['durchhang_steif'], steif_dauer=b['durchhang_steif']) for a, b in zip(f, d)])
# jetzt = Modell in ../model (10 mm Boden), vorher = erster Entwurf mit 6 mm Boden, dessen Kippwerte liegen als Datei vor
b6 = L('boden6_kippen.json'); assert man['turm']['boden_dicke'] == 10.0, 'ergebnisse/boden10_* gehoert zum 10-mm-Boden, Statik neu rechnen'
out = dict(modell_stand=man['stand'], jetzt=stand('boden10', man['stapeln']['tabelle'], man['gramm_gesamt'], man['turm']['hoehe'], {g['id']: g['spiel_oben'] for g in man['geraete']}),
           vorher=stand('boden6', b6['tabelle'], b6['gramm'], b6['hoehe'], b6['spiel']), boden_jetzt=man['turm']['boden_dicke'], boden_vorher=6.0, hoeher=L('boden10_hoeher.json'))
def zeile(id, name, dazu, feld, einheit, grenze, art, n=1):
    z = dict(id=id, name=name, dazu=dazu, einheit=einheit, grenze=grenze, art=art, n=n)
    for v in ('vorher','jetzt'):
        w = out[v][feld]; q = w/grenze if art == 'min' else grenze/w; z[v] = w; z[v+'_status'] = 'ja' if q >= 1.25 else 'knapp' if q >= 1 else 'nein'
    return z
out['nachweise'] = [
 zeile('bruch','Bruch in Ruhe','Voll beladen, an der Ecke zwischen Pfosten und Boden','reserve_ruhe','fach',3,'min'),
 zeile('stoss','Bruch beim Anstoßen','30 N (rund 3 kg) seitlich an der Oberkante','reserve_stoss','fach',3,'min'),
 zeile('knick','Ausknicken','Vielfaches der geplanten Last, nach Monaten','knicken','fach',3,'min',0),
 zeile('kippvoll','Kippen, voll beladen','Mit gesteckten Riegeln. Ab rund 40 N nach hinten hebt er vorn schon vom Fuß ab','kipp_voll','N',25,'min'),
 zeile('kippoben','Kippen, nur oberste Etage belegt','Waagerechte Kraft an der Oberkante','kipp_oben','N',10,'min'),
 zeile('auszugunten','Oberstes Gerät herausziehen','Die zwei untersten Etagen sind belegt','auszug_unten','fach',1.5,'min'),
 zeile('auszugoben','Oberstes Gerät herausziehen','Der Turm ist sonst leer','auszug_oben','fach',1.5,'min'),
 zeile('luft','Luft zum Gerät darunter','Nach Monaten Durchhang, engste Stelle','luft','mm',2,'min'),
 zeile('seite','Seitliches Nachgeben','Oberkante bei 10 N (rund 1 kg) von der Seite','seite10','mm',4,'max')]
v = L('varianten.json'); v['b10'] = {'gramm': out['jetzt']['gramm'], 'durchhang_0.5': [out['jetzt']['durchhang']], 'seit_x': out['jetzt']['seite10']}
out['varianten'] = [dict(name=n, gramm=v[k]['gramm'] if k != 'voll' else None, durchhang=max(v[k]['durchhang_0.5']), seite10=v[k]['seit_x']) for k, n in
    (('v0','Erster Entwurf: 6 mm Boden, 15 % Füllung'),('voll','6 mm Boden, 100 % Füllung'),('p14','6 mm Boden, Pfosten 14 statt 11 mm'),('b8','8 mm Boden'),('b10','Jetzt: 10 mm Boden, 15 % Füllung'),('b10w5','10 mm Boden, 5 Wandlinien'))]
p = L('boden10_pruefung.json'); out['empfindlichkeit'] = p; out['netzprobe'] = {k: [max(v[k]['durchhang_1.0']), v[k]['seit_x']] for k in ('v0','v0fein')}
(H/'statik.json').write_text(json.dumps(out, ensure_ascii=False, indent=1)); print(json.dumps(out['nachweise'], ensure_ascii=False)); print(out['varianten']); print({k: x for k, x in out['jetzt'].items() if k not in ('etagen','seite','tiefe')})
