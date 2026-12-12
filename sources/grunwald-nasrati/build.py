"""Publish the self-contained fight review without changing other pages or the gallery."""
from pathlib import Path
import json
import shutil

src=Path(__file__).resolve().parent
repo=src.parents[1]
pub=repo/'public'/src.name
docs=repo/'docs'/src.name
data=json.loads((src/'fight.js').read_text(encoding='utf-8').split('=',1)[1].strip().removesuffix(';'))
files={'decision.mp4','decision.jpg','cover.jpg','preview.jpg'}
assert [r['n'] for r in data['rounds']]==[1,2,3,4,5]
for r in data['rounds']:
    assert len(r['scores'])==len(r['reasons'])==4 and len(r['scenes'])==6
    for ix,s in enumerate(r['scenes'],1):
        assert s['id']==10*r['n']+ix and r['start']<s['t']<r['end']
        assert 0<s['x']<1 and 0<s['y']<1
        files.update(str(s['id'])+suffix for suffix in ('.jpg','.mp4','b.mp4'))
for sample in data['samples']:
    if sample['a'] and sample['o']:
        files.add('p'+str(sample['t'])+'.jpg')
missing=files-{p.name for p in (pub/'media').iterdir() if p.stat().st_size>0}
assert not missing, missing
for f in ['index.html','app.js','style.css','fight.js','decision.vtt','mark.svg']:
    shutil.copyfile(src/f,pub/f)
shutil.copytree(pub,docs,dirs_exist_ok=True)
print(len(files),'media files validated, HTML, scripts and assets ready in',src.name)
