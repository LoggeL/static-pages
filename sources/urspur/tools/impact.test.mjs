import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createDinosaur,pose} from '../src/dinosaurs.js'
import {ids,species} from '../src/species.js'
import {evaluateImpact,packPose,unpackPose,validReport,grade} from '../src/impact.js'
import {internalCast,organCast} from '../src/xray-bones.js'
import {collect} from '../src/expedition.js'
import {bounty,crystalPower,highlights,tierFor} from '../src/progression.js'
import {Herd} from '../src/animals.js'
import {v3} from '../src/math.js'

const material=new T.MeshBasicMaterial({side:T.DoubleSide})
const matrix=d=>d.rig.torso.matrixWorld.clone().multiply(d.mesh.skeleton.boneInverses[d.mesh.skeleton.bones.indexOf(d.rig.torso)])
function specimen(kind,rare=false){
  const d=createDinosaur(kind,rare,material)
  const a={kind,id:14,size:1.04,x:103,y:.37,z:68,speed:.2,state:'alert',age:.7,call:0,lean:.06,strike:0,yaw:.79,alert:0,progress:0}
  for(let i=0;i<8;i++)pose(d,a,1.44+i/60,1/60,true)
  d.mesh.updateMatrixWorld(true)
  return {d,a}
}
function contact(d,a,p,angle=0,level=tierFor(a.kind)){
  const dir=v3(Math.cos(angle),0,Math.sin(angle)).transformDirection(matrix(d))
  const ray=new T.Raycaster(p.clone().addScaledVector(dir,-35),dir)
  const hits=ray.intersectObject(d.mesh,false)
  assert.ok(hits.length,a.kind)
  return evaluateImpact({model:d,animal:a,hits,contact:hits[0]},dir,crystalPower({level},35),level,35)
}

test('All ten animated rigs and both water variants evaluate the same heart geometry as the inspection',()=>{
  for(const kind of [...ids,'plesio','mosa'].entries()){
    const [index,id]=kind,{d,a}=specimen(id,index>=ids.length)
    const pc=organCast(d),render=internalCast(d)
    for(const family of ['heart','lungs']){
      assert.equal(pc[family].count,render[family].count)
      const point=v3(),endIndex=pc[family].count
      for(let i=0;i<endIndex;i+=41){
        const position=(c,v)=>v.fromBufferAttribute(c.geometry.attributes.position,c.geometry.index.array[c[family].start+i])
        assert.ok(position(pc,point).distanceTo(position(render,v3()))<1e-6,id)
      }
    }
    const aim=v3(...d.spec.core.slice(0,3)).applyMatrix4(matrix(d))
    const {report,power}=contact(d,a,aim)
    assert.equal(report.zone,'heart',id)
    assert.ok(power>=d.spec.resistance)
    assert.equal(grade([report],1),3)
    assert.ok(validReport([report]))
    const clone=createDinosaur(id,false,material)
    assert.ok(unpackPose(clone.mesh,report.pose))
    const target=v3(...d.spec.core.slice(0,3)).applyMatrix4(matrix(clone))
    assert.ok(target.distanceTo(aim.applyMatrix4(d.mesh.matrixWorld.clone().invert()))<.002,id)
    const measured=v3(...report.end).applyMatrix4(matrix(clone).invert())
    const radii=v3(...d.spec.core.slice(3))
    assert.ok(measured.sub(v3(...d.spec.core.slice(0,3))).divide(radii).length()<1.03,id)
  }
})

test('A tail hit can leave even a small animal alive with the top rank. The animal counters and can recover',()=>{
  const recovered=[]
  const h=new Herd({emit:(key,{animal})=>{if(key==='recovered')recovered.push(animal.id)}}),a=h.animals[0],{d}=specimen(a.kind)
  const shot=contact(d,a,d.rig.tip.getWorldPosition(v3()),0,5)
  assert.equal(shot.report.zone,'tail')
  assert.ok(shot.power>0&&shot.power<species[a.kind].resistance)
  const player={x:0,z:0,y:4,noise:0,vis:0}
  assert.equal(h.hit(a,shot.power,player,true),false)
  assert.equal(a.state,'stalk')
  assert.ok(a.progress>0&&a.progress<1)
  player.x=-400;player.z=401
  h.update(58,player)
  assert.equal(a.progress,0)
  assert.deepEqual(recovered,[a.id])
  assert.equal(a.visible,true)
})

test('Quality follows the whole encounter, stacks with rare marks and never substitutes a tracked shot for a heart hit',()=>{
  const {d,a}=specimen('tri')
  const good=contact(d,a,v3(...d.spec.core.slice(0,3)).applyMatrix4(matrix(d))).report
  const weak=contact(d,a,d.rig.tip.getWorldPosition(v3())).report
  const solid={...good,zone:'body'}
  assert.equal(grade([good],1),3)
  assert.equal(grade([weak,good],2),1)
  assert.equal(grade([solid,good],2),2)
  assert.equal(grade([{...solid,glance:true}],1),1)
  const bank=()=>({level:3,total:0,marks:0,epic:0,rare:0,quiet:0,score:0,lethal:0,records:{tri:{count:0,best:0,largest:0,distance:0,rare:0,lethal:0}},trophies:[],seen:[]})
  const award=(shots,rare=false)=>{
    const p=bank()
    const o=collect(p,{...a,state:'fallen',rare},{pulses:shots.length,range:35,level:3,tracked:true,alerted:false,shots},10)
    assert.deepEqual(o.shots,shots)
    assert.equal(p.marks,o.reward);assert.equal(p.score,o.score)
    return o
  }
  const poor=award([weak,solid]),fair=award([solid]),perfect=award([good])
  assert.equal(fair.reward,bounty('tri'))
  assert.ok(perfect.reward>fair.reward&&fair.reward>poor.reward)
  assert.ok(perfect.score>fair.score&&fair.score>poor.score)
  assert.equal(award([good],true).reward,perfect.reward*2)
  const p=bank();p.total=p.records.tri.count=3
  assert.ok(highlights('epic',p,a,{shots:[good],range:8,pulses:1,tracked:false}))
  assert.equal(highlights('off',p,a,{shots:[good],range:8,pulses:1,tracked:false}),false)
})

test('Pose reports and their numbers remain bounded and reject corrupt data',()=>{
  const {d,a}=specimen('mosa')
  const q=contact(d,a,v3(...d.spec.core.slice(0,3)).applyMatrix4(matrix(d))).report
  assert.ok(validReport(JSON.parse(JSON.stringify([q]))))
  for(const mod of [{after:1001},{range:0},{zone:'invalid'},{pose:'?abc'},{end:[0,Infinity,0]},{start:[0,0]}]){
    assert.equal(validReport([{...q,...mod}]),false)
  }
  assert.equal(unpackPose(d.mesh,packPose(d.mesh).slice(8)),false)
})

test('Both swimmers turn to the selected side and stay afloat for collection',()=>{
  for(const kind of ['mosa','plesio'])for(const dx of [-1,1]){
    const {d,a}=specimen(kind)
    a.y=-d.spec.waterline*a.size;a.yaw=0;a.state='fallen';a.fall={dx,dz:0}
    for(const age of [0,.19,.72,1.5,4,50]){
      a.age=age
      pose(d,a,age,.05,false)
      const t=d.rig.torso.getWorldPosition(v3())
      assert.ok(Math.abs(t.y)<.53,kind+' torso submerged or floating high')
      assert.ok(Math.abs(t.x-a.x)<.38)
      if(age>=1.5)assert.ok(v3(0,1,0).applyQuaternion(d.mesh.quaternion).x*dx>.8)
    }
  }
})
