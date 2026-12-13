import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Kernel,CAPACITY} from '../src/kernel.js'
import {V} from '../src/math.js'
import {Simulation,H} from '../src/simulation.js'
import {sites} from '../src/sites.js'
import {Contract,getJob,pathFor,route,score,chapters,findSite} from '../src/campaign.js'
import {Replay} from '../src/replay.js'
import {Camera} from '../src/camera.js'
import {Renderer} from '../src/render.js'
import {blocks,cols,rows,lotCount} from '../src/district.js'

const k=new Kernel(readFileSync(new URL('../engine/bruchkern.wasm',import.meta.url)))
const s=new Simulation(k)
const load=id=>s.load(findSite(id))
const forward=V(0,0,-1)
function use(p,tool=0,power=1){
  assert.ok(p)
  assert.ok(s.act(tool,{part:p,point:p.pos,distance:36},forward,power))
}
function run(n,check){
  for(let i=0;i<n;i++){
    s.step()
    if(check)check(i)
    assert.equal(k.api.errors(),0)
  }
}
function budget(w,epsilon=.009){
  const [whole,up,other,flight,drained]=w.report
  const error=Math.abs(whole-up-other-flight-drained)
  assert.ok(error<epsilon,'Wasserbilanz um '+error+' m³ verschoben')
}
function renderer(){
  const pose=new Float32Array(CAPACITY*8)
  for(let i=0;i<pose.length;i+=8)pose[i+3]=-1
  return {pose,poseRows:1,site:{},sync:Renderer.prototype.sync}
}

test('Jede Baustelle hat zwei Aufträge, eine freie Ansicht und eindeutige Direktlinks',()=>{
  const keys=new Set()
  assert.equal(new Set(sites.map(s=>s.id)).size,sites.length)
  for(let mode=0;mode<3;mode++)for(let i=0;i<sites.length;i++){
    const path=pathFor(mode,i)
    assert.deepEqual(route(path),[mode,i])
    assert.ok(!keys.has(path))
    keys.add(path)
    const job=getJob(mode,i)
    assert.ok(job.tools.length>0&&job.tools.every(n=>n>=0&&n<5))
    if(mode===2){assert.equal(job.limit,Infinity);continue}
    assert.equal(score(job,job.par),3)
    assert.equal(score(job,job.limit),1)
    assert.equal(score(job,job.limit+1),0)
  }
  for(const jobs of chapters)assert.equal(jobs.length,sites.length)
  assert.deepEqual(route('#unbekannt'),[0,0])
})

test('Geschlossene Staumauern halten ihren Pegel ohne versteckte Entleerung',()=>{
  for(const id of ['staudamm','kaskade','steinbruch']){
    const w=load(id).water
    for(let i=0;i<120;i++)k.api.waterStep(H)
    budget(w)
    assert.equal(w.report[5],0)
    assert.equal(w.report[10],0)
    assert.equal(w.report[2]+w.report[3]+w.report[4],0)
    assert.ok(w.cells.every(Number.isFinite))
  }
})

test('Eine Öffnung speist zuerst den Wasserstrahl, danach das untere Becken',()=>{
  const w=load('staudamm').water
  const wall=s.parts.filter(p=>p.role==='wall'&&p.pos.y>4&&p.pos.y<6)
  const p=wall[Math.floor(wall.length/2)]
  s.release(p);k.retire(p)
  k.api.waterStep(H)
  assert.ok(w.report[3]>0)
  assert.equal(w.report[2],0)
  for(let i=0;i<240;i++){k.api.waterStep(H);budget(w)}
  assert.ok(w.report[2]>0)
  assert.ok(w.report[1]<w.report[0])
})

test('Die untere Staumauer hält den Abfluss aus dem Zwischenbecken zurück',()=>{
  const w=load('kaskade').water
  for(const p of s.parts)if(p.wall==='upper'&&p.role==='wall'&&Math.abs(p.pos.x)<3.1&&p.pos.y<5){
    s.release(p);k.retire(p)
  }
  for(let i=0;i<380;i++){k.api.waterStep(H);budget(w,.06)}
  assert.ok(w.report[8]>100)
  assert.equal(w.report[9]+w.report[4],0)
  assert.equal(w.report[10],0)
})

test('Eintauchen und Überlauf hängen von Volumen und Abstand der Auslösungen ab',()=>{
  function trial(wait){
    const w=load('steinbruch').water
    const latches=s.parts.filter(p=>p.trip)
    assert.equal(latches.length,3)
    let splash=0
    for(const latch of latches){
      use(latch)
      if(wait)run(wait,()=>budget(w,.001))
    }
    run(423,i=>{
      if(!wait&&i<80){
        assert.equal(w.report[13],0)
        assert.equal(w.report[5],0)
      }
      splash+=w.report[15]
      budget(w,.001)
    })
    if(!wait)assert.ok(splash>0)
    assert.ok(w.report[13]>750)
    assert.ok(w.report[0]>w.report[1])
    assert.ok(w.cells.every(Number.isFinite))
    return w.report[14]
  }
  const simultaneous=trial(0)
  assert.ok(simultaneous>=280)
  assert.ok(trial(99)<simultaneous)
})

test('Gussmenge bleibt in Kesseln, Strahl, Rinnen und erstarrten Formen erhalten',()=>{
  const f=load('giesserei').cast
  const valve=s.parts.find(p=>p.drive===-1)
  use(valve)
  let stream=0,hot=0
  run(1660,i=>{
    if(i===225)use(valve)
    stream=Math.max(stream,f.inFlight)
    hot=Math.max(hot,f.report[5])
    const amount=f.remaining+f.inFlight+f.report[0]
    assert.ok(Math.abs(amount-f.capacity)<.001,'Metallvolumen '+amount+' statt '+f.capacity)
  })
  assert.ok(stream>1&&f.report[1]>2)
  assert.equal(f.report[2],0)
  assert.ok(f.report[4]>0&&f.report[5]<hot)
  assert.ok(f.ladles[0].angle===0&&f.inFlight===0)
})

test('Eine überfüllte Form beendet die Meisterprüfung, auch wenn genug Volumen vorliegt',()=>{
  load('giesserei')
  const job=chapters[1].find(j=>j.site===s.index),c=new Contract(job,s)
  for(const side of [-1,1])use(s.parts.find(p=>p.drive===side))
  c.start()
  run(900,i=>{if(i%3===0)c.update()})
  assert.equal(c.phase,'lost')
  assert.equal(c.reason,'Eine Form ist zu voll')
  assert.equal(c.stars,0)
  assert.equal(c.allowed,false)
})

test('Ein bloß gelöster Stadtblock zählt erst nach einem tatsächlichen Sturz',()=>{
  load('nordstadt')
  assert.equal(blocks().length,cols*rows)
  assert.equal(lotCount,247)
  assert.equal(new Set(s.lots.map(l=>l.code)).size,lotCount)
  assert.equal(s.lots.filter(l=>l.type==='=').length,4)
  assert.equal(s.rotors.length,8)
  const lot=s.lots.find(l=>l.code==='H10')
  const ps=s.parts.filter(p=>p.lot===lot&&!p.free)
  for(const p of ps)s.release(p)
  s.scoreLots()
  assert.ok(lot.removed>.99*lot.mass)
  assert.equal(lot.cleared,0)
  for(const p of ps)p.pos.y=.12
  s.scoreLots();s.scoreLots()
  assert.ok(lot.cleared>.88*lot.mass&&lot.cleared<=lot.mass*1.00001)
  assert.ok(s.lots.every(l=>l.mass>0&&l.cleared<=l.mass*1.00001))
})

test('Im freien Spiel werden abgelaufene Gewichte ohne neue Geometrie wiederverwendet',()=>{
  load('kesselhaus')
  const start=k.parts.length
  for(let i=0;i<520;i++){
    const t=i%3?0:2
    assert.ok(s.act(t,{point:V(12,5,8),distance:15},forward,1))
    assert.ok(s.objects.length<=6)
    assert.equal(s.objects.at(-1).hitCount,0)
    assert.ok(!s.objects.at(-1).gone)
    assert.ok(s.objects.at(-1).body)
  }
  assert.ok(k.parts.length-start<=8)
  assert.equal(k.bodies.size,6)
  assert.equal(k.api.errors(),0)
})

test('Der Stadtfilm speichert die letzten 11 Sekunden auch bei 7.000 ruhenden Teilen',()=>{
  const r=new Replay(),rendererStub=renderer()
  const data=rendererStub.pose,sync=()=>data
  const scene={time:0,k:{parts:{length:12600}},site:{city:true},actions:1}
  for(let i=1;i<12600;i++){data[i*8+3]=i<7000?0:1;data[i*8+7]=1}
  for(let i=0;i<450;i++){
    scene.time=i/30
    data[8]=i*.015
    if(i===253)data[100*8+3]=-1
    r.record(scene,{sync})
  }
  assert.ok(r.duration>11.4&&r.duration<=11.51)
  assert.ok(r.bytes<=32*1024*1024)
  // Exact keyframe transitions and fractional sampling in both directions.
  for(const frame of [...r.frames].reverse()){
    const t=frame.t-.012
    if(t<r.start)continue
    const a=r.sample(t)
    assert.ok(Math.abs(a[8]-t*.45)<.00001)
    assert.equal(a[803],t<253/30?0:-1)
  }
})

test('Rückwärts spulen verändert weder Flüssigkeit noch aktive Körper im Physikkern',()=>{
  const w=load('steinbruch').water
  const r=new Replay(),view=renderer()
  const rock=s.parts.find(p=>p.trip)
  const offset=rock.trip.id*8
  const y=rock.trip.pos.y
  r.record(s,view,true);use(rock)
  run(324,()=>r.record(s,view))
  const live=w.cells.slice(),positions=k.state.slice()
  assert.ok(r.open(0))
  const old=r.sample(r.start)
  assert.ok(Math.abs(old[offset+1]-y)<.0001)
  assert.equal(r.water.report[13],0)
  r.sample(2.15)
  assert.ok(r.water.report[13]>100)
  r.sample(1.43);r.sample(.15)
  assert.deepEqual(w.cells,live)
  assert.deepEqual(k.state,positions)
  assert.ok(r.frames.length>90&&r.ready)
  r.clear()
  assert.equal(r.bytes,0)
  assert.equal(r.ready,false)
})

test('Ein Lastkahn trägt seine vier losen Container mit der Kanalströmung',()=>{
  load('nordstadt')
  const boats=s.parts.filter(p=>p.role==='barge')
  assert.equal(boats.length,4)
  const p=boats[0]
  use(p.mooring.cargo[1])
  run(720)
  assert.ok(p.pos.z>p.home.z+5)
  assert.ok(Math.abs(p.pos.y-.26)<.12)
  for(const q of p.mooring.cargo){
    assert.notEqual(q.body,p.body)
    assert.ok(q.pos.y>2&&q.pos.y<2.6)
    assert.ok(Math.abs(q.pos.z-q.home.z-(p.pos.z-p.home.z))<1)
  }
  assert.ok(boats.slice(1).every(other=>other.fixed))
})

test('Ein Gewicht versinkt im Kanal, der Film hält die Wellen unabhängig vom Neustart fest',()=>{
  load('nordstadt')
  const r=new Replay(),view=renderer()
  r.record(s,view,true)
  s.act(2,{point:V(-216,0,20),distance:23},V(0,-1,0),1.1)
  const weight=s.objects[0]
  let crest=0,when=0
  run(405,i=>{
    if(i%3)return
    r.record(s,view)
    const grid=s.canal.data
    for(let n=0;n<grid.length;n+=2)if(Math.abs(grid[n])>crest){crest=Math.abs(grid[n]);when=s.time}
  })
  assert.ok(crest>.09)
  assert.ok(weight.pos.y< -1.5)
  const original=s.canal.data.slice()
  r.sample(when)
  const atImpact=r.canal.data.slice()
  assert.ok(atImpact.some((n,i)=>!(i%2)&&Math.abs(n)>.09))
  r.sample(0)
  assert.ok(r.canal.data.every(h=>h===0))
  assert.deepEqual(s.canal.data,original)
  load('nordstadt')
  assert.ok(s.canal.data.every(n=>n===0))
  r.sample(when)
  assert.deepEqual(r.canal.data,atImpact)
})

test('Ohne Durchfahrt streift die Brücke die Ladung ab und der Auftrag scheitert',()=>{
  load('westhafen')
  const job=chapters[0].find(j=>j.site===findSite('westhafen'))
  const c=new Contract(job,s)
  const f=s.shipment
  assert.ok(f.hull.fixed)
  use(f.hull)
  c.start()
  run(18*90,i=>{if(i%3===0)c.update()})
  assert.equal(c.phase,'lost')
  assert.equal(c.reason,'Fracht verloren')
  assert.ok(f.aboard<job.goal.goal)
  assert.ok(f.supports.length===2&&f.supports.every(p=>p.fixed))
})

test('Beladener Kahn durchquert die Lücke, zieht eine Spur und erreicht die Ziellinie im Film',()=>{
  globalThis.innerWidth=1440;globalThis.innerHeight=900
  load('westhafen')
  const job=chapters[0].find(j=>j.site===findSite('westhafen'))
  const r=new Replay(),view=renderer(),cam=new Camera(),f=s.shipment
  const c=new Contract(job,s)
  cam.home(s.site,true);cam.update(1.5,0)
  const h=cam.hit(k,835,442,1)
  assert.equal(h.part.role,'deck')
  const offset=f.hull.id*8+2
  r.record(s,view,true)
  assert.equal(s.act(1,h,h.dir,1),true)
  c.start()
  run(24*90,i=>{if(i%3===0)c.update();r.record(s,view)})
  assert.equal(c.phase,'won')
  assert.equal(c.stars,3)
  assert.equal(f.arrived,6)
  assert.equal(f.aboard,6)
  assert.equal(f.distance,0)
  assert.ok(r.duration>23.8&&r.bytes<32*1024*1024)
  assert.ok(Math.abs(r.sample(0)[offset]-f.hull.home.z)<.02)
  assert.ok(r.sample(17)[offset]>f.hull.home.z+31)
  assert.ok(r.canal.data.some((v,i)=>i%2&&v>.25))
  assert.ok(Math.abs(r.sample(r.last)[offset]-f.hull.pos.z)<.2)
})

test('Ein oberes Leck verliert Druck und kann den Wasserturm nicht leersaugen',()=>{
  load('nordstadt')
  assert.equal(s.tanks.length,4)
  const t=s.tanks[0]
  const p=t.plates[3*12]
  s.release(p);k.retire(p)
  run(3)
  const first=t.rate
  assert.ok(first>25&&first<28)
  assert.ok(t.flying>0&&t.wet===0)
  run(90*5)
  assert.ok(t.rate<first&&t.wet>0&&t.flying>0)
  assert.ok(s.tanks.slice(1).every(u=>u.volume===u.full&&!u.wet&&!u.active))
  run(90*32)
  // As the wetted height tends to zero the remaining flow scales as h^1.5.
  assert.ok(t.level>3*1.96&&t.level<3*1.96+.49)
  assert.ok(t.rate<first*.085)
  assert.ok(Math.abs(t.volume+t.flying+t.wet+t.drained-t.full)<.003)
  load('nordstadt')
  const bottom=s.tanks[0]
  s.release(bottom.plates[0]);k.retire(bottom.plates[0])
  run(3)
  assert.ok(bottom.rate>1.8*first)
})

test('Nach dem Bodenbruch bleibt das Wasser in Turm, Flug, Straße und Abfluss bilanziert',()=>{
  load('nordstadt')
  const t=s.tanks.find(t=>t.lot.code==='B14')
  const r=new Replay(),view=renderer()
  r.record(s,view,true)
  use(t.base,1)
  let peak=0
  run(90*6,i=>{
    if(i%3===0)r.record(s,view)
    peak=Math.max(peak,t.wet)
    const error=Math.abs(t.volume+t.flying+t.wet+t.drained-t.full)
    assert.ok(error<.003,'Wasserbilanz um '+error+' m³ verschoben')
  })
  assert.ok(t.broken&&t.volume<.01&&t.flying<.001)
  assert.ok(t.drained>75&&peak>875)
  const last=t.cells.slice()
  r.sample(1.11)
  assert.ok(r.tanks[t.id].history.length>9)
  assert.ok(r.tanks[t.id].level>.05)
  r.sample(3.21)
  assert.ok(r.tanks[t.id].cells.some((v,i)=>i%4===0&&v>.3))
  r.sample(0)
  assert.equal(r.tanks.length,0)
  assert.deepEqual(t.cells,last)
  assert.ok(r.bytes<=32*1024*1024)
})

test('Automatische Grafik passt sich nur bei anhaltender Last an und erholt sich verzögert',async()=>{
  const {FrameBudget}=await import('../src/quality.js')
  const b=new FrameBudget(false)
  const frames=(n,ms,physics,draw=true)=>{for(let i=0;i<n;i++)b.sample(draw,ms,physics)}
  frames(600,60,0,false)
  frames(150,45,24)
  frames(120,33.3,1)
  assert.equal(b.step,0)
  frames(120,54,4)
  assert.ok(b.step>=2&&b.quality<=2&&b.scale<1)
  const stage=b.step
  frames(160,16.7,1)
  assert.equal(b.step,stage)
  frames(2000,16.7,1)
  assert.equal(b.step,0)
  assert.equal(b.scale,1)
  assert.equal(b.quality,2)
  const phone=new FrameBudget(true)
  for(let i=0;i<320;i++)phone.sample(true,55,2)
  assert.equal(phone.quality,0)
  assert.ok(phone.scale>.6)
})
