import * as T from 'three'
import {camps,height} from './terrain.js'
import {print,campAtlas} from './camps-atlas.js'
import {rand,TAU,PI,v3,col,mix,clamp,sphereTexture} from './math.js'

// The furnishings are built once. There is one draw for the silhouette and
// one for all close-up detail, including the lettering and fabric patterns.
const boxGeometry=new T.BoxGeometry(),stoneGeometry=new T.IcosahedronGeometry(1,0)
const cylinders=new Map()
const up=v3(0,1,0),identity=new T.Matrix4(),vec=v3()
const q=new T.Quaternion(),m=new T.Matrix4(),center=v3(),size=v3(),euler=new T.Euler()
const wood=0xb57b46,oak=0xd0995b,steel=0x657376,iron=0x364244,coal=0x1e2b2e,rope=0xe0bb76,
  gold=0xffb737,ivory=0xffedcd,canvas=0x37534c,green=0x64795d,red=0xc65736,dusk=0x172221
const ash=0x50443d
function frame(x=0,y=0,z=0,a=0){
  return new T.Matrix4().makeRotationY(a).setPosition(x,y,z)
}
class Batch {
  p=[]; uv=[]; c=[]; ind=[]; f=identity
  at(f=identity){this.f=f;return this}
  part(geo,color,atlas=print.white){
    const {position:p,uv}=geo.attributes, n=this.p.length/3, tint=col(color)
    m.premultiply(this.f)
    for(let i=0;i<p.count;i++){
      vec.fromBufferAttribute(p,i).applyMatrix4(m)
      this.p.push(vec.x,vec.y,vec.z)
      this.c.push(tint.r,tint.g,tint.b)
      this.uv.push((atlas[0]+uv.getX(i)*atlas[2])/1024,1-(atlas[1]+(1-uv.getY(i))*atlas[3])/1024)
    }
    const ids=geo.index?.array
    if(ids)for(let i=0;i<ids.length;i++)this.ind.push(n+ids[i])
    else for(let i=0;i<p.count;i++)this.ind.push(n+i)
  }
  box(x,y,z,w,h,d,c,ry=0,rx=0,rz=0,tex){
    q.setFromEuler(euler.set(rx,ry,rz,'YXZ'))
    m.compose(center.set(x,y,z),q,size.set(w,h,d))
    this.part(boxGeometry,c,tex)
  }
  log(a,b,r,c,segments=7,tip=1){
    const k=segments*100+Math.floor(tip*20)
    if(!cylinders.has(k))cylinders.set(k,new T.CylinderGeometry(tip,1,1,segments))
    this.bar(a,b,r,r,c,cylinders.get(k))
  }
  bar(a,b,w,d,c,geo=boxGeometry,tex){
    vec.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const length=vec.length()
    if(length<.0001)return
    q.setFromUnitVectors(up,vec.divideScalar(length))
    center.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
    m.compose(center,q,size.set(w,length,d))
    this.part(geo,c,tex)
  }
  rock(x,y,z,w,h,d,c,a=0){
    m.compose(center.set(x,y,z),q.setFromEuler(euler.set(.16,a,.37)),size.set(w,h,d))
    this.part(stoneGeometry,c)
  }
  vertex(p,tint,u,v,atlas){
    vec.fromArray(p).applyMatrix4(this.f)
    this.p.push(vec.x,vec.y,vec.z)
    this.c.push(tint.r,tint.g,tint.b)
    this.uv.push((atlas[0]+u*atlas[2])/1024,1-(atlas[1]+v*atlas[3])/1024)
  }
  // Corners in reading order around the edges of a printed panel.
  panel(a,b,c,d,color,atlas=print.white){
    const n=this.p.length/3,tint=col(color)
    this.vertex(a,tint,0,0,atlas);this.vertex(b,tint,1,0,atlas)
    this.vertex(c,tint,1,1,atlas);this.vertex(d,tint,0,1,atlas)
    this.ind.push(n,n+2,n+1,n,n+3,n+2)
  }
  label(x,y,z,w,h,tex,c=0xffffff){
    this.panel([x-w/2,y+h/2,z],[x+w/2,y+h/2,z],[x+w/2,y-h/2,z],[x-w/2,y-h/2,z],c,tex)
  }
  cloth(cols,rows,fn,color,atlas=print.canvas){
    const tint=col(color)
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const n=this.p.length/3,u=i/cols,v=j/rows
      const vertex=fn(u,v)
      this.vertex(vertex,vertex[3]?tint.clone().multiplyScalar(vertex[3]):tint,u,v,atlas)
      if(i<cols&&j<rows)this.ind.push(n,n+cols+2,n+1,n,n+cols+1,n+cols+2)
    }
  }
  geo(){
    const geo=new T.BufferGeometry()
    geo.setIndex(this.ind)
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geo.computeVertexNormals()
    // BufferAttributes own typed copies. Release the construction arrays.
    this.p.length=this.c.length=this.ind.length=this.uv.length=0
    return geo
  }
  add(group,mat,cast=false,receive=false){
    const mesh=new T.Mesh(this.geo(),mat)
    mesh.castShadow=cast;mesh.receiveShadow=receive
    group.add(mesh)
    return mesh
  }
}
function composeCamp(camp,i,scene,env,obstacles,materials,towers,fires){
  const random=rand(420+i),group=new T.Group()
  const yaw=[Math.atan2(7,-12),1.72,-.83,-2.16,2.1][i]
  const y=height(camp.x,camp.z),cs=Math.cos(yaw),sn=Math.sin(yaw)
  const base=new Batch(),detail=new Batch(),glow=new Batch(),shade=new Batch(),cloth=new Batch()
  const lamps=[]
  const ink=[0x3e5b4e,0x44615d,0x5d5547,0x435f65,0x566749][i]
  // Place the main tent and fire around the clear approaches from each trail.
  const [FX,FZ,benchX,benchZ,benchAngle,rackX,rackZ]=[
    [-3.23,-.19,-4.85,.126,1.291,-2.36,3.713],
    [3.2,1.42,4.677,1.811,-1.26,4.19,3.373],
    [-3.364,-.014,-4.949,.222,1.423,-5.346,2.112],
    [-3.113,-.81,-4.87,-.031,1.464,-2.284,4.058],
    [-3.11,1.629,-4.712,1.891,1.271,-3.35,3.12]
  ][i]
  const tentAngle=[0,1.31,.13,-.078,-1.43][i]
  group.position.set(camp.x,y,camp.z)
  group.rotation.y=yaw
  group.name='Lager · '+camp.name
  scene.add(group)
  const world=(x,z)=>[camp.x+x*cs+z*sn,camp.z-x*sn+z*cs]
  const floor=(x,z)=>height(...world(x,z))-y
  const block=(x,z,r,h)=>{
    const [wx,wz]=world(x,z)
    obstacles.push({x:wx,z:wz,r,h})
  }
  function shadow(x,z,w,d,opacity=.67,a=0){
    const u=Math.cos(a),v=Math.sin(a)
    shade.cloth(2,2,(s,t)=>{
      const xx=x+w*(s-.5)*u+d*(t-.5)*v, zz=z+d*(t-.5)*u-w*(s-.5)*v
      return [xx,floor(xx,zz)+.019,zz]
    },col(0xffffff).multiplyScalar(1-opacity),[0,0,1024,1024])
  }
  function at(...args){
    const f=args.length?frame(...args):identity
    for(const g of [base,detail,glow,cloth])g.at(f)
  }
  function lamp(x,y,z,s=1){
    const h=.14*s
    detail.log([x,y-h,z],[x,y+h,z],s*.091,coal,7)
    glow.log([x,y-h*.72,z],[x,y+h*.63,z],s*.098,0xffd184,7)
    detail.log([x,y+h*.65,z],[x,y+h,z],s*.152,iron,7,.54)
    detail.log([x,y-h,z],[x,y-h*.7,z],s*.111,gold,7)
    for(let j=0;j<4;j++){
      const xx=x+s*.095*Math.cos(j*PI/2),zz=z+s*.095*Math.sin(j*PI/2)
      detail.log([xx,y-h*.77,zz],[xx,y+h*.65,zz],s*.009,iron,4)
    }
    lamps.push(v3(x,y,z).applyMatrix4(detail.f))
  }
  function chest(x,y,z,w,a,c,solid=true){
    at(x,y,z,a)
    const h=w*.54,d=w*.62
    base.box(0,h*.46,0,w,h*.88,d,c)
    detail.box(0,h*.79,0,w*1.012,h*.067,d*1.012,coal)
    base.box(0,h*.92,0,w*1.02,h*.16,d*1.037,c)
    for(let j of [-1,1]){
      for(let k of [-1,1])detail.box(w*j*.451,h/2,d*k*.447,.115*w,h*1.03,d*.143,iron)
      detail.box(w*j*.287,h*.76,d*.519,w*.092,h*.279,.024,steel)
      detail.box(w*j*.287,h*.76,d*.542,w*.06,h*.099,.018,coal)
      detail.box(w*j*.511,h*.533,0,.03,h*.17,d*.42,coal)
      detail.box(w*j*.526,h*.554,0,.03,h*.075,d*.325,steel)
      detail.box(w*j*.225,h*1.007,0,w*.057,h*.033,d*.764,iron)
    }
    detail.label(0,h*.476,d*.504,w*.349,w*.087,print.plate)
    at()
    if(y<.1)shadow(x,z,w*1.9,w*1.54,.9,a)
    if(solid)block(x,z,w*.5,y+h)
  }

  // Raised spruce platform and four bent aluminium ribs with individual
  // canvas bays. The front opening is a recessed, warm-lit vestibule.
  function shelter(){
    const ux=Math.sin(tentAngle),uz=Math.cos(tentAngle)
    const tentBlock=(x,z,r,h)=>block(x*uz+z*ux,z*uz-x*ux,r,h)
    at(0,0,0,tentAngle)
    shadow(-4.36*ux,-4.36*uz,7.9,6.65,.96,tentAngle)
    base.box(0,.045,-4.475,5.08,.22,3.98,0x61462e)
    for(let k=0;k<15;k++)base.box(0,.147,-2.613-k*.265,5.08,.086,.254,
      col(oak).multiplyScalar(.73+random()*.32),0,0,0,print.wood)
    const wf=2.44
    function arch(t,z,sag=0){
      const a=PI*t, crest=Math.sin(a)
      return [-Math.cos(a)*(wf-sag*.42),.18+Math.max(0,crest)**.72*2.52-sag*(.15+.85*crest),z]
    }
    function rib(z,r,c){
      for(let k=0;k<18;k++)base.log(arch(k/18,z),arch((k+1)/18,z),r,c,5)
    }
    for(let j=0;j<3;j++){
      const z=-2.71-1.203*j
      base.cloth(26,7,(u,v)=>{
        const a=Math.sin(v*PI),h=Math.sin(u*PI)
        const point=arch(u,z-v*1.203,a*(.061+.028*Math.cos(49*u+v*1.3)))
        point[3]=(.47+.53*Math.min(1,h*2.41))*(1-.09*a)
        return point
      },j===1?ink:canvas)
      for(let side of [-1,1]){
        function onSide(theta,v,offset){
          const u=side<0?theta:1-theta
          const a=Math.sin(v*PI),p=arch(u,z-v*1.203,a*(.061+.028*Math.cos(49*u+v*1.3)))
          p[0]+=side*offset;p[1]+=.55*offset
          return p
        }
        base.cloth(2,7,(u,v)=>onSide(.151+u*.02,.042+.916*v,.012),gold)
        if(j===1)detail.cloth(9,4,(u,v)=>onSide(.132-.079*v,.114+.772*u,.039),0xffffff,print.glass)
        else{
          for(const k of [.137,.863])detail.log(onSide(.037,k,.018),onSide(.074,k,.016),.021,iron,5)
          detail.log(onSide(.059,.137,.025),onSide(.059,.863,.025),.018,iron,5)
        }
      }
      rib(z,.048,j===0?gold:iron)
      if(j===0||j===2)rib(z-.079,.031,0x8c7446)
    }
    rib(-6.326,.054,coal)
    // Flat rear panel and doors, tucked flaps and two glass-fibre poles.
    for(let j=0;j<18;j++){
      const a=arch(j/18,-6.32),b=arch((j+1)/18,-6.32)
      base.panel(a,b,[b[0],.17,b[2]],[a[0],.17,a[2]],j===3||j===14?gold:ink,print.canvas)
    }
    base.box(0,1.22,-3.277,2.56,2.24,.099,dusk)
    base.box(0,.204,-2.886,1.642,.028,.683,0x665339,0,0,0,print.canvas)
    for(let n=0;n<12;n++)detail.box(0,.225,-3.13+n*.047,1.512,.013,.018,0x3c3930)
    base.box(0,1.242,-3.207,1.87,2.184,.084,0x8c6536)
    for(let side of [-1,1]){
      base.box(side*.456,1.245,-3.153,.887,2.11,.042,0x9d713b,0,0,0,print.canvas)
      glow.box(side*.465,1.604,-3.126,.572,.459,.018,0xffb24f)
      for(let h of [1.435,1.604,1.773])detail.box(side*.465,h,-3.109,.593,.026,.023,0x654927)
      for(let w of [.334,.594])detail.box(side*w,1.604,-3.106,.02,.459,.018,0x654927)
      for(const h of [.48,1.138,2.013]){
        detail.box(side*.837,h,-3.117,.141,.064,.037,iron)
        detail.log([side*.837,h,-3.074],[side*.837,h,-3.108],.013,steel,6)
      }
      detail.box(side*.086,1.11,-3.108,.088,.386,.034,0x664322)
      detail.log([side*.086,.965,-3.041],[side*.086,1.257,-3.041],.022,steel,7)
      for(const h of [.974,1.249])detail.log([side*.086,h,-3.039],[side*.086,h,-3.097],.026,iron,7)
      for(const x of [.167,.767])detail.box(side*x,1.604,-3.106,.037,.528,.046,0x604329)
      for(const h of [1.357,1.851])detail.box(side*.462,h,-3.107,.638,.052,.045,0x654927)
      for(let j=0;j<9;j++){
        const a=arch(j/18,-2.716),b=arch((j+1)/18,-2.716)
        a[0]*=side;b[0]*=side
        const edge=p=>Math.abs(p[0])<1.014?2.287:.179
        const pa=[a[0],edge(a),-2.716],pb=[b[0],edge(b),-2.716]
        base.panel(a,b,pb,pa,j===2?gold:ink,print.canvas)
      }
      base.cloth(6,7,(u,v)=>[side*(1.053+.422*u-v*.15+.028*Math.sin(16*u)),2.326-v*2.14,
         -2.656+Math.sin(17*u+v)*.039+.05*Math.sin(PI*v),1-.4*v],green)
      base.log([side*.88,.203,-2.686],[side*1.06,2.345,-2.66],.032,gold,5)
      detail.box(side*1.174,1.218,-2.578,.443,.081,.074,0x9c6d33)
      detail.box(side*1.106,1.218,-2.535,.076,.101,.022,iron)
      detail.box(side*1.106,1.218,-2.522,.035,.057,.015,steel)
      for(let j of [.47,1.851])detail.log([side*1.423,j,-2.651],[side*1.419,j+.082,-2.651],.051,iron,6)
      base.log([side*1.43,.17,-2.66],[side*1.38,2.218,-2.681],.04,steel,7)
      for(let k=0;k<2;k++){
        const z=-3.11-k*2.81
        detail.log([side*1.973,1.927,z],[side*3.043,.032,z-.162],.011,rope,4)
        detail.log([side*3.061,-.099,z-.164],[side*3.016,.158,z-.147],.026,steel,5)
      }
    }
    base.label(0,2.473,-2.659,1.173,.267,print.plate)
    detail.label(-1.741,1.19,-2.684,.57,.57,print.mark)
    detail.label(1.746,1.228,-2.68,.64,.291,print.num(i))
    base.log([-.96,2.302,-2.599],[.96,2.302,-2.599],.082,green,8)
    for(let x of [-.72,.72])detail.log([x-.056,2.302,-2.599],[x+.056,2.302,-2.599],.088,coal,8)
    detail.log([0,2.287,-2.596],[0,2.106,-2.596],.018,iron)
    lamp(0,2.056,-2.596,.79)
    for(let z of [-3.519,-5.356])for(let x of [-1.57,0,1.57])tentBlock(x,z,1.078,Math.abs(x)>1?2.18:2.678)
    // Pegs on either side keep a clear gap between the ropes and footpaths.
    for(let x of [-2.676,2.676])for(let z of [-3.184,-5.92])tentBlock(x,z,.346,.723)
    at()
  }
  function trailhead(){
    // Two-sided trail sign. Its lower edge stays above the tall grass.
    const [x,z]=[[2.98,3.63],[-2.62,4.491],[-1.24,5.286],[3.65,4.301],[-2.641,4.731]][i]
    shadow(x,z,1.77,1.12,.73)
    at(x,0,z,x>0?-.11:.11)
    base.box(0,1.244,0,.172,2.553,.176,oak,0,0,0,print.wood)
    base.box(0,.235,0,.197,.508,.196,iron)
    base.box(0,.544,0,.195,.11,.197,gold)
    base.box(0,2.357,0,.234,.179,.217,iron)
    glow.box(0,2.507,0,.189,.129,.19,0xffd391)
    base.box(0,2.595,0,.282,.066,.273,coal)
    base.box(0,1.914,0,2.387,.515,.192,oak,0,0,0,print.wood)
    base.label(0,1.914,.1,2.296,.431,print.sign(i))
    base.panel([1.148,2.13,-.1],[-1.148,2.13,-.1],[-1.148,1.698,-.1],[1.148,1.698,-.1],0xffffff,print.sign(i))
    for(let k of [-1,1])for(let j of [-1,1]){
      const u=1.137*k,v=1.914+.208*j
      detail.log([u,v,-.115],[u,v,.115],.017,iron,6)
    }
    base.box(0,1.319,0,.444,.451,.202,oak)
    base.label(0,1.319,.106,.404,.404,print.mark)
    base.box(0,.833,0,.188,.107,.181,gold)
    lamps.push(v3(0,2.51,0).applyMatrix4(detail.f))
    block(x,z,.202,2.6)
    for(let j of [-2,-1,1,2]){
      const p=v3(j*.461,0,0).applyMatrix4(base.f)
      block(p.x,p.z,.243,2.171)
    }
    // Keep the map pointed into the clearing at eye height.
    at()
    const [X,Z,a]=[
      [-4.327,-2.437,.96],[.515,-4.27,.079],[-4.73,-2.438,.885],
      [-4.41,-2.992,.784],[.649,-3.791,-.121]
    ][i]
    shadow(X,Z,3.291,1.236,.84,a)
    at(X,0,Z,a)
    base.box(0,1.457,0,1.905,1.664,.123,0x765232,0,0,0,print.wood)
    base.box(0,1.452,.064,1.351,1.351,.036,0xe5cc8d)
    base.label(0,1.451,.087,1.271,1.271,print.map)
    const mx=camp.x*.001271,my=1.451-camp.z*.001271
    detail.log([mx,my,.089],[mx,my,.14],.039,red,9)
    detail.log([mx,my,.14],[mx,my,.145],.021,ivory,9)
    for(let j of [-1,1]){
      base.box(j*.815,1.167,-.04,.158,2.456,.227,oak,0,0,0,print.wood)
      base.box(j*.815,.217,-.04,.172,.51,.245,iron)
      base.box(j*.815,.569,-.04,.181,.113,.253,gold)
      base.box(0,1.443+j*.773,.072,1.977,.132,.146,oak,0,0,0,print.wood)
      detail.log([j*.634,1.452-.616,.076],[j*.634,1.452-.616,.104],.027,0xe8c466,5)
      detail.log([j*.634,1.452+.616,.076],[j*.634,1.452+.616,.104],.027,0xe8c466,5)
    }
    base.box(0,2.389,.035,2.187,.109,.771,canvas,0,.151)
    base.box(0,2.338,.405,2.202,.092,.058,gold,0,.151)
    detail.log([.87,2.307,.223],[.87,2.02,.244],.012,iron,5)
    lamp(.87,1.953,.247,.846)
    at()
    for(let j of [-1,0,1])block(X+j*.67*Math.cos(a),Z-j*.67*Math.sin(a),.326,2.289)
  }
  function fireplace(){
    const x=FX,z=FZ
    const [wx,wz]=world(x,z)
    fires.push({x:wx,z:wz})
    shadow(x,z,2.627,2.527,.94)
    at(x,0,z)
    base.log([0,.007,0],[0,.076,0],.639,0x302a25,14)
    for(let j=0;j<14;j++){
      const a=TAU*j/14,xx=.627*Math.cos(a),zz=.627*Math.sin(a)
      base.rock(xx,.092,zz,.171+random()*.067,.141+random()*.113,.134+random()*.083,
        col(0x736559).multiplyScalar(.73+random()*.52),random()*TAU)
      detail.rock(xx*1.344,.026,zz*1.344,.057*random()+.036,.051,.041,0x584439,a)
      detail.rock(xx*.721,.109,zz*.721,.077,.068,.081,j%2?0x4a3733:0x372c2d,a)
      glow.rock(xx*.638,.138,zz*.607,.057,.029,.041,j%3?0xff8024:0xee4e11,a)
    }
    for(let j=0;j<7;j++){
      const a=TAU*j/7,xx=.529*Math.cos(a),zz=.529*Math.sin(a)
      const start=[xx,.142,zz],end=[-.163*xx,.295+random()*.171,-.158*zz]
      base.log(start,end,.083,j%2?ash:0x583524,6,.83)
      detail.log(start,[xx*1.042,.131,zz*1.042],.063,0xd18c45,6)
      glow.log([xx*.81,.162,zz*.81],[xx*.094,.353,zz*.094],.05,j%2?0xe65211:0xff7816,5)
    }
    // A blackened kettle suspended from a narrow iron tripod.
    for(let j=0;j<3;j++){
      const a=TAU*j/3+.16,p=[Math.sin(a)*.782,.005,Math.cos(a)*.78]
      detail.log(p,[.035-Math.sin(a)*.073,1.476,-Math.cos(a)*.083],.023,0x323535,5)
    }
    detail.log([.029,1.337,0],[.029,1.154,0],.012,steel)
    for(let j of [-1,1])detail.log([.029,1.154,0],[.029+j*.165,.967,0],.015,coal,5)
    detail.log([.029,.789,0],[.029,.979,0],.164,iron,10,1.089)
    detail.log([.029,.979,0],[.029,1.021,0],.198,steel,10,.572)
    detail.log([.029,1.021,0],[.029,1.058,0],.045,coal,7)
    detail.log([.029,.789,0],[.029,.812,0],.166,0x6a4830,10)
    detail.log([.029,.957,0],[.029,.974,0],.182,steel,10)
    for(let j=0;j<3;j++)detail.log([.01,1.301+j*.043,0],[.01,1.341+j*.043,0],.067,steel,7)
    detail.log([.133,.868,0],[.315,.979,0],.057,iron,6,.578)
    block(x,z,.752,1.273)
    at()
    // Timber seat and a bundle of split logs.
    shadow(benchX,benchZ,2.927,1.25,.875,benchAngle)
    at(benchX,0,benchZ,benchAngle)
    for(const dir of [-1,1]){
      base.log([dir*.687,.118,-.277],[dir*.687,.118,.277],.176,0x755136)
      base.box(0,.351,dir*.137,2.071,.153,.266,oak,0,0,0,print.wood)
      detail.log([dir*.696,.411,-.097],[dir*.696,.442,-.097],.018,iron)
    }
    const sx=i===1?.622:-.622
    // A metal flask and enamel mug, left on the bench.
    detail.log([sx,.429,.026],[sx,.711,.026],.066,ink,10)
    detail.log([sx,.711,.026],[sx,.742,.026],.066,steel,10,.7)
    detail.log([sx,.741,.026],[sx,.792,.026],.054,gold,10)
    detail.log([sx,.43,.026],[sx,.451,.026],.069,steel,10)
    const mx=.7*sx
    detail.log([mx,.43,-.057],[mx,.536,-.057],.058,ivory,9)
    detail.log([mx,.531,-.057],[mx,.542,-.057],.061,red,9)
    detail.log([mx,.542,-.057],[mx,.544,-.057],.053,0x392c1f,9)
    for(let j=0;j<5;j++){
      const pt=t=>[mx+.051+.046*Math.sin(t),.482+.038*Math.cos(t),-.057]
      detail.log(pt(j*PI/5),pt((j+1)*PI/5),.008,ivory,4)
    }
    for(let j=-1;j<2;j++){
      const p=v3(.653*j,0,0).applyMatrix4(base.f)
      block(p.x,p.z,.329,.42)
    }
    at()
    at(rackX,0,rackZ,rackX<0?.26:-.26)
    for(let j=0;j<6;j++){
      const x=j<3?-.233+j*.234:j<5?-.117+.233*(j-3):0,y=j<3?.109:j<5?.287:.462
      const end=[x,y,.318+random()*.106]
      detail.log([x,y,-.374],end,.115,0x825934,7)
      detail.log(end,[x,y,end[2]+.025],.092,oak,7)
    }
    for(let k of [-1,1]){
      const z=k*.206
      for(let j of [-1,1]){
        detail.bar([j*.371,.167,z],[j*.071,.582,z],.042,.059,0x775331)
        detail.box(j*.371,.105,z,.031,.184,.078,iron)
      }
      detail.box(0,.565,z,.188,.041,.067,0x95623c)
    }
    block(rackX,rackZ,.428,.52)
    shadow(rackX,rackZ,1.383,1.433,.853)
    at()
  }

  function banner(x,z,h){
    const y=h-.186
    base.log([x,-.12,z],[x,h,z],.057,steel,7,.536)
    base.log([x,-.119,z],[x,1.499,z],.088,iron,7)
    base.log([x,.787,z],[x,1.053,z],.092,gold)
    base.log([x,h-.114,z],[x,h+.044,z],.066,gold)
    glow.log([x,h+.043,z],[x,h+.138,z],.055,0xff7345)
    cloth.cloth(16,6,(u,v)=>[x+.033+u*1.74,y-v*.996,z],0xffffff,print.flag)
    block(x,z,.145,h)
    return {x,z,y}
  }
  function tower(){
    const X=4.83,Z=-2.299
    shadow(X,Z,3.98,3.819,.81)
    at(X,0,Z,-.325)
    const height= i===2?4.061:3.208
    for(let j of [-1,1])for(let k of [-1,1]){
      base.bar([j*1.054,-.218,k*1.014],[j*.855,height,k*.857],.167,.167,wood,boxGeometry,print.wood)
      base.box(j*1.055,.144,k*1.016,.246,.411,.241,iron)
      const xx=j*.881,zz=k*.88
      base.box(xx,height+.612,zz,.119,1.232,.114,oak,0,0,0,print.wood)
      base.log([xx,height+1.168,zz],[xx,height+1.225,zz],.092,iron,8)
      base.log([xx,height+1.223,zz],[xx,height+1.288,zz],.099,gold,8,.691)
      detail.log([xx,height+1.286,zz],[xx,height+1.301,zz],.043,steel,6)
      for(const y of [.195,.494,.62,1.021])detail.log([xx,height+y,zz],[xx,height+y+.034,zz],.086,iron,8)
      for(const h of [.557,1.097]){
        detail.log([xx-.084,height+h,zz],[xx+.084,height+h,zz],.018,steel,6)
        detail.log([xx,height+h,zz-.088],[xx,height+h,zz+.088],.018,steel,6)
      }
      const p=v3(j*1.055,0,k*1.016).applyMatrix4(base.f)
      block(p.x,p.z,.243,height+1.336)
      if(j===1||k===1){
        base.bar([j*.99,.369,k*.99],[j*.869,height-.116,-k*.867],.089,.094,oak)
        base.bar([j*.879,height-.104,k*.871],[-j*1.021,.39,k*1.041],.078,.081,wood)
      }
    }
    for(let k of [-1,1]){
      base.box(.011,height-.191,k*.822,2.454,.248,.18,0x755136)
      for(let j of [.557,1.097]){
        base.box(k*.879,height+j,0,1.915,.097,.105,oak,PI/2,0,0,print.wood)
        if(k===-1)base.box(0,height+j,k*.883,1.927,.095,.102,oak,0,0,0,print.wood)
      }
    }
    for(let k=0;k<11;k++)base.box(0,height,-1.035+k*.207,2.42,.144,.197,oak,0,0,0,print.wood)
    base.box(.406,height+1.074,.89,1.119,.089,.092,oak,0,0,0,print.wood)
    base.box(.406,height+.611,.89,1.119,.089,.092,oak,0,0,0,print.wood)
    for(const x of [-.748,-.224]){
      detail.log([x,height+.12,.964],[x,height+.447,.964],.039,iron,6)
      detail.log([x,height+.447,.964],[x,height+.447,1.138],.039,gold,6)
      detail.log([x,height+.447,1.138],[x,height+.013,1.138],.039,iron,6)
    }
    for(let j of [-1,1]){
      for(let k=0;k<11;k++)detail.log([j*.772,height+.065,-1.035+k*.207],[j*.772,height+.077,-1.035+k*.207],.016,steel,5)
      detail.box(j*1.173,height-.165,0,.091,.2,2.154,iron)
    }
    detail.panel([-.746,height+.078,1.092],[-.229,height+.078,1.092],[-.229,height+.078,1.024],[-.746,height+.078,1.024],0xffffff,print.warning)
    for(let x of [-.748,-.224])base.bar([x,-.014,1.852],[x,height+.179,.947],.079,.089,steel)
    for(let j=1;j<=10;j++){
      const t=j/11
      detail.box(-.486,t*(height+.16),1.85-t*.902,.601,.055,.107,j%5?iron:gold)
    }
    base.label(.348,height+.86,.951,.759,.359,print.num(i))
    base.box(.348,height+.86,.887,.876,.47,.093,coal)
    lamp(.881,height+1.439,.88)
    for(const [x,z,r,h] of [[-.49,1.361,.5,2.25],[0,0,1.249,height]]){
      const p=v3(x,0,z).applyMatrix4(base.f)
      block(p.x,p.z,r,h)
    }
    const foot=v3(-.486,0,2.56).applyMatrix4(base.f)
    const [bx,bz]=world(foot.x,foot.z),[tx,tz]=world(X,Z)
    towers.push({index:i,base:{x:bx,z:bz},top:{x:tx,y:y+height+.072,z:tz}})
    at()
    return banner(5.96,-2.899,height+3.92)
  }
  function equipment(){
    if(i===1||i===2)return tower()
    const x=i===4?-4.365:4.56,z=i===4?-3.256:-3.498,a=i===4?.811:-.911
    const f=frame(x,0,z,a)
    at(x,0,z,a)
    shadow(x,z,3.671,2.835,.96,a)
    // A weather station with routed power cable, aluminium rails and a
    // tilted photovoltaic module. Different instruments identify each site.
    base.box(0,.733,0,1.941,1.531,1.174,ink)
    base.box(0,.125,0,1.983,.229,1.219,iron)
    base.box(0,1.516,0,2.129,.116,1.325,gold)
    base.box(0,.413,.596,1.626,.378,.035,coal)
    for(let j=0;j<6;j++)detail.box(0,.288+j*.049,.621,1.561,.024,.069,steel,0,-.418)
    for(let j of [-1,1]){
      base.box(j*.889,.746,.592,.097,1.357,.081,steel)
      detail.box(j*.918,1.168,.631,.112,.171,.053,iron)
      base.box(j*.618,1.818,-.357,.06,.621,.075,steel)
      detail.bar([j*.618,1.529,.468],[j*.618,2.009,-.353],.056,.067,coal)
    }
    base.box(0,1.979,.007,2.122,.087,1.213,steel,0,.36)
    for(let j of [-1,1]){
      const l=j*.514-.481,r=j*.514+.481
      base.panel([l,2.245,-.534],[r,2.245,-.534],[r,1.837,.537],[l,1.837,.537],0xffffff,print.panel)
    }
    base.label(-.371,.98,.597,.689,.292,print.num(i))
    detail.box(.429,.995,.609,.669,.573,.117,coal)
    for(let j=0;j<4;j++){
      glow.box(.221+j*.128,1.158,.684,.083,.045,.045,j===3?0xffbe55:0x67f2c5)
      detail.box(.221+j*.128,.929,.682,.075,.141,.064,j===0?red:steel)
    }
    detail.label(.42,.746,.684,.61,.077,print.warning)
    for(let j of [-1,0,1]){
      const p=v3(j*.545,0,0).applyMatrix4(f)
      block(p.x,p.z,.662,2.243)
    }
    at()
    if(i===0){
      const X=5.322,Z=.852
      at(X,0,Z,-.536)
      for(const s of [-1,1]){
        base.log([s*.667,-.2,.271],[0,1.686,0],.043,steel)
        base.log([s*.668,-.2,-.357],[0,1.686,0],.043,steel)
      }
      base.log([0,-.103,0],[0,4.217,0],.081,iron)
      for(let j=0;j<5;j++){
        const w=.85-j*.134,h=2.449+.282*j
        base.log([-w,h,0],[w,h,0],.028,steel)
        for(let side of [-1,1])detail.log([side*w,h,0],[side*(w-.087),h,0],.041,gold)
      }
      base.log([0,4.166,0],[0,4.75,0],.035,steel)
      block(X,Z,.691,4.751)
      at()
    }
    return i===4?banner(-3.078,-4.061,5.411):banner(3.24,-2.367,5.971)
  }
  function researchStation(){
    if(i===3){
      // A survey canoe laid up along the riverbank.
      const x=5.961,z=2.419
      at(x,.174,z,-1.411)
      const keel=(u,v)=>{
        const t=u*2-1,w=Math.sin(PI*u)**.73
        return [t*1.958,.464-.493*Math.sin(PI*v)+.233*t*t,w*.549*Math.cos(v*PI)]
      }
      base.cloth(19,8,keel,0xc96b33)
      for(let j=0;j<19;j++)for(let k of [0,1])detail.log(keel(j/19,k),keel((j+1)/19,k),.034,oak,5)
      for(let j of [-1,1]){
        base.box(j*.686,.467,0,.286,.056,.914,wood,0,0,0,print.wood)
        base.box(j*.828,-.041,0,.198,.257,.966,0x714825)
      }
      const f=base.f;at()
      for(let j=-2;j<3;j++){
        const p=v3(j*.763,0,0).applyMatrix4(f)
        block(p.x,p.z,.493,.78)
      }
      shadow(x,z,4.528,1.52,.836,-1.411)
    }else if(i===4){
      for(let i=0;i<3;i++){
        const x=-1.628+i*.969,z=-5.191-.222*i
        base.log([x,.049,z],[x,1.382,z],.477,0x395a62,12)
        for(let h of [.091,.436,.996,1.346])base.log([x,h-.055,z],[x,h+.055,z],.489,h<1.3?iron:gold,12)
        detail.log([x-.269,1.38,z],[x-.269,1.475,z],.072,coal,7)
        shadow(x,z,1.77,1.77,.84)
        block(x,z,.492,1.402)
      }
    }
    const [x,z,rot,bx,bz,brot]=[
      [-3.99,-4.671,.703,3.558,1.762,-.441],
      [-4.842,2.96,.102,2.09,-4.189,.529],
      [-4.451,-4.306,.705,3.241,2.434,-.207],
      [-4.262,-4.745,.182,3.45,1.716,-.02],
      [4.127,3.24,-.191,-4.411,-.574,.786]
    ][i]
    const ox=bx+.975*Math.cos(brot),oz=bz-.975*Math.sin(brot)
    chest(x,.01,z,1.048,rot,i===2?red:gold)
    chest(x,.593,z,.866,rot+.129,ink)
    chest(x-.967*Math.cos(rot),.01,z+.967*Math.sin(rot),.784,rot-.073,steel)
    chest(bx,.008,bz,.992,brot,green)
    chest(ox,.008,oz,.809,brot+.077,gold)
    chest(ox,.459,oz,.684,brot-.11,iron)
    // Rolled bed mat with dark binding straps.
    at(bx,.678,bz,brot)
    detail.log([-.426,0,0],[.426,0,0],.126,i%2?red:oak,9)
    for(let j of [-1,1]){
      detail.log([j*.229,0,0],[j*.282,0,0],.135,coal,9)
      detail.box(j*.256,.122,.021,.065,.028,.106,steel)
      detail.log([j*.424,0,0],[j*.435,0,0],.092,0x87674b,9)
      detail.log([j*.435,0,0],[j*.439,0,0],.054,0x523d2d,8)
    }
    at()
  }

  shelter();trailhead();fireplace()
  const flag=equipment()
  researchStation()
  const staticMesh=base.add(group,materials.base,true,true)
  const detailMesh=detail.add(group,materials.base,true,true)
  const glowMesh=glow.add(group,materials.glow)
  const shadowMesh=shade.add(group,materials.shadow)
  const flagMesh=cloth.add(group,materials.base,false,true)
  // Bake very short-range falloff into the camp furniture. Re-tint the
  // affected vertices at twilight instead of adding lights to the renderer.
  function warmth(mesh){
    const {position,color}=mesh.geometry.attributes
    const affected=[]
    for(let n=0;n<position.count;n++){
      vec.fromBufferAttribute(position,n)
      const d=(vec.x-FX)**2+(vec.y-.48)**2+(vec.z-FZ)**2
      let warm=Math.max(0,1.42-d)*.674
      for(const light of lamps)warm+=Math.max(0,2.52-vec.distanceToSquared(light))*.267
      if(warm>.012)affected.push(n,color.getX(n),color.getY(n),color.getZ(n),warm)
    }
    const weights=new Float32Array(affected)
    let previous=-1
    return night=>{
      if(Math.abs(night-previous)<.026)return
      previous=night
      const factor=.238+night*4.038
      for(let j=0;j<weights.length;j+=5){
        const w=factor*weights[j+4]
        color.setXYZ(weights[j],weights[j+1]*(1+w*1.521),weights[j+2]*(1+w*.519),weights[j+3]*(1+w*.066))
      }
      color.needsUpdate=true
    }
  }
  const mainLamps=warmth(staticMesh),detailLamps=warmth(detailMesh)
  const flagPos=flagMesh.geometry.attributes.position
  flagMesh.geometry.boundingSphere=new T.Sphere(v3(flag.x,flag.y-.53,flag.z),2.29)
  const localCamera=new T.Quaternion(),right=v3(1,0,0),vertical=v3(0,1,0)
  const baseAxis=group.quaternion.clone().invert()
  const fire=new Batch(),tongues=[]
  for(let n=0;n<11;n++){
    const a=TAU*n/11,x=FX+(n%2?.164:.103)*Math.cos(a),z=FZ+(n%2?.164:.103)*Math.sin(a)
    const y=.094+random()*.078,r=.074+.085*random(),h=n%2?.329+random()*.246:.482+random()*.259
    const off=fire.p.length/3,phase=random()*TAU
    tongues.push({x,y,z,off,r,h,phase})
    for(let k=0;k<3;k++)for(let j=0;j<5;j++){
      const radius=k===2?.013:k===1?r*.748:r
      const t=TAU*j/5
      fire.vertex([x+radius*Math.cos(t),y+[0,.379,1][k]*h,z+radius*Math.sin(t)],
        col([0xff830d,n%2?0xffce52:0xffe994,0xf75b0c][k]),0,0,print.white)
      if(k<2){
        const a=off+5*k+j,b=off+5*k+(j+1)%5
        fire.ind.push(a,a+5,b,b,a+5,b+5)
      }
    }
  }
  const fireMesh=fire.add(group,materials.glow)
  const flamePos=fireMesh.geometry.attributes.position
  const puffs=new T.BufferGeometry(),smokeCount=15,smokePos=new T.BufferAttribute(new Float32Array(smokeCount*3),3)
  puffs.setAttribute('position',smokePos)
  const shadeValues=new T.BufferAttribute(new Float32Array(smokeCount*4),4)
  puffs.setAttribute('color',shadeValues)
  const smoke=new T.Points(puffs,materials.smoke)
  puffs.boundingSphere=new T.Sphere(v3(FX,2.25,FZ),3.9)
  const sparkGeo=new T.BufferGeometry()
  const sparkPos=new T.BufferAttribute(new Float32Array(69),3)
  sparkGeo.setAttribute('position',sparkPos)
  sparkGeo.boundingSphere=puffs.boundingSphere
  const sparks=new T.Points(sparkGeo,materials.sparks)
  group.add(smoke,sparks)
  const light=new Batch()
  const mask=[0,0,1024,1024]
  light.panel([FX-2.67,.024,FZ-2.67],[FX+2.67,.024,FZ-2.67],[FX+2.67,.024,FZ+2.67],[FX-2.67,.024,FZ+2.67],0xfd7622,mask)
  const halos=[v3(FX,.495,FZ),...lamps]
  for(let j=0;j<halos.length;j++){
    const {x,y,z}=halos[j]
    light.panel([x-1,y+1,z],[x+1,y+1,z],[x+1,y-1,z],[x-1,y-1,z],j?0xffa637:0xff8826,mask)
  }
  for(const l of lamps){
    if(l.y>3)continue
    const x=l.x,z=l.z,w=l.y>2.42?1.074:1.923,h=.021
    light.panel([x-w,h,z-w],[x+w,h,z-w],[x+w,h,z+w],[x-w,h,z+w],0x8c4e1f,mask)
  }
  const halosMesh=light.add(group,materials.halo)
  const haloPos=halosMesh.geometry.attributes.position
  halosMesh.geometry.computeBoundingSphere()
  shadowMesh.renderOrder=-2
  halosMesh.renderOrder=1
  function update(player,t,wind){
    const dd=(player.x-camp.x)**2+(player.z-camp.z)**2
    group.visible=dd<280*280
    if(!group.visible)return
    const close=dd<58*58,mid=dd<104*104
    const night=1-(env.daylight?.value??1)
    mainLamps(night)
    if(close)detailLamps(night)
    detailMesh.visible=close
    glowMesh.visible=shadowMesh.visible=mid
    staticMesh.castShadow=close
    // Rotate the valley's wind into each camp's coordinates. The flag,
    // sparks and smoke all point downwind, even on a rotated campsite.
    const length=wind?Math.hypot(wind.x,wind.z):0
    const dx=length>1e-4?(wind.x*cs-wind.z*sn)/length:1
    const dz=length>1e-4?(wind.x*sn+wind.z*cs)/length:0
    flagMesh.visible=dd<205*205
    if(flagMesh.visible){
      for(let j=0;j<=6;j++)for(let k=0;k<=16;k++){
        const u=k/16,v=j/6
        const wave=2*PI*u-4.3*t-.321*i+v*.54
        const forward=.033+1.743*u-.083*u*Math.cos(wave)
        const lateral=u*(.24*Math.sin(wave)+.11*Math.sin(1.861*wave+.19*t))
        flagPos.setXYZ(j*17+k,flag.x+dx*forward-dz*lateral,
          flag.y-.995*v-.235*u*u+u*.098*Math.sin(wave*.426-v*.121),
          flag.z+dz*forward+dx*lateral)
      }
      flagPos.needsUpdate=true
      flagMesh.geometry.computeVertexNormals()
    }
    sparks.visible=smoke.visible=close
    halosMesh.visible=fireMesh.visible=mid
    if(!mid)return
    const flicker=.047*Math.cos(t*14.63)+.029*Math.sin(t*23.35)
    for(const a of tongues){
      const phase=t*6.51+a.phase,yy=a.h*(.861+.147*Math.sin(phase*1.62)+.084*Math.sin(phase*3.22))
      const belly=a.r*(.638+.108*Math.sin(phase+.72))
      for(let k=0;k<5;k++){
        const idx=a.off+10+k,angle=TAU*k/5
        flamePos.setXYZ(idx-5,a.x+belly*Math.cos(angle)+.054*Math.sin(phase+1.6)+.049*dx,
          a.y+yy*.43+flicker*.55,a.z+belly*Math.sin(angle)+.04*Math.cos(phase+2.6)+.041*dz)
        flamePos.setXYZ(idx,a.x+.006*Math.cos(angle)+.082*Math.sin(phase)+.098*dx,
           a.y+yy+flicker,a.z+.006*Math.sin(angle)+.067*Math.cos(phase*.84)+.089*dz)
      }
    }
    flamePos.needsUpdate=true
    localCamera.copy(baseAxis).multiply(env.camera.quaternion)
    right.set(1,0,0).applyQuaternion(localCamera)
    vertical.set(0,1,0).applyQuaternion(localCamera)
    for(let j=0;j<halos.length;j++){
      const r=j===0?.978+flicker*2:.523
      for(let k=0;k<4;k++){
        vec.copy(halos[j]).addScaledVector(right,(k===1||k===2)?r:-r).addScaledVector(vertical,k<2?r:-r)
        haloPos.setXYZ(4+j*4+k,vec.x,vec.y,vec.z)
      }
    }
    haloPos.needsUpdate=true
    if(close){
      for(let j=0;j<smokeCount;j++){
        const u=(j/smokeCount+t*.188)%1,phase=j*1.514+t*1.372
        const drift=u*(.42+1.61*u),spread=.079+u*.372
        smokePos.setXYZ(j,FX+dx*drift+spread*Math.sin(phase),.711+3.46*u,FZ+dz*drift+spread*Math.cos(phase))
        shadeValues.setXYZW(j,.47,.44,.407,.199*(1-u))
      }
      smokePos.needsUpdate=true;shadeValues.needsUpdate=true
      for(let j=0;j<sparkPos.count;j++){
        const u=(j/sparkPos.count+t*(.313+.041*(j%7)))%1,phase=j*4.244+t*3.048
        sparkPos.setXYZ(j,FX+.482*u*dx+.172*Math.sin(phase),.285+1.511*u,FZ+.482*u*dz+.233*Math.cos(phase*.441))
      }
      sparkPos.needsUpdate=true
    }
  }
  return update
}

export function createCamps(scene,env){
  const obstacles=[],towers=[],fires=[]
  const atlas=campAtlas(),soft=sphereTexture(2.2,64)
  const base=new T.MeshLambertMaterial({vertexColors:true,map:atlas,side:T.DoubleSide})
  base.shadowSide=T.DoubleSide
  env.decorate(base,'camps')
  const materials={
    base,glow:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
    shadow:new T.MeshBasicMaterial({vertexColors:true,color:0x120f0a,map:sphereTexture(.67,64),transparent:true,opacity:.71,depthWrite:false,side:T.DoubleSide}),
    smoke:new T.PointsMaterial({vertexColors:true,map:soft,size:1.591,transparent:true,depthWrite:false}),
    sparks:new T.PointsMaterial({map:soft,color:0xffb534,size:.042,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),
    halo:new T.MeshBasicMaterial({vertexColors:true,map:soft,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
  }
  materials.halo.forceSinglePass=true
  materials.shadow.forceSinglePass=true
  const all=camps.map((c,i)=>composeCamp(c,i,scene,env,obstacles,materials,towers,fires))
  let elapsed=0
  return {obstacles,towers,fires,update(dt,player,wind=env.wind){
    elapsed+=dt
    const time=env.time?.value??elapsed
    materials.halo.opacity=mix(.829,.374,clamp(env.daylight?.value??1))
    for(const update of all)update(player,time,wind)
  }}
}
