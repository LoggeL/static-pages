import * as T from 'three'
import {clamp,smooth,v3} from './math.js'

// All effects read the same linear HDR image and depth buffer. The smaller
// intermediate target keeps the sampling cost independent of the canvas DPR.
const vert=`
 varying vec2 uv0;
 void main(){
   uv0=position.xy*.5+.5;
   gl_Position=vec4(position.xy,0.,1.);
 }
`
const vars=`
varying vec2 uv0;
uniform sampler2D hdr, depthTex, lightTex;
uniform vec2 pixel, invProj, lensCenter;
uniform vec3 sunTint;
uniform float zNear, zFar, quality, solar, daylight, time, vignette, focus, aperture, exposure, grade;
float linearZ(vec2 uv) {
  float depth=texture2D(depthTex,uv).r;
  return zNear*zFar/(zFar-depth*(zFar-zNear));
}
vec3 xyz(vec2 uv) {
  uv=(floor(uv/pixel)+.5)*pixel;
  float z=linearZ(uv);
  return vec3((2.*uv-1.)*invProj, -1.)*z;
}
float dither(vec2 xy){return fract(52.982*fract(dot(xy,vec2(.06711056,.00583715))));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`
const scatter=vars+`
float ambient(vec2 uv,float seed){
  uv=(floor(uv/pixel)+.5)*pixel;
  vec3 p=xyz(uv);
  if(p.z< -118.)return 1.;
  vec3 right=xyz(uv+vec2(pixel.x,0.))-p;
  vec3 left=p-xyz(uv-vec2(pixel.x,0.));
  vec3 top=xyz(uv+vec2(0.,pixel.y))-p;
  vec3 bot=p-xyz(uv-vec2(0.,pixel.y));
  vec3 normal=normalize(cross(abs(right.z)<abs(left.z)?right:left,abs(top.z)<abs(bot.z)?top:bot));
  float radius=clamp(-p.z*.043,.362,2.4);
  float span=clamp(radius/(-p.z*2.*invProj.y),.008,.158);
  float angle=6.283185*seed;
  vec2 dir=vec2(sin(angle),cos(angle));
  mat2 rotate=mat2(-.73737,.675490,-.675490,-.73737);
  float ao=0.;
  float n=quality>1.5?14.:8.;
  for(int i=0;i<14;i++){
    if(float(i)>=n)break;
    float f=(float(i)+seed)/n;
    vec2 sampleUV=uv+dir*vec2(pixel.x/pixel.y,1.)*span*(.048+f*f);
    vec3 dp=xyz(sampleUV)-p;
    float r=length(dp)+.0001;
    float k=max(0.,dot(normal,dp)/r-.094);
    k*=1.-smoothstep(.15,1.24,r/radius);
    ao+=k;
    dir=rotate*dir;
  }
  return 1.-min(.74,ao*(2.61/n))*(1.-smoothstep(52.,118.,-p.z));
}
void main(){
  float seed=dither(gl_FragCoord.xy),ao=ambient(uv0,seed);
  vec2 sunOffset=lensCenter-uv0;
  float shaft=0.;
  float lm=0.;
  if(solar>.02){
    for(int i=0;i<28;i++){
      float r=(float(i)+seed)/28.;
      vec2 uv=uv0+sunOffset*r*.94;
      float dep=linearZ(uv);
      float filt=smoothstep(.0,.11,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
      float air=smoothstep(29.,278.,dep);
      float openSky=smoothstep(513.,1240.,dep);
      shaft+=filt*(.29*air+.71*openSky)*(1.-r*.58);
      lm+=1.-.58*r;
    }
  }
  vec3 rgb=texture2D(hdr,uv0).rgb;
  vec3 glow=max(vec3(.0),rgb-.71)*.4;
  for(int i=0;i<8;i++){
    float angle=float(i)*.7854;
    vec2 dp=pixel*vec2(cos(angle),sin(angle))*(3.46+float(i%2)*4.411);
    vec3 c=texture2D(hdr,uv0+dp).rgb;
    glow+=max(vec3(0.),c-.67)*.091;
  }
  gl_FragColor=vec4(ao,shaft/max(lm,1.),clamp(lum(glow)*.72,.0,1.),clamp(log2(1.+linearZ(uv0))*.115,0.,1.));
}
`

const resolve=vars+`
vec3 optical(vec2 uv,float z){
  vec2 radius=pixel*1.14;
  vec3 color=texture2D(hdr,uv).rgb;
  float blur=aperture*clamp(abs(z-focus)/max(.01,z)-.04,0.,1.);
  if(blur>.5){
    vec3 sum=color;
    float count=1.;
    for(int i=0;i<12;i++){
      float f=float(i)+.51;
      vec2 dir=vec2(cos(2.4*f),sin(2.4*f));
      vec2 p=uv+dir*pixel*blur*sqrt(f/12.);
      float offsetZ=linearZ(p);
      float ok=step(.16,abs(offsetZ-focus)/max(.001,offsetZ));
      vec3 c=texture2D(hdr,p).rgb;
      float bokeh=ok*(1.+lum(c)*.67);
      sum+=c*bokeh;count+=bokeh;
    }
    return sum/count;
  }
  vec2 dx=vec2(radius.x,0.),dy=vec2(0.,radius.y);
  vec3 n=texture2D(hdr,uv+dy).rgb, s=texture2D(hdr,uv-dy).rgb;
  vec3 e=texture2D(hdr,uv+dx).rgb, w=texture2D(hdr,uv-dx).rgb;
  vec3 spread=max(max(n,s),max(e,w))-min(min(n,s),min(e,w));
  vec3 meanColor=(n+s+e+w)*.25;
  float edge=smoothstep(.085,.45,lum(spread));
  float tune=mix(.17,-.16,edge);
  return max(vec3(0.),color+(color-meanColor)*tune);
}
vec3 film(vec3 src){
  // A soft highlight shoulder preserves the hue of foliage against the sun.
  src=max(vec3(.00001),src);
  float y=lum(src);
  vec3 color=mix(vec3(y),src,1.106);
  color=max(vec3(.000001),color);
  color=pow(color,vec3(1.225,1.191,1.137))*1.154;
  color=(color*(2.32*color+.39))/(color*(2.135*color+.723)+.199);
  color+=vec3(.002,.003,.0056);
  color=mix(color,vec3(lum(color)),.043);
  return color;
}
void main(){
  vec2 uv=uv0;
  vec2 v=uv-.5;
  float z=linearZ(uv);
  vec3 color=optical(uv,z);
  float ao=1., bloom=0.,shaft=0.;
  if(quality>.5){
    float logZ=clamp(log2(1.+z)*.115,0.,1.);
    float weight=0.,sum=0.;
    vec2 a=vec2(pixel.x,pixel.y);
    for(int i=0;i<9;i++){
      vec2 offset=vec2(float(i%3)-1.,float(i/3)-1.);
      vec4 f=texture2D(lightTex,uv+a*offset*1.97);
      float factor=.05+.95*(1.-smoothstep(.0,.052,abs(logZ-f.w)));
      sum+=f.r*factor;weight+=factor;
      shaft+=f.g/9.;
      bloom+=f.b/9.;
    }
    ao=sum/weight;
  }
  color*=mix(.96,1.,ao)*ao;
  vec2 distFromSun=uv-lensCenter;
  distFromSun.x*=pixel.y/pixel.x;
  float s=length(distFromSun);
  float halo=solar*exp(-s*3.1);
  color+=sunTint*(.121*bloom+.144*shaft*shaft*halo);
  color+=bloom*color*.127;
  color*=mix(vec3(.94,1.,1.03),vec3(1.),daylight);
  float edge=clamp(1.088-vignette*dot(v,v),.52,1.);
  color*=edge*exposure;
  // As the predator closes in, cold shadows deepen towards the edges.
  if(grade>.001){
    float tunnel=smoothstep(.011,.42,dot(v,v));
    vec3 cold=mix(color,vec3(lum(color)),.24);
    cold*=mix(vec3(.71,.91,.985),vec3(1.,.959,.913),smoothstep(.067,1.4,lum(cold)));
    color=mix(color,cold*(1.-tunnel*.57),grade);
  }
  color=film(color);
  float grain=(dither(gl_FragCoord.xy)-.5)*.009;
  color+=grain*sqrt(color);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
`

export function createLens(renderer,camera,env){
  const half=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  const msaa=half&&renderer.capabilities.maxSamples>=4
  const depthTex=new T.DepthTexture(2,2,T.UnsignedIntType)
  const frame=new T.WebGLRenderTarget(2,2,{depthTexture:depthTex,type:half?T.HalfFloatType:T.UnsignedByteType,samples:msaa&&env.quality>=2?4:0})
  const light=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const quadGeo=new T.BufferGeometry()
  quadGeo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const cam=new T.Camera(),post=new T.Scene(),v=v3(),wh=new T.Vector2()
  const u={hdr:frame.texture,depthTex,lightTex:light.texture,pixel:new T.Vector2(),invProj:new T.Vector2(),lensCenter:new T.Vector2(),
    sunTint:v3(1,.84,.59),solar:0,zNear:camera.near,zFar:camera.far,daylight:1,quality:2,time:0,vignette:1.04,focus:15,aperture:0,exposure:.86,grade:0}
  const uni=Object.fromEntries(Object.entries(u).map(([k,value])=>[k,{value}]))
  function pass(code){
    return new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms:uni,vertexShader:vert,fragmentShader:code})
  }
  const scatterMat=pass(scatter),resolveMat=pass(resolve), quad=new T.Mesh(quadGeo,resolveMat)
  quad.frustumCulled=false;post.add(quad)
  return function render(scene,{focus=15,aperture=0,exposure=.794,vignette=1.13,sun=true,grade=0}={}){
    const q=env.quality
    renderer.getDrawingBufferSize(wh)
    const w=wh.x,h=wh.y
    const samples=msaa&&q>=2?4:0
    if(frame.samples!==samples){frame.samples=samples;frame.dispose()}
    frame.setSize(w,h)
    light.setSize((w/(q===2?2:3))|0||1,(h/(q===2?2:3))|0||1)
    uni.pixel.value.set(1/w,1/h)
    uni.invProj.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
    uni.zNear.value=camera.near;uni.zFar.value=camera.far
    uni.exposure.value=exposure;uni.quality.value=q;uni.time.value=env.time.value
    uni.aperture.value=q?aperture*h/1024:0;uni.focus.value=focus;uni.vignette.value=vignette
    uni.daylight.value=env.daylight.value
    v.copy(env.sunDir).transformDirection(camera.matrixWorldInverse)
    uni.grade.value=grade
    const strength=sun?smooth(.57,.94,-v.z)*env.daylight.value:0
    v.copy(env.sunDir).multiplyScalar(100).add(camera.position).project(camera)
    uni.lensCenter.value.set(.5+.5*v.x,.5+.5*v.y)
    uni.solar.value=strength
    renderer.setRenderTarget(frame);renderer.render(scene,camera)
    if(q>0){
      quad.material=scatterMat
      renderer.setRenderTarget(light);renderer.render(post,cam)
    }
    quad.material=resolveMat
    renderer.setRenderTarget(null);renderer.render(post,cam)
  }
}
