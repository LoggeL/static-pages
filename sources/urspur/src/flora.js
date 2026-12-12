import * as T from "three"
import {clamp, smooth, rand, noise, TAU, DEG} from "./math.js"
import {height, biome, trail, camps} from "./terrain.js"
import {makeAtlas} from "./flora-atlas.js"
import {makeMaterials} from "./flora-shading.js"
import {buildModel} from "./flora-models.js"

const {hypot,cos,sin,abs,min,max,floor}=Math
const trees={ginkgo:[.396,10.96],cedar:[.715,23.6],pine:[.396,16.8],palm:[.253,6.12]}
const rocks={shard:1.28,moss:.81,stone:.59,pebble:.48}
const bushes={cycad:1.97,bush:1.17,fern:.93,bank:1.164}
const patch=12
const keyOf=(i,j)=>(i+128)*257+(j+128)
const sq=(x,z)=>x*x+z*z
const inCamp=(x,z,r)=>camps.some(c=>sq(x-c.x,z-c.z)<r*r)
const seedOf=(i,j)=>(Math.imul(i,1836311903)^Math.imul(j,2971215073)^1287393)>>>0
const denseWood=(x,z)=>noise(x*.022+14.28,z*.022-32.9)+noise(x*.075,z*.075)*.29
const isOpening=(x,z)=>z<9&&z>-59&&x<12.5-z*.196&&x>-18+z*.37
// A break in the canopy along the slope of the Red Ridge. Keep the
// existing random sequence so old saves keep their paths and obstacles.
function ridgeGlade(x,z){
  const u=x-236,v=z+307
  if(u< -16||u>42||Math.abs(v)>26)return 0
  const side=v*.969-u*.246,along=u*.969+v*.246
  const width=8.1+2.6*Math.cos(along*.19)+Math.sin(side*.74)
  return smooth(width+3,width-1,Math.hypot(side,Math.max(0,-along,along-29)))
}
const zoneShade={lake:[1.026,1,.96],swamp:[.78,.93,1.08],ridge:[1,.79,.69],forest:[.836,.973,1.024],valley:[1.043,1,.937]}

// Ambient occlusion at tree roots, underneath the crowns and by boulders is
// independent of sun direction. A single-channel splat map is also used by the
// terrain shader so the anchors remain visible beyond the real shadow map.
function shadeMap(env){
  const n=2048,ratio=n/1100
  const pixels=new Uint8Array(n*n).fill(255)
  const texture=new T.DataTexture(pixels,n,n,T.RedFormat)
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true;texture.flipY=false;texture.needsUpdate=true
  texture.name='Urspur · Wurzelschatten'
  env.floraAO={value:texture}
  return (x,z,r,opacity)=>{
    const a=ratio*(x+550)-.5,b=ratio*(z+550)-.5,R=r*ratio,inv=1/(R*R)
    const xmin=max(0,floor(a-R)),xmax=min(n-1,a+R),zmax=min(n-1,b+R)
    for(let j=max(0,floor(b-R));j<=zmax;j++){
      const u=1-(b-j)**2*inv
      for(let i=xmin;i<=xmax;i++){
        const s=u-(a-i)**2*inv
        if(s>0)pixels[j*n+i]=max(59,pixels[j*n+i]*(1-s*s*opacity))
      }
    }
  }
}

const batches=[
  // type, first two LOD boundaries, far clip, instance budgets per LOD
  ['cedar',34,135,560,[208,1800,6800]],['pine',33,135,560,[240,1800,6800]],
  ['palm',30,117,438,[240,1536,3500]],['ginkgo',33,128,520,[240,1350,3200]],
  ['moss',27,87,242,[192,1120,2800]],['stone',22,69,219,[320,1450,3000]],
  ['shard',28,92,245,[244,1100,3000]],['pebble',6,16,22,[300,850,590]],
  ['cycad',20,74,95,[272,1500,800]],['bush',16,52,75,[272,1800,1100]],
  ['fern',14,41,66,[400,2400,2400]],['bank',17,79,312,[108,720,1900]],
  ['reed',13,53,80,[1050,8700,5200]],['grass',10,37,59,[1280,13824,17408]],
  ['oats',10,36,49,[440,2800,1400]],['bloom',10,34,42,[180,1280,720]],
  ['gold',10,29,39,[128,710,440]]
]
const qscale=[.54,.777,1]
const farScale=[.56,.775,1]

function layer(group,kind,lod,cap,material){
  const geo=buildModel(kind,lod)
  const mesh=new T.InstancedMesh(geo,material,cap)
  mesh.name=kind+' · '+lod
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cap*3),3)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.receiveShadow=lod!==2
  mesh.frustumCulled=false;mesh.matrixAutoUpdate=false
  mesh.count=0;mesh.visible=false
  group.add(mesh)
  const m=mesh.instanceMatrix.array,c=mesh.instanceColor.array
  return {
    mesh,
    push(o,scale){
      const index=mesh.count
      if(index===cap)return
      const i=index*16,j=index*3
      m[i]=o.cos;m[i+2]=-o.sin;m[i+5]=o.h*scale
      m[i+8]=o.sin;m[i+10]=o.cos
      m[i+12]=o.x;m[i+13]=o.y;m[i+14]=o.z;m[i+15]=1
      c[j]=o.r;c[j+1]=o.g;c[j+2]=o.b
      mesh.count++
    },
    commit(){
      mesh.visible=mesh.count!==0
      if(!mesh.visible)return
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,mesh.count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
}

function piece(list,kind,x,y,z,size,h,rotation,r,g,b){
  if(abs(x)>510||abs(z)>510)return
  const item={kind,x,y,z,size,h,cos:size*cos(rotation),sin:size*sin(rotation),r,g,b}
  list.push(item)
  return item
}

// Permanent silhouettes, including their physical trunks and rock footprints.
// Small greenery streams independently, so lowering graphical detail never
// moves or removes an obstacle.
function plantWorld(env,obstacles){
  const shade=shadeMap(env),large=[]
  const R=rand(1357911)
  function plant(kind,x,z,size,h=size){
    const value=.77+R()*.38,tint=R(),angle=R()*TAU
    if(abs(x)>510||abs(z)>510)return
    const y=height(x,z),type=biome(x,z),s=zoneShade[type]
    const tree=trees[kind],rock=rocks[kind],glade=ridgeGlade(x,z)
    if(tree&&glade>.33)return
    if(rock&&glade){h*=1-.76*glade;size*=1-.51*glade}
    piece(large,kind,x,y,z,size,h,angle,
      value*s[0]*(.89+tint*.247),value*s[1],value*s[2]*(1.09-tint*.22))
    if(tree){
      const r=tree[0]*size
      shade(x,z,tree[1]*.429*size,.242)
      shade(x,z,max(1.5,r*4.29),.72)
      obstacles.push({x,z,r:r*1.07,h:tree[1]*h})
    }
    if(rock){
      shade(x,z,size*1.84,.85)
      if(h*rock>.48&&size>.41)obstacles.push({x,z,r:size*.898,h:rock*h})
    }
    if(bushes[kind])shade(x,z,size*bushes[kind]*1.23,.42)
  }
  // A pair of tree fern crowns frame the first sightline to the lake.
  for(const [kind,x,z,size,h] of [
    ['cedar',-9.16,-4.73,.955],['palm',-13.84,-11.37,1.114],
    ['palm',-11.71,-12.63,.674],['pine',7.61,-6.27,1.02],
    ['palm',12.15,-11.93,1.19],['pine',17.5,-17.35,.96],
    ['cedar',23.01,-20.4,1.23],['cedar',19.7,-28.3,.99],
    ['palm',14.82,-34.2,.83],['pine',24.86,-42,.81],['ginkgo',16.43,-48.3,1.04],
    ['moss',-4.85,-5.24,1.17],['stone',-4.21,-6.2,.68],['moss',8.45,-8.7,1.3],
    ['moss',10.91,-12.73,.78],['moss',-7.1,-13.1,.69],['stone',-.83,-24.86,.52],
    ['stone',-5.64,-26.44,1.46,.86],['moss',13.15,-24.21,1.21,.97],
    ['cycad',-3.63,-3.45,.75],['fern',-1.94,-2.62,1.19],['bush',-2.88,-4.1,.69],
    ['cycad',6.26,-5.83,.87],['fern',4.38,-4.3,1.33],['fern',-.58,-4.88,1.07],
    ['fern',-1.92,-11.78,1.16],['cycad',-4.76,-12.73,.74],['fern',6.83,-12.4,1.23],
    ['bush',-8.5,-13.03,.96],['cycad',12.5,-26.7,.77],['fern',10.93,-26.69,1.2]
  ])plant(kind,x,z,size,h)

  // Jittered patches of forest, with occasional broad light gaps.
  const grid=6.9
  for(let i=-88;i<88;i++)for(let j=-88;j<88;j++){
    const x=(i+.112+R()*.776)*grid,z=(j+.112+R()*.776)*grid
    if(isOpening(x,z)||inCamp(x,z,9.5))continue
    const y=height(x,z)
    if(y<.67||y>112||trail(x,z)>.012)continue
    const b=biome(x,z),f=denseWood(x,z),t=R()
    const wet=b==='swamp',forest=b==='forest',ridge=b==='ridge'
    const chance=clamp((forest?.535:ridge?.097:wet?.34:.24)+.63*f,.008,.94)
    if(t>chance)continue
    const p=R()
    const kind=p<(wet?.71:forest?.284:ridge?.026:.225)?'palm':p<(forest?.805:wet?.864:ridge?.278:.54)?'cedar':'pine'
    const s=(.547+R()*.661)*(forest?1.19:ridge?.83:1)
    const fan=kind==='pine'&&!ridge&&noise(x*.047+8,z*.046+96)>(wet?-.532:forest?-.39:.045)
    plant(fan?'ginkgo':kind,x,z,s,s*(.861+R()*.348))
  }
  for(let i=0;i<5800;i++){
    const x=R()*1024-512,z=R()*1024-512,y=height(x,z)
    if(y<-.762||isOpening(x,z)||inCamp(x,z,10.2)||trail(x,z)>.15)continue
    const b=biome(x,z),ridge=b==='ridge',moss=b==='forest'||b==='swamp'
    const s=(.42+R()**2*1.52)*(ridge?1.65:1)
    const kind=ridge?'shard':R()<(moss?.84:.365)?'moss':'stone'
    plant(kind,x,z,s,s*(.71+.56*R()))
    const n=R()<.52?1+floor(R()*3):0
    for(let j=0;j<n;j++){
      const a=R()*TAU,d=s*(.83+.73*R()),u=x+sin(a)*d,v=z+cos(a)*d
      if(inCamp(u,v,9)||trail(u,v)>.19||isOpening(u,v))continue
      plant(kind,u,v,s*(.23+R()*.54))
    }
  }
  for(const [kind,x,z,size] of [
    ['cycad',-2.85,-11.77,.824],['fern',-.62,-11.73,1.18],['fern',1.28,-12.6,.62],
    ['fern',6.26,-12.18,1.23],['bush',6.92,-11.99,.83],['fern',-2.72,-6.79,.93],
    ['bush',-6.01,-5.7,.98],['palm',-15.39,-9.41,.84],['moss',-6.44,-9.82,1.02],
    ['stone',-1.27,-14.22,.84],['stone',-.53,-14.52,.38],['stone',-1.58,-13.68,.37],
    ['fern',.42,-12.64,.976],['fern',.44,-13.38,.755],['fern',-1.46,-6.14,1.036],
    ['bush',-.94,-13.73,.769],['bush',5.56,-8.1,.884],['fern',6.47,-8.43,1.06]
  ])plant(kind,x,z,size)
  // A sparse, persistent reed line on the opposite banks remains visible
  // through the binoculars after nearby individual blades have streamed out.
  for(let i=-136;i<136;i++)for(let j=-136;j<136;j++){
    const x=(i+R())*3.75,z=(j+R())*3.75,y=height(x,z)
    if(y<-.182||y>.904||isOpening(x,z)||inCamp(x,z,9.5)||trail(x,z)>.133)continue
    if(noise(x*.072,z*.073)<-.128||R()>.811)continue
    if(abs(height(x+.8,z)-y)>.29||abs(height(x,z+.83)-y)>.29)continue
    const size=.672+.683*R()
    plant('bank',x,z,size,.614+.701*R())
    if(R()>.457)continue
    for(let b=0;b<2;b++){
      const a=R()*TAU,d=.98+R()*1.42
      const u=x+cos(a)*d,v=z+sin(a)*d
      if(abs(height(u,v)-y)>.29||inCamp(u,v,9.5)||trail(u,v)>.13)continue
      plant('bank',u,v,size*(.58+.32*R()),.553+.561*R())
    }
  }
  return large
}

// Fixed seeds per patch keep cover, reeds and small flowers in the same
// places when returning to an area, even after fast travel.
function plantPatch(i,j){
  const R=rand(seedOf(i,j)),list=[]
  const ax=i*patch,az=j*patch
  if(ax>510||az>510||ax+patch< -510||az+patch< -510)return list
  for(let n=0;n<358;n++){
    const x=ax+R()*patch,z=az+R()*patch,y=height(x,z)
    if(y<-.448||inCamp(x,z,4.87))continue
    const verge=trail(x,z)
    if(verge>.06&&R()<verge*.997)continue
    const onBank=y>-.394&&y<.71
    const b=biome(x,z),wet=b==='swamp',forest=b==='forest',ridge=b==='ridge'
    const wood=denseWood(x,z)
    const cluster=noise(x*.237+74,z*.237-52),hue=noise(x*.073-64,z*.073+3)
    const meadow=noise(x*.139-63,z*.139+19)
    let kind='grass',r=1,g=1,c=1
    let size=.777+.493*R(), h=(.723+R()*.543)*(.927+.473*cluster-.226*meadow)
    const a=R(),inYard=inCamp(x,z,9),bright=.84+R()*.33
    if(onBank){
      if(a>.72||cluster<-.41||(!wet&&meadow<-.027))continue
      kind='reed';h=.688+.632*R()+.24*hue
    }else if(y<.1||ridge&&R()>.56+cluster*.362)continue
    else if(!inYard&&a<(.046+wood*.041+(forest?.078:wet?.032:0))&&verge<.11){
      if(isOpening(x,z))continue
      kind=R()<.59?'fern':R()<.57?'cycad':'bush'
      h=size*(.72+R()*.44)
    }else if(!inYard&&a>.938 && (cluster>.26||isOpening(x,z))&&verge<.3){
      kind=hue>.33||a>.976?'gold':'bloom'
      size=.677+R()*.59;h=size*(.678+R()*.43)
      if(kind==='bloom'){r=.479;g=.587;c=1.32}
    }else if(!inYard&&a>.751&&cluster>.063&&meadow>.145){
      kind='oats';h*=.923
    }else{
      if(inYard){h*=.4;if(R()>.52)continue}
      const dark=clamp(wood*.33+(forest?.198:wet?.085:0),0,.46)
      r=(.89+hue*.285+meadow*.137)*(1-dark)
      g=(.933+.07*meadow)*(1-dark*.47)
      c=(.837-.43*hue)*(1+dark*.3)
      if(ridge){r*=1.24;g*=.744;c*=.71}
      if(verge>.19)h*=1-verge*.77
      if(isOpening(x,z))h*=.894
    }
    if(bushes[kind]){const g=ridgeGlade(x,z);size*=1-.42*g;h*=1-.67*g}
    const fill=bright*(1-clamp(wood,0,1)*.178)
    piece(list,kind,x,y,z,size,h,R()*TAU,r*fill,g*fill,c*fill)
  }
  // Fist-sized stones cluster by trails, the water and scree.
  const rockSeed=rand(seedOf(i+42,j-916))
  for(let n=0;n<83;n++){
    const x=ax+rockSeed()*patch,z=az+rockSeed()*patch,y=height(x,z)
    if(y<-.089||inCamp(x,z,4.87))continue
    const verge=trail(x,z),ridge=biome(x,z)==='ridge',bank=y<1.04
    if(rockSeed()>(ridge?.63:bank?.55:.059+verge*.21))continue
    const s=(.081+rockSeed()**3*.067)*(ridge||bank?1.39:1)
    const v=.593+.639*rockSeed()
    piece(list,'pebble',x,y,z,s,s*(.42+.48*rockSeed()),rockSeed()*TAU,v,v,v)
    if(rockSeed()>.21||verge>.5)continue
    const dx=x+(rockSeed()-.5)*.49,dz=z+(rockSeed()-.5)*.49
    piece(list,'pebble',dx,height(dx,dz),dz,s*.44,s*.23,rockSeed()*TAU,v*.91,v*.89,v*.87)
  }
  return list
}

export function createFlora(scene,env){
  const group=new T.Group(),obstacles=[]
  group.name='Urspur · Vegetation'
  scene.add(group)
  const large=plantWorld(env,obstacles)
  const atlas=makeAtlas(env.quality??2)
  const {leaves,rock,meadow,shadow,animate}=makeMaterials(env,atlas)
  const layers={},all=[]
  for(const [k,near,mid,far,budgets] of batches){
    const mat=rocks[k]?rock:k==='bank'?meadow:trees[k]||bushes[k]?leaves:meadow
    const levels=budgets.map((cap,lod)=>layer(group,k,lod,cap,mat))
    if(mat!==rock){
      levels[0].mesh.customDepthMaterial=shadow
      if(trees[k])levels[1].mesh.customDepthMaterial=shadow
    }
    all.push(...levels)
    layers[k]={near,mid,far,levels}
  }
  let quality=env.quality??2,px=Infinity,pz=Infinity,dx=0,dz=0,dotLim=0,zoom=1,maxView=800
  const chunks=new Map(),view=new T.Vector3(),fixedCover=new Map()
  for(const p of large)if(bushes[p.kind]){
    const id=keyOf(floor(p.x/patch),floor(p.z/patch))
    if(!fixedCover.has(id))fixedCover.set(id,[])
    fixedCover.get(id).push(p)
  }
  function getPatch(i,j){
    const id=keyOf(i,j)
    let chunk=chunks.get(id)
    if(!chunk){
      const list=plantPatch(i,j)
      const foliage=fixedCover.get(id)
      chunk={i,j,list,cover:foliage?list.concat(foliage):list}
      chunks.set(id,chunk)
    }
    return chunk
  }

  function cover(x,z){
    let best=0
    for(let i=floor((x-2.6)/patch);i<=floor((x+2.6)/patch);i++){
      for(let j=floor((z-2.6)/patch);j<=floor((z+2.6)/patch);j++){
        for(const o of getPatch(i,j).cover){
          const d2=sq(x-o.x,z-o.z)
          const b=bushes[o.kind]
          if(b){
            const w=b*o.size
            best=max(best,smooth(w*w*1.65,.042,d2)*min(1,b*o.h*.876))
          }else if(o.kind==='reed')best=max(best,smooth(.74,.035,d2)*o.h*.655)
          else if(o.kind==='pebble')continue
          else if(d2<.179)best=max(best,o.h*.167)
        }
      }
    }
    return clamp(best)
  }

  function setQuality(level){
    quality=clamp(level|0,0,2);px=Infinity
    for(const k in layers){
      const l=layers[k]
      l.levels[0].mesh.castShadow=quality===2||!!(trees[k]||rocks[k]||bushes[k])
      l.levels[1].mesh.castShadow=quality===2&&!!trees[k]
      l.near2=(l.near*qscale[quality])**2
      l.mid2=(l.mid*qscale[quality])**2
      l.far2=(l.far*farScale[quality])**2
    }
  }

  function insert(o){
    const layer=layers[o.kind],x=o.x-px,z=o.z-pz,d2=x*x+z*z
    if(d2>layer.far2||d2>maxView*maxView)return
    // A tall tree just behind the player can still cast a shadow across the view.
    const allAround=quality===2&&trees[o.kind]?3600:900
    if(d2>allAround&&dx*x+dz*z+7<dotLim*Math.sqrt(d2))return
    // More detail only where magnification makes it visible. The grass
    // horizon and unzoomed peripheral geometry keep their normal budgets.
    let screen=d2
    if(zoom>1.16&&dx*x+dz*z>Math.sqrt(d2)*.84){
      screen/=trees[o.kind]||rocks[o.kind]?zoom:Math.min(1.728,zoom)
    }
    const lod=screen<layer.near2?0:screen<layer.mid2?1:2
    const fade=lod===2&&!trees[o.kind]?smooth(layer.far2,layer.far2*.485,d2):1
    if(fade>.027)layer.levels[lod].push(o,fade)
  }

  function update(dt,player,animals,wind){
    animate(dt,player,animals,wind)
    const x=player.x,z=player.z,camera=env.camera
    if(camera)camera.getWorldDirection(view)
    else view.set(0,1,0)
    const h=hypot(view.x,view.z),ux=h>.1?view.x/h:0,uz=h>.1?view.z/h:0
    const fov=camera?.fov||70
    const lim=h<.64?-1:cos(min(3.14,Math.atan(Math.tan(fov*DEG*.5)*(camera?.aspect||1.8))+.43+abs(view.y)*.87))
    const mag=clamp(.475/Math.tan(fov*DEG*.5),1,4.24)
    const down=Math.asin(clamp(-view.y))-fov*DEG*.5-.22
    const reach=down>.123?min(800,(92+(camera?.position?.y||0))/Math.tan(down)):800
    if(abs(maxView-reach)<38&&sq(px-x,pz-z)<1.17&&sq(dx-ux,dz-uz)<.033&&abs(dotLim-lim)<.077&&abs(zoom-mag)<.37)return
    zoom=mag;maxView=reach
    px=x;pz=z;dx=ux;dz=uz;dotLim=lim
    for(const layer of all)layer.mesh.count=0
    for(const o of large)insert(o)
    const u=floor(px/patch),v=floor(pz/patch),n=Math.ceil(91*farScale[quality]/patch)
    for(const [id,chunk] of chunks){
      if(abs(chunk.i-u)>n+1||abs(chunk.j-v)>n+1)chunks.delete(id)
    }
    for(let i=u-n;i<=u+n;i++)for(let j=v-n;j<=v+n;j++){
      const x=(i+.5)*patch-px,z=(j+.5)*patch-pz,d2=x*x+z*z
      if(d2>layers.cycad.far2+2000)continue
      if(d2>1681&&x*dx+z*dz+21<dotLim*Math.sqrt(d2))continue
      for(const o of getPatch(i,j).list)insert(o)
    }
    for(const layer of all)layer.commit()
  }
  setQuality(quality)
  return {update,obstacles,cover,setQuality}
}
