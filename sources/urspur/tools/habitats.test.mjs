import test from 'node:test'
import assert from 'node:assert/strict'
import {Herd,homeRegion,respawnWindow} from '../src/animals.js'
import {biome,height} from '../src/terrain.js'
import {species} from '../src/species.js'
import {dist,TAU} from '../src/math.js'
import {Explorer,makeSpace} from '../src/player.js'
import {hullGap,snoutRange} from '../src/swim-space.js'

const player=(x=0,z=0)=>({x,z,y:Math.max(-1.06,height(x,z)),yaw:.187,noise:0,speed:0})
const aquatic=a=>species[a.kind].aquatic
function assertFloating(a){
  const s=species[a.kind]
  assert.equal(a.y,-s.waterline*a.size)
  assert.ok(height(a.x,a.z)<a.y)
  // Sample the whole swept length of each body as the animal turns.
  const reach=Math.max(-s.body[0][0],s.head[0])*a.size
  for(let i=0;i<16;i++){
    const angle=i*TAU/16
    const floor=height(a.x+Math.sin(angle)*reach,a.z+Math.cos(angle)*reach)
    assert.ok(floor<a.y, a.kind+' grounded at '+a.x+', '+a.z)
  }
}

test('A visible swimmer joins the opening lake and all eight new slots stay afloat during flight and patrol',()=>{
  const h=new Herd(),p=player(),swimmers=h.animals.filter(aquatic)
  assert.deepEqual(swimmers.map(a=>a.id),[79,80,81,82,83,84,85,86])
  const first=swimmers[0]
  assert.equal(first.kind,'plesio')
  assert.equal(homeRegion(first),'lake')
  assert.ok(dist(p,first)<70)
  assert.ok(!makeSpace([]).occluded({...p,y:p.y+1.72},{...first,y:first.y+species.plesio.view*first.size}))
  const motion=swimmers.map(()=>0)
  for(let frame=0;frame<512;frame++){
    const before=swimmers.map(a=>({x:a.x,z:a.z}))
    if(frame%104===0)for(const a of swimmers)h.startle(a.x+4,a.z-4,9)
    h.update(.25,p)
    for(const [j,a] of swimmers.entries()){
      assertFloating(a)
      motion[j]+=dist(a,before[j])
    }
    assert.ok(!h.tracks.some(aquatic))
  }
  assert.ok(motion.every(m=>m>45))
})

test('The predator attacks a swimmer, both species retaliate, neither can attack through the bank',()=>{
  for(const [kind,x,z] of [['plesio',18,-52],['mosa',-242,-121]]){
    for(const wet of [false,true]){
      const strikes=[]
      const h=new Herd({emit:(e,d)=>{if(e==='attack')strikes.push(d.animal)}})
      const a=h.animals.find(b=>b.kind===kind)
      const p=wet?player(a.x+Math.sin(a.yaw)*12,a.z+Math.cos(a.yaw)*12):player(x,z)
      assert.ok(wet?p.y===-1.06:p.y>0)
      p.noise=1;p.speed=3.71
      if(!wet||kind==='plesio')assert.ok(h.provoke(a,p))
      const initial=dist(a,p)
      let nearest=initial
      for(let i=0;i<130;i++){
        h.update(.2,p)
        assertFloating(a)
        nearest=Math.min(nearest,dist(a,p))
      }
      assert.ok(nearest<initial-3,kind)
      assert.equal(strikes.includes(a),wet,kind)
    }
  }
})

function encounter(kind,size,yaw){
  const space=makeSpace([])
  const p=new Explorer(space,{cover:()=>0},()=>{})
  const h=new Herd({...space,emit:(name,event)=>{if(name==='attack')p.hurt(event)}})
  const a=h.animals.find(b=>b.kind===kind),s=species[kind]
  // Both animals have room for a full turn at the middle of this deep lake.
  Object.assign(a,{x:-145,z:-121,size,y:-s.waterline*size,radius:s.radius*size,yaw,home:{x:-145,z:-121}})
  h.animals=[a]
  h.player=p
  return {a,h,p}
}

test('A bite lands in front of the camera even when the swimmer sprints into the charge',()=>{
  for(const kind of ['mosa','plesio'])for(const [size,hz] of [[.87,15],[1,30],[1.13,60]])for(const moving of [false,true]){
    const yaw=.91,dt=1/hz,{a,h,p}=encounter(kind,size,yaw)
    p.warp(a.x+18*Math.sin(yaw),a.z+18*Math.cos(yaw),-yaw,-1.06)
    p.swim=true
    if(kind==='plesio')h.provoke(a,p)
    const control={keys:new Set(moving?['KeyW','ShiftLeft']:[]),forward:0,side:0,lookX:0,lookY:0,stickRX:0,stickRY:0}
    let nearest=Infinity
    for(let i=0;i<5*hz;i++){
      p.yaw=Math.atan2(a.x-p.x,p.z-a.z)
      p.update(dt,control,h.animals,i*dt,{sensitivity:1})
      h.update(dt,p)
      assert.ok(hullGap(a,p.x,p.z)>=-1e-8,kind)
      nearest=Math.min(nearest,dist(a,p))
      if(p.hp<100&&a.strike<.09)break
    }
    assert.ok(p.hp<100,kind)
    assert.ok(nearest>=(kind==='mosa'?4.88:4.39)*size+.10,kind)
    assert.ok(nearest<snoutRange(a)+.5,kind)
  }
})

test('A turn clears the swimmer with both the snout and tail and a close pass remains possible',()=>{
  for(const kind of ['mosa','plesio']){
    for(const direction of [1,-1]){
      const {a,h,p}=encounter(kind,1,0)
      const side=-hullGap(a,a.x,a.z)+.005
      p.warp(a.x+side,a.z+direction*1.2,0,-1.06)
      const target=direction*Math.PI/2
      for(let i=0;i<120;i++){
        h.move(a,1/30,target,0,dist(a,p))
        assert.ok(hullGap(a,p.x,p.z)>=-1e-8,kind)
      }
      assert.ok(Math.abs(a.yaw-target)<.01,kind)
    }
    const {a,h,p}=encounter(kind,1,0)
    const side=-hullGap(a,a.x,a.z)+.07
    p.warp(a.x+side,a.z+9,0,-1.06)
    a.state='charge'
    for(let i=0;i<240&&a.z<p.z+8;i++){
      h.move(a,1/60,0,species[kind].speed,dist(a,p))
      assert.ok(hullGap(a,p.x,p.z)>=-1e-8,kind)
    }
    assert.ok(a.z>=p.z+8,kind)
  }
})

test('A floating find stays claimable and later respawns in its own lake',()=>{
  const h=new Herd(),p=player()
  const swimmers=h.animals.filter(aquatic)
  const start=swimmers.map(a=>({x:a.x,z:a.z}))
  for(const a of swimmers){
    assert.ok(h.hit(a,4,p,true))
    assert.equal(a.state,'fallen')
  }
  h.update(120,p)
  for(const [j,a] of swimmers.entries()){
    assert.equal(dist(a,start[j]),0)
    assertFloating(a)
    assert.ok(h.claim(a))
    assert.equal(a.state,'hidden')
  }
  for(const a of swimmers.sort((a,b)=>a.remaining-b.remaining)){
    if(a.state==='hidden')h.update(a.remaining+.001,p)
    assert.equal(a.generation,1)
    assertFloating(a)
    // Reserves with several lakes must not teleport animals into a
    // neighbouring pool of the same biome across a ridge.
    for(let i=0;i<=40;i++){
      const x=a.home.x+(a.x-a.home.x)*i/40,z=a.home.z+(a.z-a.home.z)*i/40
      assert.ok(height(x,z)<0)
    }
  }
})

test('Return times and birthplaces follow the home biome even after a chase into another district',()=>{
  const h=new Herd()
  const of=(kind,region)=>h.animals.find(a=>a.kind===kind&&homeRegion(a)===region)
  const lake=of('hypsi','lake'),ridge=of('hypsi','ridge')
  assert.ok(respawnWindow(lake)[0]<respawnWindow(ridge)[0])
  assert.ok(respawnWindow(of('plesio','lake'))[1]<respawnWindow(of('plesio','swamp'))[1])
  const startWindow=respawnWindow(lake)
  Object.assign(lake,{x:ridge.x,z:ridge.z,y:ridge.y})
  assert.notEqual(homeRegion(lake),biome(lake.x,lake.z))
  assert.deepEqual(respawnWindow(lake),startWindow)
  for(const a of h.animals){
    const [min,max]=respawnWindow(a)
    h.retire(a)
    assert.ok(a.remaining>=min&&a.remaining<=max)
    h.repopulate(a,player())
    assert.ok(a.visible)
    assert.equal(biome(a.x,a.z),homeRegion(a))
  }
})

test('A loud report scatters nearby animals immediately but preserves the selected counterattack and distant herds',()=>{
  for(const mode of ['hit','near miss']){
    const h=new Herd(),p=player(),a=h.animals[0]
    h.update(.1,p)
    const near=h.animals.filter(b=>b!==a&&dist(b,p)<70)
    const far=h.animals.filter(b=>dist(b,p)>90)
    const old=far.map(b=>[b.state,b.alert,b._hold])
    assert.ok(near.length>=6&&near.some(aquatic))
    h.startle(p.x,p.z,70,mode==='hit'?a:a.id)
    assert.equal(a.state,'graze')
    assert.ok(near.every(b=>b.state==='flee'&&b._hold===0))
    assert.deepEqual(far.map(b=>[b.state,b.alert,b._hold]),old)
    if(mode==='hit')assert.equal(h.hit(a,.01,p,true),false)
    else assert.ok(h.provoke(a,p))
    h.startle(p.x,p.z)
    assert.equal(a.state,'stalk')
    h.update(1.7,p)
    assert.equal(a.state,'charge')
    assert.ok(near.filter(b=>dist(p,b)>dist(p,b.home)+2).length>=6)
  }
})

test('The distant edge of the sound alerts listeners without disturbing a sleeping or unclaimed animal',()=>{
  const h=new Herd(),p=player(),[listener,asleep,fallen]=h.animals
  assert.ok(h.hit(asleep,4,p,false))
  assert.ok(h.hit(fallen,4,p,true))
  h.startle(listener.x-85,listener.z)
  assert.equal(listener.state,'alert')
  h.startle(asleep.x,asleep.z)
  assert.equal(asleep.state,'stasis')
  assert.equal(fallen.state,'fallen')
  assert.equal(asleep.remaining,90)
  assert.equal(fallen.remaining,240)
})
