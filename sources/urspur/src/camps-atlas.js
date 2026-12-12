import * as T from 'three'
import {camps,height,paths} from './terrain.js'
import {rand,TAU} from './math.js'

// All five trail signs, the map board and fabric share one small atlas.
export const print={
  white:[16,16,0,0], sign:i=>[8,48+i*93,496,85], num:i=>[522,48+93*i,184,85],
  canvas:[736,24,268,266], glass:[736,302,268,121], plate:[736,437,268,60],
  mark:[8,524,228,228], flag:[253,524,240,136], warning:[253,672,240,32], panel:[253,716,240,79],
  wood:[8,812,486,193], map:[524,524,486,486]
}
export function campAtlas(){
  const cn=document.createElement('canvas'),s=1024
  cn.width=cn.height=s
  const p=cn.getContext('2d'),rng=rand(17025)
  function rect(x,y,w,h,c){p.fillStyle=c;p.fillRect(x,y,w,h)}
  function line(x,y,a,b,w,c){
    p.beginPath();p.strokeStyle=c;p.lineWidth=w
    p.moveTo(x,y);p.lineTo(a,b);p.stroke()
  }
  function text(str,x,y,sz,c,max=456,weight=900){
    p.fillStyle=c;p.font=weight+' '+sz+'px "Barlow Condensed","Arial Narrow",Arial,sans-serif'
    p.textAlign='center';p.textBaseline='middle'
    p.fillText(str,x,y,max)
  }
  function dot(x,y,r,c){p.fillStyle=c;p.beginPath();p.arc(x,y,r,0,TAU);p.fill()}
  function footprint(x,y,r,ink){
    p.save();p.translate(x,y);p.scale(r,r)
    p.fillStyle=ink
    p.beginPath()
    p.moveTo(0,.82)
    p.bezierCurveTo(-.37,.82,-.24,.3,-.67,-.05)
    p.quadraticCurveTo(-.83,-.25,-.85,-.54)
    p.quadraticCurveTo(-.67,-.51,-.24,-.17)
    p.quadraticCurveTo(-.15,-.15,-.17,-.37)
    p.quadraticCurveTo(-.18,-.8,0,-1)
    p.quadraticCurveTo(.18,-.8,.17,-.37)
    p.quadraticCurveTo(.15,-.15,.24,-.17)
    p.quadraticCurveTo(.67,-.51,.85,-.54)
    p.quadraticCurveTo(.83,-.25,.67,-.05)
    p.bezierCurveTo(.24,.3,.37,.82,0,.82)
    p.fill();p.restore()
  }
  const ivory='#fff4d8',gold='#ffbb43',dark='#202e2e'
  rect(0,0,s,s,'white')
  camps.forEach(({name},i)=>{
    const y=48+93*i
    rect(5,y-3,502,91,dark)
    rect(8,y,496,5,gold)
    rect(9,y+7,81,76,gold)
    text('0'+(i+1),49,y+49,55,dark,68)
    text(name.toUpperCase(),298,y+48,55,ivory,378)
    rect(518,y-3,192,91,'#2c3d3c')
    rect(523,y+2,182,5,gold)
    text('0'+(i+1),613,y+48,76,ivory,160)
  })
  // Tightly woven sailcloth, tinted separately by each panel's vertex colour.
  rect(732,20,276,274,'#fbfcfa')
  for(let i=0;i<270;i+=2){
    rect(735+i,20,1,274,'#1c250f0f')
    rect(731,23+i,277,1,'#2a321920')
  }
  for(let i=0;i<620;i++)rect(735+268*rng(),24+266*rng(),rng()*9,1+rng()*1.8,'#1724120a')
  for(let i=2;i<266;i+=6)for(let j of [3,262])rect(736+i,24+j,4,1,'#523d2d60')
  rect(732,298,276,130,'#233236')
  for(let i=0;i<3;i++){
    rect(743+88*i,308,77,107,'#56706d')
    for(let j=0;j<20;j++)rect(744+88*i,310+5*j,75,1,'#203c3f88')
    line(746+88*i,411,810+88*i,309,6,'#a8c0ab44')
    line(753+88*i,411,819+88*i,309,2,'#a8c0ab66')
  }
  rect(732,434,276,66,dark)
  footprint(765,469,22,gold)
  text('URSPUR',892,470,40,ivory,188)
  rect(4,520,236,236,'#263b38')
  dot(122,638,101,ivory);dot(122,638,95,'#263b38')
  footprint(122,636,80,ivory)
  rect(249,520,248,144,gold)
  rect(252,525,12,136,dark)
  footprint(376,594,64,dark)
  p.save();p.beginPath();p.rect(249,669,248,38);p.clip()
  rect(249,669,248,38,'#f1ac35')
  for(let x=220;x<531;x+=32)line(x,705,x+24,671,14,dark)
  p.restore()
  rect(249,712,248,88,'#202e31')
  for(let i=0;i<15;i++)for(let j=0;j<4;j++)rect(254+16*i,717+19*j,14,17,j%2?'#456277':'#405667')
  line(251,755,493,755,1,'#abb8c0')
  rect(4,808,494,201,'#fff4df')
  for(let i=0;i<1450;i++){
    const x=6+483*rng(),y=810+192*rng()
    line(x,y,Math.min(x+rng()*202,496),y+rng()*3-1.5,.4+rng()*3,'#472d1518')
  }
  for(let i=0;i<8;i++){
    const x=35+416*rng(),y=833+150*rng()
    for(let j=2;j<28;j+=3){
      p.beginPath();p.ellipse(x,y,j*1.5,j*.52,0,0,TAU);p.strokeStyle='#5e382518';p.lineWidth=1.6;p.stroke()
    }
  }
  // Print the terrain and actual footpaths on the trailhead map. The red
  // location pin is a separate 3D part placed for each camp.
  const [mx,my,mw,mh]=print.map
  rect(mx-4,my-4,mw+8,mh+8,'#ecdbaa')
  const n=118,step=mw/n,samples=new Float32Array((n+1)*(n+1))
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)samples[j*(n+1)+i]=height(i*1000/n-500,j*1000/n-500)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*(n+1)+i,y=samples[k],dx=samples[k+1]-y,dz=samples[k+n+1]-y
    const c=y<0?'#518a92':y>34?'#c19862':y>18?'#a6a062':y>10?'#bcb67e':'#d7c58d'
    const x=mx+i*step,z=my+j*step,shade=dx+dz
    rect(x,z,step+.35,step+.35,c)
    if(y>=0&&Math.abs(shade)>.41)rect(x,z,step+.35,step+.35,shade<0?'#46280430':'#fff4bf3b')
  }
  for(let i=0;i<=10;i++){
    line(mx+i*mw/10,my,mx+i*mw/10,my+mh,.85,'#2e251350')
    line(mx,my+i*mh/10,mx+mw,my+i*mh/10,.85,'#2e251350')
  }
  for(const path of paths){
    p.beginPath()
    for(const {x,z} of path)p.lineTo(mx+mw*(x/1000+.5),my+mh*(z/1000+.5))
    p.lineWidth=5;p.strokeStyle='#724621';p.stroke()
    p.lineWidth=2.1;p.strokeStyle='#f8cb72';p.stroke()
  }
  text('N',mx+mw-31,my+24,22,dark)
  line(mx+mw-31,my+39,mx+mw-31,my+72,3,dark)
  line(mx+mw-31,my+39,mx+mw-41,my+54,3,dark)
  line(mx+mw-31,my+39,mx+mw-21,my+54,3,dark)
  for(let j=0;j<4;j++)rect(mx+21+j*24,my+mh-25,24,7,j%2?ivory:dark)
  text('200 m',mx+71,my+mh-41,19,dark)
  camps.forEach(({x,z},i)=>{
    const xx=mx+mw*(x/1000+.5),yy=my+mh*(z/1000+.5)
    dot(xx,yy,13,dark);text(''+(i+1),xx,yy+1,19,ivory)
  })
  rect(537,536,128,40,dark);text('NEBELTAL',601,558,23,ivory,112)
  for(let j=0;j<14500;j++)rect(1+rng()*1021,40+rng()*973,1.3+rng()*1.8,1.5,'#301d1114')
  const tx=new T.CanvasTexture(cn)
  tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4
  return tx
}
