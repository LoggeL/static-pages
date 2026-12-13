import {readFileSync} from 'node:fs'
import {Kernel} from '../src/kernel.js'
import {Simulation} from '../src/simulation.js'
import {V} from '../src/math.js'
const k=new Kernel(readFileSync(new URL('../engine/bruchkern.wasm',import.meta.url)))
const s=new Simulation(k).load(10)
const lots=s.lots.slice().sort((a,b)=>a.z-b.z||a.x-b.x)
const begin=performance.now()
let max=0,steps=[],peak=0
function run(n){
  for(let t=0;t<n;t++){
    const a=performance.now()
    s.step()
    let ms=performance.now()-a
    steps.push(ms)
    max=Math.max(k.api.contacts(),max)
    peak=Math.max(peak,ms)
    if(k.api.errors())throw Error('kernel error '+k.api.errors())
  }
}
function stats(i){
 const n=k.bodies.size,a=s.lots.filter(l=>l.cleared/l.mass>=.7).length
 const len=steps.length
 if(!len)return
 steps.sort((a,b)=>a-b)
 const pcs=[.5,.9,.99].map(p=>+steps[Math.floor(p*len)].toFixed(2))
 console.log(i,'t',+s.time.toFixed(2),'lots',a,'progress',+s.progress.toFixed(1),'bodies',n,'awake',n-k.api.asleep(),'parts',k.parts.length,'maxContact',max,'ms',pcs,peak.toFixed(2),'elapsedMs',(performance.now()-begin).toFixed())
 if(!k.parts.every(p=>!p||Number.isFinite(p.pos.x+p.pos.y+p.pos.z+p.rot.w)))throw Error('invalid pose')
 steps=[];max=peak=0
}
// Nearly simultaneous collapses across the whole map without GPU throttling.
let i=0
try{
for(const l of lots){
  i++
  const y=l.type==='='?2.36:1.55
  const p=V(l.x-13,y,l.z),q=V(l.x+13,y,l.z)
  if(!s.act(4,{point:p,air:true,distance:23},V(-.22,0,-1),1.2,{end:q}))throw Error("action rejected at "+l.code)
  run(+process.env.GAP||17)
  if(i%15===0)stats(i)
  if(i>=(+process.env.LIMIT||250))break
}
stats(i)
for(let j=0;j<5;j++){run(180);stats(i)}
}catch(e){stats(i);throw e}
