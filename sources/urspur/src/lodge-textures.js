import * as T from 'three'
import {TAU,rand,noise} from './math.js'

// Four quarters of a single atlas serve the high windows, timbers, banners
// and local stone. The podium has its own compass rose at floor resolution.
const gold='#d3a760',brass='#a67b45',cream='#f7d696',ink='#192725'
const canvas=(n=1024)=>{
  const c=document.createElement('canvas')
  c.width=c.height=n
  return c.getContext('2d')
}
function texture(ctx){
  const t=new T.CanvasTexture(ctx.canvas)
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}
function line(c,x,y,u,v,col,w=1){
  c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}
function ring(c,r,w,color){
  c.beginPath();c.arc(0,0,r,0,TAU);c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
function stamp(c,s,color){
  c.save();c.scale(s,s);c.fillStyle=color;c.beginPath()
  c.moveTo(0,.847)
  c.bezierCurveTo(-.455,.832,-.263,.313,-.668,-.074)
  c.quadraticCurveTo(-.819,-.197,-.865,-.563)
  c.quadraticCurveTo(-.546,-.487,-.344,-.212)
  c.quadraticCurveTo(-.141,-.03,-.17,-.431)
  c.quadraticCurveTo(-.14,-.793,0,-1)
  c.quadraticCurveTo(.14,-.793,.17,-.431)
  c.quadraticCurveTo(.141,-.03,.344,-.212)
  c.quadraticCurveTo(.546,-.487,.865,-.563)
  c.quadraticCurveTo(.819,-.197,.668,-.074)
  c.bezierCurveTo(.263,.313,.455,.832,0,.847)
  c.fill();c.restore()
}
function patina(c,rng,amount=16){
  const w=c.canvas.width,img=c.getImageData(0,0,w,w),raw=img.data
  for(let n=0;n<raw.length;n+=4){
    const t=(rng()+rng()-1)*amount
    raw[n]+=t;raw[n+1]+=t;raw[n+2]+=t
  }
  c.putImageData(img,0,0)
}
export function podiumSurface(){
  const c=canvas(),rng=rand(408)
  const im=c.createImageData(1024,1024),pixels=im.data
  // Dark slate with long mineral veins. A pool of light falls across the
  // surface and a soft occlusion patch anchors the exhibit's centre.
  for(let y=0;y<1024;y++)for(let x=0;x<1024;x++){
    const u=x-512,v=y-512,n=(y*1024+x)*4
    const d=Math.sqrt(u*u+v*v)/512
    const warp=noise(x*.028,y*.026),v2=warp*7+v*.78
    const stone=noise(x*.013,v2*.014)+.39*noise(.061*x,v2*.065)
    const stria=Math.sin(warp+v*.146-.035*u+stone*2.7)
    const e=.6*stone+.32*noise(.19*x,.26*y)
    const stain=1-.49*d*d-.47*Math.exp(-u*u/18327-v*v/101471)
    const k=stain*(1+.097*e+.038*stria+.15*(rng()+rng()-1))
    pixels[n]=77*k;pixels[n+1]=87*k;pixels[n+2]=80*k;pixels[n+3]=255
  }
  c.putImageData(im,0,0)
  c.translate(512,512)
  for(const [r,w,tint] of [[506,13,'#192529'],[490,1.8,gold],[456,56,'#243635'],[485,3,brass],[428,2,gold],[417,1,brass],[328,1,'#cfb37a76'],[325,1,'#cfb37a4d'],[262,1,'#cfb37a36'],[144,1,'#cfb37a30']])ring(c,r,w,tint)
  for(let j=0;j<120;j++){
    c.save();c.rotate(j*TAU/120)
    const big=j%10===0,mid=j%5===0
    line(c,0,-482,0,mid?-448:-471,mid?cream:brass,mid?2.3:1.55)
    if(big){
      line(c,0,-413,0,-333,'#977449ad',1.22)
      c.fillStyle=j%30?brass:cream
      c.beginPath();c.moveTo(0,-413);c.lineTo(9,-378);c.lineTo(0,-384);c.lineTo(-9,-378);c.fill()
      line(c,-1,-496,1,-496,cream,3)
      line(c,0,-428,0,-416,ink,3)
    }
    c.restore()
  }
  for(let j=0;j<12;j++){
    c.save();c.rotate(j*TAU/12);c.translate(0,-453);c.rotate(Math.PI)
    c.fillStyle='#243635';c.fillRect(-28,-20,56,37)
    if(j%3===0)stamp(c,18,gold)
    else{
      c.fillStyle=gold;c.textAlign='center';c.textBaseline='middle'
      c.font='600 19px "Barlow Condensed",sans-serif'
      c.fillText(String(j*30).padStart(3,'0')+'°',0,1)
    }
    c.restore()
  }
  for(let j=0;j<6;j++){
    c.save();c.rotate((j+.16)*TAU/6);c.translate(0,-291)
    stamp(c,17,'#b3986473');c.restore()
  }
  for(let j=0;j<1300;j++){
    const x=(rng()-.5)*1024,y=(rng()-.5)*1024
    line(c,x,y,x+rng()*26,y-rng()*17,rng()<.5?'#23181017':'#d0b59217',.9)
  }
  return texture(c)
}

export function lodgeAtlas(){
  const c=canvas(),rng=rand(2027)
  const rect=(x,y,w,h,t)=>{c.fillStyle=t;c.fillRect(x,y,w,h)}
  const gradient=(x,y,w,h,colors)=>{
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    rect(x,y,w,h,g)
  }
  // Blue hour outside the lodge. The layers loop around the whole rotunda.
  gradient(0,0,1024,485,['#1d3345','#426478','#90a3a0','#525e64'])
  for(let j=0;j<230;j++){
    const x=rng()*1024,y=rng()*163
    rect(x,y,1+rng(),1,'#f1e9d870')
  }
  for(let j=0;j<4;j++){
    const top=x=>172+54*j+63*Math.sin(x*TAU/512+j*1.72)+24*Math.cos(x*TAU/128+j*.816)
      +12*Math.sin(x*TAU/64+j)+8*Math.cos(x*TAU/16+j*.834)+6*noise(x*.136,j)
    c.fillStyle=['#48606c','#3e5257','#293f42','#1b2c2d'][j]
    c.beginPath();c.moveTo(0,485)
    for(let x=0;x<=1024;x++)c.lineTo(x,top(x))
    c.lineTo(1024,485);c.fill()
    if(j>1)for(let k=0;k<244;k++){
      const x=rng()*1024,y=top(x)+rng()*28,h=13+rng()*(j===3?72:31)
      c.beginPath()
      for(let m=0;m<8;m++){
        const w=h*(.02+.016*m),v=y-h+.128*h*m
        c.moveTo(x,v);c.lineTo(x-w,v+.206*h);c.lineTo(x+w,v+.206*h)
      }
      c.fill()
    }
    gradient(0,0,1024,485,['#6d8f8a00','#6d8f8a00','#70958e33','#73949362'])
  }
  gradient(0,0,1024,485,['#0d191b77','#12272b17','#19313422','#1420235e'])
  for(let j=0;j<20;j++){
    const x=rng()*1017,y=rng()*109+235,r=139+rng()*411
    const g=c.createRadialGradient(x,8*y,0,x,8*y,r)
    g.addColorStop(0,'#a5c5b726');g.addColorStop(1,'#62858000')
    c.save();c.scale(1,.125)
    rect(x-r,8*y-r,2*r,2*r,g)
    c.restore()
  }
  // Hand-planed planks.
  rect(0,485,1024,540,'#463429')
  for(let i=0;i<8;i++){
    const y=490+i*65
    rect(0,y,512,63,['#946641','#835537','#8e5e3a','#835d42'][i%4])
    for(let j=0;j<350;j++){
      const x=rng()*480,f=y+rng()*62
      line(c,x,f,Math.min(511,x+rng()*173),f+rng()*3-1.5,j%3?'#220e091d':'#edc78d24',.3+rng()*1.7)
    }
    for(let j=0;j<16;j++){
      c.beginPath();c.ellipse(70+(i*171)%360,y+41,2.4+j*3,1+j*.73,0,0,TAU)
      c.strokeStyle='#210d0a31';c.lineWidth=.9;c.stroke()
    }
    line(c,0,y+1,512,y+1,'#dfba8e83',1)
  }
  // Rough-cut blocks.
  rect(514,490,253,530,'#262727')
  for(let j=0;j<14;j++){
    let x=514
    while(x<764){
      let w=Math.min(764-x,36+Math.floor(rng()*74)),y=492+j*37
      const t=64+Math.floor(rng()*48)
      rect(x,y,w-2,34,'rgb('+t+','+(t-3)+','+(t-9)+')')
      line(c,x+2,y+2,x+w-2,y+2,'#d7c8ad77',1.8)
      for(let b=0;b<18;b++)line(c,x+rng()*w,y+rng()*33,x+rng()*w,y+rng()*33,'#17131317',.75)
      x+=w
    }
  }
  // Embroidered expedition banners.
  c.save();c.translate(895,712)
  gradient(-122,-218,244,506,['#202f2b','#42645a','#213b39','#192921'])
  for(let j=0;j<244;j++)rect(-122+j,-218,1,504,'rgba(0,0,0,'+(.105+.104*Math.cos(j*.169))+')')
  for(let j of [-1,1]){
    line(c,103*j,-218,103*j,281,brass,4)
    line(c,98*j,-218,98*j,281,gold,1.3)
    line(c,115*j,-218,115*j,281,gold,1.4)
  }
  ring(c,77,2.2,gold);ring(c,70,1.2,gold)
  stamp(c,55,cream)
  for(let j of [-1,1]){
    line(c,0,105*j,0,86*j,gold,3)
    line(c,-12,94*j,12,94*j,gold,1)
  }
  c.textAlign='center';c.textBaseline='middle'
  c.font='800 44px "Barlow Condensed",Arial,sans-serif';c.fillStyle=gold
  c.fillText('URSPUR',0,146,165)
  c.restore()
  patina(c,rng,14)
  rect(992,497,32,28,'#ffffff')
  return texture(c)
}
