import * as T from 'three'
import {clamp,smooth,v3} from './math.js'
import {organCast} from './xray-bones.js'

// A report is an immutable frame of the stylised animal. Positions are local
// to the mesh and the pose travels with them, independent of world coordinates.
export const zones={
  heart:'Herz',lung:'Lunge',body:'Rumpf',head:'Kopf',neck:'Hals',leg:'Bein',
  arm:'Arm',flipper:'Flosse',tail:'Schwanz',crest:'Rückenaufsatz'
}
export const grades=['','Einfach','Sauber','Perfekt']
export const zoneName=h=>h?(h.glance?'Streifschuss · ':'')+zones[h.zone]:''
export const quality=item=>item?.shots?.length?grades[item.tier]:''
export const maxShots=24
export function grade(hits,count){
  const final=hits.at(-1)
  if(final?.zone==='heart'&&count===1)return 3
  const weak=h=>h.glance||['leg','arm','flipper','crest','tail'].includes(h.zone)
  return count>hits.length||hits.some(weak)?1:2
}

// Quantise transforms once per recorded contact. Position, quaternion and
// scale matter: e.g. the neck and the crests use all three on some species.
export function packPose(mesh){
  const bones=mesh.skeleton.bones,data=new DataView(new ArrayBuffer(bones.length*20))
  let j=0
  for(const b of bones){
    for(const v of b.position){data.setInt16(j,Math.round(v*1800));j+=2}
    for(const v of b.quaternion){data.setInt16(j,Math.round(v*32767));j+=2}
    for(const v of b.scale){data.setInt16(j,Math.round(v*4096));j+=2}
  }
  return btoa(String.fromCharCode(...new Uint8Array(data.buffer)))
}
export function unpackPose(mesh,encoded){
  let bytes
  try{bytes=atob(encoded)}catch{return false}
  const bones=mesh.skeleton.bones
  if(bytes.length!==20*bones.length)return false
  const data=new DataView(Uint8Array.from(bytes,c=>c.charCodeAt(0)).buffer)
  let j=0
  const get=divisor=>{const n=data.getInt16(j)/divisor;j+=2;return n}
  for(const b of bones){
    b.position.set(get(1800),get(1800),get(1800))
    b.quaternion.set(get(32767),get(32767),get(32767),get(32767)).normalize()
    b.scale.set(get(4096),get(4096),get(4096))
  }
  mesh.updateMatrixWorld(true)
  return true
}
export function validShot(h){
  const pt=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<35)
  return h&&Object.hasOwn(zones,h.zone)&&typeof h.glance==='boolean'&&pt(h.start)&&pt(h.end)&&
    Number.isInteger(h.before)&&Number.isInteger(h.after)&&h.before>=0&&h.after>=h.before&&h.after<=1000&&
    Number.isInteger(h.level)&&h.level>0&&h.level<=5&&Number.isInteger(h.range)&&h.range>=1&&h.range<=1600&&
    typeof h.pose==='string'&&h.pose.length>0&&h.pose.length<12000&&/^[a-zA-Z0-9+/]+={0,2}$/.test(h.pose)
}
export const validReport=shots=>Array.isArray(shots)&&shots.length>0&&shots.length<=maxShots&&shots.every(validShot)

const packPoint=point=>point.toArray().map(n=>Math.round(n*10000)/10000)
function partName(bone,S){
  for(let b=bone;b?.isBone;b=b.parent){
    const name=b.name
    if(/^(tail|end|tip|fin|stegoWhip)/i.test(name))return 'tail'
    if(/^(arm|wrist|elbow)/i.test(name))return 'arm'
    if(/^[bf][lr](hip|knee|ankle|toes|digit)/i.test(name))return S.aquatic?'flipper':'leg'
    if(/^(neck|cervical|hyCervix)/i.test(name))return 'neck'
    if(/^(head|jaw)/i.test(name))return 'head'
  }
  return 'body'
}
function surfaceZone(model,contact){
  const {mesh,spec:S}=model
  const {skinIndex,skinWeight,position}=mesh.geometry.attributes
  const weights=new Map(),rest=v3(),v=v3()
  const {a,b,c}=contact.face
  for(const [i,index] of [a,b,c].entries()){
    const k=contact.barycoord.getComponent(i)
    rest.addScaledVector(v.fromBufferAttribute(position,index),k)
    for(let n=0;n<4;n++){
      const amount=k*skinWeight.getComponent(index,n)
      if(amount<.001)continue
      const part=partName(mesh.skeleton.bones[skinIndex.getComponent(index,n)],S)
      weights.set(part,(weights.get(part)||0)+amount)
    }
  }
  const main=[...weights].sort((a,b)=>b[1]-a[1])[0]?.[0]||'body'
  if((model.kind==='stego'||model.kind==='spino')&&main!=='head'){
    const [z,y,w,r]=S.body.reduce((p,b)=>Math.abs(rest.z-b[0])<Math.abs(rest.z-p[0])?b:p)
    if(rest.y>y+1.04*r)return 'crest'
  }
  return main
}

// The luminous organs in the cinematic and inspection views are the actual
// hit volumes. Both move rigidly with the torso. Test in that joint's bind
// space so a turn, an animated stride or a slope do not move the hit box.
function intersectOrgan(ray,cast,part,limit){
  const {start,count}=cast[part],index=cast.geometry.index.array
  const pos=cast.geometry.attributes.position
  const a=v3(),b=v3(),c=v3(),point=v3()
  let entry=Infinity,exit=Infinity
  for(let i=start;i<start+count;i+=3){
    a.fromBufferAttribute(pos,index[i]);b.fromBufferAttribute(pos,index[i+1]);c.fromBufferAttribute(pos,index[i+2])
    if(!ray.intersectTriangle(a,b,c,false,point))continue
    const t=point.distanceTo(ray.origin)
    if(t<entry){
      if(entry-t>1e-5)exit=entry
      entry=t
    }else if(t-entry>1e-5)exit=Math.min(exit,t)
  }
  if(entry>limit)return null
  // The two lungs are separate. Use the nearest interval rather than
  // projecting the endpoint into the empty gap between them.
  return Number.isFinite(exit)?entry+Math.min((Math.min(limit,exit)-entry)*.43,cast.unit*.162):entry
}
function organHit(model,ray,span){
  const {mesh,rig}=model
  const joint=mesh.skeleton.bones.indexOf(rig.torso)
  const toRest=new T.Matrix4().multiplyMatrices(rig.torso.matrixWorld,mesh.skeleton.boneInverses[joint])
    .invert().multiply(mesh.matrixWorld)
  const local=ray.clone().applyMatrix4(toRest)
  const cast=organCast(model)
  for(const key of ['heart','lungs']){
    const t=intersectOrgan(local,cast,key,span)
    if(t==null)continue
    return {zone:key==='heart'?'heart':'lung',point:local.at(t,v3()).applyMatrix4(toRest.invert())}
  }
}

// A raised foot or tail in front of the chest must not count as a heart hit.
// Follow the continuous shell, bridging only tiny gaps between skin details.
function shellDepth(hits,dir,scale,unit){
  const first=hits[0].distance
  let depth=0,n=0,previous=-1,side=0
  for(const h of hits){
    const at=(h.distance-first)/scale
    const sign=h.face.normal.dot(dir)<0?1:-1
    if(Math.abs(at-previous)<1e-5&&side===sign)continue
    if(n===0&&at-depth>unit*.082)break
    previous=at;side=sign
    n=Math.max(0,n+sign)
    depth=at
  }
  return Math.max(.002,depth)
}

export function evaluateImpact(result,direction,base,level,range){
  const {model,contact,hits,animal}=result
  const {mesh,spec:S}=model
  const inverse=mesh.matrixWorld.clone().invert()
  const ray=new T.Ray(contact.point.clone().applyMatrix4(inverse),direction.clone().transformDirection(inverse))
  const size=mesh.getWorldScale(v3()).x
  const unit=Math.max(...S.body.map(p=>p[3]))
  const depth=shellDepth(hits,ray.direction,size,unit)
  const organ=organHit(model,ray,depth)
  const zone=organ?.zone||surfaceZone(model,contact)
  const direct=Math.abs(contact.face.normal.dot(ray.direction))
  const end=organ?.point||ray.at(Math.min(depth*.47,unit*.68),v3())
  const thin=depth/unit
  const glance=!organ&&(thin<.23||thin<.72&&direct<.23)
  const ratio={heart:1,lung:1.55,head:1.13,neck:.83,body:1,leg:.31,arm:.22,flipper:.27,tail:.25,crest:.11}[zone]
  const solid=organ?1:.61+.39*smooth(.16,.91,thin)
  const soft=['tail','leg','arm','flipper','crest'].includes(zone)
  const amount=zone==='heart'?1:Math.min(glance?.14:soft?.43:1,base/S.resistance*ratio*solid*(glance?.18:1))
  const before=clamp(animal.progress)
  const report={zone,glance,range,level,start:packPoint(ray.origin),end:packPoint(end),pose:packPose(mesh),
    before:Math.round(before*1000),after:Math.round(clamp(before+amount)*1000)}
  return {power:amount*S.resistance,report}
}
