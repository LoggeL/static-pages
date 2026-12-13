import {V,X,Y,Z,Q,rng,clamp,TAU} from './math.js'
import {box,rod,pipe,quad,rail,ladder,beam,ring} from './building.js'

export const sortingWorks={
  id:'schuettwerk',name:'Schüttwerk',tag:'Schüttgut',aim:[0,7.77,0],yaw:.315,pitch:.184,distance:36.4,width:30,height:17,
  build:sorter,hint:'Die beiden rot gestreiften Schieber lassen sich mit einem Treffer einzeln öffnen. Die Kugeln rollen über die schrägen Rinnen in die Wannen.'
}

function sorter(c){
  const rr=rng(113)
  // 336 independent spheres. The open cage and two powered bottom gates
  // are solid collision geometry. No path is prescribed after their release.
  const floor=10.4
  for(let y=0;y<6;y++)for(let k=0;k<4;k++)for(let i=0;i<14;i++){
    const r=.349
    const color=i<7?[0xffac0d,0xffcf31,0xec6b12][(y+k+i)%3]:[0x168dcb,0x10bad1,0x4370d8][(i+y+k)%3]
    c.add('steel',(i-6.5)*.732+(rr()-.5)*.024,floor+r+.009+y*.716,(k-1.5)*.725,.698,.698,.698,'enamel',{
      mass:47+rr()*3,radius:r,detail:12,tint:color,role:'grain',free:true,manual:true,anchored:true,grain:true,friction:.36,bounce:.27})
  }
  const structural=(role,extra={})=>({role,jointFactor:2,tough:3.34,...extra})
  const posts=[]
  for(const s of [-1,1]){
    for(const j of [-1,1]){
      const x=5.84*s,z=2.19*j
      const foot=c.add('concrete',x,.55,z,1.56,1.1,1.32,'cement',structural('foot'))
      box(foot,V(x,1.13,z),V(.96,.14,1.04),'yellow')
      for(let i=0;i<5;i++){
        const span=2.86,y=1.1+(i+.5)*span
        const p=c.add('steel',x,y,z,.61,span,.67,'ink',structural('post'))
        if(i===4)posts.push(p)
        box(p,V(x,y,z+.304*j),V(.36,span,.15),'yellow')
        box(p,V(x,y+span*.43,z),V(.76,.15,.86),'zinc')
        if(j===-1){
          rod(p,V(x,y+span*.49,z),V(x,y-span*.49,-z),.132,.131,'yellow')
          rod(p,V(x,y-span*.49,z),V(x,y+span*.49,-z),.132,.131,'yellow')
        }
        if(i===0&&j===1)quad(p,V(x,y,z+.4),V(.37,0,0),V(0,.72,0),'hazard')
      }
    }
    const p=c.add('steel',5.38*s,floor+2.36,0,.4,4.72,3.8,'blue',structural('wall'))
    for(let i=0;i<5;i++)box(p,V(5.61*s,floor+.21+i*1.04,0),V(.12,.15,3.87),'zinc')
    box(p,V(5.65*s,15.21,0),V(.78,.28,4.93),'yellow')
  }
  for(const s of [-1,1]){
    const p=c.add('steel',0,12.76,1.69*s,10.36,4.72,.23,'iron',structural('grate',{custom:s===1}))
    if(s===1){
      for(let i=-9;i<=9;i++)box(p,V(i*.546,12.76,1.702),V(.039,4.74,.073),'zinc')
      for(let j=1;j<5;j++)box(p,V(0,10.38+j*.908,1.72),V(10.47,.062,.088),'iron')
      for(const x of [-4.94,0,4.94])box(p,V(x,12.74,1.79),V(.17,4.74,.14),'ink')
    }
    box(p,V(0,15.18,1.72*s),V(11.04,.46,.59),'yellow')
    box(p,V(0,10.51,1.794*s),V(10.49,.22,.21),'iron')
    for(const x of [-5.55,5.55])box(p,V(x,12.74,1.71*s),V(.77,4.79,.44),'ink')
    if(s===1){
      box(p,V(0,15.33,1.83),V(4.62,1.96,.49),'ink')
      quad(p,V(0,15.36,2.095),V(3.43,0,0),V(0,1.54,0),'logo')
    }
    for(const b of posts)if(b.pos.z*s>0)c.link(b,p,.39,false)
  }
  for(const s of [-1,1]){
    const x=s*2.59
    const p=c.add('steel',x,9.96,0,5.17,.88,3.92,'red',
      structural('gate',{manual:true,anchored:true,mass:1460,gate:true,tough:1.04}))
    box(p,V(x,9.97,1.87),V(5.14,1.12,.42),'red')
    quad(p,V(x,10,2.094),V(4.81,0,0),V(0,.79,0),'stripes')
    for(const j of [-1,1]){
      for(let v=0;v<2;v++)pipe(p,V(x+j*2.23,9.7+v*.54,2.09),V(x+j*2.23,9.7+v*.54,2.17),.083,'iron',0xffffff,7)
      const block=posts[s<0?0:2]
      box(block,V(x+j*2.15,9.42,-3.56),V(.195,.17,4.27),'iron')
      rod(block,V(x+j*2.15,9.38,-5.19),V(x+j*2.15,11.44,-1.84),.11,.12,'zinc')
    }
    const pillars=[]
    for(const j of [-1,1]){
      const before=c.add('steel',s*1.7,3.88,j*1.85,.45,7.76,.36,'iron',structural('post'))
      pillars.push(before)
      for(let i=0;i<3;i++)box(before,V(s*1.7,.45+2.3*i,j*1.85),V(.55,.21,.46),'yellow')
      rod(before,V(s*1.64,.52,j*1.85),V(s*5.69,5.77,j*2.19),.19,.18,'frame')
    }
    // A pitched pair of troughs and fixed guide walls. The thin front
    // walls are rendered as rails to leave the rolling motion visible.
    const bottom=V(8.27*s,3.93,0),ridge=V(.018*s,7.74,0)
    const trough=beam(c,ridge,bottom,.33,3.33,'steel','zinc','ramp')
    for(const p of pillars)c.link(p,trough,1.14)
    trough.friction=.31;trough.tough=4.83
    for(const j of [-1,1]){
      const a=ridge.clone().add(V(0,.79,1.73*j)),b=bottom.clone().add(V(0,.79,1.73*j))
      const wall=beam(c,a,b,1.89,.19,'steel','blue','guide')
      c.link(wall,trough,1.56,false)
      wall.tough=4.12;wall.custom=j>0
      for(const v of [-1,1]){
        const dy=V(0,v*.76,0)
        rod(wall,a.clone().add(dy),b.clone().add(dy),.13,.14,v===1?'yellow':'iron')
      }
      for(let i=0;i<7;i++){
        const at=a.clone().lerp(b,i/6)
        rod(wall,at.clone().addScaledVector(Y,-.88),at.clone().addScaledVector(Y,.82),.11,.08,'ink')
      }
      for(const t of [.22,.68])rod(trough,ridge.clone().lerp(bottom,t).add(V(0,-.21,1.36*j)),
        V(1.7*s,1.39,1.85*j),.18,.18,'zinc')
    }
    // Open bins share the ground plane. Their fronts are grilles too.
    const mx=10.26*s
    for(const j of [-1,1]){
      const wall=c.add('steel',mx,1.65,3.04*j,6.14,3.3,.24,s<0?'yellow':'blue',structural('bin',{custom:j===1,tough:5.7}))
      if(j===1){
        for(let l=-6;l<=6;l++)box(wall,V(mx+l*.47,1.66,3.04),V(.072,3.26,.11),'iron')
        for(let l=0;l<=5;l++)box(wall,V(mx,.53*l+.27,3.08),V(6.11,.069,.11),'ink')
        box(wall,V(mx,.33,3.09),V(6.15,.66,.28),s<0?'yellow':'blue')
      }
      for(const v of [-1,1])box(wall,V(mx+2.97*v,1.65,3.09*j),V(.234,3.33,.33),'ink')
      box(wall,V(mx,3.32,3.07*j),V(6.39,.23,.33),s<0?'yellow':'blue')
      const a=c.add('steel',mx+j*3.18,1.65,0,.22,3.3,6.32,'blue',structural('bin',{tough:5.7}))
      box(a,V(mx+j*3.19,3.31,0),V(.37,.23,6.41),s<0?'yellow':'blue')
    }
    const post=posts[s<0?0:2]
    box(post,V(s*5.83,15.71,2.15),V(.42,.51,.42),'beacon')
  }
}

export const cascadeDam={
  id:'kaskade',name:'Doppeldamm',tag:'Speicherkaskade',water:15.4,stages:2,
  range:80,scale:1.75,airScale:.34,lightScale:3.26,pan:[36,56],
  aim:[0,6.65,-4.43],yaw:.414,pitch:.583,distance:119,width:92,height:24.6,
  build:cascade,
  hint:'Durch die hintere Mauer strömt Wasser in das Zwischenbecken. An der vorderen Mauer bestimmt der Füllstand, wie viel Wasser das Tal erreicht.'
}

function cascade(c){
  function wall(z,n,tone,group){
    const height=2*n
    for(let i=0;i<32;i++){
      const x=(i-15.5)*2,support=i%4===0||i%4===3
      for(let j=0;j<n;j++){
        const y=j*2+1
        const p=c.add('concrete',x,y,z,2,2,2,j===n-1?'concrete':'cement',
          {role:'wall',wall:group,zone:group,jointFactor:1.37})
        const ridge=z+1.01
        box(p,V(x,y+.973,ridge),V(1.995,.05,.024),'paint',0x6a685c)
        if(support){
          const a=x+(i%4===0?-.69:.69)
          const b=2.4*(1-j/n),d=2.4*(1-(j+1)/n)
          rod(p,V(a,y-1,ridge+b),V(a,y+1,ridge+d),.51,.59,'concrete')
          box(p,V(a,y,ridge+d*.5),V(.58,2,.61+d),'concrete')
          box(p,V(a,y,ridge+.29+d),V(.42,2,.117),'paint',0xb7af97)
        }
        if(i===2||i===10||i===21||i===29){
          box(p,V(x,y,ridge+.061),V(.614,2,.13),'white')
          for(let k=0;k<8;k++)box(p,V(x-.07,y-.94+k*.25,ridge+.143),V(k%4===0?.492:.274,.072,.064),'red')
        }
        if(i===5||i===17||i===25)ladder(p,Z,x,y-1,ridge+.41,2,.62,'yellow')
        if(i===6||i===14||i===22){
          pipe(p,V(x,y-1,ridge+.62),V(x,y+1,ridge+.62),.494,tone,0xffffff,12)
          pipe(p,V(x,y-.07,ridge+.62),V(x,y+.1,ridge+.62),.589,'ink',0xffffff,12)
        }
        if(j===n-1){
          box(p,V(x,y+.55,ridge+.15),V(2,.33,.31),tone)
          if(i%4===1)box(p,V(x,y+.43,ridge+.33),V(.58,.47,.21),'light')
        }
      }
      const top=height+.62
      const slab=c.add('concrete',x,height+.31,z,2,.62,4.2,'concrete',{role:'deck',wall:group,zone:group})
      box(slab,V(x,top+.018,z),V(2,.04,3.54),'road')
      box(slab,V(x,top+.042,z),V(1.26,.033,.15),'white')
      for(const s of [-1,1]){
        const v=z+s*1.94
        rail(slab,V(x-1,top,v),V(x+1,top,v),.97,'yellow')
        box(slab,V(x,height+.23,z+s*2.087),V(2,.34,.16),'ink')
        if(i%4===1&&s===-1){
          pipe(slab,V(x,top,v),V(x,top+3.89,v),.106,'zinc',0xffffff,7)
          box(slab,V(x,top+3.84,v+.34),V(.44,.27,.98),'iron')
          box(slab,V(x,top+3.73,v+.4),V(.39,.14,.83),'light')
        }
      }
      if(i===15||i===16)quad(slab,V(x,height+.32,z+2.18),V(1.98,0,0),V(0,.52,0),'hazard')
    }
    for(const s of [-1,1]){
      const x=s*20
      const h=height+.62
      for(let j=0;j<4;j++){
        const px=x+(j-1.5)*2
        const booth=c.add('plate',px,h+1.81,z,2,3.62,3.52,'blue',{role:'booth',wall:group,zone:group})
        box(booth,V(px,h+2.19,z+1.768),V(2,1.63,.19),'ocean')
        box(booth,V(px,h+3.73,z),V(2.07,.293,4.19),tone)
        box(booth,V(px,h+1.34,z+1.89),V(2,.21,.26),'zinc')
        for(let l=0;l<=2;l++)box(booth,V(px-1+l,h+2.2,z+1.89),V(.074,1.68,.125),'iron')
        if(j===0||j===3){
          box(booth,V(px+(j===0?-1:1),h+2.18,z),V(.124,1.58,2.77),'glassDark')
          box(booth,V(px,h+4.23,z),V(1.21,.69,2.27),'plate')
          box(booth,V(px,h+4.38,z),V(1.24,.19,2.32),'iron')
          pipe(booth,V(px,h+3.89,z-.95),V(px,h+5.73,z-.95),.062,'dark',0xffffff,7)
          box(booth,V(px,h+5.88,z-.95),V(.28,.28,.28),'beacon')
        }
      }
    }
    for(const s of [-1,1])for(const x of [6.8,29.3]){
      const u=x*s
      for(let i=0;i<2;i++){
        const y=height+.62+i*2.24
        const a=c.add('steel',u,y+1.12,z,1.61,2.24,2.87,'ink',{role:'pier',zone:group})
        box(a,V(u,y+1.12,z+1.41),V(1.11,2.24,.14),'yellow')
        box(a,V(u,y+2.23,z),V(1.92,.17,3.31),'crane')
        if(i===1){
          box(a,V(u,y+2.69,z),V(1.46,.79,2.27),'ink')
          box(a,V(u,y+3.31,z),V(.27,.58,.27),'beacon')
        }
      }
    }
    for(let i=0;i<5;i++){
      const x=(i-2)*2.72,y=height+5.29
      const girder=c.add('steel',x,y,z,2.72,.38,1.94,'crane',{role:'girder',zone:group})
      for(const k of [-1,1]){
        const v=z+k*.85
        box(girder,V(x,y+1.76,v),V(2.72,.21,.22),'yellow')
        for(const s of [-1,1])rod(girder,V(x,y+1.69,v),V(x+s*1.36,y+.14,v),.152,.152,'yellow')
      }
      if(i===2){
        box(girder,V(x,y+.91,z+.95),V(3.76,1.53,.29),'ink')
        quad(girder,V(x,y+.94,z+1.11),V(3.014,0,0),V(0,1.28,0),'logo')
      }
    }
  }
  wall(-21.8,8,'red','upper')
  wall(21.8,5,'blue','lower')
  // Timber bundles start on the dry bed and ride the calculated current.
  for(let i=0;i<20;i++){
    const x=(i%5-2)*9.63+(i%3)*1.25,z=-12+Math.floor(i/5)*7.06
    const a=c.add('wood',x,.414,z,3.35,.796,1.65,'wood',{role:'float',free:true,manual:true,anchored:true,zone:'logs',density:453,lift:21.67})
    for(const s of [-1,1]){
      box(a,V(x+s*1.12,.414,z),V(.167,.85,1.78),'yellow')
      box(a,V(x,.59,z+.82*s),V(3.37,.136,.064),'wood',0x9b7b62)
    }
  }
}
