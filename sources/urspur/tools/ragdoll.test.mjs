import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshStandardMaterial,Vector3} from 'three'
import {createDinosaur,pose} from '../src/dinosaurs.js'
import {height} from '../src/terrain.js'
import {ids,species} from '../src/species.js'

const point=()=>new Vector3()
const position=b=>b.getWorldPosition(point())
const model=kind=>createDinosaur(kind,false,new MeshStandardMaterial())

function setup(kind,{id=1,x=0,z=0,yaw=0,size=1,speed=0,dir=1,hit='torso',preview=true}={}){
  const d=model(kind)
  const a={kind,id,x,z,y:preview?0:height(x,z),yaw,size,speed,state:speed?'charge':'alert',
    lean:0,age:0,call:0,strike:0,alert:0,progress:0,generation:0}
  pose(d,a,.4,.4,preview)
  const p=position(d.rig[hit])
  a.state='fallen'
  a.fall={speed,x:p.x,y:p.y,z:p.z,dx:Math.cos(yaw)*dir,dy:0,dz:-Math.sin(yaw)*dir}
  const tick=t=>{
    const dt=t-a.age
    a.age=t
    pose(d,a,.4+t,Math.max(0,dt),preview)
    d.mesh.updateMatrixWorld(true)
  }
  return {a,d,tick}
}

// Test the rendered skin against the actual surface. Testing only the bone
// pivots would miss protruding teeth, toes and some weighted vertices.
function clearance(mesh,preview){
  const v=point()
  let low=Infinity
  mesh.updateMatrixWorld(true)
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
    low=Math.min(low,v.y-(preview?0:height(v.x,v.z)))
  }
  return low
}
function orientation(d){
  return point().set(0,1,0).applyQuaternion(d.mesh.quaternion)
}

test('Land species preserve the live rig at impact, settle on their side and sleep',()=>{
  for(const [i,kind] of ids.filter(id=>!species[id].aquatic).entries()){
    const dir=i%2?1:-1
    const {d,tick}=setup(kind,{dir})
    const joints=['head','torso','tail','tip','end','brhip','bltoes']
    const before=joints.map(k=>position(d.rig[k]))
    tick(0)
    for(const [n,k] of joints.entries())assert.ok(before[n].distanceTo(position(d.rig[k]))<1e-5,kind+' '+k)
    const rb=d.ragdoll
    assert.ok(rb.joints.length>=20&&rb.points.length>300,kind)
    tick(.48)
    assert.ok(rb.dynamics)
    tick(4)
    assert.equal(rb.dynamics,false,kind)
    assert.ok(orientation(d).x*dir>.81,kind)
    assert.ok(position(d.rig.torso).y<before[1].y*.8,kind)
    const gap=clearance(d.mesh,true)
    assert.ok(gap>-.055&&gap<.02,kind+' '+gap)
    const end=position(d.rig.head)
    tick(1000)
    assert.deepEqual(end,position(d.rig.head))
  }
})

test('Hit location, direction and existing motion reach the articulated body',()=>{
  const front=setup('rex',{hit:'head',yaw:.83})
  const rear=setup('rex',{hit:'tip',yaw:.83})
  const left=setup('rex',{hit:'head',dir:-1,yaw:.83})
  const run=setup('rex',{hit:'head',speed:8,yaw:.83})
  for(const state of [front,rear,left,run])state.tick(.2)
  assert.ok(front.d.rig.neck.quaternion.angleTo(rear.d.rig.neck.quaternion)>.01)
  assert.ok(front.d.rig.tail.quaternion.angleTo(rear.d.rig.tail.quaternion)>.01)
  assert.ok(position(run.d.rig.torso).distanceTo(position(front.d.rig.torso))>.1)
  front.tick(3);left.tick(3)
  assert.ok(orientation(front.d).dot(orientation(left.d))<-.9)
})

test('Fixed steps agree across frame rates, seeks and a replay',()=>{
  const one=setup('raptor'),two=setup('raptor')
  for(let i=0;i<=15;i++)one.tick(i/30)
  for(let i=0;i<=60;i++)two.tick(i/120)
  const head=position(one.d.rig.head)
  assert.deepEqual(head,position(two.d.rig.head))
  one.tick(3.2)
  one.tick(.5)
  assert.deepEqual(head,position(one.d.rig.head))
  const {d,a}=one
  a.state='roam';a.speed=1
  pose(d,a,3,.1,true)
  assert.equal(d.ragdoll,null)
  assert.ok(orientation(d).y>.95)
})

test('A reused model starts at the right size even without a live frame',()=>{
  const {d,a,tick}=setup('rex')
  tick(2)
  a.id=8;a.size=1.21;a.age=0;delete a.fall
  pose(d,a,4,0,true)
  assert.ok(Math.abs(d.mesh.scale.x-d.spec.size*a.size)<1e-8)
  assert.ok(clearance(d.mesh,true)>-.09)
})

test('Slope contacts, compact save restoration and invalid pose recovery',()=>{
  const {a,d,tick}=setup('brachio',{preview:false,x:-234,z:-50,yaw:-1.05,speed:3.5})
  tick(0)
  for(const t of [.18,.43,.75,1,1.4,2,4]){
    tick(t)
    for(const link of d.ragdoll.joints){
      assert.ok(Math.abs(link.q.lengthSq()-1)<1e-6)
      assert.ok(link.world.distanceTo(a)<20)
    }
  }
  const gap=clearance(d.mesh,false)
  assert.ok(gap>-.08&&gap<.02,String(gap))
  const rest=JSON.parse(JSON.stringify(a.fall.rest))
  assert.ok(rest.length<480&&rest.every(Number.isFinite))
  const saved=model('brachio')
  a.fall.rest=rest
  pose(saved,a,7,0,false)
  assert.equal(saved.ragdoll.dynamics,false)
  for(const k of ['torso','head','tip','bltoes']){
    assert.ok(position(d.rig[k]).distanceTo(position(saved.rig[k]))<.002,k)
  }
  const invalid=model('brachio')
  a.fall.rest=[1,2,3]
  pose(invalid,a,7,0,false)
  assert.equal(a.fall.rest.length,rest.length)
  assert.equal(invalid.ragdoll.dynamics,false)
})

test('Steep ground never ejects the animal or disconnects a joint',()=>{
  const {d,tick}=setup('stego',{preview:false,x:254,z:-118,yaw:-2.897,speed:4})
  let last=position(d.rig.torso)
  for(let i=0;i<=120;i++){
    tick(i/60)
    const p=position(d.rig.torso)
    assert.ok(p.distanceTo(last)<.185)
    last=p
  }
  tick(4)
  assert.ok(Math.abs(clearance(d.mesh,false))<.095)
})

test('Slow motion interpolates between physics ticks without mutating their state',()=>{
  const {tick,d}=setup('hypsi')
  tick(.251)
  const p=position(d.rig.head),step=d.ragdoll.step,world=d.ragdoll.root.world.clone()
  tick(.253)
  const q=position(d.rig.head)
  assert.equal(d.ragdoll.step,step)
  assert.deepEqual(d.ragdoll.root.world,world)
  assert.ok(p.distanceTo(q)>.0001)
  tick(.253)
  assert.deepEqual(position(d.rig.head),q)
})
