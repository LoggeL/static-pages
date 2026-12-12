import * as T from 'three'
import {v3,rand,TAU,smooth,mix,clamp} from './math.js'
import {height} from './terrain.js'

// The amber shard is built from interlocking rows of triangular facets.
// Per-triangle barycentrics keep the fine bevels visible as it spins.
export function shard(uniforms){
  const pos=[],bary=[],cut=[],rng=rand(4537)
  const rows=[[-.09,0,0],[-.046,.0165,.36],[-.009,.0225,0],[.041,.019,.34],[.064,.012,0],[.09,0,0]]
  const levels=rows.map(([z,r,angle])=>Array.from({length:8},(_,i)=>{
    const a=angle+i*TAU/8
    return [Math.cos(a)*r,Math.sin(a)*r,z+(r?(rng()-.5)*.004:0)]
  }))
  const tri=(a,b,c)=>{
    pos.push(...a,...b,...c);bary.push(1,0,0,0,1,0,0,0,1)
    const n=rng()
    cut.push(n,n,n)
  }
  for(let i=1;i<levels.length;i++){
    const row=levels[i-1],next=levels[i]
    for(let k=0;k<8;k++){
      const n=(k+1)%8
      if(i>1)tri(row[k],row[n],next[i%2?k:n])
      if(i<levels.length-1)tri(row[i%2?n:k],next[n],next[k])
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('bary',new T.Float32BufferAttribute(bary,3))
  geo.setAttribute('cut',new T.Float32BufferAttribute(cut,1))
  geo.computeVertexNormals()
  const mat=new T.ShaderMaterial({uniforms,
    vertexShader:`
    attribute float cut;
    attribute vec3 bary;
    varying vec3 normalW, eye, p, edges;
    varying float grain;
    void main(){
      p=position*11.11111;
      vec4 world=modelMatrix*vec4(position,1.);
      normalW=normalize(mat3(modelMatrix)*normal);
      eye=cameraPosition-world.xyz;
      grain=cut;edges=bary;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader:`
    uniform vec3 hot, rim, sun;
    uniform float t, night;
    varying vec3 normalW,eye,p,edges;
    varying float grain;
    void main(){
      vec3 n=normalize(normalW),v=normalize(eye),r=reflect(-v,n);
      vec3 edge=smoothstep(vec3(.002),max(.011*vec3(1.),fwidth(edges)*1.44),edges);
      float bevel=1.-min(min(edge.x,edge.y),edge.z);
      float fres=pow(max(0.,1.-max(0.,dot(n,v))),3.);
      float stripe=sin(dot(p,vec3(8.,-10.,5.))+7.*grain-t*10.);
      float sunDot=max(0.,dot(r,sun));
      float sheen=smoothstep(.35,.68,r.y)+.65*smoothstep(.9,.985,-r.y);
      float reflected=pow(sunDot,36.)*4.4+pow(sunDot,4.)*.34;
      float core=.31+.44*(1.-abs(p.z))+.22*stripe;
      vec3 hue=mix(rim,hot,clamp(.045+grain*.38+.76*core+.112*n.y,0.,1.));
      vec3 body=hue*(.101+grain*.72+core*.626+sheen*.47)
               +vec3(1.,.945,.84)*(.018+reflected+.11*sheen);
      float vein=pow(max(0.,.5+.5*cos(p.z*27.+p.y*25.+grain*3.1-t*17.)),11.);
      body+=hot*.183*vein+mix(hot,vec3(1.),.53)*bevel*.94;
      body+=hot*fres*.82;
      body+=mix(hot,vec3(1.),.52)*smoothstep(.48,1.,abs(p.z))*1.56;
      gl_FragColor=vec4(body*(1.-.313*night),1.);
    }`})
  return new T.Mesh(geo,mat)
}

const transparent={transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true}
function wakes(uniforms){
  const steps=90,lines=7,coords=[],indices=[]
  for(let j=0;j<lines;j++){
    const start=coords.length/3
    for(let i=0;i<=steps;i++){
      coords.push(i/steps,-1,j,i/steps,1,j)
      const k=start+i*2
      if(i<steps)indices.push(k,k+1,k+2,k+1,k+3,k+2)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  g.setIndex(indices)
  return new T.Mesh(g,new T.ShaderMaterial({...transparent,uniforms,
    vertexShader:`
    varying vec4 trail;
    uniform float t, span, cine;
    void main(){
      float f=position.x,stroke=position.y,id=position.z;
      float core=1.-step(1.5,id);
      float halo=1.-step(.5,id);
      float speed=7.+.9*id;
      float a=id*2.942-(t*speed)+(1.12-.06*id)*15.*f;
      float z=span*f;
      float radius=(.014+.072*f)*(.81+.22*cos(a*.74))*(1.-core)*smoothstep(-.13,.061,z);
      vec2 w=vec2(cos(a),sin(a));
      vec3 pos=vec3(w*radius,.061+z);
      vec4 center=modelViewMatrix*vec4(pos,1.);
      vec3 tang=mat3(modelViewMatrix)*vec3(vec2(-w.y,w.x)*radius*9.,span);
      vec2 width=vec2(-tang.y,tang.x);
      width*=inversesqrt(max(dot(width,width),1.e-10));
      float thickness=mix(.00102+.00023*cos(id*3.),mix(.0068,.039,halo),core);
      float scale=length(modelViewMatrix[0].xyz);
      float widthFade=(1.-.72*f)*(.9+.1*sin(a*1.92));
      center.xy+=width*stroke*thickness*widthFade*scale;
      trail=vec4(f,stroke,id,cos(a*.77));
      gl_Position=projectionMatrix*center;
    }`,
    fragmentShader:`
    varying vec4 trail;
    uniform vec3 hot,rim;
    uniform float t,span,cine;
    void main(){
      float f=clamp(trail.x,0.,1.),u=trail.y,id=trail.z;
      float halo=1.-step(.5,id),core=1.-step(1.5,id);
      float a=max(0.,1.-u*u);
      float width=mix(a,a*a*a,halo);
      float decay=pow(1.-f,1.58)*smoothstep(0.,.019,span);
      float trace=mix(.87+.18*trail.w,.82,core)*(1.-.65*halo);
      float wisp=mix(.53+.37*sin(8.*f+t*9.+id),1.,core);
      vec3 hue=mix(hot,rim,smoothstep(.005,.71,f)*.92+halo*.08);
      hue+=vec3(.95,.832,.65)*pow(1.-f,7.)*(core-halo);
      gl_FragColor=vec4(hue*(1.-.14*cine),width*decay*trace*wisp);
    }`}))
}

function sparks(uniforms){
  const coords=[],attributes=[],indices=[],rng=rand(128)
  for(let i=0;i<148;i++){
    const seed=rng(),reach=rng(),angle=rng()*TAU
    for(const s of [-1,1])for(const w of [-1,1]){
      coords.push(w,s,i)
      attributes.push(seed,reach,angle)
    }
    const j=i*4
    indices.push(j,j+1,j+2,j+1,j+3,j+2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(attributes,3))
  geo.setIndex(indices)
  return new T.Mesh(geo,new T.ShaderMaterial({...transparent,uniforms,
    vertexShader:`
    attribute vec3 seed;
    uniform float t,span,cine;
    varying vec4 spark;
    void main(){
      float f=fract(seed.x+t*(1.79+.96*seed.y));
      float a=seed.z+seed.x*11.+f*.88;
      vec2 radial=vec2(sin(a),cos(a));
      float flight=smoothstep(.0,.3,span);
      float age=pow(f,1.58);
      float along=span*age*.846;
      vec2 drift=radial*(.012+(.129+.173*seed.y)*f*f*flight);
      vec3 pos=vec3(drift,along+.055);
      vec4 v=modelViewMatrix*vec4(pos,1.);
      vec2 vel=(mat3(modelViewMatrix)*vec3(radial*f*.43,1.)).xy;
      vec2 axis=vel*inversesqrt(max(1.e-10,dot(vel,vel)));
      float size=(.00056+.0023*seed.y*seed.y)*length(modelViewMatrix[0].xyz);
      float elongate=1.64+f*10.*seed.x;
      v.xy+=size*(position.x*axis*elongate+position.y*vec2(-axis.y,axis.x));
      spark=vec4(position.xy,seed.y,flight*smoothstep(.0,.144,f)*(1.-smoothstep(.334,.985,f)));
      gl_Position=projectionMatrix*v;
    }`,
    fragmentShader:`
    varying vec4 spark;
    uniform vec3 hot,rim;
    void main(){
      float glow=max(0.,1.-dot(spark.xy,spark.xy));
      vec3 tint=mix(rim,hot,spark.z);
      gl_FragColor=vec4(tint*(1.37+glow*.74),spark.w*glow);
    }`}))
}

function glints(uniforms){
  const positions=[],indices=[]
  for(let j=0;j<3;j++){
    positions.push(-1,-1,j,1,-1,j,-1,1,j,1,1,j)
    const i=j*4
    indices.push(i,i+1,i+2,i+1,i+3,i+2)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices)
  return new T.Mesh(g,new T.ShaderMaterial({...transparent,uniforms,
    vertexShader:`
    varying vec3 v;
    uniform float t;
    void main(){
      v=position;
      float j=position.z;
      vec4 center=modelViewMatrix*vec4(0.,0.,j<.5?-.087:(j<1.5?.076:.016),1.);
      center.xy+=position.xy*(j<1.5?.113:.213)*length(modelViewMatrix[0].xyz);
      gl_Position=projectionMatrix*center;
    }`,
    fragmentShader:`
    varying vec3 v;
    uniform vec3 hot,rim;
    uniform float t,cine;
    void main(){
      vec2 p=abs(v.xy);
      float r=length(p);
      float pulse=.9+.1*sin(t*24.+v.z*3.);
      float spark=exp(-p.x*52.-p.y*7.)+exp(-p.y*126.-p.x*5.);
      float glow=exp(-r*6.)+.73*exp(-r*18.);
      float energy=v.z<1.5?glow*.84+spark*.53:exp(-r*r*5.)*.117;
      vec3 tint=mix(hot,rim,.383*v.z);
      gl_FragColor=vec4(tint*1.267,energy*pulse*(1.-smoothstep(.77,1.,r))*(1.+.8*(1.-cine)));
    }`}))
}

// Position and camera are evaluated in shot space. They depend on the
// fraction supplied by the game, so pausing or scrubbing does not change it.
export function createCrystal(scene,env,space){
  const root=new T.Group()
  root.name='Bernsteinkristall';root.visible=false;scene.add(root)
  const uniforms={
    t:{value:0},span:{value:1},night:{value:0},cine:{value:0},
    hot:{value:v3(1,.51,.049)},rim:{value:v3(.77,.111,.008)},
    sun:{value:env.sunDir||v3(.55,.82,.16).normalize()}
  }
  const gem=shard(uniforms),spiral=wakes(uniforms),embers=sparks(uniforms),glow=glints(uniforms)
  root.add(gem,spiral,embers,glow)
  root.children.forEach((obj,i)=>{obj.frustumCulled=false;obj.renderOrder=17+i})
  const start=v3(),endPoint=v3(),dir=v3(),right=v3(),up=v3(),back=v3(),target=v3(),basis=new T.Matrix4()
  let size=1,length=1,active=false,steps=0
  const sweep=new Float32Array(1153)
  const flight=t=>mix(t,smooth(.025,1,t),.61)
  function cameraPath(pos,t,sideScale){
    const into=smooth(0,.224,t),out=smooth(.227,.814,t),finish=smooth(.628,1,t)
    const tilt=.19-.228*smooth(0,.36,t)+.196*smooth(.37,.84,t)
    const side=(mix(.63+into*.441,.116,out)+.037*finish)*sideScale
    const radius=mix((.543-.112*into+.083*out)*size,.741,finish)
    const w=radius*Math.cos(tilt)
    pos.copy(start).addScaledVector(dir,length*flight(t)-.09*size-Math.cos(side)*w)
      .addScaledVector(right,Math.sin(side)*w).addScaledVector(up,radius*Math.sin(tilt))
  }
  // Preview the lateral sweep once. A nearby tree eases the camera back
  // behind the shard before reaching it, even when frames are dropped.
  function checkPath(){
    steps=clamp(Math.ceil(length*5),48,sweep.length-1)
    for(let i=0;i<=steps;i++){
      let scale=1
      for(;scale>.16;scale-=.22){
        cameraPath(target,i/steps,scale)
        if(!space.blocked(target.x,target.z,.152,target.y-.18))break
      }
      sweep[i]=scale
    }
    const slope=8/steps
    for(let i=1;i<=steps;i++)sweep[i]=Math.min(sweep[i],sweep[i-1]+slope)
    for(let i=steps;i>0;i--)sweep[i-1]=Math.min(sweep[i-1],sweep[i]+slope)
  }
  const lens={focus:1,aperture:0,exposure:.86,flash:0}
  function begin(origin,impact,small=false,lethal=true){
    start.copy(origin);endPoint.copy(impact)
    dir.subVectors(endPoint,start);length=dir.length()
    if(length<.00001){dir.set(0,0,-1);length=.00001}
    else dir.divideScalar(length)
    right.set(-dir.z,0,dir.x)
    if(right.lengthSq()<.0001)right.set(1,0,0)
    right.normalize()
    up.crossVectors(right,dir).normalize()
    back.copy(dir).negate()
    basis.makeBasis(right,up,back)
    root.quaternion.setFromRotationMatrix(basis)
    size=small?.65:1
    root.position.copy(start);root.scale.setScalar(size)
    if(lethal){
      uniforms.hot.value.set(1.34,.561,.074);uniforms.rim.value.set(.604,.058,.009)
    }else{
      uniforms.hot.value.set(.184,1.136,1.344);uniforms.rim.value.set(.023,.268,.71)
    }
    lens.flash=0
    steps=0;active=true
    root.visible=false
  }
  function update(camera,fraction,dt,cinematic=true){
    if(!active)return lens
    const t=clamp(fraction)
    const distance=length*(cinematic?flight(t):t)
    root.position.copy(start).addScaledVector(dir,distance)
    // Limit the apparent size in a zoomed view, particularly near the eye.
    const scale=cinematic?size:Math.min(3.9,1.07+distance*.062,
      Math.max(.001,2.1*root.position.distanceTo(camera.position)*Math.tan(camera.fov*Math.PI/360)))
    root.visible=true
    root.scale.setScalar(scale)
    root.position.addScaledVector(dir,-.09*scale)
    uniforms.night.value=1-(env.daylight?.value??1)
    uniforms.cine.value=cinematic?1:0
    uniforms.t.value=t
    uniforms.span.value=clamp(distance/scale*(cinematic?1:.632)-.16,.001,cinematic?.893:1.824)
    spiral.visible=embers.visible=uniforms.span.value>.036
    gem.rotation.z=t*9.41+.343
    if(!cinematic){
      root.visible=distance>.2
      lens.flash=0
      return lens
    }
    // Move beside the rotating shard, then arc behind it so the quarry
    // becomes visible before contact. Keep a little headroom on steep banks.
    const into=smooth(0,.224,t),out=smooth(.227,.814,t),finish=smooth(.628,1,t)
    if(!steps&&space?.blocked)checkPath()
    const index=t*steps
    cameraPath(camera.position,t,steps?mix(sweep[Math.floor(index)],sweep[Math.ceil(index)],index%1):1)
    const floor=height(camera.position.x,camera.position.z)
    camera.position.y=Math.max(camera.position.y,.083,floor+.133)
    target.copy(root.position).addScaledVector(dir,size*(.023+.065*out))
      .addScaledVector(up,(.006+.042*out)*(1.-finish*.74)*size)
    camera.lookAt(target)
    camera.rotateZ(-.093+.173*into-.132*out+.052*finish)
    const portrait=clamp(1.1/camera.aspect,1,2.38)
    camera.fov=(mix(29.5-2.37*into,38,out))*(1.+(portrait-1.)*(1.-finish*.65))
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    lens.focus=camera.position.distanceTo(root.position)
    lens.aperture=mix(6.65,1.31,smooth(.441,.859,t))
    lens.exposure=.777+.456*uniforms.night.value+.055*out
    lens.flash=smooth(.965,.997,t)
    return lens
  }
  function end(){active=false;root.visible=false;lens.flash=0}
  return {begin,update,end}
}
