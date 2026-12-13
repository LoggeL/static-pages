import {box,pipe,quad,sphere,rod,rail,ladder,ring,beam,car} from './building.js'
import {railBridge} from './rail.js'
import {sortingWorks,cascadeDam} from './works.js'
import {quarry} from './quarry.js'
import {foundry} from './foundry.js'
import {domino} from './domino.js'
import {district,freight} from './district.js'
import { V,Y,X,Z,Q,TAU,mix,clamp,vec,rng } from './math.js'
import { boxFaces,solid } from './fracture.js'
import { piece } from './kernel.js'

// Strengths are gameplay values for this family of buildings, in SI units.
// Compression, shear and tension are distinct. Glass is infill, never a support.
export const materials={
  concrete:{density:2350,friction:.83,bounce:.095,stiff:1,crush:2.1e6,shear:138000,tear:72000,tough:1.55,grit:0xb5aa98},
  brick:{density:1660,friction:.81,bounce:.13,stiff:.34,crush:660000,shear:39500,tear:18000,tough:.85,grit:0xaf6545},
  steel:{density:690,friction:.5,bounce:.16,stiff:1.4,crush:3.0e6,shear:175000,tear:113000,tough:1.8,grit:0x787d81},
  plate:{density:405,friction:.48,bounce:.15,stiff:.15,crush:140000,shear:19500,tear:16200,tough:.62,grit:0x807d72},
  wood:{density:536,friction:.71,bounce:.18,stiff:.27,crush:1600000,shear:63000,tear:31000,tough:.74,grit:0xb98d5a},
  glass:{density:360,friction:.42,bounce:.17,stiff:.007,crush:4500,shear:1700,tear:1400,tough:.13,grit:0xa7dded}
}
export const sites=[
  {id:'kesselhaus',name:'Kesselhaus',tag:'Mauerwerk',goal:78,par:5,aim:[0,5.72,0],yaw:.535,pitch:.058,distance:34.5,width:20,height:16.5,build:factory,
    hint:'Hinter der Ziegelfassade tragen Betonstützen die Decken. Triff zwei benachbarte Stützen im Erdgeschoss.'},
  {id:'kuehlturm',name:'Kühlturm',tag:'Betonschale',goal:84,par:3,aim:[0,7.3,0],yaw:.34,pitch:.12,distance:36.5,width:17.2,height:17.2,build:cooler,
    hint:'Die dünne Schale verteilt ihr Gewicht auf den Stützenkranz. Lass eine Seite des Kranzes nachgeben.'},
  {id:'viadukt',name:'Talbrücke',tag:'Spannbeton',goal:72,par:4,aim:[0,4.35,0],yaw:.62,pitch:.21,distance:37,width:32,height:12,build:viaduct,
    hint:'Die Fahrbahn verbindet die Pfeiler zu einem langen Hebel. Wird die freie Spannweite zu groß, knicken die Anschlüsse ein.'},
  {id:'kontor',name:'Glaskontor',tag:'Stahl & Glas',goal:82,par:4,aim:[0,8.35,0],yaw:-.62,pitch:.108,distance:42,width:18.5,height:20.8,build:office,
    hint:'Das Glas trägt nur sein eigenes Gewicht. Ziele auf die Träger hinter der Fassade oder setze das Fallgewicht aufs Dach.'},
  {id:'silowerk',name:'Silowerk',tag:'Stahlblech',goal:81,par:5,aim:[0,5.95,0],yaw:.53,pitch:.156,distance:35,width:21,height:15,build:silos,
    hint:'Jeder Behälter ist hohl. Die Stege zwischen den Dächern übertragen die Bewegung auf den Nachbarn.'},
  {id:'staudamm',name:'Staudamm',tag:'Wasserkraft',goal:45,par:3,aim:[0,5.1,0],yaw:.285,pitch:.446,distance:36.8,width:27,height:14,build:dam,water:8.55,hint:'Das Wasser fließt nur durch freie Öffnungen. Beobachte den Pegel im Stausee. Aufgestautes Wasser drückt gelöste Teile aus der Mauer.'},
  {id:'zwillinge',name:'Fördertürme',tag:'Verbundbau',goal:88,par:6,aim:[0,7.2,0],yaw:.39,pitch:.11,distance:39,width:24.6,height:18,build:twins,
    hint:'Die Förderbrücke hält die Türme zusammen. Trenne sie oder bring einen Turm dazu, den zweiten mitzureißen.'},
  {id:'kran',name:'Turmkran',tag:'Stahlfachwerk',goal:75,par:3,aim:[0,8.35,0],yaw:.49,pitch:.065,distance:42,width:26,height:20.4,build:crane,
    hint:'Die rote Last hängt am Ausleger und kann pendeln. Mit der Trennsäge kannst du direkt durch das Seil ziehen.'},
  {id:'parkhaus',name:'Parkdeck',tag:'Fertigbeton',goal:80,par:5,aim:[0,5.25,0],yaw:-.51,pitch:.213,distance:35,width:24,height:12.4,build:garage,
    hint:'Die farbigen Stellplätze ruhen auf großen Deckenplatten. Bricht eine Platte, kann das Fahrzeug darauf die nächste durchschlagen.'},
  {id:'speicher',name:'Holzspeicher',tag:'Fachwerk',goal:86,par:4,aim:[0,4.52,0],yaw:.56,pitch:.09,distance:31,width:21,height:11,build:timber,
    hint:'Die schrägen Sparren tragen die Dachhaut. Brich die hölzernen Rahmen, damit beide Dachhälften ins Innere klappen.'},
  district,sortingWorks,railBridge,cascadeDam,domino,foundry,quarry,freight
]

function vent(p,x,y,z,w=1.75,h=.98,d=1.25){
  box(p,V(x,y+h/2,z),V(w,h,d),'paint',0xb6b8b1)
  for(const a of [-1,1]){
    box(p,V(x,y+h*.54,z+a*d*.504),V(w*.84,h*.68,.03),'dark')
    for(let i=0;i<6;i++)box(p,V(x,y+h*(.25+i*.106),z+a*(d*.5+.03)),V(w*.83,.033,.065),'zinc')
  }
  for(const u of [-.235,.235]){
    const v=V(x+w*u,y+h,z)
    pipe(p,v,v.clone().addScaledVector(Y,.09),d*.27,'dark',0xffffff,24)
    for(let k=0;k<4;k++){
      const delta=V(Math.sin(k*.785),0,Math.cos(k*.785)).multiplyScalar(d*.26)
      const mid=v.clone().addScaledVector(Y,.097)
      pipe(p,mid.clone().sub(delta),mid.add(delta),.017,'zinc',0xffffff,5)
    }
  }
}
export function createSite(index=0) {
  const parts=[],links=[],lots=[]
  const random=rng(600+index)
  const add=(mat,x,y,z,w,h,d,skin=mat,opts={})=>{
    const data=materials[mat]
    const p=piece(V(x,y,z),V(w,h,d),{...data,skin,mat,tint:0xffffff,
      role:mat,variation:.955+random()*.08,...opts})
    p.index=parts.length
    parts.push(p)
    return p
  }
  const link=(a,b,area,vertical=true)=>{if(a&&b&&a!==b)links.push({a,b,area,vertical})}
  const site=sites[index]
  site.build({add,link,random,parts,lots})
  return {parts,links,site,lots}
}

function deck(ctx,x,z,bottom,width,depth,thickness,nx,nz,options={}){
  const tiles=[],w=width/nx,d=depth/nz
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const px=x-width/2+(i+.5)*w,pz=z-depth/2+(j+.5)*d
    const p=ctx.add(options.mat||'concrete',px,bottom+thickness*.5,pz,w,thickness,d,options.skin||'concrete',{role:'deck',...options})
    tiles.push(p)
    p.tile=[i,j]
    if(options.edge){
      if(j===0||j===nz-1)box(p,V(px,bottom+thickness*.82,pz+(j===0?-1:1)*d*.5),V(w,.105,.1),options.edge)
      if(i===0||i===nx-1)box(p,V(px+(i===0?-1:1)*w*.5,bottom+thickness*.82,pz),V(.1,.105,d),options.edge)
    }
    if(options.rails){
      const y=bottom+thickness+.015
      if(j===0||j===nz-1){
        const rz=pz+(j===0?-1:1)*(d*.5-.13)
        rail(p,V(px-w*.5,y,rz),V(px+w*.5,y,rz))
      }
      if(i===0||i===nx-1){
        const rx=px+(i===0?-1:1)*(w*.5-.13)
        rail(p,V(rx,y,pz-d*.5),V(rx,y,pz+d*.5))
      }
    }
  }
  return (X,Z)=>tiles[clamp(Math.floor((X-x+width*.5)/w),0,nx-1)*nz+clamp(Math.floor((Z-z+depth*.5)/d),0,nz-1)]
}

function post(c,x,y,z,w,height,d,n,skin='concrete',mat='concrete',foot=false){
  const parts=[]
  for(let i=0;i<n;i++){
    const h=height/n,py=y+(i+.5)*h
    const p=c.add(mat,x,py,z,w,h,d,skin,{role:'post'})
    if(foot&&i===0){
      box(p,V(x,y+.135,z),V(w+.16,.27,d+.16),'cement')
      if(mat==='steel')box(p,V(x,y+.3,z),V(w+.095,.08,d+.095),'rust')
    }
    if(mat==='steel'){
      for(const s of [-1,1])box(p,V(x,py,z+s*d/2),V(w+.08,h,.062),'paint',0x879193)
    }
    parts.push(p)
  }
  return parts
}

// Axis-aligned bays have a local horizontal tangent and an exterior normal.
function bay(c,x,z,o,w) {
  const h=V(o.z,0,-o.x)
  const point=(u,y,v)=>V(x,y,z).addScaledVector(h,u).addScaledVector(o,v)
  const size=(a,b,d)=>o.x?V(d,b,a):V(a,b,d)
  const add=(mat,u,y,v,a,b,d,skin,opts={})=>{
    const s=size(a,b,d),p=point(u,y,v)
    return c.add(mat,p.x,p.y,p.z,s.x,s.y,s.z,skin,opts)
  }
  const detail=(p,u,y,v,a,b,d,skin,tint)=>box(p,point(u,y,v),size(a,b,d),skin,tint)
  const label=(p,u,y,v,a,b,skin,tint,uv)=>quad(p,point(u,y,v),h.clone().multiplyScalar(a),V(0,b,0),skin,tint,uv)
  function window(u,bottom,width,height,columns=3,rows=3,skin='glass'){
    const p=add('glass',u,bottom+height/2,-.035,width,height,.092,skin,{role:'window'})
    for(let i=0;i<=columns;i++)detail(p,u+width*(i/columns-.5),bottom+height*.5,.014,i===0||i===columns?.088:.043,height,.135,'frame')
    for(let j=0;j<=rows;j++)detail(p,u,bottom+height*j/rows,.014,width,j===0||j===rows?.075:.039,.135,'frame')
    return p
  }
  const bricks=(bottom,H,n=2,skin='brick')=>{
    let last
    for(let j=0;j<n;j++){
      const count=Math.ceil(w/1.52)
      const step=w/count
      let start=-w/2
      while(start<w/2-.01){
        const end=Math.min(w/2,start+((j%2&&start===-w/2)?step*.5:step))
        last=add('brick',(start+end)/2,bottom+(j+.5)*H/n,0,end-start,H/n,.315,skin)
        start=end
      }
    }
    return last
  }
  return {w,o,h,point,add,detail,label,window,bricks}
}

function arcDetail(p,r,y,depth,height,skin){
  const {i,n,x,z}=p.arc
  const polar=a=>V(x+Math.sin(a)*r,y,z+Math.cos(a)*r)
  rod(p,polar(i*TAU/n),polar((i+1)*TAU/n),depth,height,skin)
}

function chimney(c,x,z,height,r=1.28) {
  const levels=12,step=height/levels,n=7
  const radii=Array.from({length:levels+1},(_,k)=>r*(1-.28*k/levels))
  const rows=ring(c,{x,z,y:0,radii,step,thick:r*.28,n,
    skin:k=>k<7?'brick':k%2?'red':'white',
    decorate(p,k,i,a,b,r,r1,y){
      if(k===0||k===6||k>=10)arcDetail(p,r+.02,y+.096,.097,.192,k===0?'cement':'dark')
      if(k===11)arcDetail(p,r1+.05,y+step-.09,.21,.24,'dark')
      if(k===7){
        arcDetail(p,r+.26,y+.1,.63,.1,'dark')
        const pt=ang=>V(x+(r+.52)*Math.sin(ang),y+.156,z+(r+.52)*Math.cos(ang))
        rail(p,pt(a),pt(b),.85)
      }
      if(i===1){
        const normal=V(Math.sin((a+b)*.5),0,Math.cos((a+b)*.5))
        const btm=V(x,y,z).addScaledVector(normal,r*Math.cos(Math.PI/n)+.18)
        ladder(p,normal,btm.x,y,btm.z,step,.37,'dark')
      }
    }
  })
  return rows
}


function factory(c) {
  const pitch=3.45,clear=3.08,w=3.6,d=4,postW=.51
  const rows=[]
  for(let layer=0;layer<3;layer++){
    const y=layer*pitch
    for(let i=0;i<5;i++)for(let j=0;j<3;j++){
      const x=w*(i-2),z=(j-1)*d
      const ps=post(c,x,y,z,postW,clear,postW,2,'concrete','concrete',layer===0)
      if(layer===0&&j===2&&(i===1||i===2)){
        box(ps[0],V(x,.75,z+.264),V(.42,1.08,.044),'yellow')
        quad(ps[0],V(x,.75,z+.291),V(.415),V(0,1.04,0),'hazard')
      }
      if(i===4&&j===0||i===0&&j===2||i===4&&j===2){
        ps.forEach((p,k)=>{
          const a=V(x+(i===0?-.32:.32),y+k*clear*.5,z+(j===2?.32:-.32))
          pipe(p,a,a.clone().addScaledVector(Y,clear*.5+.37),.087,'zinc')
          pipe(p,a.clone().addScaledVector(Y,.22),a.clone().addScaledVector(Y,.315),.108,'dark')
          box(p,a.clone().addScaledVector(Y,.25),V(.13,.055,.34),'dark')
        })
      }
    }
    const bays=[]
    for(const side of [-1,1]){
      for(let i=0;i<4;i++)bays.push({i,front:side===1,side:false,b:bay(c,(i-1.5)*w,side*d,V(0,0,side),w-postW)})
      for(let i=0;i<2;i++)bays.push({i,front:false,side:true,b:bay(c,2*w*side,(i-.5)*d,V(side,0,0),d-postW)})
    }
    for(const {i,front,side,b} of bays){
      const {w:W,add,point,detail,label,window,bricks}=b
      if(front&&i===1&&layer===0){
        for(let l=0;l<3;l++){
          const h=clear/3,cy=y+(l+.5)*h
          const p=add('plate',0,cy,-.06,W,h,.16,'shutter')
          for(let k=0;k<8;k++)detail(p,0,cy+(k-3.5)*h/8,.041,W,.015,.048,'dark')
          if(l===2)detail(p,0,y+clear-.09,.21,W,.23,.38,'yellow')
          if(l===0)detail(p,0,y+.045,.045,W,.09,.13,'dark')
        }
        continue
      }
      if(front&&i===3&&layer>0){
        const p=add('plate',0,y+clear*.5,.135,W,clear,.24,'blue')
        for(let j=0;j<18;j++)detail(p,(j-8.5)*W/18,y+clear*.5,.272,.048,clear,.098,'blue')
        detail(p,0,y+clear*.5,.368,W*.89,clear*.885,.12,'ink')
        if(layer===2){
          label(p,0,y+clear*.54,.433,W*.83,2.1,'sign01')
          for(const s of [-1,1]){
            detail(p,s*W*.35,y+clear-.12,.58,.055,.08,.54,'dark')
            detail(p,s*W*.35,y+clear-.136,.828,.44,.121,.22,'light')
          }
        }else{
          label(p,0,y+clear*.57,.434,W*.74,1.15,'logo')
          label(p,0,y+clear*.2,.434,W*.72,.19,'hazard')
        }
        continue
      }
      if((!front&&i===0&&!side)||(side&&i===0&&layer===0)||(front&&i===0&&layer===0)){
        bricks(y,clear,4)
        continue
      }
      if(front&&layer===0&&i===2){
        const p=add('plate',0,y+clear*.5,0,W,clear,.19,'blue')
        detail(p,-.39,y+1.23,.118,1.34,2.46,.12,'dark')
        detail(p,-.39,y+1.18,.19,1.13,2.36,.055,'paint',0x727d7b)
        detail(p,-.39,y+1.8,.23,.78,.62,.042,'glass')
        detail(p,.04,y+1.05,.26,.18,.052,.09,'zinc')
        detail(p,.83,y+1.34,.28,.62,.83,.44,'paint',0xb7b9b8)
        detail(p,.83,y+.57,.17,.073,1.15,.095,'rust')
        label(p,.83,y+1.44,.505,.36,.33,'warn')
        detail(p,-.38,y+2.6,.38,1.62,.12,.6,'dark')
        detail(p,-.38,y+2.54,.48,1.0,.07,.092,'light')
        continue
      }
      const sill=layer? .925 : 1.12
      bricks(y,sill,layer?1:2)
      const cap=add('concrete',0,y+sill+.066,.018,W,.132,.404,'cement')
      const bottom=y+sill+.132
      for(const s of [-1,1]){
        const pane=window(W*.25*s,bottom,W*.5,clear-sill-.132,3,3,c.random()<.42?'glass':'glassDark')
        if(layer===2&&side&&i===0&&s===1)detail(pane,0,bottom+.28,.42,1.34,.59,.78,'paint',0xa6a7a3)
      }
      if(layer===1&&front&&i===0){
        detail(cap,0,y+sill-.37,.21,1.49,.46,.12,'ink')
        label(cap,0,y+sill-.37,.28,1.39,.4,'access')
      }
    }
    const tile=deck(c,0,0,y+clear,14.98,8.58,pitch-clear,6,4,{edge:layer===2?'dark':'cement'})
    rows.push(tile)
    if(layer===0||layer===2)for(let i=0;i<6;i++){
      const x=(i-2.5)*14.98/6,b=tile(x,4),L=14.98/6
      const yt=y+pitch
      if(layer===0&&i<5){
        box(b,V(x,yt-.105,4.76),V(L,.18,1.01),'rust')
        rail(b,V(x-L/2,yt,5.206),V(x+L/2,yt,5.206),.99)
        const x1=x-L*.39
        rod(b,V(x1,yt-.76,4.05),V(x1,yt-.15,5.14),.09,.095,'dark')
        if(i===0||i===4){
          const x2=x+(i===0?-1:1)*(L*.5-.02)
          rail(b,V(x2,yt,4.29),V(x2,yt,5.21))
        }
      }
      if(layer===2){
        for(const z of [-4.18,4.18]){
          const roof=tile(x,z)
          box(roof,V(x,yt+.155,z),V(L,.31,.215),'cement')
          box(roof,V(x,yt+.32,z),V(L,.044,.265),'dark')
          if(i<3||z<0)rail(roof,V(x-L/2,yt+.33,z),V(x+L/2,yt+.33,z),.84)
        }
      }
    }
    for(let j=0;j<4;j++){
      const z=(j-1.5)*8.58/4
      for(const x of [-7.36,7.36]){
        const edge=tile(x,z)
        if(layer===2){
          box(edge,V(x,y+pitch+.15,z),V(.24,.3,2.145),'cement')
          box(edge,V(x,y+pitch+.324,z),V(.265,.055,2.145),'dark')
          if(x<0)rail(edge,V(x,y+pitch+.31,z-1.075),V(x,y+pitch+.31,z+1.075),.85)
        }
        if(x>0)for(let u=0;u<2;u++){
          const x0=x+.41,dy=layer*pitch+clear-.25-u*.37
          pipe(edge,V(x0,dy,z-1.08),V(x0,dy,z+1.08),.156,u?'zinc':'yellow',0xffffff,12)
          pipe(edge,V(x0,dy,z-.61),V(x0,dy,z-.52),.198,'dark',0xffffff,12)
          box(edge,V(x0-.15,dy-.22,z-.55),V(.8,.09,.095),'rust')
        }
      }
    }
  }
  const top=3*pitch
  for(const x of [-5.5,-3.35,-1.2])vent(rows[2](x,.92),x,top,.92,1.94,1.24,1.71)
  // Two independent roof housings, with a round exhaust and collars.
  for(let i=0;i<2;i++){
    const x=1.27+i*2.7
    const p=c.add('plate',x,top+.95,-1.64,2.7,1.9,3.8,'blue')
    box(p,V(x,top+1.93,-1.64),V(2.77,.16,4.11),'dark')
    box(p,V(x,top+.95,.28),V(2.02,.92,.07),'frame')
    for(let k=0;k<8;k++)box(p,V(x,top+.56+.114*k,.35),V(2.1,.048,.12),'zinc')
    pipe(p,V(x,top+1.95,-1.38),V(x,top+2.68,-1.38),.44,'zinc',0xffffff,18)
    pipe(p,V(x,top+2.62,-1.38),V(x,top+2.8,-1.38),.56,'dark',0xffffff,18,.42)
  }
  for(const x of [-6.6,6.6]){
    const p=rows[2](x,-3.7)
    pipe(p,V(x,top,-3.68),V(x,top+2.58,-3.68),.044,'dark')
    pipe(p,V(x,top+2.58,-3.68),V(x,top+2.84,-3.68),.087,'beacon')
  }
  for(let k=0;k<3;k++){
    const y=k*pitch
    ladder(rows[k](7,2),X,7.81,y,2.22,pitch,.49)
    for(let j=0;j<4;j++){
      const b=rows[k](7,2)
      const a=V(7.81,y+j*pitch/4+.32,2.22)
      for(let i=0;i<7;i++){
        const point=t=>a.clone().add(V(.52*Math.sin(t),0,.41*Math.cos(t)))
        pipe(b,point(i*Math.PI/7),point((i+1)*Math.PI/7),.017,'yellow',0xffffff,5)
      }
    }
  }
  chimney(c,-6.12,-6.43,15.46,1.34)
}

function cooler(c){
  const n=20,sections=11,lower=[]
  const radius=k=>4.79+2.42*((k-8)/8)**2
  for(let i=0;i<n;i++){
    const a=TAU*(i+.5)/n,r=(radius(0)-.26)*Math.cos(Math.PI/n)
    const x=r*Math.sin(a),z=r*Math.cos(a)
    const col=post(c,x,0,z,.69,2.88,.69,2,'concrete','concrete',true)
    const b=col[1]
    lower.push(b)
    const btm=V(x,.19,z),cap=V(r*Math.sin(a+TAU/n),2.85,r*Math.cos(a+TAU/n))
    rod(b,btm,cap,.24,.35,'cement')
  }
  ring(c,{x:0,z:0,y:2.88,n,step:1.16,thick:.37,radii:Array.from({length:sections+1},(_,k)=>radius(k)),
    skin:k=>k===8?'red':k===9?'white':'concrete',
    base(p,i){c.link(lower[i],p,.47)},
    decorate(p,k,i,a,b,r,r1,y){
      if(k===0||k===10)arcDetail(p,k===0?r:r1,y+(k===0?.12:1.06),.28,.25,'cement')
      if(i===2){
        const ang=(a+b)*.5,o=V(Math.sin(ang),0,Math.cos(ang))
        ladder(p,o,o.x*(r+.09),y,o.z*(r+.09),1.16)
      }
      if(i%4===0){
        const pos=(rad,dy)=>V(rad*Math.sin(a),y+dy,rad*Math.cos(a))
        rod(p,pos(r,0),pos(r1,1.16),.078,.086,'rust')
      }
    }
  })
}

function viaduct(c){
  const length=29.4
  for(const x of [-12.6,-4.2,4.2,12.6]){
    for(const z of [-2,2]){
      const ps=post(c,x,0,z,1.22,7,1.46,4,'concrete','concrete',true)
      const p=ps[0]
      box(p,V(x,.76,z),V(1.275,.95,1.505),'yellow')
      for(const o of [-1,1])quad(p,V(x,.76,z+o*.755),V(1.23*o,0,0),V(0,.82,0),'hazard')
      if(z===2){
        for(let j=0;j<4;j++)ladder(ps[j],Z,x,j*1.75,z+.91,1.75,.41,'dark')
      }
    }
    for(let j=-1;j<=1;j++){
      const p=c.add('concrete',x,7.42,j*2.46,1.75,.84,2.46,'cement',{role:'deck'})
      box(p,V(x,7.78,j*2.46),V(1.8,.13,2.46),'dark')
    }
  }
  for(let i=0;i<14;i++){
    const x=(i-6.5)*2.1
    for(let j=0;j<4;j++){
      const z=(j-1.5)*2
      const p=c.add('concrete',x,8.31,z,2.1,.94,2,'concrete',{role:'deck',jointFactor:2.1})
      box(p,V(x,8.82,z),V(2.1,.085,2),'road')
      if(j===1)box(p,V(x,8.873,0),V(1.25,.018,.12),'white')
      if(j===0||j===3){
        const o=j===0?-1:1
        box(p,V(x,8.88,3.19*o),V(2.1,.02,.128),'white')
        box(p,V(x,8.971,3.685*o),V(2.1,.34,.64),'cement')
        box(p,V(x,8.33,4.026*o),V(2.1,.11,.08),'rust')
        rail(p,V(x-1.05,9.136,3.85*o),V(x+1.05,9.136,3.85*o),.96,'blue')
        if(i%4===0&&j===0){
          pipe(p,V(x,9.08,z-.6),V(x,12.5,z-.53),.074,'zinc')
          pipe(p,V(x,12.5,z-.53),V(x,13.04,z+.79),.058,'zinc')
          box(p,V(x,13.04,z+.88),V(.41,.146,.91),'frame')
          box(p,V(x,12.959,z+.88),V(.34,.03,.77),'light')
        }
      }
    }
  }
}

function office(c) {
  const n=6,pitch=3.15
  for(let j=0;j<n;j++){
    const y=pitch*j
    const width=j<3?12:9,offset=j<3?0:1.5
    for(let i=0;i<=width/3;i++)for(const z of [-4,0,4]){
      post(c,offset-width/2+i*3,y,z,.433,pitch-.27,.433,1,j===0?'cement':'frame',j===0?'concrete':'steel',!j)
    }
    for(const s of [-1,1]){
      for(let i=0;i<width/3;i++){
        const b=bay(c,offset-width/2+(i+.5)*3,4*s,V(0,0,s),2.567)
        b.window(0,y,2.567,pitch-.27,2,1,(i+j*3)%4?'curtain':'glassDark')
      }
      for(const k of [-1,1]){
        const b=bay(c,offset+s*width/2,2*k,V(s,0,0),3.567)
        b.window(0,y,3.567,pitch-.27,3,1,(j+k+2)%3?'curtain':'glass')
      }
    }
    const d=deck(c,offset,0,y+pitch-.27,width+.5,8.54,.27,width/3+1,3,{edge:'white'})
    for(const f of [-1,1]){
      const p=d(offset,4*f)
      box(p,V(offset,y+pitch-.03,4.36*f),V(2.52,.118,.24),'yellow')
    }
    if(j===2){
      for(const z of [-2.84,0,2.84])rail(d(-5,z),V(-6.08,y+pitch,z-1.42),V(-6.08,y+pitch,z+1.42),1.03,'frame')
    }
    if(j===n-1)for(const x of [-.8,1.5,3.8])vent(d(x,-.5),x,n*pitch,-.5,2.1,1.14,1.85)
  }
}
function silos(c){
  const n=12,rows=[]
  for(let j=0;j<3;j++){
    const x=(j-1)*6.3,z=j===1?-2.8:.6
    const supports=[]
    for(let i=0;i<n;i+=2){
      const a=TAU*(i+.5)/n
      const ps=post(c,x+2.36*Math.sin(a),0,z+2.36*Math.cos(a),.42,3.6,.42,2,'rust','steel',true)
      supports.push(ps[1])
    }
    const h=1.18,count=j===1?8:6
    const r=ring(c,{x,z,n,y:3.6,step:h,thick:.175,mat:'plate',radii:Array(count+1).fill(2.65),
      skin:k=>k===count-2?'blue':'zinc',
      base(p,i){if(i%2===0)c.link(supports[i/2],p,.174)},
      decorate(p,k,i,a,b,r,r1,y){
        arcDetail(p,r+.023,y+.04,.066,.081,'dark')
        if(k===0||k===count-1)arcDetail(p,r+.05,y+(k===0?.15:1.084),.106,.201,'yellow')
        const point=(angle,R,H)=>V(x+Math.sin(angle)*R,H,z+Math.cos(angle)*R)
        if(k===count-1){
          rail(p,point(a,r,y+h),point(b,r,y+h),.88)
          const axis=point((a+b)*.5,1,0).sub(V(x,0,z))
          const middle=V(x,y+h+.42,z)
          p.extras.push({type:'triangle',points:[point(a,r,y+h),point(b,r,y+h),middle],skin:'zinc'})
          pipe(p,point(a,r,y+h),middle,.037,'frame')
        }else if(!k){
          const center=V(x,1.12,z)
          p.extras.push({type:'triangle',points:[point(b,2.56,y),point(a,2.56,y),center],skin:'rust'})
        }
        if(i===1){
          const ang=(a+b)*.5,o=V(Math.sin(ang),0,Math.cos(ang))
          ladder(p,o,x+2.84*o.x,y,z+2.84*o.z,h,.41)
        }
      }
    })
    rows.push(r)
  }
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x=s*(i+1)*1.6
      const p=c.add('steel',x,10.36,-.905,1.6,.27,1.21,'yellow',{manual:true})
      if(i===0)c.link(p,rows[1][5][s>0?1:10],.18,false)
      else c.link(p,c.parts[p.index-1],.21,false)
      if(i===2)c.link(p,rows[1+s][5][s>0?7:4],.18,false)
      for(const z of [-1.46,-.35])rail(p,V(x-.8,10.495,z),V(x+.8,10.495,z),.87)
    }
  }
}
function twins(c){
  const pitch=3.22
  for(const k of [-1,1]){
    const x=6.9*k,n=k<0?5:4
    for(let layer=0;layer<n;layer++){
      const y=layer*pitch,h=pitch-.35
      for(const s of [-1,1])for(const a of [-1,1]){
        const px=x+s*2.84,z=a*2.84
        const parts=post(c,px,y,z,.61,h,.61,2,layer===0?'concrete':'rust',layer===0?'concrete':'steel',layer===0)
        if(layer>0&&layer<n-1){
          const from=V(px,y+.18,z)
          rod(parts[0],from,V(x,y+h*.5,z),.17,.155,'yellow')
          rod(parts[1],V(px,y+h-.18,z),V(x,y+h*.5,z),.17,.155,'yellow')
        }
      }
      const tile=deck(c,x,0,y+h,6.34,6.34,.35,3,3,{rails:layer<n-2,edge:'rust'})
      if(layer===n-1||layer===0)for(const s of [-1,1]){
        for(const face of [true,false]){
          const b=face?bay(c,x,2.84*s,V(0,0,s),5.07):bay(c,x+2.84*s,0,V(s,0,0),5.07)
          b.bricks(y,layer===0?h:1,layer===0?3:1,'brick')
          if(layer>0)for(const u of [-1,1])b.window(u*1.2675,y+1,2.535,h-1,4,2)
        }
      }
      if(layer===n-1)vent(tile(x,0),x,y+pitch,0,2.5,1.36,2)
      if(layer<n-1){
        const p=tile(x-2.1,1)
        ladder(p,Z,x-2.06,y,2.715,pitch,.41,'yellow')
        for(const u of [-.95,.95]){
          const parent=tile(x+u,0)
          pipe(parent,V(x+u,y+.02,-.56),V(x+u,y+h,-.56),.48,'zinc',0xffffff,14)
        }
      }
    }
  }
  for(let j=0;j<5;j++){
    const x=(j-2)*1.492
    const p=c.add('steel',x,3*pitch-.175,0,1.492,.35,2.91,'rust',{role:'deck'})
    for(const s of [-1,1]){
      const z=s*1.38
      rail(p,V(x-.746,9.66,z),V(x+.746,9.66,z),.96)
      rod(p,V(x-.746,9.68,z),V(x+.746,11.44,z),.12,.14,'blue')
      box(p,V(x,11.49,z),V(1.492,.13,.14),'blue')
    }
    box(p,V(x,11.59,0),V(1.492,.115,3.05),'blue')
  }
}


function dam(c){
  for(let j=0;j<6;j++){
    const y=1.6*j+.8,depth=1.6
    for(let i=0;i<14;i++){
      const x=(i-6.5)*1.6
      const p=c.add('concrete',x,y,0,1.6,1.6,depth,j===5?'concrete':'cement',{role:'wall',jointFactor:1.04})
      const face=.8
      box(p,V(x,y+.783,face+.008),V(1.6,.032,.024),'paint',0x635c50)
      if(i%2===0){
        const bx=x+.78
        box(p,V(bx,y,face+.025),V(.091,1.6,.115),'dark')
        const top=1-(j+1)/6,base=1-j/6
        rod(p,V(bx,y-.8,face+.78*base+.18),V(bx,y+.8,face+.78*top+.18),.48,.57,'concrete')
        box(p,V(bx,y,face+.625*base),V(.56,1.6,.54+1.14*base),'concrete')
      }
      if(i===2||i===11){
        box(p,V(x,y,face+.07),V(.414,1.6,.088),'white')
        for(let l=0;l<8;l++){
          box(p,V(x-.073,y-.69+.2*l,face+.123),V(l%4===0?.37:.24,.048,.03),'red')
        }
      }
      if(i===5||i===8)pipe(p,V(x,y-.8,face+.334),V(x,y+.8,face+.334),.226,'blue',0xffffff,16)
      if(i===1||i===12||i===6)ladder(p,Z,x,y-.8,face+.26,1.6,.44,i===6?'yellow':'dark')
      if(j===5){
        box(p,V(x,y+.46,.834),V(1.6,.216,.135),'red')
        if(i%4===0)box(p,V(x,y+.23,.92),V(.345,.221,.24),'light')
      }
    }
  }
  for(let i=0;i<14;i++){
    const x=(i-6.5)*1.6
    const p=c.add('concrete',x,9.87,0,1.6,.54,3.54,'concrete',{role:'deck'})
    box(p,V(x,10.155,0),V(1.6,.032,2.77),'road')
    for(const z of [-1.59,1.59]){
      rail(p,V(x-.8,10.13,z),V(x+.8,10.13,z),.98,'yellow')
      box(p,V(x,9.873,z*1.12),V(1.6,.26,.136),'blue')
    }
    if(i===1||i===12||i===5||i===8){
      pipe(p,V(x,10.13,-1.62),V(x,12.85,-1.62),.068,'dark')
      box(p,V(x,12.8,-1.37),V(.36,.21,.76),'dark')
      box(p,V(x,12.69,-1.28),V(.315,.045,.58),'light')
      pipe(p,V(x,12.91,-1.62),V(x,13.07,-1.62),.084,'beacon')
    }
    if(i===6||i===7)quad(p,V(x,9.885,1.858),V(1.6,0,0),V(0,.35,0),'hazard')
  }
  for(const s of [-1,1]){
    const x=s*6.4
    for(let i=0;i<2;i++){
      const px=x-.8+i*1.6
      const p=c.add('plate',px,11.38,0,1.6,2.48,2.76,'blue',{role:'shed'})
      box(p,V(px,12.67,0),V(1.83,.21,3.41),'frame')
      box(p,V(px,12.81,0),V(1.74,.083,3.25),'red')
      box(p,V(px,11.64,1.402),V(1.55,1.21,.085),'glass')
      for(let j=0;j<4;j++)box(p,V(px-.75+j*.49,11.64,1.463),V(.054,1.245,.1),'frame')
      box(p,V(px,11.02,1.44),V(1.6,.104,.134),'zinc')
      box(p,V(px+(i===0?-.81:.81),11.62,0),V(.065,1.23,2.16),'glassDark')
      if(i===0)vent(p,px,12.87,-.33,1.11,.63,1.04)
    }
  }
}


function crane(c){
  const x=-3.52,H=12.96,levels=6,h=H/levels
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const cols=corners.map(([s,t])=>{
    const foot=c.add('concrete',x+s*1.35,.39,t*1.35,1.63,.78,1.63,'cement',{role:'foot'})
    box(foot,V(x+s*1.35,.74,t*1.35),V(1.69,.13,1.69),'dark')
    const col=[]
    for(let i=0;i<levels;i++){
      const p=c.add('steel',x+s*1.35,.78+(i+.5)*h,t*1.35,.294,h,.294,'yellow',{role:'mast',density:3080})
      col.push(p)
      box(p,p.pos.clone().addScaledVector(Y,-h*.43),V(.364,.174,.364),'crane')
      if(i===0)quad(p,p.pos.clone().addScaledVector(Z,t*.153),V(.295*t,0,0),V(0,1.37,0),'hazard')
    }
    return col
  })
  for(let i=0;i<levels;i++){
    for(let j=0;j<4;j++){
      const a=cols[j][i],b=cols[(j+1)%4][i]
      const pa=a.pos.clone().lerp(b.pos,.063),pb=b.pos.clone().lerp(a.pos,.063)
      for(const s of [-1,1]){
        if(s===1&&i%2!==0)continue
        const u=pa.clone().addScaledVector(Y,(h/2-.14)*s),v=pb.clone().addScaledVector(Y,-(h/2-.14)*s)
        const brace=beam(c,u,v,.131,.135)
        c.link(brace,a,.105,false);c.link(brace,b,.105,false)
      }
      rod(a,pa.clone().addScaledVector(Y,h*.44),pb.clone().addScaledVector(Y,h*.44),.173,.15,'yellow')
      if(j===0)ladder(a,Z,x-.91,.78+h*i,-1,h,.48,'iron')
    }
  }
  const cap=c.add('steel',x,14.07,0,3.54,.66,3.54,'crane',{role:'deck'})
  pipe(cap,V(x,14.29,0),V(x,14.63,0),1.67,'frame',0xffffff,24)
  for(const s of [-1,1])rail(cap,V(x+s*1.73,14.39,-1.7),V(x+s*1.73,14.39,1.7))
  const pivot=c.add('steel',x,14.84,0,2.1,.88,2.16,'iron',{role:'post'})
  const cab=c.add('plate',x+1.23,15.46,1.62,2.2,2.12,1.08,'yellow',{manual:true})
  c.link(pivot,cab,.91,false)
  box(cab,V(x+1.21,15.68,1.62),V(2.33,1.32,1.152),'glass')
  box(cab,V(x+1.21,16.54,1.62),V(2.5,.18,1.36),'frame')
  for(let i=0;i<4;i++)box(cab,V(x+.08+.75*i,15.67,2.215),V(.064,1.38,.074),'dark')
  const boom=[]
  for(let i=0;i<12;i++){
    const u=x+(i-4)*1.99
    const base=c.add('steel',u,15.46,0,1.99,.36,1.924,'crane',{role:'boom',jointFactor:2})
    for(const z of [-.89,.89]){
      const a=V(u-.995,15.63,z),b=V(u+.995,15.63,z),m=V(u,17.13,0)
      rod(base,a,m,.137,.14,'yellow')
      rod(base,b,m,.137,.14,'yellow')
      box(base,V(u,15.417,z),V(1.99,.123,.25),'dark')
    }
    box(base,V(u,17.125,0),V(1.99,.182,.199),'yellow')
    if(i===8){
      box(base,V(u,15.23,0),V(1.11,.41,2.16),'dark')
      box(base,V(u,15.061,0),V(.79,.22,1.63),'red')
      base.hook=true
    }
    if(i===6){
      box(base,V(u,16.2,.981),V(2.72,1.17,.105),'ink')
      quad(base,V(u,16.2,1.041),V(2.38,0,0),V(0,1.06,0),'logo')
    }
    boom.push(base)
  }
  for(const p of [boom[0],boom[1]]){
    const block=c.add('concrete',p.pos.x,14.282,0,1.77,1.993,1.85,'concrete')
    for(let k=0;k<4;k++)box(block,V(block.pos.x-.726+k*.48,14.282,.932),V(.05,1.997,.035),'dark')
  }
  const peak=V(x-1,19.12,0)
  for(const i of [2,5]){
    const b=beam(c,V(boom[i].pos.x,17.14,0),peak,.244,.21)
    c.link(b,boom[i],.14)
    for(const j of i===2?[0]:[7,10])pipe(b,peak,V(boom[j].pos.x,17.21,0),.044,'frame',0xffffff,6)
    if(i===5)pipe(b,peak,peak.clone().addScaledVector(Y,.22),.16,'beacon')
  }
  const px=boom[8].pos.x
  const load=c.add('steel',px,7.36,0,4.38,2.11,2.35,'oxide',{cargo:true,manual:true,anchored:true,mass:6320,tough:23,role:'load'})
  for(const s of [-1,1]){
    for(const j of [-1,1]){
      box(load,V(px+2.18*s,7.36,1.163*j),V(.147,2.18,.16),'red')
      box(load,V(px,7.36+.99*j,1.17*s),V(4.39,.133,.123),'red')
      box(load,V(px,7.36+.939*j,0),V(4.4,.16,2.42),'red')
    }
    quad(load,V(px,7.4,1.184*s),V(1.91*s,0,0),V(0,.84,0),'logo')
    pipe(load,V(px,8.9,0),V(px+s*1.67,8.39,0),.051,'dark')
  }

}

function garage(c){
  const height=3.31,H=height-.34
  for(let k=0;k<3;k++){
    const y=k*height
    for(let i=0;i<5;i++)for(let j=0;j<3;j++){
      const x=-8.2+i*4.1,z=(j-1)*4.95
      const ps=post(c,x,y,z,.535,H,.66,2,'cement','concrete',!k)
      const color=['red','blue','yellow'][k]
      box(ps[0],V(x,y+1.14,z),V(.56,.58,.683),color)
      if(j===2)quad(ps[0],V(x,y+1.14,z+.35),V(.492,0,0),V(0,.413,0),'hazard')
    }
    const tile=deck(c,0,0,y+H,17.08,10.64,.34,7,4,{edge:['red','blue','yellow'][k]})
    for(let i=0;i<7;i++)for(let s of [-1,1]){
      const x=(i-3)*2.44
      const p=tile(x,4.89*s)
      for(let j=0;j<2;j++){
        box(tile(x,s*(j*2.66+1.33)),V(x-1.144,y+height+.021,s*(j*2.66+1.33)),V(.11,.031,2.47),'white')
      }
      rail(p,V(x-1.22,y+height,5.22*s),V(x+1.22,y+height,5.22*s),.856,'frame')
      box(p,V(x,y+height+.343,5.22*s),V(2.44,.41,.13),'cement')
    }
    for(const x of [-8.41,8.41])for(let i=0;i<4;i++){
      const z=(i-1.5)*2.66
      const p=tile(x,z)
      rail(p,V(x,y+height,z-1.33),V(x,y+height,z+1.33),.914,'zinc')
    }
    if(k===1){
      const p=tile(0,4.62)
      box(p,V(0,y+height-.43,5.45),V(3.92,.88,.18),'ink')
      quad(p,V(0,y+height-.43,5.55),V(2.33,0,0),V(0,.73,0),'access')
    }
  }
  const colors=[0xc6321c,0x457dab,0xe3aa12,0xcacccd]
  for(const [k,i,j,col] of [[1,-2,1,1],[1,1,1,2],[2,2,1,3],[2,-1,-1,0],[3,0,1,0],[3,-2,1,2],[3,2,-1,1],[3,2,1,1]])car(c,i*2.44,k*height+.016,j*2.45,colors[col])
}
function timber(c){
  const xs=[-6,-3,0,3,6]
  const top=[]
  for(let i=0;i<xs.length;i++){
    const x=xs[i],left=[]
    for(const s of [-1,1]){
      const p=post(c,x,0,s*4,.43,6.1,.46,3,'wood','wood',true)
      for(let j=0;j<3;j++)box(p[j],V(x,.53+j*6.1/3,s*4),V(.46,.19,.486),'iron')
      left.push(p[2])
    }
    const rafter=[]
    for(const s of [-1,1]){
      const p=beam(c,V(x,6.06,s*4.051),V(x,9.24,0),.371,.358,'wood','wood','rafter')
      c.link(left[s>0?1:0],p,.178)
      rafter.push(p)
    }
    c.link(rafter[0],rafter[1],.145,false)
    const tie=beam(c,V(x,5.83,-3.769),V(x,5.83,3.769),.273,.226,'wood','wood','rafter')
    for(const a of left)c.link(tie,a,.128,false)
    top.push(rafter)
    if(i===0||i===4){
      for(const s of [-1,1]){
        const b=bay(c,x,s*2,V(i===0?-1:1,0,0),3.57)
        b.bricks(0,1.36,2)
        b.window(0,1.36,3.57,2.21,5,3)
        const f=b.add('wood',0,4.71,0,3.57,2.28,.19,'wood',{density:280})
        c.link(f,tie,.19)
      }
      const r=V(0,0,1)
      rafter[0].extras.push({type:'triangle',points:[V(x,6.04,-4),V(x,6.04,4),V(x,9.24,0)],skin:'wood',tint:0x9e7756})
    }
  }
  for(let i=0;i<4;i++)for(const s of [-1,1]){
    const x=xs[i]+1.5,b=bay(c,x,4*s,V(0,0,s),2.57)
    if(s===1&&(i===1||i===2)){
      const door=b.add('wood',0,2.15,0,2.57,4.3,.19,'wood',{tint:0x7e5439})
      for(const u of [-1,1]){
        rod(door,V(x+1.21*u,.18,4.193),V(x-1.21*u,4.15,4.193),.133,.176,'wood',0xe8c496)
        box(door,V(x+u,2.15,4.226),V(.18,.31,.16),'iron')
      }
      b.add('wood',0,4.42,0,2.57,.24,.31,'wood')
      b.window(0,4.54,2.57,1.56)
    }else{
      b.bricks(0,1.46,2)
      b.window(0,1.46,2.57,2.16,4,3)
      b.add('wood',0,4.21,0,2.57,1.18,.184,'wood')
      b.window(0,4.8,2.57,1.3,4,2)
    }
    for(let j=0;j<5;j++){
      const z0=s*(4.4-.88*j),z1=s*(4.4-.88*(j+1))
      const h=z=>9.42-Math.abs(z)*.785
      const roof=beam(c,V(x,h(z0),z0),V(x,h(z1),z1),.124,2.984,'plate','oxide','roof')
      c.link(roof,top[i][s>0?1:0],.131)
      c.link(roof,top[i+1][s>0?1:0],.131)
      rod(roof,V(x-1.5,h(z0)+.079,z0),V(x+1.5,h(z0)+.079,z0),.071,.074,'rust')
    }
  }
}
