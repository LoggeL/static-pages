import {canal,canalSurface} from './canal.js'
import {districtWidth,districtDepth} from './district.js'
import {V,X,Y,Z,Q,rng,clamp,mix,TAU} from './math.js'
import {box,pipe,quad,rod,rail} from './building.js'
import {MeshBatch} from './geometry.js'

function towerCrane(o,x,z,h,bearing,reach){
  const direction=V(Math.cos(bearing),0,Math.sin(bearing))
  const across=V(-direction.z,0,direction.x)
  const pt=(s,y,d=0)=>V(x,y,z).addScaledVector(direction,s).addScaledVector(across,d)
  const strip=(a,b,t,skin='crane')=>rod(o,a,b,t,t,skin)
  for(const s of [-1,1])for(const a of [-1,1]){
    strip(pt(a,0,s),pt(a,h,s),.225)
    for(let i=0;i<8;i++){
      const y=i*h/8
      strip(pt(a,y,s),pt(-a,y+h/8,s),.108)
      strip(pt(a,y,s),pt(a,y+h/8,-s),.108)
      strip(pt(a,y,s),pt(a,y,-s),.133)
    }
  }
  pipe(o,pt(0,h),pt(0,h+1.5),1.85,'dark',0xffffff,10)
  for(const s of [-1,1]){
    strip(pt(-reach*.34,h+2,s),pt(reach,h+2,s),.234)
    strip(pt(-reach*.34,h+3.68,s),pt(reach,h+3.68,s),.157)
    for(let i=-6;i<18;i++){
      const xa=i*reach/18,xb=(i+1)*reach/18
      strip(pt(xa,h+2,s),pt(xb,h+3.68,s),.086)
      strip(pt(xa,h+3.68,s),pt(xb,h+2,s),.086)
      strip(pt(xa,h+2,s),pt(xa,h+2,-s),.101)
    }
    strip(pt(2,h+3,s),pt(-.7,h+9,s),.225)
    strip(pt(-3,h+3,s),pt(-.7,h+9,s),.225)
    for(const a of [-.32,.42,.89])strip(pt(-.7,h+9,s),pt(a*reach,h+3.62,s),.052,'dark')
    strip(pt(.71*reach,h+1.97,s*.36),pt(.71*reach,h-8.8,s*.14),.039,'dark')
  }
  box(o,pt(3,h+1),V(2.3,2,2.4),'crane')
  box(o,pt(3,h+1.2),V(2.42,1.32,2.48),'skyglass')
  box(o,pt(.71*reach,h+1.62),V(1.44,.68,2.4),'frame')
  box(o,pt(.71*reach,h-9),V(.63,1.15,.62),'crane')
  for(let i=0;i<5;i++)box(o,pt(-reach*.328+i*.68,h+1.22),V(1.33,3.54,2.35),'concrete')
}
function cables(o,a,b,sag,width){
  let last=a
  for(let i=1;i<=16;i++){
    const t=i/16
    const p=a.clone().lerp(b,t)
    p.y-=sag*4*t*(1-t)
    rod(o,last,p,width,width,'dark')
    last=p
  }
}
function pylon(o,x,z,h){
  const pt=(i,t,j)=>V(x+i*(.59+2.32*(1-t)**2),h*t,z+j*(.59+2.32*(1-t)**2))
  for(const s of [-1,1])for(const j of [-1,1]){
    for(let i=0;i<9;i++){
      const t=i/9,b=(i+1)/9
      rod(o,pt(s,t,j),pt(s,b,j),.15,.15,'frame')
      rod(o,pt(s,t,j),pt(-s,b,j),.085,.085,'frame')
      rod(o,pt(s,t,j),pt(s,b,-j),.085,.085,'frame')
    }
    for(const y of [.66,.81,.97]){
      const p=V(x+6*s,h*y,z+j)
      rod(o,pt(s,y,j),p,.115,.115,'frame')
      rod(o,pt(s,y-.12,j),p,.095,.095,'frame')
      box(o,p.clone().addScaledVector(Y,-.46),V(.28,1,.28),'dark')
    }
  }
}
function barrier(o,x,z,rot,length=3.12){
  const q=Q().setFromAxisAngle(Y,rot)
  const pt=(x0,y,z0)=>V(x0,y,z0).applyQuaternion(q).add(V(x,0,z))
  box(o,pt(0,.176,0),V(length,.35,.76),'cement',0xaba9a6,q)
  box(o,pt(0,.54,0),V(length-.08,.78,.368),'concrete',0xcccbc6,q)
  for(const s of [-1,1]){
    const center=pt(0,.672,.192*s)
    quad(o,center,V((length-.29)*s,0,0).applyQuaternion(q),V(0,.376,0),'hazard',0xffffff,[0,0,1.34,1])
    box(o,pt(.38*length*s,.944,0),V(.15,.041,.19),'dark',0xffffff,q)
    box(o,pt(.28*length*s,.107,.385*s),V(.35,.219,.015),'frame',0xffffff,q)
  }
}
function container(o,x,y,z,rot,color) {
  const q=Q().setFromAxisAngle(Y,rot)
  const pt=(a,b,c)=>V(a,b,c).applyQuaternion(q).add(V(x,y,z))
  const block=(a,b,c,w,h,d,skin,tint)=>box(o,pt(a,b,c),V(w,h,d),skin,tint,q)
  block(0,1.24,0,5.97,2.48,2.41,'container',color)
  for(const s of [-1,1]){
    for(const j of [-1,1]){
      block(3*s,1.25,1.18*j,.168,2.51,.163,'paint',color)
      block(0,1.251+1.161*j,1.2*s,6.11,.16,.12,'paint',color)
      block(3.018*s,1.253,.561*j,.076,2.27,1.105,'paint',color)
      for(const a of [.23,.83])block(3.08*s,1.25,a*j,.045,2.358,.053,'zinc')
    }
    quad(o,pt(-1.88*s,1.73,1.214*s),V(s*1.52,0,0).applyQuaternion(q),V(0,.72,0),'logo')
  }
}
function shed(o,x,z,w,d,height,skin){
  box(o,V(x,height*.5,z),V(w,height,d),skin)
  box(o,V(x,height*.143,z),V(w+.18,height*.287,d+.18),'cement')
  box(o,V(x,height+.075,z),V(w+.85,.39,d+.93),'dark')
  for(const s of [-1,1]){
    box(o,V(x,.72*height,z+s*d*.5),V(w-.22,height*.194,.08),'skyglass')
    box(o,V(x+s*w*.5,.72*height,z),V(.09,height*.194,d-.4),'skyglass')
    for(let u=-w*.5;u<=w*.5;u+=2.74)box(o,V(x+u,.72*height,z+s*d*.5),V(.15,height*.283,.14),'zinc')
    for(let u=-d*.5;u<=d*.5;u+=2.74)box(o,V(x+s*w*.5,.72*height,z+u),V(.14,height*.283,.16),'zinc')
    const p=V(x+w*.24*s,height,z)
    pipe(o,p,p.clone().addScaledVector(Y,2.46),.54,'zinc',0xffffff,10)
    pipe(o,p.clone().addScaledVector(Y,2.22),p.clone().addScaledVector(Y,2.58),.72,'dark',0xffffff,10)
  }
}
function floodlamp(o,x,z){
  const dir=V(x,0,z).normalize().negate()
  box(o,V(x,.42,z),V(.59,.84,.59),'cement')
  pipe(o,V(x,.74,z),V(x,9.3,z),.137,'zinc',0xffffff,8,.078)
  const side=V(dir.z,0,-dir.x)
  for(let j=0;j<2;j++){
    const p=V(x,8.52+j*.58,z)
    rod(o,p.clone().addScaledVector(side,-1.34),p.clone().addScaledVector(side,1.34),.098,.097,'dark')
    for(let i=-1;i<=1;i++){
      const pt=p.clone().addScaledVector(side,i*.816).addScaledVector(dir,.214)
      rod(o,pt.clone().addScaledVector(side,-.378),pt.clone().addScaledVector(side,.378),.41,.465,'dark')
      quad(o,pt.addScaledVector(dir,.222),side.clone().multiplyScalar(.64),V(0,.315,0),'light')
    }
  }
}
function cone(o,x,z){
  box(o,V(x,.039,z),V(.44,.078,.44),'dark')
  const s=[.184,.119,.078,.035]
  for(let i=0;i<3;i++){
    pipe(o,V(x,.078+i*.21,z),V(x,.078+(i+1)*.21,z),s[i],i===1?'white':'red',0xffffff,9,s[i+1])
  }
}
export function makeYard(){
  const o={extras:[]},r=rng(266),mesh=new MeshBatch(131072)
  // Large apron, drainage grates, concrete seams and faded paint.
  quad(o,V(0,-.012,0),V(80,0,0),V(0,0,-70),'ground',0xffffff,[0,0,8.6,7.53])
  quad(o,V(0,-.065,0),V(330,0,0),V(0,0,-330),'terrain',0xffffff,[0,0,18,18])
  const line=(x,z,w,d,color=0xffffff)=>quad(o,V(x,.004,z),V(w,0,0),V(0,0,-d),'line',color,[0,0,w,d])
  for(const s of [-1,1]){
    for(let i=-4;i<=4;i++){
      line(s*12.32,i*3.7,.155,3.27)
      line(i*4.4,10.06*s,3.98,.166)
    }
    line(s*12.64,0,.074,31.9)
    line(0,10.35*s,39.4,.08)
    for(let i=0;i<18;i++){
      const z=14.75*s
      box(o,V(i*2.7-22.95,.002,z),V(2.57,.026,.354),'iron')
      if(i%3===0)box(o,V(i*2.7-22.95,.022,z),V(2.5,.015,.076),'zinc')
    }
    for(let j=-4;j<=4;j++){
      quad(o,V(0,-.005,4.4*j),V(58,0,0),V(0,0,-.021),'dark')
      quad(o,V(4.4*j,-.006,0),V(.019,0,0),V(0,0,-53),'dark')
    }
  }
  for(const x of [-14.04,-10.78,11.8,15.1])barrier(o,x,11.39,.06+r()*.05)
  for(const x of [-12.7,-9.41,12.42,15.71])barrier(o,x,-12.1,.07)
  for(let i=0;i<5;i++)barrier(o,-17.97,-7.3+i*3.6,Math.PI*.5)
  for(const [x,z] of [[-8.66,11.37],[-15.98,10.66],[9.81,10.98],[13,-11.2],[15.48,10.52],[-9,-12.4],[-14.8,1.64]])cone(o,x,z)
  const colors=[0xc2582c,0x346789,0x914531,0xb7af8c,0xc38932,0x325363]
  for(let i=0;i<5;i++){
    container(o,-20.3,0,1.36+i*2.9,.016,colors[i])
    if(i>2)container(o,-20.26,2.53,1.36+i*2.9,-.009,colors[i-2])
    if(i<3)container(o,19.65+i*2.78,0,-11.24,1.53,colors[i+3])
  }
  for(let i=0;i<6;i++)container(o,-21.45+i*6.37,0,-23.9,-.012,colors[5-i])
  for(let row=0;row<2;row++)for(let i=0;i<4;i++){
    const a=V(18.34+1.1*i,1.18+row*2.22,6.9)
    pipe(o,a,a.clone().addScaledVector(Z,7),.53,'cement',0xffffff,12)
    pipe(o,a.clone().addScaledVector(Z,-.015),a.clone().addScaledVector(Z,-.023),.38,'frame',0xffffff,12)
    pipe(o,a.clone().addScaledVector(Z,7.015),a.clone().addScaledVector(Z,7.021),.38,'frame',0xffffff,12)
    box(o,V(a.x,.46+2.22*row,10.4),V(.49,.39,6.91),'rust')
  }
  for(const [x,z] of [[-26,-13],[-30,16],[23,-22],[25,16]])floodlamp(o,x,z)
  for(const s of [-1,1])for(let i=0;i<23;i++){
    const z=-33+i*3
    box(o,V(34*s,1.17,z),V(.18,2.34,2.99),'shed',0x86867b)
    box(o,V(s*34,1.42,z+1.49),V(.235,2.84,.177),'dark')
    box(o,V(z,1.14,31*s),V(2.97,2.28,.19),'cement')
    box(o,V(z+1.5,1.25,31*s),V(.225,2.5,.22),'frame')
  }
  for(const [x,z,w,d,h,skin] of [[-42,-29,14,30,7.6,'shed'],[-21,-51,32,14,8.6,'blue'],[13,-47,26,15,7.2,'shed'],[53,-8,19,43,9,'oxide'],[32,53,31,16,8,'blue'],[-15,47,38,10,6,'shed'],[-52,21,28,21,11,'blue']])shed(o,x,z,w,d,h,skin)
  // Tank farm and pipe racks outside the work zone.
  for(let i=0;i<6;i++){
    const x=-62+i*6.9,z=-60+(i%2)*7.4,h=12+r()*9
    pipe(o,V(x,0,z),V(x,h,z),2.88,'zinc',0xffffff,16)
    pipe(o,V(x,h,z),V(x,h+1.4,z),2.88,'frame',0xffffff,16,.22)
    for(let j=0;j<5;j++)pipe(o,V(x,h*.2*j,z),V(x,h*.2*j+.154,z),2.94,j===4?'red':'dark',0xffffff,16)
  }
  for(const s of [-1,1]){
    for(let i=-6;i<6;i++)box(o,V(i*5,2.1,s*27.9),V(.38,4.2,.36),'rust')
    for(let i=0;i<3;i++)pipe(o,V(-33,3.26+i*.416,s*27.9),V(33,3.26+i*.416,s*27.9),.18,i===2?'yellow':'zinc')
  }
  towerCrane(o,-66,-44,16.9,-.08,24)
  towerCrane(o,0,-80,24.7,-2.97,32)
  towerCrane(o,64,43,24.5,2.61,35)
  towerCrane(o,-47,67,21.5,1.1,29)
  for(let i=0;i<5;i++){
    const x=-119+i*56,z=-81-Math.abs(x)*.08
    pylon(o,x,z,28)
    if(i>0)for(const y of [17.6,21.8,26.8])for(const dx of [-5,5])cables(o,V(x-56+dx,y,-81-Math.abs(x-56)*.08),V(x+dx,y,z),3.7,.045)
  }
  // Individually oriented debris, sand piles and scrub at the margins.
  for(let i=0;i<24;i++){
    const a=r()*TAU
    const center=V(Math.sin(a)*(22+r()*9),0,Math.cos(a)*(19+r()*8))
    const h=.25+r()*2.13,d=2.1+2.78*r()
    const rim=[]
    for(let j=0;j<14;j++){
      const a=j*TAU/14
      rim.push(center.clone().add(V(d*Math.sin(a)*(.68+.49*r()),-.02,d*Math.cos(a)*(.82+r()*.42))))
    }
    for(let j=0;j<14;j++)mesh.face([rim[j],rim[(j+1)%14],center.clone().addScaledVector(Y,h)],'soil',0xd1b7a0)
    for(let j=0;j<22;j++){
      const a=r()*TAU,s=r()*.48+.066,dist=r()
      const p=center.clone().add(V(Math.sin(a)*d*dist,h*(1-dist),Math.cos(a)*dist*d))
      box(o,p,V(s*1.3,s*.92,s),'core',r()<.38?0x998473:0xb6b8af,Q().setFromAxisAngle(V(r(),r(),r()).normalize(),r()*5))
    }
  }
  for(let i=0;i<740;i++){
    const a=r()*TAU,d=9+r()*12,s=.019+r()**3*.173
    const p=V(Math.cos(a)*d,0,Math.sin(a)*d*.78)
    const q=Q().setFromAxisAngle(V(.2,r(),.4).normalize(),r()*5)
    box(o,p,V(s*1.48,s*.78,s),i%4?'core':'brickCore',0xb7b5b1,q)
  }
  for(const spec of o.extras)mesh.detail(spec)
  const trees=new MeshBatch(24576)
  for(let i=0;i<367;i++){
    const a=r()*TAU,d=49+r()*79,h=4+r()*16
    const p=V(Math.sin(a)*d,h*.46-1,Math.cos(a)*d)
    const tint=r()<.5?0x98a499:0xb8b7a3
    const right=V(Math.cos(a)*h*.64,0,-Math.sin(a)*h*.64)
    const tree=i%3?'pinetree':'shrub'
    trees.detail({type:'quad',center:p,right,up:V(0,h,0),skin:tree,tint})
  }
  for(let i=0;i<180;i++){
    const a=r()*TAU,d=12+r()*19,h=.11+r()*.29
    const p=V(Math.sin(a)*d,h*.5-.035,Math.cos(a)*d*.85)
    if(Math.abs(p.x)<16&&Math.abs(p.z)<13&&r()<.92)continue
    for(const t of [a,a+1.52])trees.detail({type:'quad',center:p,right:V(Math.cos(t)*h*2.16,0,-Math.sin(t)*h*2.16),up:V(0,h,0),skin:'grass',tint:0xd9c899})
  }
  return {mesh,trees}
}

// Roads, crossings and services are one immutable mesh separate from the
// destructible construction on each plot. A thin ground collider sits at y=0.
function outskirts(mesh,trees,o){
  const halfW=districtWidth*.5,halfD=districtDepth*.5
  const r=rng(413833)
  const {sin,cos,abs,max,floor}=Math
  // A dense belt of low buildings gives way to wooded ridges. Grow the
  // sample spacing with distance, keeping the near road level under the lots.
  const height=(x,z)=>{
    const rim=max(abs(x)-halfW-63,abs(z)-halfD-87,0)
    const foothill=clamp(rim/170)
    const ridge=clamp((rim-106)/363)
    const a=sin(.0132*x+.009*z)*.55+.41*cos(x*.021-z*.012)+.23*sin(x*.047+z*.035)
    return -.4+foothill*(21+11*a+4*sin(x*.039-z*.037)+3.6*cos(z*.112+x*.059))+
      ridge*(87+sin(x*.0123+z*.0127)*29+cos(x*.008-z*.014)*28+23*a+8*sin(x*.06-.008*z))
  }
  const span=i=>i*12+Math.sign(i)*max(0,abs(i)-22)**2*.56
  const grid=[]
  for(let j=-54;j<=54;j++){
    const row=[]
    for(let i=-54;i<=54;i++){
      const x=span(i),z=span(j)
      const normal=V(height(x-5,z)-height(x+5,z),10,height(x,z-5)-height(x,z+5)).normalize()
      row.push({p:V(x,height(x,z),z),normal})
    }
    grid.push(row)
  }
  const tri=(a,b,c)=>mesh.face([a.p,b.p,c.p],'woodland',0xffffff,null,[a.normal,b.normal,c.normal])
  for(let j=1;j<grid.length;j++)for(let i=1;i<grid[j].length;i++){
    const a=grid[j-1][i-1],b=grid[j][i-1],c=grid[j][i],d=grid[j-1][i]
    if(abs(c.p.x)<halfW&&abs(c.p.z)<halfD)continue
    tri(a,b,c);tri(a,c,d)
  }
  const palette=[0x978e84,0x899999,0xd3c5a6,0xbec5c8,0xc0ad9d,0x789499,0x738a91]
  for(let i=-20;i<=20;i++)for(let j=-18;j<=18;j++){
    const x=i*27.3+r()*6-3,z=j*26+r()*5-2
    if(abs(x)<halfW+88&&abs(z)<halfD+106)continue
    const outer=abs(x)>halfW+165||abs(z)>halfD+158
    if(r()<(outer?.61:.18))continue
    const w=12+r()*10,d=13+r()*10
    const base=height(x,z)-6
    const h=(8+Math.round(r()**1.7*16)*3.41)*(outer?.69:.96)+6
    const tone=palette[floor(r()*palette.length)]
    box(o,V(x,base+h*.5,z),V(w,h,d),'skyline',tone)
    if(r()>.36){
      const size=1.6+r()*3.9
      box(o,V(x+w*.14,base+h+size*.5,z),V(w*.47,size,d*.51),'skyline',tone)
    }
  }
  for(let i=0;i<3400;i++){
    const theta=r()*TAU,radius=1+r()**1.37*1.35
    const x=(halfW+164)*radius*cos(theta),z=(halfD+163)*radius*sin(theta)
    if(abs(x)<halfW+56&&abs(z)<halfD+61)continue
    const h=12+r()*25,level=height(x,z)
    const dir=theta+(r()-.5)*.8
    for(const a of [dir,dir+1.57]){
      const center=V(x,level+h*.36,z),right=V(-sin(a)*h*.8,0,cos(a)*h*.8)
      trees.detail({type:'quad',center,right,up:V(0,h,0),skin:'pinetree',tint:r()<.5?0x8fa78a:0xbfc795})
    }
  }
}
export function makeCity(cells){
  const mesh=new MeshBatch(131072),trees=new MeshBatch(32768),o={extras:[]}
  const r=rng(27868647),W=districtWidth,D=districtDepth
  const paint=(x,z,w,d,skin='white',tint=0xf5ebdf,h=.012)=>{
    quad(o,V(x,h,z),V(w,0,0),V(0,0,-d),skin,tint,[0,0,w/5,d/5])
  }
  const tree=(x,z,h)=>{
    const dir=r()*TAU
    for(const a of [dir,dir+1.57]){
      const center=V(x,h*.485-.08,z),right=V(Math.cos(a)*h*.648,0,Math.sin(a)*h*.648)
      trees.detail({type:'quad',center,right,up:V(0,h,0),skin:h>8?'pinetree':'shrub',tint:r()<.5?0x9dab77:0xa0a070})
    }
  }
  const lamp=(x,z,dx,dz)=>{
    box(o,V(x,3.546,z),V(.137,7.11,.137),'iron')
    box(o,V(x,.52,z),V(.273,1.04,.273),'zinc')
    rod(o,V(x,7,z),V(x+dx*1.52,7.52,z+dz*1.52),.125,.114,'frame')
    box(o,V(x+dx*1.6,7.5,z+dz*1.6),V(.49+Math.abs(dx)*.56,.214,.49+Math.abs(dz)*.56),'frame')
    box(o,V(x+dx*1.61,7.39,z+dz*1.61),V(.41+Math.abs(dx)*.53,.125,.41+Math.abs(dz)*.53),'light')
  }
  outskirts(mesh,trees,o)
  const shore=canal.width*.5-.46
  for(const a of [-1,1]){
    const inner=canal.x+a*shore,outer=a*(W*.5+46)
    paint((inner+outer)*.5,0,Math.abs(outer-inner),D+92,'road',0xbfc6c9,-.074)
    paint(canal.x,a*(D*.5+23),canal.width,46,'road',0xbfc6c9,-.074)
    box(o,V(canal.x+a*(shore+.32),-canal.depth*.5,0),V(.64,canal.depth,D),'cement')
    box(o,V(canal.x,-canal.depth*.5,a*D*.5),V(36,canal.depth,.35),'cement')
  }
  paint(canal.x,0,36,D,'grit',0x648995,-canal.depth)
  canalSurface(mesh)
  for(const {x,z,type,park,water} of cells){
    if(water){
      for(const s of [-1,1]){
        const edge=x+s*17.66
        box(o,V(edge,.43,z),V(.68,.86,36),'cement')
        box(o,V(edge,.9,z),V(.69,.09,36),'line')
        if(type==='='){
          const a=V(edge,4.32,z),b=V(x+s*22.87,.15,z)
          rod(o,a,b,8.52,.47,'road')
        }else for(const v of [-1,1]){
          pipe(o,V(edge,.7,z+v*10),V(edge,1.66,z+v*10),.26,'yellow')
          box(o,V(edge,1.31,z+v*10),V(.64,.36,.68),'dark')
        }
        lamp(x+s*19.1,z-14,-s,0)
      }
      continue
    }
    const industrial='SFLACQHZIYV'.includes(type),spare=type==='C'||type==='A'||type==='H'
    box(o,V(x,-.084,z),V(26,.14,26),'cement',0xcccbc4)
    if(park){
      paint(x,z,24.5,24.5,'soil',0x81b257,-.006)
      for(let j=0;j<52;j++){
        const a=x-11+r()*22,b=z-11+r()*22
        if(Math.abs(x-a)<1.9||Math.abs(z-b)<1.9)continue
        tree(a,b,3+r()*8.9)
      }
      paint(x,z,2.4,25,'cement');paint(x,z,25,2.4,'cement',0xe8cda2,.018)
      for(let j=-1;j<2;j+=2){
        box(o,V(x+j*1.85,.27,z+j*6.53),V(.72,.54,3.28),'wood')
        box(o,V(x+j*2.15,.62,z+j*6.53),V(.136,.71,3.26),'wood')
      }
    }else{
      paint(x,z,22.94,22.94,industrial?'ground':'cement',industrial?0xd4cbbc:0xd9d3be,-.005)
      for(const s of [-1,1]){
        for(let i=0;i<5;i++){
          const a=-9.2+4.6*i
          paint(x+a,z+11.91*s,4.52,.083,'iron',0xc2bdb2)
          paint(x+11.91*s,z+a,.08,4.53,'iron',0xc2bdb2)
        }
        if(industrial){
          for(let j=0;j<4;j++)paint(x+11.12*s,z-7.5+5*j,.17,4.7,'line')
          if(type!=='Q')for(const v of [-1,1])barrier(o,x+8.64*v,z+11.21*s,(r()-.5)*.064,4.3)
        }else{
          for(const j of [1,-1]){
            const a=x+11.7*s,b=z+8*j
            box(o,V(a,.26,b),V(1.59,.512,1.94),'concrete')
            paint(a,b,1.38,1.79,'soil',0x716547,.522)
            tree(a,b,3.74+r()*3.24)
          }
        }
      }
      if(spare&&type!=='C')for(let j=0;j<3;j++)
        container(o,x-6.21+j*6.46,0,z-10.04,(r()-.5)*.046,[0xaa652d,0x446482,0xb7af8c][j])
      if(type==='C'||type==='S')floodlamp(o,x-10.6,z+9.5)
    }
    lamp(x-12.47,z+10.2,-1,0);lamp(x+10.1,z-12.43,0,-1)
    // Keep the street markings in the same UV grid as the asphalt below.
    for(const sign of [-1,1]){
      const a=sign*18
      paint(x+a-sign*.156,z,.102,21,'line')
      paint(x,z+a-sign*.156,21,.102,'line')
      paint(x+sign*13.8,z,.093,21)
      paint(x,z+sign*13.8,21,.093)
    }
    for(let i=0;i<7;i++){
      const delta=-3.3+i*1.1
      paint(x-18+delta,z-11.113,.54,2.48,'white',0xd6d0bc)
      paint(x-11.113,z-18+delta,2.48,.54,'white',0xd6d0bc)
    }
    for(const dir of [-1,1]){
      paint(x-18+dir*2.24,z+dir*9.36,3.8,.34)
      paint(x+dir*9.36,z-18-dir*2.24,.34,3.8)
    }
  }
  for(const sign of [-1,1]){
    for(let i=-12;i<=12;i++){
      const x=i*28.5,z=sign*(D*.5+7)
      box(o,V(x,.85,z),V(28.5,1.7,.32),'cement')
      box(o,V(x,1.72,z),V(28.5,.17,.42),'line')
      if(i%2===0)quad(o,V(x,.92,z-.2*sign),V(3.84,0,0),V(0,.84,0),'access')
      for(let j=0;j<8;j++){
        tree(x+r()*24-12,z+sign*(3+16*r()),5+14*r())
        tree(sign*(W*.5+9+r()*12),x+r()*24-12,6+r()*11)
      }
    }
    for(let i=-11;i<=11;i++){
      const z=24.2*i,x=sign*(W*.5+7.13)
      box(o,V(x,.85,z),V(.32,1.7,24.2),'cement')
      box(o,V(x,1.72,z),V(.42,.17,24.2),'line')
    }
    for(let i=-1;i<2;i++){
      towerCrane(o,sign*91+i*195,-sign*(D*.5+20),36.7+r()*16,sign*.15+i,43)
      towerCrane(o,-sign*(W*.5+19),sign*43+i*157,35.6,1.1+i,42)
    }
    for(let i=0;i<23;i++){
      const x=-341+31*i
      const w=17+r()*11,h=9+r()*34,z=sign*(D*.5+47+r()*47)
      box(o,V(x,h*.5-.4,z),V(w,h,21),'skyline',i%3===0?0xc0b398:i%3===1?0x80969b:0xafb4b1)
      box(o,V(x,h-.41,z),V(w+.28,.5,21.28),'zinc')
      box(o,V(x+3,h+.62,z-5),V(w*.46,2,6),'frame')
    }
    for(let j=0;j<17;j++)shed(o,sign*(W*.5+40+r()*37),j*33-264,15,21,9+r()*16,j%2?'shed':'blue')
  }
  for(const detail of o.extras)mesh.detail(detail)
  return {mesh,trees}
}

// A dry floodplain and a very shallow moving gravel stream below the rail
// bridge. The far tunnel mouths sit beyond the active end of each track.
export function makeValley(){
  const o={extras:[]},mesh=new MeshBatch(98304),trees=new MeshBatch(32768),r=rng(646)
  const crag=(center,w,h,d)=>{
    const phase=r(),ring=[]
    for(let i=0;i<3;i++){
      const row=[]
      for(let j=0;j<8;j++){
        const a=phase+j*TAU/8
        const k=(i===2?.37:.56)*(.74+.47*r())
        row.push(center.clone().add(V(w*k*Math.cos(a),h*(i*.48-.54+(r()-.47)*.21),d*k*Math.sin(a))))
      }
      if(i)for(let j=0;j<8;j++){
        const u=(j+1)%8
        mesh.face([ring[i-1][j],row[j],row[u]],'cliff',0xc5c3b4)
        mesh.face([ring[i-1][j],row[u],ring[i-1][u]],'cliff',0xb7b8ac)
      }
      ring.push(row)
    }
    mesh.face(ring[2].reverse(),'cliff',0xb3bb9d)
  }
  const tree=(x,y,z,h)=>{
    const a=TAU*r(),tint=r()<.5?0x78966c:0xa2b484
    for(const dir of [a,a+1.57]){
      trees.detail({type:'quad',center:V(x,y+h*.468,z),right:V(Math.cos(dir)*h*.633,0,Math.sin(dir)*h*.633),up:V(0,h,0),skin:'pinetree',tint})
    }
  }
  quad(o,V(0,-.013,0),V(680,0,0),V(0,0,-650),'soil',0x9d9682,[0,0,54,51])
  const river=(z,s)=>s*(15.7+Math.sin(z*.12+s*.2)*2.34)+Math.sin(z*.056)*4.5+Math.cos(z*.123)*2.1
  for(let i=0;i<121;i++){
    const a=-242+i*3.2,b=a+3.2
    mesh.face([V(river(a,-1),.124,a),V(river(b,-1),.124,b),V(river(b,1),.124,b),V(river(a,1),.124,a)],'brook')
    for(const s of [-1,1]){
      const x=river(a,s)
      for(let j=0;j<6;j++){
        const d=.057+r()**3*.64
        const p=V(x+s*(r()*6-1),.017,a+r()*3.24)
        box(o,p,V(d*1.76,d,d*1.36),'grit',0x989d99,Q().setFromAxisAngle(V(.27,1,.46).normalize(),r()*5))
      }
      for(let j=0;j<3;j++){
        const h=.37+r()*1.34
        const center=V(x+(3.5+r()*31)*s,h*.37,a+r()*2)
        const angle=r()*TAU
        trees.detail({type:'quad',skin:'grass',center,up:V(0,h,0),right:V(h*2.7*Math.cos(angle),0,h*2.7*Math.sin(angle)),tint:0xb1b770})
        if(j===0&&Math.abs(a)>4){
          const u=V(x+(r()-.5)*8,0,a+r()*2)
          crag(u,h*3.47,h*1.72,h*2.91)
        }
      }
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<124;i++){
      const z=-206+2.6*i,x=s*(78+10*Math.sin(i*.18))
      const h=14+Math.min(33,Math.abs(z)*.86)+r()*17
      const w=12+r()*33,d=14+r()*18
      const a=V(x+s*(w*.59+9),h*.29,z)
      if(Math.abs(z)<17)a.x=s*111
      a.y*=.63
      crag(a,w,h,d)
      for(let k=0;k<8;k++)tree(a.x+s*(r()-.47)*w*.86,a.y+.28*h,z+(r()-.5)*d,7+r()*16)
      for(let j=0;j<3;j++){
        const p=V(s*(51+r()*32),0,z+(r()-.5)*6.7)
        if(Math.abs(p.z)<17||p.z>32&&Math.abs(p.x)<68)continue
        tree(p.x,0,p.z,5.9+r()*12.6)
      }
    }
    for(let i=0;i<370;i++){
      const a=V(s*(22+54*r()),0,r()*(s===1?150:147)-124)
      if(Math.abs(a.z)<8)continue
      const h=.16+Math.pow(r(),2.4)*Math.min(9,Math.abs(a.z)*.107)
      box(o,a,V(h*1.86,h*1.21,h*1.58),'cliff',r()>.5?0x9da098:0xc2b7a2,Q().setFromAxisAngle(V(r(),r(),r()).normalize(),r()*6))
      if(h>1.18&&a.z<-24)tree(a.x,h*.26,a.z,4+h*1.3)
    }
    for(let j=0;j<56;j++){
      const a=V((r()-.5)*192,6,s*(140+r()*50))
      crag(a,18+r()*29,15+r()*49,34+r()*18)
      for(let k=0;k<8;k++)tree(a.x+18*r()-9,0,a.z-s*(19+r()*12),9+r()*12)
    }
    const x=s*84
    box(o,V(x,heightRail*.5,0),V(9.68,heightRail,16.3),'cement')
    box(o,V(x+s*3,15.87,0),V(6,10.38,15.77),'concrete')
    box(o,V(x-.06*s,15.64,0),V(.23,8.48,8.9),'ink')
    box(o,V(x-.24*s,15.56,0),V(.19,8.28,7.83),'dark',0x2a2928)
    for(const z of [-4.6,4.6]){
      box(o,V(x-.28*s,15.43,z),V(1.46,8.37,.93),'yellow')
      box(o,V(x-.33*s,16.27,z),V(1.73,.53,1.08),'beacon')
    }
    box(o,V(x-.36*s,19.86,0),V(1.58,.95,11.3),'yellow')
    for(let j=0;j<19;j++){
      const p=V(s*(88+r()*9),9+(r()-.27)*6.4,(r()-.5)*43)
      if(Math.abs(p.z)<7)p.x+=s*7
      box(o,p,V(11.7,21+r()*6,8.37),'cliff',0xb5b7a6,Q().setFromAxisAngle(V(.46,.79,.53),r()*.37))
    }
    for(const x of [18,35,63]){
      for(let i=0;i<3;i++)container(o,s*x+i*.14,0,-12.86-i*3.1,.07,i===0?0xc87233:0x447793)
    }
  }
  for(const d of o.extras)mesh.detail(d)
  return {mesh,trees}
}
const heightRail=11.4
