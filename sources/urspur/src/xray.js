import * as T from 'three'
import {v3,clamp,smooth,mix} from './math.js'
import {internalCast} from './xray-bones.js'
import {xrayMaterials} from './xray-light.js'
import {createSparks} from './xray-sparks.js'

export const xrayDuration=2.65
const {abs,min,max,sin,cos,exp}=Math

// Place the fantasy flash on a visible facet of the posed inner cast. Use the
// very same joint matrices as the renderer, even for lifted toes or bent tails.
function resonance(cast,contact,dir,unit){
  const pos=cast.geometry.attributes.position,family=cast.geometry.attributes.color
  const p=v3(),centre=v3(),delta=v3()
  let best=Infinity
  for(let i=0;i<pos.count;i+=3){
    const tag=family.getX(i)
    if(tag!==0&&tag!==5&&tag!==6&&tag!==8)continue
    cast.getVertexPosition(i,p)
    delta.copy(p).sub(contact)
    const along=dir.dot(delta)
    const side2=Math.max(0,delta.lengthSq()-along*along)
    const cost=side2*2.39+(along-.346*unit)**2+max(0,-along)*unit*2.
    if(cost<best){
      best=cost
      centre.copy(p)
    }
  }
  if(!Number.isFinite(best))centre.copy(contact).addScaledVector(dir,.3*unit)
  return centre
}

export function createXray(scene,env={}){
  const layer=new T.Group()
  layer.name='Nachbild'
  layer.renderOrder=3080
  layer.matrixAutoUpdate=false
  const light=xrayMaterials(),u=light.uniforms
  const plane=new T.PlaneGeometry(2,2)
  function add(material,order,skinned=false){
    const mesh=skinned?new T.SkinnedMesh(undefined,material):new T.Mesh(plane,material)
    mesh.matrixAutoUpdate=false
    mesh.frustumCulled=false
    mesh.renderOrder=order
    if(skinned)mesh.boundingSphere=new T.Sphere(v3(),20)
    layer.add(mesh)
    return mesh
  }
  // Clear only depth between the three layers. The original scene stays visible
  // through the vignette, while even a nearby tree cannot cut into the cast.
  add(light.screen,0)
  const back=add(light.back,1,true)
  add(light.clear,2)
  const cast=add(light.skeleton,3,true)
  add(light.clear,4)
  const mask=add(light.mask,5,true)
  const sheen=add(light.sheen,6,true)
  add(light.clear,7)
  const animateSparks=createSparks(layer,u,env)
  const ambient=add(light.ambient,12,true)
  const source=v3(),curve=v3(),side=v3(),entry=v3(),exit=v3(),pan=v3(),snout=v3()
  const focus=v3(),look=v3(),view=v3(),right=v3(),up=v3(0,1,0)
  const contact=u.contact.value,dir=u.pathDir.value,centre=u.centre.value,star=u.star.value
  let captured=null,oldCamera=null,unit=1,radius=1,scale=1,arrival=1,hand=1,bend=0
  let stature=0,midHeight=0
  function begin(d,impact,direction,origin,endpoint){
    end()
    const {mesh}=d
    const inside=internalCast(d)
    mesh.updateMatrixWorld(true)
    mesh.skeleton.update()
    captured={mesh,visible:mesh.visible}
    layer.matrix.copy(mesh.matrixWorld)
    layer.matrixWorldNeedsUpdate=true
    scene.add(layer)
    for(const obj of [back,cast,mask,sheen,ambient]){
      obj.geometry=obj===cast||obj===ambient?inside.geometry:mesh.geometry
      obj.bind(mesh.skeleton,mesh.bindMatrix)
    }
    layer.updateMatrixWorld(true)
    mesh.visible=false
    const inverse=mesh.matrixWorld.clone().invert()
    scale=mesh.getWorldScale(view).x
    unit=u.unit.value=inside.unit
    contact.copy(impact).applyMatrix4(inverse)
    dir.copy(direction).transformDirection(inverse)
    if(endpoint)centre.fromArray(endpoint)
    else centre.copy(resonance(cast,contact,dir,unit))
    const distance=contact.distanceTo(centre)
    radius=u.radius.value=clamp(.24*unit+.739*distance,.35*unit,.849*unit)
    const length=u.spindle.value=(d.kind==='raptor'||d.kind==='hypsi'?.117:.18)/scale
    source.copy(contact).addScaledVector(dir,-.5*length)
    curve.copy(contact).addScaledVector(dir,.39*distance)
    star.copy(source)
    entry.copy(origin).applyMatrix4(inverse).sub(contact).normalize()
    if(entry.lengthSq()<.8)entry.copy(dir).negate()
    right.crossVectors(dir,up).normalize()
    look.crossVectors(right,dir).normalize()
    entry.addScaledVector(right,.155).addScaledVector(look,.159).normalize()
    hand=entry.x<0?-1:1
    // Turn the camera enough for a broadside arrival to read in profile. The
    // second half widens to include the adjacent part of the animal.
    const flight=look.subVectors(centre,source).normalize()
    const angle=mix(.162,.963,smooth(.19,.984,abs(flight.x)))
    const loss=z=>{
      side.set(hand*cos(angle),.128,z*sin(angle)).normalize()
      // Keep the crystal in profile even for diagonal or steep arrivals.
      return abs(side.dot(flight))+.143*abs(side.dot(dir))-.08*side.dot(entry)-.1*side.dot(right)
    }
    const z=loss(-1)<loss(1)?-1:1
    side.set(hand*cos(angle),.128,z*sin(angle)).normalize()
    u.inspect.value.copy(side)
    exit.set(hand,.116,-z*.227).normalize()
    pan.copy(d.rig.torso.getWorldPosition(look)).applyMatrix4(inverse)
    pan.lerp(d.rig.head.getWorldPosition(look).applyMatrix4(inverse),d.kind==='brachio'?.023:.292)
    pan.sub(centre)
    pan.x*=.253
    pan.clampLength(0,2.217*unit)
    snout.copy(inside.snout).applyMatrix4(d.rig.head.matrixWorld).applyMatrix4(inverse)
    bend=smooth(.74,2.38,abs(centre.z)/unit)
    // Sample the frozen outline only once. The rising sail and the long
    // sauropod neck are much taller than a generic torso-based framing.
    let low=Infinity,high=-Infinity
    for(let i=0;i<mesh.geometry.attributes.position.count;i+=13){
      mesh.getVertexPosition(i,look)
      low=min(low,look.y);high=max(high,look.y)
    }
    stature=high-low
    midHeight=(high+low)*.5
    arrival=.741/scale
  }
  function update(camera,elapsed){
    if(!captured)return
    if(!oldCamera)oldCamera={camera,near:camera.near,fov:camera.fov}
    const t=u.t.value=clamp(elapsed,0,xrayDuration)
    const travel=clamp(t/1.15),age=max(0,t-1.15)
    const burst=smooth(1.13,1.222,t)*exp(-age*5.87)
    const reveal=1.-exp(-t*3.48)
    const widen=smooth(1.491,2.672,t)
    u.aspect.value=camera.aspect
    u.reach.value=.018+t*(1.56+4.16*smooth(.0,.833,t))
    u.blast.value=4.2*(1.-exp(-age*1.63))
    star.copy(source).lerp(curve,travel)
    look.copy(curve).lerp(centre,travel)
    star.lerp(look,travel)
    ambient.visible=env.quality!==0
    animateSparks(t,source,curve,centre)
    const alpha=clamp(.15*smooth(.0,.28,t)+travel)
    focus.copy(star).lerp(centre,.167*alpha)
    const narrow=smooth(1.38,.447,camera.aspect)
    focus.addScaledVector(pan,.517*widen)
    const whole=smooth(.018,.85,widen)*(1.-bend)
    focus.y=mix(focus.y,midHeight,whole)
    focus.y+=unit*burst*(.013*sin(age*45.)+.011*cos(age*69.))
    view.copy(entry).lerp(side,reveal).normalize()
    view.lerp(exit,smooth(.959,2.947,t)).normalize()
    const vertical=max(1.,Math.sqrt(1./camera.aspect))
    const portrait=vertical*(1.+.553*widen*narrow)
    const pull=max(.822*unit+radius*2.43,u.spindle.value*4.83,1.652*unit)
    // Preserve the head profile in the final shot, including on narrow screens.
    const wide=pull+unit*(5.83-1.868*bend)*.83
    const span=wide*vertical*(1.+.47*narrow)
    const headroom=max(0.,stature/.508-span)
    const width=(span+headroom*(1.-bend))*.274*camera.aspect
    const nudge=clamp(snout.z-centre.z-pan.z*.45-width,0,2.66*unit)
    focus.z+=nudge*smooth(.0,.864,widen)*(1.-bend)
    const distance=mix(arrival,pull,smooth(0,.813,t))
      +unit*(widen*(5.83-1.868*bend)-.11*burst)
    look.copy(focus).addScaledVector(view,distance*portrait+headroom*whole)
    camera.position.copy(look).applyMatrix4(layer.matrix)
    camera.lookAt(focus.applyMatrix4(layer.matrix))
    camera.rotateZ(hand*(.057*sin(t*2.76)*exp(-t*.391)+.015*burst*cos(74.*age)))
    camera.near=min(.013,unit*scale*.016)
    camera.fov=38.-3.2*sin(Math.min(1.,t/2.57)*Math.PI)+1.474*burst
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  function end(){
    if(!captured)return
    captured.mesh.visible=captured.visible
    captured=null
    scene.remove(layer)
    if(oldCamera){
      const {camera,near,fov}=oldCamera
      camera.near=near
      camera.fov=fov
      camera.updateProjectionMatrix()
      oldCamera=null
    }
  }
  return {begin,update,end}
}
