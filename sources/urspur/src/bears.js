import * as T from 'three'
import {PI,TAU,clamp,damp,dist,mix,rand,smooth,v3,wrap} from './math.js'
import {height,trail} from './terrain.js'
import {species} from './species.js'
import {makeBear,animateBear} from './bears-model.js'
import {BearEffects} from './bears-effects.js'

export const BEARS=[
  {id:'cubbi',name:'Cubbi',color:'#f67aa8',description:'Die rote Feder wippt bei jedem Satz. Cubbi springt meist als Erster aus dem hohen Gras.'},
  {id:'sunni',name:'Sunni',color:'#ffcb31',description:'Das grüne Kleid verschwindet im Farn. Über den Blättern blitzt kurz ein goldener Schopf auf.'},
  {id:'grammi',name:'Grammi',color:'#ed8e44',description:'Mit rosa Schürze und blauer Haube hüpft Grammi quer über die Lichtung.'},
  {id:'zummi',name:'Zummi',color:'#d7a2d4',description:'Die goldene Feder an Zummis Mütze ist oft schon zwischen den Zweigen zu sehen.'},
  {id:'tummi',name:'Tummi',color:'#82bcef',description:'Wenn der rote Hut über die Büsche steigt, landet Tummi gleich mit beiden Füßen im Gras.'},
  {id:'gruffi',name:'Gruffi',color:'#bf733c',description:'Unter der grünen Zipfelmütze zieht Gruffi die Brauen zusammen. Gleich fliegen wieder Sterne.'}
]

const {sin,cos,abs,min,max,hypot,atan2}=Math
const slots=[-1.57,1.69,-3.18,3.058,.622,-.535]
const depths=[-.684,-.52,.38,.42,.543,-.287]
const jumpStyle=[1.21,1.08,.88,.97,1.06,.92]
const orientation=(from,to)=>atan2(to.x-from.x,to.z-from.z)
const excluded=new Set(['stasis','released','dazed','fallen','hidden'])
const alive=a=>a&&!excluded.has(a.state)&&species[a.kind]
const point=a=>({x:a.x,y:a.y+species[a.kind].view*(a.size||1),z:a.z})
const rise=(o,h)=>({x:o.x,y:o.y+h,z:o.z})

function shadowPool(scene){
  const n=32,p=new Uint8Array(n*n*4)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const r=hypot((i+.5-n/2)/n*2,(j+.5-n/2)/n*2)
    p[(i*n+j)*4+3]=255*smooth(1,.0,r)
  }
  const tex=new T.DataTexture(p,n,n)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI*.5),
    new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.49,depthWrite:false}),BEARS.length)
  mesh.count=0
  mesh.name='Bärenspuren'
  mesh.frustumCulled=mesh.visible=false
  scene.add(mesh)
  const matrix=new T.Matrix4(),normal=v3(),up=v3(0,1,0),spin=new T.Quaternion(),offset=v3(),scale=v3()
  return actors=>{
    mesh.count=0
    for(const a of actors){
      if(!a.visible)continue
      const {x,z,ground}=a
      normal.set(height(x-.31,z)-height(x+.31,z),.62,height(x,z-.31)-height(x,z+.31)).normalize()
      spin.setFromUnitVectors(up,normal)
      scale.setScalar(a.height*.738*(1-.38*a.hop))
      offset.set(x,ground+.034,z)
      mesh.setMatrixAt(mesh.count++,matrix.compose(offset,spin,scale))
    }
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=true
  }
}

// A rare, non-interactive encounter. The rest of the game receives only
// harmless state events. It owns the fieldbook, sound and the herd's reaction.
export function createBears(scene,env,{emit=()=>{},blocked=()=>false,occluded=()=>false,seed}={}){
  const rng=rand(seed??(Math.random()*4294967296|0))
  const shadows=shadowPool(scene),effects=new BearEffects(scene,env.camera,rng)
  const material=new T.MeshLambertMaterial({vertexColors:true})
  // A soft fill keeps the band readable against dense, shaded vegetation.
  env.decorate?.(material,'gummi',shader=>{
    shader.uniforms.uBearDay=env.daylight||{value:1}
    shader.fragmentShader='uniform float uBearDay;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      vec3 tint=diffuseColor.rgb*vec3(1.,.945,.84);
      reflectedLight.indirectDiffuse+=tint*mix(.066,.14,uBearDay)
        +(.05+tint*.07)*rim*rim*mix(.41,1.,uBearDay);
    `)
  })
  const actors=BEARS.map(({id},index)=>{
    const a=makeBear(id,material)
    scene.add(a.obj)
    a.obj.visible=false
    return {...a,id,index,x:0,y:0,z:0,visible:false}
  })
  let wait,grace,elapsed,duration,center,lastAnimals=[],jumpDelay,encountered=false
  let chase=null,until,nextHunt,firedBy,readyAt,leaving=false
  const flights=[],recent=new Map()
  function hide(){
    for(const a of actors)a.obj.visible=a.visible=false
    shadows(actors)
    effects.clear()
    flights.length=0;recent.clear();center=null;chase=null
    elapsed=0;duration=0
    wait=encountered?310+310*rng():120+133*rng()
    grace=encountered?74:288-wait
  }
  function reset(){
    encountered=false
    lastAnimals=[]
    hide()
  }
  reset()
  function walkable(x,z){
    return abs(x)<494&&abs(z)<494&&height(x,z)>.085&&!blocked(x,z,.331)
  }
  function dinoScore(a,player){
    const d=dist(player,a)
    if(!alive(a)||d>65||d<5)return Infinity
    const bearing=abs(wrap(atan2(a.x-player.x,player.z-a.z)-player.yaw))
    return abs(22-d)+bearing*12+(a.state==='flee'?8:0)
  }
  function clearing(player,animals,force){
    // Pick a dry, gently sloping patch within sight, preferably near a herd.
    let near,rank=Infinity
    for(const a of animals){
      const value=dinoScore(a,player)
      if(value<rank){near=a;rank=value}
    }
    const look=player.yaw
    const bearing=near?atan2(near.x-player.x,player.z-near.z):look
    const sight=rise(player,player.crouch?.915:1.55)
    let best=null,high=-Infinity
    for(let i=0;i<60;i++){
      const a=i<30?look+clamp(wrap(bearing-look),-.45,.45)*.7+(rng()-.5)*.81:
        i<45?look+(rng()-.5)*1.71:TAU*rng()
      const d=(i<47?8:4)+(i<47?8:16)*rng()
      const x=player.x+sin(a)*d,z=player.z-cos(a)*d
      if(!walkable(x,z))continue
      const y=height(x,z)
      if(occluded(sight,{x,y:y+.88,z})&&(!force||i<46))continue
      let score=14-abs(wrap(a-look))*9-abs(d-11)*.53+trail(x,z)*1.31
      if(near)score-=abs(hypot(near.x-x,near.z-z)-11)*.26
      for(let j=0;j<8;j++){
        const px=x+sin(j*PI/4)*3.3,pz=z+cos(j*PI/4)*3.3
        score+=walkable(px,pz)?1.05-abs(height(px,pz)-y): -2
      }
      if(score>high){
        high=score
        best={x,y,z,yaw:a}
        if(score>20.7)break
      }
    }
    return best
  }
  function landing(i,player,positions){
    const ax=center.x+cos(center.yaw)*slots[i]+sin(center.yaw)*depths[i]
    const az=center.z+sin(center.yaw)*slots[i]-cos(center.yaw)*depths[i]
    for(let k=0;k<52;k++){
      const radius=k*.127,a=k*2.399
      const x=ax+sin(a)*radius,z=az+cos(a)*radius
      if(!walkable(x,z)||positions.some(p=>hypot(p.x-x,p.z-z)<1.07))continue
      const pos={x,y:height(x,z),z}
      if(dist(pos,player)<1.5)continue
      if(k<21&&positions.some(p=>abs(wrap(orientation(player,p)-orientation(player,pos)))<.064))continue
      if(k<34&&occluded(rise(player,player.crouch?.912:1.51),rise(pos,.84)))continue
      return pos
    }
    return null
  }
  function show(player,force=false){
    if(center)hide()
    center=clearing(player,lastAnimals,force)
    if(!center)return false
    const where=[]
    for(let i=0;i<actors.length;i++){
      const p=landing(i,player,where)
      if(!p){center=null;return false}
      where.push(p)
    }
    encountered=true
    elapsed=jumpDelay=0
    duration=47+9*rng()
    nextHunt=4.2+2.7*rng()
    chase=null;leaving=false
    for(const a of actors){
      const p=where[a.index]
      Object.assign(a,p,{
        visible:true,ground:p.y,yaw:orientation(p,player),speed:0,phase:0,t:rng()*9,
        hop:0,windup:0,kick:0,wave:0,stride:0,look:0,pitch:0,aim:0,
        walkYaw:null,aloft:false,incline:0,rise:0,rest:0,jumpAt:1.2+2.7*rng(),landingAt:-12,jumpLength:.46+.13*rng(),
        jumpHeight:1.04+.75*rng(),routeAt:2.33+rng()*1.14,goal:p,
        waveTo:1.56+rng()*.91,waveAt:3+rng()*5
      })
      a.obj.visible=true
      a.obj.position.set(p.x,p.y,p.z)
      a.obj.rotation.y=a.yaw
      a.obj.scale.setScalar(.05)
      effects.sparkle(a.x,p.y+.69,a.z,.157,7)
      effects.puff(a.x,p.y+.172,a.z,.202,4)
      animateBear(a,0,player)
    }
    emit('bearsArrive',{x:center.x,z:center.z})
    return true
  }
  function summon(player){
    // Used by the post-discovery bonus, independent of the random timer.
    if(show(player,true))return true
    grace=0
    wait=.77
    return false
  }
  function hunt(animals,player){
    if(leaving)return
    if(chase&&(!alive(chase)||!animals.includes(chase)||elapsed>until||dist(chase,center)>61||dist(player,chase)>73)){
      chase=null;nextHunt=elapsed+4.4+5.9*rng()
      for(const a of actors)a.routeAt=0
    }
    if(!chase&&elapsed>=nextHunt){
      let rank=Infinity
      for(const a of animals){
        if(!alive(a)||(recent.get(a.id)??-1)>elapsed)continue
        const d=dist(center,a)
        if(d>45||d<1.6||dist(a,player)>59)continue
        let score=d+rng()*3.8
        if(occluded(rise(center,1),point(a)))score+=11
        if(score<rank){chase=a;rank=score}
      }
      if(!chase){nextHunt=elapsed+2;return}
      until=elapsed+9.4
      readyAt=elapsed+1.6+rng()*1.1
      firedBy=actors[(rng()*actors.length)|0]
      for(const a of actors)a.routeAt=0
    }
    if(!chase||elapsed<readyAt)return
    let best=null,score=Infinity
    for(const a of actors){
      const d=dist(chase,a)
      if(d>29||d<1.7||a.hop>.49||a.aim<.75||abs(wrap(a.yaw-orientation(a,chase)))>.45)continue
      if(occluded(rise(a,a.height*.74),point(chase)))continue
      const rank=d+(firedBy===a?-5:0)
      if(rank<score){score=rank;best=a}
    }
    if(!best)return
    const horn=best.j.horn
    const p=horn.localToWorld(horn.sparkPoint.clone())
    flights.push({x:p.x,y:p.y,z:p.z,start:p,k:0,age:0,length:.493+dist(chase,best)*.017,animal:chase,trailAt:0})
    best.kick=1
    effects.sparkle(p.x,p.y,p.z,.187,6)
    effects.puff(p.x,p.y,p.z,.167)
    emit('bearFire',{x:best.x,z:best.z})
    recent.set(chase.id,elapsed+17)
    readyAt=Infinity
    until=elapsed+1.39
  }
  function updateComets(dt,player){
    for(let i=flights.length-1;i>=0;i--){
      const f=flights[i],a=f.animal
      if(!alive(a)||!lastAnimals.includes(a)||dist(a,f.start)>50){
        effects.sparkle(f.x,f.y,f.z,.178,8)
        flights.splice(i,1)
        continue
      }
      const target=point(a)
      f.age+=dt
      const k=f.k=clamp(f.age/f.length),arc=sin(PI*k)
      const x=mix(f.start.x,target.x,k)+arc*sin(TAU*k)*1.09
      const y=mix(f.start.y,target.y,k)+arc*(1.9+.38*sin(2*TAU*k))
      const z=mix(f.start.z,target.z,k)+arc*cos(TAU*k)*.97
      if(f.age>=f.trailAt){effects.trail(x,y,z); f.trailAt=f.age+.023}
      f.x=x;f.y=y;f.z=z
      if(k===1){
        // The pop sits just in front of the hide so its centre is visible
        // even on the much wider animals, while scenery can still hide it.
        const rad=species[a.kind].radius*(a.size||1)
        const fwd=clamp(rad*1.52/max(.23,dist(a,player)),0,.52)
        effects.impact(mix(x,player.x,fwd),y+rad*.29,mix(z,player.z,fwd),.671+rad*.71)
        emit('bearHit',{animal:a,x,z})
        flights.splice(i,1)
      }
    }
  }
  function chooseRoute(a,player){
    const towards=chase&&!leaving
    for(let i=0;i<15;i++){
      let x,z
      if(towards){
        const angle=orientation(chase,center)+slots[a.index]*.183+(rng()-.5)*.36
        const d=5.81+depths[a.index]+2.45*rng()
        x=chase.x+d*sin(angle);z=chase.z+d*cos(angle)
      }else if(leaving){
        const angle=orientation(player,a)+(rng()-.5)*1.1
        x=a.x+sin(angle)*5;z=a.z+cos(angle)*5
      }else{
        const angle=rng()*TAU,d=1+rng()*7
        x=center.x+sin(angle)*d;z=center.z+cos(angle)*d
      }
      if(!walkable(x,z)||hypot(player.x-x,player.z-z)<1.37)continue
      if(actors.some(b=>a!==b&&hypot(b.goal.x-x,b.goal.z-z)<1.32))continue
      a.goal={x,z};break
    }
    a.routeAt=elapsed+(leaving?1:towards?.8+rng():2.98+2.65*rng())
  }
  function move(a,dt,player){
    const goal=a.goal,d=dist(goal,a)
    let dx=(goal.x-a.x)/max(.14,d),dz=(goal.z-a.z)/max(.14,d)
    let hurry=0
    if(d<.19)dx=dz=0
    for(let i=0;i<=actors.length;i++){
      const other=i===actors.length?player:actors[i]
      if(other===a)continue
      const x=a.x-other.x,z=a.z-other.z
      const range=other===player?1.38:.908,len=hypot(x,z)
      if(len<range){
        const repel=clamp(2.32*(range-len),0,1.92)
        dx+=x/max(.002,len)*repel;dz+=z/max(.002,len)*repel
        hurry=max(hurry,repel)
      }
    }
    const resting=!leaving&&elapsed<a.rest
    const planned=leaving?3.11:chase?2.36+a.height*.64:.637+a.height*.43
    const factor=resting?0:smooth(.095,.551,d)
    const v=planned*max(factor,min(1,hurry))
    a.speed=damp(a.speed,v,9.3,dt)
    if(a.speed>.026&&hypot(dx,dz)>.02){
      const heading=atan2(dx,dz)
      let found=false
      for(const theta of [0,.54,-.54,1.14,-1.14,1.75,-1.75]){
        const direction=heading+theta
        const sx=sin(direction),sz=cos(direction)
        const x=a.x+sx*dt*a.speed,z=a.z+sz*dt*a.speed
        if(!walkable(x,z)||!walkable(x+sx*.26,z+sz*.26))continue
        if(abs(height(x+sx*.31,z+sz*.31)-a.ground)>.32)continue
        a.x=x;a.z=z;a.ground=height(x,z)
        a.walkYaw=direction
        found=true;break
      }
      if(!found){a.speed=.01;a.routeAt=elapsed+.13}
    }else if(d<.22)a.speed=0
  }
  function pose(a,dt,player){
    const chaseNow=chase&&!leaving
    const aim=chaseNow&&elapsed>readyAt-1.19
    if(a.jumpAt<=elapsed&&elapsed>=a.landingAt+.5){
      a.jumpLength=.57+.48*rng()
      a.jumpHeight=(.67+rng()*1.928)*jumpStyle[a.index]
      a.landingAt=elapsed+.147+a.jumpLength
      a.jumpAt=a.landingAt+(chaseNow||leaving?.51:2.1)+rng()*4.6
    }
    const k=1+(elapsed-a.landingAt)/a.jumpLength
    const hop=a.hop=k<0||k>=1?0:4*k*(1-k)
    a.windup=k<0?smooth(-.23,-.032,k)*smooth(.036,-.018,k):smooth(1,1.06,k)*smooth(1.238,1.059,k)
    if(hop>.126&&!a.aloft){
      a.aloft=true
      effects.puff(a.x,a.ground+.049,a.z,.124,3)
      if(jumpDelay<elapsed){
        emit('bounce',{x:a.x,z:a.z})
        jumpDelay=elapsed+.668+rng()*.451
      }
    }else if(hop===0&&a.aloft){
      a.aloft=false
      effects.puff(a.x,a.ground+.065,a.z,.135,3)
    }
    a.y=a.ground+hop*a.jumpHeight
    a.t+=dt
    a.phase=(a.phase+dt*min(17.3,14.95*a.speed/max(.97,a.height)+.17))%TAU
    a.kick=damp(a.kick,0,7,dt)
    a.stride=damp(a.stride,smooth(0,1.57,a.speed),12,dt)
    if(!chaseNow&&elapsed>a.waveAt&&dist(a,player)<15){
      a.waveTo=elapsed+1.027
      a.waveAt=a.waveTo+5.44+6.01*rng()
      a.rest=a.waveTo
    }
    const waving=!leaving&&!chaseNow&&elapsed<a.waveTo&&hop<.2
    a.wave=damp(a.wave,waving?1:0,7,dt)
    const playerAngle=orientation(a,player)
    const targetAngle=chaseNow?orientation(a,chase):playerAngle
    const walkAngle=a.walkYaw??a.yaw
    const facing=aim||waving?targetAngle:(a.speed>.22?walkAngle:targetAngle)
    a.yaw=wrap(a.yaw+wrap(facing-a.yaw)*(1-Math.exp(-7*dt)))
    a.look=damp(a.look,clamp(wrap(targetAngle-a.yaw),-.48,.48),6,dt)
    a.aim=damp(a.aim,aim?1:0,6.32,dt)
    a.pitch=chaseNow?atan2(point(chase).y-a.y-a.height*.58,max(1.9,dist(a,chase))):0
    const sx=sin(a.yaw)*.143,sz=cos(a.yaw)*.143
    const rise=height(a.x+sz,a.z-sx)-height(a.x-sz,a.z+sx)
    const slope=height(a.x+sx,a.z+sz)-height(a.x-sx,a.z-sz)
    a.rise=damp(a.rise||0,clamp(rise*.735,-.069,.069),21,dt)
    a.incline=damp(a.incline||0,clamp(slope*.705,-.074,.074),21,dt)
    a.obj.position.set(a.x,a.y,a.z)
    a.obj.rotation.y=a.yaw
    const scale=smooth(-.034,.23,elapsed)*smooth(duration+.016,duration-.351,elapsed)
    a.obj.scale.setScalar(max(.007,scale))
    animateBear(a,dt,player)
  }
  function update(dt,player,animals=[]){
    lastAnimals=animals
    if(!center){
      wait-=dt
      if(wait>0)return
      // Once the window opens, favour a spot where the band can chase a
      // dinosaur. A player resting away from herds still gets a visit.
      if(grace>0&&animals.length&&!animals.some(a=>alive(a)&&dist(player,a)<42)){
        wait=min(3.2,grace)
        grace-=wait
        return
      }
      if(!show(player)){
        // A bad spawn, e.g. deep water or a wall, will be retried on dry land.
        wait=5+rng()*7
        return
      }
    }
    elapsed+=dt
    if(elapsed>=duration||dist(center,player)>105){hide();return}
    if(!leaving&&elapsed>duration-3.1){
      leaving=true;chase=null
      for(const a of actors){
        a.routeAt=0
        a.jumpAt=duration-1.75+rng()*.431
        a.waveTo=0
      }
    }
    hunt(animals,player)
    for(const a of actors){
      if(elapsed>=a.routeAt)chooseRoute(a,player)
      move(a,dt,player)
      pose(a,dt,player)
    }
    shadows(actors)
    updateComets(dt,player)
    effects.update(dt,flights)
  }
  return {actors,update,summon,reset}
}
