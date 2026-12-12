import * as T from "three"
import {rand,noise,PI,TAU,col,clamp,smooth} from "./math.js"
import {FERN,CYCAD,CEDAR,PINE,LEAF,GRASS,REED,OATS,BARK,SCALE,STONE,BLOOM,GINKGO,MOSS,BOUGH,WHITE} from "./flora-atlas.js"

const {sin,cos,hypot}=Math
const paint=(color,v=1)=>col(color).multiplyScalar(v)
const blended=(a,b,t,v=1)=>col(a).lerp(col(b),t).multiplyScalar(v)

// A strip can be a folded frond, a whole limb of needles or a single blade.
// Normals are authored separately for the thin two-sided canopies. Their
// directions represent the average leaf surface, not the backing polygon.
class Plant{
  p=[]; n=[]; c=[]; uv=[]; wind=[]; idx=[]
  v(x,y,z,nx,ny,nz,k,u,v,c,sw=0,transmit=0){
    const il=1/(hypot(nx,ny,nz)||1)
    this.p.push(x,y,z)
    this.n.push(nx*il,ny*il,nz*il)
    this.c.push(c.r,c.g,c.b)
    const b=k===WHITE?.47:k===BOUGH?.032:.009
    this.uv.push((k%4+b+u*(1-b*2))*.25,(3-(k>>2)+b+v*(1-b*2))*.25)
    this.wind.push(sw,transmit)
    return this.p.length/3-1
  }
  quad(a,b,c,d){this.idx.push(a,b,d,b,c,d)}
  result(){
    const geo=new T.BufferGeometry()
    for(const [key,data,size] of [['position',this.p,3],['normal',this.n,3],['color',this.c,3],['uv',this.uv,2],['leafMotion',this.wind,2]]){
      geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
    }
    geo.setIndex(this.idx)
    geo.computeBoundingSphere()
    return geo
  }

  trunk(knots,parts,k,c,seed){
    const R=rand(seed)
    const profile=Array.from({length:parts},()=>.89+R()*.22)
    const widths=Array.from({length:parts},()=>.8+R()*.38)
    const len=knots.length-1
    for(let i=0;i<=len;i++){
      const [x,y,z,rad,v=1]=knots[i],t=k===BARK?i%2:i/len
      for(let j=0;j<=parts;j++){
        const a=j*TAU/parts+sin(i*1.6)*.034,s=sin(a),d=cos(a),r=rad*profile[j%parts]
        const color=paint(c,widths[j%parts]*v)
        const id=this.v(x+s*r,y,z+d*r,s,.1,d,k,j/parts,t,color)
        if(i&&j)this.quad(id-parts-2,id-parts-1,id,id-1)
      }
    }
  }

  limb(x,y,z,a,len,rise,r0,r1,color){
    const d=cos(a),s=sin(a),L=hypot(len,rise)
    for(let i=0;i<=1;i++)for(let j=0;j<5;j++){
      const phi=j*TAU/5,w=cos(phi),u=sin(phi),r=i?r1:r0
      const nx=d*w-s*u*rise/L,ny=u*len/L,nz=-s*w-d*u*rise/L
      const k=this.v(x+s*i*len+r*nx,y+i*rise+r*ny,z+d*i*len+r*nz,nx,ny,nz,BARK,j/5,i,paint(color,.86+.14*u))
      if(i){
        const prev=j?k-1:k+4
        this.quad(prev-5,k-5,k,prev)
        if(j>=2)this.idx.push(k-j,k-1,k)
      }
    }
  }

  frond(k,x,y,z,a,len,rise,bow,span,fold,steps,base,tip,sw,roll=0,gap=0){
    const dx=sin(a),dz=cos(a),cols=fold?3:2
    for(let i=0;i<=steps;i++){
      const t=i/steps,h=rise*t+bow*4*t*(1-t),rad=len*t
      const slope=clamp(-(rise+4*bow*(1-2*t))/(len+.001),-.48,1.05)
      for(let j=0;j<cols;j++){
        const u=j/(cols-1),q=u*2-1,w=q*span*(.71+.29*sin(t*3.1))
        const dropped=(roll*q-fold*Math.abs(q))*(.29+.68*t+.43*sin(t*3.09))
        const color=blended(base,tip,t,(1-.184*q)*(1-.14*Math.abs(q)))
        const id=this.v(x+dx*rad+dz*w,y+h+dropped,z+dz*rad-dx*w,
          dx*slope+dz*q*.48,.86,dz*slope-dx*q*.48,k,u,t,color,
          sw*(gap+t*(.4+.6*t)),1)
        if(i&&j)this.quad(id-cols-1,id-cols,id,id-1)
      }
    }
  }

  card(k,x,y,z,a,w,h,bottom,top,sway,lean=.04,arc=0){
    const dx=cos(a)*w*.5,dz=sin(a)*w*.5
    for(let i=0;i<=1;i++)for(let j=0;j<=1;j++){
      const t=j*2-1,side=t*.625
      const id=this.v(x+dx*t+lean*i,y+h*i,z+dz*t+arc*i,cos(a)*side,.9,sin(a)*side,
        k,j,i,i?top:bottom,sway*i,1)
      if(i&&j)this.quad(id-3,id-2,id,id-1)
    }
  }

  blade(x,y,z,a,w,h,lean,k0,k1,n=3){
    const s=sin(a),d=cos(a)
    for(let i=0;i<=n;i++){
      const t=i/n,len=lean*t*t,span=w*(1-t*t*.979)
      const c=blended(k0,k1,t)
      for(const q of [-1,1]){
        const v=this.v(x+s*len+q*d*span,y+h*t,z+d*len-q*s*span,
          s+q*d*.19,.39+.6*t,d-q*s*.19,WHITE,.5,.5,c,h*.118*t*t,1)
        if(i&&q===1)this.quad(v-3,v-2,v,v-1)
      }
    }
  }
}

function tree(kind,lod){
  const pine=kind==='pine',palm=kind==='palm'
  const q=new Plant(), R=rand(pine?112:palm?77:7273)
  const H=palm?7.3:pine?16.8:23.6
  const bark=palm?0x845d49:pine?0x836452:0x905e46
  const base=palm?0x1e4831:pine?0x1d3d2c:0x172d28
  const tip=palm?0xa9bf58:pine?0x719b52:0x507853
  const rt=palm?.253:pine?.396:.715
  if(lod===2){
    q.trunk([[0,-1.23,0,rt*1.14,.493],[0,H*(palm?.792:.971),0,palm?rt*.71:rt*.158,1]],5,BARK,bark,19)
    if(palm){
      for(let i=0;i<12;i++){
        const t=i/12
        q.frond(CYCAD,0,H*.785,0,i*2.399,4.03*(1-t**4*.763),-2.31+5.25*t,1.12-.56*t,
          .962,0,2,base,paint(tip,.78+R()*.35),.17,.23)
      }
    }else{
      const layers=pine?10:12
      for(let i=0;i<layers;i++){
        const t=i/layers,y=H*(pine?.251+.734*t:.201+.789*t)
        for(let j=0;j<5;j++){
          const a=j*TAU/5+i*.847+R()*.479
          const len=(pine?4.296*(1-.939*t**2):5.01*(1-.944*t))*(.816+R()*.478)
          const rise=len*((pine?.129+.256*t:-.421+.212*t)+.287*(R()-.5))
          q.frond(BOUGH,0,y+.34*(R()-.5),0,a,len,rise,0,len*.476+.221,0,1,
            base,paint(tip,.789+.484*R()),.103,(j%2?-1:1)*(.46+R()*.61)*(1-.351*t))
        }
      }
      for(let i=0;i<6;i++)q.frond(BOUGH,0,H*(.885+.009*i),0,i*2.39,
        .97-.11*i,.609+i*.154,0,.481,0,1,base,tip,.09,.384)
    }
    return q.result()
  }
  const bend=palm?.736:pine?.284:.39
  const tx=t=>t*t*bend
  const tz=t=>-sin(t*3.1)*bend*.33
  const trunk=palm?.792:.987
  q.trunk((lod?[[-.084,1.32,.42],[.25,.913,1],[trunk,palm?.72:.142,1]]:
    [[-.073,1.74,.4],[.012,1.38,.67],[.047,1.11,.96],[.185,.94,1.06],[.338,.833,1.04],[.498,.738,1],[trunk*.84,palm?.71:.382,.862],[trunk,palm?.95:.044,.8]])
    .map(([t,r,v])=>[tx(t),t*H,tz(t),r*rt,v]),lod?7:palm?12:19,palm?SCALE:BARK,bark,19)
  if(!lod){
    for(let j=0;j<8;j++){
      const a=j*TAU/8+.29*R()
      q.limb(0,rt*(.89+R()),0,a,rt*(2+R()*2.1),-rt*(1.95+R()),rt*.58,.061,paint(bark,.674))
    }
    if(!palm){
      for(let j=0;j<18;j++){
        const t=.1+.45*R()
        q.limb(tx(t),t*H,tz(t),j*2.39,rt*(1.34+R()),rt*(R()-.7),rt*.22,rt*.067,paint(bark,.73))
      }
    }
  }

  if(palm){
    const y=H*.798,x=tx(.8)
    if(!lod){
      for(let j=0;j<16;j++){
        const a=j*2.40
        q.limb(x,y-.23,0,a,.21+R()*.17,-.28-.45*R(),.11,.04,paint(0x937244,.8+.43*R()))
      }
    }
    for(let i=0;i<(lod?16:31);i++){
      const t=i/(lod?15:30),a=i*2.399
      const len=(3.47+R()*.82)*(1-t**4*.78)
      const rise=-2.672+5.33*t, bow=1.229-.65*t
      const dead=t<.16
      const shade=.91+R()*.23
      q.frond(CYCAD,x,y,0,a,len,rise,bow,.49+R()*.39,lod?.136:.268,lod?3:7,
        paint(dead?0x684938:base),paint(dead?0xa38b43:tip,shade*(.57+t*.61)),.18,R()*.23-.11)
      if(!lod)q.limb(x,y,0,a,len*.39,rise*.39+bow*.9,.066,.029,dead?0x7d673a:0x8c9446)
    }
    return q.result()
  }

  const tiers=pine?14:16,spray=pine?PINE:CEDAR
  const crown=rand(pine?11253:22271)
  const fanning=rand(15754)
  for(let i=0;i<tiers;i++){
    const t=i/tiers,y0=(pine?.257+.729*t:.218+.774*t)+.023*(crown()-.5)
    const x=tx(y0),z=tz(y0),y=y0*H
    const n=8
    for(let j=0;j<n;j++){
      const a=j*TAU/n+i*.738+(crown()-.5)*.436
      const len=(pine?4.324*(1-.778*t**2):5.13*(1-.862*t))*(.767+crown()*.448)
      const raise=len*((pine?.065+.273*t:-.382+.153*t)+.198*(crown()-.5))
      const arc=pine?-.119*len:.093*len
      const root=paint(base,.704+.438*t),edge=paint(tip,(.71+.63*crown())*(.737+.48*t))
      const half=len*(pine?.27:.298)+.197,bottom=y+len*.156*(crown()-.5)
      const tilt=(.337*(crown()-.5)+.033)*len
      q.frond(spray,x,bottom,z,a,len,raise,arc,half,lod?0:half*.455,lod?2:3,root,edge,len*.029,tilt,.25)
      if(!lod&&t<.82)q.limb(x,bottom,z,a,len*.67,raise*.64+arc,.078,.036,paint(bark,.72))
      // Twigs are layered in the vertical and horizontal planes, so moving
      // beneath a crown reveals its structure instead of flat crossed planes.
      const sub=lod?1:5
      for(let m=0;m<sub;m++){
        const side=m%2?-1:1
        const part=m===0?.624:.217+.119*m
        const u=len*part,yy=bottom+raise*part+arc*4*part*(1-part)
        const n2=m===0?a+(fanning()-.5)*.32:a+side*(.56+.515*fanning())
        const span=len*(m===0?.448:.269+.123*fanning())
        const lift=m===0?span*(pine?.703:.38):span*(fanning()*.7-.393)
        q.frond(spray,x+sin(a)*u,yy,z+cos(a)*u,n2,span,lift,-.119*span,half*.643,0,lod?1:2,
          blended(root,edge,.24),paint(edge,.794+fanning()*.357),.081,span*(fanning()-.5)*.87,.53)
      }
    }
  }
  for(let i=0;i<12;i++){
    const t=i/12
    q.frond(spray,tx(1),H*(.912+.068*t),0,i*2.399,
      (.797+.54*R())*(1-.83*t),(.87+.26*R())*(1-.33*t),-.119,.321,0,2,
      base,paint(tip,1.03+t*.32),.072,.083)
  }
  return q.result()
}

function ginkgo(lod){
  const q=new Plant(),branch=rand(11032),detail=rand(64189)
  const bark=0x785947,inner=0x26432a,outer=0x86a947
  q.trunk([[-.036,-1.13,.061,.814,.48],[0,.49,0,.461,.72],
    [.09,2.52,.083,.392,1],[-.265,4.2,-.01,.344,.97],[.021,6.34,-.236,.273,1],
    [.269,8.52,-.508,.197,.91],[.107,11.38,-.16,.037,.86]],lod===0?13:lod===1?7:4,BARK,bark,357)
  if(!lod)for(let i=0;i<9;i++){
    q.limb(0,.768+.36*detail(),0,i*2.39,1.103+detail(),-1.42,.276,.023,paint(bark,.814))
  }
  for(let i=0;i<13;i++){
    const t=i/13,a=i*2.399+.39*(branch()-.5),y=3.46+6.85*t
    const length=(2.88+1.328*branch())*(1-.706*t*t),rise=1.496+.786*branch()
    const midX=sin(a)*length*.593,midZ=cos(a)*length*.593
    const midY=y+rise*.387,dx=sin(a+.3)*length*.492,dz=cos(a+.3)*length*.492
    const x=midX+dx,z=midZ+dz,h=midY+rise*.614
    const shade=.591+.698*t+.146*branch()
    if(lod===2){
      q.frond(GINKGO,0,y+.61,0,a,length+1.827,rise+1.368,.519,2.03,0,1,
        inner,paint(outer,shade),.126,.238)
      q.frond(GINKGO,x*.66,h+.41,z*.66,a,3.073,-.566,0,1.935,0,1,
        inner,paint(outer,shade*.918),.121,1.172*(branch()-.5))
      continue
    }
    branch()
    q.limb(0,y,-.154,a,length*.593,rise*.387,.216-.095*t,.138,paint(bark,.914))
    q.limb(midX,midY,midZ,a+.3,length*.492,rise*.614,.138,.051,paint(bark,.93))
    for(let j=0;j<(lod?6:11);j++){
      const b=j*2.399+a+detail()*.267,light=.846+detail()*.334
      const len=(1.821+detail()*1.04)*(1-.291*t*t),bow=detail()*.234+.276
      const dy=j===0?1.19:(detail()-.484)*2.73
      const end=paint(outer,shade*light)
      q.frond(GINKGO,x,h,z,b,len,dy,bow,1.128+detail()*.483,lod?0:.39,
        lod?1:3,inner,end,.145,(detail()-.5)*1.47,.242)
      if(!lod&&j%3===0){
        const bx=x+sin(b)*len*.45,bz=z+cos(b)*len*.45
        q.limb(x,h,z,b,len*.512,.483*dy+bow,.073,.018,bark)
        q.frond(GINKGO,bx,h+bow+.45*dy,bz,b+.619,1.52,-.968,.239,.729,0,
          2,inner,paint(end,.893),.115,.489,.487)
      }
    }
    if(!lod&&i%3===0){
      q.frond(MOSS,midX,midY,midZ,a,.149,-1.413-detail()*1.56,0,.603,0,3,
        0x35402a,0x809143,.071,.152)
      for(let j=0;j<4;j++)q.frond(FERN,midX,midY,midZ,j*1.723,1.109,-.323,.537,.235,0,2,
        0x1e4028,0x739835,.063,.029)
    }
  }
  return q.result()
}

function shrub(kind,lod){
  const q=new Plant(), R=rand(481293),fern=kind==='fern',cycad=kind==='cycad'
  const big=cycad||kind==='bush'
  const base=cycad?0x112f24:fern?0x1e3928:0x173326
  const tip=cycad?0x93af41:fern?0xa5bc42:0x67963c
  const h=cycad?1.95:big?1.3:.88
  if(lod===2){
    for(let i=0;i<2;i++){
      q.card(cycad?CYCAD:fern?FERN:LEAF,0,-.12,0,i*PI*.5,h*1.72,h*1.24,paint(base),paint(tip),.073,0)
    }
    return q.result()
  }
  const n=lod?(big?10:7):(cycad?32:fern?16:19)
  const y=cycad?.406:big?.045:.018
  if(cycad)q.trunk([[0,-.24,0,.26,.56],[0,.27,0,.249,1],[0,.61,0,.19,.92]],lod?5:8,SCALE,0x794837,33)
  else q.trunk([[0,-.211,0,.081,.56],[0,y+.078,0,.056,.72]],5,BARK,0x464720,71)
  if(kind==='bush'&&!lod){
    for(let i=0;i<8;i++){
      q.blade(0,-.041,0,i*2.39,.029,.215+.124*sin(i),.318+.116*cos(i),0x293324,0x956531,3)
    }
  }
  for(let i=0;i<n;i++){
    const t=i/(n-1),a=i*2.399+R()*.314
    const len=h*(.812+.36*R())*(1-t*t*.829)
    const rise=(t*(cycad?.913:.864)-.066+(R()-.5)*.135)*h
    const width=h*(fern?.267:cycad?.201:t<.13?.111:.238)*(.748+R()*.444)
    const bow=h*(.438-.292*t)
    const root=paint(base,1.03),edge=paint(t<.079?0x796132:tip,(.62+.594*R())*(.78+.406*t))
    q.frond(fern?FERN:cycad?CYCAD:LEAF,0,y,0,a,len,rise,bow,width,
      lod?0:width*.511,lod?2:6,root,edge,h*(.037+R()*.04),width*(R()-.5)*.91)
  }
  return q.result()
}

function meadow(kind,lod){
  const q=new Plant(), R=rand(729)
  const reed=kind==='reed',oats=kind==='oats',flower=kind==='bloom'
  const k=reed?REED:oats?OATS:flower?BLOOM:GRASS
  const h=reed?1.53:oats?.872:flower?.758:.663
  const base=reed?0x233d21:0x314321,tip=reed?0xb9c65e:oats?0xffdb73:flower?0xfff9ec:0xc2cb56
  const count=lod===2?1:lod===1?3:2
  for(let j=0;j<count;j++){
    const a=PI*j/count
    q.card(k,(R()-.5)*.25,-.08,(R()-.5)*.25,a,reed?1.104:flower?.483:.874,
      h*(.94+R()*.29),paint(base,.693),paint(tip,.847+.31*R()),h*.139,(R()-.5)*.23,(R()-.5)*.24)
  }
  if(!lod&&!flower){
    const N=reed?17:oats?9:21
    for(let i=0;i<N;i++){
      const a=i*2.399,len=R()*.351,shade=.62+.566*R(),v=h*(.345+.587*R())
      q.blade(len*sin(a),-.076,len*cos(a),a,(.004+.005*R())*(reed?1.76:1),v,
        v*(.046+.48*R()),paint(base,.52),paint(tip,shade),3)
    }
  }
  return q.result()
}

function reedBank(lod){
  const q=new Plant(),R=rand(331745)
  const n=lod===0?13:lod===1?10:6
  for(let j=0;j<n;j++){
    const a=2.399*j,len=R()*.61
    q.card(REED,sin(a)*len,-.194,cos(a)*len,a,
      1.15+R()*.714,1.14+R()*.716,paint(0x263823),paint(0xa6b342,.79+R()*.296),
      .137,(R()-.5)*.274,(R()-.5)*.353)
  }
  if(lod===0)for(let j=0;j<39;j++){
    const a=2.399*j,len=R()*.926
    q.blade(sin(a)*len,-.193,cos(a)*len,a,.012+.007*R(),
      .649+.84*R(),.084+.37*R(),0x314622,0x9cad44,3)
  }
  return q.result()
}

function wildflower(lod){
  const q=new Plant(),R=rand(881)
  if(lod){
    for(let i=0;i<2;i++)q.card(BLOOM,0,-.04,0,i*PI*.5,.515,.723,paint(0x42552a),paint(0xffe6bc),.075)
    return q.result()
  }
  for(let i=0;i<8;i++){
    const a=i*TAU/8+.165*R()
    q.blade(0,-.052,0,a,.043,.245+.181*R(),.11+.133*R(),0x29432b,0x92ac45,3)
  }
  for(let i=0;i<4;i++){
    const a=i*2.399,x=sin(a)*.12,z=cos(a)*.12,h=.38+.268*R()
    for(let side=0;side<2;side++){
      const d=a+side*PI*.5
      for(let t=0;t<=1;t++)for(const r of [-1,1]){
        const v=q.v(x+sin(d)*r*.006,-.07+(h+.124)*t,z+cos(d)*r*.006,0,1,0,
          WHITE,.5,.5,paint(t===1?0x859633:0x253621),t*(h+.124)*.118,1)
        if(t===1&&r===1)q.quad(v-3,v-2,v,v-1)
      }
    }
    const sw=(h+.124)*.118
    for(let j=0;j<7;j++){
      const b=j*TAU/7,dx=sin(b),dz=cos(b)
      const tip=.056+.027*R(),y=h+.054
      const u=q.v(x,y-.008,z,0,1,0,WHITE,.5,.5,paint(0xab360b),sw,1)
      q.v(x+dx*.043-dz*.026,y+.017,z+dz*.043+dx*.026,dx,1,dz,WHITE,.5,.5,paint(0xfe661f),sw,1)
      q.v(x+dx*tip,y+.024,z+dz*tip,dx,1,dz,WHITE,.5,.5,paint(0xffdc57),sw,1)
      q.v(x+dx*.043+dz*.026,y+.017,z+dz*.043-dx*.026,dx,1,dz,WHITE,.5,.5,paint(0xff9440),sw,1)
      q.quad(u,u+1,u+2,u+3)
    }
  }
  return q.result()
}

function boulder(kind,lod){
  const q=new Plant(),g=new T.IcosahedronGeometry(1,kind==='pebble'?(lod?0:1):lod===0?5:lod===1?2:0)
  const p=g.attributes.position
  const moss=kind==='moss',shard=kind==='shard'
  const tint=moss?0x8a8772:shard?0x766964:0x9c8b7b
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getY(i),w=p.getZ(i)
    const ridge=noise(u*2.1+v*1.3+6.6,w*1.78-v*1.91)
    const rough=noise(u*4.29-v*6.4+5,w*7.7+v*.65)
    const s=1+ridge*(shard?.23:.153)+rough*.044
    const x=(u*s+v*.113)*1.12,z=w*s*.944
    let y=Math.min(v*s,.767-u*.153+w*.073+rough*.034)
    y=(y-.07)*(shard?1.82:moss?1.14:.82)
    const lichen=moss?smooth(.14,.41,y+ridge*.176+rough*.164):0
    const color=blended(tint,0x637332,lichen,(.58+smooth(-.36,.74,y)*.53)*(1+rough*.133+ridge*.078))
    const id=q.v(x,y,z,u,v,w,STONE,.5+.387*u,.49+.241*v+.193*w,color)
    if(i%3===2)q.idx.push(id-2,id-1,id)
  }
  const geo=q.result()
  geo.computeVertexNormals()
  const n=geo.attributes.normal,uv=geo.attributes.uv
  for(let i=0;i<n.count;i++){
    const m=i*3,a=n.getX(i),b=n.getY(i),d=n.getZ(i)
    const nx=Math.abs(a),ny=Math.abs(b),nz=Math.abs(d)
    const u=nx>nz?q.p[m+2]:q.p[m],v=ny>Math.max(nx,nz)?(nx>nz?q.p[m]:q.p[m+2]):q.p[m+1]*.77
    uv.setXY(i,.625+clamp(u*.085,-.119,.119),.375+clamp(v*.079,-.119,.119))
    let xx=a*.665+q.n[m]*.335,yy=b*.665+q.n[m+1]*.335,zz=d*.665+q.n[m+2]*.335
    const il=1/(hypot(xx,yy,zz)||1)
    n.setXYZ(i,xx*il,yy*il,zz*il)
  }
  g.dispose()
  return geo
}

export function buildModel(kind,lod){
  if(kind==='ginkgo')return ginkgo(lod)
  if(kind==='bank')return reedBank(lod)
  if(kind==='cedar'||kind==='pine'||kind==='palm')return tree(kind,lod)
  if(kind==='fern'||kind==='bush'||kind==='cycad')return shrub(kind,lod)
  if(kind==='moss'||kind==='stone'||kind==='shard'||kind==='pebble')return boulder(kind,lod)
  if(kind==='gold')return wildflower(lod)
  return meadow(kind,lod)
}
