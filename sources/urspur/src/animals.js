import {clamp, damp, mix, rand, smooth, TAU, wrap} from './math.js'
import {species} from './species.js'
import {height, camps, biome} from './terrain.js'
import {hullGap,snoutRange,turnRadius} from './swim-space.js'

// Each water territory owns one slot, always appended to keep existing
// journals, active hunts and track IDs valid when adding the new species.
export const aquaticPopulations=[
  ['plesio',-23,-52,1,1.24,2.4], ['plesio',-258,155,1,-1.24],
  ['plesio',191,211,1,.62], ['plesio',-218,-283,1,1.86],
  ['plesio',255,50,1,2.26],
  ['mosa',-145,-121,1,.91], ['mosa',-337,-343,1,1.03], ['mosa',-378,-178,1,-1.86]
]

// The open lake shores refill first. The same species takes longer to
// reach isolated forest ponds, marshes and the high ridge. The clock follows
// the home range even after a chase that ended in another district.
const regionDelay={lake:0,valley:3,forest:6,swamp:9,ridge:11}
export const homeRegion=a=>biome(a.home.x,a.home.z)
export function respawnWindow(a){
  const delay=regionDelay[homeRegion(a)]
  if(a.kind==='rex')return [110,145]
  if(a.kind==='hypsi')return [30+delay,44+delay]
  if(a.kind==='mosa')return [61+delay,74+delay]
  return [50+delay,74+delay]
}

// Entries with a facing direction stage the opening meadow and the hidden
// ridge clearing. Elsewhere these waypoints mark the centres of home ranges.
// Fields: kind, x, z, group size, optional yaw and initial grazing time.
const populations = [
  ['hypsi',2.2,-11.6,1,-1.19,1e6],
  ['tri',7,-22,1,-1.14,1e6], ['brachio',-42,-78,1,1.19,47],
  ['hypsi',-4.9,-19.2,1,1.13,27], ['hypsi',10.6,-17.8,1,-1.64,41],
  ['hypsi',9.4,-29,1,1.29,33], ['hypsi',18,-36,1,-.97,24],
  ['hypsi',19,10,1,2.13,23],
  ['hypsi',-51,10,2],        ['hypsi',-282,217,2],    ['hypsi',282,194,2],
  ['hypsi',-313,-268,2],     ['hypsi',268,-242,2],
  ['para', 44,-82,4],        ['para',-138,22,3],       ['para', 16,-194,3],
  ['tri', 62,62,3],          ['tri',-155,-225,2],      ['tri',-94,186,3],
  ['stego', -76,97,2],       ['stego',-280,210,3],     ['stego',-360,54,2],
  ['stego',-154,307,2],      ['stego',-184,99,2],
  ['raptor',153,146,3],      ['raptor',303,86,3],      ['raptor',45,255,4],
  ['raptor',-118,312,3],     ['raptor', 145,0,3],
  ['rex',236,-307,1,1.37],
  ['brachio',-48,-238,2],    ['brachio',-223,42,1],    ['brachio',-290,293,1],
  ['spino',-184,-215,1],     ['spino',-392,-245,1],    ['spino',-303,-95,1],
  ['para', 304,274,3],       ['tri',207,53,2],         ['tri',145,326,2],
  ...aquaticPopulations
]

// Fictional pulse mechanics, locomotion and behaviour, all in seconds/metres.
// A short turning radius lets the small Deinonychus weave among the shrubs.
const behavior = {
  hypsi:  {turn:4.7,  depth:.29, stride:.85,  reach:1.26, damage:8},
  tri:    {turn:1.75, depth:.49, stride:1.65, reach:3.85, damage:22},
  para:   {turn:2.1,  depth:.48, stride:1.81, reach:3.26, damage:16},
  stego:  {turn:1.5,  depth:.48, stride:1.48, reach:5.1, damage:19},
  brachio:{turn:.9,   depth:2.5, stride:3.17, reach:5.7, damage:30},
  rex:    {turn:1.89, depth:.9,  stride:2.6,  reach:4.8,  damage:100},
  spino:  {turn:1.8,  depth:1.3, stride:2.1,  reach:5.5,  damage:28},
  raptor: {turn:4.3,  depth:.36, stride:1.14, reach:1.96, damage:14},
  plesio: {turn:1.83, damage:13},
  mosa:   {turn:1.31, damage:36}
}

const sq = (x,z)=>x*x+z*z
const distance = (a,b)=>Math.sqrt(sq(a.x-b.x,a.z-b.z))
const passive = a=>a.state==='graze'||a.state==='roam'
const free = a=>a.visible && a.state!=='stasis' && a.state!=='released' && a.state!=='fallen'
const campNear = (x,z,r)=>camps.some(c=>sq(c.x-x,c.z-z)<r*r)
const STASIS = 90, PICKUP = 240, TRACE_TTL = 150, TRACE_LIMIT = 340
const noWind = {x:0,z:0}

// Test a turning circle, not just the centre. Both the tip of a long tail
// and the front paddles must stay clear of a bank as the swimmer pivots.
const circle=Array.from({length:8},(_,i)=>[Math.cos(i*TAU/8),Math.sin(i*TAU/8)])
function canFloat(kind,size,x,z){
  const bottom=-species[kind].waterline*size-.08
  if(height(x,z)>bottom)return false
  const r=turnRadius(kind,size)
  for(const [dx,dz] of circle)if(height(x+r*dx,z+r*dz)>bottom)return false
  return true
}

// Keep a school in the same body of water and never let a bite pass
// through a strip of dry ground, even if the player is in water beyond it.
function continuousWater(from,x,z,depth){
  const steps=Math.ceil(Math.hypot(x-from.x,z-from.z))
  for(let i=1;i<=steps;i++){
    if(height(mix(from.x,x,i/steps),mix(from.z,z,i/steps))>-depth)return false
  }
  return true
}

/**
 * Simulation independent of rendering. Terrestrial animals stand on the terrain.
 * Swimmers hang below the water plane according to their waterline and scale.
 * Dinosaur yaw is measured from local +Z, wind points downwind.
 * blocked(x,z,r) handles solid scenery, occluded(from,to) takes absolute eyes.
 * Consumers may retain animals/tracks arrays. A reset replaces their contents.
 * emit(type,data) reports call, alert, attack, wake, recovered, expired and respawn.
 * remaining counts down the current stasis, pickup or repopulation window.
 */
export class Herd {
  constructor({emit=()=>{}, blocked=()=>false, occluded=()=>false, seed=1091}={}){
    this.emit=emit
    this.blocked=blocked
    this.occluded=occluded
    this.seed=seed
    this.animals=[]
    this.tracks=[]
    this.reset()
  }

  // math.rand advances its 32-bit state once for each sample. Restoring this
  // cursor resumes the stream without replaying the entire saved expedition.
  get rngSeed(){return this._rngSeed}
  set rngSeed(value){
    this._rngSeed=value>>>0
    const next=rand(this._rngSeed)
    this.rng=()=>{
      this._rngSeed=(this._rngSeed+0x6D2B79F5)>>>0
      return next()
    }
  }

  reset(){
    this.rngSeed=this.seed
    this.animals.length=this.tracks.length=0
    this.elapsed=this.invulnerable=this.nextCall=this.nextTrack=0
    this.safeZone=false
    this.families=[]
    this.player={x:0,y:height(0,0),z:0}
    for(const [kind,x,z,n,yaw,hold] of populations){
      const group=this.families.length
      const family={x,z,members:[],attackAt:0}
      this.families.push(family)
      for(let i=0;i<n;i++)this.spawn(kind,family,group,i,yaw,hold)
    }
    // A single pale giant or herd member makes every reserve worth exploring.
    const variants=this.animals.filter(a=>a.id>3&&a.kind!=='rex')
    if(variants.length)variants[Math.floor(this.rng()*variants.length)].rare=true
    for(const a of this.animals)this.initialTracks(a)
    return this
  }

  spawn(kind,family,group,slot,yaw,hold=0){
    const s=species[kind], rng=this.rng
    const id=this.animals.length+1, fixed=yaw!==undefined
    const size=kind==='rex'?1.115:group<3?1:mix(.86,1.14,rng())
    const radius=s.radius*size, home={x:family.x,z:family.z}
    let {x,z}=home
    if(!fixed || (group>=3 && this.blocked(x,z,radius+.25)) ||
         (s.aquatic && !canFloat(kind,size,x,z))){
      // A retry ring absorbs changes in the procedural tree and rock scatter.
      for(let k=0;;k++){
        if(k===200)return // avoid embedding an animal in an obstructed reserve
        const angle=rng()*TAU
        const reach=(k===0&&slot===0)?0:(6+Math.sqrt(rng())*(9+k*.42))
        x=home.x+Math.sin(angle)*reach
        z=home.z+Math.cos(angle)*reach
        const y=height(x,z)
        if(this.blocked(x,z,radius+.45) || campNear(x,z,17))continue
        if(s.aquatic){
          if(!canFloat(kind,size,x,z)||!continuousWater(home,x,z,s.waterline*size))continue
        }else if(y<.08 || Math.abs(y-height(x+2,z))>1.1 || Math.abs(y-height(x,z+2))>1.1)continue
        if(this.animals.some(b=>sq(x-b.x,z-b.z)<(s.radius+species[b.kind].radius+4)**2))continue
        break
      }
    }
    const a={
      id,kind,x,z,y:s.aquatic?-s.waterline*size:height(x,z),yaw:yaw??rng()*TAU,
      group,slot,home,size,rare:false,radius,state:'graze',speed:0,age:0,visible:true,generation:0,
      alert:0,call:0,strike:0,lean:0,progress:0,remaining:0,
      _hold:hold,_next:rng()*10+1,
      _target:{x,z},_last:{x,z},_known:0,_seen:false,
      _sense:rng()*.16,_wild:id*.021,_far:0,_shout:1+rng()*30,
      _step:0,_side:rng()<.5?1:-1,
      _swing:0,_hit:false,_turn:rng()<.5?1:-1,_steer:0,
      _heading:0,_ignore:0,_pulse:0,_pack:0,_counter:0,_leash:0,_ready:0
    }
    this.animals.push(a)
    family.members.push(a)
  }

  initialTracks(a){
    if(species[a.kind].aquatic)return
    // Leave a curving trail onto the first meadow, ending at the starter.
    const first=a.id===1&&a.generation===0, length=first?12:7
    let x=a.x,z=a.z,angle=a.yaw
    const stride=behavior[a.kind].stride*a.size
    // A replacement on the shore should leave prints on land. Pick a clear
    // approach instead of extrapolating its track backwards into deep water.
    if(a.generation>0 && a.y>.05){
      const start=angle
      let longest=0
      for(let i=0;i<12 && longest<length;i++){
        const yaw=start+TAU*i/12
        let n=0
        for(let j=1;j<=length;j++){
          const u=x-Math.sin(yaw)*j*stride,v=z-Math.cos(yaw)*j*stride
          if(height(u,v)<.12||this.blocked(u,v,a.radius))break
          n++
        }
        if(n>longest){a.yaw=angle=yaw;longest=n}
      }
    }
    const points=[]
    for(let i=0;i<length;i++){
      if(first){
        const t=(i+1)/length
        const nx=2.2*(1-t)**3+5.25*3*t*(1-t)**2+2.42*3*(1-t)*t*t+.6*t**3
        const nz=-11.6+10.06*t**1.32
        angle=Math.atan2(x-nx,z-nz)
        x=nx
        z=nz
      }else{
        x-=Math.sin(angle)*stride
        z-=Math.cos(angle)*stride
      }
      if(height(x,z)<0 || this.blocked(x,z,.1))break
      points.push([x,z,angle,4+i*2.35])
    }
    for(let i=points.length-1;i>=0;i--)this.footprint(a,...points[i])
  }

  footprint(a,x,z,yaw,age=0){
    a._side=-a._side
    const offset=a._side*a.radius*.52
    x+=Math.cos(yaw)*offset
    z-=Math.sin(yaw)*offset
    const y=height(x,z)
    if(y<.01)return
    const tracks=this.tracks
    if(tracks.length>=TRACE_LIMIT){
      // Prefer nearby and pulse-marked tracks over distant, old ones.
      let discard=0,max=-Infinity
      for(let i=0;i<tracks.length;i++){
        const t=tracks[i]
        const cost=sq(t.x-this.player.x,t.z-this.player.z)+t.age*135-(t.pulse?30000:0)
        if(cost>max){max=cost;discard=i}
      }
      tracks.splice(discard,1)
    }
    tracks.push({id:++this.nextTrack,kind:a.kind,animalId:a.id,x,z,y,yaw,age,
      side:a._side,size:a.size,pulse:a.progress>0})
  }

  change(a,state,seconds){
    a.state=state
    a._next=seconds
    a.age=0
    a._swing=0
    a._hit=false
    a._steer=0
    a._tail=false
    a._detour=false
    a._bank=false
    a._nearest=1e6
    a._stalled=0
  }

  notify(a,type){
    a.call=1
    a._shout=10+this.rng()*32
    if(type==='alarm')this.nextCall=1.5
    if(type==='ambient'){
      if(this.nextCall>0||distance(this.player,a)>126)return
      this.nextCall=4+this.rng()*9
    }
    this.emit('call',{animal:a,type})
  }

  awaken(a,player){
    a.remaining=a.progress=a._pulse=0
    a._ignore=12
    a._last.x=player.x
    a._last.z=player.z
    this.change(a,'released',.6)
    this.emit('wake',{animal:a})
  }

  claim(a){
    if(!a || (a.state!=='stasis'&&a.state!=='fallen'))return false
    if(a.state==='fallen'){
      this.retire(a)
      return true
    }
    a.progress=a.remaining=a._pulse=a.alert=0
    a._ignore=27
    a._last.x=this.player.x
    a._last.z=this.player.z
    this.change(a,'released',1.8)
    return true
  }

  retire(a){
    // Claimed and abandoned finds use the same path back into the reserve.
    a.visible=false
    a.progress=a._pulse=a.alert=a._far=a._counter=0
    const [early,late]=respawnWindow(a)
    a.remaining=mix(early,late,this.rng())
    this.change(a,'hidden',a.remaining)
    for(let i=this.tracks.length-1;i>=0;i--){
      if(this.tracks[i].animalId===a.id)this.tracks.splice(i,1)
    }
  }

  spawnSite(a,player,size,radius){
    const small=a.kind==='hypsi',rex=a.kind==='rex',s=species[a.kind]
    const district=homeRegion(a)
    const minPlayer=small?14:rex?42:25
    const minCamp=small?12:rex?47:17
    const reach=small?22:rex?37:55
    const inner=small?9:rex?19:21
    const eye={x:player.x,z:player.z,y:(player.y??height(player.x,player.z))+
      (player.eye??(player.crouch?.94:1.72))}
    const viewHeight=Math.max(s.view,s.head[1]*s.size)*size
    const canLook=Number.isFinite(player.yaw)
    const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw)
    let fallback=null,best=-Infinity

    const candidate=(x,z,clearance)=>{
      const vx=x-player.x,vz=z-player.z,dd=sq(vx,vz)
      if(dd<minPlayer*minPlayer || sq(x-a.x,z-a.z)<(small?8:18)**2)return null
      if(Math.abs(x)>474||Math.abs(z)>474||campNear(x,z,minCamp))return null
      if(biome(x,z)!==district)return null
      const y=s.aquatic?-s.waterline*size:height(x,z)
      if(s.aquatic){
        if(!canFloat(a.kind,size,x,z)||!continuousWater(a.home,x,z,-y))return null
      }else{
        if(y<(a.kind==='brachio'?-2.2:small?.38:.05))return null
        for(const delta of [-2,2]){
          if(Math.abs(y-height(x+delta,z))>1.1 || Math.abs(y-height(x,z+delta))>1.1)return null
        }
      }
      if(this.blocked(x,z,radius+clearance*.1))return null
      if(this.animals.some(b=>b.visible && sq(x-b.x,z-b.z)<(radius+b.radius+clearance)**2))return null
      const site={x,z,y}
      if(!canLook)return site
      const distance=Math.sqrt(dd),facing=(vx*fx+vz*fz)/distance
      // Prefer locations behind the eye or screened by terrain or trees.
      if(facing<=.12 || this.occluded(eye,{x,z,y:y+viewHeight}))return site
      const score=distance*(1.15-facing)
      if(score>best){best=score;fallback=site}
      return null
    }

    // Sample all directions around the family's home. A blocked meadow should
    // expand its search, never strand a slot on one rock or in the lake.
    const start=this.rng()*TAU
    for(let i=0;i<216;i++){
      const angle=start+2.39996323*i
      const r=inner+this.rng()*((i<68?reach:reach+24)-inner)
      const point=candidate(a.home.x+Math.sin(angle)*r,a.home.z+Math.cos(angle)*r,i<68?4:1.65)
      if(point)return point
    }
    if(fallback)return fallback
    // Exceptional case, such as a future map revision obstructing the entire
    // habitat. Sweep progressively larger rings instead of repeating it.
    for(let ring=1;ring<=30;ring++){
      const radius=reach+24+11*ring
      for(let j=0;j<20+ring;j++){
        const angle=start+TAU*j/(20+ring)
        const point=candidate(a.home.x+Math.sin(angle)*radius,a.home.z+Math.cos(angle)*radius,1)
        if(point)return point
      }
      if(fallback)return fallback
    }
    return null
  }

  repopulate(a,player){
    const small=a.kind==='hypsi', rex=a.kind==='rex'
    const size=rex?1.07+.07*this.rng():.87+.26*this.rng(),radius=species[a.kind].radius*size
    const point=this.spawnSite(a,player,size,radius)
    if(!point){
      // A fully obstructed map has no legal position. Retry with a fresh
      // angular offset as soon as space becomes available.
      a.remaining=a._next=3
      return
    }
    const {x,z,y}=point
    Object.assign(a,{x,z,y,yaw:this.rng()*TAU,size,radius,visible:true,generation:a.generation+1,
      speed:0,lean:0,alert:0,call:0,strike:0,remaining:0,progress:0,
      _hold:small?7:0,_step:0,_seen:false,_ignore:3,_sense:0,_far:0,_known:0,_counter:0,
      _pack:0,_shout:4+this.rng()*20,_target:{x,z},_last:{x,z}})
    delete a.fall
    this.change(a,'graze',2+6*this.rng())
    this.initialTracks(a)
    this.emit('respawn',{animal:a})
  }

  daze(a){
    if(!a || !free(a) || a.state==='dazed')return false
    a._hold=a._ignore=a._counter=a.speed=a.alert=a.call=a.strike=a.lean=0
    a._last.x=this.player.x
    a._last.z=this.player.z
    this.change(a,'dazed',4)
    return true
  }

  hit(a,power,player=this.player,lethal=false){
    if(!a||!free(a)||!(power>0))return false
    a._hold=0
    a.progress=clamp(a.progress+power/species[a.kind].resistance)
    a._pulse=20
    if(a.progress>=1-1e-6){
      a.progress=1
      a.remaining=lethal?PICKUP:STASIS
      a.alert=a.speed=a.call=a.lean=a.strike=a._counter=a._far=0
      this.change(a,lethal?'fallen':'stasis',a.remaining)
      this.warnFamily(a,player)
      return true
    }
    this.counter(a,player,'pulse')
    return false
  }

  provoke(a,player=this.player){
    if(!a || !free(a) || a.state==='dazed')return false
    this.counter(a,player,'roar')
    return true
  }

  counter(a,player,callType){
    // A close miss and a partial pulse are unambiguous. Even the introductory
    // herbivore turns on the player, with time to dodge or finish the encounter.
    const active=a._counter>0 && (a.state==='stalk'||a.state==='charge')
    const pace=species[a.kind].speed
    const d=distance(a,player)
    a._hold=a._ignore=a._pack=0
    a._last.x=player.x
    a._last.z=player.z
    const rex=a.kind==='rex'
    a._counter=clamp((rex?17:10)+1.65*d/pace,12,74)
    a._known=a._counter
    a._leash=Math.max(distance(player,a.home),distance(a,a.home))+42
    a.alert=1
    if(active && a.state==='charge')a._next=a._counter
    if(!active){
      a._ready=this.elapsed+(rex?2.16:1.42)
      a.strike=0
      a._sense=0
      this.change(a,'stalk',rex?1.38:.89)
      this.emit('alert',{animal:a})
      this.notify(a,rex?'roar':callType)
      this.warnFamily(a,player)
    }
  }

  scare(x,z,radius){
    for(const a of this.animals){
      if(!free(a) || a._counter>0 || a._ignore>0 || (!passive(a)&&a.state!=='alert'))continue
      const d=Math.sqrt(sq(x-a.x,z-a.z))
      if(d>=radius)continue
      // Quiet, local disturbances such as the quad engine leave the opening
      // group in place for a few seconds. A loud report uses startle().
      if(a.kind==='hypsi' && a._hold>0 && this.elapsed<18 && d>3.1)continue
      a._hold=0
      a._last.x=x
      a._last.z=z
      a._known=4
      a.alert=Math.max(a.alert,mix(1,.32,d/radius))
      if(a.alert>.7)this.react(a,this.player)
      else if(passive(a))this.alert(a)
    }
  }

  // Unlike the moving quad, the report of one crystal sends even the quiet
  // opening meadow running. Keep the struck animal's reaction independent.
  startle(x,z,radius=70,except=null){
    const exclude=except?.id??except
    for(const a of this.animals){
      if(a.id===exclude || !free(a) || a._counter>0 ||
          !(passive(a)||a.state==='alert'||a.state==='flee'))continue
      const d=Math.hypot(x-a.x,z-a.z)
      if(d>=radius+20)continue
      const strength=1-smooth(radius,radius+20,d)
      a._hold=0
      a._last.x=x
      a._last.z=z
      a._known=3+3*strength
      a._pack=0
      a.alert=Math.max(a.alert,.26+.74*strength)
      if(strength<.55){
        if(passive(a))this.alert(a)
        continue
      }
      // Remember the source long enough to finish the initial turn even if
      // the player immediately runs off or changes direction.
      a._ignore=Math.max(a._ignore,1.58)
      this.change(a,'flee',(3.7+this.rng()*2.9)*strength)
      if(this.nextCall<=0)this.notify(a,'alarm')
    }
  }

  alert(a){
    this.change(a,'alert',1.5+this.rng())
    this.emit('alert',{animal:a})
    if(a.kind==='rex')a.call=0
    else if(a._shout<9&&this.nextCall<1)this.notify(a,'alarm')
  }

  warnFamily(a,from){
    const family=this.families[a.group]
    for(const b of family.members){
      if(b===a||(!passive(b)&&b.state!=='alert')||b._ignore>0||distance(b,a)>57)continue
      b._last.x=from.x
      b._last.z=from.z
      b._known=6
      b.alert=.85
      b._pack=Math.max(b._pack,.18+this.rng()*.62)
      // The pack answers in a staggered sequence instead of piling onto one spot.
      if(passive(b))this.change(b,'alert',1.25)
    }
  }

  react(a,player){
    if(a.state==='flee'||a._counter>0)return
    const s=species[a.kind]
    const danger=distance(a,player)
    if(s.temper===1 && danger<(a.kind==='rex'?85:72) && !this.safeZone){
      if(a.state!=='charge'){
        if(a.kind==='rex'){
          a._known=Math.max(a._known,10)
          if(a._seen && danger>8){
            // In an unprovoked stalk _ready stays zero until the warning
            // bellow. Both this and the countdown already travel in a save.
            this.change(a,'stalk',2.24+.19*Math.sin(.82*a.x+.63*a.z))
            a._ready=0
            a.call=0
            return
          }
          this.change(a,'stalk',1.38)
          a._ready=this.elapsed+2.16
        }else this.change(a,'stalk',this.rng()*1.4+.88)
        if(a.slot===0)this.notify(a,'roar')
      }
    }else if(!s.aquatic && a.id!==2 && s.temper>0 && s.temper<1 && danger<13 && !this.safeZone &&
      this.rng()<s.temper){
      this.change(a,'stalk',.78)
      this.notify(a,'alarm')
    }else{
      this.change(a,'flee',3.4+this.rng()*3.8)
    }
  }

  update(dt,player,wind=noWind){
    if(!(dt>0)||!Number.isFinite(dt))return
    this.player=player
    this.safeZone=campNear(player.x,player.z,10)
    // Keep a single long frame from skipping an obstacle or a timed strike.
    const count=Math.ceil(dt/.0667)
    for(let k=0;k<count;k++)this.tick(dt/count,player,wind)
  }

  tick(dt,player,wind){
    this.elapsed+=dt
    this.invulnerable=Math.max(0,this.invulnerable-dt)
    this.nextCall-=dt
    let kept=0
    for(const t of this.tracks){
      t.age+=dt
      if(t.age<=TRACE_TTL)this.tracks[kept++]=t
    }
    this.tracks.length=kept
    for(const a of this.animals){
      const d=distance(a,player)
      a._far+=dt
      // Distant reserves stay alive at a coarse rate. Never decimate a chase.
      if(d>148 && a._far<.23 && passive(a))continue
      this.step(a,a._far,player,wind,d)
      a._far=0
    }
  }

  step(a,dt,player,wind,d){
    const s=species[a.kind]
    a.age+=dt
    if(a.state==='fallen'||a.state==='hidden'){
      a.remaining-=dt
      a._next=a.remaining
      if(a.remaining<=1e-7){
        if(a.state==='fallen'){
          const over=Math.max(0,-a.remaining)
          this.retire(a)
          a.remaining-=over
          a._next=a.remaining
          this.emit('expired',{animal:a})
        }else this.repopulate(a,player)
      }
      return
    }
    a._next-=dt
    a._counter=Math.max(0,a._counter-dt)
    a._steer-=dt
    a._shout-=dt
    a._ignore-=dt
    a._known-=dt
    a._pulse-=dt
    a._pack-=dt
    a.call=Math.max(0,a.call-dt*(a.kind==='raptor'?1.45:.83))
    a.strike=Math.max(0,a.strike-dt*2.8)
    if(a.state==='stasis'){
      a.remaining=Math.max(0,a.remaining-dt)
      if(a.remaining<1e-7)this.awaken(a,player)
      return
    }
    if(a.state==='released'||a.state==='dazed'){
      if(a._next<=1e-7)this.change(a,'flee',4.6)
      return
    }
    if(a.progress>0&&a._pulse<=0){
      a.progress=Math.max(0,a.progress-dt*.032)
      if(!a.progress)this.emit('recovered',{animal:a})
    }
    if(a._hold>0){
      const nearby=a.kind==='hypsi'?d<3.65:d<12
      const leftMeadow=sq(player.x,player.z)>81
      if(nearby || (a.id===1 && leftMeadow) || (a.id===2 && (d<14||leftMeadow)))a._hold=0
      else{
        a._hold-=dt
        if(a._shout<0)this.notify(a,'ambient')
        return
      }
    }
    if(a._shout<0 && passive(a))this.notify(a,'ambient')
    a._sense-=dt
    if(a._sense<=0){
      const period=d<75?.135:d<140?.35:.95
      const dryBank=s.aquatic&&s.temper===1&&a._counter<=0&&height(player.x,player.z)>-.35
      if((d<97 || a._counter>0) && a._ignore<=0 && a.state!=='recover' && !dryBank && !(this.safeZone&&s.temper===1)){
        this.sense(a,player,wind,d,Math.min(.25,period-a._sense))
      }else{
        a._seen=false
        a.alert=Math.max(0,a.alert-period*.63)
      }
      a._sense=period
    }

    if(passive(a) && s.temper<1 && a.kind!=='brachio' && a._ignore<=0 && d<115){
      a._wild-=dt
      if(a._wild<=0){
        this.nearbyPredator(a)
        a._wild=.71
      }
    }

    let yaw=a.yaw, speed=0
    if(passive(a)){
      if(a._next<=0)this.wander(a)
      if(a.state==='roam'){
        yaw=Math.atan2(a._target.x-a.x,a._target.z-a.z)
        speed=s.walk*(distance(a,a.home)>34?1.6:1)
        if(distance(a,a._target)<1)this.change(a,'graze',2+this.rng()*10)
      }else if(s.aquatic){
        // Glide in a gentle arc between stronger strokes. Only the feeding
        // swimmers drift this way, so finds stay where they were marked.
        const tide=this.elapsed*.61+a.id*2.39
        yaw+=.09*Math.sin(tide)
        speed=s.walk*((s.temper===1 ? .37 : .16)+.09*Math.cos(tide))
      }
    }else if(a.state==='alert'){
      yaw=Math.atan2(a._last.x-a.x,a._last.z-a.z)
      // Let the Rex turn and fix its gaze before the first stalking step.
      const watching=a.kind==='rex' && a._seen && d>8 && a.age<1.48
      if(a.alert>.78 && a._pack<=0 && !watching){
        this.react(a,player)
        this.warnFamily(a,a._last)
      }else if(a._next<=0&&a.alert<.14){
        this.change(a,'graze',1+this.rng()*2)
      }
    }else if(a.state==='flee'){
      const away=Math.atan2(a.x-a._last.x,a.z-a._last.z)
      yaw=away+a._turn*.28+Math.sin(a.age*1.6)*.17
      speed=s.speed*mix(.74,1,smooth(.1,1.2,a._next))
      if(a._next<=0){
        a._ignore=Math.max(a._ignore,3)
        a.alert=0
        this.change(a,'graze',2+this.rng()*4)
      }
    }else if(a.state==='recover'){
      yaw=Math.atan2(player.x-a.x,player.z-a.z)
      if(a._next<=0){
        if(s.temper<1 || a._known<=0 || this.safeZone){
          this.change(a,'flee',4)
        }else if(a.kind==='rex'){
          this.change(a,'stalk',1.18)
          a._ready=this.elapsed+1.9
          this.notify(a,'roar')
        }else this.change(a,'stalk',1+this.rng()*.6)
      }
    }else{
      [yaw,speed]=this.pursue(a,dt,player,d)
    }
    // A pulse makes the next one easier. Wading slows a fleeing herbivore.
    speed*=1-(a.kind==='rex'?.13:a._counter>0?.25:.4)*a.progress
    if(!s.aquatic && a.y<0 && a.kind!=='spino')speed*=mix(1,a._counter>0?.82:.6,clamp(-a.y))
    this.move(a,dt,yaw,speed,d)
  }

  nearbyPredator(a){
    // Crossing territories can scatter a grazing group before the player arrives.
    for(const predator of this.animals){
      if(species[predator.kind].temper!==1 || !free(predator) || predator.state==='dazed')continue
      if(sq(predator.x-a.x,predator.z-a.z)>17*17)continue
      if(!this.hasSight(a,predator))continue
      a._last.x=predator.x
      a._last.z=predator.z
      a.alert=.81
      this.change(a,'flee',3.3)
      if(this.nextCall<=0)this.notify(a,'alarm')
      for(const b of this.families[a.group].members){
        if(!passive(b)||distance(a,b)>28)continue
        b._last.x=predator.x
        b._last.z=predator.z
        b.alert=.61
        this.change(b,'flee',3.2+this.rng()*1.7)
      }
      break
    }
  }

  hasSight(a,target){
    const from={x:a.x,y:a.y+species[a.kind].view*a.size,z:a.z}
    const eye=species[target.kind]?species[target.kind].view*target.size:target.crouch?.8:1.55
    const level=species[target.kind]?.aquatic||target.swim?target.y:Math.max(target.y,0)
    const to={x:target.x,y:level+eye,z:target.z}
    return !this.occluded(from,to)
  }

  sense(a,player,wind,d,period){
    const s=species[a.kind]
    const dx=(player.x-a.x)/Math.max(d,.001), dz=(player.z-a.z)/Math.max(d,.001)
    const facing=dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw)
    const cover=clamp(player.cover||0), noise=clamp(player.noise||0)
    const movement=clamp((player.speed||0)/6)
    const visibility=(player.crouch?.62:1)*(1-.67*cover)
    const rex=a.kind==='rex'
    const sightRange=((rex?54:35)+movement*11)*s.sense*visibility
    const listeningRange=(6+noise*(rex?74:57)+movement*4)*s.sense
    const awareness=a.state==='alert'?1.25:1
    const vision=smooth(sightRange,2,d)*(.13+.87*smooth(-.36,.63,facing))
    let visual=vision*visibility*awareness
    a._seen=false
    if(vision>0 || (a.state==='charge' && d<21) || (a._counter>0 && d<85)){
      a._seen=this.hasSight(a,player)
      if(!a._seen)visual=0
    }
    const rustle=smooth(listeningRange,1.3,d)*noise*1.17
    // wind points downwind, dx/dz point in the opposite direction
    const downwind=smooth(.56,.94,-dx*wind.x-dz*wind.z)
    const scent=downwind*smooth((rex?47:34)*s.sense,4,d)*.74
    const near=1.4*smooth(a.radius+4,a.radius+.8,d)
    const stimulus=Math.max(near,visual+rustle*.5,rustle,scent)
    if((stimulus>.062 || (a._counter>0&&a._seen))&&a._ignore<=0){
      a._last.x=player.x
      a._last.z=player.z
      a._known=Math.max(a._counter,rex?9.8:4.8)
    }
    a.alert=a._counter>0?1:clamp(a.alert+period*(stimulus*1.77-(stimulus>.08?.1:.34)))
    if(a._pack>0)a.alert=Math.max(.85,a.alert)
    if(a.alert>=.24 && passive(a))this.alert(a)
  }

  wander(a){
    const family=this.families[a.group]
    const leader=family.members[0]
    if(a.state==='roam' && distance(a,a.home)<38){
      this.change(a,'graze',2+this.rng()*11)
      return
    }
    let cx=a.home.x,cz=a.home.z
    if(a!==leader && passive(leader) && distance(leader,a.home)<36){
      cx=leader.x
      cz=leader.z
    }
    const swimming=species[a.kind].aquatic
    const range=a.kind==='hypsi'?13:a.kind==='rex'?20:a===leader?26:14
    for(let i=0;i<8;i++){
      const direction=this.rng()*TAU
      const length=mix(6,range,this.rng())
      const x=cx+Math.sin(direction)*length
      const z=cz+Math.cos(direction)*length
      if(swimming){
        if(!this.valid(a,x,z,a.radius)||!continuousWater(a,x,z,-a.y))continue
      }else if(height(x,z)<-behavior[a.kind].depth*(a.y<0?1:.68) || campNear(x,z,12) || this.blocked(x,z,a.radius))continue
      a._target.x=x
      a._target.z=z
      this.change(a,'roam',5+this.rng()*17)
      return
    }
    this.change(a,'graze',1+this.rng()*3)
  }

  stalkRex(a,dt,player,d,angle){
    // When the player turns to look, the footfalls stop. Turning away lets
    // the Rex close the gap in an arc on the side of its current approach.
    const facing=Number.isFinite(player.yaw)?player.yaw:Math.PI*.5-angle
    const pitch=player.pitch||0
    const eye=(player.y??height(player.x,player.z))+(player.eye??1.72)
    const elevation=Math.atan2(a.y+species.rex.view*a.size-eye,d)
    const dot=Math.cos(elevation)*Math.cos(pitch)*Math.cos(facing+angle)+Math.sin(elevation)*Math.sin(pitch)
    const watched=a._seen?smooth(.52,.9,dot):0
    const behind=smooth(.03,-.74,dot)
    // A stare buys time but never locks the animal in place indefinitely.
    a._next+=dt*(.34*watched-.12*behind)
    if(a._next<=0 || d<=7.5){
      a._next=1.38
      a._ready=this.elapsed+2.16
      this.notify(a,'roar')
      return [angle,0]
    }

    const creep=smooth(.23,.61,a.age)*(1-watched)*(2.62+1.07*behind)
    const feint=watched*5.6*smooth(1.43,1.56,a.age)*(1-smooth(1.69,1.95,a.age))
    const speed=(creep+feint)*smooth(7.7,12.3,d)*smooth(.08,.47,a._next)
    const arc=a._turn*.51*(1-watched)*smooth(9,24,d)*smooth(.21,.83,a.age)
    return [angle+arc,speed]
  }

  pursue(a,dt,player,d){
    const family=this.families[a.group],s=species[a.kind],b=behavior[a.kind]
    const raptor=a.kind==='raptor',rex=a.kind==='rex'
    const reach=s.aquatic?snoutRange(a):b.reach*a.size
    const angle=Math.atan2(a._last.x-a.x,a._last.z-a.z)
    const counter=a._counter>0
    if(this.safeZone || a._known<=0 || distance(a,a.home)>(counter?a._leash:103) || (!counter&&d>(rex?88:74))){
      a.alert=a._counter=0
      a._ignore=8
      this.change(a,'flee',2.4)
      return [angle+Math.PI,s.walk]
    }
    if(a.state==='stalk'){
      if(rex && !counter && a._ready===0)return this.stalkRex(a,dt,player,d,angle)
      // A provoked animal takes priority. Others may close in, but cannot
      // consume the player's damage window just before its response.
      const rightToCharge=counter || (family.attackAt<this.elapsed &&
        !family.members.some(b=>b!==a&&b._counter>0))
      // Only one pack member may rush at once. Its companions circle to the sides.
      if(a._next<=0 && rightToCharge && (counter || ((d<14||!raptor||a.age>5) && a._seen))){
        family.attackAt=this.elapsed+(raptor?2.36:1.3)
        this.change(a,'charge',counter?a._counter:rex?10:5.8)
        return [angle,0]
      }
      const flank=raptor&&!counter?(a.slot%2?1:-1)*mix(1.76,.36,smooth(5,16,d)):0
      const pace=raptor?.47:s.temper===1?.37:.24
      const speed=(d<reach*.86||a.age<.5||rex&&a._next>0)?0:s.speed*pace
      return [angle+flank,speed]
    }

    // If a river really separates the two banks, stop at the edge and call.
    // Movement towards the animal lets it resume its rush immediately.
    if(d<a._nearest-.8){
      a._nearest=d
      a._stalled=0
      a._bank=false
    }else a._stalled+=dt
    const dry=s.aquatic && (player.tower||height(player.x,player.z)>-.35)
    if(a._stalled>2.6 && (d>reach+1||dry) && a.y<.36 &&
        (s.aquatic||height(a.x+2.2*Math.sin(angle),a.z+2.2*Math.cos(angle))<-b.depth)){
      if(!a._bank)this.notify(a,s.temper===1?'roar':'alarm')
      a._bank=true
    }
    if(a._bank&&(d>reach+1||dry)){
      if(a._next<=0||a._stalled>6.2){
        a._counter=0
        a._ignore=6
        this.change(a,'flee',2.2)
      }
      return [angle,0]
    }

    const actual=Math.atan2(player.x-a.x,player.z-a.z)
    // Stegosaurus pivots into its tail sweep. Other species lunge forwards.
    if(a.kind==='stego'&&d<reach+.45)a._tail=true
    const strikeYaw=a._tail?actual+Math.PI:actual
    const offset=Math.abs(wrap(strikeYaw-a.yaw))
    const aligned=offset<(rex?.49:raptor?.84:.77)
    // Turning around a boulder is not itself a missed bite. A Rex commits
    // to the actual lunge unless the player slips under its turning arc.
    const overshot=rex?offset>1.48 && d<reach*.88:!aligned && d<reach*1.5
    if(a._next<=0 || (!counter && !a._tail && a._swing===0 && a.age>1.3 && overshot)){
      a._counter=0
      this.change(a,'recover',1.45)
      return [actual,0]
    }
    // At full pace a swimmer glides several metres while closing its jaws.
    // Start braking before contact instead of carrying the camera inside.
    const braking=s.aquatic?Math.max(.45,a.speed*.235):.45
    if(a._swing>0 || (!dry && offset<(rex?.21:.39) && d<reach+braking && a._seen && (!(counter||rex)||this.elapsed>=a._ready-.24))){
      // Commit to the lunge before checking contact, leaving time to sidestep.
      if(!a._swing)a._swing=rex?.64:raptor?.27:.45
      a._swing-=dt
      a.strike=clamp(1.2-a._swing*(rex?1.66:raptor?3.5:2))
      if(a._swing<=0){
        if(!a._hit && this.invulnerable<=0 && d<=reach+.82 && aligned && a._seen && this.hasSight(a,player) &&
            (!s.aquatic||(!dry&&continuousWater(a,player.x,player.z,.18)))){
          this.invulnerable=1.37
          a._hit=true
          this.emit('attack',{animal:a,damage:b.damage,dx:Math.sin(actual),dz:Math.cos(actual)})
        }
        family.attackAt=Math.max(family.attackAt,this.elapsed+.92)
        a._counter=0
        this.change(a,'recover',raptor?1.6:2.08)
      }
      return [a.yaw,0]
    }
    if(a._tail || (d<reach+.45 && a._seen))return [strikeYaw,0]
    const pace=rex?14.8:counter&&a.kind==='brachio'?6.15:s.speed
    return [angle,pace*(a.kind==='spino'&&a.y<0?1.11:1)]
  }

  valid(a,x,z,r){
    if(Math.abs(x)>484||Math.abs(z)>484||campNear(x,z,8.5+r))return false
    if(species[a.kind].aquatic)return canFloat(a.kind,a.size,x,z)&&!this.blocked(x,z,r)
    const y=height(x,z)
    if(y<-behavior[a.kind].depth || Math.abs(y-a.y)>.025+.72*Math.sqrt(sq(x-a.x,z-a.z)))return false
    return !this.blocked(x,z,r)
  }

  steer(a,yaw,speed,d){
    const look=Math.max(1.5,a.radius+speed*.32)
    let avoidanceX=0,avoidanceZ=0
    const fx=Math.sin(yaw),fz=Math.cos(yaw)
    // Keep silhouettes separate in a herd, most importantly during a turn.
    for(const b of this.animals){
      if(a===b||!b.visible)continue
      const x=b.x-a.x,z=b.z-a.z
      if(x*x+z*z>81||fx*x+fz*z<0)continue
      const clearance=a.radius+b.radius+.55
      const gap=Math.sqrt(x*x+z*z)
      if(gap>clearance+look)continue
      const side=fx*z-fz*x
      const amount=(side>=0?1:-1)*smooth(clearance+look,clearance,gap)
      avoidanceX+=fz*amount
      avoidanceZ-=fx*amount
    }
    const passing=species[a.kind].aquatic&&d<11&&a.state!=='stalk'&&hullGap(a,this.player.x,this.player.z)<2.1
    if((d<a.radius+.9||passing) && a.state!=='charge'){
      avoidanceX+=(a.x-this.player.x)*2
      avoidanceZ+=(a.z-this.player.z)*2
    }
    const towards=Math.atan2(fx+avoidanceX,fz+avoidanceZ)
    let candidate=towards
    for(let i=0;i<11;i++){
      const sign=(i&1)?a._turn:-a._turn
      candidate=towards+sign*Math.ceil(i/2)*.61
      const dx=Math.sin(candidate),dz=Math.cos(candidate)
      if(this.valid(a,a.x+dx*look,a.z+dz*look,a.radius) &&
         (look<2 || this.valid(a,a.x+dx*look*.53,a.z+dz*look*.53,a.radius))){
        if(i>0)a._turn=sign
        return candidate
      }
    }
    return yaw+Math.PI
  }

  overlap(a,x,z,d){
    const min=a.radius+.48
    if(d<min+1 && sq(x-this.player.x,z-this.player.z)<Math.min(d*d,min*min))return true
    for(const b of this.animals){
      if(a===b||!b.visible||Math.abs(x-b.x)>4||Math.abs(z-b.z)>4)continue
      const gap=a.radius+b.radius
      const dd=sq(x-b.x,z-b.z)
      if(dd<gap*gap && dd<sq(a.x-b.x,a.z-b.z))return true
    }
    return false
  }

  detour(a,yaw,targetSpeed,turn,d){
    // A trunk can block the very first centimetres of an otherwise clear turn.
    // Probe the near arc too, then commit long enough to clear the tangent.
    for(let i=1;i<=12;i++){
      const sign=(i&1)?a._turn:-a._turn
      const angle=yaw+sign*Math.ceil(i/2)*Math.PI/6
      const dx=Math.sin(angle),dz=Math.cos(angle)
      let clear=true
      for(const delta of [.08,.44,1.12]){
        const x=a.x+dx*delta,z=a.z+dz*delta
        if(!this.valid(a,x,z,a.radius)||this.overlap(a,x,z,d)){
          clear=false
          break
        }
      }
      if(!clear)continue
      a._turn=sign
      a._detour=true
      a._heading=angle
      a._steer=Math.abs(wrap(angle-a.yaw))/turn+1.29/targetSpeed
      return
    }
    if(a.state==='roam')this.change(a,'graze',1.3)
  }

  move(a,dt,yaw,targetSpeed,d){
    const b=behavior[a.kind]
    const turn=b.turn*(targetSpeed>2?1.45:1)
    if(targetSpeed>0){
      if(a._steer<=0){
        a._detour=false
        a._heading=this.steer(a,yaw,targetSpeed,d)
        a._steer=d<30?.091:d<95?.16:.36
      }
      yaw=a._heading
    }
    const angle=wrap(yaw-a.yaw),nextYaw=wrap(a.yaw+clamp(angle,-turn*dt,turn*dt))
    a.lean=damp(a.lean,clamp(angle*1.6,-1,1),6,dt)
    const desired=a._detour&&Math.abs(angle)>.21?0:targetSpeed*smooth(1.86,.42,Math.abs(angle))
    const swimming=species[a.kind].aquatic
    const near=swimming&&d<turnRadius(a.kind,a.size)+1.4,p=this.player
    const limit=near?Math.min(0,hullGap(a,p.x,p.z)):0
    if(near&&hullGap(a,p.x,p.z,nextYaw)<limit){
      // A long snout or fluke could sweep through a swimmer even at zero
      // forward speed. Give ground until there is room to turn.
      const step=Math.min(2.42*dt,.14)/Math.max(d,.001)
      const x=a.x+(a.x-p.x)*step,z=a.z+(a.z-p.z)*step
      if(this.valid(a,x,z,a.radius)&&!this.overlap(a,x,z,d)){a.x=x;a.z=z}
      a._steer=0
      a.speed=damp(a.speed,0,9,dt)
      return
    }
    a.yaw=nextYaw
    a.speed=damp(a.speed,desired,swimming?3.2:desired>a.speed?3.5:7.5,dt)
    if(a.speed<.015){a.speed=0;return}
    const fx=Math.sin(a.yaw),fz=Math.cos(a.yaw)
    let step=a.speed*dt
    if(near&&hullGap(a,p.x-fx*step,p.z-fz*step)<limit){
      // Only shorten the inward part of the last step. Sideways motion and
      // retreat remain possible if restoring a save from before hull checks.
      let lo=0,hi=step
      for(let i=0;i<9;i++){
        const mid=(lo+hi)*.5
        if(hullGap(a,p.x-fx*mid,p.z-fz*mid)<limit)hi=mid
        else lo=mid
      }
      step=lo
      a.speed=a._steer=0
    }
    const x=a.x+fx*step,z=a.z+fz*step
    if(!this.valid(a,x,z,a.radius) || this.overlap(a,x,z,d)){
      a._steer=0
      a.speed=0
      if(targetSpeed>0)this.detour(a,yaw,targetSpeed,turn,d)
      return
    }
    a.x=x
    a.z=z
    if(swimming)return
    a.y=height(x,z)
    a._step+=step
    if(a._step>=b.stride*a.size){
      a._step=0
      if(d<155)this.footprint(a,x,z,a.yaw)
    }
  }
}
