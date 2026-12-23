"""Kippsicherheit des Turms fuer 1 bis 14 Etagen. Starrer Koerper auf vier Gummifuessen, Kraft waagerecht an der Oberkante.
turm.py ruft rechne() auf und schreibt das Ergebnis unter "stapeln" ins Manifest. Zum Ansehen: python kippen.py <modellordner>"""
import json, math, sys
from pathlib import Path
G = 9.81
AUSZUG = 160.0            # so weit steht ein Geraet beim Wechseln vor
REIB = 0.8                # Gummifuss des Geraets auf PETG, ungünstig hoch angesetzt (SCHAETZUNG)
STOSS_VOLL, STOSS_OBEN, SICHER = 25.0, 10.0, 1.5      # N an der Oberkante voll / nur oben belegt; Sicherheit beim Herausziehen
NACHGEBEN = 4.0           # mm seitlich an der Oberkante bei 10 N, selbst gesetzt. Werte aus der FEM in ../statik, ersatzweise Schaetzung
FEM = Path(__file__).resolve().parent.parent/'statik/ergebnisse/boden10_hoehe.json'
BRUCH = 3.0               # Reserve gegen Bruch bei 30 N seitlich an der Oberkante, selbst gesetzt
FEST = FEM.with_name('boden10_hoeher.json')
def rechne(m, nmax=14):
    import turm as R
    gr = {t['id']: t['gramm']/1000 for t in m['teile']}
    ger = {g['id']: g for g in m['geraete']}; aus = {g['id']: gr['anschlag_'+g['id']]+g['fuehrungen']*gr['adapter_fuehrung'] for g in m['geraete']}
    yv, yh = R.FUSS_GUMMI[0], 2*R.YM-R.FUSS_GUMMI[0]; xl, xr = R.POST_X/2, R.BREITE-R.POST_X/2          # Mitte der aeusseren Gummifuesse
    geraete = {g: dict(kg=(R.GERAETE[g]['kg_max']), x=v['position'][0]+v['groesse'][0]/2, y=v['position'][1]+v['groesse'][1]/2, h=v['groesse'][2]/2, z=v['position'][2]) for g, v in ger.items()}
    def turm(n, belegt, aussen=None):
        """belegt: {Etage: Geraet}; liefert Masse, Schwerpunkt, Oberkante"""
        z = R.FUSS_H; P = [(4*gr['fuss'], R.XM, R.YM, 7.0)]
        for i in range(1, n+1):
            art = R.ETAGEN[i-1][0] if i <= len(R.ETAGEN) else 'flach'; h = R.MODULHOEHE[art]
            P.append((2*gr['halbschale_'+art]+2*gr['riegel']+2*gr['kabelhalter'], R.XM, R.YM, z+0.35*h))
            if i in belegt:
                g = geraete[belegt[i]]; dy = AUSZUG if aussen == i else 0
                P += [(g['kg'], g['x'], g['y']-dy, z+R.BODEN+g['h']), (aus[belegt[i]], R.XM, 270, z+4)]
            z += h
        P.append((4*gr['kappe'], R.XM, R.YM, z+7)); M = sum(p[0] for p in P)
        return M, *(sum(p[0]*p[k] for p in P)/M for k in (1,2,3)), z
    def werte(n, belegt, aussen=None):
        M, X, Y, H, oben = turm(n, belegt, aussen)
        arm = dict(ziehen=Y-yv, schieben=yh-Y, seitlich=min(X-xl, xr-X))
        return {k: (M*G*a/oben, math.degrees(math.atan2(a, H))) for k, a in arm.items()}, M, oben
    def voll(n): return {i: (R.ETAGEN[i-1][1] or 'probook') if i <= len(R.ETAGEN) else 'probook' for i in range(1, n+1)}
    fem = {z['etagen']: z['x'] for z in json.loads(FEM.read_text())} if FEM.exists() else {}
    fest = {z['etagen']: z['reserve_stoss'] for z in json.loads(FEST.read_text())} if FEST.exists() else {}
    def nachgeben(n, F=10.0):
        if n in fem: return fem[n]
        """Seitliches Ausweichen oben im leeren Turm: Steckspiel jeder Pfostensteckung voll ausgenutzt + Biegung der Boeden + Hoehenspiel im Mittelstoss."""
        spiel = 2*(R.PASS-R.RIPPCHEN)/9.0; L = R.BREITE-R.POST_X; EI = 1900*6*2*R.BALKEN_B*R.BALKEN_H**3/12; s = 0
        for i in range(1, n+1):
            h = R.MODULHOEHE[R.ETAGEN[i-1][0] if i <= len(R.ETAGEN) else 'flach']; s += h*(spiel + F*h/2*L/(6*EI) + 2*R.GLEIT/L)
        return s
    zeilen = []
    for n in range(1, nmax+1):
        z = dict(etagen=n); v, M, oben = werte(n, voll(n)); z['hoehe'] = round(oben); z['masse_voll_kg'] = round(M, 1)
        def eintrag(name, w): z[name+'_n'] = round(min(f for f, _ in w.values()), 1); z[name+'_grad'] = round(min(a for _, a in w.values())); z[name+'_richtungen_n'] = {k: round(f, 1) for k, (f, _) in w.items()}
        eintrag('voll', v)
        art = R.ETAGEN[n-1][0] if n <= len(R.ETAGEN) else 'flach'
        passt = [g for g, d in geraete.items() if ger[g]['groesse'][2] <= R.MODULHOEHE[art]-R.BODEN]
        ob = [werte(n, {n: g})[0] for g in passt]
        eintrag('oben', {k: min((w[k] for w in ob), key=lambda q: q[0]) for k in ob[0]})
        eintrag('leer', werte(n, {})[0])
        # Herausziehen: das Geraet steht 160 mm vor, die Reibung seiner Gummifuesse zieht auf seiner Etage nach vorn
        def auszug(belegung, g):
            M, X, Y, H, o = turm(n, belegung, n); hebel = o-R.MODULHOEHE[art]+R.BODEN; f = M*G*(Y-yv)/hebel
            return dict(geraet=g, haelt_n=round(f, 1), reibung_n=round(REIB*geraete[g]['kg']*G, 1), sicherheit=round(f/(REIB*geraete[g]['kg']*G), 1), kippt_ab_reibwert=round(f/(geraete[g]['kg']*G), 2))
        schlecht = lambda unten: min((auszug({**{i: v for i, v in voll(n).items() if i < min(n, unten+1)}, n: g}, g) for g in passt), key=lambda q: q['kippt_ab_reibwert'])
        z['auszug_nur_oben'] = schlecht(0); z['auszug_unten_zwei_belegt'] = schlecht(2)
        z['rutscht_ab_n'] = dict(voll=round(0.6*M*G, 1), leer=round(0.6*werte(n, {})[1]*G, 1))
        z['nachgeben_seitlich_mm'] = round(nachgeben(n), 1)
        z['reserve_stoss'] = fest.get(n)                    # ab dem geplanten Turm gerechnet, niedrigere sind fester
        z['ok'] = bool(z['nachgeben_seitlich_mm'] <= NACHGEBEN and (n < min(fest, default=99) or fest.get(n, 0) >= BRUCH) and z['voll_n'] >= STOSS_VOLL and z['oben_n'] >= STOSS_OBEN and (n < 3 or z['auszug_unten_zwei_belegt']['sicherheit'] >= SICHER))
        zeilen.append(z)
    frei = 0
    for z in zeilen:
        if not z['ok']: break
        frei = z['etagen']
    return dict(max_etagen_frei=frei, tabelle=zeilen, gerechnet_bis=nmax,
        kriterium=f"Gerechnet, frei stehend: Voll beladen kippt der Turm erst ab {STOSS_VOLL:.0f} N waagerecht an der Oberkante, mit nur einem Gerät ganz oben erst ab {STOSS_OBEN:.0f} N. Sind die zwei untersten Etagen belegt, "
                  f"kippt er auch beim Herausziehen des obersten Geräts nicht ({AUSZUG:.0f} mm draußen, Reibwert {str(REIB).replace('.',',')}, Sicherheit {str(SICHER).replace('.',',')}). Oben gibt er bei 10 N seitlich höchstens {NACHGEBEN:.0f} mm nach{' (FEM mit Steckspiel und Reibung)' if fem else ' (geschätzt, mit Steckspiel)'}.{f' Stößt jemand mit 30 N von der Seite dagegen, bleibt mindestens {BRUCH:.0f}-fache Reserve gegen Bruch.' if fest else ''} Höhere Türme oben an der Wand sichern.",
        annahmen='Kippen als starrer Körper, Kippkante durch die Mitten der äußeren Gummifüße. Etagen über der siebten sind flach und voll beladen mit 1,4 kg gerechnet. Kein Versuch.')
if __name__ == '__main__':
    o = Path(sys.argv[1]); sys.path.insert(0, str(o)); r = rechne(json.loads((o/'manifest.json').read_text()))
    for z in r['tabelle']: print(z['etagen'], z['hoehe'], '| voll', z['voll_n'], z['voll_grad'], z['voll_richtungen_n'], '| oben', z['oben_n'], z['oben_grad'], '| leer', z['leer_n'], z['leer_grad'], '| Auszug', list(z['auszug_nur_oben'].values()), list(z['auszug_unten_zwei_belegt'].values()), '| gibt nach', z['nachgeben_seitlich_mm'], z['ok'])
    print(r['max_etagen_frei'], r['kriterium'])
