"""Erstellt die stumme Trainingsaufnahme und vier synchronisierte A/B-Filme."""
from pathlib import Path
import subprocess as sp
from concurrent.futures import ThreadPoolExecutor
import sys
pairs=[(468,1188,-18,45),(407,1257,-26,37),(333,1082,-30,33),(555,661,-40,35)]
def create(src,folder):
 folder.mkdir(exist_ok=True,parents=True)
 def job(i):
  name='training' if not i else 'vergleich-%d'%i
  print('Start',name,flush=True)
  dest=folder/(name+'.mp4')
  path=dest.with_suffix('.tmp.mp4')
  c=['ffmpeg','-hide_banner','-v','error','-xerror','-nostdin','-y','-threads','3','-i',str(src),'-filter_complex_threads','2']
  if i:
   a,b,lo,hi=pairs[i-1]
   f=f'[0:v]split=2[a][b];[a]trim=start_frame={a+lo}:end_frame={a+hi+1},settb=1/30,setpts=N[av];[b]trim=start_frame={b+lo}:end_frame={b+hi+1},settb=1/30,setpts=N[bv];[av][bv]hstack=inputs=2:shortest=1[out]'
   c+=['-filter_complex',f,'-map','[out]','-fps_mode','passthrough','-enc_time_base','1:30','-frames:v',str(hi-lo+1)]
  else:
   c+=['-map','0:v:0','-frames:v','1458','-fps_mode','passthrough','-enc_time_base','demux']
  c+=['-an','-sn','-dn','-map_metadata','-1','-map_chapters','-1','-c:v','libx264','-preset','slow','-crf','16' if i else '17.3','-profile:v','high','-pix_fmt','yuv420p','-bf','0' if i else '2','-g','7' if i else '20','-keyint_min','1','-threads','4','-video_track_timescale','90000','-movflags','+faststart','-color_range','tv','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',str(path)]
  sp.run(c,check=True)
  path.replace(dest)
  print('Done',name,dest.stat().st_size,flush=True)
 with ThreadPoolExecutor(4) as pool:list(pool.map(job,[0,1,2,3,4]))
if __name__=='__main__':create(Path(sys.argv[1]),Path(sys.argv[2]))
