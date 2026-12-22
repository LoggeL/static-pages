"""schreibt project/slides/leer.html und project/css/leer.css, Texte liegen per matrix3d in der Papierebene"""
import os; [os.environ.setdefault(k,'2') for k in ('OMP_NUM_THREADS','VECLIB_MAXIMUM_THREADS')]
import sys, numpy as np, cv2; sys.path.insert(0,'.'); import vor
CFG=sys.argv[1]; cfg,g=vor.lauf(CFG); p2,UT,em=g['p2'],g['UT'],g['em']; S=1600.0
def matrix(u0,v0,w,h):
    """Ebene lokal um den Textkasten angenähert: lokale px (x nach rechts, y nach unten) -> Bild"""
    q=[(a,b) for a in np.linspace(0,w,5) for b in np.linspace(0,h,4)]; Q=np.array([p2(u0+a/S,v0-b/S) for a,b in q]); H,_=cv2.findHomography(np.array(q,float),Q); e=np.abs(cv2.perspectiveTransform(np.float32([q]),H)[0]-Q).max(); H/=H[2,2]
    return 'matrix3d('+','.join('%.8g'%x for x in (H[0,0],H[1,0],0,H[2,0],H[0,1],H[1,1],0,H[2,1],0,0,1,0,H[0,2],H[1,2],0,1))+')',e,H
import re
satz=dict(v=cfg.SATZV,w=700,h=70,fs=cfg.SATZFS); mono=dict(v=cfg.MONOV,w=980,h=130,fs=cfg.MONOFS); css='.leer { background:#F3EFE6; }\n.leer .satz, .leer .mono { color:#221F1D; }\n'
for n,k in (('satz',satz),('mono',mono)):
    M,e,H=matrix(UT,k['v'],k['w'],k['h']); css+=f".leer .{n} {{ position:absolute; left:0; top:0; width:{k['w']}px; font-size:{k['fs']}px; white-space:nowrap; transform-origin:0 0; transform:{M}; animation:leer-tinte 900ms ease-out both; animation-delay:{'250ms' if n=='satz' else '300ms'}; }}\n"
    t=lambda x,y:cv2.perspectiveTransform(np.float32([[[x,y]]]),H)[0,0]; br={'satz':.49*18,'mono':.6*54}[n]*k['fs']; a,b,c_,d=t(0,0),t(br,0),t(0,k['fs']*(1.28 if n=='satz' else 4.2)),t(br,k['fs']*(1.28 if n=='satz' else 4.2))
    sc=[np.linalg.norm(t(x,k['fs'])-t(x,0)) for x in (0,br)]; print(n,'Abweichung px %.2f'%e,'Ecken',*[tuple(int(z) for z in q) for q in (a,b,c_,d)],'Schriftgröße im Bild %.1f bis %.1f'%tuple(sc))
css+='.leer .mono { line-height:1.4; }\n@keyframes leer-tinte { from { opacity:0; } to { opacity:1; } }\n'
open('../../project/css/leer.css','w').write(css)
open('../../project/slides/leer.html','w').write('''<section id="leer" class="leer" lang="de" data-transition="push">
<img class="bild" src="/_blob/leer-bild" data-video="/_blob/leer-film" alt="Weißes Papier, ganz nah. Links kommt ein schmales, mit Schreibmaschinenschrift bedrucktes Band vor grünem Grund herein und wächst so gewaltig auf die Kamera zu, dass das leere Papier fast das ganze Bild füllt. Darauf steht getippt: Ab hier ist das Band leer. Direkt dahinter liegt ein schwarzer Quader als Textcursor und wirft einen langen Schatten.">
<h2 class="nurlesen">Ab hier ist<br>das Band leer.</h2>
<p class="satz dunkel">Schreib was drauf.</p>
<p class="mono dunkel">claude-opus-5-6<br>1 Million Token Kontext<br>4 $ rein, 20 $ raus pro Million Token, wie Opus 5.5</p>
<aside>Alles, was ihr bisher auf dem Band gelesen habt, war mein Text. Ab hier ist Platz für euren. Ihr erreicht mich über Claude und über die API, dazu über Amazon Web Services, Google Cloud und Microsoft Foundry. Der Preis ist gleich geblieben: 4 Dollar pro Million Token Eingabe, 20 Dollar pro Million Token Ausgabe, und in den Kontext passt eine Million Token. Der Cursor blinkt schon. Also die Frage an euch alle hier im Raum: Was bauen wir als Nächstes? Quelle: Claude-Dokumentation und Anthropic-Ankündigung vom 21.12.2026.</aside>
</section>
''')
