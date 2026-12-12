import test from 'node:test'
import assert from 'node:assert/strict'
import {data,collect,contracts,version} from '../src/expedition.js'
import {ids,species} from '../src/species.js'
import {ranks,gearOf,tierFor,canHunt,upgrade,bounty,highlights,crystalPower} from '../src/progression.js'

const v1='urspur.nebeltal.profile.v1',current='urspur.nebeltal.profile.v2'

// Two entries serialized by the seven-species v1 build after a successful
// collection in each mode. The old profile stored no item IDs or currency.
function legacy(){
  const empty=()=>({count:0,best:0,distance:0,rare:0,largest:0,lethal:0})
  const profile={
    version:1,score:1233,walked:0,driven:0,playtime:0,total:2,shots:2,hits:2,
    quiet:1,rare:0,lethal:1,unlocked:[0],observed:[],traces:0,bears:[],
    seen:['tri','raptor'],rewards:['begin','hunter'],saved:true,lastCamp:0,waypoint:null,
    trophies:[
      {kind:'raptor',rare:false,lethal:false,tier:2,quiet:false,score:307,range:33,pulses:1,tracked:false,mass:58,place:'Breittal',time:'07:25',newBest:true},
      {kind:'tri',rare:false,lethal:true,tier:3,quiet:true,score:426,range:23,pulses:1,tracked:true,mass:7400,place:'Bernsteinsee',time:'07:25',newBest:true}
    ],
    hour:7.43,downs:0,records:{
      tri:{count:1,best:426,distance:23,rare:0,largest:7400,lethal:1},
      para:empty(),stego:empty(),
      raptor:{count:1,best:307,distance:33,rare:0,largest:58,lethal:0},
      rex:empty(),brachio:empty(),spino:empty()
    }
  }
  const settings={quality:2,fov:66,sensitivity:1,motion:56,invert:false,volume:.61,music:.38,tips:true,hud:true,mode:'stasis',auto:true}
  return {profile,settings}
}

function browser(t,old=null){
  const files=new Map()
  if(old)files.set(v1,JSON.stringify(old))
  const storage={
    blockRead:false,blockWrite:false,
    getItem(key){
      if(this.blockRead)throw Error('Storage disabled')
      return files.get(key)??null
    },
    setItem(key,value){
      if(this.blockWrite)throw Error('QuotaExceededError')
      files.set(key,String(value))
    },
    removeItem(key){files.delete(key)}
  }
  for(const [key,value] of Object.entries({localStorage:storage,matchMedia:()=>({matches:false})})){
    const saved=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if(saved)Object.defineProperty(globalThis,key,saved)
      else delete globalThis[key]
    })
  }
  return storage
}

function record(profile,kind='hypsi',{rare=false,state='fallen',...details}={}){
  const animal={kind,rare,state,size:1,x:2.2,z:-11.6}
  const stats={range:12,pulses:1,alerted:false,tracked:true,level:profile.level,...details}
  return collect(profile,animal,stats,7.43)
}

test('Fresh profiles unlock only the two small species. Each later rank adds the advertised species',t=>{
  browser(t)
  const p=data().profile
  assert.equal(p.version,version)
  assert.deepEqual([p.level,p.marks,p.total,p.featured],[1,0,0,null])
  const unlocks=[['hypsi','raptor'],['para','plesio'],['tri','stego'],['brachio','spino','mosa'],['rex']]
  assert.equal(ranks.length,5)
  assert.deepEqual(new Set(unlocks.flat()),new Set(ids))
  assert.deepEqual(Object.keys(p.records).sort(),[...ids].sort())
  for(let i=0;i<unlocks.length;i++){
    const level=i+1
    assert.deepEqual(ranks[i].species,unlocks[i])
    assert.equal(gearOf({level}),ranks[i])
    assert.equal(canHunt({level},'unknown'),false)
    for(let j=0;j<unlocks.length;j++){
      for(const id of unlocks[j]){
        assert.equal(tierFor(id),j+1,id)
        assert.equal(canHunt({level},id),j<=i,id+' at level '+level)
      }
    }
  }
})

test('A complete campaign with ordinary finds survives a save and reload after each purchase',t=>{
  browser(t)
  let d=data()
  d.profile.saved=true
  const stages=['hypsi','para','stego','spino']
  for(let i=0;i<stages.length;i++){
    const p=d.profile,id=stages[i]
    assert.equal(p.level,i+1)
    assert.equal(canHunt(p,id),true)
    for(let n=0;n<3;n++){
      assert.equal(upgrade(p),false)
      record(p,id)
    }
    const before=structuredClone(p)
    assert.equal(upgrade(p),true)
    assert.equal(p.level,before.level+1)
    assert.equal(p.marks,before.marks-ranks[i+1].price)
    assert.deepEqual(p.trophies,before.trophies)
    assert.deepEqual(p.records,before.records)
    assert.equal(p.score,before.score)
    d.award()
    d.save()
    d=data()
    assert.deepEqual(d.profile,p)
  }
  const p=d.profile
  assert.deepEqual([p.level,p.total,p.marks],[5,12,2])
  assert.equal(canHunt(p,'rex'),true)
  const item=record(p,'rex',{pulses:4,epic:true})
  assert.deepEqual([item.serial,item.level,item.reward,p.epic,p.marks],[13,5,10,1,12])
  const before=structuredClone(p)
  assert.equal(upgrade(p),false)
  assert.deepEqual(p,before)
  const awarded=d.award()
  assert.ok(awarded.some(c=>c.id==='ridge'))
  assert.deepEqual(d.award(),[])
  d.save()
  assert.deepEqual(data().profile,p)
})

test('Repeated common starter finds suffice even without rare finds, quest points or predators',t=>{
  browser(t)
  const p=data().profile
  const total=ranks.reduce((n,r)=>n+r.price,0)
  assert.deepEqual(ranks.map(r=>r.price),[0,3,7,12,18])
  assert.equal(total,40)
  for(let i=0;i<total;i++){
    assert.ok(canHunt(p,'hypsi'))
    record(p)
    if(p.marks===ranks[p.level].price)assert.ok(upgrade(p))
  }
  assert.equal(p.level,5)
  assert.equal(p.marks,0)
  assert.equal(p.total,40)
  assert.equal(p.records.hypsi.count,40)
  assert.deepEqual(p.seen,['hypsi'])
})

test('Previously purchased v2 ranks and unspent marks survive the price change',t=>{
  const files=browser(t)
  const old=data()
  old.profile.saved=true
  const p=old.profile
  // Model the old seven-find campaign, reloading at each historical purchase.
  for(const [id,count,price] of [['hypsi',1,1],['para',2,4],['stego',2,8],['spino',2,12]]){
    for(let i=0;i<count;i++)record(p,id)
    p.marks-=price
    p.level++
    files.setItem(current,JSON.stringify({profile:p,settings:old.settings,world:null}))
    const restored=data()
    assert.deepEqual(restored.profile,p)
    assert.equal(upgrade(restored.profile),false)
    restored.save()
    assert.deepEqual(data().profile,p)
  }
  assert.deepEqual([p.level,p.total,p.marks],[5,7,2])
  assert.ok(canHunt(data().profile,'rex'))
})

test('A rejected upgrade is atomic and neither points nor invalid balances can fund a purchase',t=>{
  browser(t)
  const p=data().profile
  p.score=99999
  for(const marks of [-1,0,.5,1,1.5,2,NaN,Infinity,'4',null]){
    p.marks=marks
    const before=structuredClone(p)
    assert.equal(upgrade(p),false)
    assert.deepEqual(p,before)
  }
})

test('Resistance and game power are balanced for the starter and the final boss',()=>{
  assert.ok(crystalPower({level:1},12)>=species.hypsi.resistance)
  assert.ok(crystalPower({level:1},12)<species.raptor.resistance)
  assert.equal(Math.ceil(species.rex.resistance/crystalPower({level:5},24)),4)
  for(let i=0;i<ranks.length;i++){
    const level=i+1,r=ranks[i]
    assert.ok(crystalPower({level},r.reach)>0)
    assert.ok(crystalPower({level},r.reach)<=crystalPower({level},0))
    for(const id of r.species){
      assert.ok(Math.ceil(species[id].resistance/crystalPower({level},r.reach))<=5,id)
    }
    if(i>0){
      const last=ranks[i-1]
      assert.ok(r.reach>last.reach&&r.zoom>last.zoom&&r.force>last.force&&r.delay<last.delay)
    }
  }
})

test('Stasis grants currency and a specimen. Rare finds double the marks without incrementing lethal totals',t=>{
  browser(t)
  const d=data(),p=d.profile
  for(const id of ids)assert.equal(bounty(id,true),2*bounty(id,false),id)
  const first=record(p,'hypsi',{state:'stasis',rare:true,epic:true})
  assert.deepEqual([p.total,p.rare,p.lethal,p.marks,p.epic],[1,1,0,2,1])
  assert.deepEqual([first.lethal,first.reward,first.rare,first.serial],[false,2,true,1])
  assert.equal(p.records.hypsi.lethal,0)
  const later=record(p,'hypsi',{range:14,alerted:true})
  assert.deepEqual([p.total,p.rare,p.lethal,p.marks,p.epic],[2,1,1,3,1])
  assert.deepEqual([p.records.hypsi.distance,p.records.hypsi.best],[14,first.score])
  assert.equal(later.newBest,false)
  d.save()
  assert.deepEqual(data().profile.trophies,[later,first])
})

test('Migrating the seven-species v1 profile credits past finds once, preserving both original trophies',t=>{
  const old=legacy()
  browser(t,old)
  const d=data(),p=d.profile
  assert.equal(p.version,version)
  assert.deepEqual([p.level,p.marks,p.score,p.saved],[1,5,1233,true])
  assert.equal(p.records.hypsi.count,0)
  for(const [id,rec] of Object.entries(old.profile.records))assert.deepEqual(p.records[id],rec)
  assert.deepEqual(p.trophies,[
    {...old.profile.trophies[0],serial:2,reward:2},
    {...old.profile.trophies[1],serial:1,reward:3}
  ])
  for(const [key,value] of Object.entries(old.settings))assert.equal(d.settings[key],value)
  assert.equal(d.settings.cinema,'epic')
  assert.equal(d.settings.frights,true)
  assert.deepEqual(d.award(),[])
  assert.equal(upgrade(p),true)
  assert.equal(upgrade(p),false)
  d.save()
  const next=data()
  assert.deepEqual([next.profile.level,next.profile.marks],[2,2])
  assert.deepEqual(next.profile.trophies,p.trophies)
  const found=record(next.profile,'hypsi')
  assert.equal(found.serial,3)
  next.save()
  assert.equal(data().profile.marks,3)
})

test('A damaged current save cannot hide a valid v1 collection',t=>{
  const old=legacy(),files=browser(t,old)
  const badEntry={profile:{version:2,records:{hypsi:{count:11}},trophies:[null]}}
  for(const damaged of ['{','{}','{"profile":{"version":2,"records":{}}}',JSON.stringify(badEntry)]){
    files.setItem(current,damaged)
    const d=data()
    assert.equal(d.storage,true)
    assert.deepEqual([d.profile.total,d.profile.marks],[2,5])
    assert.equal(d.profile.records.hypsi.count,0)
    assert.equal(d.settings.mode,old.settings.mode)
    assert.equal(upgrade(d.profile),true)
    d.save()
    assert.deepEqual(data().profile,d.profile)
    assert.equal(files.getItem(v1),JSON.stringify(old))
  }
})

test('A completed seven-species contract retains its points and leaves the new eighth species to find',t=>{
  const old=legacy()
  for(const rec of Object.values(old.profile.records))rec.count=1
  old.profile.total=7
  old.profile.rewards.push('heavy','ridge','every')
  browser(t,old)
  const d=data(),p=d.profile,all=contracts.find(c=>c.id==='every')
  assert.equal(p.score,old.profile.score)
  assert.equal(all.value(p),7)
  assert.equal(p.rewards.includes(all.id),false)
  assert.ok(p.rewards.includes('seven'))
  assert.deepEqual(d.award(),[])
  d.save()
  const next=data()
  const item=record(next.profile,'hypsi')
  assert.deepEqual(next.award().map(o=>o.id),['every'])
  assert.equal(next.profile.score,old.profile.score+item.score+all.bonus)
  assert.deepEqual(data().award(),[])
})

test('Migration credits even old records outside the 60-item v1 trophy window, including rare bonuses',t=>{
  const old=legacy()
  old.profile.total=75
  old.profile.rare=3
  old.profile.lethal=74
  Object.assign(old.profile.records.tri,{count:74,lethal:74,rare:3})
  while(old.profile.trophies.length<60)old.profile.trophies.push({...old.profile.trophies[1]})
  browser(t,old)
  const d=data(),p=d.profile
  assert.equal(p.marks,(74+3)*3+2)
  assert.deepEqual([p.trophies.length,p.trophies[0].serial,p.trophies.at(-1).serial],[60,75,16])
  assert.equal(record(p).serial,76)
  d.save()
  assert.deepEqual(data().profile,p)
})

test('Long collections preserve older trophies, their display pose and the favourite by serial',t=>{
  browser(t)
  const d=data(),p=d.profile
  const favourite=record(p,'hypsi')
  favourite.pose=2
  p.featured=favourite.serial
  for(let i=0;i<100;i++)record(p)
  assert.ok(upgrade(p))
  d.save()
  const copy=data().profile
  assert.equal(copy.trophies.length,101)
  assert.equal(new Set(copy.trophies.map(o=>o.serial)).size,101)
  assert.deepEqual(copy.trophies.find(o=>o.serial===copy.featured),favourite)
  assert.deepEqual(copy.trophies.at(-1),favourite)
})

test('The original eight land species retain their achievement independently of the new aquatic pair',t=>{
  browser(t)
  const d=data(),p=d.profile
  const all=contracts.find(c=>c.id==='every')
  assert.equal(all.goal,ids.filter(id=>!species[id].aquatic).length)
  for(const id of ids.filter(id=>id!=='hypsi'))record(p,id)
  d.award()
  assert.ok(!p.rewards.includes(all.id))
  const before=p.score
  const item=record(p)
  assert.deepEqual(d.award().map(o=>o.id),['every'])
  assert.equal(p.score,before+item.score+all.bonus)
  assert.deepEqual(data().award(),[])
})

test('The three cinematic preferences distinguish routine repeats, first finds, bosses and exceptional events',t=>{
  browser(t)
  const d=data(),p=d.profile
  const basic={pulses:1,range:12,tracked:false,alerted:false}
  const active=(kind,extra={},rare=false,mode='epic')=>highlights(mode,p,{kind,rare},{...basic,...extra})
  assert.equal(active('hypsi'),true)
  record(p)
  assert.equal(active('hypsi'),false)
  assert.equal(active('raptor'),true)
  assert.equal(active('hypsi',{range:44}),false)
  assert.equal(active('hypsi',{range:45}),true)
  assert.equal(active('hypsi',{tracked:true}),true)
  assert.equal(active('hypsi',{tracked:true,alerted:true}),false)
  assert.equal(active('hypsi',{tracked:true,pulses:2}),false)
  assert.equal(active('hypsi',{},true),true)
  record(p,'rex')
  assert.equal(active('rex'),true)
  assert.equal(active('rex',{},true,'off'),false)
  assert.equal(active('hypsi',{},false,'all'),true)
  for(const cinema of ['off','all','epic']){
    d.settings.cinema=cinema
    d.settings.frights=false
    d.save()
    const restored=data()
    assert.equal(restored.settings.cinema,cinema)
    assert.equal(restored.settings.frights,false)
  }
})

test('Game state and wallet persist together across snapshots and frozen scenes',t=>{
  browser(t)
  const d=data()
  d.profile.saved=true
  const world={t:7,ammo:2,state:[2,4,8]}
  d.capture=()=>world
  record(d.profile)
  record(d.profile,'raptor')
  d.save()
  assert.deepEqual(data().world,world)
  d.capture=()=>undefined
  assert.ok(upgrade(d.profile))
  d.save()
  const loaded=data()
  assert.deepEqual(loaded.world,world)
  assert.deepEqual([loaded.profile.level,loaded.profile.marks],[2,0])
  d.capture=()=>null
  d.save()
  assert.equal(data().world,null)
  assert.equal(data().profile.level,2)
})

test('A temporary storage failure retains the old disk save, the new session and a retry path',t=>{
  const files=browser(t)
  const d=data()
  record(d.profile)
  record(d.profile,'raptor')
  d.save()
  const previous=files.getItem(current)
  files.blockWrite=true
  assert.equal(upgrade(d.profile),true)
  const found=record(d.profile,'para')
  d.save()
  assert.equal(d.storage,false)
  assert.equal(files.getItem(current),previous)
  assert.equal(data().profile.level,1)
  assert.equal(d.profile.level,2)
  assert.equal(d.profile.trophies[0],found)
  files.blockWrite=false
  d.save()
  assert.equal(d.storage,true)
  assert.deepEqual(data().profile,d.profile)
})

test('Browsers that disallow storage still support a complete in-memory session',t=>{
  const files=browser(t)
  files.blockRead=files.blockWrite=true
  const d=data()
  assert.equal(d.storage,false)
  record(d.profile)
  record(d.profile,'raptor')
  assert.ok(upgrade(d.profile))
  d.save()
  assert.equal(d.storage,false)
  assert.deepEqual([d.profile.level,d.profile.marks,d.profile.total],[2,0,2])
})

test('An explicit reset clears v1, current collection and world while retaining preferences',t=>{
  const files=browser(t,legacy())
  const d=data(),p=d.profile
  d.settings.cinema='off'
  d.capture=()=>({ammo:3})
  d.save()
  assert.deepEqual(data().world,{ammo:3})
  d.clear()
  const next=data()
  assert.equal(files.getItem(v1),null)
  assert.equal(next.world,null)
  assert.equal(next.settings.cinema,'off')
  assert.equal(next.settings.mode,'stasis')
  assert.equal(p,d.profile)
  assert.deepEqual(next.profile,p)
  assert.deepEqual([p.saved,p.total,p.level,p.marks,p.trophies],[false,0,1,0,[]])
})
