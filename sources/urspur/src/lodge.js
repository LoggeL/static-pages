import * as T from 'three'
import {rand,TAU,PI,col,sphereTexture} from './math.js'
import {lodgeAtlas,podiumSurface} from './lodge-textures.js'

const white=[1004,505,0,0],planks=[6,493,494,512],block=[518,494,242,512],banner=[1011,530,-236,461]
const wood=0x9a795c, cream=0xffefb7, brass=0xcb964a, glow=0xffd595, slate=0x29302e, black=0x101718
const point=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r]
const brush=new T.BoxGeometry()
// Geometry is batched by finish, so all of the windows, rafters and wall
// fixtures render together. Every section is built in its own local frame.
class Batch{
  p=[];c=[];uv=[];i=[];cs=1;sn=0
  face(a){this.cs=Math.cos(a);this.sn=Math.sin(a)}
  vertex(x,y,z,tint,u,v,tex){
    this.p.push(x*this.cs+z*this.sn,y,z*this.cs-x*this.sn)
    this.c.push(tint.r,tint.g,tint.b)
    this.uv.push((tex[0]+u*tex[2])/1024,1-(tex[1]+v*tex[3])/1024)
  }
  quad(a,b,c,d,paint,tex=white,lower=paint){
    const n=this.p.length/3,one=col(paint),two=col(lower)
    this.vertex(...a,one,0,0,tex);this.vertex(...b,one,1,0,tex)
    this.vertex(...c,two,1,1,tex);this.vertex(...d,two,0,1,tex)
    this.i.push(n,n+2,n+1,n,n+3,n+2)
  }
  wall(x,y,z,w,h,paint,tex=white,lower=paint){
    this.quad([x-w/2,y+h/2,z],[x+w/2,y+h/2,z],[x+w/2,y-h/2,z],[x-w/2,y-h/2,z],paint,tex,lower)
  }
  box(x,y,z,w,h,d,paint,tex=white,roll=0,pitch=0){
    const n=this.p.length/3,{position,uv}=brush.attributes
    const a=Math.cos(roll),b=Math.sin(roll),c=Math.cos(pitch),s=Math.sin(pitch)
    const tint=col(paint)
    for(let i=0;i<24;i++){
      const u=position.getX(i)*w,v=position.getY(i)*h,l=position.getZ(i)*d
      const t=v*c-l*s
      const f=[.63,.88,1.22,.47,.68,1][i>>2]
      this.vertex(x+u*a-t*b,y+u*b+t*a,z+l*c+v*s,tint.clone().multiplyScalar(f),uv.getX(i),1-uv.getY(i),tex)
    }
    for(const i of brush.index.array)this.i.push(i+n)
  }
  rim(r,y,r2,y2,paint,lower=paint,n=160,tex=white){
    for(let j=0;j<n;j++){
      const a=TAU*j/n,b=TAU*(j+1)/n
      this.quad(point(a,r,y),point(b,r,y),point(b,r2,y2),point(a,r2,y2),paint,tex,lower)
    }
  }
  mesh(scene,mat){
    const g=new T.BufferGeometry()
    g.setIndex(this.i)
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,mat)
    scene.add(mesh)
    return mesh
  }
}
function podium(scene,lit,metal,halos){
  const disc=new T.Mesh(new T.CircleGeometry(4,160),new T.MeshStandardMaterial({
    map:podiumSurface(),roughness:.884,metalness:.278
  }))
  disc.rotation.x=-PI/2;disc.receiveShadow=true;scene.add(disc)
  const base=new Batch()
  // Solid cast plinth with a shallow bevel, recessed light wells, brass
  // collars, and a milled, fluted kick plate.
  base.rim(4.244,-.97,4.244,-.816,black,slate)
  base.rim(4.244,-.816,4.07,-.743,0x423930,0x857051)
  base.rim(4.07,-.743,4.07,-.711,brass)
  base.rim(4.07,-.711,3.98,-.643,black)
  base.rim(3.98,-.643,3.98,-.242,0x1e2926,0x3e4b45)
  base.rim(3.98,-.242,4.087,-.194,black,0x59432b)
  base.rim(4.087,-.194,4.087,-.121,0x715235,brass)
  base.rim(4.087,-.121,4.087,-.058,slate,0x4c4940)
  base.rim(4.087,-.058,3.998,.001,0x946027,0xe6b875)
  metal.rim(4.11,-.757,4.11,-.713,brass)
  metal.rim(4.095,-.213,4.095,-.172,brass)
  lit.rim(4.092,-.102,4.092,-.084,0xffcb74)
  lit.rim(3.994,-.63,3.994,-.599,0xe29d48)
  lit.rim(3.915,.004,3.897,.004,0xffda8b)
  metal.rim(3.837,.004,3.82,.004,brass)
  metal.rim(3.267,.003,3.259,.003,0xa37e47)
  for(let j=0;j<120;j++){
    const a=TAU*j/120
    metal.face(a);base.face(a);lit.face(a);halos.face(a)
    if(j%10===0){
      base.box(0,-.421,4.003,.679,.332,.084,0x80562e)
      base.box(0,-.421,4.05,.604,.272,.024,black)
      for(let k=-2;k<=2;k++)lit.box(k*.084,-.421,4.071,.041,.108,.023,k===0?cream:0xc08338)
      for(const s of [-1,1])metal.box(s*.274,-.421,4.068,.022,.022,.021,brass)
      halos.wall(0,-.421,4.105,.96,.58,0xb36214,[0,0,1024,1024])
    }else if(j%10!==1&&j%10!==9){
      base.box(0,-.425,3.996,.054,.352,.051,0x45524b)
      metal.box(0,-.327,4.027,.049,.041,.012,brass)
    }
    if(j%5===0){
      base.box(0,.006,3.764,.149,.013,.064,0x171b18)
      lit.box(0,.016,3.764,.102,.008,.029,0xf7cb77)
    }
  }
  metal.face(0);lit.face(0);halos.face(0)
  const mesh=base.mesh(scene,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.receiveShadow=true
}
function rotunda(scene,lit,halos,atlas){
  const hall=new Batch(),rng=rand(184)
  const count=16,R=18.222,floor=-.947
  const b=R*Math.tan(PI/count)
  const plank=i=>[0,491+65*(i%8),502,59]
  // Wood floor, split into radial courses. The reflected colours are baked
  // into the boards, avoiding a second pass through the display model.
  for(let i=0;i<80;i++){
    const a=(i-.5)*TAU/80,c=(i+.5)*TAU/80
    for(let j=0;j<6;j++){
      const r=4.2+j*2.636,t=r+2.629
      const fall=(r-4.2)/16
      const color=col(0x655a53).multiplyScalar(.79+.28*rng())
      hall.quad(point(a,r,floor),point(a,t,floor),point(c,t,floor),point(c,r,floor),
        color.clone().multiplyScalar(.79+.69*fall),plank((i+j)%8),color.clone().multiplyScalar(.73+.64*fall))
    }
  }
  for(const [x,w,t] of [[4.275,.12,black],[4.43,.041,0xbe9352],[4.52,.022,0x8e7045],[5.41,.023,0xb58a4d],
    [5.55,.053,0x413526],[8.46,.107,0x1f2925],[8.53,.031,0x816344],[14.61,.14,0x231e1a],[14.77,.061,0x916a3e]]){
    hall.rim(x,-.936,x+w,-.936,t)
  }
  for(let i=0;i<32;i++){
    const a=i*TAU/32
    hall.face(a);halos.face(a);lit.face(a)
    for(let j of [-1,1])hall.box(.204*j,-.933,4.963,.021,.012,.82,0x7d653e,white,0)
    hall.box(0,-.916,4.944,.323,.039,.505,0x5c4b35)
    hall.box(0,-.894,4.937,.285,.019,.443,black)
    if(i%2===0){
      lit.box(0,-.876,4.935,.144,.019,.321,0xffc767)
      halos.quad([-.664,-.872,4.1],[.664,-.872,4.1],[.664,-.872,5.935],[-.664,-.872,5.935],0xa6671e,[0,0,1024,1024])
    }else for(let j=-1;j<2;j++)hall.box(0,-.88,4.934+.094*j,.204,.014,.025,0x86704a)
  }
  const lens=[0,0,1024,1024]
  for(let k=0;k<count;k++){
    const a=k*TAU/count
    hall.face(a);halos.face(a);lit.face(a)
    const window=k%4!==1
    hall.wall(0,5.52,R+.065,2*b+.045,12.987,0x4d4644,planks,0x1e2022)
    hall.wall(0,.239,R,2*b+.042,2.38,0x9a765c,block,0x343b37)
    hall.box(0,1.448,R-.123,2*b+.01,.195,.437,wood,plank(2))
    hall.box(0,1.306,R-.188,2*b+.01,.047,.29,0x956636)
    hall.box(0,-.723,R-.077,2*b,.429,.452,0x4e3e32,plank(4))
    hall.box(0,-.447,R-.203,2*b,.054,.093,0x89633e)
    for(let j of [-1,1]){
      hall.box(j*2.351,-.226,R-.32,.746,.334,.11,0x352e25)
      for(let m=-2;m<3;m++)hall.box(j*2.351+m*.118,-.226,R-.382,.066,.247,.034,0x141c1a)
      hall.box(j*2.351,-.039,R-.393,.748,.029,.045,0x926435)
    }
    hall.box(0,8.107,R-.089,2*b+.05,.399,.487,wood,plank(3))
    hall.box(0,7.877,R-.14,2*b+.03,.075,.319,0x926939)
    if(window){
      hall.wall(0,4.711,R-.08,6.097,6.236,0x141d20)
      const off=(k%4)*239
      hall.wall(0,4.677,R-.096,5.753,6.116,0xabc0cb,[off,1,286,479],0x869b98)
      for(let j=-2;j<=2;j++){
        hall.box(j*1.429,4.661,R-.161,j%2?.081:.137,6.372,.113,0x372f26)
        hall.box(j*1.429-.066,4.661,R-.202,.018,6.351,.026,0x8f7045)
      }
      for(let h of [1.617,2.12,5.671,7.159,7.72])hall.box(0,h,R-.179,5.817,.085,.117,0x392d23)
      for(let j of [-1,1]){
        hall.box(j*1.471,6.487,R-.224,3.313,.093,.149,0x463628,plank(4),-j*.498)
        hall.box(j*2.93,4.716,R-.115,.128,6.307,.223,wood,plank(2))
      }
    }else{
      hall.wall(0,4.681,R-.051,5.625,6.173,0x615145,block,0x302b23)
      for(let j of [-1,1]){
        hall.box(j*1.616,4.676,R-.159,.107,6.242,.266,0x6a4624)
        hall.box(j*2.564,4.694,R-.14,.285,6.375,.341,0x63432a,planks)
      }
      hall.box(0,7.575,R-.424,3.739,.102,.119,0xbc8a44)
      for(let j of [-1,1])hall.box(j*1.889,7.575,R-.424,.12,.204,.206,brass)
      hall.wall(0,4.914,R-.448,2.893,5.287,0xeccf99,banner,0xa89b80)
      for(const j of [-1,1]){
        hall.quad([j*1.445,2.271,R-.449],[0,2.271,R-.449],[0,2.269,R-.448],[j*1.445,1.875,R-.449],0x21332e)
        hall.box(j*.718,2.089,R-.477,1.471,.036,.059,0x977446,white,-j*.266)
      }
      for(let j=-2;j<=2;j++)hall.box(j*.594,7.579,R-.479,.138,.218,.099,0x7b552f)
      halos.wall(0,6.415,R-.496,5.364,5.413,0x8d531b,lens)
    }
    // Propped beams at the windows, and warm, shielded wall lanterns.
    const x=-b+.043
    hall.box(x,4.753,R-.246,.674,11.311,.81,0xa07957,planks)
    hall.box(x,3.633,R-.69,.247,8.633,.107,wood,plank(5))
    hall.box(x,.13,R-.384,.989,2.213,1.141,0x826550,block)
    for(let h of [1.211,1.468,6.893,7.258,8.524]){
      hall.box(x,h,R-.34,.933,.147,1.086,0x463629)
      hall.box(x,h+.027,R-.91,.857,.053,.074,0x956234)
    }
    for(let j of [-1,1])hall.box(j*(b-1.189),7.705,R-.806,3.558,.271,.33,0x785531,plank(4),j*-.789)
    hall.box(x,3.527,R-.805,.422,1.998,.227,0x372921)
    hall.box(x,3.527,R-1.052,.368,1.142,.347,0x70502f)
    for(let h of [2.904,4.147])hall.box(x,h,R-1.147,.276,.047,.236,0xb18448)
    for(let j of [-1,1])hall.box(x+j*.128,3.527,R-1.308,.028,1.012,.037,0x855936)
    lit.box(x,3.527,R-1.244,.169,.88,.134,glow)
    for(let j of [-1,1])hall.box(x,3.527+j*.515,R-1.207,.414,.114,.388,0x714b24)
    halos.wall(x,3.527,R-1.399,2.931,4.259,0xf9a348,lens)
    halos.wall(x,3.527,R-1.351,.822,2.216,0xe39c4c,lens)
    for(let [w,tint] of [[2.088,0x643e1e],[.521,0x82511f]]){
      halos.quad([x-w,-.921,3.821],[x+w,-.921,3.821],[x+w,-.921,18.066],[x-w,-.921,18.066],tint,lens)
    }
    // Stone ridge, heavy ceiling beams and upturned spot housings.
    hall.box(0,11.981,9.094,.578,.679,19.926,0x6e4a31,planks,0,.259)
    hall.box(0,9.12,R-1.78,.759,1.236,.713,0x453526)
    hall.box(0,8.373,R-1.862,.622,.489,.745,0x30261e,white,0,.388)
    lit.box(0,8.252,R-2.187,.48,.141,.182,glow)
    halos.wall(0,8.23,R-2.341,3.4,2.183,0xeaa051,lens)
    hall.quad([-.004,14.418,0],[.004,14.418,0],[b+.65,9.799,R+1],[-b-.65,9.799,R+1],0x49352b,planks,0x362b26)
  }
  hall.face(0);halos.face(0);lit.face(0)
  hall.mesh(scene,new T.MeshBasicMaterial({map:atlas,vertexColors:true,side:T.DoubleSide}))
}
export function createLodge(scene){
  scene.background=col(0x121f22)
  scene.fog=new T.Fog(0x182529,13.6,49)
  const key=new T.DirectionalLight(0xffedce,3.45)
  key.position.set(4.2,6.867,4.897)
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{left:-4.6,right:4.6,bottom:-4.61,top:4.61,near:.6,far:18})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias=-.000165;key.shadow.normalBias=.011;key.shadow.radius=1.8
  const rim=new T.DirectionalLight(0x9adeff,2.715)
  rim.position.set(-5.4,3.77,-1.7)
  const side=new T.DirectionalLight(0xffc479,.654)
  side.position.set(1.33,1.041,-3.967)
  scene.add(key,key.target,rim,side,new T.HemisphereLight(0xe4f6ff,0xe5bc94,1.655))
  const lit=new Batch(),metal=new Batch(),halos=new Batch()
  podium(scene,lit,metal,halos)
  rotunda(scene,lit,halos,lodgeAtlas())
  lit.mesh(scene,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  metal.mesh(scene,new T.MeshStandardMaterial({vertexColors:true,metalness:.512,roughness:.318,side:T.DoubleSide}))
  const soft=sphereTexture(2.38,64)
  const warm=halos.mesh(scene,new T.MeshBasicMaterial({
    vertexColors:true,map:soft,transparent:true,opacity:.573,depthWrite:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,fog:false,forceSinglePass:true
  }))
  const rng=rand(887),dustGeom=new T.BufferGeometry(),pts=[],tints=[]
  for(let i=0;i<292;i++){
    const a=rng()*TAU,r=i<162?1.38+2.958*rng():15.31+1.41*rng(),v=.104+.53*rng()**2
    pts.push(Math.sin(a)*r,rng()*8,Math.cos(a)*r)
    tints.push(v,v*.758,v*.475)
  }
  dustGeom.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  dustGeom.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  const dust=new T.Points(dustGeom,new T.PointsMaterial({vertexColors:true,map:soft,transparent:true,opacity:.592,
    depthWrite:false,size:.052,blending:T.AdditiveBlending}))
  scene.add(dust)
  return {update(time=0){
    dust.rotation.y=time*.0131
    dust.position.y=.289*Math.sin(time*.457)
    warm.material.opacity=.562+.014*Math.sin(time*1.37)
  }}
}
