// The projector lives in its own close-up scene. All dimensions below are cm.
// Each independently moving assembly is baked into one indexed draw.
import * as T from "three"
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js"
import {PI,TAU,clamp,mix,damp,rand,v3,sphereTexture} from "./math.js"

const yellow=[0xf9aa1c,1], gold=[0xd98211,1], oxide=[0x94430e,1], white=[0xe6e1d3,1]
const alloy=[0x97a8a6,2], iron=[0x526266,2], blued=[0x273337,2], shadow=[0x0d1316,2]
const hide=[0x585646,3], kevlar=[0x303738,3], sleeve=[0x586752,3], stitch=[0xd5a663,3]
const rubber=[0x1c2429,4], black=[0x0c1218,4], cable=[0xd45028,4]
const aqua=[0x3efaff,5], amber=[0xff912d,5], panel=[0xffffff,6], brand=[0xffffff,7], core=[0xffffff,8]

function assembly(material, build) {
  const pos=[],nrm=[],col=[],uv=[],ix=[], coord=new T.Matrix4(), p=v3(), n=v3()
  function pose(x,y,z,rx=0,ry=0,rz=0){
    return new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,"YXZ")).setPosition(x,y,z)
  }
  function at(transform,body){
    const old=coord.clone()
    coord.multiply(pose(...transform))
    body()
    coord.copy(old)
  }
  function add(mesh,surface,transform=[0,0,0]){
    const matrix=coord.clone().multiply(pose(...transform))
    const {position,normal,uv:tex}=mesh.attributes, base=pos.length/3, color=new T.Color(surface[0])
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(matrix)
      n.fromBufferAttribute(normal,i).transformDirection(matrix)
      pos.push(p.x,p.y,p.z);nrm.push(n.x,n.y,n.z)
      col.push(color.r,color.g,color.b,surface[1])
      if(tex)uv.push(tex.getX(i),tex.getY(i))
      else uv.push(0,0)
    }
    const idx=mesh.index
    if(idx) for(let i=0;i<idx.count;i++)ix.push(base+idx.getX(i))
    else for(let i=0;i<position.count;i++)ix.push(base+i)
  }
  const box=(surface,t,size,r=.08,s=1)=>add(r?new RoundedBoxGeometry(...size,s,r):new T.BoxGeometry(...size),surface,t)
  const ellipsoid=(surface,t,size,seg=16)=>add(new T.SphereGeometry(1,seg,Math.round(seg*.66)).scale(...size),surface,t)
  const axle=(surface,t,r,h,n=16,rt=r)=>add(new T.CylinderGeometry(rt,r,h,n).rotateX(PI/2),surface,t)
  const disk=(surface,t,r,n=16)=>add(new T.CircleGeometry(r,n),surface,t)
  const sheet=(surface,t,w,h)=>add(new T.PlaneGeometry(w,h),surface,t)
  function tube(surface,points,r,n=12,sides=7){
    const path=new T.CatmullRomCurve3(points.map(q=>v3(...q)))
    add(new T.TubeGeometry(path,n,r,sides),surface)
  }

  // Hard-surface lathe with planar bevels and solid ends for partial sectors.
  function arc(surface,ri,ro,d,z,start=0,len=TAU,b=.04,steps=Math.max(2,Math.ceil(len*8))){
    b=Math.min(d*.47,(ro-ri)*.47,b)
    const rings=[[ro-b,-d/2],[ro,-d/2+b],[ro,d/2-b],[ro-b,d/2],[ri+b,d/2],[ri,d/2-b],[ri,-d/2+b],[ri+b,-d/2]]
    const vertices=[],faces=[],normals=[]
    const point=(r,w,a)=>vertices.push(r*Math.cos(a),r*Math.sin(a),z+w)
    for(let j=0;j<8;j++){
      const [r0,w0]=rings[j],[r1,w1]=rings[(j+1)%8]
      const tilt=Math.atan2(r0-r1,w1-w0),nz=Math.sin(tilt),nr=Math.cos(tilt)
      for(let i=0;i<=steps;i++){
        const a=start+len*i/steps, k=vertices.length/3
        point(r0,w0,a);point(r1,w1,a)
        for(let l=0;l<2;l++)normals.push(Math.cos(a)*nr,Math.sin(a)*nr,nz)
        if(i)faces.push(k-2,k,k+1,k-2,k+1,k-1)
      }
    }
    if(len<TAU-.001)for(let end=0;end<2;end++){
      const a=start+len*end,k=vertices.length/3,side=2*end-1
      for(const [r,w] of rings){
        point(r,w,a)
        normals.push(-Math.sin(a)*side,Math.cos(a)*side,0)
      }
      for(let i=2;i<8;i++)if(end)faces.push(k,k+i,k+i-1);else faces.push(k,k+i-1,k+i)
    }
    const geom=new T.BufferGeometry()
    geom.setAttribute("position",new T.Float32BufferAttribute(vertices,3))
    geom.setAttribute("normal",new T.Float32BufferAttribute(normals,3))
    geom.setIndex(faces);add(geom,surface)
  }

  // Variable cross sections for the shaped shell and padded expedition glove.
  function loft(surface,profiles,steps=4){
    const xyz=[],faces=[],len=4*(steps+1)
    profiles.forEach(([z,x,y,w,h,r],row)=>{
      r=Math.min(w/2,h/2,r)
      for(let j=0;j<4;j++)for(let i=0;i<=steps;i++){
        const a=PI*.5*(j+i/steps)
        xyz.push(x+(j===0||j===3?1:-1)*(w/2-r)+r*Math.cos(a),
          y+(j<2?1:-1)*(h/2-r)+r*Math.sin(a),z)
      }
      for(let i=0;i<len;i++){
        const k=row*len+i,next=row*len+(i+1)%len
        if(row)faces.push(k-len,next-len,k,next-len,next,k)
        if(i>=2&&!row)faces.push(0,k,k-1)
        if(i>=2&&row===profiles.length-1)faces.push(row*len,k-1,k)
      }
    })
    const g=new T.BufferGeometry()
    g.setAttribute("position",new T.Float32BufferAttribute(xyz,3))
    g.setIndex(faces);g.computeVertexNormals();add(g,surface)
  }
  build({at,add,box,ellipsoid,axle,disk,sheet,tube,arc,loft})
  const g=new T.BufferGeometry()
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3))
  g.setAttribute("normal",new T.Float32BufferAttribute(nrm,3))
  g.setAttribute("surface",new T.Float32BufferAttribute(col,4))
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2))
  g.setIndex(ix)
  return new T.Mesh(g,material)
}
function buildCasing({at,box,ellipsoid,axle,disk,sheet,tube,arc,loft}){
  const radial=(r,a,z)=>[r*Math.cos(a),r*Math.sin(a),z,0,0,a]
  function bolt(t,r=.21){
    at(t,()=>{
      disk(black,[0,0,0],r*1.25)
      axle(alloy,[0,0,.02],r*1.08,.054,12,r)
      axle(iron,[0,0,.055],r,.1,12,r*.84)
      disk(shadow,[0,0,.11],r*.55,6)
    })
  }
  // Floating lens aperture and three independent ceramic bumper sections.
  arc(blued,4.42,5.51,2.38,-.2,0,TAU,.14)
  arc(iron,4.37,5.36,.25,1.05)
  arc(rubber,4.82,5.54,.32,1.095)
  arc(aqua,4.27,4.41,.2,1.22)
  arc(black,4.26,4.8,.2,1.20)
  arc(alloy,4.24,4.35,.17,1.3,0,TAU,.03)
  arc(iron,4.07,4.9,.45,-1.23)
  arc(black,5.41,5.65,1.33,-.43,0,TAU,.08)
  for(let i=0;i<3;i++){
    const a=TAU*i/3+.22, sector=TAU/3-.34
    arc(blued,4.85,5.94,1.96,.14,a-.054,sector+.108,.125)
    arc(yellow,4.89,6.04,1.94,.35,a,sector,.095,23)
    arc(iron,5.92,6.07,.15,-.26,a+.035,sector-.07,.035,26)
    arc(white,4.89,6.06,1.91,.384,a+.22,.106,.017)
    arc(white,4.89,6.06,1.91,.384,a+.365,.035,.012)
    arc(oxide,4.9,6.06,1.91,.384,a+.42,.022,.01)
    arc(shadow,5.18,5.69,.2,1.304,a+.65,.7,.067,11)
    arc(aqua,5.339,5.524,.13,1.379,a+.683,.632,.039,11)
    bolt(radial(5.43,a+.114,1.34),.2)
    bolt(radial(5.43,a+sector-.12,1.34),.2)
    const gap=a-.178
    at(radial(5.23,gap,0),()=>{
      box(rubber,[0,0,.05],[1.29,1.26,2.62],.2)
      box(iron,[0,0,1.3],[1.11,1.1,.37],.15)
      for(let j=-1;j<2;j++)box(blued,[0,j*.24,1.49],[.68,.112,.1],.037)
    })
  }
  for(let j=0;j<52;j++){
    const a=TAU*j/52
    arc(j%4?iron:alloy,4.45,4.69,.062,1.323,a,.04,.018,1)
  }

  // Vented yoke and grip housing set back beneath the opening.
  loft(rubber,[[-.2,0,-6,5.55,1.5,.65],[1,0,-6,8.5,2.2,1],[5,0,-5,9.3,4.1,1.25],
    [12,0,-4,10.3,6.1,1.45],[17,0,-4,10.9,6.2,1.48],
    [19.9,0,-4.6,9.4,5.7,1.52],[21.5,0,-5.43,8.55,3.8,1.61]])
  arc(blued,5.12,6.47,2.35,.92,3.54,2.32,.19)
  arc(iron,5.32,6.72,.45,1.71,3.67,2.06,.085)
  for(let i of [-1,1]){
    at([i*4.86,-2.36,5.65,-.25,i*.007,-i*.045],()=>{
      box(blued,[0,-.8,0],[1.95,3.4,9.48],.48,2)
      box(iron,[0,.12,.43],[1.65,1.33,9.51],.32,2)
      box(black,[0,.42,.15],[1.18,1.07,8.8],.23)
      box(alloy,[0,.59,.51],[.81,.86,8.6],.25)
      box(aqua,[0,1,.25],[.26,.14,7.88],.06)
      box(blued,[0,.75,-3.39],[1.26,.83,.62],.13)
      box(iron,[0,-.22,-3.05],[2.06,2.83,1.08],.27)
      box(yellow,[i*.95,-.82,.64],[.47,2.46,6.11],.19)
      for(let j=0;j<4;j++)box(rubber,[i*1.18,-.95,-1.21+j*.66,.32],[.09,1.28,.29],.052)
    })
    axle(blued,[i*5.61,-2.89,2.53,0,i*PI/2],1.29,2.02,16)
    axle(alloy,[i*6.66,-2.89,2.53,0,i*PI/2],.87,.27,14,.77)
    axle(shadow,[i*6.82,-2.89,2.53,0,i*PI/2],.53,.1,8)
    axle(yellow,[i*6.92,-2.89,2.53,0,i*PI/2],.33,.16,8)
  }
  // Foreshortened interior, ribbed cooling cover and a protected orange cord.
  box(black,[0,-2.62,8.45,-.29],[8.65,2.6,9.4],.58)
  box(iron,[0,-1.47,8.65,-.29],[7.82,.36,9.54],.15)
  at([0,-1.28,8.65,-.29],()=>{
    box(rubber,[0,0,0],[7.66,.35,9.28],.17)
    for(let i=-5;i<6;i++)box(blued,[0,.19,i*.7],[6.84,.26,.38],.115)
    box(iron,[0,.36,0],[1.31,.44,8.39],.16)
    box(black,[0,.57,.15],[.78,.11,6.98],.049)
    box(aqua,[0,.63,.24],[.31,.06,6.74],.026)
  })
  tube(rubber,[[-5.84,-2.4,3.8],[-6.72,-1.82,5.69],[-6.75,-1.31,8.35],[-5.89,-1.07,10.36]],.31)
  tube(cable,[[-5.87,-2,3.88],[-6.77,-1.29,5.77],[-6.76,-.81,8.4],[-5.91,-.6,10.42]],.23)
  for(let z of [5.8,8.17])box(iron,[-6.75,z<7?-1.5:-1.07,z,-.14],[.72,1.21,.38],.12)
  at([-6.13,-.91,9.87,-.27,.52],()=>{
    box(blued,[0,0,.4],[1.54,1.82,1.35],.26)
    box(iron,[0,0,-.21],[1.1,1.51,.49],.19)
    box(rubber,[0,0,-.49],[.95,1.24,.22],.074)
  })

  // Cast signal-yellow cover. Worn edges, inset controls and raised flecks.
  loft(shadow,[[8.16,0,-2.84,8.55,1.91,.76],[9.28,0,-2.38,11.38,4,1.16],
    [13.71,0,-1.56,11.88,6.82,1.32],[16.4,0,-1.3,11.53,6.94,1.44],[17.74,0,-2.36,10.2,4.26,1.16],
    [18.92,0,-2.95,9.31,3.37,1.23]])
  loft(yellow,[[9.55,-.03,-1.69,11.05,3.76,1.03],[10.23,0,-1.54,11.94,4.63,1.43],
    [13.4,0,-.43,12.18,6.12,1.46],[16.4,.28,-.48,11.93,6.39,1.33],
    [17.71,.28,-2.28,10.65,4.45,1.56],[18.67,.28,-2.63,10.14,3.81,1.68]])
  at([0,1.9,13.63,-1.23],()=>{
    box(black,[0,0,-.38],[8.58,4.56,1.67],.36,2)
    box(gold,[0,0,.14],[8.7,4.49,.72],.36,2)
    box(yellow,[0,0,.32],[8.35,4.43,.67],.27,2)
    for(let j=0;j<3;j++)box(rubber,[0,.92-.58*j,.684],[4.54,.26,.14],.067)
  })
  // Left edge is the visible side from the wearer's point of view.
  at([-6.06,-.88,14.07,-.023,-PI/2+.036,.055],()=>{
    box(rubber,[0,0,-.66],[7.63,3.83,1.78],.47,2)
    box(iron,[0,0,.054],[7.48,3.67,.52],.22)
    box(gold,[0,0,.17],[7.3,3.54,.35],.15)
    box(yellow,[0,0,.288],[7.16,3.36,.27],.11)
    sheet(brand,[0,0,.436],5.31,2.55)
    for(let s of [-1,1]) for(let h of [-1,1])bolt([s*3,h*1.11,.434],.177)
    for(let i=-1;i<=1;i++)box(iron,[i*.72,1.95,-.41],[.38,.33,1.14],.09)
  })
  at([5.19,.25,12.53,-PI/2+.28,.02,-.16],()=>{
    axle(black,[0,0,0],1.54,1.77,24)
    axle(iron,[0,0,.74],1.36,1.19,24)
    for(let j=0;j<24;j++)box(shadow,radial(1.34,TAU*j/24,1),[.14,.19,.72],.025)
    axle(rubber,[0,0,1.327],1.19,.31,22)
    axle(gold,[0,0,1.483],.95,.13,20)
    box(white,[0,.57,1.562],[.19,.58,.041],.015)
  })
  // Sloped, rubber-mounted field display.
  at([.14,1.48,18.69,-.8,-.348,.022],()=>{
    box(rubber,[0,-2.17,-2.52],[10.78,6.02,4.64],.84,2)
    box(blued,[0,-4.29,-1.06],[10.46,2.56,2.51],.63,2)
    box(black,[0,-4.04,.111],[8.95,1.4,.51],.24)
    for(let k=-6;k<=6;k++){
      box(iron,[k*.58,-4.04,.39,0,0,-.26],[.31,1.13,.37],.145)
    }
    for(let sign of [-1,1]){
      box(rubber,[sign*4.68,-4,-1.16],[1.33,2.37,3.51],.39,2)
      bolt([sign*4.68,-4.11,.616],.265)
      box(black,[sign*5.49,-1.09,-2.46],[.74,4.27,2.83],.36,2)
      for(let j=0;j<4;j++)box(iron,[sign*5.82,-2.34+j*.76,-2.43],[.38,.32,2.09],.127)
    }
    box(rubber,[0,0,-.94],[11.52,6.98,2.94],.91,3)
    box(iron,[0,0,.21],[11.19,6.74,1.06],.51,2)
    box(black,[0,0,.539],[10.84,6.41,.82],.39,2)
    box(blued,[0,0,.71],[10.74,6.24,.57],.268,2)
    box(black,[0,.12,.921],[9.37,5.21,.42],.183)
    sheet(panel,[0,.12,1.148],8.87,4.72)
    for(let s of [-1,1]){
      box(rubber,[s*5.24,.44,.74],[.99,5.94,1.23],.345,2)
      box(yellow,[s*5.28,.43,1.26],[.71,4.76,.48],.227,2)
      bolt([s*5.24,-2.244,1.382],.24)
      bolt([s*5.24,2.98,1.421],.211)
      box(gold,[s*5.61,.38,-.052],[.33,4.69,1.41],.15)
    }
    box(blued,[0,3.09,1.22],[10.2,.65,1.09],.21)
    box(yellow,[0,3.24,1.56],[9.71,.45,.39],.176,2)
    for(let i=0;i<9;i++)box(shadow,[-1.6+i*.4,-2.79,1.026],[.2,.28,.18],.05)
    box(aqua,[3.64,-2.79,1.037],[.94,.13,.12],.051)
    box(amber,[-3.64,-2.79,1.037],[.4,.13,.12],.045)
  })
}
function buildGlove({at,box,ellipsoid,tube,loft}){
  // Palm, four curled fingers, a reinforced thumb and the sleeve at the wrist.
  loft(kevlar,[[7,.09,-6.95,6.32,2.4,1.1],[8.46,.06,-7.59,9.78,4.14,1.82],
    [12.1,.19,-7.96,12.41,6.36,3],[16.21,.38,-7.96,11.86,7.36,3.54],
    [19.9,.52,-7.57,9.21,6.07,2.94],[22,.64,-7.57,8.29,5.91,2.88]],6)
  for(let i=0;i<4;i++){
    const z=8.54+i*2.08,y=-7.06+i*.112
    const x=-4.82-.72*Math.sin(i/3*PI)
    ellipsoid(kevlar,[x+.63,y-.44,z,.03,-.05,-.4],[2.66,2.31,1.16])
    ellipsoid(hide,[x-.28,y-.27,z,.03,-.03,-.21],[1.78,1.8,1.026])
    ellipsoid(rubber,[x-.46,y+.42,z,.14,-.02,-.26],[1.68,1.27,1])
    tube([0x52615b,3],[[x-1.83,y+.47,z+.55],[x-2.14,y+.11,z+.45],
      [x-2.24,y-.39,z+.38],[x-2.04,y-.89,z+.25]],.077,7)
  }
  loft(kevlar,[[11.46,-6.44,-4.47,1.12,1.47,.56],[12.15,-6.78,-4.58,2.58,2.71,1.28],
    [13.66,-6.89,-4.76,3.13,3.27,1.52],[15.42,-6.59,-5.17,3.27,3.71,1.62],
    [17.71,-5.74,-6.19,3.9,4.33,1.93],[19.58,-4.17,-6.81,3.58,4.31,1.77],
    [21.72,-2.16,-7.38,1.64,2.13,.81]],6)
  ellipsoid(rubber,[-7.17,-4.41,13.07,.2,0,.24],[1.53,1.4,1.83],24)
  tube([0x4c5049,3],[[-8.68,-4.58,13],[-8.59,-4.08,13.51],[-8.26,-3.65,13.69],
    [-7.69,-3.34,13.87],[-6.94,-3.29,13.92],[-6.12,-3.34,13.83]],.061)
  at([-7.36,-4.63,15.52,.35,.3,.76],()=>{
    box(hide,[0,0,.27],[2.16,1.41,3.92],.681,3)
    for(let i=-1;i<=1;i++)box(rubber,[0,.64,i*.65+.12],[1.66,.35,.42],.166,2)
    for(let j=0;j<7;j++)for(let s of [-1,1]){
      box([0x8e876d,3],[s*.788,.59,.395*j-1.11],[.059,.063,.215],.026)
    }
  })
  tube([0x667065,3],[[-8.23,-4.83,12.86],[-8.5,-4.98,14.31],
    [-8.19,-5.51,16.33],[-7.24,-6.17,17.92],[-6.43,-6.38,18.86]],.084)
  loft(sleeve,[[20.27,.1,-7.61,9.28,7.77,3.49],[23.36,.42,-7.25,10.21,8.94,4.29],
    [25.08,.79,-6.65,13.06,10.34,4.97],[26.46,1.04,-6.56,14.61,11.92,5.81],
    [28.54,1.31,-6.57,13.2,10.38,5.11],[34.36,1.61,-6.6,15.73,11.11,5.47]],9)
  loft(rubber,[[19.58,.2,-7.58,10.88,8.56,4.2],[20.41,.2,-7.43,11.74,9.5,4.6],
    [21.37,.26,-7.37,12.44,10.21,4.98],[24.84,.56,-6.9,13.99,11.49,5.6],
    [25.53,.61,-6.84,14.08,11.21,5.34]],9)
  loft(kevlar,[[21.16,.22,-7.36,12.55,10.47,5.18],[21.43,.25,-7.32,12.85,10.72,5.24],
    [24.02,.52,-6.98,13.96,11.71,5.7],[24.39,.57,-6.96,14.04,11.62,5.59]],9)
  loft(stitch,[[21.58,.29,-7.29,13,10.89,5.34],[21.7,.3,-7.28,13.05,10.95,5.37]],9)
  at([-2.93,-1.89,22.94,-.21,.04,.5],()=>{
    box(rubber,[0,0,0],[4.3,.77,3.88],.37,2)
    box(iron,[0,.34,0],[4.09,.34,3.41],.17)
    box(kevlar,[0,.41,0],[4.43,.46,2.43],.2)
    for(let i of [-1,1])box(blued,[1.52*i,.58,0],[.54,.46,3.39],.17)
  })
}

function buildRotor({at,box,arc}){
  arc(shadow,3.44,4.29,1.93,-.117,0,TAU,.18)
  arc(iron,3.68,4.16,.33,.79)
  arc(aqua,3.42,3.54,.18,.84)
  for(let i=0;i<6;i++){
    at([0,0,0,0,0,TAU*i/6],()=>{
      arc(blued,3.19,4.15,.42,1.01,.087,.838,.127)
      arc(i%2?alloy:gold,3.19,3.97,.31,1.17,.127,.761,.092)
      arc(black,3.42,3.75,.15,1.28,.197,.62,.061)
      arc(aqua,3.43,3.67,.17,1.34,.234,.554,.061)
      for(let j=0;j<3;j++)box(iron,[3.98,j*.17-.23,1.12],[.34,.09,.16],.028)
    })
  }
}
function buildField({arc}){
  for(let i=0;i<3;i++){
    const a=TAU*i/3
    arc(blued,2.61,3.01,.88,-.25,a,1.73,.11)
    arc(aqua,2.62,2.78,.23,.14,a+.03,1.63,.045)
    arc(alloy,2.73,3.3,.51,.07,a+.54,.47,.045)
    arc(aqua,2.33,2.44,.22,-.11,a+.52,.57,.036)
  }
}
function makeTexture(width,height){
  const c=document.createElement("canvas")
  c.width=width;c.height=height
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return [tex,c.getContext("2d")]
}

function makeDisplay(){
  const [texture,c]=makeTexture(512,272)
  let last=-1

  function redraw(energy,charge,hunt=false){
    const shine=hunt?"#ffbf57":"#78fff4"
    const value=Math.round(100*energy),chargeIndex=Math.floor(40*charge)
    const key=value+chargeIndex*128+(hunt?8200:0)
    if(key===last)return
    last=key
    const light=energy<.22?"#ff9964":shine
    c.fillStyle="#041819";c.fillRect(0,0,512,272)
    const glow=c.createRadialGradient(150,160,1,160,150,290)
    glow.addColorStop(0,"#0a514f");glow.addColorStop(1,"#041819")
    c.fillStyle=glow;c.fillRect(0,0,512,272)
    c.fillStyle="#1d5e5c"
    for(let i=12;i<510;i+=23)for(let j=12;j<268;j+=23)c.fillRect(i,j,2,2)
    for(let i=0;i<32;i++){
      const a=i/32*TAU
      c.beginPath();c.arc(135,136,106,a,a+.151)
      c.strokeStyle=i/32<energy?light:"#32645f";c.lineWidth=17;c.stroke()
    }
    const chargeOn=chargeIndex>0
    c.beginPath();c.arc(135,136,80,-PI/2,-PI/2+TAU*(chargeOn?charge:1))
    c.lineWidth=chargeOn?10:4;c.strokeStyle=chargeOn?"#eaffff":"#519491";c.stroke()
    c.save()
    c.translate(135,136);c.lineJoin="round"
    c.beginPath();c.moveTo(6,-56);c.lineTo(-34,4);c.lineTo(1,4)
    c.lineTo(-9,55);c.lineTo(34,-9);c.lineTo(0,-9);c.closePath()
    c.fillStyle=light;c.fill();c.restore()
    c.textAlign="left";c.fillStyle=light
    c.font="bold 38px Arial,sans-serif"
    c.fillText(chargeOn?"PULS":hunt?"JAGD":"STASIS",271,65,191)
    c.fillStyle="#ecffff";c.font="900 122px Arial,sans-serif"
    c.textAlign="right";c.fillText(String(value),433,180,167)
    c.textAlign="left"
    c.font="bold 46px Arial,sans-serif";c.fillText("%",439,179)
    for(let i=0;i<12;i++){
      c.fillStyle=i/12<(chargeOn?charge:energy)?light:"#244b4b"
      c.fillRect(274+i*17,212,12,22)
    }
    for(let j=0;j<272;j+=4){
      c.fillStyle="#00131814";c.fillRect(0,j,512,1)
    }
    texture.needsUpdate=true
  }
  redraw(1,0)
  return {texture,redraw}
}

function marking(){
  const [tex,c]=makeTexture(512,248)
  c.fillStyle="#ffffff"
  // Match the footprint on the expedition's trailhead flags.
  c.save();c.translate(88,94);c.scale(.79,.79)
  c.fill(new Path2D("M0 82 C-37 82 -24 30 -67 -5 Q-83 -25 -85 -54 Q-67 -51 -24 -17 Q-15 -15 -17 -37 Q-18 -80 0 -100 Q18 -80 17 -37 Q15 -15 24 -17 Q67 -51 85 -54 Q83 -25 67 -5 C24 30 37 82 0 82 Z"))
  c.restore()
  c.font='900 136px "Barlow Condensed",Arial,sans-serif';c.fillText("SP·03",180,143,321)
  c.fillRect(18,166,478,7)
  const r=rand(771)
  for(let i=20;i<280;i+=6+r()*7)c.fillRect(i,184,1+r()*6,40)
  c.font="bold 36px monospace";c.fillText("URSPUR",332,216,169)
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

function gearMaterial(display){
  return new T.ShaderMaterial({
    uniforms:{
      hunt:{value:0},sunlight:{value:v3(-.5,.5,-.6).normalize()},day:{value:1},power:{value:0},
      flash:{value:0},elapsed:{value:0},energy:{value:1},corePos:{value:v3()},
      display:{value:display.texture},brand:{value:marking()},wear:{value:patina()},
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
      uniform vec3 sunlight,corePos;
      uniform float hunt,day,power,flash,elapsed,energy;
      uniform sampler2D wear,display,brand,sunMap,eyeMap;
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
        vec3 q=(sunClip*vec4(vPoint+.072*n,1.)).xyz*.5+.5;
        if(max(abs(q.x-.5),abs(q.y-.5))>.498)return 1.;
        float light=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          float d=texture2D(sunMap,q.xy+vec2(float(i),float(j))*.00137).r;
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
          if(kind>6.)base=mix(vec3(.946,.404,.013),vec3(.017,.021,.022),texture2D(brand,vUV).a);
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
        }
        base*=.789+.353*grime+.141*(grain.g-.4);
        vec3 n=bump(normal,height);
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
        vec3 toward=corePos-vPoint;
        float flux=(.35+power*4.5+flash*6.)/(1.+.118*dot(toward,toward));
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
        }else if(kind>7.5) {
          vec3 q=normalize(vLocal);
          float drift=elapsed*1.91;
          float w=sin(q.x*4.+drift)+cos(q.z*5.-drift);
          float vein=pow(.5+.5*cos(q.y*13.+w*1.6+drift),7.);
          float glow=pow(nv,5.4)*1.21+vein*(.27+.29*power);
          lit=mix(vec3(.009,.34,.52),vec3(.55,.17,.01),hunt)+pulseTint*(.17+.28*power+.09*w)
            +vec3(.8,1.,1.)*(glow+flash*1.6+.06*power+.55*fresnel);
        }
        // Match the flare and black point of the background lens, particularly
        // with early low sunlight shining straight into the player's view.
        float backlight=day*pow(sat(-sunlight.z),6.);
        lit=lit*(1.042+.09*day)+vec3(.0019,.0026,.0041)
          +vec3(.019,.015,.008)*backlight*(.74+.26*sky.y);
        // Soft highlight shoulder in linear space before the display transfer.
        vec3 excess=max(lit-.59,vec3(0.));
        lit=min(lit,vec3(.59))+.41*(1.-exp(-excess/.41));
        gl_FragColor=vec4(lit,1.);
        #include <colorspace_fragment>
      }
    `
  })
}

// Depth passes are independent of the world's near plane, lighting and fog.
function closeUpShadows(scene,body,halo,emitter,u){
  const light=new T.OrthographicCamera(-18,18,18,-18,.4,75)
  const eye=new T.PerspectiveCamera(55,16/9,2,130)
  eye.setViewOffset(16/9,1,.824,.432,1.046,.64)
  u.eyeClip.value.copy(eye.projectionMatrix)
  u.eyeUnproject.value.copy(eye.projectionMatrixInverse)
  const centre=v3(),depth=new T.MeshDepthMaterial({colorWrite:false})
  function target(w,h){
    const t=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h)})
    t.texture.generateMipmaps=false
    return t
  }
  const shade=target(768,768),contacts=target(768,480)
  function draw(renderer,quality){
    u.direct.value=quality>=1&&u.day.value>.05
    u.contact.value=quality>=2
    if(!u.direct.value&&!u.contact.value)return
    const saved=renderer.getRenderTarget()
    const cube=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
    scene.overrideMaterial=depth
    halo.visible=emitter.visible=false
    try{
      if(u.direct.value){
        centre.set(0,-2.5,10).applyMatrix4(body.matrix)
        light.position.copy(u.sunlight.value).multiplyScalar(36).add(centre)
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
      halo.visible=emitter.visible=true
    }
  }
  return {draw,dispose(){depth.dispose();shade.dispose();contacts.dispose()}}
}

export function createGear(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,16/9,.5,130)
  const display=makeDisplay(),material=gearMaterial(display),u=material.uniforms
  const body=new T.Group()
  const chassis=assembly(material,h=>{buildCasing(h);buildGlove(h)})
  const rotor=assembly(material,buildRotor)
  const field=assembly(material,buildField)
  const emitter=assembly(material,({ellipsoid})=>ellipsoid(core,[0,0,0],[1,1,1],24))
  const halo=new T.Sprite(new T.SpriteMaterial({
    map:sphereTexture(2.1),color:0x42ebff,transparent:true,opacity:.37,
    depthWrite:false,blending:T.AdditiveBlending
  }))
  body.add(chassis,rotor,field,emitter,halo)
  scene.add(body)
  const shadows=closeUpShadows(scene,body,halo,emitter,u)
  let quality=2
  const ndc=v3(),sun=v3(-.5,.5,-.6).normalize()
  let aspect=-1,phase=0,motion=0,running=0,duck=0,away=0,dx=0,dy=0,led=0,surge=0,pushTime=9
  let warm=false
  function update(dt,s){
    dt=clamp(dt,0,.1)
    if(aspect!==s.aspect){
      aspect=s.aspect
      // An off-axis frustum keeps the wrist anchored on narrow touch displays.
      const k=Math.min(1,aspect/1.52),width=16/9
      const xShift=.25*Math.max(0,1-width/aspect)
      camera.setViewOffset(width,1,width/2-aspect*(.5+xShift)/k,1-1/k,aspect/k,1/k)
    }
    const t=s.time,i=clamp(s.aim),c=clamp(s.charge),speed=Math.max(0,s.speed)
    phase=(phase+dt*PI*speed/(s.crouch ? .62 : .72+.111*speed))%TAU
    motion=damp(motion,clamp(speed/4),11,dt)
    running=damp(running,s.sprint?1:0,9,dt)
    duck=damp(duck,s.crouch?1:0,8,dt)
    if(!warm){away=s.hidden?1:0;warm=true}
    away=damp(away,s.hidden?1:0,s.hidden?17:10,dt)
    dx=damp(dx,clamp(s.lookX,-4,4),12,dt)
    dy=damp(dy,clamp(s.lookY,-4,4),12,dt)
    led=damp(led,c,11,dt)
    pushTime+=dt
    const f=Math.exp(-14*pushTime),rebound=Math.sin(23*pushTime)*f
    // Both counter-rotating assemblies meet their original phase every 5 turns.
    surge=(surge+dt*(.31+led*3.1+f*10))%(TAU*5)
    const still=(1-i*.68)*(1-duck*.26)
    const stride=motion*still*(1+running*.6)
    const side=stride*Math.sin(phase)
    const up=stride*Math.cos(phase*2)
    const breath=Math.sin(t*1.67)*still
    body.position.set(
      14.45-7.37*i+.83*side+.24*Math.cos(t*1.15)*still-.43*dx*still+running*2.15+away*4,
      -12.93+1.47*i-.59*duck+.22*breath+.49*up+.33*dy*still-5.86*running-32*away+1.38*rebound,
      -56.42+1.4*i+.64*side+5.25*rebound+.29*breath-.42*led
    )
    body.rotation.set(
      .178-.02*i+.013*up+.009*breath+.012*dy*still+.12*rebound-.19*running-.32*away,
      .331-.026*i+.024*side+.019*dx*still+.19*running,
      -.094+.084*i+.041*side+.018*dx*still+.053*duck-.38*running-.59*away,"YXZ"
    )
    rotor.rotation.z=surge
    field.rotation.z=-surge*1.6
    field.position.z=-.1-led*.92-f*.26
    field.scale.setScalar(1-.041*led)
    emitter.position.z=.29-led*.53
    emitter.scale.setScalar(.82+.042*Math.sin(t*3)+.73*led+.48*f)
    halo.position.copy(emitter.position)
    halo.position.z+=.88
    halo.scale.setScalar(10+8*led+14*f)
    halo.material.opacity=.29+.21*led+f*.37
    quality=s.quality??2
    u.day.value=clamp(s.daylight)
    u.sunlight.value.copy(s.sunDir||sun).normalize()
    u.power.value=led
    u.elapsed.value=t
    u.flash.value=f
    u.energy.value=clamp(s.energy)
    u.hunt.value=s.hunt?1:0;halo.material.color.set(s.hunt?0xffbe55:0x42ebff)
    display.redraw(u.energy.value,c,s.hunt)
    body.updateMatrix()
    u.corePos.value.copy(emitter.position).applyMatrix4(body.matrix)
    ndc.copy(u.corePos.value).project(camera)
  }
  function render(renderer){
    if(away>.98)return
    const clear=renderer.autoClear
    renderer.autoClear=false
    try{
      shadows.draw(renderer,quality)
      renderer.clearDepth()
      renderer.render(scene,camera)
    }finally{renderer.autoClear=clear}
  }
  function dispose(){
    scene.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
    halo.material.map.dispose();halo.material.dispose()
    for(const slot of [u.display,u.wear,u.brand])slot.value.dispose()
    shadows.dispose();material.dispose()
  }
  return {update,render,fire(){pushTime=0},tip(){return ndc.clone()},dispose}
}
