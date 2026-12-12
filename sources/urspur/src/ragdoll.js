import {Quaternion,Matrix4,Euler} from 'three'
import {clamp,smooth,v3} from './math.js'
import {height} from './terrain.js'

// Reduced-coordinate ragdoll. A solid trunk has six free coordinates and the
// rest of the articulated body is solved in parent-space rotations. This
// makes length and joint attachments exact, even during a heavy impact.
const {sin,cos,sqrt,min,max,abs,exp}=Math
const H=1/96, EPS=1e-5
const quat=()=>new Quaternion()
const V=v3(),U=v3(),N=v3(),Q=quat(),W=quat(),J=quat()
const map=new WeakMap()
const rigid=/^(?:torso|neck|cervical\d*|hyCervix|head|jaw|tail|tip|end|fin|stegoWhip|tailWhip|[bf][lr](?:hip|knee|ankle|toes)|(?:arm|elbow|wrist|hand|fingers)[LR])$/
const axis=[]
for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
  if(i||j||k)axis.push([i,j,k])
}
for(let i=0;i<54;i++){
  const a=i*2.39996323,y=(i+.5)/27-1,r=sqrt(max(0,1-y*y))
  axis.push([cos(a)*r,y,sin(a)*r])
}

// Extract a sparse support shell from the actual mesh once per species.
// Retain all bone influences for each point, including claw tips, horns,
// feathers and the transitions across the shoulders. No per-frame skin scan.
function makeHull(mesh){
  const g=mesh.geometry
  if(map.has(g))return map.get(g)
  const {position,skinWeight,skinIndex}=g.attributes
  const p=position.array,w=skinWeight.array,ix=skinIndex.array
  const inv=mesh.skeleton.boneInverses
  const groups=inv.map(()=>[])
  for(let i=0;i<position.count;i++){
    const j=4*i
    let k=j
    for(let n=j+1;n<j+4;n++)if(w[n]>w[k])k=n
    groups[ix[k]].push(i)
  }
  const shell=[]
  for(const [index,list] of groups.entries()){
    if(!list.length)continue
    const major=rigid.test(mesh.skeleton.bones[index].name)||mesh.skeleton.bones[index].name.startsWith('fan')
    const used=new Set()
    for(let k=0;k<(major?axis.length:26);k++){
      const [x,y,z]=axis[k]
      let best=-Infinity,point=0
      for(let j=0;j<list.length;j++){
        const i=3*list[j],l=p[i]*x+p[i+1]*y+p[i+2]*z
        if(l>best){best=l;point=list[j]}
      }
      used.add(point)
    }
    for(const i of used){
      const v=v3().fromArray(p,3*i),links=[]
      let weight=0
      for(let j=4*i;j<4*i+4;j++){
        if(w[j]<.00001)continue
        if(ix[j]===index)weight+=w[j]
        else links.push({i:ix[j],pos:v.clone().applyMatrix4(inv[ix[j]]),weight:w[j]})
      }
      shell.push({i:index,pos:v.applyMatrix4(inv[index]),weight,links:links.length?links:null})
    }
  }
  map.set(g,shell)
  return shell
}

// wn is the passive joint frequency, damping controls recoil, inv is relative
// inverse rotational inertia and cone bounds additional contact displacement.
function profile(name){
  if(name==='torso')return [5.65,.774,1.31,.26,.0]
  if(name==='neck')return [8,.56,4.3,.55,.57]
  if(name==='head')return [10.5,.57,9,.5,.75]
  if(name==='jaw')return [12.5,.48,5,.31,.52]
  if(name.startsWith('cervical')||name==='hyCervix')return [10.1,.69,2.38,.22,.33]
  if(name==='tail')return [7.6,.6,3,.43,.86]
  if(name==='tip')return [7.1,.51,5.1,.52,.78]
  if(/^(end|fin|tailWhip|stegoWhip)$/.test(name))return [8.44,.45,9,.72,.95]
  if(name.endsWith('hip'))return [12,.76,9.7,.58,.6]
  if(name.endsWith('knee'))return [13.7,.72,13,.63,.67]
  if(name.endsWith('ankle'))return [12.5,.63,19,.52,.71]
  if(name.endsWith('toes'))return [12.1,.48,22,.58,.81]
  return [10.6,.64,16,.55,.64]
}
function snapshotBone(b){
  return {p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()}
}
function copyBone(b,m){
  b.position.copy(m.p);b.quaternion.copy(m.q);b.scale.copy(m.s)
}
export function releaseRagdoll(d){
  if(d.ragdoll){
    const rb=d.ragdoll
    for(const j of rb.all)copyBone(j.b,j.start)
    copyBone(d.mesh,rb.oldMesh)
    d.ragdoll=null;d.down=0
  }
  d.hadLivePose=true
}
function facingSign(a,fall,preview){
  const u=cos(a.yaw),v=-sin(a.yaw)
  const push=u*(fall?.dx||0)+v*(fall?.dz||0)
  const slope=preview?0:(height(a.x-u,a.z-v)-height(a.x+u,a.z+v))*.45
  return abs(push)>.065?-Math.sign(push):abs(slope)>.058?-Math.sign(slope):(a.id%2===0?-1:1)
}
function makeState(d,a,time,preview,poseSkeleton){
  const fall=a.fall
  const side=facingSign(a,fall,preview)
  const age=max(0,a.age||0),S=d.spec,factor=S.size*a.size
  const span=max(.45,S.hind[1]*factor),weight=clamp(sqrt(span/2.26),.59,1.48)
  const x=a.x,y=a.y,z=a.z
  const {mesh}=d,bones=mesh.skeleton.bones
  if(!d.hadLivePose||age>.185||abs(mesh.scale.x-factor)>.0001||mesh.position.distanceToSquared(a)>1.24){
    d.down=d.walk=d.grazing=0
    poseSkeleton(d,{...a,state:'alert',age:0,lean:0,strike:0,speed:0,call:0},max(0,time-age),.58,preview)
  }
  mesh.updateMatrixWorld(true)
  const oldMesh=snapshotBone(mesh)
  const all=bones.map((b,i)=>({i,b,name:b.name,start:snapshotBone(b),initial:b.getWorldPosition(v3()),
    dynamic:rigid.test(b.name),matrix:new Matrix4(),world:v3(),orientation:quat(),inv:quat(),corr:v3(),gradient:v3(),q0:quat(),omega:v3()}))
  const first=d.rig.torso.getWorldQuaternion(quat())
  // Query each species for the relaxed angles, facial morphs and eyelids.
  // Never run the normal pose pass over the simulated skeleton a second time.
  const key=(a.id&~1)+(side>0?1:0)
  d.down=1;d.walk=0;d.grazing=0
  poseSkeleton(d,{...a,age:3,state:'fallen',speed:0,lean:0,call:0,strike:0,id:key},3,1.6,preview)
  mesh.updateMatrixWorld(true)
  const last=d.rig.torso.getWorldQuaternion(quat())
  const joints=[],order=[]
  const bind=(b,parent=null)=>{
    const j=all[bones.indexOf(b)]
    j.parent=parent;j.rest=snapshotBone(b)
    j.offset=j.start.p.clone();j.scale=j.start.s.clone()
    j.q=j.start.q.clone();j.target=j.rest.q.clone()
    j.rigid=j.dynamic?j:parent.rigid
    j.chain=[]
    if(j.dynamic){
      j.chain.push(j);joints.push(j)
      const [wn,damping,inv,cone,gravity]=profile(j.name)
      j.rate=wn/weight;j.damping=damping
      j.inertia=inv/(span*span)
      j.cone=cone;j.gravity=gravity
      j.extent=v3();j.num=0;j.delta=v3()
      j.flex=/^(?:tail|tip|end|tailWhip|stegoWhip|fin)$/.test(j.name)?.86:
        /^(?:head|neck|hyCervix)$/.test(j.name)?.74:
        j.name==='jaw'?.23:.58
      j.low=v3();j.depth=0
    }
    if(parent)j.chain.push(...parent.chain)
    order.push(j)
    for(const child of b.children)if(child.isBone)bind(child,j)
  }
  bind(d.rig.torso)
  const root=joints[0]
  root.q.copy(first);root.target.copy(last)
  root.world.copy(root.initial)
  if(!preview){
    // Standing animation caps tilt to keep the feet planted. Once the legs
    // fold, align the resting trunk to the full average slope beneath it.
    const r=span*.94
    U.set(height(x-r,z)-height(x+r,z),2*r,height(x,z-r)-height(x,z+r)).normalize()
    Q.setFromEuler(new Euler(d.terrainPitch,a.yaw,d.terrainRoll,'YXZ'))
    V.set(0,1,0).applyQuaternion(Q)
    Q.setFromUnitVectors(V,U)
    root.target.premultiply(Q).normalize()
  }
  const rb={all,joints,order,root,side,preview,oldMesh,mesh,span,weight,factor,age:0,step:0,
    timeLimit:Math.ceil((1.22+1.23*weight)/H),origin:v3(x,y,z),id:a.id,generation:a.generation,
    previous:v3(),blend:0,velocity:v3(),dynamics:true,contacts:0,bounces:0,impact:0,points:[]}
  // A saved resting rig has no need for the collision shell or catch-up steps.
  if(!preview&&age+EPS>=rb.timeLimit*H&&restore(rb,fall?.rest))return rb
  const shell=makeHull(mesh)
  for(const p of shell){
    const bone=all[p.i],node=bone.rigid
    const links=p.links?.map(l=>({bone:all[l.i],pos:l.pos,weight:l.weight}))
    rb.points.push({node,bone,pos:p.pos,weight:p.weight,links,overlap:0})
    if(bone===node){node.extent.add(p.pos);node.num++}
  }
  // Include the mass of the distal link in a joint's moment arm.
  // This matters most on the long sauropod neck and tapering tails.
  for(let i=joints.length-1;i>=0;i--){
    const j=joints[i]
    if(j.num)j.extent.multiplyScalar(factor/j.num)
    const child=joints.find(k=>k.parent===j)
    if(child&&j!==root){
      V.copy(child.extent).applyQuaternion(child.target).multiplyScalar(.39)
      V.addScaledVector(child.rest.p,factor)
      j.extent.lerp(V,.6)
    }
    j.len=max(.083*span,j.extent.length())
    j.limit=max(j.cone,j.q.angleTo(j.target)+.09)
  }
  const fwd=v3(sin(a.yaw),0,cos(a.yaw))
  const dir=v3(fall?.dx??-side*cos(a.yaw),fall?.dy||0,fall?.dz??side*sin(a.yaw)).normalize()
  const speed=clamp(fall?.speed||0,0,12)
  const hit=v3(fall?.x??x,fall?.y??root.world.y,fall?.z??z)
  const recoil=clamp(.82*(550/max(50,S.mass))**.178,.469,1.381)
  rb.velocity.copy(dir).multiplyScalar(recoil).addScaledVector(fwd,min(2.12,speed*.221))
  rb.velocity.y=clamp(rb.velocity.y,-.71,.19)
  const kick=v3().crossVectors(V.subVectors(hit,root.initial),dir).multiplyScalar(1.09/span).clampLength(0,1.04)
  root.omega.copy(kick).addScaledVector(fwd,side*1.23/weight)
  kinematics(rb)
  if(!preview)probe(rb,true)
  for(const j of joints){
    if(!j.parent)continue
    const dx=j.initial.distanceTo(hit)/span
    const amount=exp(-dx*dx*2.19)*1.8
    V.subVectors(hit,j.initial).cross(dir).multiplyScalar(3.47/max(.24,span)).clampLength(0,2.61)
    j.omega.copy(V).multiplyScalar(amount).addScaledVector(root.omega,-.17)
    j.omega.applyQuaternion(j.parent.inv)
  }
  return rb
}

// Forward kinematics and contact probes run independently of Three's render
// matrices. The root is integrated at the origin of the torso bone.
function kinematics(rb){
  const f=rb.factor
  for(const j of rb.order){
    if(j.parent){
      j.world.copy(j.offset).applyMatrix4(j.parent.matrix)
      j.orientation.multiplyQuaternions(j.parent.orientation,j.q)
    }else j.orientation.copy(j.q)
    j.inv.copy(j.orientation).invert()
    j.matrix.compose(j.world,j.orientation,V.copy(j.scale).multiplyScalar(f))
  }
}
// Interpolate only the rendered rig. The solver always advances whole ticks,
// even in slow motion, when two or more frames can share a physics tick.
function draw(rb,alpha=1){
  const {root,mesh,factor}=rb
  const between=alpha<1&&rb.step>0&&rb.dynamics
  const blend=between?rb.lastBlend+(rb.blend-rb.lastBlend)*alpha:0
  for(const j of rb.all){
    const b=j.b
    if(between){
      b.position.lerpVectors(j.start.p,j.rest.p,blend)
      b.scale.lerpVectors(j.start.s,j.rest.s,blend)
    }else{
      b.position.copy(j.offset)
      b.scale.copy(j.scale)
    }
    const q=j.parent?b.quaternion:mesh.quaternion
    if(between)q.slerpQuaternions(j.q0,j.q,alpha)
    else q.copy(j.q)
    if(!j.parent)b.quaternion.identity()
  }
  mesh.position.copy(root.b.position).multiplyScalar(-factor).applyQuaternion(mesh.quaternion)
  mesh.position.add(between?V.lerpVectors(rb.previous,root.world,alpha):root.world)
  mesh.scale.setScalar(factor)
}
function turn(q,v,scale=1){
  const l=v.length()*scale
  if(l<1e-10)return
  const k=sin(l*.5)*scale/l
  q.premultiply(J.set(v.x*k,v.y*k,v.z*k,cos(l*.5))).normalize()
}
function difference(a,b,dest){
  W.copy(b).invert()
  Q.multiplyQuaternions(a,W)
  return dest.set(Q.x,Q.y,Q.z).multiplyScalar(Q.w<0?-2:2)
}
function limit(j){
  if(!j.parent)return
  const angle=j.q.angleTo(j.target)
  if(angle>j.limit)j.q.slerp(j.target,1-j.limit/angle)
}
function drive(rb){
  const {velocity,root,step,weight,span}=rb,t=step*H
  const drag=exp(-H*(rb.contacts?4.05:1.04)/weight)
  velocity.x*=drag;velocity.z*=drag
  velocity.y-=9.81*H
  root.world.addScaledVector(velocity,H)
  // Follow-through. A given angular speed takes longer to die out in the
  // longer bones of a sauropod than in the lighter hands of a small raptor.
  const blend=smooth(0,.29*weight,t),gravity=clamp(1.05+velocity.y*.18,.22,1)
  const slack=smooth(.14,.83,t/weight)
  const friction=1-.86*smooth(rb.timeLimit*H-.67,rb.timeLimit*H,t)
  rb.lastBlend=rb.blend;rb.blend=blend
  for(const j of rb.order){
    j.q0.copy(j.q)
    j.offset.lerpVectors(j.start.p,j.rest.p,blend)
    j.scale.lerpVectors(j.start.s,j.rest.s,blend)
    if(!j.dynamic){j.q.slerpQuaternions(j.start.q,j.target,blend);continue}
    const w=j.omega,rate=j.rate*sqrt(1-j.flex*slack*(j.parent?1:0))
    j.delta.copy(w)
    difference(j.target,j.q,V)
    const s=j===root?smooth(.012,.173*weight,t):1
    w.addScaledVector(V,H*rate*rate*s)
    if(j.parent){
      // Faster upstream rotations lead the smaller links. Their inertia
      // resists the angular acceleration, with less resistance to twist.
      const parent=j.chain[1]
      V.copy(parent.delta)
      if(parent.parent)V.applyQuaternion(parent.parent.orientation)
      V.applyQuaternion(j.parent.inv)
      U.copy(j.extent).applyQuaternion(j.q).normalize()
      V.addScaledVector(U,-.76*V.dot(U))
      w.addScaledVector(V,-.55*j.flex)
      V.copy(j.extent).applyQuaternion(j.orientation)
      // Gravitational moment about this bone's parent, expressed in the
      // frame in which its incremental rotation is stored.
      U.set(V.z,0,-V.x).applyQuaternion(j.parent.inv)
      w.addScaledVector(U,H*9.81*j.gravity*gravity/(j.len*(j.len+.16*span)))
      j.limit=max(j.cone,j.limit-H*1.63/weight)
    }
    w.multiplyScalar(friction*exp(-2*H*rate*j.damping)).clampLength(0,12/weight)
    turn(j.q,w,H)
    limit(j)
    j.delta.subVectors(w,j.delta)
  }
}
function probe(rb,initial=false){
  let low=Infinity,largest=null
  // On cliffs a live foot can already be embedded in the ground. Resolve
  // this pre-existing overlap over a few frames to avoid an abrupt launch.
  const ease=rb.preview?0:1-smooth(0,.32*rb.weight,rb.step*H)
  for(const j of rb.joints){j.depth=0;j.corr.setScalar(0)}
  for(const p of rb.points){
    const {bone,node}=p
    V.copy(p.pos).applyMatrix4(bone.matrix)
    if(p.links){
      V.multiplyScalar(p.weight)
      for(const link of p.links){
        U.copy(link.pos).applyMatrix4(link.bone.matrix)
        V.addScaledVector(U,link.weight)
      }
    }
    let distance=V.y-(rb.preview?0:height(V.x,V.z))
    if(initial)p.overlap=max(0,-distance)
    if(ease)distance+=ease*p.overlap
    if(distance<low){low=distance;largest=node}
    if(distance< -node.depth){node.low.copy(V);node.depth=-distance}
  }
  rb.low=low;rb.deepest=largest
}
function normal(rb,p){
  if(rb.preview)return N.set(0,1,0)
  const x=p.x,z=p.z,r=.093
  return N.set(height(x-r,z)-height(x+r,z),2*r,height(x,z-r)-height(x,z+r)).normalize()
}
// Unilateral point constraints. The Jacobian of height with respect to a
// joint rotation is lever arm cross surface normal. Weight the correction
// along *all* ancestors rather than raising the entire dinosaur for a toe.
function project(rb){
  const {root}=rb
  let rise=0,count=0
  for(const j of rb.joints){
    const depth=j.depth-rise
    if(depth<=.00012)continue
    count++
    const n=normal(rb,j.low)
    let invMass=1
    for(const k of j.chain){
      const g=k.gradient.subVectors(j.low,k.world).cross(n)
      if(k.parent)g.applyQuaternion(k.parent.inv)
      invMass+=k.inertia*g.lengthSq()
    }
    const lambda=depth*n.y/invMass
    for(const k of j.chain)k.corr.addScaledVector(k.gradient,lambda*k.inertia)
    rise+=n.y*lambda
  }
  if(!count)return
  for(const j of rb.joints){
    if(j.corr.lengthSq()<1e-11)continue
    turn(j.q,j.corr.clampLength(0,.112))
    limit(j)
  }
  root.world.y+=rise
}
function step(rb){
  const {root,velocity,weight}=rb
  const y=root.world.y
  rb.previous.copy(root.world)
  drive(rb)
  const fallVelocity=velocity.y
  let hit=0,contact=0
  for(let pass=0;pass<4;pass++){
    kinematics(rb)
    probe(rb)
    if(rb.low>=-.00027)break
    contact=1
    const n=rb.deepest
    if(n===root||n.name==='neck'||n.name==='head'||n.name.endsWith('hip'))hit=1
    if(pass<3)project(rb)
    else root.world.y-=rb.low
  }
  const bounce=clamp(-fallVelocity/(4.8*weight))
  if(contact){
    const v=(root.world.y-y)/H
    velocity.y=min(max(v,fallVelocity),0)
    if(hit&&!rb.grounded&&fallVelocity< -1.12*weight){
      velocity.y=-fallVelocity*.147
      rb.bounces++
      rb.impact=max(rb.impact,bounce)
    }
    if(hit)rb.grounded=max(rb.grounded||0,8)
  }
  if(rb.grounded)rb.grounded--
  // Refresh velocities from the constrained joint displacement. Limit the
  // correction impulse per step so a coarse frame cannot fling distal bones.
  for(const j of rb.joints){
    const w=j.omega
    difference(j.q,j.q0,V).multiplyScalar(1/H)
    V.sub(w).clampLength(0,(j===root?1.35:3.1)/weight)
    w.addScaledVector(V,.9)
    if(j.depth>.0001)w.multiplyScalar(.84)
    // An abrupt stop of the trunk sends an impulse down the free limbs.
    if(j.parent&&velocity.y-fallVelocity>.25&&!j.depth){
      V.copy(j.extent).applyQuaternion(j.orientation)
      U.set(V.z,0,-V.x).applyQuaternion(j.parent.inv)
      const dv=(velocity.y-fallVelocity)*.32*j.flex
      w.addScaledVector(U,dv/(j.len*(j.len+.21*rb.span)))
    }
  }
  rb.contacts=contact
  rb.step++
  rb.impact*=.905
  if(rb.step>=rb.timeLimit){
    rb.dynamics=false
    rb.velocity.setScalar(0)
    for(const j of rb.joints)j.omega.setScalar(0)
    rb.points.length=0
  }
}
function snapshot(rb){
  const values=[1,rb.root.world.x,rb.root.world.y,rb.root.world.z]
  for(const j of rb.joints)values.push(j.q.x,j.q.y,j.q.z,j.q.w)
  return values.map(x=>Math.round(x*1e5)*1e-5)
}
function restore(rb,rest){
  if(!Array.isArray(rest)||rest.length!==rb.joints.length*4+4||rest[0]!==1||
    !rest.every(Number.isFinite)||V.fromArray(rest,1).distanceTo(rb.origin)>3.4*rb.span+2)return false
  for(let k=4;k<rest.length;k+=4)if(abs(Q.fromArray(rest,k).lengthSq()-1)>.001)return false
  rb.root.world.fromArray(rest,1)
  for(const j of rb.all){
    j.offset.copy(j.rest.p);j.scale.copy(j.rest.s);j.q.copy(j.target)
  }
  let k=4
  for(const j of rb.joints){j.q.fromArray(rest,k).normalize();k+=4}
  rb.dynamics=false;rb.step=rb.timeLimit
  kinematics(rb)
  return true
}
export function ragdoll(d,a,time,dt,preview,poseSkeleton){
  const age=max(0,a.age||0)
  let rb=d.ragdoll
  const changed=rb&&(rb.id!==a.id||rb.generation!==a.generation||rb.preview!==preview||
    abs(rb.factor-d.spec.size*a.size)>.0001||rb.origin.distanceToSquared(a)>.002)
  if(!rb||changed||rb.age>age+EPS){
    if(rb)releaseRagdoll(d)
    if(changed)d.hadLivePose=false
    rb=d.ragdoll=makeState(d,a,time,preview,poseSkeleton)
    if(!rb.dynamics)draw(rb)
  }
  rb.age=age
  if(rb.dynamics){
    const ticks=min(rb.timeLimit,age/H),wanted=Math.ceil(ticks)
    while(rb.step<wanted)step(rb)
    if(!rb.dynamics&&!preview&&a.fall)a.fall.rest=snapshot(rb)
    draw(rb,clamp(1+ticks-rb.step))
  }
}
