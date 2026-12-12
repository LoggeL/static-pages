import {Herd,aquaticPopulations} from './animals.js'
import {validReport} from './impact.js'
import {biome,height} from './terrain.js'
import {species} from './species.js'
import {dist,wrap} from './math.js'

// The world and permanent profile have independent formats. A world can be
// rejected without losing the journal, purchases, settings or camp unlocks.
const version=2
const states=new Set(['graze','roam','alert','stalk','charge','recover','flee',
  'stasis','dazed','released','fallen','hidden'])
const timers=['readyIn','recharging','hintAge','ping','pingReady','traceTime','tagTime']
const fields=['yaw','speed','age','alert','call','strike','lean','progress','remaining',
  '_hold','_next','_known','_sense','_wild','_far','_shout','_step','_side','_swing',
  '_turn','_steer','_heading','_ignore','_pulse','_pack','_counter','_leash','_ready',
  '_nearest','_stalled']
const flags=['_seen','_hit','_tail','_detour','_bank']
const impactFields=['x','y','z','dx','dy','dz']

// A settled skeleton is optional. Invalid cached poses are re-simulated.
function cachedPose(rest){
  if(!(Array.isArray(rest)||ArrayBuffer.isView(rest))||!rest.length||rest.length>480)return
  const pose=Array.from(rest)
  if(pose.every(n=>Number.isFinite(n)&&Math.abs(n)<=600))return pose
}
// Copies only data, never meshes, input devices, callbacks or live references.
function animalRow(a){
  const fall=a.state==='fallen'&&a.fall
  const impulse=fall?impactFields.map(k=>fall[k]):null
  if(fall&&fall.speed!=null)impulse.push(fall.speed)
  return {
    kind:a.kind,group:a.group,slot:a.slot,generation:a.generation,
    x:a.x,z:a.z,size:a.size,rare:a.rare,state:a.state,
    values:fields.map(k=>a[k]??0),
    flags:flags.reduce((bits,k,i)=>bits+(a[k]?1<<i:0),0),
    target:[a._target.x,a._target.z],last:[a._last.x,a._last.z],
    fall:impulse,rest:cachedPose(fall?.rest)
  }
}
function printRow(f){
  return f?[f.id,f.animalId,f.x,f.z,f.yaw,f.age,f.side,f.size,!!f.pulse,!!f.read]:null
}
function hitRow([id,r]){
  const hit={id,generation:r.generation,pulses:r.pulses,range:r.range,alerted:!!r.alerted,tracked:!!r.tracked}
  if(r.epic!=null)hit.epic=!!r.epic
  if(r.level!=null)hit.level=r.level
  if(validReport(r.shots))hit.shots=structuredClone(r.shots)
  return hit
}
export function snapshot(g){
  const p=g.player,q=g.quad,h=g.herd
  if(!p||!(p.hp>0)||!h)return null
  return {
    version,t:g.t,ammo:g.ammo??5,
    player:{x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,hp:p.hp,stamina:p.stamina,
      energy:p.energy??1,low:p.low,crouch:p.crouch,exhausted:p.exhausted,
      timeSinceDamage:p.timeSinceDamage,binocular:p.binocular,zoom:p.zoom,
      tower:p.tower?.index??null},
    quad:q?.parked?{x:q.x,z:q.z,yaw:q.yaw,riding:q.riding,viewYaw:q.viewYaw,
      viewTilt:q.viewTilt,zoom:q.zoom,spin:q.spin,driveNoise:q.driveNoise}:null,
    timers:timers.map(k=>g[k]??0),
    herd:{seed:h.seed,rngSeed:h.rngSeed,elapsed:h.elapsed,nextTrack:h.nextTrack,safeZone:h.safeZone,
      nextCall:h.nextCall,invulnerable:h.invulnerable,attackAt:h.families.map(f=>f.attackAt),
      animals:h.animals.map(animalRow),tracks:h.tracks.map(printRow)},
    hits:Array.from(g.hitMeta,hitRow),marked:g.marked?.id??null,
    trace:printRow(g.trace),compactTrack:printRow(g.compactTrack)
  }
}

function requireValid(value){
  if(!value)throw new TypeError('Invalid world state')
}
function num(n,lo=-1e9,hi=1e9){
  requireValid(Number.isFinite(n)&&n>=lo&&n<=hi)
  return n
}
function int(n,lo=0,hi=Number.MAX_SAFE_INTEGER){
  requireValid(Number.isSafeInteger(n))
  return num(n,lo,hi)
}
function bool(b){requireValid(typeof b==='boolean');return b}
function list(a,lo,hi=lo){
  requireValid(Array.isArray(a)&&a.length>=lo&&a.length<=hi)
  return a
}
function position(o,limit=498){
  return {x:num(o.x,-limit,limit),z:num(o.z,-limit,limit)}
}
function target(a){
  list(a,2)
  return position({x:a[0],z:a[1]},550)
}
function loadAnimal(a,v){
  requireValid(a.kind===v.kind&&a.group===v.group&&a.slot===v.slot&&states.has(v.state))
  Object.assign(a,position(v))
  a.y=height(a.x,a.z)
  a.generation=int(v.generation)
  a.size=num(v.size,.6,1.4)
  if(species[a.kind].aquatic)a.y=-species[a.kind].waterline*a.size
  a.radius=species[a.kind].radius*a.size
  a.rare=bool(v.rare)
  a.state=v.state
  a.visible=v.state!=='hidden'
  list(v.values,fields.length)
  for(const [i,k] of fields.entries())a[k]=num(v.values[i])
  for(const k of ['alert','call','strike','progress'])num(a[k],0,1)
  num(a.speed,0,50);num(a.lean,-1,1);num(a.age,0)
  num(a.yaw,-7,7);num(a._heading,-32,32)
  requireValid(Math.abs(a._side)===1&&Math.abs(a._turn)===1)
  requireValid((a.state==='fallen'||a.state==='stasis')===(a.progress===1))
  // First saves used zero for carcasses and only _next for hidden animals.
  if(a.state==='fallen')a._next=a.remaining=num(a.remaining,0,240)||240
  else if(a.state==='hidden'){
    a.remaining=num(a.remaining,0,145)||Math.max(.01,Math.min(145,a._next))
    a._next=a.remaining
  }else if(a.state==='stasis')num(a.remaining,Number.MIN_VALUE,90)
  else requireValid(a.remaining===0)
  int(v.flags,0,(1<<flags.length)-1)
  for(const [i,k] of flags.entries())a[k]=!!(v.flags&(1<<i))
  a._target=target(v.target);a._last=target(v.last)
  if(v.fall!=null){
    requireValid(a.state==='fallen')
    list(v.fall,impactFields.length,impactFields.length+1)
    a.fall=Object.fromEntries(impactFields.map((k,i)=>[k,num(v.fall[i],-1024,1024)]))
    if(v.fall.length>impactFields.length)a.fall.speed=num(v.fall.at(-1),0,50)
    const rest=cachedPose(v.rest)
    if(rest)a.fall.rest=rest
  }
}
function animal(h,id){
  const a=h.animals[int(id,1,h.animals.length)-1]
  requireValid(a.id===id)
  return a
}
function loadPrint(h,row){
  list(row,10)
  const [id,animalId,x,z,yaw,age,side,size,pulse,read]=row
  const a=animal(h,animalId)
  int(id,1,h.nextTrack);position({x,z},512);num(yaw,-12,12)
  num(age,0,151);num(size,.6,1.4);requireValid(side===1||side===-1)
  return {id,animalId,kind:a.kind,x,z,y:height(x,z),yaw,age,side,size,pulse:bool(pulse),read:bool(read)}
}
function loadHerd(g,v,old){
  const seed=int(v.seed,0,0xffffffff)
  const {blocked,occluded,emit}=g.herd
  // Regenerate the same population first. The family list then points at the
  // actual animals, and an incompatible population can be rejected atomically.
  const h=new Herd({seed,blocked,occluded,emit})
  h.rngSeed=int(v.rngSeed,0,0xffffffff)
  h.elapsed=num(v.elapsed,0)
  h.safeZone=bool(v.safeZone??false)
  h.nextTrack=int(v.nextTrack);h.nextCall=num(v.nextCall)
  h.invulnerable=num(v.invulnerable,0,60)
  // The new water slots are appended. Retain the old land slots and their
  // exact generation, tracks and timers, creating only the missing swimmers.
  const extra=old?aquaticPopulations.length:0
  list(v.attackAt,h.families.length-extra);list(v.animals,h.animals.length-extra)
  v.attackAt.forEach((value,i)=>{h.families[i].attackAt=num(value,0)})
  v.animals.forEach((entry,i)=>loadAnimal(h.animals[i],entry))
  if(old)for(const a of h.animals.slice(v.animals.length))a.rare=false
  h.tracks.length=0
  let prev=0
  for(const row of list(v.tracks,0,340)){
    const f=loadPrint(h,row)
    requireValid(f.id>prev)
    h.tracks.push(f);prev=f.id
  }
  return h
}
function loadHits(h,hits){
  const map=new Map()
  for(const r of list(hits,0,h.animals.length)){
    const a=animal(h,r.id)
    requireValid(a.generation===r.generation&&!map.has(r.id))
    const record={generation:a.generation,pulses:int(r.pulses,1),range:num(r.range,0,1600),
      tracked:bool(r.tracked),alerted:bool(r.alerted)}
    if(r.epic!=null)record.epic=bool(r.epic)
    if(r.level!=null)record.level=int(r.level,1,5)
    if(validReport(r.shots)&&r.shots.length<=r.pulses)record.shots=structuredClone(r.shots)
    map.set(a.id,record)
  }
  for(const a of h.animals){
    if(a.state==='fallen'||a.state==='stasis')requireValid(map.has(a.id))
  }
  return map
}
function loadPlayer(g,v){
  const {x,z}=position(v)
  const tower=v.tower==null?null:g.campSystem.towers.find(t=>t.index===v.tower)
  if(v.tower!=null)requireValid(tower&&dist({x,z},tower.top)<.01)
  const ground=height(x,z)
  const swim=!tower&&ground< -1.03
  const y=tower?tower.top.y:Math.max(-1.06,ground)
  const crouch=bool(v.crouch)&&!swim,binocular=bool(v.binocular)
  requireValid([2,3,5,8,12].includes(v.zoom))
  return {x,z,y,yaw:num(v.yaw,-7,7),pitch:num(v.pitch,-1.5,1.5),
    hp:num(v.hp,Number.MIN_VALUE,100),stamina:num(v.stamina,0,100),energy:num(v.energy,0,1),
    low:bool(v.low),crouch,exhausted:bool(v.exhausted),timeSinceDamage:num(v.timeSinceDamage,0),
    binocular,optic:+binocular,zoom:v.zoom,tower,zone:biome(x,z),swim,water:y<-.073,
    eye:crouch?1.036:swim?1.572:1.718}
}
function loadQuad(q,p,v){
  if(v==null)return null
  const {x,z}=position(v,496.8),yaw=num(v.yaw,-7,7)
  // Check only static scenery here. A nearby moving animal must not invalidate
  // an otherwise safe parking spot that was valid when the player stopped.
  requireValid(q.passable(x,z,yaw,[]))
  const riding=bool(v.riding)
  if(riding)requireValid(!p.tower&&!p.swim&&dist({x,z},p)<.01)
  return {x,z,yaw,parked:true,riding,spin:num(v.spin,-7,7),zoom:num(v.zoom,.65,1.61),
    viewYaw:num(v.viewYaw,-4,4),viewTilt:num(v.viewTilt,-.2,1.1),driveNoise:num(v.driveNoise??0,-1,1)}
}
function decode(g,s){
  requireValid(s?.version===version||s?.version===1)
  const player=loadPlayer(g,s.player),quad=loadQuad(g.quad,player,s.quad)
  const herd=loadHerd(g,s.herd,s.version===1)
  // A read print can outlive the fixed-size renderer list. Keep the bookmark
  // without re-inserting an old print or issuing another discovery reward.
  const bookmark=row=>{
    if(row==null)return null
    const print=loadPrint(herd,row)
    return herd.tracks.find(f=>f.id===print.id)??print
  }
  list(s.timers,timers.length)
  const session={t:num(s.t,0),ammo:int(s.ammo,0,5),hitMeta:loadHits(herd,s.hits),
    trace:bookmark(s.trace),compactTrack:bookmark(s.compactTrack),
    marked:s.marked==null?null:animal(herd,s.marked)}
  timers.forEach((k,i)=>{session[k]=num(s.timers[i],0)})
  return {player,quad,herd,session}
}
export function restore(g,saved){
  let decoded
  try{decoded=decode(g,saved)}catch{return false}
  const {player,quad,herd,session}=decoded
  const {player:p,quad:q,herd:h}=g
  p.reset()
  Object.assign(p,player)
  q.reset()
  if(quad){
    Object.assign(q,quad)
    q.suspension(.016,true)
    if(q.riding){
      p.x=q.x;p.y=q.y;p.z=q.z;p.yaw=wrap(q.yaw+q.viewYaw)
      p.binocular=p.crouch=p.low=false;p.optic=0;p.eye=1.718
    }
  }
  for(const k of ['seed','rngSeed','elapsed','nextTrack','nextCall','invulnerable','safeZone'])h[k]=herd[k]
  h.animals.splice(0,h.animals.length,...herd.animals)
  h.tracks.splice(0,h.tracks.length,...herd.tracks)
  h.families=herd.families;h.player=p
  Object.assign(g,session)
  return true
}
