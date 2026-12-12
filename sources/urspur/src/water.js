import * as T from 'three'
import {height} from './terrain.js'
import {clamp,smooth,v3} from './math.js'

// Match the 2 m terrain triangulation, including the diagonal. This gives
// exact water depth along the bank without a quantised shoreline texture.
// Keep whole 8 m cells at the margin for the coarsest distant terrain LOD.
function basin(){
  const stride=513, indices=[],xyz=[],levels=[]
  const depth=new Float32Array(stride*stride),lookup=new Int32Array(depth.length).fill(-1)
  for(let i=0;i<stride;i++)for(let j=0;j<stride;j++)depth[i*stride+j]=-height(j*2-512,i*2-512)
  const vertex=i=>{
    if(lookup[i]<0){
      lookup[i]=levels.length
      levels.push(depth[i]);xyz.push((i%stride)*2-512,0,Math.floor(i/stride)*2-512)
    }
    return lookup[i]
  }
  const bounds=[]
  for(let z=0;z<512;z+=16)for(let x=0;x<512;x+=16){
    let wet=false
    for(let i=z;i<z+16;i+=4)for(let j=x;j<x+16;j+=4){
      let surface=false
      for(let k=i;k<=i+4&&!surface;k++)for(let l=j;l<=j+4;l++){
        if(depth[k*stride+l]>-.06){surface=true;break}
      }
      if(!surface)continue
      wet=true
      for(let k=i;k<i+4;k++)for(let l=j;l<j+4;l++){
        const a=k*stride+l
        indices.push(vertex(a),vertex(a+stride),vertex(a+1),vertex(a+1),vertex(a+stride),vertex(a+stride+1))
      }
    }
    if(wet)bounds.push(new T.Box3(v3(x*2-512,-.38,z*2-512),v3(x*2-480,.38,z*2-480)))
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('bed',new T.Float32BufferAttribute(levels,1))
  geometry.setIndex(indices)
  return {geometry,bounds}
}

const swell=`
  uniform float uClock;
  uniform vec4 impacts[4];
  uniform float impactRadius[4];
  float travelFront(float age,float radius,float strength){
    return .053+radius*.91+age*(2.03+.29*strength+.97*radius);
  }
  vec2 phases(vec2 p){
    return vec2(dot(p,vec2(.54,.36))-1.49*uClock, dot(p,vec2(-.37,.67))-1.67*uClock);
  }
  float swellGain(float level){return .37+.63*smoothstep(-.05,1.,level);}
`
const vertexShader=swell+`
  attribute float bed;
  uniform mat4 mirrorMat;
  varying vec3 vSurface;
  varying float vLevel;
  varying vec4 vProjection;
  void main(){
    vSurface=position;
    vSurface.y=dot(sin(phases(position.xz)),vec2(.023,.014))*swellGain(bed);
    // Large bodies push a broad bow wave above the surface. The little
    // ripples are below the mesh spacing and only perturb the normals.
    for(int i=0;i<4;i++){
      float radius=impactRadius[i];
      if(radius<.42||impacts[i].w<=0.)continue;
      float age=uClock-impacts[i].z;
      if(age<0.||age>3.64)continue;
      float front=travelFront(age,radius,impacts[i].w);
      float x=(distance(position.xz,impacts[i].xy)-front)/(.78+.46*radius);
      float gain=min(.31,radius*impacts[i].w*.086)*smoothstep(.0,.68,bed);
      gain*=smoothstep(.0,.125,age)*(1.-smoothstep(.0,2.1+.36*radius,age));
      vSurface.y+=gain*(1.-smoothstep(.04,1.83,abs(x))-.34*(1.-smoothstep(.04,1.6,abs(x+1.94))));
    }
    vLevel=bed+vSurface.y;
    vProjection=mirrorMat*vec4(position,1.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(vSurface,1.);
  }
`
const fragmentShader=swell+`
  uniform sampler2D uWeather,mirrorTex;
  uniform mat4 mirrorMat;
  uniform float uDay,refl;
  uniform vec3 uSun,uHaze,uZenith;
  uniform vec4 wake[6],actors[3],feet[8];
  uniform vec2 facing[3];
  uniform int actorCount,footCount;
  varying vec3 vSurface;
  varying float vLevel;
  varying vec4 vProjection;
  float noiseWave(vec2 p,float t){
    vec2 uv=p*vec2(.113,.225);
    vec2 mixUv=vec2(uv.x+.48*uv.y,uv.y-.6*uv.x);
    vec3 a=texture2D(uWeather,mixUv*.45+vec2(.003,.019)*t).rgb;
    vec3 b=texture2D(uWeather,uv*.32+vec2(.006,-.024)*t+a.g*.027).rgb;
    return dot(a,vec3(.32,.11,.056))+dot(b,vec3(.37,.112,.067));
  }
  void main(){
    vec3 toEye=cameraPosition-vSurface;
    float d=max(.001,length(toEye));
    vec3 v=toEye/d;
    vec2 p=vSurface.xz;
    float level=max(0.,vLevel);
    float depth=smoothstep(.04,1.96,level);
    float footprint=max(length(dFdx(p)),length(dFdy(p)));
    float detail=1.-smoothstep(.032,.4,footprint);
    float stepSize=.025+min(.28,footprint*.26);
    float h=noiseWave(p,uClock);
    vec2 dx=vec2(stepSize,0.);
    float fx=noiseWave(p+dx,uClock)-h;
    float fz=noiseWave(p+dx.yx,uClock)-h;
    vec2 fine=vec2(fx,fz)/stepSize;
    vec2 a=cos(phases(p))*vec2(.023,.014);
    vec2 slope=(a.x*vec2(.54,.36)+a.y*vec2(-.37,.67))*swellGain(level);
    slope+=fine*(.032+.046*depth)*mix(.21,1.,detail);
    float chop=sin(dot(p,vec2(3.83,-7.3))+.65*sin(4.1*p.y)-uClock*6.4+3.1*h);
    slope+=vec2(.0043,-.0082)*chop*detail;
    float occlusion=0.,spindrift=0.;
    vec3 flecks=texture2D(uWeather,p*.805+vec2(.027,-.03)*uClock+.036*h).rgb;
    float bubbles=smoothstep(.47,.81,.67*flecks.g+.28*flecks.b+.35*flecks.r);
    // Track the body and individual rig/plane intersections independently.
    for(int i=0;i<3;i++){
      if(i>=actorCount)break;
      vec4 body=actors[i];
      vec2 q=(p-body.xy)/body.z;
      float along=dot(q,facing[i]);
      float r2=max(.0,dot(q,q)-.75*along*along);
      occlusion=max(occlusion,body.w*(1.-smoothstep(.0,3.8,r2)));
    }
    for(int i=0;i<8;i++){
      if(i>=footCount)break;
      vec4 foot=feet[i];
      vec2 q=p-foot.xy;
      float r=length(q);
      float u=r-foot.z;
      if(u<2.1){
        float rim=u+.25*(h-.51)+.058*(flecks.g-.5);
        float rip=sin(rim*16.-uClock*6.6);
        float k=(1.-smoothstep(.0,2.1,u))*foot.w;
        slope+=(q/max(.03,r))*rip*k*.066*detail;
        spindrift=max(spindrift,k*(1.-smoothstep(.007,.158,abs(rim-.04)))*(.36+.35*rip)*(.32+.68*bubbles));
        occlusion=max(occlusion,.68*(1.-smoothstep(.0,.48+foot.z,abs(u))));
      }
    }
    // Wave packets remain at their world-space origin as the swimmer moves.
    if(d<14.)for(int i=0;i<6;i++){
      vec4 pulse=wake[i];
      float age=uClock-pulse.z;
      if(age<0.||age>2.6||pulse.w<=.0)continue;
      vec2 q=p-pulse.xy;
      float r=length(q);
      float x=r-.23-age*1.72;
      float band=1.-smoothstep(.07,.82,abs(x));
      float amp=band*pulse.w*(1.-smoothstep(.05,2.6,age));
      float phase=x*10.4+1.47*age+2.21*h+.38*chop;
      slope+=q/max(r,.1)*cos(phase)*amp*.086;
      spindrift=max(spindrift,amp*smoothstep(.77,1.,sin(phase))*.145*bubbles*bubbles);
    }
    // A hit displaces the surface in a fast leading ring with a series of
    // decaying capillary ripples behind it. The white spray dissipates first.
    for(int i=0;i<4;i++){
      vec4 impact=impacts[i];
      float age=uClock-impact.z;
      float size=impactRadius[i],ttl=2.65+.38*size;
      if(age<.0||age>ttl||impact.w<=0.)continue;
      vec2 q=p-impact.xy;
      float r=length(q);
      float x=(r-travelFront(age,size,impact.w))/(1.+size*.85);
      if(x< -2.1||x>.58)continue;
      float rim=x+.216*(h-.52)+.021*chop;
      float decay=impact.w*(1.-smoothstep(.0,ttl,age));
      float lead=1.-smoothstep(.014,.141+.096*age,abs(rim));
      float trail=(1.-smoothstep(-.24,.05,rim))*smoothstep(-1.92,-.34,rim);
      float ring=.194*lead+.087*trail*sin(14.1*rim+3.1*age);
      slope+=q/max(r,.028)*decay*ring;
      float spray=(1.-smoothstep(.0,.47+age*.49+.75*size,abs(r-size)))*(1.-smoothstep(.025,.74,age));
      float sprayRim=lead*(1.-smoothstep(.08,1.58+.29*size,age));
      detail=max(detail,lead*.68*smoothstep(.23,1.55,size));
      spindrift=max(spindrift,decay*(spray*(.54+.62*bubbles)+sprayRim*(.053+.61*bubbles*bubbles)));
    }
    slope*=mix(.12,1.,1.-smoothstep(.32,4.2,footprint));
    vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
    vec3 reflected=reflect(-v,normal);
    float up=clamp(dot(v,normal),.0,1.);
    float fres=.029+.941*pow(1.-up,4.7);
    vec3 sky=mix(uHaze,uZenith,clamp(reflected.y*2.7,.0,1.));
    // Distort along the reflected ray in camera space. World-aligned UV
    // offsets reverse their light direction when turning around the lake.
    vec4 delta=mirrorMat*vec4((reflected-vec3(-v.x,v.y,-v.z))*d,0.);
    vec2 base=vProjection.xy/max(vProjection.w,.001);
    float gain=(.13+.29*depth)*(.58+.42*detail)*(1.-occlusion);
    vec2 distortion=(delta.xy-delta.w*base)/max(.001,vProjection.w)*(.5*gain);
    distortion*=min(1.,.04/max(.0001,length(distortion)));
    vec2 uv=base*.5+.5+distortion;
    float weight=smoothstep(.0,.024,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)))*refl;
    vec3 mirror=mix(sky,texture2D(mirrorTex,uv).rgb,weight);
    vec3 deep=mix(vec3(.006,.026,.047),vec3(.012,.124,.139),uDay);
    vec3 shallows=mix(vec3(.044,.094,.079),vec3(.112,.298,.205),uDay);
    vec3 tint=mix(shallows,deep,depth)*(.836+.308*h);
    // The terrain is already in the colour buffer. Retain the fraction of
    // transmitted light that survives the path from the bank to the eye.
    float travel=level/max(.16,v.y);
    float reflection=(.093+.848*fres)*(.36+.64*smoothstep(.0,.13,level));
    float through=(1.-reflection)*.94*exp(-1.32*travel);
    float scatter=1.-through-reflection;
    vec3 water=scatter*tint+mirror*vec3(.83,.954,.985)*reflection;
    // Slender, moving caustic ridges on the visible pebbles. Fade them in
    // shadow, at glancing angles and before they become subpixel detail.
    vec2 focusUV=mat2(.162,.091,-.091,.162)*p+vec2(.012,-.018)*uClock+h*.035;
    vec2 sandWave=texture2D(uWeather,focusUV).rg;
    float band=abs(sandWave.y+.39*sandWave.x+.094*chop-.7);
    float caustic=(1.-smoothstep(.008,.102,band))*smoothstep(.016,.23,level);
    float sunPath=clamp(.24+.87*uSun.y,0.,1.)*uDay*through*detail*smoothstep(.15,.83,v.y);
    water+=vec3(.102,.156,.121)*caustic*sunPath*(1.-occlusion);
    float sun=max(0.,dot(reflected,uSun));
    float skyLight=smoothstep(.04,.62,dot(mirror,vec3(.2126,.7152,.0722)));
    float glare=(pow(sun,54.)*.24+pow(sun,1370.)*2.36)*(.096+.904*skyLight);
    water+=vec3(1.,.808,.49)*glare*mix(.19,1.,uDay)*(.4+.6*smoothstep(.0,.14,level));
    water*=1.-.72*occlusion;
    through*=1.-.61*occlusion;
    float crest=sin(level*31.+uClock*2.31+4.*h+chop*.24);
    float edge=1.-smoothstep(.016,.099,level+.072*(h-.49)+.03*(flecks.g-.5));
    float breakers=smoothstep(.82,1.,crest)*(1.-smoothstep(.08,.38,level));
    float foam=edge*(.133+.27*bubbles)+breakers*(.061+.14*bubbles)+spindrift*.82;
    float froth=clamp(foam*(.21+.79*smoothstep(.26,.69,flecks.r+.19*flecks.b))*(.2+.8*detail),.0,.88);
    water=mix(water,mix(vec3(.105,.193,.276),vec3(.815,.948,.91),uDay),froth);
    through*=1.-froth;
    float opacity=1.-through;
    water=mix(water,uHaze*opacity,.45*(1.-exp(-d*.00298)));
    // Let each thin wash wet the gravel gradually. Opaque foam right at
    // depth zero would reveal the long straight edges of the terrain grid.
    float wash=smoothstep(0.,.051,level-.013+.045*(h-.5)+.028*(flecks.g-.5));
    wash=mix(wash,1.,smoothstep(42.,168.,d));
    gl_FragColor=vec4(water/max(opacity,.001),opacity*wash);
    #include <colorspace_fragment>
  }
`

const vecs=n=>Array.from({length:n},()=>new T.Vector4(0,0,0,0))
function disturbances(uniforms){
  const pulses=uniforms.wake.value,feet=uniforms.feet.value,bodies=uniforms.actors.value,faces=uniforms.facing.value
  let next=0,wet=false,last=-10,lastX=0,lastZ=0,lastT=-1
  const nearby=[],lo=v3(),hi=v3()
  return (t,p,animals,rigs)=>{
    const wetNow=p.y<-.046
    const moving=p.speed>.2
    if(t<lastT||Math.hypot(p.x-lastX,p.z-lastZ)>11){
      for(const q of pulses)q.w=0
      last=t;wet=wetNow
    }
    if(wetNow&&(!wet||t-last>(moving?.245:1.55))){
      const power=wet?moving?clamp(.19+p.speed*(p.swim?.25:.14)):p.swim?.12:0:.78
      const side=moving?(next%2?-1:1)*(p.swim?.32:.163):0
      const reach=p.swim&&moving?.34:0,s=Math.sin(p.yaw),c=Math.cos(p.yaw)
      pulses[next].set(p.x+side*c+reach*s,p.z+side*s-reach*c,t,power)
      next=(next+1)%pulses.length;last=t
    }
    lastX=p.x;lastZ=p.z;lastT=t;wet=wetNow
    nearby.length=0
    const sq=a=>(a.x-p.x)**2+(a.z-p.z)**2
    for(const a of animals){
      if(a.visible===false||a.state==='hidden'||a.y>.27||sq(a)>280*280)continue
      if(rigs&&!rigs.get(a.id)?.mesh.visible)continue
      nearby.push(a)
    }
    nearby.sort((a,b)=>sq(a)-sq(b))
    const count=Math.min(nearby.length,bodies.length)
    let f=0,speed=0
    for(let i=0;i<count;i++){
      const a=nearby[i],d=rigs?.get(a.id)
      bodies[i].set(a.x,a.z,a.radius||1,.54*smooth(.28,-.38,a.y))
      faces[i].set(Math.sin(a.yaw),Math.cos(a.yaw))
      if(!d)continue
      speed=Math.max(speed,a.state==='fallen'&&a.age<1.26?4:a.speed||0)
      d.mesh.updateMatrixWorld(true)
      for(const l of d.limbs){
        if(f>=feet.length)break
        const bone=key=>d.rig[l.prefix+key].matrixWorld
        const radius=l.r*d.mesh.scale.x
        lo.setFromMatrixPosition(bone('toes'))
        if(lo.y>.27*radius)continue
        for(const joint of ['ankle','knee','hip']){
          hi.setFromMatrixPosition(bone(joint))
          if(hi.y>0){
            lo.lerp(hi,clamp(-lo.y/Math.max(.001,hi.y-lo.y)))
            break
          }
          lo.copy(hi)
        }
        const activity=clamp(.36+.195*(a.speed||0))
        const size=radius*(l.long?.49:.65)
        feet[f++].set(lo.x,lo.z,size,a.state==='fallen'?.07:activity)
      }
    }
    uniforms.actorCount.value=count;uniforms.footCount.value=f
    return speed
  }
}

// The cached planar texture must cover the entire new view, even when a
// 12x optic magnifies a short pan. Project all four corner rays as homogeneous
// intersections with y=0. No division at the horizon, even with camera roll.
function covered(camera,project,v){
  const e=camera.projectionMatrix.elements,c=camera.position
  for(let i=0;i<4;i++){
    v.set((i&1?1:-1)/e[0],(i&2?1:-1)/e[5],-1,0).applyMatrix4(camera.matrixWorld)
    const w=-v.y
    v.set(c.x*w+c.y*v.x,0,c.z*w+c.y*v.z,w).applyMatrix4(project)
    if(Math.max(Math.abs(v.x),Math.abs(v.y))>.88*v.w)return false
  }
  return true
}

export function createWater(scene,env){
  const camera=env.camera,mirror=new T.PerspectiveCamera(),project=new T.Matrix4(),eye=v3(),look=v3()
  const plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4()
  const target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  target.texture.name='Bernsteinsee'
  const uniforms={...env.uni,mirrorTex:{value:target.texture},mirrorMat:{value:project},refl:{value:0},
    impactRadius:{value:new Float32Array(4)},impacts:{value:vecs(4)},wake:{value:vecs(6)},actors:{value:vecs(3)},feet:{value:vecs(8)},facing:{value:Array.from({length:3},()=>new T.Vector2())},
    actorCount:{value:0},footCount:{value:0}}
  const {geometry,bounds}=basin()
  const lake=new T.Mesh(geometry,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:true,vertexShader,fragmentShader}))
  lake.name='Bernsteinsee';lake.renderOrder=-15;scene.add(lake)
  const disturb=disturbances(uniforms)
  const frustum=new T.Frustum(),vp=new T.Matrix4(),visible=box=>frustum.intersectsBox(box)
  let lastTime=-44,prevFov=0,prevQuality=-1,prevAspect=0,nextImpact=0
  function splash(x,z,strength=1,radius=0){
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(strength)||strength<=0)return
    const impacts=uniforms.impacts.value
    impacts[nextImpact].set(x,z,env.time.value,clamp(strength,.05,2))
    uniforms.impactRadius.value[nextImpact]=Number.isFinite(radius)?clamp(radius,0,2.5):0
    nextImpact=(nextImpact+1)%impacts.length
  }
  function reflect(renderer,player,animals,rigs){
    const t=env.time.value,quality=env.quality
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    lake.visible=bounds.some(visible)
    const speed=disturb(t,player,animals,rigs)
    if(camera.position.y<=.045||!lake.visible){uniforms.refl.value=0;return}
    const elapsed=t-lastTime
    if(elapsed<0)for(const splash of uniforms.impacts.value)splash.w=0
    const step=[.197,.101,.052][quality]/(1.+Math.min(1.,speed*.42))
    const sameView=prevQuality===quality&&prevAspect===camera.aspect&&Math.abs(camera.fov-prevFov)<1
    if(uniforms.refl.value&&elapsed>=0&&elapsed<step&&sameView&&covered(camera,project,q))return
    const pixels=[95000,293000,721000][quality],ratio=clamp(camera.aspect,.42,2.8)
    target.setSize(Math.round(Math.sqrt(pixels*ratio)),Math.round(Math.sqrt(pixels/ratio)))
    camera.getWorldDirection(look)
    eye.copy(camera.position);eye.y=-eye.y;look.y*=-1
    mirror.position.copy(eye)
    mirror.up.set(0,1,0).applyQuaternion(camera.quaternion);mirror.up.y*=-1
    mirror.lookAt(eye.add(look));mirror.updateMatrixWorld()
    const projection=mirror.projectionMatrix.copy(camera.projectionMatrix),e=projection.elements
    const overscan=camera.fov<25?.68:quality===0?.73:.799
    e[0]*=overscan;e[5]*=overscan
    project.multiplyMatrices(projection,mirror.matrixWorldInverse)
    plane.setComponents(0,1,0,.032).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14])
    const denom=clip.dot(q)
    if(denom<=.0001){uniforms.refl.value=0;return}
    clip.multiplyScalar(2/denom)
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w
    mirror.projectionMatrixInverse.copy(projection).invert()
    const oldTarget=renderer.getRenderTarget(),refresh=renderer.shadowMap.autoUpdate
    lake.visible=false;renderer.shadowMap.autoUpdate=false
    try{
      renderer.setRenderTarget(target)
      renderer.render(scene,mirror)
    }finally{
      renderer.setRenderTarget(oldTarget)
      renderer.shadowMap.autoUpdate=refresh;lake.visible=true
    }
    uniforms.refl.value=1
    lastTime=t;prevFov=camera.fov;prevQuality=quality;prevAspect=camera.aspect
  }
  return {reflect,lake,splash}
}
