import * as T from 'three'
import {rand,TAU,PI,smooth,col,clamp,mix,v3} from './math.js'

// Tileable fractal density and a white-noise channel, shared by clouds, smoke
// and the lake's normals. The texture is built locally, once at startup.
function makeWeather(){
  const side=512,rng=rand(97133)
  const p=new Uint8Array(side*side*4)
  const temp=new Float32Array(side*side)
  for(let n=6,k=1;n<side;n*=2,k*=.542){
    const sample=Float32Array.from({length:n*n},()=>rng()-.5)
    for(let i=0;i<side;i++){
      const v=i*n/side, b=(v|0)*n, c=((v|0)+1)%n*n,f=v%1,fy=f*f*(3-2*f)
      for(let j=0;j<side;j++){
        const u=j*n/side, l=u|0,r=(l+1)%n,t=u%1,fx=t*t*(3-2*t)
        const h=mix(mix(sample[b+l],sample[b+r],fx),mix(sample[c+l],sample[c+r],fx),fy)
        temp[i*side+j]+=k*h
        if(n===12)p[(i*side+j)*4+1]=Math.floor((h+.5)*255)
        if(n===48)p[(i*side+j)*4+2]=Math.floor((h+.5)*255)
      }
    }
  }
  for(let i=0;i<temp.length;i++){p[i*4]=Math.floor(clamp(.5+temp[i]*.842)*255);p[i*4+3]=rng()*255}
  const out=new T.DataTexture(p,side,side)
  out.magFilter=T.LinearFilter;out.minFilter=T.LinearMipmapLinearFilter;out.generateMipmaps=true
  out.wrapS=out.wrapT=T.RepeatWrapping;out.needsUpdate=true
  return out
}
const atmosphere=`
  uniform vec3 uSun;
  uniform vec3 uHaze;
  uniform vec3 uHazeLight;
  uniform vec3 uZenith;
  uniform float uDay;
  uniform float uWarm;
  uniform float uFog;
  uniform float uClock;
  uniform vec4 lamp;
  uniform vec3 beamDir;
  uniform sampler2D uWeather;
  vec3 airTint(vec3 v){
    float facing=max(0.0,dot(v,uSun));
    vec3 fogCol=mix(uHaze,uHazeLight,.13+.87*pow(facing,6.0));
    return fogCol + vec3(1.,.51,.154)*uDay*pow(facing,38.)*(.165+.211*uWarm);
  }
  vec3 paintAir(vec3 color,vec3 world){
    if(lamp.w>.01){
      vec3 v=world-lamp.xyz;
      float axial=dot(v,beamDir);
      if(axial>.04&&axial<28.){
        float side=dot(v.xz,vec2(-beamDir.z,beamDir.x));
        float high=v.y-beamDir.y*axial;
        float focus=length(vec2(abs(side)-.34,high*1.52))/(axial+.87);
        float beam=(1.-smoothstep(.064,.61,focus))*(1.-smoothstep(8.,28.,axial));
        float spot=1.-smoothstep(.042,.26,focus);
        color+=lamp.w*vec3(1.,.89,.63)*(color*2.9+vec3(.11,.094,.069))*
          (beam*(.63+.67*spot)/(1.+.0082*axial*axial));
      }
    }
    vec3 viewDelta=world-cameraPosition;
    float dist=length(viewDelta);
    float h=max(0.,world.y*.57+cameraPosition.y*.43-4.);
    float density=uFog*(.35+.65*exp(-h*.009));
    float low=1.-smoothstep(4.,38.,world.y);
    float fog=1.-exp(-dist*density*(.83+.113*low));
    vec3 ray=viewDelta/max(.001,dist);
    vec3 scattering=airTint(ray);
    float lowFog=low*(1.-exp(-dist*.005))*.162;
    vec3 shade=mix(color,mix(uHaze,scattering,.6),lowFog);
    float sun=max(0.,dot(ray,uSun));
    vec3 warmGlow=vec3(1.,.49,.14)*pow(sun,71.)*uDay;
    float farT=smoothstep(90.,750.,dist);
    shade=mix(shade,shade*vec3(.69,.86,1.08)+uHaze*.076,farT);
    vec3 finalCol=mix(shade,scattering,fog*(.44+.56*fog));
    return finalCol+warmGlow*.22*smoothstep(0.,32.,dist);
  }
`
const skyShader=atmosphere+`
varying vec3 vRay;
float clouds(vec2 uv){
  vec2 shift=vec2(uClock*.00071,-uClock*.00016);
  vec2 x=uv+shift;
  float rough=texture2D(uWeather,x*2.7).r;
  x+=.073*vec2(rough,texture2D(uWeather,x*1.6-.41).r);
  float mask=texture2D(uWeather,x*vec2(.73,1.)).r;
  float puff=texture2D(uWeather,x*3.48+shift).r;
  return mask*.62+.205*rough+.175*puff;
}
void main(){
  vec3 ray=normalize(vRay);
  float up=max(ray.y,0.);
  float a=max(0.,dot(ray,uSun));
  float rim=1.-smoothstep(.0,.32,up);
  float glow=pow(a,9.0);
  vec3 haze=airTint(ray);
  float fall=pow(up,.58);
  vec3 grad=mix(haze,uZenith,smoothstep(.03,1.,fall));
  grad=mix(grad,uZenith,.35*smoothstep(.13,.74,up));
  vec2 horizon=ray.xz/(up+.058);
  vec2 cuv=horizon*.148+vec2(.34,.79);
  float c=clouds(cuv);
  float highlight=clouds(cuv+.009*(uSun.xz-ray.xz)-.005*uSun.xz);
  float cloudy=smoothstep(.517,.653,c)*smoothstep(.017,.24,up);
  float silver=smoothstep(-.016,.031,c-highlight);
  float diffuse=.57+.34*silver+.4*(1.-smoothstep(.519,.748,c));
  vec3 lit=mix(uHaze*.46+uZenith*.24,uHazeLight*1.11,clamp(diffuse*.79+.07*glow,0.,1.));
  lit+=vec3(.87,.41,.136)*uWarm*glow*(.21+silver*.39);
  grad=mix(grad,lit,cloudy*.964);
  vec2 cirrusUV=vec2(horizon.x*.129+horizon.y*.117,horizon.y*.263+.107*horizon.x+.029*c);
  float wisp=smoothstep(.45,.812,texture2D(uWeather,cirrusUV+.00082*uClock).r);
  grad=mix(grad,uHazeLight,wisp*(.165-.085*cloudy)*smoothstep(.18,.37,up));
  float radius=length(ray-uSun);
  vec3 daylight=mix(vec3(.604,.772,1.),vec3(1.,.82,.46),uDay);
  float halo=exp(-radius*7.)*.876+exp(-radius*36.)*.929;
  float disc=1.-smoothstep(.028,.03,radius);
  grad+=daylight*(halo+disc*3.1)*(1.-cloudy*.695)*mix(.21,1.,uDay);
  vec2 uv=ray.xz/(1.+up)*3.;
  float star=smoothstep(.983,1.,texture2D(uWeather,uv).a);
  grad+=star*(1.-uDay)*smoothstep(.04,.391,up);
  gl_FragColor=vec4(grad,1.);
  #include <colorspace_fragment>
}
`
export function createSky(scene,camera,quality=2){
  const sunDir=v3(),time={value:0},daylight={value:1},weather=makeWeather()
  const uni={uSun:{value:sunDir},uHaze:{value:col(0xdcf1ee)},uHazeLight:{value:col(0xfff0cc)},uZenith:{value:col(0x456bab)},uDay:daylight,uWarm:{value:.75},uFog:{value:.00165},uClock:time,uWeather:{value:weather}}
  uni.lamp={value:new T.Vector4(0,0,0,0)}
  uni.beamDir={value:v3(0,0,-1)}
  const env={camera,quality,time,daylight,sunDir,weather,uni}
  env.decorate=(mat,key,customizer)=>{
    mat.customProgramCacheKey=()=>key
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uni)
      shader.vertexShader='varying vec3 vAtmospherePosition;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vAtmospherePosition=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
      `)
      shader.fragmentShader='varying vec3 vAtmospherePosition;\n'+atmosphere+shader.fragmentShader
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>','').replace('#include <opaque_fragment>',`
        outgoingLight=paintAir(outgoingLight,vAtmospherePosition);
        #include <opaque_fragment>
      `)
      if(customizer)customizer(shader)
    }
    return mat
  }
  const sky=new T.Mesh(new T.SphereGeometry(2180,48,20),new T.ShaderMaterial({
    uniforms:uni,side:T.BackSide,depthWrite:false,depthTest:true,
    vertexShader:`
      varying vec3 vRay;
      void main(){
        vRay=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }
    `,fragmentShader:skyShader
  }))
  sky.frustumCulled=false;sky.renderOrder=75;scene.add(sky)
  const skyLight=new T.HemisphereLight(0xfff8ee,0x948373,1.932)
  const sun=new T.DirectionalLight(0xffe6b9,2.52)
  sun.castShadow=true
  const cameraSize=43
  Object.assign(sun.shadow.camera,{near:3,far:208,left:-cameraSize,right:cameraSize,top:cameraSize,bottom:-cameraSize})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(quality===2?2048:1024,quality===2?2048:1024)
  sun.shadow.bias=-.000167;sun.shadow.normalBias=.034;sun.shadow.radius=1.55
  const fill=new T.DirectionalLight(0xbed7e9,.465)
  fill.position.set(.56,.26,.61)
  scene.add(skyLight,sun,sun.target,fill)
  env.sun=sun
  env.setSkyQuality=level=>{
    env.quality=level
    const size=level===2?2048:1024
    if(sun.shadow.mapSize.x!==size){
      sun.shadow.mapSize.set(size,size)
      if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
      sun.shadow.needsUpdate=true
    }
  }
  const sight=v3()
  env.updateSky=(t,hour,mist=.12)=>{
    time.value=t
    const cycle=(hour-6)*TAU/24
    const elevation=Math.sin(cycle)
    const day=daylight.value=smooth(-.21,.19,elevation)
    const warm=uni.uWarm.value=smooth(.91,.18,elevation)*day
    const y=Math.abs(elevation)
    const tilt=(Math.cos(cycle)>.0?-1:1)*(.302+.15*y)
    sunDir.set(tilt,.9*y+.047,-Math.cos(cycle)*.946).normalize()
    sun.color.set(0xa6c8ff).lerp(col(0xfff6df),day).lerp(col(0xffd392),warm)
    sun.intensity=mix(.84,3.43,day)*(1-.141*warm)*(1-.21*mist)
    fill.intensity=mix(.17,.448,day)
    skyLight.intensity=mix(.769,1.956,day)
    skyLight.color.set(0x96a6dc).lerp(col(0xc8e7ff),day).lerp(col(0xfff2d8),warm*.463)
    skyLight.groundColor.set(0x776b7f).lerp(col(0xb19c79),day)
    uni.uZenith.value.set(0x14274b).lerp(col(0x24649b),day).lerp(col(0x205d84),warm)
    uni.uHaze.value.set(0x415678).lerp(col(0xabd0db),day).lerp(col(0x95afb2),warm)
    uni.uHazeLight.value.set(0x8097bf).lerp(col(0xe4f6fd),day).lerp(col(0xffce98),warm)
    uni.uFog.value=.00144+.00039*warm+.00123*mist
    camera.getWorldDirection(sight)
    const aim=sun.target.position.copy(camera.position).addScaledVector(sight,17)
    aim.y=camera.position.y
    aim.x=Math.round(aim.x*4)/4;aim.z=Math.round(aim.z*4)/4
    sun.position.copy(aim).addScaledVector(sunDir,102)
  }
  env.updateSky(0,7.53)
  return env
}
