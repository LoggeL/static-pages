import * as T from 'three'
import {pose} from './dinosaurs.js'
import {clamp, mix, smooth, PI, rand, v3} from './math.js'
import {height} from './terrain.js'
import {material} from './dino/rex.js'

export const finaleDuration=3.2
const {sin,cos}=Math
const takes=new WeakMap()
const axes=[v3(.7216,0,.6931).normalize(),v3(.7216,0,-.6931).normalize()]

// A shape-preserving Hermite track keeps both jaw arcs and camera distances
// inside authored bounds, even if a slow frame lands in the middle of a bite.
function sample(path,t,dest){
  let j=0
  while(j+2<path.length && path[j+1][0]<t)j++
  const prev=path[Math.max(0,j-1)],a=path[j],b=path[j+1],next=path[Math.min(path.length-1,j+2)]
  const h=b[0]-a[0],x=clamp((t-a[0])/h)
  for(let k=1;k<a.length;k++){
    const m=(b[k]-a[k])/h
    const l=prev===a?0:(a[k]-prev[k])/(a[0]-prev[0])
    const r=next===b?0:(next[k]-b[k])/(next[0]-b[0])
    const u=l*m<=0?0:2*m*l/(m+l), v=r*m<=0?0:2*m*r/(m+r)
    dest[k-1]=mix(a[k],b[k],x*x*(3-2*x))+h*x*(1-x)*((1-x)*u-x*v)
  }
  return dest
}

// Time, neck bend, skull pitch and yaw, axial twist, gape, torso response.
const attack=[
  [0,   .34, .041, -.183, .133, .036, .019],
  [.094,.342,.041,-.183, .136, .031, .018],
  [.151,.384,.022,-.104,-.027, .028, .023],
  [.183,.377,.041,-.117,-.011, .036, .02],
  [.272,.371,.038,-.119,-.013, .043, .016],
  [.356,.292,.024,-.072,-.092, .142, .012],
  [.411,.186,.016,-.047,-.103, .356,-.017],
  [.59, .188,.041,-.073,-.137,.795,-.038],
  [.76, .192, .043,-.106,-.063,.878,-.045],
  [.88, .251, .028,-.03, .043, .931,-.014],
  [1.04,.345,-.076,.016, .079, .852,.015],
  [1.10,.372,-.039,.021, .101, .711,.026],
  [1.16,.411,.026, .035, .165, .045,.052],
  [1.24,.434,.062, .077, .201, .053,.073],
  [1.41,.335,.04,  .057, .137, .174,.053],
  [1.65,-.048,-.15,-.133,-.139,.133,-.049],
  [1.73,-.081,-.18,-.204,-.108,.116,-.065],
  [1.84,-.03,-.076,.204, .227, .068,-.024],
  [1.96,.008,-.03, .275, .171, .188,.002],
  [2.11,-.019,-.102,-.195,-.282,.071,-.038],
  [2.22,-.064,-.127,-.119,-.156,.264,-.041],
  [2.335,.061,-.071,.007,-.087,.638,-.014],
  [2.39,.133,-.027,.049, .016, .605,.012],
  [2.46,.354,.046, .105, .121, .072,.042],
  [2.66,.431,.071, .116, .236, .011,.069],
  [3.2, .476,.069, .103, .266, .004,.083]
]

// All points are relative to the skull pivot. This keeps the near plane
// clear of teeth for every size variant, even during the two lateral jerks.
// Time, eye position, aim, vertical field of view, camera bank.
const lens=[
  [0,   1.549,.183,2.591,.447,.225,.991, 34, -.058],
  [.092,1.548,.196,2.56,.457,.244,.981, 31, -.063],
  [.147,1.42,.235,2.41,.481,.296,.884, 27, -.12],
  [.203,1.426,.24,2.402,.479,.302,.877, 27, -.086],
  [.273,1.427,.244,2.41,.482,.301,.882, 27, -.091],
  [.386,1.337,-.114,3.233,.271,-.124,1.251, 45, .043],
  [.55, 1.01,-.73,3.951,  .156,-.49,1.25, 55, .069],
  [.725,.387,-1.03,4.19, .07,-.734,1.27,57, .025],
  [.834,.163,-1.08,4.13, .04,-.807,1.18,59, -.043],
  [.956,.038,-.996,3.06, .012,-.791,1.17,73,-.115],
  [1.06,-.013,-.889,2.38,.014,-.727,1.16,83,-.044],
  [1.11,-.01,-.738,2.21, .016,-.534,.94,85,.049],
  [1.16,.018,-.383,2.172,.029,-.343,.75,85,.142],
  [1.242,.058,-.37,2.197,.074,-.329,.79,81,.289],
  [1.364,.216,-.474,2.29,.115,-.39,1.24,83,.332],
  [1.528,.538,-.461,2.46,.181,-.229,1.36,74,.242],
  [1.712,.876,-.087,2.64,.302,.017,1.32,61,-.082],
  [1.819,.574,-.082,2.57,.14,.012,1.59,68,-.316],
  [1.949,-.527,-.42,2.568,-.246,-.127,1.531,69,-.394],
  [2.081,-.488,-.56,2.427,-.154,-.245,1.533,75,.108],
  [2.178,.488,-.214,2.5, .211,-.183,1.52,71,.446],
  [2.26,.358,-.363,2.74,.146,-.38,1.56,71,.376],
  [2.347,.151,-.72,2.75,.026,-.615,1.21,75,.209],
  [2.407,.038,-.66,2.266,.019,-.602,1.04,91,.079],
  [2.457,-.01,-.416,2.173,0,-.336,.88,94,-.249],
  [2.626,-.047,-.335,2.168,-.06,-.311,.68,84,-.421],
  [2.958,.013,-.321,2.17,-.06,-.39,.67,77,-.479],
  [3.2,.012,-.306,2.18,-.075,-.4,.65,68,-.52]
]
function pulse(t,center,before,after){
  return smooth(center-before,center,t)*smooth(center+after,center,t)
}

// Short-lived 3D droplets and a cool plume of exhaled air in a single draw.
// Birth times are keyed to the jaw track, so scrubbing or skipping frames
// cannot build up particles from an earlier bite.
function makeVapor(head){
  const random=rand(83519),spawn=[],flight=[],event=[]
  function burst(start,span,n,speed,fog){
    for(let i=0;i<n;i++){
      const sign=random()<.5?-1:1
      spawn.push(sign*(.097+random()*.278),-.28-random()*.274,1.173+random()*.616)
      flight.push(sign*(.126+2.128*random())*speed,-.65+2.15*random(),speed*(1.71+3.7*random()))
      event.push(start+span*random(),.218+random()*.413,random(),fog)
    }
  }
  // Condensation streams from the visible nostril as the animal freezes.
  for(let i=0;i<13;i++){
    spawn.push(.315+.041*random(),.229+.031*random(),1.742+.046*random())
    flight.push(.89+1.655*random(),-.22+.77*random(),1.47+random())
    event.push(-.012+.204*random(),.271+.171*random(),random(),1)
  }
  burst(.312,.466,27,1.14,1)
  burst(.44,.352,42,1.24,0)
  burst(.895,.133,24,.93,0)
  burst(1.158,.085,18,.739,0)
  burst(1.812,.243,17,.618,0)
  burst(2.237,.113,14,.62,1)
  burst(2.282,.032,25,.77,0)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(spawn,3))
  geo.setAttribute('flight',new T.Float32BufferAttribute(flight,3))
  geo.setAttribute('event',new T.Float32BufferAttribute(event,4))
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{stageTime:{value:0}},
    vertexShader:`
      attribute vec3 flight;
      attribute vec4 event;
      uniform float stageTime;
      varying vec4 life;
      void main(){
        float time=stageTime-event.x, t=clamp(time/event.y,0.,1.);
        vec3 p=position+flight*time;
        float mist=event.w;
        p.y-=mix(4.9,.26,mist)*time*time;
        p.x+=.027*sin(6.283*event.z+t*3.1);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float d=-eye.z;
        gl_Position=projectionMatrix*eye;
        float radius=mix(1.7+4.4*event.z,129.+214.*t,mist);
        gl_PointSize=clamp(radius*projectionMatrix[1][1]/max(.224,d),1.,164.);
        float fade=smoothstep(.03,.24,t)*(1.-smoothstep(.59,1.,t))*smoothstep(.105,.47,d);
        life=vec4(event.z,fade,mist,t);
      }`,
    fragmentShader:`
      varying vec4 life;
      void main(){
        vec2 st=gl_PointCoord*2.-1.;
        float r=dot(st,st);
        if(r>=1.||life.y<=.001)discard;
        float band=smoothstep(.16,.68,r)*(1.-smoothstep(.68,.965,r));
        float highlight=exp(-19.*dot(st+vec2(.31,.44),st+vec2(.31,.44)));
        float haze=(1.-r)*(1.-r)*(.67+.13*cos(8.*st.x+life.x*7.+life.w)+.2*sin(7.*st.y+4.*st.x+life.x*12.));
        vec3 tint=mix(vec3(.74,.82,.87)+highlight,vec3(.69,.75,.73),life.z);
        float alpha=mix(.077+.284*band+.644*highlight,.096*haze,life.z);
        gl_FragColor=vec4(tint,alpha*life.y);
      }`
  })
  const plume=new T.Points(geo,mat)
  plume.frustumCulled=false
  plume.renderOrder=88
  head.add(plume)
  return plume
}

// Clear the depth of foreground branches only inside the animated outline.
// The actual actor then writes normal scene depth for correct self-occlusion,
// shadows, ambient occlusion and reflections. No world objects are modified.
function makeSilhouette(mesh){
  const mask=new T.MeshBasicMaterial({colorWrite:false,depthWrite:true,depthFunc:T.AlwaysDepth})
  mask.customProgramCacheKey=()=> 'rex-silhouette'
  mask.onBeforeCompile=program=>{
    program.vertexShader=program.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z=gl_Position.w;')
  }
  const silhouette=new T.SkinnedMesh(mesh.geometry,mask)
  silhouette.bind(mesh.skeleton,mesh.bindMatrix)
  silhouette.frustumCulled=false
  silhouette.renderOrder=81
  mesh.add(silhouette)
  return silhouette
}

function start(d){
  d.finaleProps={mist:makeVapor(d.rig.head),silhouette:makeSilhouette(d.mesh),order:d.mesh.renderOrder}
  const shot={actor:{...d,walk:0,down:0,terrainPitch:0,terrainRoll:0,feeding:0},
    pose:[],view:[],place:v3(),target:v3(),offset:v3()}
  takes.set(d,shot)
  return shot
}

export function rexFinale(d,animal,camera,elapsed,dt,player){
  const t=clamp(elapsed,0,finaleDuration)
  const shot=takes.get(d)||start(d)
  const {rig:r,mesh}=d,{actor,place,target,offset}=shot
  const [neck,pitch,yaw,twist,gape,lean]=sample(attack,t,shot.pose)
  const [x,y,z,tx,ty,tz,fov,bank]=sample(lens,t,shot.view)
  const rush=pulse(t,.839,.511,.327)
  const stare=1-smooth(.258,.388,t)
  const glance=smooth(.038,.096,t), recoil=pulse(t,.156,.044,.087)
  const breath=pulse(t,.173,.181,.227)
  const clampA=pulse(t,1.16,.078,.304),clampB=pulse(t,2.46,.083,.32)
  const pull=pulse(t,1.53,.205,.251)
  const left=pulse(t,1.841,.092,.218),right=pulse(t,2.111,.098,.222)
  const fade=smooth(2.91,2.597,t)
  const shake=fade*clamp(.064*(1-stare)+.215*recoil+.16*rush+clampA+.36*pull+.72*left+.64*right+clampB)
  const heading=Math.atan2(player.x-animal.x,player.z-animal.z)
  const a={...animal,state:'charge',age:t,speed:0,lean:0,strike:0,call:0,yaw:heading}
  mesh.visible=true
  mesh.material=material(mesh.material)
  pose(actor,a,t,Math.min(.08,dt),true)
  const {silhouette,mist}=d.finaleProps
  mesh.renderOrder=82
  silhouette.visible=true
  mist.visible=t<2.69
  mist.material.uniforms.stageTime.value=t
  const trill=.58*sin(77*t)+.42*cos(51*t)
  r.torso.rotation.set(lean,.199*yaw,.16*twist)
  r.neck.rotation.set(neck+.008*rush*trill,.68*yaw,.32*twist)
  r.head.rotation.set(pitch+.013*trill*rush,yaw,twist)
  r.jaw.rotation.x=gape+.024*trill*rush
  r.tongue.rotation.x=-.177*gape+.071*rush*cos(t*16)-.04*pull
  r.tongueTip.rotation.set(.103*sin(t*16)*rush-.032,.082*sin(12*t)*gape,0)
  r.gular.scale.set(1+.186*rush,1+.12*rush+.049*trill*rush+.077*breath,1)
  r.ribs.scale.set(1+.061*rush,1+.05*rush,1)
  const squint=.095+.096*stare-.091*breath+.057*rush+.52*clampA+.41*right+.42*clampB
  for(let j=0;j<2;j++){
    const s=j===0?-1:1,k=s>0?'R':'L'
    const eye=r['eye'+k],v=eye.position
    const focusPitch=clamp(Math.atan2(v.y-y,z-v.z)-.04,-.25,.361)
    const focusYaw=clamp(.596*(Math.atan2(x-v.x,z-v.z)-s*.766),-.431,.431)
    // The eye settles before the skull turns. The scarred lid catches for
    // a moment as it follows, while the other remains almost still.
    eye.rotation.set(focusPitch+stare*(1-glance)*.192-.081*recoil,
      focusYaw+stare*(.269*(1-glance)+.101*glance-.077*recoil),0)
    const hitch=j?(.089+.204*recoil)*stare:0
    r['lid'+k].quaternion.setFromAxisAngle(axes[j],(squint+hitch)*.714)
    r['lower'+k].quaternion.setFromAxisAngle(axes[j],-squint*.367)
    r['naris'+k].scale.y=1+.253*rush+.084*sin(18*t)+.284*breath
    r['arm'+k].rotation.set(-.31*rush+.24*clampA+.208*pull,0,s*(.184+.244*rush))
  }
  mesh.updateMatrixWorld(true)
  target.set(tx,ty,tz)
  place.set(x,y,z)
  const narrow=clamp(1/camera.aspect-1,0,1.65)
  const inside=Math.max(pulse(t,1.189,.079,.208),smooth(2.395,2.458,t))
  place.lerp(target,-.074*narrow*(1-inside))
  place.applyMatrix4(r.head.matrixWorld)
  target.applyMatrix4(r.head.matrixWorld)
  // Block the close-up around the observer's unobstructed standing spot.
  // A short, separate vertical arc carries the observer off the ground.
  const rise=smooth(1.335,1.739,t)*(1-smooth(2.378,2.667,t))
  const eyeHeight=Math.max(1.16,player.eye||1.7)
  const high=player.y+eyeHeight+.126*sin(t*8.6)-.242*clampA+2.34*rise+.144*left-.132*right
  offset.set(player.x+.061*sin(t*7.14),Math.max(.69,high),player.z-.08*cos(t*4.28)).sub(place)
  const floor=height(mesh.position.x+offset.x,mesh.position.z+offset.z)
  const low=Math.max(player.y-1.6,Math.min(player.y+1.6,floor))
  const center=mesh.position.y+offset.y
  offset.y+=.81*(1-inside)*clamp(low-center,-1.62,1.62)
  offset.y=Math.max(.76+player.y-place.y,offset.y)
  mesh.position.add(offset)
  target.add(offset)
  camera.position.copy(place).add(offset)
  camera.lookAt(target)
  camera.rotateZ(bank+shake*.059*trill)
  camera.rotateX(shake*.033*sin(t*62.1))
  camera.rotateY(shake*.039*cos(t*47.7))
  const lunge=1-.316*pulse(t,.672,.366,.438)-.311*pulse(t,1.817,.537,.624)
  camera.fov=Math.min(116,2*Math.atan(Math.tan(fov*lunge*PI/360)*(1+(.201+.285*inside)*narrow))*180/PI)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  mesh.updateMatrixWorld(true)
  return {
    red:fade*clamp(.058+.11*rush+clampA*.975+.157*rise+.253*left+.33*right+.87*clampB+.71*smooth(2.409,2.583,t)),
    black:clamp(.13*stare+.069*pulse(t,.139,.051,.056)+.698*pulse(t,1.191,.046,.122)+smooth(2.429,2.91,t)),
    shake
  }
}
