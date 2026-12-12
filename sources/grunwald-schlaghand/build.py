"""Baut die Direktseite, spiegelt nur den eigenen Ordner nach docs und kann ein autarkes HTML erzeugen."""
from pathlib import Path
import base64, json, re, shutil, argparse, mimetypes, html
HOME=Path(__file__).resolve().parent
SLUG='grunwald-schlaghand'
JS=['marken.js','ansatz.js','studie.js','labor.js','modell.js','trainer.js','tempo.js','training.js','analyse.js']
def data(p):
 mime=mimetypes.guess_type(p.name)[0]
 if p.suffix=='.woff2':mime='font/woff2'
 return 'data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode('ascii')
def build(folder,offline):
 folder.mkdir(exist_ok=True,parents=True)
 t=(HOME/'index.html').read_text()
 icons=set(re.findall(r'id="i-([a-z]+)"',t))
 def icon(m):
  name=m[1];assert name in icons
  return '<svg class="icon" aria-hidden="true"><use href="#i-'+name+'"/></svg>'
 t=re.sub(r'\{\{([a-z]+)\}\}',icon,t)
 assert '{{' not in t
 files=['mark.svg','ansicht.css',*JS]
 for f in files:shutil.copy2(HOME/f,folder/f)
 public=t
 for file in ['ansicht.css',*JS,'media/paar1.jpg','media/training.jpg']:
  public=public.replace(f'"{file}"',f'"{file}?v=ansatz3"')
 (folder/'index.html').write_text(public)
 need=['training.mp4','training.jpg','serie-jab.jpg','serie-wind.jpg','serie-drive.jpg','serie-hold.jpg','serie-back.jpg']+['vergleich-%d.mp4'%n for n in range(1,5)]+['paar%d.jpg'%n for n in range(1,5)]+['f%d.jpg'%n for n in (327,1077,750,1381,819,885,483,1203,468,1188,1267,413,341)]
 need += ['bahn-%d.jpg'%n for n in [480,481,482,1202,1203,1204]]
 need += ['start-1.jpg','start-2.jpg','fenster.jpg','serie-punkte.jpg','bezug.jpg']+['f%d.jpg'%n for n in (474,1194,547,651)]
 for f in need:assert (folder/'media'/f).stat().st_size>500,f
 if offline:
  covers={n:data(folder/'media'/n) for n in need}
  t=re.sub(r'^<meta property="og:[^\n]+\n','',t,flags=re.M)
  t=t.replace('"mark.svg"','"'+data(folder/'mark.svg')+'"')
  for name in ['paar1.jpg','training.jpg']:t=t.replace('"media/'+name+'"','"'+covers[name]+'"')
  style=(folder/'ansicht.css').read_text()
  for name in ['barlow','inter']:
   path='fonts/'+name+'.woff2';style=style.replace('url('+path+')','url('+data(folder/path)+')')
  t=t.replace('<link rel="stylesheet" href="ansicht.css">','<style>'+style+'</style>')
  t=t.replace('<script src="marken.js"></script>', '<script>const PACK='+json.dumps(covers,separators=(',',':'))+';</script>\n<script src="marken.js"></script>')
  for f in JS:
   content=(folder/f).read_text().replace('</script>','<\\/script>')
   t=t.replace('<script src="'+f+'"></script>','<script>\n'+content+'\n</script>\n')
  t=re.sub(r'<noscript>.*?</noscript>','<noscript>Bitte JavaScript aktivieren.</noscript>',t)
  licenses='\n'.join(f.read_text() for f in sorted((folder/'fonts').glob('OFL-*.txt')))
  t=t.replace('</body>','<template id="font-licenses"><pre>'+html.escape(licenses)+'</pre></template></body>')
  assert not re.search(r'(?:src|poster)="(?:media|fonts)/',t)
  offline.write_text(t)
  print(offline.name,offline.stat().st_size)
if __name__=='__main__':
 a=argparse.ArgumentParser()
 a.add_argument('--site',type=Path);a.add_argument('--offline',type=Path)
 opts=a.parse_args()
 out=opts.site if opts.site else HOME.parent.parent/'public'/SLUG
 build(out,opts.offline)
 if not opts.site:shutil.copytree(out,HOME.parent.parent/'docs'/SLUG,dirs_exist_ok=True)
 print(out)
