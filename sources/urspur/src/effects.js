import * as T from 'three'
import {v3,rand,TAU,PI,col,clamp,smooth,sphereTexture} from './math.js'
import {height} from './terrain.js'
import {species} from './species.js'

function fossil(){
  const c=document.createElement('canvas'),s=128;c.width=c.height=s
  const p=c.getContext('2d')
  p.translate(64,62);p.rotate(Math.PI)
  p.fillStyle='white'
  p.beginPath()
  p.moveTo(-9,43);p.bezierCurveTo(-22,38,-21,25,-25,19);p.bezierCurveTo(-34,13,-41,-6,-51,-25)
  p.quadraticCurveTo(-47,-27,-37,-21);p.bezierCurveTo(-28,-20,-22,-9,-14,-7)
  p.quadraticCurveTo(-10,-8,-11,-17);p.lineTo(-8,-34);p.quadraticCurveTo(-7,-41,0,-58)
  p.bezierCurveTo(9,-49,14,-20,11,-11);p.quadraticCurveTo(11,-4,19,-9)
  p.lineTo(35,-21);p.quadraticCurveTo(46,-26,52,-27);p.bezierCurveTo(43,1,39,12,22,22)
  p.quadraticCurveTo(15,35,10,43);p.quadraticCurveTo(0,49,-9,43);p.fill()
  p.globalCompositeOperation='destination-out'
  p.fillStyle='#0005';p.beginPath();p.ellipse(0,8,7,10,0,0,TAU);p.fill()
  const rng=rand(787)
  for(let i=0;i<300;i++){p.fillStyle='rgba(0,0,0,'+rng()*.64+')';p.fillRect(rng()*102-51,rng()*102-51,rng()*3,rng()*3)}
  const tex=new T.CanvasTexture(c);tex.anisotropy=4;return tex
}
function decals(scene,texture,cap,radial=false){
  const pos=new T.BufferAttribute(new Float32Array(cap*12),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Float32Array(cap*16),4).setUsage(T.DynamicDrawUsage)
  const uv=[],idx=[]
  for(let j=0;j<cap;j++){const k=j*4;idx.push(k,k+1,k+2,k,k+2,k+3);uv.push(0,1,1,1,1,0,0,0)}
  const g=new T.BufferGeometry()
  g.setAttribute('position',pos);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',color);g.setIndex(idx)
  const mat=new T.MeshBasicMaterial({map:texture,transparent:true,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.renderOrder=radial?4:5
  scene.add(m)
  let count=0
  function place(x,z,w,h,ang,tint,alpha,lift=.026){
    if(count>=cap||alpha<.004)return
    const sx=Math.sin(ang),sz=Math.cos(ang)
    for(let i=0;i<4;i++){
      const u=(i===0||i===3?-1:1)*w*.5,v=(i<2?-1:1)*h*.5
      const a=x+sz*u+sx*v,b=z-sx*u+sz*v
      const k=count*4+i
      pos.setXYZ(k,a,height(a,b)+lift,b);color.setXYZW(k,tint.r,tint.g,tint.b,alpha)
    }
    count++
  }
  function finish(){
    m.visible=count>0
    g.setDrawRange(0,count*6);pos.needsUpdate=color.needsUpdate=true
    count=0
  }
  return {place,finish}
}
function sparkField(scene){
  const total=428,rng=rand(533)
  const geom=new T.IcosahedronGeometry(.048,0)
  const material=new T.MeshBasicMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false})
  const mesh=new T.InstancedMesh(geom,material,total)
  mesh.frustumCulled=false;mesh.count=0;mesh.visible=false
  scene.add(mesh)
  const motes=[],item=new T.Object3D(),tint=col(0)
  function burst(location,hue,force=1){
    for(let i=0;i<44;i++){
      const life=.253+rng()*.49
      const dir=v3(rng()-.5,rng()-.282,rng()-.5).normalize().multiplyScalar((1.41+rng()*4.1)*force)
      motes.push({p:location.clone(),v:dir,life,total:life,hue,size:.476+rng()})
    }
  }
  function update(dt,animals,time,cam){
    let n=0
    for(let j=motes.length-1;j>=0;j--){
      const m=motes[j]
      m.life-=dt
      if(m.life<=0){motes.splice(j,1);continue}
      m.p.addScaledVector(m.v,dt);m.v.y-=dt*6.45;m.v.multiplyScalar(Math.exp(-dt*1.865))
      if(n>=total)continue
      const power=m.life/m.total
      item.position.copy(m.p);item.scale.setScalar(m.size*power);item.updateMatrix()
      mesh.setMatrixAt(n,item.matrix);mesh.setColorAt(n++,tint.copy(m.hue).multiplyScalar(power*2.7))
    }
    for(const a of animals){
      if(a.state!=='dazed'||!a.visible)continue
      for(let j=0;j<7&&n<total;j++){
        const angle=j*TAU/7+time*3.23,r=species[a.kind].view*a.size
        item.position.set(a.x+Math.sin(angle)*r*.69,a.y+r*1.79+.157*Math.sin(angle*2+time),a.z+Math.cos(angle)*r*.69)
        item.scale.setScalar(1.7)
        item.updateMatrix();mesh.setMatrixAt(n,item.matrix);mesh.setColorAt(n++,tint.set(j%2?0xff8630:0xffe969).multiplyScalar(2.72))
      }
    }
    mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  return {burst,update}
}

export function createEffects(scene,env){
  const dots=sphereTexture(2.6),shadow=decals(scene,dots,240,true),prints=decals(scene,fossil(),350)
  const glows=decals(scene,dots,350),motes=sparkField(scene)
  const amber=col(0xf8a732).multiplyScalar(2.18),cyan=col(0x43f5e1).multiplyScalar(2.25),white=col(0xfee8ad).multiplyScalar(1.24),brown=col(0x2d1f15),black=col(0x080908)
  const origin=v3(),end=v3(),axis=v3(),middle=v3(),up=v3(0,1,0),toe=v3()
  const rays=[]
  for(let i=0;i<3;i++){
    const beam=new T.Mesh(new T.CylinderGeometry(1,1,1,9,1,true),new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    beam.frustumCulled=false;beam.visible=false;scene.add(beam);rays.push(beam)
  }
  const impact=new T.Sprite(new T.SpriteMaterial({map:dots,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  impact.visible=false;scene.add(impact)
  const ring=new T.Mesh(new T.TorusGeometry(1,.024,5,45),new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  ring.visible=false;scene.add(ring)
  let life=2,power=0,rayTint=cyan
  function pulse(point,raw,hit,lethal,tip){
    rayTint=lethal?amber:cyan
    life=0;power=raw
    end.copy(point)
    origin.copy(tip);origin.z=0;origin.unproject(env.camera).sub(env.camera.position).normalize().multiplyScalar(.71).add(env.camera.position)
    for(const beam of rays)beam.material.color.copy(rayTint)
    rays[0].material.color.set(0xeaffff)
    axis.subVectors(end,origin);middle.copy(origin).addScaledVector(axis,.5)
    const length=axis.length()
    axis.normalize()
    for(const beam of rays){
      beam.position.copy(middle)
      beam.quaternion.setFromUnitVectors(up,axis)
      beam.scale.y=length
    }
    impact.material.color.copy(rayTint)
    impact.position.copy(end).addScaledVector(axis,-.26)
    ring.position.copy(impact.position)
    ring.material.color.copy(rayTint)
    ring.quaternion.copy(env.camera.quaternion)
    if(hit||length<166)motes.burst(impact.position,rayTint,.57+power)
  }
  function update(dt,t,player,animals,atlas,tracks,highlight,selected){
    life+=dt
    for(let i=0;i<3;i++){
      const beam=rays[i]
      beam.visible=life<.247
      const r=(.006+i*i*.018)*(.93+life*3+power*1.306)
      beam.scale.x=beam.scale.z=r
      beam.material.opacity=Math.max(0,1-life*4.144)**2*[.97,.48,.105][i]
    }
    impact.visible=life<.398
    if(impact.visible){
      impact.scale.setScalar(4.4*power+2.7*life)
      impact.material.opacity=clamp(1-life*2.586)*1.273
    }
    ring.visible=life<.381
    if(ring.visible){ring.scale.setScalar(.24+life*(1.847+power*2.24));ring.material.opacity=clamp(.65-life*1.7)}
    motes.update(dt,animals,t,env.camera)
    for(const d of atlas.values()){
      if(!d.mesh.visible)continue
      const a=d.a,s=species[d.kind],r=s.radius*a.size
      if(a.y<-.12||(a.x-player.x)**2+(a.z-player.z)**2>110**2)continue
      shadow.place(a.x,a.z,r*4.315,r*6.9,a.yaw,black,.684,.044)
      d.mesh.updateMatrixWorld(true)
      if(a.state==='fallen')continue
      for(const limb of d.limbs){
        const bone=d.rig[limb.prefix+'toes']
        if(!bone)continue
        toe.setFromMatrixPosition(bone.matrixWorld)
        const amount=clamp(1.17-(toe.y-height(toe.x,toe.z))*.96)
        const reach=limb.r*s.size*a.size
        shadow.place(toe.x,toe.z,reach*3.34,reach*4.64,a.yaw,black,amount*.976,.031)
      }
    }
    shadow.finish()
    for(const p of tracks){
      const d2=(p.x-player.x)**2+(p.z-player.z)**2
      const linked=selected===p.animalId, active=highlight>.08||linked||p.pulse
      if(d2>(active?56*56:17*17))continue
      const size=clamp(species[p.kind].radius*.54,.367,.933)*p.size
      const fade=smooth(active?56:17,active?26:9,Math.sqrt(d2))*clamp((150-p.age)*.07)
      const glow=active?.81+.182*Math.sin(t*3.7+p.id*.63):0
      const shade=p.pulse?cyan:linked?amber:highlight>.08?white:brown
      if(active)glows.place(p.x,p.z,size*2.4,size*2.66,p.yaw,shade,fade*glow*.42,.082)
      prints.place(p.x,p.z,size*(active?1.38:1),size*(active?1.66:1.23),p.yaw,shade,fade*(active?glow:.786),active?.069:.022)
    }
    prints.finish();glows.finish()
  }
  return {pulse,update}
}
