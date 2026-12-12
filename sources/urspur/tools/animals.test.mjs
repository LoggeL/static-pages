import test from 'node:test'
import assert from 'node:assert/strict'
import {Herd} from '../src/animals.js'
import {height, camps} from '../src/terrain.js'
import {ids, species} from '../src/species.js'

const player=(x=0,z=0,more={})=>({x,z,y:height(x,z),speed:0,noise:0,cover:0,crouch:false,...more})
const wind={x:0,z:1}
const close=(a,b)=>Math.abs(a-b)<1e-5
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('Seed, seven species, starter positions, route and one pale specimen',()=>{
  const h=new Herd({seed:361})
  assert.ok(h.animals.length>=45 && h.animals.length<=65)
  assert.deepEqual(new Set(h.animals.map(a=>a.kind)),new Set(ids))
  assert.equal(h.animals.filter(a=>a.rare).length,1)
  const [tri,brachio]=h.animals
  assert.deepEqual([tri.kind,tri.x,tri.z,tri.yaw],['tri',7,-22,-1.14])
  assert.deepEqual([brachio.kind,brachio.x,brachio.z],['brachio',-42,-78])
  const path=h.tracks.filter(t=>t.animalId===tri.id)
  assert.ok(path.length>7)
  assert.ok(dist(path[0],player())<3)
  assert.ok(dist(path.at(-1),tri)<2)
  assert.ok(path.every((t,i)=>!i||path[i-1].side!==t.side && path[i-1].age>t.age))
  const roster=()=>h.animals.map(a=>[a.id,a.kind,a.x,a.z,a.size,a.yaw,a.rare])
  const before=roster()
  h.update(92,player(),{x:0,z:-1})
  assert.deepEqual([tri.x,tri.z,tri.progress,tri.state],[7,-22,0,'graze'])
  h.reset()
  assert.deepEqual(roster(),before)
})

test('Charged pulse grants exactly one claim, no movement while in stasis',()=>{
  const h=new Herd()
  const a=h.animals[0], p=player()
  assert.equal(h.claim(a),false)
  assert.equal(h.hit(a,1.16,p),true)
  assert.equal(a.state,'stasis')
  assert.equal(a.remaining,90)
  assert.equal(h.hit(a,1.16,p),false)
  assert.equal(h.daze(a),false)
  h.scare(a.x,a.z,7)
  h.update(34,p,wind)
  assert.deepEqual([a.x,a.z,a.speed,a.state,a.progress],[7,-22,0,'stasis',1])
  assert.ok(close(a.remaining,56))
  assert.equal(h.claim(a),true)
  assert.equal(a.state,'released')
  assert.equal(h.claim(a),false)
  assert.equal(h.daze(a),false)
  assert.equal(h.hit(a,1.16,p),false)
  h.update(2,p,wind)
  assert.equal(a.state,'flee')
  h.update(3,p,wind)
  assert.ok(dist(a,p)>24)
})

test('A missed pickup expires and additional effects cannot stack',()=>{
  const events=[]
  const h=new Herd({emit:(e,d)=>events.push({e,d})})
  const a=h.animals[0]
  assert.equal(h.hit(a,.45,player()),false)
  assert.equal(a.state,'stalk')
  assert.equal(h.daze(a),true)
  assert.equal(h.daze(a),false)
  h.scare(a.x,a.z,8)
  h.update(3.9,player(),wind)
  assert.equal(a.state,'dazed')
  assert.ok(close(a.progress,.45))
  h.update(.1,player(),wind)
  assert.equal(a.state,'flee')
  assert.equal(h.daze(a),true)
  assert.equal(h.hit(a,.56,player()),true)
  h.update(90,player(),wind)
  assert.equal(a.state,'released')
  assert.equal(a.progress,0)
  assert.equal(h.claim(a),false)
  assert.equal(events.filter(x=>x.e==='wake'&&x.d.animal===a).length,1)
})

test('Species resistances determine number of pulses and partial charge decays over time',()=>{
  const h=new Herd()
  for(const kind of ids){
    const a=h.animals.find(b=>b.kind===kind)
    const count=Math.ceil(species[kind].resistance/1.16)
    for(let i=1;i<=count;i++)assert.equal(h.hit(a,1.16),i===count,kind)
    assert.equal(a.state,'stasis')
  }
  h.reset()
  const tri=h.animals[0]
  h.hit(tri,.55)
  h.update(4,player(),wind)
  assert.ok(h.tracks.some(t=>t.animalId===tri.id && t.pulse))
  h.update(15,player(),wind)
  assert.ok(close(tri.progress,.55))
  h.update(22,player(),wind)
  assert.equal(tri.progress,0)
})

test('Cover, sight lines, movement noise and wind all influence attention',()=>{
  const state=(crouch,cover,noise,z,wall)=>{
    const h=new Herd({occluded:()=>wall})
    h.update(2,player(7,-9,{crouch,cover,noise}),{x:0,z})
    return h.animals[0].state
  }
  assert.equal(state(true,.7,0,1,false),'graze')
  assert.equal(state(true,.7,0,-1,false),'flee')
  assert.equal(state(false,0,.3,1,false),'flee')
  assert.equal(state(false,0,0,1,true),'graze')
  assert.equal(state(true,.85,1,1,true),'flee')
})

test('Pack members coordinate and damage has a global cooldown',()=>{
  const strikes=[]
  const h=new Herd({emit:(e,d)=>{if(e==='attack')strikes.push({...d,time:h.elapsed})}})
  const a=h.animals.find(b=>b.kind==='raptor')
  const p=player(a.x,a.z+11,{speed:2,noise:.45})
  h.update(.02,p,wind)
  h.hit(a,.45,p)
  assert.ok(h.animals.some(b=>a.group===b.group&&a!==b&&b.alert>.7))
  h.update(13,p,wind)
  assert.ok(strikes.length>=1)
  for(const [i,s] of strikes.entries()){
    if(i>0)assert.ok(s.time-strikes[i-1].time>=1.36)
    assert.ok(s.damage>0 && s.damage<=34)
    assert.ok(close(Math.hypot(s.dx,s.dz),1))
  }
})

test('A blocked predator cannot hit through solid cover, or follow a visitor into camp',()=>{
  let attacks=0
  const h=new Herd({emit:(e)=>{if(e==='attack')attacks++},occluded:()=>true})
  const a=h.animals.find(a=>a.kind==='rex')
  const p=player(a.x,a.z+4,{noise:.9})
  h.update(.02,p,wind)
  h.hit(a,.45,p)
  h.update(12,p,wind)
  assert.equal(attacks,0)
  h.occluded=()=>false
  const c=camps[2]
  a.x=c.x
  a.z=c.z+10.5
  a.y=height(a.x,a.z)
  a.home={x:a.x,z:a.z}
  const sheltered=player(c.x,c.z+7,{noise:1})
  h.update(.02,sheltered,wind)
  h.hit(a,.45,sheltered)
  h.update(12,sheltered,wind)
  assert.equal(attacks,0)
})

test('A Stegosaurus turns its tail toward the player and a charge can be dodged',()=>{
  let tailContact=false, rexContact=false
  const h=new Herd({emit:(e,{animal:a,dx,dz})=>{
    if(e!=='attack')return
    if(a.kind==='stego')tailContact=dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw)<-.68
    if(a.kind==='rex')rexContact=true
  }})
  const stego=h.animals.find(a=>a.kind==='stego')
  const near=player(stego.x,stego.z+11,{speed:2,noise:.32,cover:.2})
  h.update(.02,near,wind)
  h.hit(stego,.45,near)
  h.update(7,near,wind)
  assert.ok(tailContact)
  h.reset()
  const rex=h.animals.find(a=>a.kind==='rex')
  const target=player(rex.x,rex.z+11,{speed:2,noise:.32})
  h.update(.02,target,wind)
  h.hit(rex,.45,target)
  for(let i=0;i<300&&rex.strike===0;i++)h.update(1/60,target,wind)
  assert.ok(rex.strike>0)
  h.update(.56,player(target.x+6,target.z),wind)
  assert.equal(rexContact,false)
})

test('All simulation states stay finite and respect obstacles, world edges and trail lifetime',()=>{
  const blocked=(x,z,r)=>Math.hypot(x-10,z+34)<7+r || Math.hypot(x-55,z-51)<9+r
  const h=new Herd({blocked,seed:55})
  const startIDs=new Set(h.tracks.map(t=>t.id))
  h.hit(h.animals[0],.46)
  for(let i=0;i<360;i++){
    const p=player(Math.sin(i/34)*208,Math.sin(i/66)*170,{speed:5,noise:.7})
    h.update(.5,p,wind)
    assert.ok(h.tracks.length<=340)
    for(const a of h.animals){
      assert.ok(Math.abs(a.x)<500 && Math.abs(a.z)<500)
      assert.ok(close(a.y,height(a.x,a.z)))
      assert.ok(!blocked(a.x,a.z,a.radius))
      assert.ok(Number.isFinite(a.yaw+a.lean+a.speed+a.alert+a.progress+a.age))
      assert.ok(a.alert>=0 && a.alert<=1)
      if(i%20===0)for(const b of h.animals){
        if(b.id>a.id)assert.ok(dist(a,b)>=a.radius+b.radius)
      }
    }
  }
  assert.equal(h.tracks.some(t=>startIDs.has(t.id)),false)
  assert.ok(h.tracks.every(t=>t.age<=150 && t.y>0 && close(t.y,height(t.x,t.z))))
})

test('Every species responds to a near miss and a non-terminal hit even under cover',()=>{
  for(const kind of ids)for(const mode of ['miss','partial','stasis-partial']){
    const hits=[]
    const h=new Herd({emit:(e,d)=>{if(e==='attack')hits.push({...d,time:h.elapsed})}})
    const a=h.animals.find(b=>b.kind===kind)
    const p=player(a.x,a.z+13,{crouch:true,cover:.8})
    const previous=dist(a,p)
    if(mode==='miss'){
      assert.equal(h.provoke(a,p),true)
      assert.equal(a.progress,0)
    }else{
      assert.equal(h.hit(a,.45,p,mode==='partial'),false)
      assert.ok(a.progress>0 && a.progress<1)
    }
    assert.equal(a.state,'stalk',kind)
    h.scare(a.x,a.z,7)
    h.update(.8,p,wind)
    assert.equal(a.state,'stalk')
    h.update(.4,p,wind)
    assert.equal(a.state,'charge',kind)
    h.scare(a.x,a.z,7)
    assert.equal(a.state,'charge')
    assert.equal(hits.length,0)
    for(let i=0;i<240&&!hits.some(e=>e.animal===a);i++)h.update(1/30,p,wind)
    const own=hits.find(e=>e.animal===a)
    assert.ok(own,kind+' '+mode)
    assert.ok(own.time>=1.4 && own.damage>0 && own.damage<40)
    assert.ok(dist(a,p)<previous)
  }
})

test('Introductory Triceratops retaliates from the first meadow and lets the player react',()=>{
  for(const mode of ['miss','partial']){
    const contacts=[]
    const h=new Herd({emit:(e,d)=>{if(e==='attack')contacts.push({...d,time:h.elapsed})}})
    const a=h.animals[0],p=player()
    if(mode==='miss')h.provoke(a,p)
    else h.hit(a,.45,p,true)
    h.update(2,p,wind)
    assert.equal(contacts.length,0)
    assert.equal(a.state,'charge')
    assert.ok(dist(a,p)<21)
    h.update(4,p,wind)
    assert.equal(contacts.length,1)
    assert.equal(contacts[0].animal,a)
    assert.ok(contacts[0].time>3 && contacts[0].time<6)
  }
})

test('A complete lethal pulse stays final until claimed, then repopulates the home range',()=>{
  const wake=[]
  const h=new Herd({emit:(e,d)=>{if(e==='wake')wake.push(d.animal)}})
  const p=player()
  const roster=ids.map(kind=>h.animals.find(a=>a.kind===kind))
  const old=roster.map(a=>({x:a.x,z:a.z,id:a.id}))
  for(const a of roster){
    assert.equal(h.hit(a,.42,p,true),false)
    assert.equal(h.hit(a,species[a.kind].resistance,p,true),true)
    assert.equal(a.state,'fallen')
    assert.equal(a.speed,0)
    assert.equal(a.visible,true)
    assert.equal(a.remaining,0)
    assert.equal(h.provoke(a,p),false)
    assert.equal(h.daze(a),false)
    assert.equal(h.hit(a,1.16,p,false),false)
  }
  h.scare(0,0,500)
  h.update(152,p,wind)
  assert.equal(wake.length,0)
  for(const [i,a] of roster.entries()){
    assert.equal(dist(a,old[i]),0)
    assert.equal(a.state,'fallen')
    assert.equal(h.claim(a),true)
    assert.equal(h.claim(a),false)
    assert.equal(a.state,'hidden')
    assert.equal(a.visible,false)
    assert.equal(h.daze(a),false)
    assert.equal(h.provoke(a,p),false)
    assert.equal(h.hit(a,1.16,p,true),false)
    assert.equal(h.tracks.some(t=>t.animalId===a.id),false)
  }
  h.update(63,p,wind)
  assert.ok(roster.every(a=>a.state==='hidden'))
  const seen=new Set()
  for(let i=0;i<36;i++){
    h.update(1,p,wind)
    for(const [index,a] of roster.entries()){
      if(!a.visible || seen.has(a))continue
      seen.add(a)
      assert.ok(dist(a,old[index])>=18)
      assert.ok(dist(a,p)>=25)
      assert.ok(dist(a,a.home)<=55)
      assert.equal(a.generation,1)
      assert.equal(a.state,'graze')
      assert.equal(a.progress,0)
      assert.equal(a.id,old[index].id)
      assert.equal(a.visible,true)
    }
  }
  assert.equal(seen.size,roster.length)
  assert.equal(wake.length,0)
})

test('A sweet daze stops a counter, while an actual follow-up pulse interrupts the daze',()=>{
  const contacts=[]
  const h=new Herd({emit:(e,d)=>{if(e==='attack')contacts.push(d)}})
  const a=h.animals[0],p=player()
  h.provoke(a,p)
  h.update(3.8,p,wind)
  assert.equal(a.state,'charge')
  assert.equal(h.daze(a),true)
  assert.equal(h.provoke(a,p),false)
  h.scare(a.x,a.z,10)
  h.update(2.4,p,wind)
  assert.equal(a.state,'dazed')
  assert.equal(contacts.length,0)
  assert.equal(h.hit(a,.48,p,true),false)
  assert.equal(a.state,'stalk')
  h.update(1,p,wind)
  assert.equal(a.state,'charge')
  assert.equal(h.hit(a,.56,p,true),true)
  h.update(6,p,wind)
  assert.equal(a.state,'fallen')
  assert.equal(contacts.length,0)
})

test('Predators stalk and attack without an initial pulse',()=>{
  for(const kind of ['raptor','rex','spino']){
    const attacks=[]
    const h=new Herd({emit:(e,d)=>{if(e==='attack')attacks.push(d.animal)}})
    const a=h.animals.find(b=>b.kind===kind)
    h.update(11,player(a.x,a.z+12,{speed:4,noise:.72}),wind)
    assert.ok(attacks.some(b=>b.kind===kind),kind)
  }
})

test('A small pursuing dinosaur cannot strike across the deep river',()=>{
  let actor,attacks=0,stopped=false,rushed=false
  const h=new Herd({emit:(e,d)=>{
    if(e==='attack'&&actor===d.animal)attacks++
  }})
  actor=h.animals.find(b=>b.kind==='raptor')
  actor.x=140.745
  actor.z=152.783
  actor.y=height(actor.x,actor.z)
  const p=player(actor.x,actor.z+45,{crouch:true,cover:.8})
  h.hit(actor,.45,p,true)
  for(let i=0;i<20;i++){
    h.update(1,p)
    assert.ok(actor.y>=-.36)
    if(actor.state==='charge' && actor.speed>4)rushed=true
    if(rushed && actor.speed<.1)stopped=true
  }
  assert.ok(rushed && stopped)
  assert.equal(attacks,0)
})
