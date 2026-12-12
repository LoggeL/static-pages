// Sculpted expedition equipment. +Z points from the floating jewel to the player.
// Each independently moving assembly is baked into one indexed draw.
import * as T from "three"
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js"
import {PI,TAU,v3} from "./math.js"

const yellow=[0xe9a426,1], enamel=[0xf5dfaa,1]
const alloy=[0x97a8a6,2], iron=[0x526266,2], blued=[0x273337,2], shadow=[0x0d1316,2]
const hide=[0x585646,3], kevlar=[0x303738,3], sleeve=[0x586752,3], stitch=[0xd5a663,3]
const rubber=[0x1c2429,4], black=[0x0c1218,4], leather=[0x78442f,14]
const glow=[0x58edfa,5], panel=[0xffffff,6], crest=[0xffffff,7], gem=[0xffffff,8]
const walnut=[0x743c26,9],woodDark=[0x522a1a,9],shell=[0x46525b,10], slate=[0x283239,10]
const brass=[0xc99454,11], antique=[0x826348,11], line=[0xb8a886,12], crestGold=[0xf2bd5e,13]

function assembly(build) {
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
  function relief(surface,t,path,d=.42,r=.065){
    const shape=new T.Shape(path.map(([x,y])=>new T.Vector2(x,y)))
    const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:r>0,bevelSize:r,bevelThickness:r,bevelSegments:1})
    add(g.translate(0,0,-d/2),surface,t)
  }

  function seal(t,r=.245){
    at(t,()=>{
      disk(black,[0,0,0],r*1.28)
      axle(iron,[0,0,.045],r*1.03,.095,14,r)
      axle(alloy,[0,0,.11],r*.95,.056,14,r*.8)
      disk(blued,[0,0,.15],r*.5,6)
    })
  }
  build({at,add,box,ellipsoid,axle,disk,sheet,tube,arc,loft,relief,seal})
  const g=new T.BufferGeometry()
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3))
  g.setAttribute("normal",new T.Float32BufferAttribute(nrm,3))
  g.setAttribute("surface",new T.Float32BufferAttribute(col,4))
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2))
  g.setIndex(ix)
  return g
}
// One continuous walnut sweep enters the bottom right corner of the frame.
// The broad front support has an open centre for a floating crystal.
function longBody({loft,at,box,arc,relief,tube,seal,sheet,axle}){
  loft(woodDark,[
    [7,0,-1.28,3.83,1.8,.85],[8,0,-1.51,4.7,2.41,1.18],
    [13,0,-1.94,5.51,3.21,1.5],[21,0,-2.61,6.81,4.03,1.9],
    [27,0,-2.94,7.15,4.5,2.18],[34,0,-3.18,7.86,5.16,2.54],
    [39,0,-3.02,8.4,6.15,2.76],[43,0,-3.05,9.43,7.41,2.51],
    [48,0,-3.13,10.42,8.31,2.24],[54,0,-3.3,10.7,8.55,2.28],
    [61.1,0,-2.1,10.48,8.09,2.74],[63.2,0,-1.93,10.17,7.88,2.91]],6)
  loft(walnut,[
    [12,0,-1.82,5.75,3.36,1.49],[17.7,0,-2.19,6.7,4.14,1.77],
    [22.1,0,-2.51,7.36,4.91,2.09],[26,0,-2.89,7.54,5.18,2.15],
    [30,0,-3.02,7.91,5.68,2.36],[36,0,-3.12,8.32,6.04,2.61],
    [40,0,-3.03,9.32,6.89,2.46],[43,0,-3.02,9.97,7.54,2.42],
    [47.9,0,-3.28,11.21,8.5,2.61],[55,0,-3.17,11.27,8.74,2.29],
    [59.24,0,-2.63,10.81,7.99,2.41],[60.13,0,-2.08,10.49,7.92,2.45]],6)
  loft(slate,[
    [5.9,0,.24,3.51,3.74,.64],[6.36,0,.25,4.75,4.1,.69],
    [9.42,0,.36,5.1,4.38,.83],[13.2,0,.38,5.52,4.49,.79],
    [22.76,0,.39,6.02,4.13,.77],[31.07,0,.25,6.71,4.28,.86],
    [35.8,0,.28,7.85,4.16,.83],[39.76,0,.37,8.62,4.1,.7],
    [46.28,0,.18,9.77,4.63,.88],[52.95,0,.31,10.7,4.6,1.09],
    [58.77,0,.32,10.09,4.02,1],[60.45,0,.35,9.56,3.22,1.3]],3)

  // Dark faceted laminae over the wood. Their upper line lights up at rank II.
  loft(shell,[
    [10.06,0,1.77,4.92,2.1,.22],[11.52,0,1.49,5.46,2.92,.36],
    [14.1,0,1.42,5.81,2.82,.33],[25.56,0,1.26,6.28,2.63,.35],
    [30.64,0,1.33,6.95,2.82,.37],[33.98,0,1.04,7.49,3.31,.48],
    [40.7,0,.89,9.31,3.61,.62],[44.55,0,1.06,9.55,3.21,.72]],2)
  loft(slate,[[9.24,0,2.78,1.96,.79,.27],[13.04,0,2.84,2.25,1.04,.23],
    [27.9,0,2.65,2.69,.99,.27],[34,0,2.53,3.06,1.29,.34],[39.21,0,2.3,3.98,1.17,.41]],2)
  for(const s of [-1,1]){
    const side=s*PI/2
    const stripe=[[s*2.52,1.37,10.61],[s*3.04,1.37,15],[s*3.23,1.26,24.75],
      [s*3.64,1.32,30.77],[s*3.98,1.27,34.41],[s*4.86,1.39,40.5],[s*4.84,1.34,43.89]]
    tube(black,stripe,.382,24,8)
    tube(line,stripe.map(([x,y,z])=>[x+s*.234,y+.044,z]),.216,24,8)
    tube(brass,[[s*1.12,3,11.21],[s*1.24,2.98,15.58],[s*1.48,2.91,29.3],
      [s*1.77,2.84,33.95],[s*2.11,2.73,37.76]],.125,21)
    tube(antique,[[s*2.97,-.33,14.33],[s*3.19,-.4,23.54],[s*3.6,-.41,30.2],
      [s*4.24,-.59,35.9],[s*4.76,-.74,41.1]],.112,21)
    for(const z of [13,28.67,33.14,39.4]){
      const x=s*(2.89+Math.max(0,z-17)*.034+Math.max(0,z-29)*.113)
      seal([x,.3,z,0,side],.209)
    }
  }
  // Slim raised chevrons keep the silhouette angular from oblique views.
  for(let i=0;i<5;i++){
    const z=15.4+i*2.77
    for(let s of [-1,1])box(i===0?yellow:blued,[s*.53,3.4-.019*(z-15.4),z,.024,s*.52],[1.13,.16,.34],.069)
  }
  for(const [z,w,h] of [[11.3,6.43,5.54],[23,7.68,6.71],[39.21,9.92,7.23]]){
    const y=z<15?0:z<30?-.42:-.94
    loft(rubber,[[z-.69,0,y,w,h,1.22],[z-.52,0,y,w+.29,h+.26,1.26],
      [z+.41,0,y,w+.28,h+.22,1.25],[z+.68,0,y,w,h,1.2]],3)
    loft(z<15?yellow:antique,[[z-.34,0,y,w+.31,h+.33,1.32],[z+.16,0,y,w+.33,h+.37,1.34]],3)
  }
  // Crescent cradles for the spectral prism. No solid object connects it to them.
  for(let s of [-1,1]){
    const view=s===-1?1:-1
    const cut=(surface,x,d,shape,r=.07)=>relief(surface,[s*x,0,0,0,s*PI/2],shape.map(([z,y])=>[view*z,y]),d,r)
    cut(slate,2.12,1.03,[[-3.73,-.38],[-2.65,-1.52],[2.5,-1.72],[6.71,-2.63],[9.83,-2.52],
      [12.41,.7],[10.5,2.63],[4.67,2.94],[2.75,1.76],[5.53,.39],[4.03,-.12],[.13,.07]],.115)
    cut(brass,2.703,.13,[[-3.63,-.43],[-2.82,-.79],[2.96,-.77],[6.7,-1.85],[8.93,-1.61],[8.03,-2.32],
      [6.8,-2.28],[2.76,-1.31],[-2.51,-1.16]],.042)
    cut(yellow,2.724,.13,[[3.81,1.76],[5.49,2.56],[9.5,2.32],[8.47,1.65],[5.28,1.14]],.068)
    cut(glow,2.745,.13,[[-2.22,-.455],[1.33,-.486],[1.79,-.23],[-1.71,-.189]],.029)
    seal([s*2.81,.16,7.21,0,s*PI/2],.442)
  }
  loft(iron,[[-2.86,0,-1.479,3.76,.49,.22],[-2.48,0,-1.51,4.96,.83,.4],
    [3.91,0,-1.79,4.63,1.13,.55],[9.24,0,-1.7,5.36,1.58,.69]])
  box(yellow,[0,-1.63,-2.26],[4.47,.76,.53],.171)
  // Leather and hand-polished collars at the proximal shoulder.
  loft(leather,[[60,0,-2,10.83,8.94,2.44],[60.43,0,-1.94,11.5,9.53,2.61],
    [63.45,.03,-1.93,11.45,9.65,2.57],[63.72,.05,-2.11,10.94,9.03,2.38]],6)
  for(const z of [60.5,63.14]){
    loft(brass,[[z,0,-1.96,11.66,9.77,2.7],[z+.19,.02,-1.95,11.67,9.82,2.73]],6)
  }
  loft(walnut,[[63.39,0,-1.94,10.96,9.18,2.68],[65.13,0,-1.33,11.21,8.41,2.92],
    [68.32,0,-.17,10.24,5.63,2.36],[71.85,0,.15,9.53,4.98,2.18],
    [75.12,0,-.64,10.3,6.51,2.75],[79.48,0,-2.24,11.23,9.37,2.88],
    [81.7,0,-3.32,11.42,10.92,3.14]],7)
  loft(slate,[[64.36,0,1.83,6.55,1.84,.77],[65.65,0,2.02,7.65,2.34,1.07],
    [69.84,0,2.35,8.44,2.73,1.27],[75.2,0,2.23,8.78,2.97,1.41],
    [80.17,0,1.56,8.67,2.62,1.19],[81.68,0,1.09,8.58,2.33,1.03]],5)
  loft(shell,[[63.39,0,-5.24,8.38,2.53,1.23],[65.93,0,-6.14,8.03,2.41,1.09],
    [68.13,0,-7.41,7.17,2.53,1.21],[72.84,0,-8.22,6.94,2.49,1.18],
    [78.14,0,-8.41,8.42,3.58,1.62],[81.88,0,-7.38,11.09,6.42,2.56]],6)
  loft(rubber,[[80.69,0,-3.47,11.46,13.21,2.91],[81.79,0,-3.61,11.9,14.3,3.11],
    [83.22,0,-3.81,11.99,14.1,3.21],[83.98,0,-3.89,11.35,13.42,3.35]],6)
  loft(antique,[[81.93,0,-3.66,11.99,14.39,3.19],[82.31,0,-3.69,12.04,14.44,3.16]],6)
  for(let k=0;k<9;k++){
    const z=66.19+k*1.52
    const y=3.37+.374*Math.cos((z-71.54)*.251)
    box(black,[0,y,z,.095*Math.sin((z-71.54)*.251)],[5.6,.44,.74],.215,2)
    box(blued,[0,y+.159,z,.095*Math.sin((z-71.54)*.251)],[4.73,.19,.38],.093)
  }
  for(const s of [-1,1]){
    tube(iron,[[s*3.07,2.65,64.49],[s*3.91,2.87,67.1],[s*4.29,2.58,73.4],
      [s*4.38,2.17,76.45],[s*4.16,1.84,80.95]],.263,18)
    tube(line,[[s*3.07,2.85,64.49],[s*3.91,3.07,67.1],[s*4.31,2.8,73.4],
      [s*4.39,2.39,76.45],[s*4.16,2.06,80.95]],.101,18)
    tube(antique,[[s*3.88,-5.11,63.26],[s*4.06,-6.21,65.8],
      [s*3.54,-7.56,68.79],[s*3.48,-8.29,73],[s*4.26,-8.43,78.55],[s*5.29,-7.55,81.89]],.179,16)
    // The fossil medallion and suspended geological strata in the split tail.
    at([s*4.22,-3.43,73.87,0,s*PI/2],()=>{
      const path=[[-7.72,2.27],[-4.83,3.34],[3.58,3.31],[7.62,1.47],[7.4,-3.85],
        [4.23,-4.43],[-3.6,-4.01],[-6.71,-2.56]].map(([x,y])=>[-s*x,y])
      relief(antique,[0,0,-.69],path,1.81,.17)
      relief(slate,[0,0,-.23],path.map(([x,y])=>[x*.952,y*.886]),1.19,.079)
      axle(blued,[0,.06,.24],2.96,1.31,24,2.63)
      arc(brass,2.19,2.61,.57,.97,0,TAU,.112,32)
      axle(slate,[0,.01,1.01],2.21,.38,24)
      arc(antique,.96,2.01,.36,1.34,.08,4.72,.124,20)
      arc(antique,.34,1.03,.36,1.34,4.55,4.92,.109,18)
      for(let j=0;j<12;j++){
        const a=.21+j*.391
        box(walnut,[Math.cos(a)*1.51,Math.sin(a)*1.51,1.54,0,0,a],[.81,.079,.08],.034)
      }
      for(const q of [-1,1])for(let i=0;i<3;i++){
        box(iron,[q*(3.48+i*.81),-1.11,.508,0,0,-q*.227],[.428,2.11-.3*i,.38],.159)
      }
    })
  }

  // Inlaid brass and enamel, with the same three-toed emblem as the camps.
  for(const s of [-1,1])at([s*5.469,-2.33,50.88,-.093,s*PI/2,-s*.02],()=>{
    const plaque=[[-7.87,-.71],[-6.58,-1.83],[6.53,-1.83],[7.68,-.58],[7.68,.77],
      [6.69,1.84],[-5.83,1.84],[-7.87,.77]]
    relief(black,[0,0,-.17],plaque,.62,.139)
    relief(brass,[0,0,.157],plaque,.17,.074)
    relief([0x26373c,1],[0,0,.244],plaque.map(([x,y])=>[x*.964,y*.896]),.128,.041)
    sheet(crest,[-.14,.02,.365],11.23,3.09)
    seal([-6.72,.14,.326],.264);seal([6.48,.14,.326],.264)
  })
  // Five small relief stars shine individually as the expedition advances.
  for(const s of [-1,1])at([s*5.11,.579,51.57,-.183,s*PI/2,-s*.009],()=>{
    box(blued,[0,0,-.21],[14.72,1.91,.73],.305,2)
    box(black,[0,.02,.117],[12.84,1.55,.29],.122)
    for(let i=0;i<5;i++){
      const path=Array.from({length:10},(_,k)=>{
        const a=k*PI/5+PI/2,r=k%2?.274:.69
        return [r*Math.cos(a),r*Math.sin(a)]
      })
      relief([0xfac459,20+i],[-4.82+i*2.42,0,.336],path,.058,.018)
    }
    for(let s of [-1,1])seal([s*6.79,.02,.189],.212)
  })
  for(const s of [-1,1])at([s*5.52,-2.12,58.92,-.16,s*(PI/2-.088),-s*.12],()=>{
    box(blued,[0,0,0],[1.41,5.22,.71],.29)
    box(yellow,[0,0,.35],[1.18,4.52,.41],.17)
    for(let i=0;i<3;i++)box(black,[0,i*.68-.69,.574,0,0,-.27],[1.03,.22,.077],.033)
  })
}
// The high, elongated crown is a suspended crystal reliquary. Its near face
// is an instrument panel and the slot along the side exposes the levitating gem.
function crown({at,box,loft,tube,arc,seal,axle,sheet,relief}){
  loft(shell,[[33.16,0,2.38,4.1,.71,.31],[34.86,0,2.6,6.42,1.56,.64],
    [40.35,0,2.78,8.23,1.97,.77],[51.41,0,2.66,9.25,2.04,.72],
    [58.03,0,2.51,8.82,1.67,.67],[59.8,0,2.36,6.67,1.07,.42]])
  for(const z of [38.32,53.35]){
    box(black,[0,3.98,z],[6.68,3.51,3.77],.78,2)
    box(shell,[0,4.12,z],[6.84,3.38,3.59],.7,2)
    box(antique,[0,4.01,z],[7.24,2.86,.97],.42,2)
    seal([-3.69,3.74,z,0,-PI/2],.425)
  }
  at([0,6.57,0],()=>{
    axle(black,[0,0,35.65],3.54,8.54,20,2.21)
    axle(shell,[0,0,33.18],3.83,6.18,20,3.11)
    axle(slate,[0,0,30.77],3.61,2.43,20,3.82)
    axle(brass,[0,0,32.13],3.74,.47,20,3.68)
    axle(brass,[0,0,30.04],3.68,.54,20,3.72)
    arc(iron,3.57,3.88,.97,31.28,0,TAU,.107,32)
    axle(yellow,[0,0,33.18],3.58,.81,20,3.49)
    for(let i=0;i<16;i++){
      const a=TAU*i/16
      box(blued,[3.19*Math.cos(a),3.19*Math.sin(a),35.81,0,.043,a],[.45,.57,2.31],.13)
    }
    axle(antique,[0,0,38.39],3.12,.93,20,2.87)
    axle(slate,[0,0,39.12],2.96,1.19,20,2.69)
    axle(glow,[0,0,39.68],2.42,.35,20,2.49)
    axle(iron,[0,0,39.824],2.57,.388,20,2.23)
    arc(brass,1.47,2.08,.208,40,0,TAU,.051,24)
    axle(slate,[0,0,40.021],1.51,.22,20)
    arc(glow,.97,1.302,.122,40.157,0,TAU,.052,24)
    // An open skylight through the crown leaves the gem readable even in shade.
    for(const a of [-1.23,.54,2.14]){
      const r=a===2.14?2.16:2.4
      box(blued,[r*Math.cos(a),r*Math.sin(a),44.94,0,0,a],[.83,.88,11.69],.32,2)
      box(brass,[(r+.34)*Math.cos(a),(r+.34)*Math.sin(a),44.94,0,0,a],[.27,.44,11.29],.124)
    }
    axle(iron,[0,0,49.93],1.69,.67,20,2.17)
    axle(glow,[0,0,50.27],2.18,.21,20)
    axle(blued,[0,0,50.89],2.274,1.07,20,3.35)
    axle(brass,[0,0,50.88],3.22,.55,20,3.48)
    axle(slate,[0,0,52.92],3.36,4.22,20,3.91)
    for(const z of [51.8,53.7]){
      arc(antique,3.46,3.98,.274,z,0,TAU,.071,20)
    }
    // A small circular observatory badge on the visible cheek.
    for(let s of [-1,1])at([s*3.51,.042,52.14,0,s*PI/2,.016],()=>{
      axle(black,[0,0,0],1.61,1.28,16)
      axle(iron,[0,0,.69],1.47,.66,16)
      arc(brass,1.01,1.5,.4,1.01,0,TAU,.04,24)
      axle(blued,[0,0,1.1],1.12,.42,16)
      for(let j=0;j<4;j++)at([0,0,1.33,0,0,j*PI/2],()=>{
        relief(j===0?yellow:alloy,[0,0,.04],[[-.195,.214],[0,.91],[.195,.214],[0,.061]],.073,.022)
      })
    })
  })
  // Close readout and weather seal, turned toward the player's eye.
  at([0,6.45,56.43,-.253,-.431,.016],()=>{
    const badge=[[-4.32,-1.34],[-2.58,-3.22],[2.67,-3.22],[4.32,-1.41],
      [4.32,1.49],[2.61,3.23],[-2.61,3.23],[-4.32,1.49]]
    relief(black,[0,0,-1.02],badge,3.6,.32)
    relief(shell,[0,0,-.37],badge,2.44,.21)
    relief(brass,[0,0,.847],badge,.225,.127)
    relief(slate,[0,0,.967],badge.map(([x,y])=>[x*.954,y*.954]),.36,.129)
    box(black,[0,.02,1.09],[6.84,4.52,.52],.238,2)
    sheet(panel,[0,.02,1.366],6.42,4.06)
    for(let s of [-1,1]){
      seal([s*3.926,-.02,1.189],.273)
      box(antique,[s*3.585,2.02,1.159,0,0,-s*.797],[1.44,.36,.33],.14,2)
      box(iron,[s*3.513,-1.99,1.168,0,0,s*.799],[1.36,.295,.33],.126)
    }
    box(yellow,[0,2.76,1.271],[2.71,.34,.23],.113)
    for(let i=-1;i<=1;i++)box(black,[i*.44,2.76,1.388],[.224,.29,.061],.029)
    box(shadow,[0,-2.62,1.173],[4.45,.32,.27],.11)
    box(glow,[0,-2.63,1.292],[3.58,.104,.13],.044)
  })
  // Polished strip under the side of the crown.
  for(let s of [-1,1])at([s*4.59,2.18,48.88,-.142,s*(PI/2-.065),-s*.041],()=>{
    box(black,[0,0,0],[17.71,1.27,.91],.344,2)
    box(shell,[0,0,.276],[17.53,1.13,.53],.222,2)
    box(line,[0,0,.481],[15.9,.298,.25],.104)
    for(let j of [-1,1])box(brass,[8.14*j,.015,.47],[.85,.99,.404],.16)
  })
  tube(leather,[[-3.71,2.15,35.86],[-4.87,1.76,37.36],[-5.51,.58,40.69],[-5.5,-.32,43.53]],.317)
  for(const [x,y,z] of [[-4.1,2.29,35.98],[-5.44,-.38,43.52]]){
    box(blued,[x,y,z,.27],[.97,1.04,1.3],.24,2)
    seal([x-.51,y,z,0,-PI/2],.27)
  }
}

// Long faceted prisms use explicitly flat triangular cuts. Turning the crystal
// changes the visible facets, internal streaks and reflected environment.
function prism({add},transform,length,radius,n=7){
  const vertices=[],uv=[]
  const rows=[[-.5,.005,.12],[-.26,.94,.02],[-.176,1,.04],[.241,.812,.166],[.5,.012,.51]]
  function point(row,i){
    const [z,w,a]=rows[row],theta=i*TAU/n+a
    vertices.push(radius*w*Math.cos(theta),radius*w*Math.sin(theta),z*length)
    uv.push(i/n,z+.5)
  }
  for(let i=0;i<n;i++)for(let r=0;r<4;r++){
    point(r,i);point(r,i+1);point(r+1,i+1)
    point(r,i);point(r+1,i+1);point(r+1,i)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals();add(g,gem,transform)
}

function carbonMantles({at,box,loft,relief,seal,arc,axle}){
  // The third workshop rank adds woven composite cheek pieces to the
  // open front, upper arch and shoulders. The walnut remains visible below.
  for(let s of [-1,1]){
    at([s*4.241,-2.16,31.12,.035,s*(PI/2-.058),s*.016],()=>{
      const path=[[-7.11,.843],[6.79,.843],[7.43,-.142],[5.01,-1.39],
        [-4.6,-1.22],[-7.09,-.48]].map(([x,y])=>[-s*x,y])
      relief(black,[0,0,-.321],path,.881,.136)
      relief(shell,[0,0,.129],path.map(([x,y])=>[x*.99,y*.86]),.148,.069)
      for(let j=0;j<5;j++)box(rubber,[j*1.35-2.7,-.16,.218,0,0,.475],[.42,1.37,.35],.162)
      for(let j of [-1,1])seal([j*5.79,.03,.277],.186)
    })
    at([s*5.022,.78,68.12,-.342,s*(PI/2-.087),s*.078],()=>{
      const shape=[[-4.34,.539],[4.91,.54],[7.55,.12],[3.77,-1.58],[-2.8,-1.59],
        [-4.24,-.57]].map(([x,y])=>[-s*x,y])
      relief(iron,[0,0,-.189],shape,.357,.101)
      relief(slate,[0,0,.019],shape.map(([x,y])=>[x*.96,y*.87]),.227,.079)
      for(let k=0;k<3;k++)box(antique,[.83*k-.71,-.469,.24,0,0,.42],[.298,1.17,.138],.065)
    })
    at([s*4.255,4.113,49.94,.144,s*(PI/2+.022),-s*.03],()=>{
      const cheek=[[-3.72,-.63],[-2.62,.12],[1.49,.12],[2.68,1.65],[3.98,1.28],
        [3.4,-1.35],[-2.87,-1.53]].map(([x,y])=>[-s*x,y])
      relief(blued,[0,0,-1.022],cheek,2.035,.17)
      relief(shell,[0,0,.078],cheek,.211,.075)
      box(line,[0,-.68,.248],[4.32,.201,.105],.047)
      for(const q of [-1,1])seal([q*2.7,-.68,.227],.21)
    })
  }
  at([0,6.57,0],()=>{
    for(let i=0;i<3;i++){
      const a=i*TAU/3+.26
      arc(slate,3.54,4.11,4.14,33.48,a,1.72,.123,14)
      arc(line,4.04,4.143,.309,33.19,a+.211,1.354,.043,15)
    }
    axle(shell,[0,0,29.88],3.24,.47,20)
  })
}

function laurels({at,arc,box,loft,tube,relief}){
  // The gold inlays and paired swept mantles only appear on the upper ranks.
  for(let s of [-1,1]){
    loft(crestGold,[[7.9,s*2.83,1.16,.22,.35,.08],[10.72,s*3.07,1.84,.49,.79,.17],
      [15.76,s*3.41,2.02,.52,.62,.16],[20.16,s*3.48,2.17,.11,.21,.045]])
    tube(crestGold,[[s*3.21,-.51,18.43],[s*3.5,-.77,27.28],[s*4.77,-.81,38.87],[s*4.72,-.16,40.31]],.12,19)
    tube(crestGold,[[s*4.46,1.86,41.49],[s*4.48,2.93,42.28],[s*4.61,3.02,44.88],
      [s*4.72,3.09,48.71],[s*4.92,2.87,51.47],[s*4.93,2.07,52.31]],.128,20)
    tube(crestGold,[[s*3.25,2.24,64.77],[s*3.86,2.54,67.1],[s*4.24,2.25,73.4],
      [s*4.32,1.84,76.45],[s*4.07,1.36,80.95]],.155,18)
    at([s*4.29,6.612,52.14,0,s*PI/2],()=>{
      arc(crestGold,1.13,1.66,.35,.37,0,TAU,.076,26)
    })
    at([s*5.51,-4.59,51.58,-.34,s*PI/2],()=>{
      const leaf=[[-7.01,.36],[6.68,.36],[4.26,-.65],[-4.13,-.65]]
      relief(crestGold,[0,0,0],leaf,.166,.054)
      for(let i=-1;i<=1;i++)box(black,[1.52*i,-.126,.159,0,0,.59],[.44,.42,.13],.054)
    })
  }
  at([0,6.57,0],()=>{
    for(const z of [37.61,51.47])arc(crestGold,2.85,3.67,.61,z,0,TAU,.125,24)
    arc(crestGold,3.17,3.84,.335,34.35,0,TAU,.067,24)
    arc(crestGold,3.74,4.237,.689,31.42,0,TAU,.136,32)
    arc(crestGold,3.57,4.148,.88,35.42,0,TAU,.131,32)
    for(const angle of [PI*.27,PI*.73,PI*1.3,PI*1.7])at([0,0,0,0,0,angle],()=>{
      box(crestGold,[3.71,0,32.86],[.48,.61,2.67],.154)
    })
  })
  at([0,6.45,56.43,-.253,-.431,.016],()=>{
    for(let s of [-1,1]){
      box(crestGold,[s*4.311,.017,1.16],[.384,2.26,.429],.169)
      for(let j of [-1,1])box(crestGold,[s*3.481,j*2.184,1.123,0,0,-s*j*.799],[2.08,.419,.43],.151)
    }
  })
}
// A left hand cups the front of the instrument. The sleeve follows a separate
// oblique axis so the wrist connects into the lower edge instead of the right.
function gauntlet({at,loft,box,ellipsoid,tube,seal}){
  const suede=[0x675943,3],binding=[0x161e23,4]
  loft(kevlar,[
    [24.9,-1.3,-5.7,4.8,2.1,1.02],[26.04,-.83,-5.62,8.17,3.98,1.87],
    [28.8,-.52,-5.76,9.28,5.03,2.49],[32.6,-.84,-5.87,10.65,5.76,2.78],
    [35.55,-1.54,-6.59,11.56,6.17,3.05],[38.49,-3.18,-7.76,10.88,6.63,3.18],
    [40.9,-5.24,-9.41,8.75,7.36,3.55],[43.22,-7.4,-10.48,6.45,5.75,2.8]],7)
  for(let i=0;i<4;i++){
    const z=26.23+2.42*i, y=-5.4-.31*i
    ellipsoid(kevlar,[1.98,y,z,0,.03,.45],[3.26,1.88,1.33],16)
    ellipsoid(suede,[3.49,y+1.6,z,-.11,.04,.57],[1.81,2.57,1.23],16)
    ellipsoid(rubber,[4.44,y+2.72,z,-.09,.043,.19],[1.37,1.38,1.15],16)
    tube(binding,[[-3.97+i*.38,y-.39,z],[.2,y-1.42,z-.13],[3.43,y-.48,z-.16],
      [4.57,y+1,z-.14]],.123,8)
  }
  // Opposed thumb. A slightly raised, three-piece guard follows the joints.
  loft(kevlar,[
    [25.37,-4.88,-1.96,.97,1.08,.46],[25.73,-5.03,-1.78,2.16,2.08,.99],
    [26.65,-5.14,-1.62,2.97,3.08,1.42],[28.62,-5.23,-1.75,3.24,3.38,1.59],
    [29.73,-5.32,-2.16,3.21,3.48,1.54],[31.93,-5.51,-3.02,3.61,4.12,1.71],
    [34.39,-5.91,-4.29,4.22,5.34,2.05],[36.78,-6.02,-5.72,5.04,6.35,2.49],
    [39.35,-5.97,-7.68,5.98,7.66,2.82],[41.72,-6.87,-9.44,6.61,6.29,2.96],
    [42.68,-7.81,-10.29,5.37,4.88,2.41]],8)
  ellipsoid(rubber,[-5.46,-1.47,27.35,.17,.028,.34],[1.54,1.62,2.29],26)
  tube([0x535649,3],[[-6.93,-1.48,26.86],[-6.81,-.96,27.23],[-6.45,-.4,27.66],
    [-5.94,.09,27.93],[-5,.08,28.28],[-4.45,-.21,28.44]],.065,12)
  at([-6.68,-2.481,31.8,.421,-.135,.723],()=>{
    box(hide,[0,0,0],[2.43,1.38,5.17],.645,3)
    for(let i=0;i<4;i++)box(binding,[0,.64,-1.46+i*.94],[1.93,.44,.63],.182,2)
    for(let j=0;j<10;j++)for(let s of [-1,1]){
      box([0x94845a,3],[s*.981,.568,.418*j-1.89],[.086,.092,.218],.039)
    }
  })
  tube(binding,[[-6.53,-2.71,26.44],[-6.84,-3.31,29.52],[-7.74,-4.85,33.94],
    [-8.41,-5.96,36.26],[-8.98,-7.15,38.69],[-9.09,-8.87,40.44]],.196,18)
  tube([0x807961,3],[[-6.71,-2.5,26.35],[-6.93,-3.15,29.56],[-7.86,-4.64,33.87],
    [-8.54,-5.85,36.33],[-9.08,-7.01,38.76],[-9.21,-8.8,40.37]],.057,18)
  at([-7.56,-4.02,36.69,.738,-.226,.46],()=>{
    box(suede,[0,0,.7],[3.63,1.39,7.51],.658,3)
    for(let i=0;i<3;i++)box(rubber,[0,.69,-1.04+i*1.35],[3.04,.475,.918],.219,2)
    box(yellow,[0,.711,3.197],[1.37,.235,.42],.111)
    for(let i=0;i<12;i++)for(let s of [-1,1]){
      box([0x94845a,3],[s*1.588,.548,i*.47-1.812],[.089,.075,.343],.034)
    }
  })
  at([-7.21,-9.93,41.67,.445,-1.073,.176],()=>{
    loft(sleeve,[
      [-3.34,0,0,7.03,7.41,3.49],[.14,0,.05,10.42,8.88,4.27],
      [5.06,.12,.19,11.38,10.22,4.88],[7.56,.33,.32,13.41,11.87,5.7],
      [9.07,.62,.56,13.29,12.41,5.87],[11.88,.51,.37,12.32,11.54,5.62],
      [14.42,.51,.27,14.67,13.19,6.42],[18.89,.39,.41,14.45,13.8,6.72],
      [24.51,.19,.53,15.75,14.7,7.11],[32.51,-.14,.12,16,15.7,7.71]],9)
    loft(rubber,[[-2.17,0,0,10.07,8.06,3.94],[-1.28,0,0,11.64,9.43,4.66],
      [.02,0,.069,12.24,10.32,5.09],[4.56,0,.22,13.34,11.51,5.7],
      [5.21,0,.18,12.76,10.66,5.1]],8)
    loft(kevlar,[[-.55,0,.02,12.32,10.41,5.06],[-.2,0,.08,12.67,10.77,5.27],
      [3.7,0,.19,13.68,11.96,5.89],[4.2,0,.23,13.6,11.81,5.81]],8)
    loft(stitch,[[.27,0,.08,12.9,11.1,5.45],[.46,0,.08,12.99,11.18,5.49]],8)
    loft(leather,[[3.01,0,.19,13.67,11.9,5.88],[3.43,0,.19,13.77,12.09,5.97]],8)
    at([-1.56,5.49,1.8,-.135,.018,.24],()=>{
      box(rubber,[0,0,0],[5.53,.85,4.41],.41,2)
      box(iron,[0,.43,0],[5.14,.4,4.02],.196,2)
      box(kevlar,[0,.46,0],[5.57,.58,2.7],.25,2)
      for(let j of [-1,1]){
        box(blued,[j*1.95,.68,0],[.57,.62,3.97],.261,2)
        box(brass,[j*1.95,.965,0],[.32,.152,2.53],.069)
      }
      box(leather,[0,.787,0],[2.35,.25,1.93],.108)
      for(let j=0;j<3;j++)box(stitch,[j*.58-.58,.933,0],[.12,.115,1.36],.053)
    })
  })
}

export function buildModel(parts,material,exhibit=false){
  const mesh=(name,build)=>new T.Mesh(parts[name]??=assembly(build),material)
  const equipment=mesh("body",h=>{longBody(h);crown(h)})
  const hand=exhibit?null:mesh("hand",gauntlet)
  const mantles=mesh("carbon",carbonMantles)
  const ornaments=mesh("gold",laurels)
  const tipJewel=mesh("tip",h=>prism(h,[0,0,0],7.27,1.428))
  const heart=mesh("heart",h=>prism(h,[0,0,0],6.82,1.45))
  const flares=mesh("satellites",h=>{
    for(let i=0;i<3;i++){
      const a=i*TAU/3
      prism(h,[Math.cos(a)*3.49,Math.sin(a)*3.49,0,.1*Math.cos(a),.13*Math.sin(a),a],4.22,.791,5)
      h.arc(crestGold,3.08,3.47,.56,.58,a+.327,1.405,.098,11)
      h.arc(glow,3.18,3.36,.212,.873,a+.435,1.156,.062,11)
    }
  })
  return {equipment,hand,mantles,ornaments,tipJewel,heart,flares}
}
