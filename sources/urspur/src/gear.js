import * as T from "three"
import {PI,TAU,clamp,smooth,damp,v3,sphereTexture} from "./math.js"
import {buildModel} from "./gear-model.js"
import {makeDisplay,gearMaps,gearMaterial,closeUpShadows} from "./gear-surface.js"

// The first-person view and workshop keep the same static buffers and textures
// on the GPU. Each view has its own display, lighting and animated gems.
let shared=null,users=0
function projector(exhibit=false){
  if(!shared)shared={parts:{},maps:gearMaps(),glow:sphereTexture(2.16)}
  users++
  const display=makeDisplay(),material=gearMaterial(display,shared.maps),u=material.uniforms
  const body=new T.Group(),effects=new T.Group()
  const {equipment,hand,mantles,ornaments,tipJewel,heart,flares}=buildModel(shared.parts,material,exhibit)
  const bloom=new T.SpriteMaterial({map:shared.glow,transparent:true,opacity:.37,depthWrite:false,blending:T.AdditiveBlending})
  const halo=new T.Sprite(bloom),spark=new T.Sprite(bloom)
  effects.add(heart,tipJewel,flares,halo,spark)
  body.add(equipment,mantles,ornaments,effects)
  if(hand)body.add(hand)
  let time=0,disposed=false
  function pose(dt,hunt,level,count,capacity,reload,flash){
    const rank=u.rank.value=clamp(Math.round(level),1,5)
    u.hunt.value=hunt?1:0
    u.energy.value=clamp(count/capacity)
    u.flash.value=flash
    u.power.value=Math.sin(reload*PI)
    u.elapsed.value=time=(time+dt)%3600
    display.redraw(count,rank,hunt,reload,capacity)
    mantles.visible=rank>=3
    ornaments.visible=rank>=4
    flares.visible=rank>=5
    const swirl=reload*TAU
    if(hand)hand.position.set(-.37*u.power.value,-.68*u.power.value,2.89*u.power.value)
    const breathe=Math.sin(time*2.9)
    heart.position.set(0,6.57+.09*breathe,44.49+.247*Math.cos(time*2.12))
    heart.rotation.set(.025*breathe,0,.49*time+swirl)
    heart.scale.setScalar(.924+.04*(rank>=5)-.15*u.power.value)
    tipJewel.position.set(0,2.324+.186*breathe,-1.384-(rank===5?1.03:0)-flash*1.63)
    tipJewel.rotation.set(.045*breathe,.039*Math.sin(time*2.3),-.784*time-swirl)
    tipJewel.scale.setScalar((rank===5?1.35:1.04)-.22*u.power.value)
    flares.position.copy(tipJewel.position)
    flares.position.z-=1.92
    flares.rotation.z=time*1.54+swirl
    halo.position.copy(heart.position)
    spark.position.copy(tipJewel.position)
    halo.scale.setScalar(10+2*breathe+4*u.power.value)
    spark.scale.setScalar(11.57+18*flash+4*u.power.value)
    bloom.color.set(hunt?0xffab3d:0x42ebff)
    bloom.opacity=((count>0 ? .29 : .11)+.04*breathe+.29*u.power.value+.43*flash)*(1-u.viewMix.value)
    material.transparent=u.viewMix.value>0
  }
  function lighting(matrix){
    u.corePos.value.copy(heart.position).applyMatrix4(matrix)
    u.tipPos.value.copy(tipJewel.position).applyMatrix4(matrix)
  }
  function dispose(){
    if(disposed)return
    disposed=true
    bloom.dispose()
    u.display.value.dispose()
    material.dispose()
    if(--users===0){
      for(const part of Object.values(shared.parts))part.dispose()
      for(const map of Object.values(shared.maps))map.dispose()
      shared.glow.dispose()
      shared=null
    }
  }
  return {body,effects,pose,lighting,dispose,u,equipment}
}

export function gearExhibit(level=1,hunt=true){
  const root=new T.Group()
  const unit=10/91.9
  const g=projector(true)
  g.body.scale.setScalar(unit)
  g.body.rotation.y=PI/2
  g.body.position.set(-38.05*unit,.36*unit,0)
  root.add(g.body)
  g.u.unit.value=unit
  g.u.day.value=.78
  g.u.sunlight.value.set(-.42,.84,.53).normalize()
  const matrix=new T.Matrix4()
  root.userData.update=dt=>g.pose(dt,hunt,level,5,5,0,0)
  root.userData.update(0)
  g.equipment.renderOrder=-1
  g.equipment.onBeforeRender=(renderer,scene,camera)=>{
    g.u.unit.value=g.body.matrixWorld.getMaxScaleOnAxis()
    g.lighting(matrix.multiplyMatrices(camera.matrixWorldInverse,g.body.matrixWorld))
  }
  root.userData.dispose=g.dispose
  return root
}

export function createGear(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,16/9,.5,160)
  const {body,effects,pose,lighting,u,dispose}=projector()
  scene.add(body)
  const shadows=closeUpShadows(scene,body,effects,u)
  const ndc=v3(),sun=v3(-.5,.5,-.6).normalize()
  let quality=2,aspect=-1,phase=0,motion=0,running=0,duck=0,away=0,dx=0,dy=0,pushTime=9
  let warm=false,zoomed=false,swimming=0
  function update(dt,s){
    dt=clamp(dt,0,.1)
    if(aspect!==s.aspect){
      aspect=s.aspect
      const k=Math.min(1,aspect/1.49),width=16/9
      const xShift=.245*Math.max(0,1-width/aspect)
      camera.setViewOffset(width,1,width/2-aspect*(.5+xShift)/k,1-1/k,aspect/k,1/k)
    }
    const t=s.time,i=clamp(s.aim||0),speed=Math.max(0,s.speed||0),load=clamp(s.reloading||0)
    const capacity=Math.max(1,s.capacity??5),count=clamp(s.ammo??capacity,0,capacity)
    const tilt=Math.sin(PI*smooth(0,1,load)),swing=Math.sin(TAU*load)
    phase=(phase+dt*PI*speed/(s.crouch ? .62 : .72+.111*speed))%TAU
    motion=damp(motion,clamp(speed/4),11,dt)
    running=damp(running,s.sprint?1:0,9,dt)
    duck=damp(duck,s.crouch?1:0,8,dt)
    if(!warm){away=s.hidden?1:0;warm=true}
    away=damp(away,s.hidden?1:0,s.hidden?19:10,dt)
    dx=damp(dx,clamp(s.lookX||0,-4,4),12,dt)
    dy=damp(dy,clamp(s.lookY||0,-4,4),12,dt)
    pushTime+=dt
    const flash=Math.exp(-14*pushTime),rebound=Math.sin(24*pushTime)*flash
    const still=(1-i*.84)*(1-duck*.26)
    swimming=damp(swimming,s.swim?1:0,5.3,dt)
    const wade=swimming*(1-i)
    const stroke=wade*Math.sin(t*4.05)*motion
    const stride=motion*still*(1+running*.6)*(1-wade*.93)
    const side=stride*Math.sin(phase)
    const up=stride*Math.cos(phase*2)
    const breath=Math.sin(t*1.67)*still
    const aim=smooth(0,1,i)
    body.position.set(
      10.1+stroke*.71-9.72*aim+1.23*side+.38*Math.cos(t*1.15)*still-.44*dx*still+running*3.23+away*6-7.91*tilt,
      -12.15-wade*(3.74+motion*3.23)+stroke*1.04+9.48*aim-.57*duck+.26*breath+.66*up+.42*dy*still-7.35*running-67*away+3.69*rebound+1.43*swing,
      -97.3+6*aim+.77*side+5.25*rebound+.33*breath+running*1.15-1.42*tilt
    )
    body.rotation.set(
      .091+.064*wade+.026*aim+.011*up+.007*breath+.007*dy*still+.073*rebound-.075*running-.32*away+.056*swing,
      .25-.241*aim+.013*side+.011*dx*still+.12*running+.046*tilt,
      -.076+stroke*.039-.143*wade+.073*aim+.034*side+.013*dx*still+.042*duck-.31*running-.59*away+.42*tilt,"YXZ"
    )
    u.viewMix.value=smooth(.615,.966,i)
    pose(dt,!!s.hunt,s.level??1,count,capacity,load,flash)
    quality=s.quality??2
    u.day.value=clamp(s.daylight??1)
    u.sunlight.value.copy(s.sunDir||sun).normalize()
    body.updateMatrix()
    lighting(body.matrix)
    ndc.copy(u.tipPos.value).project(camera)
    zoomed=i>=.966
    if(zoomed)ndc.set(0,-.021,.99)
  }
  function render(renderer){
    if(away>.98||zoomed)return
    const clear=renderer.autoClear
    renderer.autoClear=false
    try{
      shadows.draw(renderer,quality)
      renderer.clearDepth()
      if(u.viewMix.value>0)shadows.mask(renderer,camera)
      renderer.render(scene,camera)
    }finally{renderer.autoClear=clear}
  }
  return {update,render,fire(){pushTime=0},tip(){return ndc.clone()},dispose(){shadows.dispose();dispose()}}
}
