import * as T from 'three'
import {rand, clamp, TAU, mix, smooth} from './math.js'
import {height, biome, volcano} from './terrain.js'

// A small periodic, mipmapped volume keeps the layers of mist coherent as
// the viewer moves. Mip zero is also used to advect the plume up the caldera.
function turbulence(){
  const side=64, plane=side*side, size=plane*side
  const volume=new Float32Array(size), dice=rand(7712956)
  for(let n=4;n<=32;n*=2){
    const gain=Math.pow(4/n,.78), n2=n*n
    const lattice=Float32Array.from({length:n*n2},()=>dice()-.5)
    const w=Float32Array.from({length:side},(_,i)=>smooth(0,1,(i*n/side)%1))
    for(let z=0;z<side;z++){
      const a=(z*n/side)|0, b=(a+1)%n, p=a*n2, q=b*n2
      for(let y=0;y<side;y++){
        const j=(y*n/side)|0, k=(j+1)%n, u=j*n, v=k*n
        for(let x=0;x<side;x++){
          const l=(x*n/side)|0, r=(l+1)%n
          const t=w[x]
          const near=mix(mix(lattice[p+u+l],lattice[p+u+r],t),mix(lattice[p+v+l],lattice[p+v+r],t),w[y])
          const far=mix(mix(lattice[q+u+l],lattice[q+u+r],t),mix(lattice[q+v+l],lattice[q+v+r],t),w[y])
          volume[z*plane+y*side+x]+=gain*mix(near,far,w[z])
        }
      }
    }
  }
  const bytes=Uint8Array.from(volume,h=>clamp(.5+h*.974)*255)
  const texture=new T.Data3DTexture(bytes,side,side,side)
  texture.format=T.RedFormat
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}

const globalUniforms=`
uniform vec3 uSun, uHaze, uHazeLight;
uniform float uClock, uDay, uWarm;
uniform highp sampler3D uMistVolume;
`

function plume(group,uniforms){
  const shader=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
    varying vec3 vWorld;
    void main(){
      vWorld=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
    }
    `,
    fragmentShader:globalUniforms+`
    varying vec3 vWorld;
    uniform mat4 projectionMatrix;
    uniform vec3 uCrater;
    uniform int uSteps;
    uniform float uAsh;
    // Distance from the curved core in its approximate local normal plane.
    // The smoke first rises almost vertically, then drifts with the wind.
    float density(vec3 p){
      float y=(p.y+10.)/135.;
      vec2 axis=vec2(168.*y*y-6.*y,-13.*y);
      vec2 radial=p.xz-axis;
      radial.x*=inversesqrt(1.+6.2*y*y);
      float edge=1.84*(16.5+27.*y)+4.2;
      if(dot(radial,radial)>edge*edge)return 0.;
      float rise=y*(125.+84.*y*y)-uClock*2.03;
      float billow=sin(rise*.178)+.58*cos(.264*rise);
      radial+=smoothstep(.0,.32,y)*vec2(2.42*billow,3.8*cos(.163*rise+.29));
      float radius=(16.5+27.*y)*(1.+.119*billow);
      float r=length(radial)/radius;
      if(r>1.51)return 0.;
      float width=1.+y*.61;
      vec3 flow=vec3(radial.x,rise,radial.y);
      vec3 curl=flow*.0058+vec3(0.,0.,.042);
      float twist=textureLod(uMistVolume,curl,0.).r-.5;
      vec3 sampleAt=flow*.0097+vec3(.11,-.03,.236)+vec3(.29,.11,-.14)*twist;
      float base=textureLod(uMistVolume,sampleAt,0.).r;
      float detail=textureLod(uMistVolume,sampleAt*2.89+vec3(.092,uClock*.009,.0),0.).r;
      float f=.704-r+1.398*(base-.5)+.63*(detail-.5)+.84*twist;
      float fade=1.-smoothstep(.59,1.22,y);
      return max(0.,f)*(1.-smoothstep(1.13,1.51,r))*fade*(1.-smoothstep(220.,263.,p.x))*smoothstep(-13.,-2.,p.y)/width;
    }
    void main(){
      vec3 ray=normalize(vWorld-cameraPosition);
      vec3 toward=cameraPosition-uCrater;
      vec3 inv=sign(ray)/max(abs(ray),vec3(.00001));
      vec3 a=(vec3(-48.,-14.,-92.)-toward)*inv;
      vec3 b=(vec3(268.,166.,74.)-toward)*inv;
      vec3 begin=min(a,b),end=max(a,b);
      float s0=max(begin.x,max(begin.y,begin.z));
      float s1=min(end.x,min(end.y,end.z));
      if(s1<=s0)discard;
      float ds=(s1-s0)/float(uSteps);
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec3 p=toward+ray*(s0+jitter*ds);
      vec3 sky=mix(uHaze,uHazeLight,.24+.63*pow(max(0.,dot(ray,uSun)),4.));
      vec3 shadow=sky*(.123+.023*uDay)+vec3(.009,.007,.012)*uDay;
      vec3 ash=mix(sky,uHazeLight,.69)*(1.02+uWarm*.112);
      float tau=1.,avgDepth=0.;
      vec3 rgb=vec3(0.);
      for(int k=0;k<44;k++){
        if(k>=uSteps||tau<.015)break;
        float rho=density(p);
        if(rho>.004){
          float d1=density(p+uSun*12.);
          float d2=uSteps<25?d1:density(p+uSun*29.);
          float light=exp(-3.71*(.2*rho+.58*d1+.37*d2));
          float up=smoothstep(-3.,68.,p.y);
          vec3 scatter=mix(shadow,ash,light*(.446+.31*up));
          scatter+=vec3(.56,.115,.028)*exp(-.089*max(0.,p.y))*(.71+.1*sin(uClock*1.814)+.067*cos(uClock*5.122));
          float extinction=1.-exp(-.124*ds*rho*uAsh);
          rgb+=extinction*tau*scatter;
          avgDepth+=extinction*tau*(s0+(float(k)+jitter)*ds);
          tau*=1.-extinction;
        }
        p+=ray*ds;
      }
      float alpha=1.-tau;
      if(alpha<.001)discard;
      // Use the effective position of the smoke rather than the front
      // of the proxy box, especially where the rim obscures the vent.
      avgDepth/=alpha;
      vec4 clip=projectionMatrix*viewMatrix*vec4(cameraPosition+ray*avgDepth,1.);
      gl_FragDepth=.5+.5*clip.z/clip.w;
      rgb=mix(rgb/alpha,sky,.75*(1.-exp(-avgDepth*.000545)));
      gl_FragColor=vec4(rgb,alpha);
      #include <colorspace_fragment>
    }
    `
  })
  const smoke=new T.Mesh(new T.BoxGeometry(316,180,166),shader)
  smoke.position.set(volcano.x+110,volcano.y+76,volcano.z-9)
  smoke.name='Dampfsäule'
  smoke.renderOrder=-5
  group.add(smoke)
}

function vapor(group,uniforms){
  // The stratified banks use independent slices, all sampling the same
  // world-space volume. The lower edges evaporate before touching the lake.
  const rng=rand(226911), P=[], R=[]
  function bank(x,y,z,width,h,dense,type){
    P.push(x,y,z,rng()*TAU)
    R.push(width,h,dense,type)
  }
  function steam(x,z,w,h,d){
    bank(x,h*.402,z,w,h,d,0)
    bank(x+(rng()-.5)*w*.67,h*.48,z+(rng()-.5)*w*.55,w*.73,h*.79,d*.91,0)
  }
  steam(-42,-103,57,3.8,.192)
  steam(-24,-60,26,2.4,.221)
  steam(-12,-79,19,2.4,.162)
  steam(-105,-155,70,6.1,.207)
  steam(-171,-99,62,4.1,.307)
  steam(-90,-44,36,3.1,.204)
  bank(30,14,-145,88,10,.29,1)
  bank(-41,15,-259,104,14,.32,1)
  bank(98,31,-345,119,21,.23,1)
  bank(49,72,-560,216,36,.194,2)
  bank(-158,98,-630,260,28,.26,2)
  bank(164,96,-563,244,36,.175,2)
  // Place the remaining banks on a jittered grid, biased toward low ground.
  for(let z=-465;z<465;z+=48)for(let x=-465;x<465;x+=48){
    const px=x+rng()*48,pz=z+rng()*48,y=height(px,pz)
    if(y<.3){
      if(px>-191&&px<10&&pz<0&&pz>-195)continue
      steam(px,pz,18+rng()*26,2.4+rng()*3.4,.167+rng()*.106)
    }else if(rng()<.184){
      bank(px,y+4.4,pz,49+rng()*56,9+rng()*10,.168+rng()*.106,1)
    }
  }
  for(let i=0;i<42;i++){
    const a=TAU*(i+rng())/42
    const distance=(523+112*rng())/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))
    bank(Math.cos(a)*distance,50+rng()*90,Math.sin(a)*distance,120+rng()*168,16+rng()*23,.143+rng()*.108,2)
  }
  const geom=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(2,2)
  geom.index=quad.index
  geom.setAttribute('position',quad.getAttribute('position'))
  geom.setAttribute('center',new T.InstancedBufferAttribute(new Float32Array(P),4))
  geom.setAttribute('profile',new T.InstancedBufferAttribute(new Float32Array(R),4))
  geom.instanceCount=P.length/4
  const shader=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:globalUniforms+`
    attribute vec4 center,profile;
    varying vec3 vFog;
    varying vec2 vEllipse;
    varying vec4 vShape;
    void main(){
      float type=profile.w;
      vec3 p=center.xyz;
      float sway=uClock*.027+center.w;
      p.x+=sin(sway)*.18*profile.x;
      p.y+=cos(.78*sway)*profile.y*.042;
      p.z+=cos(sway)*.068*profile.x;
      vec2 d=p.xz-cameraPosition.xz;
      float range=length(d);
      float fade=smoothstep(max(11.,profile.x*.29),max(37.,profile.x*.95),range);
      float strength=type<.5?.24+.76*uWarm:type<1.5?.43+.57*uWarm:.81+.19*uWarm;
      strength*=.89+.11*sin(sway*1.81);
      vec2 right=vec2(-d.y,d.x)/max(.001,range);
      p.xz+=right*position.x*profile.x;
      p.y+=position.y*profile.y*.72;
      vEllipse=position.xy;
      vShape=vec4(type,fade*strength*profile.z,profile.x,center.w);
      vFog=p;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      if(fade<.003)gl_Position=vec4(3.,3.,3.,1.);
    }
    `,
    fragmentShader:globalUniforms+`
    varying vec3 vFog;
    varying vec2 vEllipse;
    varying vec4 vShape;
    uniform float uSteam;
    void main(){
      bool lake=vShape.x<.5;
      vec3 coord=vFog;
      float flow=vShape.x>1.5?.91:.21;
      coord.xz-=uClock*vec2(flow,-flow*.18);
      coord.y*=lake?3.5:2.24;
      coord/=max(18.,vShape.z*1.12);
      float n=texture(uMistVolume,coord).r;
      float b=texture(uMistVolume,coord*2.3-vec3(.00236*uClock,.094,.36)).r;
      vec2 mask=vEllipse;
      mask.y+=.36*(n-.5)+.092*sin(vEllipse.x*5.+vShape.w);
      float edge=clamp(1.-dot(mask,mask),0.,1.);
      float intensity=smoothstep(.15,.83,n*.712+b*.288)*.82+.18;
      float alpha=edge*edge*intensity*vShape.y*uSteam*1.37;
      if(lake)alpha*=smoothstep(.015,.44,vFog.y);
      vec3 ray=normalize(vFog-cameraPosition);
      float facing=max(0.,dot(uSun,ray));
      float forward=facing*facing*facing;
      vec3 tint=mix(uHaze,uHazeLight,.19+.76*forward);
      tint+=uDay*vec3(.52,.373,.194)*pow(facing,14.);
      gl_FragColor=vec4(tint*(1.053+.166*b),alpha);
      #include <colorspace_fragment>
    }
    `
  })
  const clouds=new T.Mesh(geom,shader)
  clouds.frustumCulled=false
  clouds.renderOrder=-4
  clouds.name='Wasserdunst und Hangnebel'
  group.add(clouds)
}

function motes(group,uniforms){
  const n=770,rng=rand(48135),p=[],seed=[]
  for(let i=0;i<n;i++){
    p.push(rng()*36,rng()*12,rng()*36)
    seed.push(rng()*TAU,rng(),rng())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seed,3))
  const shader=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:globalUniforms+`
    varying vec4 vMote;
    attribute vec3 seed;
    uniform vec3 uEye;
    uniform float uPixels, uDust;
    void main(){
      vec3 period=vec3(36.,12.,36.);
      float bug=step(.93,seed.z);
      float t=uClock*(.41+seed.y*1.12)+seed.x;
      vec3 p=position+vec3(.276*uClock+.29*sin(t),-.049*uClock+.23*sin(t*.614),.057*uClock+.41*cos(t));
      p+=bug*vec3(sin(6.7*t+.35*sin(t)),.45*cos(5.41*t),cos(4.5*t))*.42;
      p=mod(p-uEye+period*.5,period)-period*.5;
      float radius=length(p);
      float alpha=smoothstep(1.3,3.8,radius)*(1.-smoothstep(8.7,17.4,radius));
      alpha*=1.-smoothstep(3.2,5.78,abs(p.y));
      float toward=max(0.,dot(normalize(p),uSun));
      float beam=pow(toward,4.);
      float firefly=bug*(1.-uDay)*(1.-smoothstep(.2,2.4,p.y));
      float flash=mix(.76+.24*cos(t*1.127),.56+.44*cos(t*19.79),bug);
      flash=mix(flash,.092+.908*pow(max(0.,cos(t*1.86+seed.x)),3.),firefly);
      float brightness=mix(.119,.97,beam)*mix(.17,1.,uDay)+firefly*2.06;
      brightness*=1.-.84*smoothstep(2.71,7.812,projectionMatrix[1][1]);
      float size=mix(.008,.028,seed.y)+.015*bug+.035*firefly;
      vec4 view=viewMatrix*vec4(uEye+p,1.);
      float diameter=size*uPixels*projectionMatrix[1][1]/max(.1,-2.*view.z);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(diameter,1.8,9.7);
      vec3 tint=mix(vec3(.69,.85,.39),mix(vec3(1.,.823,.43),uHazeLight,.44),uDay);
      vMote=vec4(tint,alpha*flash*brightness*uDust*smoothstep(.22,1.98,diameter));
    }
    `,
    fragmentShader:`
    varying vec4 vMote;
    void main(){
      vec2 uv=gl_PointCoord*2.-1.;
      float r=dot(uv,uv);
      float opacity=.23*max(0.,1.-r)+.77*exp(-7.3*r);
      gl_FragColor=vec4(vMote.rgb,vMote.a*opacity);
      #include <colorspace_fragment>
    }
    `
  })
  const dust=new T.Points(geo,shader)
  dust.frustumCulled=false
  dust.name='Pollen im Gegenlicht'
  dust.renderOrder=1
  const buffer=new T.Vector2()
  dust.onBeforeRender=(renderer,scene,cam)=>{
    const target=renderer.getRenderTarget()
    const value=target?target.height:renderer.getDrawingBufferSize(buffer).y
    // Keep the density independent of the canvas's device pixel ratio.
    uniforms.uPixels.value=Math.min(value,1550)
  }
  group.add(dust)
  return dust
}

function leafFall(group,uniforms){
  const p=[],st=[],ix=[]
  for(let row=0;row<6;row++){
    const u=row/5,h=Math.sin(Math.PI*u),w=(.026*h+.017*h*h+.001)
    for(let i=-1;i<=1;i++){
      p.push(i*w,.016*(1.-h)+.014*h*Math.abs(i),.168*(u-.5))
      st.push(i,u)
    }
    if(!row)continue
    for(let k=0;k<2;k++){
      const n=(row-1)*3+k
      ix.push(n,n+3,n+1,n+1,n+3,n+4)
    }
  }
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(st,2))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  const leaves=new Float32Array(10*10*4)
  const pods=new T.InstancedBufferAttribute(leaves,4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('pod',pods)
  const shader=new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
    vertexShader:globalUniforms+`
    attribute vec4 pod;
    varying vec2 vST;
    varying vec4 vLeaf;
    uniform vec3 uEye;
    uniform float uLitter;
    mat2 spin(float a){
      float c=cos(a),s=sin(a);
      return mat2(c,s,-s,c);
    }
    void main(){
      float seed=pod.w;
      float cycle=fract(seed*37.32+uClock*(.024+.034*fract(seed*7.)));
      float age=cycle*2.15;
      float t=uClock*(1.73+seed*.91)+seed*13.;
      vec3 p=pod.xyz;
      p.y+=mix(6.7,.1,age)+.16*sin(t);
      p.x+=age*3.1+.72*cos(t);
      p.z+=.51*sin(.76*t);
      float dist=length(uEye-p);
      float fade=smoothstep(.0,.148,age)*(1.-smoothstep(.848,1.,age));
      fade*=smoothstep(1.43,3.7,dist)*(1.-smoothstep(11.,20.,dist));
      mat2 axis=spin(.7*sin(1.64*t)-.28*cos(.53*t));
      mat2 tilt=spin(t*1.16+.75*sin(1.86*t));
      mat2 turn=spin(t*.516+seed*3.14159);
      vec3 leaf=position*(.39+.74*seed);
      vec3 norm=normal;
      leaf.xy=axis*leaf.xy; leaf.yz=tilt*leaf.yz; leaf.xz=turn*leaf.xz;
      norm.xy=axis*norm.xy; norm.yz=tilt*norm.yz; norm.xz=turn*norm.xz;
      float light=.14+.74*abs(dot(norm,uSun));
      vec3 pigment=mix(vec3(.413,.174,.031),vec3(.392,.427,.066),fract(seed*18.31));
      vec3 tint=pigment*(.39+light)*mix(vec3(.132,.17,.266),vec3(.94,.922,.81),uDay);
      vST=uv;
      vLeaf=vec4(tint,uLitter*fade);
      gl_Position=projectionMatrix*viewMatrix*vec4(p+leaf,1.);
      if(fade<.003)gl_Position=vec4(3.,3.,3.,1.);
    }
    `,
    fragmentShader:`
    varying vec4 vLeaf;
    varying vec2 vST;
    void main(){
      float spine=1.-smoothstep(0.,.132,abs(vST.x));
      float vein=pow(.5+.5*sin(vST.y*43.-abs(vST.x)*3.3),7.);
      gl_FragColor=vec4(vLeaf.rgb*(1.+spine*.44+vein*.12),vLeaf.a);
      #include <colorspace_fragment>
    }
    `
  })
  const mesh=new T.Mesh(geo,shader)
  mesh.frustumCulled=false
  mesh.renderOrder=2
  mesh.name='Fliegendes Laub'
  group.add(mesh)
  let cellX=Infinity,cellZ=Infinity
  function move(x,z){
    const u=Math.floor(x/6),v=Math.floor(z/6)
    if(u===cellX&&v===cellZ)return
    cellX=u;cellZ=v
    let at=0
    for(let a=u-5;a<=u+4;a++)for(let b=v-5;b<=v+4;b++){
      const r=rand(325+Math.imul(a,34613)+Math.imul(b,47297))
      const qx=6*(a+.06+.84*r()),qz=6*(b+.06+.84*r())
      const h=height(qx,qz)
      if(h<.5)continue
      const region=biome(qx,qz)
      if(r()>(region==='forest'?.77:region==='ridge'?.15:.34))continue
      leaves[at++]=qx;leaves[at++]=h;leaves[at++]=qz;leaves[at++]=r()
    }
    geo.instanceCount=at/4
    pods.needsUpdate=true
  }
  return {mesh,move}
}

export function createAtmosphere(scene,env){
  const group=new T.Group()
  group.name='Atmosphäre'
  scene.add(group)
  const volume=turbulence()
  const uniforms={
    ...env.uni,
    uMistVolume:{value:volume},uCrater:{value:new T.Vector3(volcano.x,volcano.y,volcano.z)},
    uSteps:{value:36},uPixels:{value:900},uEye:{value:new T.Vector3()},
    uAsh:{value:1},uSteam:{value:1},uDust:{value:1},uLitter:{value:1}
  }
  plume(group,uniforms)
  vapor(group,uniforms)
  const dust=motes(group,uniforms),leaves=leafFall(group,uniforms)
  function update(){
    const e=uniforms.uEye.value.copy(env.camera.position)
    const quality=env.quality??2
    uniforms.uSteps.value=[16,26,38][quality]??32
    dust.geometry.setDrawRange(0,[235,510,770][quality]??510)
    leaves.mesh.visible=quality>0
    if(quality>0)leaves.move(e.x,e.z)
  }
  function dispose(){
    scene.remove(group)
    for(const o of group.children){o.geometry.dispose();o.material.dispose()}
    volume.dispose()
  }
  function tune({ash=1,steam=1,dust=1,litter=1}={}){
    uniforms.uAsh.value=clamp(ash,0,3)
    uniforms.uSteam.value=clamp(steam,0,3)
    uniforms.uDust.value=clamp(dust,0,3)
    uniforms.uLitter.value=clamp(litter)
  }
  return {update,tune,dispose}
}
