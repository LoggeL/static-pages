import {CAPACITY} from './kernel.js'
import {clamp} from './math.js'

// Archive depth to the nearest millimetre. Horizontal velocity and aeration
// need only 8 bits per component for playback. The live solver stays in f32.
function snapshot(water){
  const n=water.width*water.height,layout=new ArrayBuffer(5*n)
  const depth=new Uint16Array(layout,0,n),current=new Int8Array(layout,2*n,2*n),foam=new Uint8Array(layout,4*n)
  const cells=water.cells
  for(let i=0;i<n;i++){
    const h=cells[4*i],m=1/Math.max(.003,h)
    depth[i]=Math.round(1000*clamp(h,0,65))
    current[2*i]=Math.round(clamp(8*cells[4*i+1]*m,-127,127))
    current[2*i+1]=Math.round(clamp(8*cells[4*i+2]*m,-127,127))
    foam[i]=clamp(cells[4*i+3]*m)*255
  }
  if(!water.jets)return {depth,current,foam,bytes:layout.byteLength}
  const jets=water.jets.slice(),report=water.report.slice()
  return {depth,current,foam,jets,report,bytes:layout.byteLength+jets.byteLength+report.byteLength}
}
function waterFrame(w,a,b,t){
  const u=1-t
  for(let i=0;i<a.depth.length;i++){
    const h=(a.depth[i]*u+b.depth[i]*t)*.001
    w.cells[i*4]=h
    w.cells[i*4+1]=(a.current[i*2]*u+b.current[i*2]*t)*h*.125
    w.cells[i*4+2]=(a.current[i*2+1]*u+b.current[i*2+1]*t)*h*.125
    w.cells[i*4+3]=(a.foam[i]*u+b.foam[i]*t)*h/255
  }
  if(!w.jets)return
  for(let i=0;i<w.jets.length;i+=4){
    // Avoid stretching a new jet from the bed when reusing an empty slot.
    const blend=w.casting?t:a.jets[i+2]*b.jets[i+2]>0?t:Math.round(t)
    for(let k=i;k<i+4;k++)w.jets[k]=a.jets[k]*(1-blend)+b.jets[k]*blend
  }
  w.report.set(t<.5?a.report:b.report)
}

// Only encode rows with a visible crest or foam. A quiet canal costs no
// space in the tape even during a long session elsewhere in the district.
function ripples(c){
  if(!c||c.last<c.first)return null
  let first=c.first*c.w*2,end=(c.last+1)*c.w*2
  while(first<end&&Math.abs(c.data[first])<.003&&c.data[first+1]<.002)first+=2
  while(end>first&&Math.abs(c.data[end-2])<.003&&c.data[end-1]<.002)end-=2
  if(first>=end)return null
  const samples=new Uint8ClampedArray(end-first)
  for(let i=first,j=0;i<end;i+=2,j+=2){
    samples[j]=c.data[i]*116+105
    samples[j+1]=c.data[i+1]*255
  }
  return {first,end,samples}
}
function playCanal(c,a,b,f){
  if(!a&&!b&&!c.wet)return
  c.wet=!!(a||b)
  c.data.fill(0)
  c.revision++
  for(const sample of [a,b])if(sample){
    const t=sample===a?1-f:f
    for(let i=sample.first,j=0;i<sample.end;i+=2,j+=2){
      c.data[i]+=(sample.samples[j]-105)*t/116
      c.data[i+1]+=sample.samples[j+1]*t/255
    }
  }
}

// A strand of water remains airborne for up to 2.3 s. Its launch samples
// are immutable and can be shared between successive frames on the tape.
function towerFrame(t){
  if(!t.exposed)return null
  const {x,z,level,width,height,stamp,wet}=t
  const patch=wet>.0001?snapshot(t):null
  const history=t.history.slice()
  const bytes=(patch?.bytes||0)+(history[0]?.byteLength||0)+8*history.length
  return {x,z,level,width,height,stamp,wet,patch,history,bytes,exposed:true}
}
function playTower(out,a,b,t){
  const f=t<1?a:b
  if(!f)return null
  if(!out)out={cells:new Float32Array(f.width*f.height*4)}
  const w=f.patch
  if(w)waterFrame(out,w,b?.patch||w,t)
  Object.assign(out,f,{level:f.level+((b?.level??f.level)-f.level)*t})
  return out
}

// Bounded, seekable tape. Every frame is independently decodable, with
// periodic city keyframes to amortize thousands of stationary fragments.
export class Replay {
  constructor(){
    this.buffer=new Float32Array(CAPACITY*8)
    this.other=new Float32Array(CAPACITY*8)
    this.ids=new Uint16Array(CAPACITY)
    this.window=11.5
    this.clear()
  }
  clear(){
    this.frames=[]
    this.bytes=0
    this.base=null
    this.water=null;this.canal=null;this.tanks=[]
    this.last=-10;this.cursor=0
    this.active=false;this.running=false
    this.speed=.5
  }
  record(sim,renderer,force=false){
    const t=sim.time
    if(!force&&t-this.last<1/30-.0001)return
    if(t-this.last>1.5)this.clear()
    this.window=sim.site.voyage?26:sim.site.domino?22:sim.site.casting||sim.site.rail?17:11.5
    const data=renderer.sync(sim.k.parts)
    if(!this.base){
      const w=sim.water||sim.cast
      if(sim.canal)this.canal={w:sim.canal.w,h:sim.canal.h,data:new Float32Array(sim.canal.data.length),revision:0,wet:false}
      if(w)this.water={...w,cells:w.cells.slice(),jets:w.jets.slice(),report:w.report.slice()}
    }
    if(!this.base||sim.site.city&&t-this.baseTime>=1.2){
      this.base=data.slice()
      this.baseTime=t
      this.bytes+=this.base.byteLength
    }
    const ids=this.ids,base=this.base,count=sim.k.parts.length
    let used=0
    for(let i=1;i<count;i++){
      const k=i*8,state=data[k+3]
      if(state!==base[k+3]||state===0&&(
        data[k]!==base[k]||data[k+1]!==base[k+1]||data[k+2]!==base[k+2]||
        data[k+4]!==base[k+4]||data[k+5]!==base[k+5]||data[k+6]!==base[k+6]||data[k+7]!==base[k+7]
      ))ids[used++]=i
    }
    const pose=new Float32Array(used*8)
    for(let i=0;i<used;i++){
      const idx=ids[i]*8
      for(let j=0;j<8;j++)pose[i*8+j]=data[idx+j]
    }
    const water=sim.water||sim.cast?snapshot(sim.water||sim.cast):null
    const canal=ripples(sim.canal)
    const tanks=sim.tanks?.some(t=>t.exposed)?sim.tanks.map(towerFrame):null
    const bytes=(tanks?.reduce((n,t)=>n+(t?.bytes||0),0)||0)+pose.byteLength+used*2+(water?.bytes||0)+(canal?.samples.byteLength||0)
    this.frames.push({t,base,count,ids:ids.slice(0,used),pose,water,canal,tanks,bytes,actions:sim.actions})
    this.last=t
    this.bytes+=bytes
    while(this.frames.length>2&&(t-this.frames[0].t>this.window||this.bytes>32*1024*1024)){
      const old=this.frames.shift()
      this.bytes-=old.bytes
      if(old.base!==this.frames[0].base)this.bytes-=old.base.byteLength
    }
  }
  get duration(){return this.frames.length>1?this.last-this.frames[0].t:0}
  get start(){return this.frames[0]?.t||0}
  get ready(){return this.duration>.26}
  open(lastAction){
    if(!this.ready)return false
    this.active=true;this.running=true
    this.cursor=Math.max(this.start,Math.min(lastAction-.17,this.last-.62))
    return true
  }
  update(dt){
    if(this.running){
      this.cursor+=dt*this.speed
      if(this.cursor>=this.last){this.cursor=this.last;this.running=false}
    }
    return this.sample(this.cursor)
  }
  unpack(frame,out){
    out.set(frame.base)
    for(let i=0;i<frame.ids.length;i++){
      const o=frame.ids[i]*8
      for(let j=0;j<8;j++)out[o+j]=frame.pose[i*8+j]
    }
  }
  sample(t){
    const frames=this.frames
    let i=frames.length-2
    while(i>0&&frames[i].t>t)i--
    const a=frames[i],b=frames[i+1]
    const f=clamp((t-a.t)/Math.max(.00001,b.t-a.t))
    if(this.water)waterFrame(this.water,a.water,b.water,f)
    if(this.canal)playCanal(this.canal,a.canal,b.canal,f)
    if(a.tanks||f===1&&b.tanks){
      for(let j=0;j<(a.tanks||b.tanks).length;j++)this.tanks[j]=playTower(this.tanks[j],a.tanks?.[j],b.tanks?.[j],f)
    }else this.tanks.length=0
    const o=this.buffer,q=this.other
    this.unpack(f<1?a:b,o)
    if(f>0&&f<1){
      this.unpack(b,q)
      // Either frame may be the first after a keyframe boundary. Looking
      // only at one delta list would drop a full frame of interpolation.
      const end=8*Math.min(a.count,b.count)
      for(let k=8;k<end;k+=8){
        if(o[k+3]!==0||q[k+3]!==0)continue
        // Discontinuous jump from a recycled tool slot.
        const dx=q[k]-o[k],dy=q[k+1]-o[k+1],dz=q[k+2]-o[k+2]
        if(dx*dx+dy*dy+dz*dz>20)continue
        for(let j=k;j<k+3;j++)o[j]+=(q[j]-o[j])*f
        const dot=o[k+4]*q[k+4]+o[k+5]*q[k+5]+o[k+6]*q[k+6]+o[k+7]*q[k+7]
        let norm=0
        for(let j=k+4;j<=k+7;j++){
          o[j]=o[j]*(1-f)+q[j]*(dot<0?-f:f)
          norm+=o[j]*o[j]
        }
        norm=Math.sqrt(norm)||1
        for(let j=k+4;j<=k+7;j++)o[j]/=norm
      }
    }
    this.sampleStats=f<1?a:b
    return o
  }
}
