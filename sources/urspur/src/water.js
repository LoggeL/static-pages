import * as T from 'three'
import {height} from './terrain.js'
import {clamp,v3} from './math.js'

// Planar reflection in world space. Projecting the last completed texture
// keeps the shoreline stable when a lower graphics preset skips a frame.
export function createWater(scene,env){
  const n=1024, map=new Uint8Array(n*n)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)
    map[i*n+j]=Math.round(255*clamp((1-height(j-511.5,i-511.5))*.2))
  const depthTex=new T.DataTexture(map,n,n,T.RedFormat)
  depthTex.magFilter=depthTex.minFilter=T.LinearFilter;depthTex.needsUpdate=true
  const camera=env.camera, mirror=new T.PerspectiveCamera(), project=new T.Matrix4(), eye=v3(), up=v3(), q=new T.Vector4()
  const plane=new T.Plane(),clip=new T.Vector4(), look=v3(), lastPos=v3(0,2000,0), lastLook=v3(0,0,1)
  const target=new T.WebGLRenderTarget(856,512,{minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  target.texture.name='Bernsteinsee'
  const uniforms={...env.uni,mirrorTex:{value:target.texture},mirrorMat:{value:project},bed:{value:depthTex},
    wade:{value:new T.Vector4(0,0,0,0)},bigFoot:{value:new T.Vector4(0,0,0,0)},refl:{value:0}}
  const lake=new T.Mesh(new T.PlaneGeometry(1024,1024).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      uniform mat4 mirrorMat;
      varying vec3 vSurface;
      varying vec4 vProjection;
      void main(){
        vSurface=position;
        vProjection=mirrorMat*vec4(vSurface,1.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D uWeather,mirrorTex,bed;
      uniform float uDay,uWarm,uClock,refl;
      uniform vec3 uSun,uHaze,uHazeLight;
      uniform vec4 wade,bigFoot;
      varying vec3 vSurface;
      varying vec4 vProjection;
      float wave(vec2 p,float t){
        vec2 uv=p*vec2(.115,.233);
        vec2 mixUv=vec2(uv.x+.48*uv.y,uv.y-.6*uv.x);
        vec3 a=texture2D(uWeather,mixUv*.45+vec2(.001,.019)*t).rgb;
        vec3 b=texture2D(uWeather,uv*.32+vec2(.006,-.024)*t+a.g*.027).rgb;
        return (.36*a.r+.12*a.g+.057*a.b+.41*b.r+.13*b.g+.076*b.b);
      }
      float rings(vec2 p,vec4 center){
        float r=distance(p,center.xy);
        float rip=sin((r-uClock*1.12)*8.8)*.21+sin((r-uClock*.907)*13.)*.14;
        return rip*center.z*(1.-smoothstep(.2,center.w,r));
      }
      void main(){
        vec3 toEye=cameraPosition-vSurface;
        float d=length(toEye);
        vec3 v=toEye/max(d,.0001);
        vec2 p=vSurface.xz;
        float level=texture2D(bed,.5+p/1024.).r*5.-1.;
        float depth=smoothstep(.04,1.96,level);
        float stepSize=.025+.0006*d;
        float h=wave(p,uClock)+rings(p,wade)+rings(p,bigFoot);
        vec2 dx=vec2(stepSize,0.);
        float fx=wave(p+dx,uClock)+rings(p+dx,wade)+rings(p+dx,bigFoot)-h;
        float fz=wave(p+dx.yx,uClock)+rings(p+dx.yx,wade)+rings(p+dx.yx,bigFoot)-h;
        float waveAmp=(.023+.042*depth)*mix(1.,.29,smoothstep(8.,154.,d));
        vec3 normal=normalize(vec3(fx*waveAmp,stepSize,fz*waveAmp));
        vec3 reflected=reflect(-v,normal);
        float up=max(0.,dot(v,normal));
        float fres=.06+.94*pow(1.-up,4.);
        vec3 sky=mix(uHaze,vec3(.11,.29,.45)*(.39+.61*uDay),clamp(reflected.y*2.7,.0,1.));
        vec2 uv=vProjection.xy/vProjection.w*.5+.5;
        float weight=smoothstep(.0,.052,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)))*refl;
        vec2 uvS=uv+normal.xz*vec2(.125,.263)*(.413+.587*depth);
        vec3 mirror=texture2D(mirrorTex,uvS).rgb;
        mirror=mix(sky,mirror,weight);
        vec3 deep=mix(vec3(.005,.033,.068),vec3(.017,.167,.185),uDay);
        vec3 shallow=mix(vec3(.114,.23,.192),vec3(.18,.368,.249),.5+.5*h);
        float rip=sin(p.x*11.+p.y*6.+8.*h+uClock);
        vec3 bottom=mix(mix(vec3(.4,.298,.164),shallow,smoothstep(.008,.44,level)),deep,depth);
        bottom*=.247+.753*uDay;
        bottom*=.775+.37*h+.052*rip;
        vec3 water=mix(bottom,mirror*vec3(.746,.912,.997),.143+.793*fres);
        float angle=max(0.,dot(reflected,uSun));
        float glare=pow(angle,46.)*.31+pow(angle,1330.)*2.72;
        float crest=smoothstep(.83,1.,sin(level*28.-uClock*1.42+8.*h))*(1.-smoothstep(.1,.48,level));
        water+=vec3(.43,.58,.58)*max(0.,crest-.3)*(.36+.64*uDay);
        water+=vec3(1.,.771,.413)*glare*mix(.22,1.,uDay);
        float foam=(1.-smoothstep(-.02,.089,level-.079*h))*(.4+.46*h);
        water=mix(water,uHazeLight,.497*foam);
        water=mix(water,uHaze,.43*(1.-exp(-d*.00298)));
        gl_FragColor=vec4(water,1.);
        #include <colorspace_fragment>
      }
    `
  }))
  lake.name='Bernsteinsee';lake.renderOrder=2;scene.add(lake)
  let lastTime=-44,prevFov=0
  function reflect(renderer,player,animals){
    const t=env.time.value
    uniforms.wade.value.set(player.x,player.z,player.y<.14?Math.min(.4,(player.speed||0)*.107):0,3.8)
    let closest=1e6, beast=null
    for(const a of animals){
      if(a.y>.03)continue
      const d=(player.x-a.x)**2+(player.z-a.z)**2
      if(d<closest){closest=d;beast=a}
    }
    if(beast)uniforms.bigFoot.value.set(beast.x,beast.z,.24+beast.speed*.054,7.2)
    else uniforms.bigFoot.value.z=0
    camera.getWorldDirection(look)
    if(camera.position.y<=0||env.quality===0){uniforms.refl.value=0;return}
    const step=env.quality===2?.069:.16
    if(t-lastTime<step&&look.dot(lastLook)>.996&&lastPos.distanceToSquared(camera.position)<.461&&Math.abs(camera.fov-prevFov)<1)return
    if(player.y>18&&closest>130*130&&t-lastTime<.42&&look.dot(lastLook)>.97)return
    lastTime=t;prevFov=camera.fov;lastLook.copy(look);lastPos.copy(camera.position)
    eye.copy(camera.position);eye.y=-eye.y
    look.y*=-1
    mirror.position.copy(eye)
    mirror.up.copy(up.set(0,1,0).applyQuaternion(camera.quaternion));mirror.up.y*=-1
    mirror.lookAt(eye.add(look));mirror.updateMatrixWorld()
    const projection=mirror.projectionMatrix.copy(camera.projectionMatrix), e=projection.elements
    // Overscan by 14 percent to accommodate small camera rotations.
    e[0]*=.86;e[5]*=.86
    project.multiplyMatrices(projection,mirror.matrixWorldInverse)
    plane.setComponents(0,1,0,.032).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14])
    clip.multiplyScalar(2/clip.dot(q))
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w
    mirror.projectionMatrixInverse.copy(projection).invert()
    const oldTarget=renderer.getRenderTarget(),refresh=renderer.shadowMap.autoUpdate
    lake.visible=false
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(target)
    renderer.render(scene,mirror)
    renderer.setRenderTarget(oldTarget)
    renderer.shadowMap.autoUpdate=refresh
    lake.visible=true
    uniforms.refl.value=1
  }
  return {reflect,lake}
}
