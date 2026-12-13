import {harbor,berths,addFreight} from './canal.js'
import {builders,outskirtsType} from './boroughs.js'
import {V,X,Y,Z,Q,rng,TAU,clamp} from './math.js'
import {box,rod,pipe,quad,ring,beam,car} from './building.js'

// Each cell denotes one city block. The roads are 10 m wide, center to center
// the intersections are 36 m apart. Layout and details are deterministic.
const center=[
  'SFAGLBSOF',
  'LBQZOEFPH',
  'EBODTGOAB',
  'FGOXWXCLF',
  'ASBLPEBGS',
  'OHPQCFZLB',
  'FLSEBAQSH'
]
export const cols=19,rows=15,pitch=36
export const mx=(cols-1)/2,mz=(rows-1)/2
export const plan=Array.from({length:rows},(_,j)=>Array.from({length:cols},(_,i)=>{
  const x=i-mx,z=j-mz
  return Math.abs(x)<=4&&Math.abs(z)<=3?center[z+3][x+4]:outskirtsType(x,z)
}).join(''))
export const lotCount=plan.join('').replace(/[~P]/g,'').length
export const districtWidth=plan[0].length*pitch,districtDepth=plan.length*pitch
export const district={
  id:'nordstadt',name:'Nordstadt',tag:'Stadtgebiet',city:true,range:Math.ceil(Math.hypot(districtWidth,districtDepth)*.5)+8,pan:[districtWidth/2,districtDepth/2],scale:1.75,
  aim:[0,24,0],yaw:-.535,pitch:.425,distance:174,width:94,height:73,build:buildDistrict,
  hint:'Im Stadtplan kannst du jeden Block anfliegen. In B14 steht ein voller Wasserturm. In B4 wartet ein beladener Kahn.'
}
export const freight={
  ...district,id:'westhafen',name:'Westhafen',tag:'Containerfahrt',voyage:true,
  aim:[-214,2.4,-184],pitch:.658,yaw:-.89,width:71,distance:76,
  build(c){buildDistrict(c);addFreight(c)},
  hint:'Der beladene Kahn aus B4 fährt beim ersten Eingriff los. Seine obere Containerreihe passt nicht unter die Brücke C4. Die Zielflaggen stehen hinter der Brücke.'
}
const names={R:'Doppelhaus',I:'Werkhalle',M:'Stadthaus',Y:'Portalkran',V:'Windrad','=':'Kanalbrücke','~':'Werkskanal',S:'Silos',F:'Montagehalle',A:'Schornsteine',G:'Parkhaus',L:'Güterhalle',B:'Ziegelbau',O:'Bürohaus',
  Q:'Messehalle',Z:'Lagerhaus',E:'Wohnblock',P:'Park',H:'Werkstatt',D:'Wasserturm',T:'Glashaus',X:'Westflügel',W:'Nordturm',C:'Depot'}
export function blocks(){
  const cells=[]
  plan.forEach((row,j)=>[...row].forEach((type,i)=>{
    const x=(i-mx)*pitch,z=(j-mz)*pitch
    const code=String.fromCharCode(65+j)+(i+1)
    const outer=Math.abs(i-mx)>4||Math.abs(j-mz)>3
    const area=!outer?'Zentrum':i<=3?'Westhafen':j<=3?'Windpark':j>=11?'Südstadt':i>=14?'Ostviertel':'Werksgelände'
    cells.push({x,z,type,i,j,area,code,outer,label:berths.includes(code)?'Lastkahn':names[type],berth:berths.includes(code),park:type==='P',water:type==='~'||type==='='})
  }))
  return cells
}
function roofDetails(c,lot,y,slabs,accent,hero){
  const {x,z,w,d}=lot
  const p=slabs[0]
  for(const s of [-1,1]){
    for(let i=0;i<2;i++){
      const side=slabs[i*2+(s>0?1:0)]
      const end=slabs[(s>0?2:0)+i]
      box(side,V(x+(i-.5)*w/2,y+.24,z+s*(d/2-.14)),V(w*.5,.48,.21),'cement')
      box(end,V(x+s*(w/2-.14),y+.24,z+(i-.5)*d/2),V(.21,.48,d*.5),'cement')
    }
  }
  const cap=c.add('steel',x-w*.2,y+1.21,z-d*.22,4.35,2.42,3.54,'shed',{role:'plant'})
  box(cap,V(cap.pos.x,y+2.52,cap.pos.z),V(4.7,.26,3.91),accent)
  box(cap,V(cap.pos.x,y+1,cap.pos.z+1.8),V(1.28,2,.07),'frame')
  for(let i=0;i<(hero?4:2);i++){
    const a=V(x+w*.16+(i%2)*2.34,y,z-d*.15+Math.floor(i/2)*3.25)
    const m=slabs[2+(a.z>z?1:0)]
    box(m,a.clone().addScaledVector(Y,.46),V(1.9,.92,2.82),'plate')
    box(m,a.clone().addScaledVector(Y,.67),V(1.97,.34,2.87),'iron')
    for(let j=0;j<2;j++){
      const at=a.clone().add(V(0,.92,j*1.35-.675))
      pipe(m,at,at.clone().addScaledVector(Y,.094),.58,'frame',0xffffff,9)
      if(hero)for(let k=-2;k<=2;k++)
        box(m,at.clone().add(V(0,.106,k*.173)),V(.94,.043,.039),'zinc')
    }
  }
  if(hero||lot.height>28){
    const base=cap.pos.clone().addScaledVector(Y,1.31)
    const h=hero?6.6:4.7
    pipe(cap,base,base.clone().addScaledVector(Y,h),.146,'zinc',0xffffff,9,.059)
    for(let i=0;i<3;i++)box(cap,base.clone().add(V(.28*(i-1),h-1-i*.48,0)),V(1.68,.176,.206),'white')
    box(cap,base.clone().addScaledVector(Y,h+.13),V(.26,.26,.26),'beacon')
    for(const a of [-1,1])rod(p,base.clone().addScaledVector(Y,h*.45),base.clone().add(V(a*1.78,0,1.42)),.046,.046,'frame')
  }
}
// Structural frame and independent infill. Every floor has four physical
// plates and a core, so a failed corner can propagate to a neighbouring lot.
function highrise(c,lot,r){
  const {x,z,type}=lot
  const hero=type==='X'||type==='W',brick=type==='B',homes=type==='E',parking=type==='G'
  const high=hero||type==='T'
  const floors=type==='W'?17:type==='X'?x<0?10:13:type==='T'?12:parking?3:brick?3+Math.floor(r()*2):homes?6+Math.floor(r()*3):5+Math.floor(r()*4)
  const w=lot.w=hero?18:parking?21:homes?21:14+Math.floor(6*r())
  const d=lot.d=hero?16:parking?19:homes?11:12+Math.floor(5*r())
  if(x>0&&type==='X')lot.label='Ostflügel'
  const h=3.6,t=.39,ch=h-t
  lot.height=h*floors;lot.floors=[]
  const accent=hero?'yellow':brick?'ink':['ink','zinc','white','red'][Math.floor(r()*4)]
  const glazing=['mirror','ocean','copper'][Math.floor(r()*3)]
  const skin=hero?'ocean':brick?'factoryWall':homes?'porcelain':glazing
  const band=brick?'cement':homes?'white':parking?'concrete':hero?'ink':accent
  for(let k=0;k<floors;k++){
    const y=k*h,mid=y+ch*.5
    const slabs=[]
    for(let i=0;i<2;i++)for(let j=0;j<2;j++){
      const px=x+(i-.5)*w*.5,pz=z+(j-.5)*d*.5
      const slab=c.add('concrete',px,y+h-t*.5,pz,w*.5,t,d*.5,'concrete',
        {density:1630,role:k===floors-1?'roof':'deck',floor:k})
      slabs.push(slab)
      const edge=hero&&((k+1)%5===0||k===floors-1)?'yellow':band
      const sy=(k===floors-1||edge==='yellow')?.64:t
      box(slab,V(px,y+h-t*.5,z+(j-.5)*(d+.088)),V(w*.5,sy,.124),edge)
      box(slab,V(x+(i-.5)*(w+.086),y+h-t*.5,pz),V(.117,sy,d*.5),edge)
      const a=i?1:-1,b=j?1:-1
      const thickness=high?1.12:.84
      const column=c.add('concrete',x+a*(w*.5-1.42),mid,z+b*(d*.5-1.36),thickness,ch,thickness,'cement',
        {role:'post',floor:k,jointFactor:high?1.9:1})
      if(k===0)box(column,column.pos.clone().addScaledVector(Y,-1),V(thickness+.21,1.2,thickness+.21),parking?'yellow':'concrete')
      if(parking){
        const p=V(px,y+h-t-.245,z+(j-.5)*(d-.24))
        box(slab,p,V(w/2,.66,.23),'cement')
        box(slab,V(x+(i-.5)*(w-.25),p.y,pz),V(.23,.66,d/2),'cement')
        for(let l=-1;l<=1;l++)box(slab,V(px+2.71*l,y+h+.021,pz),V(.11,.03,4.53),'white')
      }
    }
    lot.floors.push(slabs)
    c.add('concrete',x,mid,z,high?2.36:1.48,ch,1.56,'concrete',{density:1420,role:'core',floor:k})
    if(parking)continue
    for(const side of [-1,1]){
      const flank=side>0&&x<0||side<0&&x>0||type==='W'
      const corridor=hero&&flank&&(k===4||k===8)
      for(let i=0;i<2;i++){
        const mat=brick?'brick':homes?'plate':'glass'
        const spec={role:mat==='glass'?'window':'infill',floor:k,density:mat==='glass'?145:brick?820:310}
        const px=x+(i-.5)*w*.5,pz=z+(i-.5)*(d*.5-.24)
        const front=c.add(mat,px,mid,z+(d*.5-.12)*side,w/2,ch,.24,skin,spec)
        const back=c.add(mat,x+(w*.5-.12)*side,mid,pz+(i?1:-1)*(corridor?1.31:0),.24,ch,d*.5-.24-(corridor?2.62:0),skin,spec)
        if(k===0||high||i===0){
          box(front,V(px-w*.234,mid,z+side*d*.5),V(high?.204:.269,ch,.33),high?'zinc':band)
          box(back,V(x+side*w*.5,mid,pz+(i?1:-1)*(d*.22)),V(.336,ch,.21),high?'zinc':band)
        }
        if(homes&&k>0&&side===1){
          box(front,V(px,y,z+d*.5+.52),V(4.82,.22,1.37),'cement')
          box(front,V(px,y+.61,z+d*.5+1.2),V(4.77,.86,.116),k%3?'glassDark':'red')
        }
        if(k===0&&i===1){
          box(front,V(x+1.32,1.29,z+side*d*.5),V(2.6,2.58,.15),'frame')
          for(const j of [0,1])box(front,V(x+.71+j*1.25,1.47,z+side*(d*.5+.11)),V(1.08,1.97,.079),'glass')
          box(front,V(x+1.62,2.84,z+side*(d*.5+.75)),V(4.96,.29,1.82),hero?'yellow':accent)
        }
        if(hero&&k===floors-1&&i===0){
          box(front,V(px,mid,z+side*(d*.5+.22)),V(w*.47,2.8,.41),'ink')
          quad(front,V(px,mid,z+side*(d*.5+.435)),V(side*5.31,0,0),V(0,2.26,0),'logo')
        }
      }
    }
  }
  if(!parking)roofDetails(c,lot,lot.height,lot.floors.at(-1),accent,high)
  else{
    for(let i=0;i<4;i++){
      const a=car(c,x-6+i*3.23,lot.height+.015,z+(i%2?4:-4),[0xdab031,0xc45c3a,0x29648e,0xdcdcce][i])
      const p=a||c.parts.at(-1)
      p.free=p.anchored=p.manual=false
    }
  }
}
function skywalk(c,west,east,floor){
  const y=3.6*floor
  const start=west.x+west.w*.5,length=east.x-east.w*.5-start
  const step=length/6
  for(let i=0;i<6;i++){
    const x=start+(i+.5)*step
    const p=c.add('steel',x,y-.195,west.z,step,.39,4.04,'ink',{role:'skywalk',zone:'core'})
    p.lot=i<3?west:east
    p.lot.mass+=p.mass
    for(const s of [-1,1]){
      const z=west.z+s*1.928
      box(p,V(x,y+.91,z),V(step,1.82,.09),'glassDark')
      for(const h of [.12,2.03])box(p,V(x,y+h,z),V(step,.18,.19),'yellow')
      for(const d of [-1,1])rod(p,V(x-step*.46*d,y+.16,z+s*.11),V(x+step*.46*d,y+1.98,z+s*.11),.122,.16,'yellow')
    }
    box(p,V(x,y+2.13,west.z),V(step,.13,4.04),'zinc')
  }
}

function depot(c,lot,r){
  const {x,z}=lot
  lot.height=7.8;lot.w=22;lot.d=23
  const colors=[0xd35928,0x30789b,0x345766,0xd1a451,0xa04d33]
  for(let i=0;i<3;i++)for(let j=0;j<7;j++){
    const n=1+Math.floor(r()*3)
    const mx=x+(i-1)*6.12,mz=z+(j-3)*2.59
    if(i===1&&j%3===0)continue
    for(let k=0;k<n;k++){
      const y=1.27+k*2.54
      const color=colors[Math.floor(r()*colors.length)]
      const p=c.add('steel',mx,y,mz,6.1,2.54,2.52,'container',{mass:3970,tint:color,role:'crate'})
      for(const s of [-1,1]){
        for(const v of [-1,1])box(p,V(mx+3*s,y,mz+v*1.17),V(.13,2.57,.14),'paint',color)
        box(p,V(mx,y+1.23*s,mz),V(6.14,.11,2.55),'paint',color)
        quad(p,V(mx,y+.41,mz+1.28*s),V(1.7*s,0,0),V(0,.82,0),'logo')
      }
    }
  }
}

function warehouse(c,lot,r){
  const {x,z,type}=lot
  const expo=type==='Q',tall=type==='F',small=type==='H'
  const w=lot.w=small?15:expo?23:20
  const d=lot.d=small?12:expo?22:17
  const h=lot.height=tall?12.6:expo?10.3:small?6.6:8.7
  const skin=type==='Z'?'wood':type==='L'?'oxide':expo?'shed':small?'brick':'blue'
  const trim=tall?'yellow':expo?'ink':small?'red':'white'
  const mat=small?'brick':type==='Z'?'wood':'plate',n=expo?5:4,m=3
  const step=w/n
  const corners=[]
  for(let i=0;i<=n;i++){
    const a=[]
    const px=x-w*.5+step*i
    for(const s of [-1,1]){
      const pz=z+(d*.5-.51)*s
      const p=c.add('steel',px,h*.5,pz,.52,h,.62,'iron',{role:'post'})
      a.push(p)
      box(p,V(px,.57,pz+s*.35),V(.63,1.14,.74),'cement')
      if(i===n)continue
      const xm=px+step*.5
      const t=h*.62
      const door=s===1&&(expo?i===1||i===3:i===1||i===2)
      const wall=c.add(mat,xm,t*.5,pz,step-.52,t,.33,door?'shutter':skin,{role:'panel'})
      if(door){
        box(wall,V(xm,t-.22,pz+.22),V(step-.51,.43,.27),trim)
        for(let l=0;l<6;l++)box(wall,V(xm,.26+l*(t-.5)/6,pz+.164),V(step-.57,.056,.087),'zinc')
      }else box(wall,V(xm,.62,pz+.125*s),V(step-.54,1.24,.26),'cement')
      c.add('glass',xm,.73*h,pz,step-.52,h*.22,.15,'ocean',{role:'window'})
      const cap=c.add(mat,xm,.92*h,pz,step-.52,h*.16,.33,skin,{role:'wall'})
      box(cap,V(xm,h-.19,pz+s*.26),V(step,.41,.19),trim)
      if(i===0&&s===1)quad(cap,V(xm,h*.899,pz+.186),V(step*.52,0,0),V(0,h*.108,0),'logo')
    }
    corners.push(a)
    for(let j=0;j<m;j++)if(i===0||i===n){
      const size=(d-1.64)/m,pz=z+(j-1)*size
      const p=c.add(mat,px,h*.5,pz,.39,h,size,small?'factoryWall':skin,{role:'wall'})
      box(p,V(px,.56,pz),V(.56,1.12,size),'cement')
      if(!small)box(p,V(px,.75*h,pz),V(.45,1.42,size-.29),'glassDark')
    }
  }
  for(let i=0;i<n;i++){
    const x0=x-w*.5+i*step
    for(const s of [-1,1]){
      if(tall||expo){
        const y0=h+1.12,y1=h+2.18
        const roof=beam(c,V(x0,y0,z),V(x0+step,y1,z),.22,d*.5,'plate',expo?'white':'shed','roof')
        const dz=s*d*.25
        roof.home.z+=dz;roof.pos.z+=dz
        const pz=z+dz
        c.link(roof,corners[i][s>0?1:0],.22)
        c.link(roof,corners[i+1][s>0?1:0],.18)
        box(roof,V(x0+step*.49,h+.57,pz),V(step,1.2,d*.5),'glass')
        box(roof,V(x0+step*.99,h+1.68,pz),V(.13,1.25,d*.5),'glassDark')
        const z0=z+s*d*.5
        roof.extras.push({type:'triangle',points:[V(x0,h+1.1,z0),V(x0+step,h+1.1,z0),V(x0+step,y1,z0)],skin})
        rod(roof,V(x0,y0+.11,z0),V(x0+step,y1+.11,z0),.15,.23,trim)
      }else{
        const roof=beam(c,V(x0+step*.5,h+.12,z+s*d*.54),V(x0+step*.5,h+2.94,z),.24,step,'plate',small?'oxide':skin,'roof')
        c.link(roof,corners[i][s>0?1:0],.19)
        c.link(roof,corners[i+1][s>0?1:0],.19)
        for(const v of [-1,1])if(i===(v<0?0:n-1)){
          const xx=x+w*.5*v
          roof.extras.push({type:'triangle',points:[V(xx,h,z+s*d*.52),V(xx,h,z),V(xx,h+2.94,z)],skin})
        }
      }
    }
  }
  lot.height+=tall?2.36:3
}
function cylinders(c,lot,r){
  const {x,z,type}=lot
  const stack=type==='A',tank=type==='D'
  lot.w=22;lot.d=14;lot.height=0
  for(const s of (tank?[0]:[-1,1])){
    const cx=x+(stack?4.7:5.4)*s,cz=z+(stack?2:0)*s
    const radius=stack?2.46:tank?6.1:4.48
    const levels=stack?10:tank?5:6,n=stack?8:tank?12:9
    const bottom=tank?16:0,h=stack?(s<0?41:34):tank?9.8:15+Math.floor(r()*8)
    lot.height=Math.max(lot.height,h+bottom)
    const rows=ring(c,{x:cx,z:cz,y:bottom,radii:Array.from({length:levels+1},(_,i)=>stack?radius*(1-.45*i/levels):radius),
      step:h/levels,thick:stack?.47:.21,n,mat:stack?'brick':'steel',skin:k=>stack?k<5?'brick':k%2?'white':'red':k===levels-2?'blue':'zinc',
      decorate(p,k,i,a,b,rr,r1,y){
        const pt=ang=>V(cx+(rr+.052)*Math.sin(ang),y+.08,cz+(rr+.052)*Math.cos(ang))
        if(!stack||k>4)rod(p,pt(a),pt(b),.143,.15,k===levels-2?'yellow':'iron')
        if(!stack&&i===0){
          const pt=V(cx+.64,y,cz+rr+.094)
          box(p,pt.addScaledVector(Y,h/levels*.5),V(.33,h/levels,.21),'red')
        }
        if(k===levels-1){
          const rim=ang=>V(cx+(r1+.09)*Math.sin(ang),bottom+h,cz+(r1+.09)*Math.cos(ang))
          rod(p,rim(a),rim(b),.25,.25,'ink')
          if(!stack)p.extras.push({type:'triangle',points:[rim(a),V(cx,bottom+h+2,cz),rim(b)],skin:'plate'})
          if(i===0||i===4)box(p,rim(a).addScaledVector(Y,.22),V(.31,.44,.31),'beacon')
        }
      }})
    if(tank){
      const base=c.add('concrete',cx,bottom-.37,cz,12.4,.74,12.4,'cement',{role:'deck'})
      for(const p of rows[0])c.link(p,base,.43)
      for(const s of [-1,1])for(const v of [-1,1]){
        for(let i=0;i<4;i++){
          const step=(bottom-.74)/4
          const a=V(cx+s*3.67,i*step,cz+v*3.67)
          const b=c.add('steel',a.x,a.y+step/2,a.z,.64,step,.64,'red',{role:'post'})
          for(const d of [X,Z])rod(b,a,a.clone().addScaledVector(d,d.x?-7.34*s:-7.34*v).addScaledVector(Y,step),.192,.18,'iron')
        }
      }
    }
  }
}

function buildDistrict(c){
  const r=rng(391)
  const lots=blocks().sort((a,b)=>a.outer-b.outer)
  for(const lot of lots){
    if(lot.park||lot.type==='~')continue
    const start=c.parts.length
    if(builders[lot.type])builders[lot.type](c,lot,r)
    else if('SAD'.includes(lot.type))cylinders(c,lot,r)
    else if('FLQZH'.includes(lot.type))warehouse(c,lot,r)
    else if(lot.type==='C')depot(c,lot,r)
    else highrise(c,lot,r)
    lot.mass=0;lot.removed=0;lot.cleared=0
    lot.zone='XW'.includes(lot.type)?'core':lot.code
    for(let i=start;i<c.parts.length;i++){
      const p=c.parts[i]
      p.zone=lot.zone;p.lot=lot
      if(!p.free)lot.mass+=p.mass
    }
    lot.parts=c.parts.length-start
    c.lots.push(lot)
  }
  harbor(c,lots)
  const towers=lots.filter(l=>l.zone==='core')
  for(let floor of [4,8]){
    skywalk(c,towers[0],towers[1],floor)
    skywalk(c,towers[1],towers[2],floor)
  }
}
