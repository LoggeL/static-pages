import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createBears,BEARS} from '../src/bears.js'
import {height,camps} from '../src/terrain.js'
import {Herd} from '../src/animals.js'
const position=(x=0,z=0,yaw=0)=>({x,z,yaw,y:height(x,z),speed:0,noise:0,cover:0,crouch:true})
function fixture({seed=11,blocked,occluded}={}){
 const player=position(),scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const events=[],herd=new Herd()
 let time=0
 const bears=createBears(scene,{camera},{seed,blocked,occluded,emit:(name,ev)=>{
   events.push({name,ev,time});if(name==='bearHit')assert(herd.daze(ev.animal))
 }})
 function run(seconds,animals=herd.animals,{fps=30,sim=false,check=()=>{}}={}){
   const frames=Math.round(seconds*fps)
   for(let i=0;i<frames;i++){
     time+=1/fps
     if(sim)herd.update(1/fps,player,{x:1,z:0})
     bears.update(1/fps,player,animals)
     check(bears.actors)
   }
 }
 return {player,scene,camera,events,bears,herd,run}
}
test('Six individual skinned models. Dormant on creation. Recurrent rare encounters.',()=>{
 const {run,events,bears,scene}=fixture()
 assert.equal(BEARS.length,6)
 assert.equal(new Set(BEARS.map(b=>b.id)).size,6)
 const count=scene.children.length
 const {actors}=bears
 assert.deepEqual(actors.map(a=>a.id),BEARS.map(b=>b.id))
 assert(actors.every(a=>a.obj.children[0].isSkinnedMesh&&!a.visible))
 run(119)
 assert.equal(events.length,0)
 let visible=false
 run(181,[],{check:()=>{if(actors.some(a=>a.visible))visible=true}})
 assert(visible)
 let entries=events.filter(e=>e.name==='bearsArrive')
 assert.equal(entries.length,1)
 assert(entries[0].time>119&&entries[0].time<295)
 run(750,[])
 entries=events.filter(e=>e.name==='bearsArrive')
 assert(entries.length>=2)
 assert(entries[1].time-entries[0].time>350)
 assert.equal(count,scene.children.length)
 bears.reset()
 assert(actors.every(a=>!a.obj.visible&&!a.visible))
 run(119,[])
 assert(actors.every(a=>!a.obj.visible&&!a.visible))
})
test('Walk, jump, chase, startle and leave on a real meadow',()=>{
 const {player,run,herd,bears,scene,events}=fixture()
 run(.02)
 assert(bears.summon(player))
 const root=bears.actors.map(({x,z})=>({x,z}))
 const walked=new Set(),hopped=new Set()
 run(58,herd.animals,{sim:true,check:actors=>{
  for(const a of actors){
   if(!a.visible)continue
   const ref=root[a.index]
   if(Math.hypot(a.x-ref.x,a.z-ref.z)>=1)walked.add(a.id)
   if(a.y-height(a.x,a.z)>.41)hopped.add(a.id)
   assert(height(a.x,a.z)>.08)
   assert.equal(a.visible,a.obj.visible)
   assert([a.x,a.y,a.z,a.obj.scale.x,a.yaw,a.height].every(Number.isFinite))
  }
 }})
 assert.equal(walked.size,6)
 assert.equal(hopped.size,6)
 assert(events.filter(e=>e.name==='bearFire').length>=1)
 assert(events.filter(e=>e.name==='bearHit').length>=1)
 assert(bears.actors.every(a=>!a.visible))
 for(const o of scene.children)assert(!o.visible)
})
test('No direct interaction with captured, released or already dazed animals.',()=>{
 const {player,bears,run,herd,events}=fixture()
 const stub=herd.animals[0]
 for(const state of ['released','stasis','dazed','fallen','hidden']){
  const animals=[{...stub,state}]
  run(.1,animals)
  assert(bears.summon(player))
  run(56,animals)
  assert(!events.some(e=>['bearFire','bearHit'].includes(e.name)))
  bears.reset()
 }
})
for(const state of ['stasis','fallen','hidden']){
 test('Entering '+state+' mid-flight cancels the effect.',()=>{
  const {bears,player,herd,run,events}=fixture()
  // Keep the intended target unambiguous as the meadow population changes.
  const target=herd.animals.find(a=>a.kind==='tri'&&Math.hypot(a.x,a.z)<30)
  assert(target,'Missing Triceratops on the opening meadow')
  const animals=[target]
  run(.1,animals)
  assert(bears.summon(player))
  for(let i=0;i<420&&!events.some(e=>e.name==='bearFire');i++)run(1/30,animals)
  assert(events.some(e=>e.name==='bearFire'))
  target.state=state
  run(5,animals)
  assert(!events.some(e=>e.name==='bearHit'))
 })
}
test('Never spawn inside impassable obstacles, never hit through cover.',()=>{
 const {player,bears,run,events}=fixture({blocked:()=>true})
 run(360)
 assert.equal(bears.summon(player),false)
 assert(bears.actors.every(a=>!a.visible))
 assert.equal(events.length,0)
 const game=fixture({occluded:()=>true})
 assert(game.bears.summon(game.player))
 game.run(56)
 assert(!game.events.some(e=>e.name==='bearFire'||e.name==='bearHit'))
})
test('Camp and meadow collision, despawn and reset',()=>{
 const blocked=(x,z,r)=>camps.some(c=>Math.hypot(x-c.x,z-c.z)<5+r)
 const {player,bears,run}=fixture({blocked})
 for(const {x,z} of camps){
   for(const yaw of [0,1.56,3.1416,-1.56]){
     Object.assign(player,position(x,z,yaw))
     assert.equal(bears.summon(player),true)
     run(8,[],{fps:20,check:actors=>actors.forEach(a=>{
       assert(!blocked(a.x,a.z,.33))
       assert(a.y>=height(a.x,a.z))
     })})
     player.x+=132
     run(.1)
     assert(bears.actors.every(a=>!a.visible))
     bears.reset()
   }
 }
})
test('The band waits briefly for a herd without skipping the first appearance far from dinosaurs',()=>{
 const {player,bears,herd,events,run}=fixture()
 const emptyHills=[{...herd.animals[0],x:420,z:450}]
 run(262,emptyHills)
 assert(!events.length)
 run(6,[herd.animals[0]])
 assert(events.some(e=>e.name==='bearsArrive'))
 bears.reset()
 const before=events.length
 run(294,emptyHills)
 assert(events.slice(before).some(e=>e.name==='bearsArrive'))
})
test('Removed animals are not struck',()=>{
 const {bears,player,herd,run,events}=fixture()
 run(.1)
 assert(bears.summon(player))
 for(let i=0;i<420&&!events.some(e=>e.name==='bearFire');i++)run(1/30)
 assert(events.some(e=>e.name==='bearFire'))
 run(5,[])
 assert(!events.some(e=>e.name==='bearHit'))
})
