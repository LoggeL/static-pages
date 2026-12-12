import * as T from 'three'
import {clamp,mix,smooth,noise,TAU,rand} from './math.js'
import {surfaceMaps} from './terrain-relief.js'
import {createDebris} from './terrain-debris.js'

// The same grid supports physics, footprints, topographic maps and the ground mesh.
// Interpolation uses the mesh diagonal, so a footprint stays on the surface even
// on a steep hill. Only the far silhouettes go beyond this square.
const STEP=2, EDGE=512, GRID=2*EDGE/STEP+1
const ground=new Float32Array(GRID*GRID).fill(NaN)
const heat=(x,z)=>noise(.006*x+1.3,.006*z-4.1)
const rough=(x,z)=>noise(.035*x+56,.035*z+12)
const smin=(a,b,k)=>Math.min(a,b)-Math.max(0,k-Math.abs(a-b))**2/(4*k)
const oval=(x,z,a,b,w,h)=>(Math.sqrt(((x-a)/w)**2+((z-b)/h)**2)-1)*Math.min(w,h)

export const camps=[
  {x:-7,z:12,name:'Seeblick'},
  {x:-339,z:-255,name:'Schilfbucht'},
  {x:301,z:-286,name:'Roter Grat'},
  {x:314,z:219,name:'Flussbogen'},
  {x:-312,z:247,name:'Farnhain'}
]
export const volcano={x:265,y:310,z:-835}

function district(x,z){
  const n=heat(x,z)*58+rough(x,z)*7
  const ridge=smooth(62,202,x+n)*smooth(-10,-164,z+n*.45)
  const swamp=smooth(-107,-252,x+n)*smooth(-52,-208,z+n*.7)
  const forest=smooth(-56,-207,x-n)*smooth(7,171,z+n)
  const lake=smooth(270,115,Math.hypot(x+76,z+80)+n*.7)
  return [ridge,swamp,forest,lake]
}
export function biome(x,z){
  const [red,wet,green,light]=district(x,z)
  return red>.48?'ridge':wet>.43?'swamp':green>.45?'forest':light>.42?'lake':'valley'
}

// Negative values indicate open water. The shallow shelf on the southeast
// shore is the first place where longnecks can be seen wading into the lake.
function shores(x,z){
  const n=noise(x*.024+180,z*.024)*4.6+noise(x*.072,z*.072+12)*1.25
  const main=oval(x,z,-114,-111,116,109)
  const bay=oval(x,z,-53,-78,65,74)
  let d=smin(main,bay,15)
  {
    const pool=oval(x,z,-313,-358,110,60)
    const lagoon=oval(x,z,-379,-164,79,53)
    const marsh=oval(x,z,-219,-279,68,58)+noise(x*.033,z*.033)*12
    const braid=oval(x,z,-293,-192,42,71)+noise(x*.027,z*.031)*8
    const stream=Math.abs((x+180)-.86*(z+148)-19*Math.sin(.047*z))*.73-10+1.35*Math.max(0,-375-z,z+148)
    d=smin(d,Math.min(pool,lagoon,marsh,braid,stream),13)
  }
  {
    const axis=z*.82-57+14*Math.sin(z*.032)+16*Math.cos(z*.018)+68*smooth(0,200,z)
    const width=7.6+3.45*Math.sin(z*.044)+1.4*Math.sin(z*.106)
    const river=Math.abs(x-axis)*.74-width+1.24*Math.max(0,-83-z)
    const bend=oval(x,z,191,211,37,43)
    const cataract=oval(x,z,332,390,59,48)
    d=smin(d,Math.min(river,bend,cataract),9)
  }
  d=Math.min(d,oval(x,z,-254,157,63,38)+rough(x,z)*7,oval(x,z,251,48,38,57))
  return d+n*.78
}

function land(x,z){
  const [red,wet,green]=district(x,z)
  const n=heat(x,z),warp=rough(x,z), g=noise(x*.014+45,z*.014)
  const stone=noise(x*.069+82,z*.069)
  const small=noise(x*.155+13,z*.155+83)
  const broad=noise(.0042*x,.0042*z+8.41)
  const fold=noise(.009*x+140+n*.35,.011*z+28+g*.25)
  const ridge=1-Math.abs(fold)
  const rolling=12.4+n*6.4+broad*5.2+g*3.1+warp*1.52+stone*.51+small*.16
  const erosion=smooth(.49,.85,ridge+warp*.13)*9+smooth(.78,.97,ridge+stone*.05)*5
  const relief=red*(21+ridge*15+erosion*.65+g*3+warp*2)+green*(4+g*7+warp*2+erosion*.43)
  const rim=smooth(422,562,Math.max(Math.abs(x),Math.abs(z))+warp*8)
  const cliffs=rim*(46+17*g+26*ridge+warp*4+erosion*.9)
  let y=Math.max(2.8,rolling+relief)*(1-wet*.73)+cliffs
  const d=shores(x,z)
  // Smooth the first overlook and its shore. Most visible tracks are on this bank.
  const clearing=smooth(99,32,Math.hypot(x,z+13))
  y=mix(y,4.35+.029*z+.0165*x+warp*.62+stone*.13+small*.061,clearing)
  if(d<0){
    const shallows=1.95+1.27*smooth(64,129,-x)+.24*g
    const depth=1-smooth(.4,1,1+d/17)
    const waterDepth=Math.max(-shallows, d*.104-depth*.38+small*.05*smooth(0,-8,d))
    // Natural gravel bars form shallow crossings on the footpaths.
    const ford=Math.min(oval(x,z,-251,-232,56,17),oval(x,z,-201,-211,24,17),oval(x,z,-33,6,25,18))
    return mix(waterDepth,Math.max(waterDepth,-.32+stone*.08),smooth(7,-8,ford))
  }
  const bank=clamp(.17+g*.051+warp*.035,.1,.25)
  const bankShape=bank*d+(.23*warp+.093*small)*smooth(0,3,d)
  const spacing=clamp(22+y*1.72,24,90)
  const roll=smooth(2,spacing,d)
  return Math.max(.002,mix(Math.min(bankShape,y*.78+d*.035),y,roll))
}

const campHeights=camps.map((c,i)=>Math.max(i===0?2.54:1.55,land(c.x,c.z)))
function raw(x,z){
  let y=land(x,z)
  // Close the river behind the walkable boundary, before the water plane ends.
  if(z>506)y+=Math.max(0,.52-y)*smooth(506,512,z)
  for(let i=0;i<camps.length;i++){
    const c=camps[i], dd=(x-c.x)**2+(z-c.z)**2
    if(dd<256)y=mix(campHeights[i],y,smooth(7,16,Math.sqrt(dd)))
  }
  return y
}
function gridPoint(i,j){
  const ix=j*GRID+i
  if(Number.isNaN(ground[ix]))ground[ix]=raw(i*STEP-EDGE,j*STEP-EDGE)
  return ground[ix]
}
export function height(x,z){
  if(Math.abs(x)>=EDGE||Math.abs(z)>=EDGE)return raw(x,z)
  const u=(x+EDGE)/STEP, v=(z+EDGE)/STEP
  const i=u|0,j=v|0,du=u-i,dv=v-j
  if(du+dv<=1)return gridPoint(i,j)*(1-du-dv)+gridPoint(i+1,j)*du+gridPoint(i,j+1)*dv
  return gridPoint(i+1,j+1)*(du+dv-1)+gridPoint(i+1,j)*(1-dv)+gridPoint(i,j+1)*(1-du)
}

// A spatial hash of path segments keeps trail lookup cheap for dense flora.
const buckets=Array.from({length:64*64},()=>[])
const hash=(x,z)=>((Math.floor(x/16)+32)&63)+64*((Math.floor(z/16)+32)&63)
export const paths=[]
function road(points,width){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
  const samples=curve.getPoints(Math.ceil(curve.getLength()/3.5))
  paths.push(samples)
  for(let i=1;i<samples.length;i++){
    const {x,z}=samples[i-1],dx=samples[i].x-x,dz=samples[i].z-z
    const line={x,z,dx,dz,inv:1/(dx*dx+dz*dz),width}
    for(let b=Math.floor((z-6)/16);b<=Math.floor((z+6)/16);b++){
      for(let a=Math.floor((x-6)/16);a<=Math.floor((x+6)/16);a++)buckets[hash(a*16,b*16)].push(line)
    }
  }
}
road([[-7,12],[-.5,2],[4,-9],[3.3,-17],[11,-31],[25,-41],[36,-79],[32,-118],[48,-153],[46,-188],[56,-232],[94,-254],[121,-251],[144,-265],[181,-262],[227,-289],[260,-284],[301,-286]],1.73)
road([[46,-188],[5,-210],[-27,-236],[-71,-238],[-104,-254],[-145,-254],[-183,-223],[-209,-212],[-241,-230],[-271,-236],[-309,-258],[-339,-255]],1.43)
road([[-7,12],[-35,3],[-56,7],[-88,1],[-139,21],[-187,43],[-192,91],[-178,123],[-191,180],[-222,212],[-261,219],[-312,247]],1.53)
road([[-7,12],[23,14],[54,41],[66,67],[121,98],[147,127],[183,142],[231,159],[262,196],[314,219]],1.65)
road([[301,-286],[324,-253],[323,-188],[334,-125],[313,-85],[330,-14],[312,43],[308,102],[325,142],[314,219]],1.12)
road([[314,219],[302,251],[240,271],[195,277],[167,301],[121,283],[59,259],[44,212],[-11,175],[-66,161],[-108,169],[-134,191],[-191,180]],1.05)
export function trail(x,z){
  let density=0
  for(const a of buckets[hash(x,z)]){
    const u=x-a.x,v=z-a.z,t=clamp((u*a.dx+v*a.dz)*a.inv)
    const dd=(u-t*a.dx)**2+(v-t*a.dz)**2
    if(dd>12)continue
    const w=a.width+.24*rough(x,z)+.29*noise(.17*x,.17*z)
    density=Math.max(density,smooth(w+1,w-.57,Math.sqrt(dd)))
  }
  return density
}

// A small, tileable relief atlas. R carries low-frequency soil structure, G
// gravel and moss, B grass litter, A a sparse field of stone inclusions.
function soilAtlas(){
  const n=512, r=rand(48151), rgba=new Uint8Array(n*n*4)
  const field=new Float32Array(n*n),grain=new Float32Array(n*n)
  for(let size=4;size<=256;size*=2){
    const layers=Float32Array.from({length:size*size},()=>r()-.5)
    const w=2/Math.pow(size,.53)
    for(let j=0;j<n;j++){
      const v=size*j/n,z=v|0,az=smooth(0,1,v-z),k=z*size,l=((z+1)%size)*size
      for(let i=0;i<n;i++){
        const u=size*i/n,x=u|0,ax=smooth(0,1,u-x),b=(x+1)%size
        const a=mix(mix(layers[k+x],layers[k+b],ax),mix(layers[l+x],layers[l+b],ax),az)
        field[j*n+i]+=a*w
        if(size>=32)grain[j*n+i]+=a*w*2.7
      }
    }
  }
  for(let i=0;i<n*n;i++){
    const grit=r()-.5
    rgba[4*i]=clamp(.5+.79*field[i])*255
    rgba[4*i+1]=clamp(.5+.75*grain[i]+grit*.28)*255
    rgba[4*i+2]=clamp(.5+.22*grit+.29*grain[i])*255
    rgba[4*i+3]=126
  }
  function mark(x,z,ch,t){
    const i=4*(((z&511)<<9)+(x&511))+ch
    rgba[i]=clamp(rgba[i]+t,0,255)
  }
  // Tiny slivers of grass or needles, oriented in little tufts.
  for(let i=0;i<4700;i++){
    const cx=r()*n,cz=r()*n,ang=r()*TAU,count=1+Math.floor(r()*6)
    for(let j=0;j<count;j++){
      const x=cx+10*r(),z=cz+10*r(),a=ang+1.9*r(),dx=Math.cos(a),dz=Math.sin(a)
      const length=3+r()*14,color=(r()-.46)*184
      for(let k=0;k<length;k++){
        const u=Math.floor(x+dx*k),v=Math.floor(z+dz*k),t=color*(.5+.5*Math.sin(Math.PI*k/length))
        mark(u,v+1,2,-t*.47)
        mark(u,v,2,t)
      }
    }
  }
  // Elliptical pebble profiles with a darker crevice around the edge.
  for(let i=0;i<1540;i++){
    const x=r()*n,z=r()*n,w=1+r()**3*6.6,h=w*(.4+r()*.9)
    const a=TAU*r(),dx=Math.cos(a),dz=Math.sin(a),b=Math.max(w,h)*1.23
    const light=16+r()*82
    for(let v=Math.floor(z-b);v<=z+b;v++)for(let u=Math.floor(x-b);u<=x+b;u++){
      const m=((u-x)*dx+(v-z)*dz)/w,p=((u-x)*dz-(v-z)*dx)/h
      const d=m*m+p*p+.16*m*p+Math.sin(3*m+5*p)*.09
      if(d<1.46)mark(u,v,3,light*smooth(1,.26,d)-39*smooth(1.46,1.02,d)*smooth(.6,1,d))
    }
  }
  const tex=new T.DataTexture(rgba,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.anisotropy=4
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

function pathMask(){
  const n=1024,mask=new Uint8Array(n*n)
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    mask[z*n+x]=Math.round(trail(x+.5-EDGE,z+.5-EDGE)*255)
  }
  const tex=new T.DataTexture(mask,n,n,T.RedFormat)
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

function decorateGround(env,maps){
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:0,roughness:.89})
  const quality={value:env.quality??2}
  const detail=soilAtlas(),roadMap=pathMask()
  const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
  white.needsUpdate=true
  const ao={value:env.floraAO?.value||white}
  mat.onBeforeRender=()=>{
    if(env.floraAO?.value)ao.value=env.floraAO.value
    quality.value=env.quality??2
  }
  env.decorate(mat,'landscape-v4',shader=>{
    shader.uniforms.uLitterAO={value:maps.contact.map}
    shader.uniforms.uLitterOrigin={value:maps.contact.origin}
    shader.uniforms.uGravel={value:maps.stones}
    shader.uniforms.uLeaves={value:maps.leaf}
    shader.uniforms.uBasalt={value:maps.rock}
    shader.uniforms.uGroundQuality=quality
    shader.uniforms.uLoam={value:detail}
    shader.uniforms.uTrail={value:roadMap}
    shader.uniforms.uCanopy=ao
    shader.vertexShader=`
      attribute vec3 soilInfo;
      varying vec3 vGroundP;
      varying vec3 vSoilInfo;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vGroundP=position;
      vSoilInfo=soilInfo;
    `)
    shader.fragmentShader=`
      varying vec3 vGroundP;
      varying vec3 vSoilInfo;
      uniform sampler2D uLoam;
      uniform sampler2D uTrail;
      uniform sampler2D uCanopy;
      uniform sampler2D uLitterAO;
      uniform vec2 uLitterOrigin;
      uniform sampler2D uGravel;
      uniform sampler2D uLeaves;
      uniform sampler2D uBasalt;
      uniform float uGroundQuality;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 gp=vGroundP.xz;
      vec2 uv=gp+vGroundP.y*vec2(.165,-.22);
      vec4 large=texture2D(uLoam,uv*.0213)-.5;
      vec4 vein=texture2D(uLoam,mat2(.046,.063,-.063,.046)*uv)-.5;
      vec2 tile=gp+vec2(.26*vein.r,.26*large.g);
      float worn=texture2D(uTrail,tile/1024.+.5).r;
      float shade=texture2D(uCanopy,gp/1100.+.5).r;
      float exposure=vSoilInfo.x;
      float cliff=vSoilInfo.y;
      float wetland=vSoilInfo.z;
      vec4 litter=texture2D(uLoam,mat2(.202,-.175,.175,.202)*uv+vein.rg*.007)-.5;
      vec4 grit=texture2D(uLoam,uv*.688)-.5;
      float irregular=vein.r*.29+vein.g*.22+large.g*.15+litter.g*.19;
      float bank=1.-smoothstep(.42,1.17,vGroundP.y+irregular*1.6);
      float wet=1.-smoothstep(-.05,.32,vGroundP.y+.67*irregular);
      float rock=smoothstep(.17,.55,cliff+irregular*.91+large.r*.15);
      float path=smoothstep(.08,.84,worn+irregular*min(1.,worn*7.)*1.84);
      float grass=1.-max(path,max(bank,rock));
      vec3 moss=diffuseColor.rgb;
      moss*=1.+large.r*.39+vein.r*.36+vec3(.46,.29,.26)*vein.g;
      moss*=mix(vec3(1.),vec3(1.16,1.01,.78),smoothstep(.15,.55,large.r+vein.r*.61));
      vec3 sand=mix(vec3(.59,.43,.243),vec3(.282,.212,.114),wetland);
      vec3 dirt=mix(vec3(.405,.267,.136),vec3(.427,.176,.085),exposure);
      dirt=mix(dirt,vec3(.27,.177,.082),wetland*.65);
      vec3 granite=mix(vec3(.184,.176,.139),vec3(.222,.108,.073),exposure);
      granite*=1.+.33*large.r+.52*vein.r+.48*litter.r;
      vec3 soil=mix(moss,dirt,path);
      soil=mix(soil,sand,bank);
      soil=mix(soil,granite,rock);
      float pebble=vein.a*.22+litter.a*.95+grit.a*.48;
      float lightness=1.+large.g*.18+vein.g*.32+litter.g*.38+grit.g*.34+litter.r*.29+grit.r*.13;
      lightness+=mix(pebble*.97,litter.b*.68+grit.b*.41+pebble*.26,grass);
      vec3 painted=soil*max(.35,lightness);

      // Chip and leaf normals are world-locked. The camera offsets the nearest
      // sample by its apparent relief, preserving height when crouching.
      float viewDist=length(vViewPosition);
      vec2 slopes=vec2(0.);
      float close=1.-smoothstep(8.,39.,viewDist);
      float fines=1.-smoothstep(4.,15.,viewDist);
      float shine=0.;
      if(uGroundQuality>.1&&close>.0){
        shade*=texture2D(uLitterAO,(gp-uLitterOrigin)/40.+.5).r;
        mat2 spin=mat2(.83205,-.5547,.5547,.83205);
        vec2 stoneUV=uv*.411;
        float coverage=clamp(1.-.94*grass-.36*bank+.33*large.r,0.,1.);
        coverage*=.33+.67*smoothstep(-.4,.15,vein.r*.91+large.g*.41+large.r*.48);
        if(uGroundQuality>1.1){
          float sampleH=texture2D(uGravel,stoneUV).a;
          vec3 look=normalize(cameraPosition-vGroundP);
          stoneUV+=(look.xz/max(.38,look.y))*(sampleH-.32)*fines*.0074;
        }
        vec4 chips=texture2D(uGravel,stoneUV);
        vec4 dust=texture2D(uGravel,spin*(uv*1.179+vec2(.39,.11)));
        vec4 leaf=texture2D(uLeaves,spin*uv*.397);
        float fall=clamp(.17+grass*.81+wetland*.19-bank*.61-rock*.64+large.g*.35,0.,1.);
        float leafColor=smoothstep(.50,.83,leaf.a)*fall*close;
        float mineral=smoothstep(.46,.71,chips.a)*coverage*close;
        painted=mix(painted,painted*vec3(.87,.94,1.08)+vec3(.035,.045,.054),mineral);
        painted=mix(painted,mix(vec3(.185,.103,.042),vec3(.43,.285,.073),leaf.b),leafColor*.8);
        float pebbleValue=(chips.b-.437)*coverage*1.58+(dust.b-.437)*fines*.91;
        float leafValue=(leaf.b-.463)*fall*1.3;
        painted*=max(.25,1.+close*(pebbleValue+leafValue));
        slopes=(chips.rg-.5)*coverage*1.51+(dust.rg-.5)*spin*fines*.91+(leaf.rg-.5)*spin*fall*1.41;
        slopes*=close;
        shine=mineral*.135+wet*.25;
      }
      vec3 cragBump=vec3(0.);
      if(rock>.001){
        // Two vertical projections keep strata sharp on steep, exposed cuts.
        vec4 sx=texture2D(uBasalt,vGroundP.zy*vec2(.121,.174));
        vec4 sz=texture2D(uBasalt,vGroundP.xy*vec2(.121,.174));
        vec3 wn=normalize(vNormal*mat3(viewMatrix));
        float w=wn.x*wn.x/(wn.x*wn.x+wn.z*wn.z+.0001);
        vec4 strata=mix(sz,sx,w);
        painted*=max(.33,1.+(strata.b-.48)*rock*2.15);
        cragBump=mix(vec3(sz.r-.5,sz.g-.5,0.),vec3(0.,sx.g-.5,sx.r-.5),w)*rock*1.68;
      }
      painted=mix(painted,painted*vec3(.46,.51,.56),wet);
      diffuseColor.rgb=painted*max(.12,shade);

      // Small-scale changes to the light direction follow the same height
      // samples as the visible pebbles, lit blades and grains of sand.
      float relief=(vein.g*.006+litter.r*.008+grit.r*.002+litter.g*.004+grit.g*.001)
                   +pebble*mix(.014,.007,grass)+grass*(litter.b*.0025+grit.b*.001);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor-shine-wet*.164+large.g*.11,.36,.98);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
      vec3 ax=cross(py,normal),ay=cross(normal,px);
      float denom=dot(px,ax);
      vec3 delta=(dFdx(relief)*ax+dFdy(relief)*ay)/max(.000001,abs(denom));
      vec3 bump=mat3(viewMatrix)*(vec3(slopes.x,0.,slopes.y)+cragBump);
      normal=normalize(normal+bump-clamp(delta,-.61,.61)*sign(denom)*(1.-.64*close));
    `)
  })
  return {mat,detail}
}

function attr(array,components=3){
  return new T.BufferAttribute(array,components)
}

function patchMesh(group,material,attributes,indices,box){
  const geo=new T.BufferGeometry()
  for(const name in attributes)geo.setAttribute(name,attributes[name])
  geo.setIndex(attr(indices,1))
  geo.boundingBox=box
  geo.boundingSphere=box.getBoundingSphere(new T.Sphere())
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=true
  group.add(mesh)
  return mesh
}

// Every outer segment is retained in all three levels. This stops subpixel gaps
// along the border when two neighboring sectors use different resolutions.
function coarserIndices(x,z,part,step){
  const indices=[]
  const side=(center,a,b,split)=>{
    if(split){
      const offset=(b-a)/step
      for(let j=0;j<step;j++)indices.push(center,a+j*offset,a+(j+1)*offset)
    }else indices.push(center,a,b)
  }
  for(let j=0;j<part;j+=step)for(let i=0;i<part;i+=step){
    const a=(z+j)*GRID+x+i,b=a+step,c=a+step*GRID,d=c+step,m=(a+d)/2
    if(!i||!j||i===part-step||j===part-step){
      side(m,a,c,!i)
      side(m,c,d,j===part-step)
      side(m,d,b,i===part-step)
      side(m,b,a,!j)
    }else indices.push(a,c,b,b,c,d)
  }
  return attr(new Uint32Array(indices),1)
}

function makeLand(group,env,maps){
  const {mat,detail}=decorateGround(env,maps)
  const pts=GRID*GRID
  const pos=new Float32Array(pts*3),norm=new Float32Array(pts*3),rgb=new Float32Array(pts*3)
  const info=new Float32Array(pts*3)
  const palette=[0x85924d,0x91a05a,0x536543,0x6b7646,0x907248].map(n=>new T.Color(n))
  const work=new T.Color()
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
    const p=(j*GRID+i)*3
    const x=i*STEP-EDGE,z=j*STEP-EDGE,y=gridPoint(i,j)
    pos[p]=x;pos[p+1]=y;pos[p+2]=z
    const sx=(gridPoint(Math.max(i-1,0),j)-gridPoint(Math.min(i+1,GRID-1),j))/(2*STEP)
    const sz=(gridPoint(i,Math.max(j-1,0))-gridPoint(i,Math.min(j+1,GRID-1)))/(2*STEP)
    const up=1/Math.sqrt(1+sx*sx+sz*sz)
    norm[p]=sx*up;norm[p+1]=up;norm[p+2]=sz*up
    const [red,wet,green,light]=district(x,z)
    const n=rough(x,z),g=noise(x*.105,z*.105),h=heat(x,z)
    const brightness=1+.14*n+.09*g+.11*h
    work.copy(palette[0]).lerp(palette[1],light).lerp(palette[2],green).lerp(palette[3],wet).lerp(palette[4],red)
    rgb[p]=work.r*(brightness+.125*g)
    rgb[p+1]=work.g*brightness
    rgb[p+2]=work.b*(brightness-.12*g)
    info[p]=red
    info[p+1]=1-up+n*.088+red*.17
    info[p+2]=clamp(wet+.49*green)
  }
  const data={position:attr(pos),normal:attr(norm),color:attr(rgb),soilInfo:attr(info)}
  // Shared attributes, one index buffer per sector. Bounds permit independent
  // culling for the player, water reflection and the sun shadow pass.
  const part=64
  for(let z=0;z<GRID-1;z+=part)for(let x=0;x<GRID-1;x+=part){
    const ix=new Uint32Array(6*part*part)
    let k=0,lo=Infinity,hi=-Infinity
    for(let j=0;j<=part;j++)for(let i=0;i<=part;i++){
      const a=(z+j)*GRID+x+i,y=pos[3*a+1]
      lo=Math.min(lo,y);hi=Math.max(hi,y)
      if(i===part||j===part)continue
      ix[k++]=a;ix[k++]=a+GRID;ix[k++]=a+1
      ix[k++]=a+1;ix[k++]=a+GRID;ix[k++]=a+GRID+1
    }
    const box=new T.Box3(
      new T.Vector3(x*STEP-EDGE,lo,z*STEP-EDGE),
      new T.Vector3((x+part)*STEP-EDGE,hi,(z+part)*STEP-EDGE))
    const mesh=patchMesh(group,mat,data,ix,box)
    const fine=mesh.geometry.index,medium=coarserIndices(x,z,part,2),coarse=coarserIndices(x,z,part,4)
    const center=mesh.geometry.boundingSphere.center
    mesh.onBeforeRender=(renderer,scene,camera,geometry)=>{
      const q=env.quality??2
      const range=clamp((178+21*q)*camera.projectionMatrix.elements[5]/1.8,159+22*q,540)
      const dist=center.distanceToSquared(camera.position)
      geometry.setIndex(dist<range*range?fine:dist<4.64*range*range?medium:coarse)
    }
  }
  return detail
}

// Peaks outside the reserve. A lower, dark rim, a broken basalt ridge and
// distant icefields have distinct silhouettes as seen from the lake.
const summits=[
  [-971,-945,438,1.12,.93],[-688,-1280,477,1.54,.81],
  [-573,-790,234,1.22,1.33],[-392,-908,342,1.44,.95],
  [-296,-823,273,1.1,1.12],[-254,-1181,441,1.17,.73],
  [-159,-797,275,1.1,1.14],[-80,-729,185,.94,1.37],
  [4,-962,227,1.1,1.12],[682,-926,284,.81,1.04],
  [847,-1185,448,1.2,.7],[964,-704,263,.94,.98],
  [1130,-387,351,.76,1.35],[767,-177,198,1.17,.96],
  [1150,123,367,.8,1.04],[1260,639,454,.84,1.27],
  [777,779,303,1.44,.94],[471,1210,487,1.31,.87],
  [221,847,243,1.36,1.06],[-128,991,341,1.22,.84],
  [-474,1151,430,1.14,.91],[-757,733,250,1.06,1.12],
  [-1114,680,421,.91,1.31],[-872,207,254,1.1,.94],
  [-1177,-159,493,.83,1.04],[-758,-318,229,.76,1.16],
  [-932,-551,329,.82,1.42]
]
function alps(x,z,d,base){
  const n=noise(x*.0061,z*.0061)
  const r1=Math.abs(noise(x*.013+7+n*.81,z*.013+93))
  const r2=Math.abs(noise(.037*x+n,.032*z+r1))
  const r3=noise(.071*x,.065*z+12)
  const detail=15-29*r1-16*r2+7*r3
  const toe=83+n*29+noise(x*.011+101,z*.011)*22+detail
  const mid=104+49*noise(x*.0034,z*.0034+37)+detail
  const snow=198+noise(x*.0049+9,z*.0049)*63+detail
  let h=mix(toe,mix(mid,snow,smooth(438,679,d)),smooth(86,169,d))
  // Broken basalt columns step up along the inner face of the caldera.
  const ledge=37+16*n+9*noise(.031*x,.031*z)+4*r3
  const sill=smooth(ledge-6,ledge+7,d)*smooth(190,94,d)
  const fracture=1-Math.abs(noise(x*.024+19,z*.019+r1*.1))
  const columns=smooth(.08,.27,fracture)*.3+smooth(.31,.43,fracture)*.47+smooth(.51,.91,fracture)*.23
  const escarpment=sill*(27+48*columns+14*n+detail*.36)
  const fluting=7*Math.abs(noise(x*.068,z*.068+64))
  h+=escarpment*clamp(.65+n)*smooth(0,40,d)-fluting
  let cliff=0
  for(let i=0;i<summits.length;i++){
    const [u,v,y,k,l]=summits[i]
    const dx=Math.abs((x-u)*k),dz=Math.abs((z-v)*l)
    const shape=y-Math.max(dx+.4*dz,dz+.38*dx)
    cliff=Math.max(cliff,shape)
  }
  const cuts=8*(.76-Math.abs(noise(x*.036+16,z*.018+r1))-.61*r1)
  h=Math.max(h,cliff+n*35+detail*1.51+cuts)
  const vx=x-volcano.x,vz=z-volcano.z
  const rad=Math.sqrt(vx*vx+vz*vz),a=Math.atan2(vz,vx)
  // Erosion runs radially from the vent, cutting long drainage fans off
  // the shoulders. The northeast lip is slightly higher than the near one.
  const shoulder=smooth(37,192,rad)
  const cap=44+2.1*Math.cos(a*4)+1.75*Math.sin(a*7)
  const crest=rad*(1+shoulder*(.072*Math.sin(a*7)+.043*Math.cos(a*11)))
  const w=a+.051*noise(x*.011,z*.011)+.041*noise(x*.026,z*.026)+.023*r2
  const blades=Math.abs(Math.sin(w*13+.42*Math.cos(w*4)))+.47*Math.abs(Math.sin(w*21))
  const cutsV=((.73-blades)*21+4.7*r3)*smooth(48,154,rad)
  const lip=1.39*Math.sin(a*3+1.23)+1.27*Math.sin(a*7)+.88*Math.cos(a*14)
  const caldera=volcano.y-42*smooth(cap,cap-20,rad)-.785*Math.max(0,crest-cap)
    +mix(detail*.043+lip,detail*.87,shoulder)+cutsV
  const light=clamp(.5+(caldera-h)*.012)
  h=Math.max(h,caldera)
  return [mix(base,h,smooth(0,73,d)),light]
}

function mountains(group,env,detail,maps){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  env.decorate(mat,'landscape-peaks',shader=>{
    shader.uniforms.uFolds={value:detail}
    shader.uniforms.uStrata={value:maps.rock}
    shader.vertexShader='varying vec3 vCrags;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vCrags=position;
    `)
    shader.fragmentShader='varying vec3 vCrags;\nuniform sampler2D uFolds;\nuniform sampler2D uStrata;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uv=vec2(vCrags.x+.73*vCrags.z+.16*vCrags.y,vCrags.y+.36*vCrags.z);
      vec3 bands=texture2D(uFolds,uv*vec2(.0078,.0043)).rgb-.5;
      vec3 folds=texture2D(uFolds,uv*vec2(.0091,.025)+bands.rr*.05).rgb-.5;
      float sharp=smoothstep(.03,.16,abs(bands.x+folds.r*.38));
      vec3 wn=normalize(vNormal*mat3(viewMatrix));
      float side=wn.x*wn.x/(wn.x*wn.x+wn.z*wn.z+.0001);
      vec4 front=texture2D(uStrata,vCrags.xy*vec2(.0031,.0062)+bands.rg*.035);
      vec4 flank=texture2D(uStrata,vCrags.zy*vec2(.0031,.0062)+bands.rg*.035);
      vec4 slabs=mix(front,flank,side);
      float snow=clamp((max(diffuseColor.b,diffuseColor.g)-.19)*2.,0.,1.);
      vec2 vent=vCrags.xz-vec2(${volcano.x.toFixed(1)},${volcano.z.toFixed(1)});
      float oxides=(1.-smoothstep(169.,318.,length(vent)))*smoothstep(121.,248.,vCrags.y);
      float az=atan(vent.y,vent.x)+bands.r*.095+folds.r*.028;
      float flutes=pow(abs(sin(az*13.+.42*cos(az*4.))),2.);
      float ravine=smoothstep(.35,.76,flutes+bands.g*.22);
      float iron=sin(vCrags.y*.62+bands.r*4.+folds.g*3.);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.38,.99,.97)*(.67+ravine*.9+.17*iron),oxides);
      diffuseColor.rgb+=vec3(.11,.031,.009)*oxides*(1.-ravine)*smoothstep(.2,.48,folds.r+bands.g*.36);
      float crack=1.-smoothstep(.15,.43,slabs.a+.14*bands.r);
      float rugged=1.+bands.r*.56+folds.r*.47+folds.g*.48-.31*(1.-sharp)+(slabs.b-.48)*1.75;
      diffuseColor.rgb*=max(.27,rugged)*(1.-.27*crack);
      diffuseColor.rgb+=snow*smoothstep(.46,.82,slabs.a-bands.r*.36)*vec3(.24,.27,.31);
      float glacial=(1.-oxides)*smoothstep(139.,318.,vCrags.y)*smoothstep(.28,.65,wn.y+folds.r*.54);
      diffuseColor.rgb+=vec3(.17,.18,.21)*glacial*smoothstep(.42,.81,slabs.a+folds.g*.71);
      vec3 creases=mix(vec3(front.r-.5,front.g-.5,0.),vec3(0.,flank.g-.5,flank.r-.5),side);
      // Where the mountain foot lies just outside the walkable area, resolve
      // individual basalt layers and the sand below the near waterline.
      float apron=1.-smoothstep(536.,629.,max(abs(vCrags.x),abs(vCrags.z)));
      if(apron>.001){
        vec4 flankX=texture2D(uStrata,vCrags.zy*vec2(.091,.141)+folds.rg*.02);
        vec4 flankZ=texture2D(uStrata,vCrags.xy*vec2(.091,.141)+folds.rg*.02);
        vec4 shale=mix(flankZ,flankX,side);
        float erosion=smoothstep(.07,.6,1.-wn.y+.21*folds.r);
        vec3 toe=mix(vec3(.179,.208,.087),vec3(.211,.154,.107),erosion);
        toe=mix(vec3(.598,.413,.264),toe,smoothstep(.56,2.38,vCrags.y));
        toe*=max(.25,.97+(shale.b-.48)*1.78+(slabs.b-.48)*1.13+bands.r*.38);
        diffuseColor.rgb=mix(diffuseColor.rgb,toe,apron);
        creases+=mix(vec3(flankZ.r-.5,flankZ.g-.5,0.),vec3(0.,flankX.g-.5,flankX.r-.5),side)*apron*.88;
      }
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*creases*1.74);
    `)
  })
  // The lowest row shares all 2,048 vertices of the playable border.
  const span=GRID-1, steps=4*span
  const rows=[0]
  for(let d=0;d<914;){
    d+=d<97?7:d<213?12:d<397?8:d<568?16:d<779?22:35
    rows.push(d)
  }
  const size=steps*rows.length
  const pos=new Float32Array(size*3),rgb=new Float32Array(size*3),norm=new Float32Array(size*3)
  const volcanic=new Float32Array(size)
  for(let col=0;col<steps;col++){
    const offset=-EDGE+STEP*(col%span)
    const edge=(col/span)|0
    const px=[offset,EDGE,-offset,-EDGE][edge]
    const pz=[-EDGE,offset,EDGE,-offset][edge]
    const base=height(px,pz)
    for(let j=0;j<rows.length;j++){
      const d=rows[j],x=px*(1+d/EDGE),z=pz*(1+d/EDGE)
      const [y,red]=alps(x,z,d,base)
      const k=j*steps+col,p=k*3
      pos[p]=x;pos[p+1]=y;pos[p+2]=z
      volcanic[k]=red
    }
  }
  const crag=new T.Color(0x536471),forest=new T.Color(0x314939),ice=new T.Color(0xfaf8eb)
  const pumice=new T.Color(0x453531),clay=new T.Color(0x91482d),snowShadow=new T.Color(0xb7c9d4)
  const p=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Color(),cap=new T.Color()
  for(let j=0;j<rows.length;j++)for(let i=0;i<steps;i++){
    const k=j*steps+i,k0=3*k,x=pos[k0],z=pos[k0+2],h=pos[k0+1]
    const left=(i+steps-1)%steps+j*steps,right=(i+1)%steps+j*steps
    const inside=Math.max(j-1,0)*steps+i,outside=Math.min(j+1,rows.length-1)*steps+i
    a.fromArray(pos,3*right).sub(p.fromArray(pos,3*left))
    b.fromArray(pos,3*outside).sub(p.fromArray(pos,3*inside))
    p.crossVectors(a,b).normalize()
    p.toArray(norm,k0)
    const g=noise(x*.049,z*.039),n=noise(x*.008,z*.009)
    const rock=smooth(98,199, h+37*g+65*(1-p.y))
    const snowLine=238+42*n+g*42
    const snow=smooth(snowLine-18,snowLine+17,h-100*(1-p.y))*(1-volcanic[k])
    const glow=smooth(204,304,h)*volcanic[k]
    c.copy(forest).lerp(crag,rock).lerp(pumice,volcanic[k]).lerp(clay,glow)
    cap.copy(snowShadow).lerp(ice,smooth(.46,.93,p.y))
    c.lerp(cap,snow).multiplyScalar(1+g*.18+n*.08).toArray(rgb,k0)
  }
  const data={position:attr(pos),normal:attr(norm),color:attr(rgb)}
  const part=span/4
  for(let i=0;i<steps;i+=part){
    const box=new T.Box3()
    for(let j=0;j<rows.length;j++)for(let t=0;t<=part;t++){
      const left=(i+t)%steps+j*steps
      box.expandByPoint(p.fromArray(pos,left*3))
    }
    const indices=skip=>{
      const ix=new Uint32Array(6*part*Math.ceil((rows.length-1)/skip))
      let k=0
      for(let j=0;j<rows.length-1;j+=skip){
        const off=Math.min(skip,rows.length-1-j)*steps
        for(let t=0;t<part;t++){
          const left=(i+t)%steps+j*steps,right=(i+t+1)%steps+j*steps
          ix[k++]=left;ix[k++]=right;ix[k++]=left+off
          ix[k++]=right;ix[k++]=right+off;ix[k++]=left+off
        }
      }
      return ix
    }
    const mesh=patchMesh(group,mat,data,indices(1),box)
    const levels=[attr(indices(3),1),attr(indices(2),1),mesh.geometry.index]
    mesh.onBeforeRender=(renderer,scene,camera,geometry)=>{
      geometry.setIndex(levels[env.quality??2]||levels[2])
    }
    mesh.receiveShadow=false
  }
}

export function createTerrain(scene,env){
  const ground=new T.Group(),backdrop=new T.Group()
  ground.name='Nebeltal'
  backdrop.name='Bergkette'
  const maps=surfaceMaps()
  const debris=createDebris(scene,env,height,trail,biome,maps)
  maps.contact=debris.ao
  const detail=makeLand(ground,env,maps)
  mountains(backdrop,env,detail,maps)
  scene.add(ground,backdrop)
  return {ground,backdrop,debris:debris.group,update:debris.update}
}
