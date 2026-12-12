import * as T from "three"
import {TAU,rand,noise,clamp,v3} from "./math.js"

function makeTexture(width,height){
  const c=document.createElement("canvas")
  c.width=width;c.height=height
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return [tex,c.getContext("2d")]
}

function glyph(ctx,x,y,r){
  ctx.beginPath();ctx.moveTo(x,y-r)
  ctx.lineTo(x+r*.51,y+.14*r);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.51,y+.14*r);ctx.closePath()
}

export function makeDisplay(){
  const [texture,c]=makeTexture(508,320)
  let last=-1
  function redraw(count,level,hunt,progress,capacity=5){
    const loading=progress>0,index=Math.round(36*progress)
    const key=count+8*level+48*hunt+96*loading+192*index+7300*capacity
    if(key===last)return
    last=key
    const warn=!loading&&count===0
    const light=warn?"#ff7352":hunt?"#ffca64":"#73fff1"
    const bg=c.createLinearGradient(0,0,490,300)
    bg.addColorStop(0,hunt?"#2d210f":"#0b2f36")
    bg.addColorStop(1,"#040e12")
    c.fillStyle=bg;c.fillRect(0,0,508,320)
    c.fillStyle="#7480863d"
    for(let i=14;i<508;i+=28)for(let j=12;j<320;j+=28)c.fillRect(i,j,2,2)
    c.fillStyle=light
    c.font='900 65px "Barlow Condensed",Arial,sans-serif'
    c.textAlign="left"
    c.fillText(loading?"LÄDT":hunt?"JAGD":"STASIS",32,76,275)
    c.font='bold 54px "Barlow Condensed",Arial,sans-serif'
    c.textAlign="right"
    c.fillText("0"+level,463,72)
    c.fillRect(31,96,450,4)
    c.font='900 195px "Barlow Condensed",Arial,sans-serif'
    c.textAlign="center";c.fillStyle=warn?light:"#fff6dc"
    c.fillText(String(count),104,275,138)
    for(let i=0;i<capacity;i++){
      const x=213+i*59,enabled=i<count
      glyph(c,x,186,41)
      c.lineWidth=6;c.strokeStyle=enabled?light:"#425054";c.stroke()
      if(enabled){c.fillStyle=light;c.fill()}
      else if(loading){
        const fill=clamp(count+progress*(capacity-count)-i)
        c.save();c.clip();c.fillStyle=light
        c.fillRect(x-23,227,46,-82*fill);c.restore()
      }
    }
    c.fillStyle="#34403f";c.fillRect(193,261,283,15)
    c.fillStyle=light;c.fillRect(193,261,283*(loading?progress:count/capacity),15)
    for(let j=1;j<320;j+=4){
      c.fillStyle="#00131814";c.fillRect(0,j,508,1)
    }
    texture.needsUpdate=true
  }
  redraw(5,1,true,0)
  return {texture,redraw}
}

function marking(){
  const [tex,c]=makeTexture(1024,282)
  c.fillStyle="#101e21";c.fillRect(0,0,1024,282)
  c.strokeStyle="#626046";c.lineWidth=3
  for(let i=0;i<24;i++){
    c.beginPath()
    for(let j=-1;j<35;j++){
      const t=j/5
      c.lineTo(j*32,-195+i*25+59*Math.sin(t+i*.06)+12*Math.cos(t*2.7+i*.22))
    }
    c.stroke()
  }
  c.save();c.translate(132,151);c.scale(1.16,1.16)
  c.fillStyle="#f1bc64"
  c.fill(new Path2D("M0 82 C-37 82 -24 30 -67 -5 Q-83 -25 -85 -54 Q-67 -51 -24 -17 Q-15 -15 -17 -37 Q-18 -80 0 -100 Q18 -80 17 -37 Q15 -15 24 -17 Q67 -51 85 -54 Q83 -25 67 -5 C24 30 37 82 0 82 Z"))
  c.restore()
  c.fillStyle="#f3d9a1";c.font='900 216px "Barlow Condensed",Arial,sans-serif'
  c.fillText("URSPUR",289,211,691)
  c.fillStyle="#d4994d";c.fillRect(253,39,7,210)
  return tex
}

function grainMap(){
  const [tex,c]=makeTexture(512,512)
  const d=c.createImageData(512,512),random=rand(159371)
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const u=x/512,v=y/512
    const warp=noise(u*5.4,v*4.3)+.32*noise(u*8.6,v*17.4)
    const whorl=1.5*Math.sqrt((u-.39)**2*6.7+(v-.51)**2)
    const rings=v*31+1.24*warp+.09*noise(u*18,v*240)+.9*Math.sin(whorl*18)*Math.max(0,.71-whorl)
    const wave=Math.pow(.5+.5*Math.cos(rings*TAU),2.96)
    const fibre=noise(12*u,407*v+.4*warp)
    const stain=noise(3*u,6*v)
    const p=(x+512*y)*4
    d.data[p]=255*clamp(.65+.084*warp+.14*stain-.31*wave+fibre*.115+.04*random())
    d.data[p+1]=255*clamp(.5+.25*fibre+.12*warp)
    d.data[p+2]=255*wave
    d.data[p+3]=255
  }
  c.putImageData(d,0,0)
  tex.colorSpace=T.NoColorSpace
  tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping
  return tex
}

function patina(){
  const [tex,c]=makeTexture(512,512)
  const rng=rand(82655)
  const image=c.createImageData(512,512)
  for(let i=0;i<image.data.length;i+=4){
    image.data[i]=Math.round(255*rng())
    image.data[i+1]=Math.round(255*rng())
    image.data[i+2]=0
    image.data[i+3]=255
  }
  c.putImageData(image,0,0)
  for(let i=0;i<113;i++){
    c.save()
    c.translate(rng()*512,rng()*512)
    c.rotate(rng()*TAU)
    for(let j=0;j<4;j++){
      c.lineWidth=.42+rng()*1.25;c.strokeStyle="rgba(140,90,255,"+(.2+rng()*.78)+")"
      c.beginPath();c.moveTo(rng()*8,rng()*9)
      c.lineTo(6+rng()*47,rng()*9);c.stroke()
    }
    c.restore()
  }
  tex.colorSpace=T.NoColorSpace
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  return tex
}

export const gearMaps=()=>({brand:marking(),wear:patina(),timber:grainMap()})

export function gearMaterial(display,maps){
  return new T.ShaderMaterial({
    uniforms:{
      hunt:{value:0},sunlight:{value:v3(-.5,.5,-.6).normalize()},day:{value:1},power:{value:0},viewMix:{value:0},
      flash:{value:0},elapsed:{value:0},energy:{value:1},corePos:{value:v3()},tipPos:{value:v3()},rank:{value:1},unit:{value:1},
      display:{value:display.texture},brand:{value:maps.brand},wear:{value:maps.wear},timber:{value:maps.timber},
      sunMap:{value:null},eyeMap:{value:null},sunClip:{value:new T.Matrix4()},
      eyeClip:{value:new T.Matrix4()},eyeUnproject:{value:new T.Matrix4()},
      direct:{value:false},contact:{value:false}
    },
    vertexShader:`
      attribute vec4 surface;
      varying vec4 vCoat;
      varying vec3 vLocal, vNormal, vPoint, vAxis;
      varying vec2 vUV;
      void main(){
        vCoat=surface;
        vLocal=position;
        vAxis=normal;
        vNormal=normalMatrix*normal;
        vUV=uv;
        vPoint=(modelViewMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*vec4(vPoint,1.);
      }
    `,
    fragmentShader:`
      uniform vec3 sunlight,corePos,tipPos;
      uniform float hunt,day,power,flash,elapsed,energy,rank,unit,viewMix;
      uniform sampler2D wear,display,brand,sunMap,eyeMap,timber;
      uniform mat4 sunClip,eyeClip,eyeUnproject;
      uniform bool direct,contact;
      varying vec4 vCoat;
      varying vec3 vLocal, vNormal, vPoint, vAxis;
      varying vec2 vUV;
      const float pi=3.14159265;
      float sat(float x){return clamp(x,0.,1.);}
      float square(float x){return x*x;}

      // The projection fits just the arm. A small, stable filter softens its shadow.
      float visibility(vec3 n){
        if(!direct)return 1.;
        vec3 q=(sunClip*vec4(vPoint+.112*n,1.)).xyz*.5+.5;
        if(max(abs(q.x-.5),abs(q.y-.5))>.498)return 1.;
        float light=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          float d=texture2D(sunMap,q.xy+vec2(float(i),float(j))*.00093).r;
          light+=smoothstep(-.0009,.0006,d-q.z+.00055);
        }
        return light/9.;
      }

      // Screen-space local visibility from depth samples at a cm scale.
      float ambient(vec3 n, float jitter) {
        if(!contact)return 1.;
        vec4 c=eyeClip*vec4(vPoint,1.);
        vec2 st=c.xy/c.w*.5+.5;
        if(max(abs(st.x-.5),abs(st.y-.5))>.495)return 1.;
        vec2 scale=.5*vec2(eyeClip[0][0],eyeClip[1][1])/c.w;
        float occ=0.;
        vec2 dir=vec2(cos(jitter),sin(jitter));
        for(int i=0;i<14;i++){
          float f=(float(i)+.5)/14.;
          vec2 uv=st+dir*scale*(.101+2.42*f*f);
          float d=texture2D(eyeMap,uv).r;
          vec4 p=eyeUnproject*vec4(uv*2.-1.,d*2.-1.,1.);
          vec3 delta=p.xyz/p.w-vPoint;
          float d2=dot(delta,delta);
          float facing=max(0.,dot(n,delta)-.025)*inversesqrt(d2+.0001);
          occ+=facing*max(0.,1.-d2*.104);
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        return clamp(1.-occ*.131,.32,1.);
      }

      // Coating relief in view space, independent of how each part was modelled.
      vec3 bump(vec3 n,float h){
        vec3 a=dFdx(vPoint),b=dFdy(vPoint);
        vec3 r=cross(b,n),s=cross(n,a);
        float det=dot(a,r);
        vec3 delta=(dFdx(h)*r+dFdy(h)*s)*sign(det);
        return normalize(n-clamp(delta/max(abs(det),.00001),-.33,.33));
      }

      vec3 directBRDF(vec3 n,vec3 v,vec3 l,vec3 f0,float rough){
        vec3 h=normalize(l+v);
        float nh=sat(dot(n,h)),nv=max(.04,dot(n,v)),nl=sat(dot(n,l)),vh=sat(dot(v,h));
        float a2=square(square(rough));
        float d=a2/(pi*square(nh*nh*(a2-1.)+1.));
        float k=square(rough+1.)*.125;
        float g=.25/(mix(nv,1.,k)*mix(nl,1.,k));
        return mix(f0,vec3(1.),pow(1.-vh,5.))*d*g;
      }

      // Approximate the reflection of bright sky, earth and tree line. Rough
      // material broadens the horizon and reduces the sun's secondary halo.
      vec3 environment(vec3 r,float rough){
        float trees=sin(13.*r.x+23.*r.z)+.41*sin(41.*r.z+27.*r.x);
        float altitude=r.y-.084*trees-.035;
        float k=rough*rough*.6+.028;
        float windowLight=smoothstep(-k,k,altitude);
        vec3 haze=vec3(1.05,1.14,1.16);
        vec3 sky=mix(haze,vec3(.41,.675,1.),smoothstep(.05,.89,altitude));
        vec3 ground=mix(vec3(.156,.121,.072),vec3(.057,.088,.05),smoothstep(-.76,.04,r.y));
        vec3 env=mix(ground,sky,windowLight);
        env+=vec3(1.8,1.38,.86)*pow(sat(dot(r,sunlight)),7.)*(1.-rough);
        return mix(vec3(.038,.081,.157),env,day);
      }

      void main(){
        vec3 normal=normalize(vNormal),v=normalize(-vPoint),sc=abs(normalize(vAxis));
        vec2 st=(sc.x>sc.y&&sc.x>sc.z)?vLocal.zy:((sc.y>sc.z)?vLocal.xz:vLocal.xy);
        vec3 grain=texture2D(wear,st*.059).rgb;
        vec3 weights=sc*sc*sc*sc;
        weights/=max(dot(weights,vec3(1.)),.001);
        vec3 tex=vLocal*.021+.284;
        vec3 frost=texture2D(wear,tex.zy).rgb*weights.x
          +texture2D(wear,tex.xz).rgb*weights.y+texture2D(wear,tex.xy).rgb*weights.z;
        vec3 patina=texture2D(wear,st*.0037).rgb;
        float grime=patina.r*.34+frost.g*.44+grain.r*.22;
        float edge=sat((1.-max(sc.x,max(sc.y,sc.z)))*4.5);
        float kind=vCoat.w;
        vec3 base=vCoat.rgb;
        float rough=.35,metal=0.,height=.0012*grain.g;
        float abrasion=smoothstep(.15,.55,grain.b)*.7+smoothstep(.62,.85,grime)*edge;
        float scratch=sat(abrasion+.18*smoothstep(.23,.77,frost.b));
        float matte=sat(1.-abs(kind-3.));
        if(kind<1.5||abs(kind-7.)<.1) {
          if(kind>6.)base=texture2D(brand,vUV).rgb;
          base=mix(base,vec3(.185,.174,.137),scratch*.88);
          rough=.355+.139*grime-.167*scratch;
          metal=.79*scratch;
          height=.00144*grain.r+.0026*frost.g-.009*scratch;
        }else if(kind<2.5) {
          metal=.77;
          rough=.29+frost.g*.125;
          height=.0015*grain.r+.002*scratch;
        }else if(kind<3.5) {
          vec2 threads=vec2(st.x*30.+st.y*24.,st.x*28.-st.y*25.);
          vec2 aa=1.-smoothstep(vec2(1.8),vec2(3.2),fwidth(threads));
          float twill=sin(threads.x)*sin(threads.y)*aa.x*aa.y;
          base*=.98+.166*twill;
          rough=.86;
          height=.012*grain.r+.012*frost.g+.006*twill;
        }else if(kind<4.5) {
          rough=.624+.115*grime;
          height=.0048*grain.g+.0045*frost.r;
        }else if(abs(kind-9.)<.1) {
          vec2 tc=vec2(vLocal.z*.018,vLocal.y*.054+vLocal.x*.013+.03*vLocal.z*.08);
          vec3 grainWood=texture2D(timber,tc).rgb;
          float satin=smoothstep(.9,2.1,rank);
          base*=.243+1.36*grainWood.r;
          base=mix(base,base*vec3(.733,.731,.686),satin);
          base+=vec3(.177,.093,.03)*scratch*.51;
          rough=.43+.074*grainWood.g-.123*satin;
          height=(.004*grainWood.r-.0043*grainWood.b+.0014*grain.r-.012*scratch)*unit;
        }else if(abs(kind-10.)<.1) {
          float carbon=step(2.5,rank);
          vec2 tc=mat2(.707,.707,-.707,.707)*st*2.35;
          float block=mod(floor(tc.x)+floor(tc.y),2.);
          float strand=square(cos((block>.5?tc.x:tc.y)*pi*2.));
          float aa=1.-smoothstep(.42,.86,max(fwidth(tc.x),fwidth(tc.y)));
          float twill=(.59-.734*block+.41*strand)*aa;
          vec3 composite=vec3(.029,.049,.063)*(.867+twill);
          base=mix(base,composite,carbon);
          metal=.388+.23*carbon;
          rough=mix(.48+.076*grime,.274+.18*twill,carbon);
          height=unit*(.0017*grain.g-.006*scratch+carbon*.006*twill);
        }else if(kind>10.5&&kind<13.5) {
          float gilded=step(3.5,rank);
          base=mix(base,vec3(.994,.524,.114),gilded);
          base*=.89+.234*frost.g;
          metal=.732+.135*gilded;
          rough=.383+.057*grime-.125*gilded;
          height=unit*(.0016*grain.g-.009*scratch);
        }else if(abs(kind-14.)<.1) {
          float creases=frost.g*.44+grain.r*.37+patina.r*.19;
          rough=.55+.19*creases;
          base*=.45+1.26*creases;
          height=unit*(.019*creases+.005*grain.r-.011*scratch);
        }else if(kind>19.5) {
          float unlocked=step(kind-19.25,rank);
          base=mix(vec3(.077,.099,.103),base,unlocked);
          metal=.7;rough=.292;
        }
        base*=.789+.353*grime+.141*(grain.g-.4);
        vec3 n=bump(normal,(kind<8.5?unit:1.)*height);
        vec3 r=reflect(-v,n);
        float nl=sat(dot(n,sunlight)),nv=sat(dot(n,v)),fresnel=pow(1.-nv,5.);
        float ao=ambient(normal,1.51*grain.r+.67*frost.g);
        float shadow=visibility(normal);
        float cover=mix(.69,1.,smoothstep(-6.8,-1.7,vLocal.y+3.*smoothstep(10.,17.,vLocal.z)));
        ao*=cover;
        vec3 sunColor=mix(vec3(1.31,.805,.493),vec3(1.12,1.018,.851),day*.77);
        vec3 hemi=mix(vec3(.271,.224,.151),vec3(.57,.715,.89),smoothstep(-.68,.94,n.y));
        vec3 sky=mix(vec3(.081,.121,.207)*(.82+.42*n.y),hemi,day);
        vec3 f0=mix(vec3(.038),max(base,vec3(.078)),metal);
        vec3 diffuse=base*(1.-metal*.82)*(1.-f0*.74);
        vec3 sun=day*shadow*nl*sunColor*(diffuse*1.25+3.75*directBRDF(n,v,sunlight,f0,rough));
        vec3 env=environment(r,rough)*(f0+fresnel*(max(vec3(1.-rough),f0)-f0));
        vec3 lit=(diffuse*sky+env*(1.025-.54*rough))*ao+sun*mix(.65,1.,ao);
        lit+=matte*vec3(.09,.097,.109)*pow(1.-nv,2.)*ao*(.19+day);

        // A real point source in the centre of the field colours nearby metal.
        vec3 pulseTint=mix(vec3(.039,.91,1.),vec3(1.,.51,.072),hunt);
        vec3 toward=(corePos-vPoint)/unit,other=(tipPos-vPoint)/unit;
        if(dot(other,other)<dot(toward,toward))toward=other;
        float flux=(.67+power*1.41+flash*5.)/(1.+.28*dot(toward,toward));
        vec3 l=normalize(toward);
        lit+=pulseTint*flux*(.015+.65*max(dot(l,n),0.)*(base+.118)+.34*pow(sat(dot(r,l)),9.))*ao;
        if(abs(kind-5.)<.2) {
          lit=mix(base,vec3(1.,.51,.072),hunt*step(.59,base.b))*(1.24+1.9*power+flash+sin(elapsed*3.)*.075)*(.39+.61*smoothstep(.0,.3,energy));
          lit+=vec3(.36)*power*power;
        }else if(abs(kind-6.)<.2) {
          vec3 lcd=texture2D(display,vUV).rgb;
          float smudge=grime*.36+smoothstep(.3,.8,grain.b);
          vec3 glass=environment(r,.135)*(.019+.064*fresnel+.014*smudge);
          glass+=sunColor*shadow*day*pow(sat(dot(r,sunlight)),63.)*.18;
          lit=lcd*(1.28+.325*day)+glass*ao+.018*pow(grain.g,7.);
        }else if(abs(kind-8.)<.1) {
          float pulse=.5+.5*cos(elapsed*3.1-vUV.y*5.2);
          float facets=pow(sat(dot(normal,normalize(vec3(-.34,.66,.54)))),5.);
          float veins=pow(.5+.5*sin(vUV.x*32.+vUV.y*13.+2.*sin(vUV.y*8.+elapsed*1.4)),9.);
          float intensity=.28+.38*nv+.31*facets+.22*pulse+.53*veins;
          float edgeLit=pow(1.-abs(nv),2.);
          vec3 crystal=mix(vec3(.0,.046,.16),vec3(.23,.015,.0),hunt);
          lit=crystal+pulseTint*intensity*vec3(1.,.82,.76)+vec3(.37*facets+.28*veins+.13*edgeLit);
          lit*=.338+.662*smoothstep(0.,.2,energy);
          lit+=vec3(flash*.73+power*power*.18);
        }else if(abs(kind-12.)<.1&&rank>1.5){
          float sweep=pow(.5+.5*sin(vLocal.z*.196+elapsed*2.81),8.);
          lit=pulseTint*(.73+.473*sweep+.45*flash)+.12*sweep;
        }else if(kind>19.5){
          float unlocked=step(kind-19.25,rank);
          lit+=unlocked*vec3(.74,.363,.081)*(.49+.17*sin(elapsed*1.9-kind));
        }
        // Match the flare and black point of the background lens, particularly
        // with early low sunlight shining straight into the player's view.
        float backlight=day*pow(sat(-sunlight.z),6.);
        lit=lit*(1.042+.09*day)+vec3(.0019,.0026,.0041)
          +vec3(.019,.015,.008)*backlight*(.74+.26*sky.y);
        // Soft highlight shoulder in linear space before the display transfer.
        vec3 excess=max(lit-.59,vec3(0.));
        lit=min(lit,vec3(.59))+.41*(1.-exp(-excess/.41));
        gl_FragColor=vec4(lit,1.-viewMix);
        #include <colorspace_fragment>
      }
    `
  })
}

// Depth passes are independent of the world's near plane, lighting and fog.
export function closeUpShadows(scene,body,effects,u){
  const light=new T.OrthographicCamera(-43,43,43,-43,.5,143)
  const eye=new T.PerspectiveCamera(55,16/9,2,160)
  eye.setViewOffset(16/9,1,.66,.348,1.21,.72)
  u.eyeClip.value.copy(eye.projectionMatrix)
  u.eyeUnproject.value.copy(eye.projectionMatrixInverse)
  const centre=v3(),depth=new T.ShaderMaterial({
    colorWrite:false,
    vertexShader:`
      void main(){
        vec3 p=(modelViewMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:"void main(){gl_FragColor=vec4(0.);}"
  })
  function target(w,h){
    const t=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h)})
    t.texture.generateMipmaps=false
    return t
  }
  const shade=target(1024,1024),contacts=target(848,512)
  function draw(renderer,quality){
    u.direct.value=quality>=1&&u.day.value>.05
    u.contact.value=quality>=2&&u.viewMix.value===0
    if(!u.direct.value&&!u.contact.value)return
    const saved=renderer.getRenderTarget()
    const cube=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
    scene.overrideMaterial=depth
    effects.visible=false
    try{
      if(u.direct.value){
        centre.set(0,-1.5,38).applyMatrix4(body.matrix)
        light.position.copy(u.sunlight.value).multiplyScalar(69).add(centre)
        light.lookAt(centre);light.updateMatrixWorld()
        u.sunClip.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
        renderer.setRenderTarget(shade)
        renderer.clearDepth()
        renderer.render(scene,light)
        u.sunMap.value=shade.depthTexture
      }
      if(u.contact.value){
        renderer.setRenderTarget(contacts)
        renderer.clearDepth()
        renderer.render(scene,eye)
        u.eyeMap.value=contacts.depthTexture
      }
    }finally{
      renderer.setRenderTarget(saved,cube,mip)
      scene.overrideMaterial=null
      effects.visible=true
    }
  }
  // During the handoff to the zoom overlay only the nearest surfaces should
  // blend with the world. The depth pass keeps internal details occluded.
  function mask(renderer,camera){
    scene.overrideMaterial=depth
    effects.visible=false
    try{renderer.render(scene,camera)}
    finally{scene.overrideMaterial=null;effects.visible=true}
  }
  return {draw,mask,dispose(){depth.dispose();shade.dispose();contacts.dispose()}}
}
