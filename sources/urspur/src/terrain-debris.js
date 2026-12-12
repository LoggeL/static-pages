import * as T from 'three'
import {rand,TAU,smooth,noise,geometry} from './math.js'

// Close relief becomes geometry where a low, oblique view would otherwise
// reveal the flat ground. Small items have no gameplay collision or ray casts.
function chip(){
  const p=[],c=[],ix=[]
  const n=7,edge=[1,.98,.89,1.08,.82,.86,1.04]
  for(let j=0;j<3;j++)for(let i=0;i<n;i++){
    const a=TAU*(i/n+.021*j),r=edge[i]*[1,.89,.53][j]
    const y=[-.26,.41,.8][j]+.16*Math.sin(1.7*i+.47*j)
    p.push(r*Math.cos(a)-.11*j,y,r*Math.sin(a)-.087*j)
    const b=[.19,.74,.98][j]*(.93+.18*Math.cos(4*a))
    c.push(b,b,b)
    if(j){
      const k=(j-1)*n+i,l=(j-1)*n+(i+1)%n
      ix.push(k,k+n,l,l,k+n,l+n)
    }
  }
  p.push(-.12,1,-.15);c.push(1,1,1)
  for(let i=0;i<n;i++)ix.push(3*n,2*n+(i+1)%n,2*n+i)
  return geometry(p,c,ix)
}
function leaflet(){
  const p=[],c=[],ix=[]
  for(let i=0;i<6;i++){
    const t=i/5,w=.025+.95*Math.sin(Math.PI*t)*(.75+.46*t),q=(t-.5)**2
    const spine=.11+q*1.12
    p.push(t*2-1,spine-.045,w,t*2-1,spine+.25,.03,t*2-1,spine+.22*t-.19,-w)
    const b=.65+.28*t
    c.push(b,b,b*.81,1,.95,.83,b*.84,b*.91,b*.71)
    const k=3*i
    if(i>0)ix.push(k-3,k,k-2,k-2,k,k+1,k-2,k+1,k-1,k-1,k+1,k+2)
  }
  return geometry(p,c,ix)
}
function twig(){
  const p=[],c=[],ix=[]
  for(const branch of [[[-1,.66,0,.92],[-.18,.5,.75,.73],[.55,.63,-.43,.49],[1,1.06,-.73,.34]],
                       [[-.2,.49,.79,.53],[.19,.84,2.52,.33],[.4,1.39,3.8,.18]]]){
    let k=p.length/3
    for(let i=0;i<branch.length;i++){
      const [x,y,z,r]=branch[i]
      p.push(x,y-r,z+r,x,y+r,z,x,y-r,z-r)
      c.push(.36,.34,.32,1,1,1,.35,.33,.32)
      if(i)for(let t=0;t<3;t++){
        const a=k-3+t,b=k-3+(t+1)%3
        ix.push(a,a+3,b,b,a+3,b+3)
      }
      k+=3
    }
  }
  return geometry(p,c,ix)
}
const rockColors=[0x86775f,0x765e4d,0xaa9575,0xa39a81,0x746e64,0xa38863]
const leafColors=[0x915327,0xcd8631,0x9c7228,0x7d7527,0x70552b,0x936b39]
const twigColors=[0x694323,0x413124,0x73543b,0x583a26]
const palettes=[rockColors,leafColors,twigColors].map(list=>list.map(x=>new T.Color(x)))
const unit=4
function cell(i,j,height,trail,biome){
  const r=rand(Math.imul(i,123572137)^Math.imul(j,652189133)^214571),list=[]
  const region=biome((i+.5)*unit,(j+.5)*unit)
  const forest=region==='forest',rock=region==='ridge',swamp=region==='swamp'
  const richness=noise(.3*i,.3*j)*.22
  for(let k=0;k<57;k++){
    const x=(i+r())*unit,z=(j+r())*unit,h=height(x,z)
    if(h<-.08||Math.abs(x)>511||Math.abs(z)>511)continue
    const path=trail(x,z),delta=noise(x*1.29,z*1.29)
    const gravel=.08+.21*path+(rock?.34:0)+(h<.97?.36:0)+richness*.56
    const fallen=(forest?.57:swamp?.41:rock?.064:.12)*(1-.68*path)*(1+.88*delta)
    const choice=r()
    const kind=choice<gravel?0:choice<gravel+fallen?1:choice<gravel+fallen+.044?2:-1
    if(kind===-1)continue
    const a=r()*TAU,u=Math.cos(a),v=Math.sin(a)
    const w=kind===0?.016+.058*r()**1.74:kind===1?.036+.054*r():.052+.05*r()
    const d=w*(kind===0?.39+.49*r():kind===1?.23+.32*r():.045+.059*r())
    const y=kind===0?d*(.43+.64*r()):kind===1?.018+r()*.02:d
    const gx=(height(x+w,z)-height(x-w,z))/(2*w)
    const gz=(height(x,z+d)-height(x,z-d))/(2*d)
    if(gx*gx+gz*gz>1.3)continue
    const palette=palettes[kind]
    const tone=palette[(r()*palette.length)|0].clone().multiplyScalar(.69+r()*.55)
    if(rock){tone.r*=1.24;tone.g*=.93;tone.b*=.79}
    if(swamp){tone.g*=1.04;tone.r*=.77}
    list.push({kind,x,h,z,gx,gz,u,v,w,d,y,tone})
  }
  return list
}

// Centered on the player, the small ambient occlusion field softens contact
// with the terrain below individual stones, even when sun shadows are off.
function contactMap(){
  const n=1024,span=40,scale=n/span
  const pixels=new Uint8Array(n*n).fill(255)
  const map=new T.DataTexture(pixels,n,n,T.RedFormat)
  map.minFilter=map.magFilter=T.LinearFilter
  map.name='Urspur · Bodenkontakt'
  map.needsUpdate=true
  const origin=new T.Vector2()
  function begin(x,z){
    // Pin texels to the world so a step never shifts a contact shadow.
    origin.set(Math.round(x*scale)/scale,Math.round(z*scale)/scale)
    pixels.fill(255)
    map.needsUpdate=true
  }
  function mark(o,size){
    const u=(o.x-origin.x)*scale+n*.5-.5,v=(o.z-origin.y)*scale+n*.5-.5
    const w=o.w*size*scale*(o.kind===0?1.66:1.26)+.5
    const d=o.d*size*scale*(o.kind===0?1.9:1.41)+.55
    const opacity=(o.kind===0?.77:o.kind===1?.56:.35)*size
    for(let y=Math.floor(v-w);y<=v+w;y++)for(let x=Math.floor(u-w);x<=u+w;x++){
      const a=((x-u)*o.u+(y-v)*o.v)/w,b=((x-u)*o.v-(y-v)*o.u)/d
      const t=1-a*a-b*b
      if(t>0)pixels[n*y+x]*=1-t*opacity
    }
  }
  return {map,origin,begin,mark}
}
export function createDebris(scene,env,height,trail,biome,maps){
  const group=new T.Group()
  group.name='Waldboden'
  scene.add(group)
  const ao=contactMap()
  const mat=new T.MeshStandardMaterial({roughness:.92,metalness:0,vertexColors:true,side:T.DoubleSide})
  env.decorate(mat,'ground-scatter',shader=>{
    shader.uniforms.uTinyRock={value:maps.rock}
    shader.vertexShader='attribute float kind; varying vec4 vItem; varying vec2 vOffset;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vItem=vec4(position,kind);
        vOffset=instanceMatrix[3].xz;
      `)
    shader.fragmentShader='varying vec4 vItem; varying vec2 vOffset; uniform sampler2D uTinyRock;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=vItem.xz*.1572+vItem.y*vec2(.036,.024)+vOffset*.192;
        vec4 grit=texture2D(uTinyRock,st);
        float speck=clamp(.97+(grit.b-.47)*1.72,.44,1.63);
        if(vItem.w<.5){
          diffuseColor.rgb*=speck;
          diffuseColor.rgb+=vec3(.012,.009,.006)*smoothstep(.48,.82,grit.a);
        }else if(vItem.w<1.5){
          float rib=abs(vItem.z-.03);
          float detail=pow(.5+.5*cos(vItem.x*27.-rib*4.8),6.);
          float stripe=1.-smoothstep(.009,.051,rib);
          diffuseColor.rgb*=(.86+.25*stripe+.12*detail)*mix(1.,speck,.47);
        }else{
          diffuseColor.rgb*=mix(1.,speck,.77)*(.96+.12*sin(vItem.x*57.));
        }
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*vec3(grit.r-.5,0.,grit.g-.5)*(vItem.w<.5?.96:.44));
      `)
  })
  const sets=[chip(),leaflet(),twig()].map((g,i)=>{
    g.setAttribute('kind',new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i),1))
    const cap=[2400,2650,510][i]
    const m=new T.InstancedMesh(g,mat,cap)
    m.name=['Kiesel','Falllaub','Zweige'][i]
    m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cap*3),3)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.instanceColor.setUsage(T.DynamicDrawUsage)
    m.receiveShadow=true
    m.frustumCulled=false
    m.raycast=()=>{}
    m.count=0
    group.add(m)
    return m
  })
  const chunks=new Map()
  let prevX=Infinity,prevZ=Infinity,quality=-1
  const update=(dt,player)=>{
    const x=player.x,z=player.z,q=env.quality??2
    if((prevX-x)**2+(prevZ-z)**2<.56&&quality===q)return
    prevX=x;prevZ=z;quality=q
    group.visible=q>0
    if(!group.visible)return
    ao.begin(x,z)
    const far=q===2?16:9
    for(const layer of sets)layer.count=0
    const tx=Math.floor(x/unit),tz=Math.floor(z/unit),extent=Math.ceil(far/unit)
    for(const [key,c] of chunks){
      if(Math.abs(c.i-tx)>extent+1||Math.abs(c.j-tz)>extent+1)chunks.delete(key)
    }
    for(let j=tz-extent;j<=tz+extent;j++)for(let i=tx-extent;i<=tx+extent;i++){
      const key=i+1024*j
      let g=chunks.get(key)
      if(!g){
        g={i,j,items:cell(i,j,height,trail,biome)}
        chunks.set(key,g)
      }
      for(const o of g.items){
        const dist=(x-o.x)**2+(z-o.z)**2
        if(dist>far*far)continue
        const fade=1-smooth(far*far*.52,far*far,dist)
        if(fade<.08)continue
        const m=sets[o.kind]
        if(m.count>=m.instanceMatrix.count)continue
        const a=m.instanceMatrix.array,k=m.count*16
        const w=o.w*fade,d=o.d*fade,y=o.y*fade
        // Tangent frame measured directly on the same triangles as tracks.
        a[k]=w*o.u;a[k+1]=w*(o.gx*o.u+o.gz*o.v);a[k+2]=w*o.v
        a[k+4]=-y*o.gx;a[k+5]=y;a[k+6]=-y*o.gz
        a[k+8]=-d*o.v;a[k+9]=d*(o.gz*o.u-o.gx*o.v);a[k+10]=d*o.u
        a[k+12]=o.x;a[k+13]=o.h+.001;a[k+14]=o.z;a[k+15]=1
        o.tone.toArray(m.instanceColor.array,m.count*3)
        m.count++
        ao.mark(o,fade)
      }
    }
    for(const m of sets){
      for(const buffer of [m.instanceMatrix,m.instanceColor]){
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0,m.count*buffer.itemSize)
        buffer.needsUpdate=true
      }
    }
  }
  update(0,env.camera?.position||{x:0,z:0})
  return {ao,update,group}
}
