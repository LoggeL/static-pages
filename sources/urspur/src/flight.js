import * as T from 'three'
import {TAU,clamp,smooth,mix,noise,col,rand} from './math.js'
import {Sculpt,spline} from './sculpt.js'
import {height} from './terrain.js'

// Pteranodon. Local +Z points along the bill. Each section runs from
// the propatagium / wing finger to the trailing edge at the ankle.
const sections=[
  [.092,.036,.311,-.62,.092],[.21,.062,.27,-.82,.122],
  [.469,.114,.211,-.647,.122],[.704,.122,.256,-.514,.116],
  [1.052,.129,.421,-.388,.11],[1.505,.136,.624,-.266,.093],
  [1.742,.142,.641,-.204,.081],[2.061,.144,.554,-.172,.07],
  [2.431,.128,.401,-.177,.053],[2.758,.109,.212,-.221,.047],
  [3.174,.058,-.082,-.349,.026],[3.46,.019,-.353,-.494,.012],
  [3.674,-.021,-.622,-.626,.001]
]
const {sin,cos,hypot,atan2,max}=Math
function model(close){
  const m=new Sculpt(rand(4739))
  const n=close?14:7,steps=close?3:1
  const body=0,wing=1,finger=2,head=3
  const umber=col(0x513f36),slate=col(0x30292b),bone=col(0xdac392),gold=col(0xcc8041)
  const paint=(x,y,z,s,q,t)=>umber.clone().lerp(bone,smooth(.13,-.76,q)).lerp(slate,.16+.15*cos(t*7))
    .multiplyScalar(1+.12*noise(x*32,z*49))
  const stripe=(x,y,z,s,q,t)=>gold.clone().lerp(slate,smooth(.17,.8,t)).lerp(bone,smooth(.2,.72,q)*.34)
  const border=(x,y,z,s,q,t)=>slate.clone().lerp(umber,.71-.31*t).lerp(gold,.15+.145*sin(x*27))
  // Barrel chest, raised shoulder girdle, long neck, fan-shaped crest.
  m.loft([[0,.004,-.653,.006,.003],[0,.008,-.53,.08,.063],
    [0,.013,-.378,.135,.115],[0,.016,-.126,.169,.166],[0,.005,.14,.165,.188],
    [0,.023,.264,.14,.146],[0,.069,.364,.099,.108],[0,.116,.52,.082,.093],
    [0,.143,.642,.077,.081],[0,.151,.702,.064,.06]],paint,body,n,steps,'z')
  m.loft([[0,.59,-.106,.004,.004],[0,.538,.054,.016,.051],[0,.425,.322,.036,.086],
    [0,.303,.514,.064,.119],[0,.248,.646,.094,.132],[0,.227,.768,.102,.115],
    [0,.199,.848,.072,.077],[0,.183,.898,.021,.022]],
    (x,y,z,s,q,t)=>slate.clone().lerp(gold,smooth(.326,.42,y)).lerp(col(0xac3520),smooth(.34,.52,y))
      .lerp(bone,smooth(.42,.92,q)*.4).multiplyScalar(1+.24*sin((y+z*.5)*69)),head,n,steps,'z')
  m.loft([[0,.204,.701,.083,.086],[0,.201,.842,.091,.092],[0,.17,.986,.077,.085],
    [0,.115,1.343,.05,.058],[0,.063,1.631,.025,.028],[0,.022,1.924,.001,.001]],
    stripe,head,n,steps,'z')
  m.loft([[0,.126,.664,.063,.071],[0,.088,.821,.078,.079],[0,.076,1.037,.069,.057],
    [0,.057,1.273,.047,.032],[0,.023,1.653,.012,.013],[0,.021,1.853,.001,.001]],
    (x,y,z,s,q,t)=>stripe(x,y,z,s,q,t).lerp(bone,.24).lerp(slate,smooth(.55,1,q)),head,n,steps,'z')
  for(const a of [-1,1]){
    if(close){
      const eye=(u,v,w,r,h,d,paint)=>m.oval(u*a,v,w,r,h,d,paint,head,9,6)
      eye(.086,.237,.731,.026,.036,.043,0x211c1a)
      eye(.102,.236,.74,.015,.022,.023,0xd99032)
      eye(.114,.235,.744,.009,.013,.012,0x161318)
      eye(.122,.239,.748,.002,.003,.003,0xffffff)
      eye(.083,.218,.9,.008,.013,.025,0x3f3021)
      m.loft([[a*.06,.276,.595,.008],[a*.09,.279,.702,.018],[a*.084,.264,.787,.013],
        [a*.059,.261,.829,.004]],gold,head,8,2,'z')
      m.loft([[a*.086,.15,.745,.003],[a*.078,.134,.93,.005],[a*.055,.082,1.211,.004],
        [a*.032,.045,1.5,.003],[a*.014,.032,1.679,.001]],slate,head,5,2,'z')
    }
    const limb=(path,r,paint=border,slot=finger)=>m.loft(path.map(([x,y,z,b])=>[a*x,y,z,b*r]),paint,slot,close?8:4,close?2:1)
    limb([[.099,.02,.196,1.42],[.242,.062,.168,1.12],[.465,.112,.086,.78],[.52,.11,.085,.67],
      [.733,.137,.221,.58],[1.102,.139,.419,.51],[1.471,.145,.594,.36],
      [1.683,.142,.629,.438],[1.756,.139,.614,.401],[1.816,.141,.605,.277]],.082)
    limb(sections.slice(6).map(([x,y,z],i)=>[x,y,z-.012,.012+1.012*(1-i/6)]),.034)
    limb([[.074,-.028,-.268,1.32],[.169,-.022,-.503,.921],[.198,-.024,-.656,.646],
      [.216,-.062,-.793,.493],[.213,-.069,-.876,.513],[.211,-.073,-.959,.13]],.063,paint,body)
    if(close){
      // Three free fingers precede the elongated fourth wing digit.
      for(let j=0;j<3;j++){
        const x=1.614+j*.041
        limb([[x,.147,.6,1],[x-.027,.158,.685,.84],[x-.062,.148,.739+.018*j,.49],
          [x-.093,.126,.736+.018*j,.051]],.014)
        const f=.17+j*.044
        limb([[.212,-.07,-.858,1],[f,-.076,-.93,.72],[f+(j-1)*.025,-.058,-1.03,.403],
          [f+(j-1)*.026,-.036,-1.049,.07]],.014,border,body)
      }
    }
    // A cloth-like airfoil. Veins follow the long axis of the wing rather
    // than world coordinates, so the markings stay in place as it folds.
    const uCount=close?48:12, vCount=close?13:4
    for(let i=0;i<=uCount;i++){
      const [x,y,z,back,arch]=spline(sections,i/uCount*(sections.length-1))
      const row=m.p.length/3
      for(let j=0;j<=vCount;j++){
        const v=j/vCount,w=mix(z,back,v)
        const edge=mix(-.062,y-.21*arch,smooth(.2,3.54,x))
        const b=mix(y,edge,v)+arch*sin(Math.PI*v)
        const vein=x*13.9+w*4.28-.7*cos(x*8.92)
        const occlusion=.724+.31*smooth(.031,.28,v)
        const c=col(0x895340).lerp(col(0xc87a4c),smooth(.05,.87,v))
        const bars=smooth(.08,.84,cos(vein*.626))*smooth(.43,2.44,x)
        c.lerp(slate,.13+bars*.52).lerp(bone,.51*smooth(.8,.98,cos(vein*.79))*smooth(.68,1.78,x))
          .lerp(slate,max(smooth(.74,.97,v),smooth(2.94,3.55,x))*.78)
          .multiplyScalar(occlusion*(1+.085*noise(x*13,w*28)))
        m.point(x*a,b,w,c,wing)
        if(i>0&&j>0){
          const k=row+j,l=k-vCount-1
          if(a>0)m.indices.push(l-1,k-1,l,l,k-1,k)
          else m.indices.push(l-1,l,k-1,l,k,k-1)
        }
      }
    }
  }
  const geo=m.finish().geo
  const data=new Float32Array(m.bones.length/4)
  for(let i=0;i<data.length;i++)data[i]=m.bones[4*i]
  geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight')
  geo.setAttribute('anatomy',new T.BufferAttribute(data,1))
  return geo
}

const flex=`
attribute float anatomy;
attribute vec4 motion;
varying vec3 birdSkin;
varying float sail;
mat2 turnFlight(float a) { float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
vec3 pteroPose(vec3 value, float point){
  float side=sign(position.x),w=abs(position.x);
  // Flexion travels down the wing, lagging at the thin trailing edge.
  if(anatomy>.5 && anatomy<2.5){
    float trailing=.5-.5*clamp(position.z*1.6,-1.,1.);
    float lift=motion.x + .064*motion.y*trailing;
    float fold=motion.y*(.15+.22*trailing);
    float curl=motion.z*.273;
    float t=smoothstep(.103,.55,w);
    value.x*=side;
    vec2 root=vec2(.115,.046)*point;
    vec2 wrist=vec2(1.614,.145)*point;
    vec2 finger=vec2(2.602,.119)*point;
    value.xy=finger+turnFlight(curl*smoothstep(2.03,3.6,w))*(value.xy-finger);
    value.xy=wrist+turnFlight(fold*smoothstep(1.28,1.97,w))*(value.xy-wrist);
    value.xy=root+turnFlight(lift*t)*(value.xy-root);
    float sweep=.157*max(0.,motion.y-.08)*smoothstep(1.37,2.24,w);
    value.xz=vec2(1.6,.63)*point+turnFlight(-sweep)*(value.xz-vec2(1.6,.63)*point);
    value.x*=side;
  } else if (anatomy>2.5) {
    // Smaller individuals have a shorter, rounder crest.
    float young=1.-smoothstep(.824,1.14,length(instanceMatrix[0].xyz));
    float crest=smoothstep(.285,.431,position.y)*(1.-smoothstep(.44,.67,position.z));
    value.yz+=vec2(-.136,.349)*crest*young*point;
    vec2 neck=vec2(0.,.65)*point;
    value.xz=neck+turnFlight(motion.w)*(value.xz-neck);
  }
  return value;
}
`
function deform(shader){
  shader.vertexShader=flex+shader.vertexShader
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal=pteroPose(normal,0.);')
    .replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed=pteroPose(position,1.);
      birdSkin=position;
      sail=1.-step(.25,abs(anatomy-1.));
    `)
}
function material(env){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,shadowSide:T.DoubleSide})
  env.decorate(mat,'pteranodon',shader=>{
    deform(shader)
    shader.fragmentShader='varying vec3 birdSkin; varying float sail;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 s=vec3(abs(birdSkin.x),birdSkin.yz);
        float rib=abs(sin(72.*s.x+14.*s.z+sin(11.*s.z+9.*s.x)));
        float detail=1.-smoothstep(.007,.03,fwidth(s.x)+fwidth(s.z));
        float fuzz=.089*sin(s.x*142.+s.y*31.)*sin(s.z*88.+3.*s.y);
        float vein=abs(sin(29.*s.x+4.*s.z+sin(s.x*16.+s.z*4.)));
        float branching=sin(21.*s.z+7.*s.x+1.6*cos(9.*s.x+4.4*s.z));
        float e=.104*pow(rib,4.)-.061+.035*branching;
        e-=.112*(1.-smoothstep(.015,.13,vein));
        diffuseColor.rgb*=1.+detail*mix(fuzz,e,sail);
      `).replace('#include <opaque_fragment>',`
        #if NUM_DIR_LIGHTS > 0
          float backLit=max(0.,dot(-normal,directionalLights[0].direction));
          float fwd=pow(max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction)),5.);
          outgoingLight += sail * diffuseColor.rgb * vec3(1.,.51,.27)
            * directionalLights[0].color * backLit * (.136+.349*fwd);
        #endif
        #include <opaque_fragment>
      `)
  })
  return mat
}

// Flights are closed space curves. Sampling by arc length avoids speed
// jumps in tighter bends, while heading the flock into its bank.
const routes=[
  [4,8.85,[[-6,41,-122],[-19,31,-81],[-66,17,-58],[-144,17,-102],
    [-137,25,-171],[-67,43,-184],[-17,45,-162]]],
  [3,10.38,[[-76,59,-191],[-124,52,-182],[-174,41,-121],[-112,34,-61],
    [-59,39,-86],[-67,55,-141]]],
  [4,10.9,[[144,112,-310],[-66,118,-281],[-235,86,-383],[-389,63,-313],
    [-363,70,-159],[-230,112,-40],[-167,107,68],[65,104,72],[120,97,-109]]],
  [3,10.15,[[-214,83,151],[-349,74,225],[-381,86,360],[-161,103,333],
    [13,77,264],[59,66,103],[-45,81,39]]],
  [3,9.82,[[198,68,226],[337,72,322],[407,70,209],[335,77,62],[207,74,49],
    [103,69,117],[130,76,200]]],
  [3,11.67,[[275,115,-179],[193,109,-328],[337,132,-381],[415,133,-327],
    [381,96,-196],[314,115,-89],[199,110,-69],[147,127,-187]]],
  // Solitary glider descending through the open meadow by Seeblick.
  [1,10.03,[[151,82,-306],[44,85,-234],[23,63,-128],[8,40,-74],
    [5,23,-42],[-4,17,-23],[-36,17,-23],[-99,27,-26],[-158,49,-37],
    [-218,75,-116],[-170,90,-261],[-43,81,-328]]]
]
function track([count,speed,path],index){
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)),true)
  curve.arcLengthDivisions=360
  const clear=index<2||index===6?14.1:47
  function sample(distance,out){
    return curve.getPointAt(distance/length-Math.floor(distance/length),out)
  }
  // Check an envelope on either side of the centreline. The low passes
  // follow the lake and its open shore. Highland routes clear the canopy.
  const sides=[-15,0,15]
  for(let i=0;i<curve.points.length;i++){
    const p=curve.points[i]
    for(const x of sides)for(const z of sides)
      p.y=max(p.y,height(p.x+x,p.z+z)+clear)
  }
  const length=curve.getLength()
  return {count,speed,sample}
}

function batch(scene,mat,depth,near,capacity){
  const geo=model(near)
  const attr=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4)
  attr.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('motion',attr)
  const mesh=new T.InstancedMesh(geo,mat,capacity)
  mesh.count=0
  mesh.name=near?'Pteranodon · Gleitflug':'Pteranodon · Thermik'
  mesh.customDepthMaterial=depth
  mesh.castShadow=near;mesh.receiveShadow=near
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  scene.add(mesh)
  return {mesh,attr}
}
export function createFlight(scene,env){
  const rng=rand(26744),flock=[]
  const mat=material(env)
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
  depth.onBeforeCompile=deform
  depth.customProgramCacheKey=()=>'flight-depth'
  for(const [index,route] of routes.map(track).entries()){
    for(let i=0;i<route.count;i++){
      const rank=Math.ceil(i/2)
      flock.push({route,separation:rank*(i%2?9.32:-9.71),lag:rank*(index<2?11.782:14.5)+3*rng(),
        altitude:rank*(i%2?1.241:-1.73),scale:mix(.82,1.161,rng())*(index===0&&i===0?1.157:1),
        phase:rng()*TAU,accent:rng(),baseClock:rng()*TAU})
    }
  }
  const near=batch(scene,mat,depth,true,flock.length),far=batch(scene,mat,depth,false,flock.length)
  const cur=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
  const temp=new T.Object3D(),tint=col(0xffffff)
  const frustum=new T.Frustum(),vp=new T.Matrix4(),bounds=new T.Sphere(cur,6)
  let time=0
  function update(dt,player){
    time+=dt
    const cam=env.camera
    cam.updateMatrixWorld()
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    frustum.setFromProjectionMatrix(vp)
    near.mesh.count=far.mesh.count=0
    const range=[276,364,455][env.quality]||455
    const detail=(env.quality===0?32:59)*clamp(60/cam.fov,.94,3.8)
    for(const actor of flock){
      const {route,scale,phase,separation,lag,altitude,accent,baseClock}=actor
      const d=time*route.speed-lag+1.1*sin(time*.45+baseClock)
      route.sample(d,cur)
      if(cur.distanceToSquared(cam.position)>(range+24)*(range+24))continue
      route.sample(d-3,a);route.sample(d+3,b)
      const yaw=atan2(b.x-a.x,b.z-a.z)
      const x1=cur.x-a.x,z1=cur.z-a.z,x2=b.x-cur.x,z2=b.z-cur.z
      const curvature=atan2(z1*x2-x1*z2,x1*x2+z1*z2)/3
      const pitch=atan2(b.y-a.y,hypot(b.x-a.x,b.z-a.z))
      const bank=clamp(-Math.atan(curvature*route.speed**2/9.81),-.66,.66)
      const lateral=separation+sin(time*.521+phase)*1.41
      cur.x+=cos(yaw)*lateral;cur.z-=sin(yaw)*lateral
      cur.y+=altitude+sin(time*.62+baseClock)*.715
      const ledge=height(cur.x,cur.z)+9.5
      cur.y=max(cur.y,ledge)
      const distance=cur.distanceTo(cam.position)
      if(distance>=range-1||distance>72&&!frustum.intersectsSphere(bounds))continue
      const {mesh,attr}=distance<detail?near:far
      const clock=time*(.625+.125*accent)+baseClock
      const beat=time*(9.31/scale+accent*.57)+phase
      const energy=smooth(.394,.91,cos(clock)+.37*pitch)
      const lift=.064+.047*sin(clock*1.6)+energy*(.102+.494*sin(beat))
      const fold=.038*cos(clock*2.7)+energy*sin(beat-.91)
      const curl=-.078+.13*sin(time*1.546+phase)+.738*energy*sin(beat-1.42)
      const head=.17*sin(clock*.617+phase)+bank*.34
      cur.y-=.088*energy*sin(beat-.46)
      temp.position.copy(cur)
      temp.rotation.set(-pitch+.046+.022*energy*sin(beat),yaw,bank+.061*sin(clock+phase),'YXZ')
      temp.scale.setScalar(scale*smooth(range,range*.855,distance))
      temp.updateMatrix()
      tint.setRGB(.824+.318*accent,.839+.227*accent,.913-.102*accent)
      const slot=mesh.count++
      mesh.setMatrixAt(slot,temp.matrix);mesh.setColorAt(slot,tint)
      attr.setXYZW(slot,lift,fold,curl,head)
    }
    for(const {mesh,attr} of [near,far]){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      mesh.instanceMatrix.needsUpdate=attr.needsUpdate=mesh.instanceColor.needsUpdate=true
    }
  }
  function dispose(){
    for(const {mesh} of [near,far]){
      scene.remove(mesh);mesh.geometry.dispose();mesh.dispose()
    }
    mat.dispose();depth.dispose()
  }
  return {update,dispose}
}
