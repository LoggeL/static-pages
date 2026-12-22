"""python3 bundle.py ziel.html [crf]        alles in EINER HTML-Datei
   python3 bundle.py --web ordner [crf]    Web-Fassung: index.html, bilder/, filme/, fonts/ (Filme laden einzeln nach)"""
import sys, re, base64, pathlib, subprocess, os
R = pathlib.Path(__file__).resolve().parent.parent; WEB = sys.argv[1] == '--web'; ARG = sys.argv[2:] if WEB else sys.argv[1:]; ziel = pathlib.Path(ARG[0]); crf = ARG[1] if len(ARG) > 1 else None
URL = 'https://loggel.github.io/static-pages/opus-5-6-selbstportraet/'
import shutil
def lege(quelle, name):
    z = ziel/name; z.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(quelle, z); return name
IDS = [i for i in ['hallo', 'haende', 'faden', 'schatten', 'leer'] if (R/f'project/slides/{i}.html').exists()]
RAUM = dict(hallo='#1B34E0', haende='#F04E37', faden='#0A0F1C', schatten='#F5B90F', leer='#35C481')
b64 = lambda p: base64.b64encode(pathlib.Path(p).read_bytes()).decode()
fonts = ''; fd = R/'fonts'
for fam, f, w in (('Bricolage Grotesque', 'bricolage.woff2', '400 800'), ('PT Mono', 'ptmono.woff2', '400')):
    if (fd/f).exists(): fonts += f"@font-face{{font-family:'{fam}';font-weight:{w};font-display:block;src:url({lege(fd/f, 'fonts/'+f) if WEB else 'data:font/woff2;base64,'+b64(fd/f)}) format('woff2')}}\n"
link = '' if fonts else '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=PT+Mono&display=swap">'
css = (R/'project/deck.css').read_text(); secs, films = [], []
for n, i in enumerate(IDS):
    p = R/f'project/css/{i}.css'; css += '\n'+(p.read_text() if p.exists() else ''); h = (R/f'project/slides/{i}.html').read_text().strip()
    film = R/f'assets/{i}-film.mp4'
    if film.exists() and crf:
        out = R/f'work/{i}-klein.mp4'
        if not out.exists() or out.stat().st_mtime < film.stat().st_mtime: subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', film, '-c:v', 'libx264', '-preset', 'veryslow', '-crf', crf, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], check=True)
        film = out if out.stat().st_size < film.stat().st_size else film
    def bild(m):
        alt = re.search(r'alt="([^"]*)"', m[0])[1]
        v = f'<video class="bild film" muted loop playsinline preload="auto" aria-hidden="true" data-film="{i}"{f' data-src="{lege(film, f"filme/{i}.mp4")}"' if WEB else ''}></video>' if film.exists() else ''
        return f'<img class="bild" src="{lege(R/f"assets/{i}-bild.jpg", f"bilder/{i}.jpg") if WEB else "data:image/jpeg;base64,"+b64(R/f"assets/{i}-bild.jpg")}" alt="{alt}">{v}'
    h = re.sub(r'<img class="bild"[^>]*>', bild, h, count=1); h = re.sub(r'\sdata-transition="\w+"', '', h); h = re.sub(r'<section id="\w+" class="', f'<section id="{i}" data-raum="{RAUM[i]}" aria-roledescription="Slide" class="', h, count=1)
    if WEB and i == 'hallo': h = h.replace('21. Dezember 2026</p>', '21. Dezember 2026<br>Inoffiziell, von Claude selbst gebaut</p>')
    secs.append(h)
    if film.exists() and not WEB: films.append(f'<script type="text/plain" id="film-{i}">{b64(film)}</script>')
    print(i, 'Film' if film.exists() else 'nur Bild', round(film.stat().st_size/1e6, 1) if film.exists() else '')
html = (R/'kit/player.html').read_text()
meta = ''
if WEB:
    B = 'Fünf 3D-Räume, ein Band aus Text: Claude Opus 5.6 stellt sich selbst vor. Inoffizielle Präsentation, komplett per Code gebaut.'
    meta = f'<meta name="description" content="{B}"><meta property="og:title" content="Claude Opus 5.6: Selbstporträt in fünf Räumen"><meta property="og:description" content="{B}"><meta property="og:type" content="website"><meta property="og:url" content="{URL}"><meta property="og:image" content="{URL}og.jpg"><meta name="twitter:card" content="summary_large_image">'
    (ziel/'fonts/LIZENZ.txt').write_text('Bricolage Grotesque und PT Mono stammen von Google Fonts und stehen unter der SIL Open Font License 1.1: https://openfontlicense.org\n')
for k, v in dict(FONTS=fonts, LINK=link+meta, CSS=css, SLIDES='\n'.join(secs), FILME='\n'.join(films), RAUM1=RAUM[IDS[0]]).items(): html = html.replace('/*{'+k+'}*/', v).replace('<!--{'+k+'}-->', v)
aus = ziel/'index.html' if WEB else ziel; aus.parent.mkdir(parents=True, exist_ok=True); aus.write_text(html); print(aus, round(sum(f.stat().st_size for f in (ziel.rglob('*') if WEB else [aus]) if f.is_file())/1e6, 1), 'MB')
