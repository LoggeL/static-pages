import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Herd,aquaticPopulations} from '../src/animals.js'
import {Explorer,makeSpace} from '../src/player.js'
import {Rover} from '../src/vehicle.js'
import {snapshot,restore} from '../src/save-world.js'
import {ids} from '../src/species.js'

const space=makeSpace([])
const wind={x:.8,z:.6}
const game=(seed=1091)=>({
  t:23.7,ammo:5,readyIn:.42,recharging:.7,ping:3,pingReady:5,
  hintAge:21,traceTime:43,tagTime:20,hitMeta:new Map(),
  player:new Explorer(space,{cover:()=>0},()=>{}),quad:new Rover(space),
  herd:new Herd({...space,seed}),
  campSystem:{towers:[{index:2,top:{x:12,y:15,z:-42},base:{x:11,z:-41}}]}
})
const save=g=>JSON.parse(JSON.stringify(snapshot(g)))
const digest=g=>createHash('sha256').update(JSON.stringify(snapshot(g))).digest('hex')
const resume=s=>{
  const b=game(5)
  assert.equal(restore(b,s),true)
  return b
}
function hit(g,a,lethal){
  assert.equal(g.herd.hit(a,100,g.player,lethal),true)
  g.hitMeta.set(a.id,{generation:a.generation,pulses:2,range:99.14,tracked:true,
    alerted:false,epic:lethal,level:4})
}

test('Reload resumes all species, cooldowns, tracks and the exact simulation stream',()=>{
  const g=game(361),h=g.herd,b=game()
  const {animals,tracks}=b.herd
  assert.ok(g.quad.park(g.player,h.animals,true))
  h.update(4,g.player,wind)
  assert.ok(h.provoke(h.animals[1],g.player))
  h.update(1.7,g.player,wind)
  g.marked=h.animals[1]
  g.trace=h.tracks[0];g.trace.read=true;g.compactTrack=h.tracks[1]
  g.ammo=0
  // Live objects can have scene back-references. None belong in storage.
  g.player.scene=g;g.marked.mesh=g;g.fx=g;g.controls=g;g.projectiles=[g]
  const data=save(g)
  assert.ok(JSON.stringify(data).length<120000)
  assert.ok(restore(b,data))
  assert.equal(b.herd.animals,animals)
  assert.equal(b.herd.tracks,tracks)
  assert.equal(b.herd.player,b.player)
  assert.equal(b.marked,animals[1])
  assert.equal(b.trace,tracks[0]);assert.equal(b.compactTrack,tracks[1])
  assert.ok(b.trace.read);assert.equal(b.ammo,0)
  assert.equal(b.quad.parked,true);assert.equal(b.quad.riding,false)
  assert.deepEqual(new Set(animals.map(a=>a.kind)),new Set(ids))
  for(const a of animals){
    assert.ok(b.herd.families[a.group].members.includes(a))
    assert.equal(a.rare,h.animals[a.id-1].rare)
  }
  assert.equal(digest(b),digest(g))
  for(const a of [g,b])a.herd.update(8,a.player,wind)
  assert.equal(digest(b),digest(g))
})

test('Unclaimed finds retain their own reward data, timers and optional settled pose',()=>{
  const g=game(),[a,t]=g.herd.animals
  hit(g,a,true);hit(g,t,false)
  a.fall={x:a.x,y:a.y,z:a.z,dx:.1,dy:.3,dz:-.94,speed:5,rest:[1.2,0,-.3311,1]}
  a._next=a.remaining=125
  const data=snapshot(g)
  a.fall.rest[0]=42
  g.hitMeta.get(a.id).level=1
  const b=resume(JSON.parse(JSON.stringify(data)))
  const [fallen,asleep]=b.herd.animals
  assert.equal(fallen.remaining,125)
  assert.equal(asleep.remaining,90)
  assert.deepEqual(fallen.fall,{...a.fall,rest:[1.2,0,-.3311,1]})
  assert.deepEqual(b.hitMeta.get(a.id),{generation:0,pulses:2,range:99.14,tracked:true,
    alerted:false,epic:true,level:4})
  assert.ok(b.herd.claim(fallen))
  b.hitMeta.delete(a.id)
  const c=resume(save(b)),hidden=c.herd.animals[0]
  assert.equal(hidden.state,'hidden')
  assert.equal(hidden.visible,false)
  assert.equal(hidden.fall,undefined)
  assert.equal(hidden.remaining,hidden._next)
  assert.ok(hidden.remaining>0)
  assert.ok(!c.herd.claim(hidden))
  assert.ok(c.herd.claim(c.herd.animals[1]))
  assert.ok(!c.herd.claim(c.herd.animals[1]))
  c.herd.update(hidden.remaining+.4,c.player,wind)
  assert.equal(hidden.generation,1)
  assert.equal(hidden.visible,true)
  assert.equal(hidden.remaining,0)
})

test('Old finds get an expiry timer, an unusable pose only discards that pose',()=>{
  const g=game(),[a,b]=g.herd.animals
  hit(g,a,true);hit(g,b,true)
  a.fall={x:a.x,y:a.y,z:a.z,dx:-.3,dy:0,dz:.2}
  assert.ok(g.herd.claim(b));g.hitMeta.delete(b.id)
  a.remaining=b.remaining=0
  const saved=save(g)
  saved.herd.animals[0].rest=[0,null]
  const [first,second]=resume(saved).herd.animals
  assert.equal(first.remaining,240)
  assert.equal(first._next,240)
  assert.equal(second.remaining,b._next)
  assert.deepEqual(first.fall,a.fall)
})

test('An abandoned find expires on schedule and emits once on the current session',()=>{
  const g=game(),a=g.herd.animals[0],b=game(72)
  hit(g,a,true)
  a._next=a.remaining=.5
  const events=[]
  b.herd.emit=(event,{animal})=>{
    if(event==='expired'){
      b.hitMeta.delete(animal.id)
      events.push(animal.id)
    }
  }
  assert.ok(restore(b,save(g)))
  b.herd.update(.4,b.player,wind)
  assert.equal(b.herd.animals[0].state,'fallen')
  assert.ok(b.hitMeta.has(a.id))
  b.herd.update(.3,b.player,wind)
  assert.deepEqual(events,[a.id])
  assert.equal(b.hitMeta.has(a.id),false)
  assert.equal(resume(save(b)).herd.animals[0].state,'hidden')
})

test('Restored driver starts at the same spot, stopped, with the same view',()=>{
  const g=game(),p=g.player,q=g.quad
  assert.ok(q.mount(p,g.herd.animals))
  const input={keys:new Set(['KeyW']),forward:0,side:0,lookX:50,lookY:21,stickRX:0,stickRY:0}
  q.update(.4,p,input,g.herd.animals,{sensitivity:1})
  q.zoom=1.54
  assert.ok(q.speed>0)
  const b=resume(save(g))
  assert.ok(b.quad.riding)
  assert.equal(b.quad.speed,0);assert.equal(b.quad.gas,0)
  for(const k of ['x','z','yaw','zoom','viewYaw','viewTilt','spin'])assert.equal(b.quad[k],q[k])
  for(const k of ['x','z','yaw'])assert.equal(b.player[k],p[k])
  assert.equal(b.player.y,b.quad.y)
  assert.ok(b.quad.unmount(b.player,b.herd.animals))
})

test('Tower, optics, health, posture and an evicted print survive without duplicate tracks',()=>{
  const g=game(),p=g.player,tower=g.campSystem.towers[0]
  p.warp(tower.top.x,tower.top.z,-1.42,tower.top.y)
  Object.assign(p,{tower,hp:7.5,stamina:2,energy:.1,exhausted:true,low:true,crouch:true,
    binocular:true,zoom:12,pitch:.42,timeSinceDamage:.38,vy:1,damageFlash:.5})
  g.trace=g.herd.tracks.shift();g.trace.read=true
  const b=resume(save(g))
  assert.equal(b.player.tower,b.campSystem.towers[0])
  assert.equal(b.player.y,tower.top.y)
  assert.equal(b.player.optic,1)
  assert.equal(b.player.vy,0);assert.equal(b.player.damageFlash,0)
  assert.equal(b.trace.id,g.trace.id);assert.equal(b.trace.read,true)
  assert.equal(b.herd.tracks.some(t=>t.id===b.trace.id),false)
  assert.equal(digest(b),digest(g))
})

test('Invalid saves, stale rewards and death trigger fallback without altering the live session',()=>{
  const g=game(),b=game(72),before=digest(b)
  hit(g,g.herd.animals[0],true)
  assert.ok(g.quad.park(g.player,g.herd.animals,true))
  for(const damage of [
    w=>w.version++,w=>w.player.hp=0,w=>w.player.x=NaN,w=>w.player.z=-999,
    w=>w.player.tower=999,w=>w.ammo=6,w=>w.quad.x=501,w=>w.quad.riding=true,
    w=>w.herd.animals.pop(),w=>w.herd.animals[0].state='unknown',
    w=>w.herd.animals[1].values[1]=Infinity,w=>w.herd.tracks[0][1]=0,
    w=>w.herd.tracks[1][0]=w.herd.tracks[0][0],w=>w.hits[0].generation++,
    w=>w.hits[0].level=6,w=>w.hits.length=0,w=>w.marked=1e6,w=>w.trace=[]
  ]){
    const data=save(g)
    damage(data)
    assert.equal(restore(b,data),false,String(damage))
    assert.equal(digest(b),before)
  }
  g.player.hp=0
  assert.equal(snapshot(g),null)
  assert.equal(restore(b,null),false)
  assert.equal(restore(b,{}),false)
  assert.equal(digest(b),before)
})

test('The previous land-only world keeps active finds and timers, adding only water territories',()=>{
  const g=game(829),[a,h]=g.herd.animals
  hit(g,a,true);hit(g,h,true)
  a._next=a.remaining=137
  assert.ok(g.herd.claim(h))
  g.hitMeta.delete(h.id)
  g.trace=g.herd.tracks[0]
  const old=save(g)
  old.version=1
  old.herd.animals.splice(-aquaticPopulations.length)
  old.herd.attackAt.splice(-aquaticPopulations.length)
  assert.equal(old.herd.animals.length,78)
  const b=resume(old),upgraded=save(b)
  assert.equal(upgraded.version,2)
  assert.deepEqual(upgraded.herd.animals.slice(0,78),old.herd.animals)
  assert.deepEqual(upgraded.herd.animals.slice(78).map(a=>a.kind),aquaticPopulations.map(p=>p[0]))
  assert.deepEqual(upgraded.herd.tracks,old.herd.tracks)
  assert.equal(b.trace.id,g.trace.id)
  assert.equal(b.herd.animals[0].remaining,137)
  assert.deepEqual(upgraded.hits,old.hits)
  assert.deepEqual(save(resume(upgraded)),upgraded)
})

test('Unclaimed contact history is independent of play after capture or reload',()=>{
  const g=game(731),a=g.herd.animals.at(-1)
  hit(g,a,true)
  const one={zone:'flipper',range:11,level:4,glance:false,start:[0,1.3,-1],end:[.2,1.25,-1],before:0,after:121,pose:btoa('A'.repeat(620))}
  const two={...one,zone:'heart',range:8,start:[0,0,1],end:[.23,0,1],before:121,after:1000}
  g.hitMeta.get(a.id).shots=[one,two]
  const data=snapshot(g)
  one.start[0]=23
  assert.equal(data.hits[0].shots[0].start[0],0)
  const b=resume(data)
  assert.deepEqual(b.hitMeta.get(a.id).shots,data.hits[0].shots)
  data.hits[0].shots[0].zone='unknown'
  assert.equal(b.hitMeta.get(a.id).shots[0].zone,'flipper')
  const fallback=resume(data)
  assert.equal(fallback.hitMeta.get(a.id).shots,undefined)
  assert.equal(fallback.herd.animals.at(-1).state,'fallen')
})
