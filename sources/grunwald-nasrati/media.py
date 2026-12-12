"""Generate only the public, bounded excerpts. Arguments: source directory of the six *local* recordings and target media directory."""
from pathlib import Path
import json,sys,subprocess,concurrent.futures as cf
base=Path(__file__).resolve().parent
raw=Path(sys.argv[1])
dest=Path(sys.argv[2])
dest.mkdir(exist_ok=True,parents=True)
main=raw/'Fight 17.mp4'
def extract(file,t,out,extra):
    if (dest/out).exists():return
    cmd=['ffmpeg','-nostdin','-hide_banner','-v','error','-y','-ss',str(round(t,4)),'-threads','3','-i',str(file),'-map_metadata','-1','-map_chapters','-1','-sn','-dn']+extra+[str(dest/out)]
    subprocess.run(cmd,check=True)
def still(file,t,out,vf,quality=3):
    extract(file,t,out,['-an','-frames:v','1','-vf',vf,'-q:v',str(quality)])
def clip(file,t,duration,out,filters,crf=24,sound=False):
    aud=['-af','pan=mono|c0=c0,afade=t=in:st=0:d=0.1,afade=t=out:st=19:d=1','-c:a','aac','-b:a','112k'] if sound else ['-an']
    extract(file,t,out,['-t',str(duration),'-c:v','libx264','-preset','medium','-threads','3','-crf',str(crf),'-g','25','-pix_fmt','yuv420p','-vf',filters,'-movflags','+faststart',*aud])
def intro():
    still(main,469.9,'cover.jpg','crop=1312:816:292:66,eq=saturation=0.85:contrast=1.07:brightness=0.01',2)
    still(main,1818.5,'decision.jpg','scale=1280:-2',2)
    clip(main,1802.0,20,'decision.mp4','fps=25,scale=1024:-2',24,True)
def seq(item):
    n,i,s,angle=item
    id=f'{n}{i}'
    t=s['t']
    still(main,t,id+'.jpg','scale=1440:-2:flags=lanczos',2)
    start=t-3.6
    duration=7.6
    clip(main,start,duration,id+'.mp4','fps=50,scale=1152:648:flags=lanczos,hqdn3d=2.5:2:4:3',26)
    if angle:
        aux=raw/angle[0]
        if start-angle[1]<0: raise ValueError(f'negative start {id}')
        clip(aux,start-angle[1],duration,id+'b.mp4','fps=25:start_time=0,scale=704:396,hqdn3d=3:2:5:4,setsar=1',27)
    print(id,t,flush=True)
def pin(s):
    if s.get('a') and s.get('o'):
        still(main,s['t'],'p'+str(int(s['t']))+'.jpg','scale=768:432',4)
def run():
    data=json.loads((base/'fight.js').read_text(encoding='utf-8').split('=',1)[1].strip().removesuffix(';'))
    offsets=[500.99,748.96,999.87,1266.83,1522.99]
    tasks=[]
    for r,offset in zip(data['rounds'],offsets):
        n=r['n']
        for i,s in enumerate(r['scenes'],1):
            tasks.append((n,i,s,(f'tribune-{n}.mp4',offset)))
    with cf.ThreadPoolExecutor(4) as executor:
        a=executor.submit(intro)
        list(executor.map(seq,tasks))
        a.result()
        list(executor.map(pin,data['samples']))
if __name__=='__main__': run()
