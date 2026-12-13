import {readFileSync} from 'node:fs'
import {Kernel} from '../src/kernel.js'
import {Simulation,H} from '../src/simulation.js'
import {Camera} from '../src/camera.js'
import {V} from '../src/math.js'
import {blocks} from '../src/district.js'
import {sites} from '../src/sites.js'
import {Contract,chapters} from '../src/campaign.js'

// Reachability probes. All operations use the same camera rays, legal tools,
// move budget and step interval as the browser. There is no state injection.
globalThis.innerWidth=1440;globalThis.innerHeight=900
const binary=readFileSync(new URL('../engine/bruchkern.wasm',import.meta.url))
const kernel=new Kernel(binary)
const sim=new Simulation(kernel)
const front=(x,y,t=1,wait=0,z=0)=>({x,y,z,t,wait})
const back=(x,y,t=1,wait=0,z=0)=>({...front(x,y,t,wait,z),yaw:Math.PI})
const cut=(x,y,width=22,wait=0,z=0)=>({...front(x+width/2,y,4,wait,z),width})
// Aim at a visible facade. Up to five simultaneous moves, then let
// the world run between groups, just like the plan editor.
const cityMore='H10 H9 H11 H8 I11 G8 G10 E13 F10 E11 F11 G6 G7 G12 J6 M8 H16 N12 E15 G18 E19 G17 I16 I17'.split(' ').map((code,i)=>{
  const {x,z}=blocks().find(l=>l.code===code)
  return {...front(x,1.52,1,(i&&i%5===0)?1.05:0,z),dist:26}
})
const cityPath=cityMore.slice(0,8).map(move=>({...move,power:1}))
const gate=[front(-2.51,9.96),front(2.51,9.96)]
const upper=x=>({...front(x,2.4,1,0,-21.8),pitch:.31,dist:67})
const flood=[upper(0),upper(-12),upper(12),front(0,1.8,1,6,21.8),front(-12,1.8,1,0,21.8),front(12,1.8,1,0,21.8)]
const plumes=[[-13.7,25.26],[0,28.295],[13.7,22.455]].map(([x,y])=>front(x,y,0,0,-16))
const jobs={
  kesselhaus:[
    [cut(-8.1,1.5,17),front(-4,.85),front(5,1.8),back(1,1)],
    [front(-4.2,1.46,0),front(4.14,1.46,0),back(-4,1.46,0),back(4,1.46,0),front(0,2.5,0)]
  ],
  kuehlturm:[
    [front(1.42,4.26),{...front(3.21,6.8),yaw:2.1},{...front(4.13,6.8),yaw:-2.1}],
    [cut(-8,1.14,18),cut(-8,2.35,18)]
  ],
  viadukt:[[cut(-10,1.17,20),front(2,7.58)],[cut(-14,1.42,22),cut(6,1.42,10)]],
  kontor:[
    [front(0,2),front(-3,4),front(4,5),back(0,4)],
    [cut(-7,1.36,15),front(2,3.57,3)]
  ],
  silowerk:[
    [cut(-9,2,20),front(-5.4,3.8),front(5.4,3.7),front(0,2)],
    [cut(-10,1.16,21),cut(-10,2.34,21)]
  ],
  staudamm:[
    [front(0,1.37),front(-4.3,1.37)],
    [front(-6,.48),front(-2,.51)]
  ],
  zwillinge:[
    [front(0,10.36),front(-2,10.31)],
    [cut(-11,1.31,22),cut(-11,2.34,22),front(5,1.8,0),front(-5,1.84,0)]
  ],
  kran:[[front(4.44,11.44,4)],[front(-3.52,1.4),front(-3.5,4)]],
  parkhaus:[
    [cut(-10,1.5,20),front(0,5),front(-4.1,2),front(4.1,2)],
    [front(0,1.6,0),front(-4.1,1.6,0),front(4.1,1.6,0),back(-7.8,1.6,0),back(7.8,1.6,0)]
  ],
  speicher:[
    [cut(-9,1,18),cut(-9,5.8,18),front(0,6)],
    [cut(-9,.45,18),cut(-9,2.1,18),cut(-9,4.5,18)]
  ],
  nordstadt:[cityPath,cityMore],
  schuettwerk:[gate,gate],
  steinbruch:[plumes,plumes],
  westhafen:[[{...front(-210.6,4.0,1,0,-177.77),dist:26,power:1}],[{...cut(-216.5,4.0,14.4,0,-177.77),dist:26}]],
  hochbahn:[[front(-36,11.14),front(-27,9.2)],[front(69,2),front(-51,11.02,1,4)]],
  giesserei:[
    [front(-4.8,7.21,0),front(4.8,7.21,0)],
    [front(-4.8,7.21,0),front(4.8,7.21,0,1.25),front(-4.8,7.21,0,1.25),front(4.8,7.21,0,1.25)]
  ],
  fallwerk:[[{...front(0,2.4,0,0,10.1),pitch:.82,power:1}],[{...front(-1.54,2.4,0,0,8.51),pitch:1.12,power:.9}]],
  kaskade:[flood,[...flood,front(23,1.42,1,0,21.8),front(-23,1.6,1,0,21.8)]]
}

export function play(site,mode,ops,options={}){
  const job=chapters[mode].find(j=>j.site===site)
  if(!ops)ops=jobs[sites[site].id][mode]
  const cam=new Camera(),s=sim.load(site),c=new Contract(job,s)
  cam.home(s.site,true)
  const trace=[]
  let ticks=0,max=0
  function step(seconds){
    for(let i=0;i<Math.round(seconds/H)&&c.phase!=='won'&&c.phase!=='lost';i++){
      s.step()
      if(++ticks%3===0)c.update()
      if(s.k.api.errors())throw Error('physics capacity '+s.k.api.errors())
      max=Math.max(max,c.value)
    }
  }
  for(const a of ops){
    const {x,y,z,t,wait=0,dist=s.site.distance,yaw=0,pitch=0,width,power=1.2}=a
    step(wait)
    if(!c.allowed)break
    if(!job.tools.includes(t))throw Error('locked tool')
    cam.focus(V(x,y,z),dist,pitch)
    cam.yaw=cam.yawTarget=yaw
    cam.update(1.5,s.time)
    const startX=width?720-width*.5*900/(2*cam.frame.t*dist):720,sy=450
    if(startX<0)throw Error('stroke outside viewport')
    const h=cam.hit(s.k,startX,sy,t)
    if(!h)continue
    let end=width?cam.plane(1440-startX,sy,-h.dir.dot(cam.frame.back)*h.distance):null
    if(options.log)trace.push([t,h.part?.role||'Luft',...h.point.toArray().map(n=>n.toFixed(1))].join(' '))
    if(s.act(t,h,h.dir,power,{right:cam.frame.right.clone(),end})){c.start();c.update()}
  }
  step(options.duration||job.duration||10)
  const floats=s.water?[s.water.middle,s.water.escaped].map(v=>v.toFixed(2)).join('/'):''
  if(process.env.LOTS&&s.site.city)console.error(s.lots.filter(l=>l.removed/l.mass>.04).map(l=>l.code+l.type+':'+Math.round(l.cleared/l.mass*100)).join(' '))
  return {site:s.site.id,mode,phase:c.phase,stars:c.stars,actions:s.actions,value:c.value,max,target:job.goal.goal,t:+s.time.toFixed(2),progress:+s.progress.toFixed(1),err:s.k.api.errors(),trace:trace.join(' / '),reason:c.reason||floats}
}
if(import.meta.main){
  let fail=0
  for(const id of (process.argv[2]||sites.map(s=>s.id).join(',')).split(',')){
    const index=sites.findIndex(s=>s.id===id)
    for(const mode of (process.argv[3]||'0,1').split(',').map(Number)){
      const data=play(index,mode,null,{log:!!process.env.TRACE})
      console.log(JSON.stringify(data))
      if(data.phase!=='won'||data.stars!==3)fail++
    }
  }
  process.exitCode=Number(fail>0)
}
