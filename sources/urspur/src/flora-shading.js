import * as T from "three"
import {clamp, rand, mix} from "./math.js"

// Four seamless noise fields share one texture. The first is stratified rock,
// the second a rough weathering mask, the third fine grain, the fourth bark.
function surfaceAtlas(){
  const N=512,R=rand(4532339),data=new Uint8Array(N*N*4)
  const band=new Float32Array(N*N)
  function octave(nx,ny,out,weight){
    const sample=Float32Array.from({length:nx*ny},()=>R()-.5)
    for(let j=0,k=0;j<N;j++){
      const y=j*ny/N,iy=y|0,q=y-iy,dy=q*q*(3-2*q)
      const row=iy*nx,next=((iy+1)%ny)*nx
      for(let i=0;i<N;i++,k++){
        const x=i*nx/N,ix=x|0,z=x-ix,dx=z*z*(3-2*z),ix1=(ix+1)%nx
        const a=mix(sample[row+ix],sample[row+ix1],dx),b=mix(sample[next+ix],sample[next+ix1],dx)
        out[k]+=mix(a,b,dy)*weight
      }
    }
  }
  function store(c){
    for(let k=0;k<band.length;k++)data[k*4+c]=clamp(.5+band[k])*255
    band.fill(0)
  }
  for(const [x,y,a] of [[5,9,.5],[12,37,.28],[29,86,.215],[54,144,.139],[157,211,.13],[311,439,.083]])octave(x,y,band,a)
  store(0)
  for(const [x,a] of [[3,.538],[7,.338],[15,.27],[29,.21],[60,.179],[93,.129],[176,.11],[391,.086]])octave(x,x,band,a)
  store(1)
  for(const [x,a] of [[24,.363],[49,.308],[111,.296],[242,.227],[411,.193]])octave(x,x,band,a)
  for(let i=0;i<band.length;i++)band[i]+=(R()-.5)*.177
  store(2)
  for(const [x,y,a] of [[24,3,.42],[91,8,.411],[238,17,.272],[378,95,.181]])octave(x,y,band,a)
  store(3)
  const texture=new T.DataTexture(data,N,N)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true;texture.needsUpdate=true
  texture.name='Urspur · Maserung'
  return texture
}

// The six footprints stand for the player, the lingering bend behind them
// and vegetation displaced by the four closest dinosaurs. Using the
// same transform for colour and shadow keeps stems attached to their shade.
const motionHeader=`
  uniform float floraTime;
  uniform vec2 floraWind;
  uniform vec4 floraFoot[6];
  attribute vec2 leafMotion;
`
const wing=`
  #include <begin_vertex>
  #ifdef USE_INSTANCING
    vec2 worldRoot=instanceMatrix[3].xz;
    vec2 atLeaf = (instanceMatrix * vec4(position,1.)).xz;
    float ph=dot(atLeaf,vec2(.51,.28)) + 1.74*floraTime;
    float wind = .55*sin(ph) + .21*sin(1.727*ph+atLeaf.y*.92) + .19*sin(.386*ph+atLeaf.x*.46);
    vec2 gust=(floraWind*(.208+.974*wind)+vec2(-floraWind.y,floraWind.x)*.226*cos(ph*1.14))*leafMotion.x;
    vec2 toEye=worldRoot-floraFoot[0].xy;
    float bend=0.;
    if (leafMotion.x>.001 && position.y<2.71 && dot(toEye,toEye)<2800.) {
      vec2 offset=vec2(0.);
      for(int i=0;i<6;i++) {
        vec2 delta=mix(worldRoot,atLeaf,.22)-floraFoot[i].xy;
        float d2=dot(delta,delta);
        float contact=(1.-smoothstep(.067,1.,d2*floraFoot[i].z))*floraFoot[i].w;
        offset+=delta*contact*inversesqrt(d2+.025);
        bend=max(bend,contact);
      }
      float compliance=smoothstep(.0,.115,leafMotion.x);
      gust+=offset*compliance;
      transformed.y*=1.-bend*compliance*.74;
    }
    vec2 windX=instanceMatrix[0].xz,windZ=instanceMatrix[2].xz;
    vec2 baseFlex=sin(worldRoot*.249+worldRoot.yx*1.764);
    transformed.xz += vec2(dot(gust,windX),dot(gust,windZ)) / max(.06,length(windX));
    // Lean from the root, while varying crown width and profile by height.
    float growth=max(0.,position.y-1.6);
    transformed.xz += baseFlex*growth*.052 + baseFlex*growth*growth*.00067;
    transformed.xz *= 1.+leafMotion.y*.092*sin(position.y*1.93+worldRoot.x+worldRoot.y);
    transformed.y += leafMotion.y*.076*length(position.xz)*sin(worldRoot.x*.55+position.z+position.x*1.36);
  #endif
`

const relief=`
  #include <normal_fragment_maps>
  vec3 plantDx=dFdx(-vViewPosition), plantDy=dFdy(-vViewPosition);
  vec3 partialX=cross(plantDy,normal), partialY=cross(normal,plantDx);
  float plantDet=dot(plantDx,partialX);
  vec3 gr=(dFdx(plantRelief)*partialX+dFdy(plantRelief)*partialY) / max(.0000001,abs(plantDet));
  normal=normalize(normal-clamp(gr,vec3(-.69),vec3(.69))*sign(plantDet));
`

const rock=`
  vec3 rockWeight=pow(abs(vPlantNormal),vec3(3.21));
  rockWeight/=max(.001,dot(rockWeight,vec3(1.)));
  vec3 rp=vPlantP*vec3(.29,.215,.29);
  rp.y+=rp.x*.19+rp.z*.036;
  vec4 coarse=texture2D(plantNoise,rp.zy)*rockWeight.x+
     texture2D(plantNoise,rp.xz)*rockWeight.y+texture2D(plantNoise,rp.xy)*rockWeight.z;
  vec4 mottled=texture2D(plantNoise,(rp.xy+rp.z*vec2(.62,-.812))*2.243+coarse.g*.039);
  vec4 grains=texture2D(plantNoise,(rp.xz+rp.y*vec2(-.73,.649))*4.141);
  vec3 coat=diffuseColor.rgb;
  float strain=coarse.r+(mottled.r-.5)*.29;
  float fracture=1.-smoothstep(.004,.023,abs(strain-.423));
  float quartz=1.-smoothstep(.006,.032,abs(strain-.721));
  float layers=.86+coarse.r*.38+(mottled.r-.5)*.32+(grains.b-.5)*.435;
  coat*=layers*mix(vec3(.66,.65,.63),vec3(1.29,1.31,1.34),coarse.g);
  coat*=1.-.33*fracture;
  coat+=quartz*vec3(.056,.05,.037)*(.16+grains.g);
  float marbling=(mottled.g-.5)*.493+(grains.b-.5)*.56;
  float dampStone=(1.-smoothstep(.01,.56,vPlantP.y+coarse.r*.178));
  float plantMoss=smoothstep(.57,.823,vPlantNormal.y*.51+marbling+coarse.g*.51);
  float rust=smoothstep(.59,.83,grains.g+marbling*.42);
  vec3 organic=mix(vec3(.022,.056,.021),vec3(.223,.279,.055),clamp(mottled.b+marbling*.57,0.,1.));
  coat=mix(coat,organic,plantMoss*.827);
  coat=mix(coat,vec3(.384,.421,.261)*(.6+grains.b),.42*rust);
  diffuseColor.rgb=coat*(1.-dampStone*.39);
  float plantRelief=coarse.r*.027+coarse.g*.021+coarse.b*.01+mottled.r*.008
      +mottled.b*.0024+grains.b*.0025-.0049*fracture+plantMoss*.009;
`

const plant=`
  // Alpha coverage becomes sparser at distance, but the colour should not
  // darken along mipmapped edges of the individual leaves.
  diffuseColor.rgb*=mix(1.,1./max(.37,diffuseColor.a),throughLeaf*.89);
  vec2 rootUV=vec2(vPlantP.x+vPlantP.z*.39,vPlantP.y);
  vec4 detail=texture2D(plantNoise,rootUV*.495+vPlantP.z*.026);
  vec4 spot=texture2D(plantNoise,vPlantP.zy*.339-vPlantP.x*vec2(.364,.081));
  vec4 bark=texture2D(plantNoise,vec2(rootUV.x*.554+detail.r*.021,vPlantP.y*.326));
  float crack=1.-smoothstep(.197,.366,bark.a);
  float patina=smoothstep(.624,.843,spot.g+detail.b*.36+detail.g*.11-.17);
  float bright=1.+(bark.a-.5)*.649+(spot.a-.5)*.59+(detail.b-.5)*.559-.28*crack;
  vec3 outer=mix(diffuseColor.rgb*bright,vec3(.164,.193,.068)*(.25+detail.g),patina*.768);
  float bud=.915+.16*spot.r+.32*(detail.g-.5)+.19*(spot.b-.5);
  diffuseColor.rgb=mix(outer,diffuseColor.rgb*bud,throughLeaf);
  float plantRelief=mix((bark.a*.017+spot.a*.012+.007*detail.b-.006*crack),detail.b*.00075,throughLeaf);
`

const meadow=`
  diffuseColor.rgb*=mix(1.,1./max(.359,diffuseColor.a),.888);
  vec4 dye=texture2D(plantNoise,vPlantP.xz*.122+vPlantP.y*.066);
  float speckle=(dye.b-.51)*.339;
  diffuseColor.rgb*=1.+speckle+vec3(.43,.279,.127)*(dye.g-.5);
`

// A wrapped diffuse response and warm forward scattering at grazing angles.
// Inject at the direct-light stage so shadows also attenuate transmission.
const lighting=T.ShaderChunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',`
    float facing=dot(geometryNormal,directLight.direction);
    float dotNL=mix(max(0.,facing),max(.0,(facing+.266)*.789),throughLeaf);
    float edge=pow(max(0.,dot(geometryViewDir,-directLight.direction)),6.);
    float back=max(0.,-facing);
    float lit=throughLeaf*(.166*back+edge*(.133+.155*back));
    reflectedLight.directDiffuse+=material.diffuseColor*directLight.color*vec3(1.084,.923,.533)*lit;
    vec3 halfLeaf=directLight.direction+geometryViewDir;
    halfLeaf*=inversesqrt(max(.001,dot(halfLeaf,halfLeaf)));
    float glint=pow(abs(dot(halfLeaf,geometryNormal)),34.0);
    float sheen=glint*throughLeaf*smoothstep(-.05,.48,facing);
    reflectedLight.directDiffuse+=vec3(.029,.033,.021)*sheen*directLight.color;
  `)

function material(env,atlas,group,detail,motion){
  const stone=group==='rock',herb=group==='meadow'
  const mat=new T.MeshLambertMaterial({vertexColors:true,map:atlas,alphaTest:stone?0:.316,
    side:stone?T.FrontSide:T.DoubleSide,shadowSide:T.DoubleSide})
  mat.name='Urspur · '+group
  env.decorate(mat,'flora-'+group,shader=>{
    Object.assign(shader.uniforms,motion)
    shader.uniforms.plantNoise={value:detail}
    const varyings='varying vec3 vPlantP; varying vec3 vPlantNormal; varying float throughLeaf;\n'
    shader.vertexShader=varyings+motionHeader+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      (stone?'#include <begin_vertex>\n':wing)+`
      throughLeaf=leafMotion.y;
      vPlantNormal=normalize(mat3(instanceMatrix)*normal);
      vPlantP=(instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader=varyings+'uniform sampler2D plantNoise;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <normal_fragment_begin>',`
        ${stone?rock:herb?meadow:plant}
        #include <normal_fragment_begin>
        #ifdef DOUBLE_SIDED
          normal *= faceDirection;
        #endif
      `)
      .replace('#include <lights_lambert_pars_fragment>',stone?'#include <lights_lambert_pars_fragment>':lighting)
      .replace('#include <normal_fragment_maps>',herb?'#include <normal_fragment_maps>':relief)
  })
  return mat
}

export function makeMaterials(env,atlas){
  const detail=surfaceAtlas()
  const wind=new T.Vector2(.931,.366)
  const foot=Array.from({length:6},()=>new T.Vector4(0,0,1,0))
  const motion={floraTime:env.time,floraWind:{value:wind},floraFoot:{value:foot}}
  const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:atlas,
    alphaTest:.316,side:T.DoubleSide})
  shadow.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,motion)
    shader.vertexShader=motionHeader+shader.vertexShader.replace('#include <begin_vertex>',wing)
  }
  const nearest=Array(4),nearD2=new Float32Array(4)
  function animate(dt,player,animals,flow){
    const x=player.x,z=player.z
    if(flow){
      const blend=1-Math.exp(-dt*2.7),scale=1/Math.max(.7,Math.hypot(flow.x,flow.z))
      wind.x=mix(wind.x,flow.x*scale,blend);wind.y=mix(wind.y,flow.z*scale,blend)
    }
    const lag=1-Math.exp(-dt*3.86)
    if(Math.hypot(x-foot[1].x,z-foot[1].y)>4.4)foot[1].set(x,z,1,0)
    foot[0].set(x,z,1.72,.366)
    foot[1].set(mix(foot[1].x,x,lag),mix(foot[1].y,z,lag),1.308,.179)
    nearD2.fill(2601)
    if(animals)for(const a of animals){
      if(a.hidden||a.state==='hidden'||a.state==='released')continue
      const d=(x-a.x)**2+(z-a.z)**2
      if(d<nearD2[3]){
        let k=3
        while(k&&d<nearD2[k-1]){
          nearest[k]=nearest[k-1];nearD2[k]=nearD2[k-1]
          k--
        }
        nearest[k]=a;nearD2[k]=d
      }
    }
    for(let i=0;i<4;i++){
      const actor=nearest[i]
      if(nearD2[i]>=2601){foot[i+2].w=0;continue}
      const r=clamp((actor.radius||.85)*1.57,.78,3.21)
      foot[i+2].set(actor.x,actor.z,1/(r*r),clamp(.369+r*.172,.29,.72))
    }
  }
  return {leaves:material(env,atlas,'leaves',detail,motion),rock:material(env,atlas,'rock',detail,motion),
    meadow:material(env,atlas,'meadow',detail,motion),shadow,animate}
}
