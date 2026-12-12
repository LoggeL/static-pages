"""Generate an offline-readable, standalone gallery page and optional typeset print HTML."""
from pathlib import Path
import base64, sys, re, subprocess, shutil
from jinja2 import Environment, FileSystemLoader, select_autoescape, StrictUndefined
from match import *
from ratings import ratings_for, rubric

root = Path(__file__).resolve().parent
pub = root.parents[1] / 'public' / root.name
pub.mkdir(parents=True, exist_ok=True)
env = Environment(undefined=StrictUndefined,loader=FileSystemLoader(root), autoescape=select_autoescape(['html']), trim_blocks=True, lstrip_blocks=True)

def stamp(t):
    m,s = divmod(int(t),60)
    return (f'{m//60}:{m%60:02d}:{s:02d}' if m>=60 else f'{m:02d}:{s:02d}')

def minute(t):
    n = 1+int(max(t-85.1,0)//60) if t<3700 else 46+int(max(t-3767.4,0)//60)
    base = 45 if t < 3700 else 90
    return str(n) if n<=base else f'{base}+{n-base}'

def inline(file,mime):
    return 'data:'+mime+';base64,'+base64.b64encode((root/file).read_bytes()).decode('ascii')

def img(sec):
    return inline(f'stills/{sec}.webp','image/webp')

def font(name):
    return inline(f'fonts/{name}.woff2','font/woff2')

events=[]
for row in (root/'scenes.txt').read_text().splitlines():
    if not row.strip() or row.startswith('#'): continue
    segment, team, kind, title, caption = row.split('|')
    start, key, end = map(int,segment.split())
    assert start<=key<end<=6849 and team in clubs and kind in kinds, row
    events.append(dict(id=key, minute=official.get(key,minute(key)), clock=stamp(key), start=start, end=end,
                       team=team,kind=kind,title=title,text=caption,half=1 if key<3700 else 2))
byid = {e['id']:e for e in events}
assert len(byid)==len(events) and list(byid)==sorted(byid)
assert [e['id'] for e in events if e['kind']=='Tor']==[1413,1475,1724]
for ls in (goals,stories,tactics,players):
    for item in ls:
        assert set(item['refs']) <= set(byid), item
ratings, byshirt = ratings_for(lineups, subs, byid)
for player in players:
    entry = byshirt[player['team'], player['nr']]
    assert entry['name'].endswith(player['name'].split()[-1])
    player['mark'] = entry['mark']
standout = byshirt['O', 20]
assert standout['grade'] == min(row['grade'] for row in byshirt.values() if row['grade'] is not None)
context = dict(styles=(root/'style.css').read_text(), js=(root/'player.js').read_text(), img=img, font=font,
               ratings=ratings, rubric=rubric, standout=standout,
               events=events, byid=byid, stamp=stamp, kinds=kinds, clubs=clubs, video=video, link=link,
               lineups=lineups,subs=subs, goals=goals, stories=stories, tactics=tactics, players=players,
               caption=caption_text, sources=sources, intro=intro,coaching=coaching,
               credits=[(root/'fonts'/f'OFL-{name}.txt').read_text() for name in ['Barlow','Inter']])
page=env.get_template('report.html').render(**context)
assert all(int(x) in byid for x in re.findall(r'data-event="(\d+)"',page))
(pub/'index.html').write_text(page)
if len(sys.argv)>1:
    # Chromium embeds JPEG streams directly. For WebP it expands the image to raw pixels.
    def print_image(sec):
        if not shutil.which('ffmpeg'):
            return img(sec)
        data = subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(root/f'stills/{sec}.webp'),
             '-frames:v','1','-c:v','mjpeg','-q:v','3','-threads','1','-f','image2pipe','-'])
        return 'data:image/jpeg;base64,' + base64.b64encode(data).decode('ascii')
    printable = env.get_template('print.html').render(**dict(context,img=print_image))
    Path(sys.argv[1]).write_text(printable)
print(len(events), 'scenes,', len(page.encode()), 'bytes', pub)
