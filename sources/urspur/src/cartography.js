import {height,biome,camps,paths} from './terrain.js'
import {clamp,rand,noise,smooth,TAU} from './math.js'

// All chart coordinates are in metres, with survey north pointing towards -Z.
// The plate is engraved once. Only the navigator, tracks and bearings move.
const INK='#142524', PAPER='#f9ebce', GOLD='#ffc854', AQUA='#79ede7'
const surface=(n)=>{
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=n
  return canvas
}
const font=(size,weight=600,condensed=true)=>weight+' '+size+'px "'+(condensed?'Barlow Condensed':'Barlow')+'",sans-serif'

function line(c,a,b,x,y){
  c.beginPath(); c.moveTo(a,b); c.lineTo(x,y); c.stroke()
}
function disk(c,x,y,r,fill,stroke,width=1){
  c.beginPath();c.arc(x,y,r,0,TAU)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function letters(c,text,x,y,spacing){
  let dx=x-(c.measureText(text).width+spacing*(text.length-1))*.5
  c.textAlign='left'
  for(const s of text){
    c.fillText(s,dx,y)
    dx+=c.measureText(s).width+spacing
  }
}

// Relief from the same three vertices that support a footprint in the game.
// Cut each surface triangle at sea level, then at 2.5 m vertical intervals.
function cuts(courses,x,y,step,a,b,c){
  const lo=Math.min(a,b,c), hi=Math.max(a,b,c)
  for(let n=Math.ceil(lo/2.5);n<hi/2.5;n++){
    const h=n*2.5, cut=(a<=h)!==(b<=h), cut2=(a<=h)!==(c<=h)
    const p=courses[n===0?0:n%4===0?1:2]
    if(cut)p.moveTo(x+step*(h-a)/(b-a),y)
    else if(cut2)p.moveTo(x,y+step*(h-a)/(c-a))
    else continue
    if(cut&&cut2)p.lineTo(x,y+step*(h-a)/(c-a))
    else {
      const t=(h-b)/(c-b)
      p.lineTo(x+step*(1-t),y+step*t)
    }
  }
}

function relief(){
  const raster=surface(1000), c=raster.getContext('2d')
  const im=c.createImageData(1000,1000), data=im.data
  const lines=[new Path2D(),new Path2D(),new Path2D()]
  const stride=1009, z=new Float32Array(stride*stride)
  const r=rand(5521)
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++)z[j*stride+i]=height(i-504,j-504)
  for(let v=0;v<1000;v++)for(let u=0;u<1000;u++){
    const idx=(v+4)*stride+u+4
    const a=z[idx], b=z[idx+2], d=z[idx+2*stride]
    if(!(v&1)&&!(u&1)){
      cuts(lines,u,v,2,a,b,d)
      cuts(lines,u+2,v+2,-2,z[idx+stride*2+2],d,b)
    }
    const x=u-500, y=v-500, pp=(v*1000+u)*4
    const grain=(r()-.5)*8+(r()-.5)*6+noise(x*.051,y*.05)*2
    let red,green,blue
    if(a<=0){
      const shoal=1/(1-a*1.6)
      const glint=noise(x*.067,y*.73)*3+noise(.02*x,.08*y)*4
      red=14+shoal*24+glint
      green=52+shoal*58+glint
      blue=73+shoal*43+glint
    }else{
      const dx=(b-z[idx-2]+.4*(z[idx+4]-z[idx-4]))*.139
      const dy=(d-z[idx-2*stride]+.4*(z[idx+4*stride]-z[idx-4*stride]))*.139
      const shade=((dx+dy)*.64+.46)/Math.sqrt(1+dx*dx+dy*dy)
      const s=(shade-.445)*105
      const slope=Math.min(1,dx*dx+dy*dy)
      const ridge=smooth(14,48,a), stone=smooth(42,72,a+slope*28)
      const sand=1-smooth(.25,3,a)
      const glade=noise(.021*x,.018*y)*9+noise(.084*x,.075*y)*4
      const grove=biome(x,y)==='forest'?-.9:.1
      red=59+ridge*64+stone*15+23*sand+glade+grove*14+s*1.06
      green=89+ridge*12+stone*26+16*sand+glade+grove*7+s
      blue=72+ridge*5+stone*29+11*sand+glade*.55+grove*4+s*.83
    }
    data[pp]=red+grain; data[pp+1]=green+grain; data[pp+2]=blue+grain; data[pp+3]=255
  }
  c.putImageData(im,0,0)
  return {raster,lines}
}

function engrave(){
  // Synthetic plate marks, with tree symbols restricted to wooded terrain.
  const random=rand(971), woods=new Path2D(), stone=new Path2D(), reeds=new Path2D(), waves=new Path2D()
  for(let i=0;i<14000;i++){
    const x=random()*1000-500,y=random()*1000-500,h=height(x,y), patch=noise(.026*x,.022*y)
    if(h<-.35&&random()<.16){
      waves.moveTo(x-3,y)
      waves.bezierCurveTo(x-2,y-1,x-1,y-1,x,y)
      waves.bezierCurveTo(x+1,y+1,x+2,y+1,x+3,y)
    }else if(h>.8&&h<27){
      const district=biome(x,y)
      if(district==='swamp'){
        if(h>4||patch<.43)continue
        reeds.moveTo(x-3,y);reeds.lineTo(x+3,y)
        reeds.moveTo(x-1,y);reeds.lineTo(x-2.5,y-3.5)
        reeds.moveTo(x+1,y);reeds.lineTo(x+2.5,y-3)
        reeds.moveTo(x,y);reeds.lineTo(x-.3,y-5)
      }else if(patch>(district==='forest'?.17:.6)){
        const rad=1.6+random()*1.1
        woods.moveTo(x,y);woods.lineTo(x,y-rad*3.1)
        for(let k=1;k<=2;k++){
          woods.moveTo(x-rad*k*.55,y-rad*(3-k)+1.2)
          woods.lineTo(x,y-rad*(3-k)-.8)
          woods.lineTo(x+rad*k*.55,y-rad*(3-k)+1.2)
        }
      }
    }else if(h>28&&random()<.32&&patch>.5){
      stone.moveTo(x-3,y);stone.lineTo(x-1,y-2.8)
      stone.lineTo(x+.5,y-1);stone.lineTo(x+1.5,y-2.3);stone.lineTo(x+3.5,y+.2)
    }
  }
  return {woods,stone,reeds,waves}
}

function printPlate(){
  const {raster,lines}=relief()
  const {woods,stone,reeds,waves}=engrave()
  const grid=new Path2D(), crosses=new Path2D(), route=new Path2D(), grain=new Path2D()
  for(let i=-400;i<=400;i+=100){
    grid.moveTo(i,-500);grid.lineTo(i,500)
    grid.moveTo(-500,i);grid.lineTo(500,i)
    for(let j=-400;j<=400;j+=100){
      crosses.moveTo(i-2.6,j);crosses.lineTo(i+2.6,j)
      crosses.moveTo(i,j-2.6);crosses.lineTo(i,j+2.6)
    }
  }
  for(const road of paths){
    for(let i=0;i<road.length;i++){
      const {x,z}=road[i]
      if(i)route.lineTo(x,z)
      else route.moveTo(x,z)
    }
  }
  const rng=rand(1372)
  for(let i=0;i<14000;i++){
    const x=rng()*1000-500,y=rng()*1000-500
    grain.moveTo(x,y);grain.lineTo(x+(rng()-.5)*.8,y+.3+rng()*1.5)
  }
  // Contours and paths stay vector sharp when enlarged. At every zoom level
  // only the visible viewport is printed, and can be reused for all moving pins.
  return (c,X,Y,s)=>{
    c.save()
    c.translate(X(-500),Y(-500))
    c.scale(s,s)
    c.drawImage(raster,0,0,1000,1000)
    c.lineCap=c.lineJoin='round'
    const pen=clamp(s**-.4,.46,1.42)
    function stroke(path,w,color){
      c.lineWidth=w*pen;c.strokeStyle=color;c.stroke(path)
    }
    stroke(lines[2],.59,'#091e1d61')
    stroke(lines[1],1.03,'#10231e93')
    stroke(lines[0],2.3,'#0a292d66')
    stroke(lines[0],.94,'#b8e3cfdb')
    c.translate(500,500)
    stroke(waves,.85,'#e7eacc39')
    stroke(woods,.85,'#092f2b88')
    stroke(reeds,.85,'#092f2b88')
    stroke(stone,.85,'#291c1880')
    stroke(grid,.64,'#e7eed942')
    stroke(crosses,1,'#d9e8d566')
    stroke(route,4.8,'#1f251da0')
    stroke(route,2.9,'#a38c64da')
    c.setLineDash([6*pen,4*pen])
    stroke(route,1.85,'#ffeeae')
    c.setLineDash([])
    const edge=c.createRadialGradient(0,0,285,0,0,706)
    edge.addColorStop(0,'rgba(8,21,23,0)');edge.addColorStop(1,'rgba(8,21,23,.44)')
    c.fillStyle=edge;c.fillRect(-500,-500,1000,1000)
    stroke(grain,.55,'#faf0c925')
    c.restore()
  }
}

function regionalNames(c,n,scale,X,Y,zoom){
  const k=clamp(n/710,.69,1.3)*zoom**.18
  c.save()
  c.textBaseline='middle'
  if(n*zoom>=670){
    // Survey heights are sampled rather than painted into a static texture.
    const marks=[[-431,280],[-66,-319],[370,-238],[60,202],[-333,18],[225,329]]
    if(n*zoom>=1120)marks.push([165,-70],[-189,430],[-114,73],[244,-135],[435,12],[387,-365])
    c.font=font(10.3*k,600,false)
    c.textAlign='left'
    c.lineJoin='round'
    c.fillStyle=c.strokeStyle='#e3e3c9b8'
    c.lineWidth=k
    for(const [x,z] of marks){
      const a=X(x),b=Y(z)
      if(a<10||a+43*k>n||b<15||b>n-15)continue
      c.beginPath()
      c.moveTo(a-4*k,b+3*k);c.lineTo(a,b-4*k);c.lineTo(a+4*k,b+3*k);c.closePath()
      c.stroke()
      c.fillText(height(x,z).toFixed(1).replace('.',','),a+7*k,b)
    }
  }
  c.shadowColor='#081813';c.shadowBlur=4;c.shadowOffsetY=1
  const name=(worldX,worldY,text,turn=0,size=17,water=false)=>{
    c.save()
    const x=X(worldX),y=Y(worldY)
    c.translate(x,y);c.rotate(turn)
    c.font=font(size*k,600,true)
    c.fillStyle=water?'#c3eeedeb':'#f3e7c4e0'
    const sp=Math.min(k*3.1,scale*4)
    const radius=(c.measureText(text).width+sp*(text.length-1))*.5
    if(x>=radius*.8&&x<=n-radius*.8&&y>=10&&y<=n-10)letters(c,text,0,0,sp)
    c.restore()
  }
  name(-275,-365,'NEBELSUMPF',-.08,17)
  name(-114,-123,'BERNSTEINSEE',-.18,15,true)
  name(n<360&&zoom<1.5?185:234,-377,'ROTER GRAT',.09,18)
  name(-254,338,'FARNHAIN',-.16,19)
  name(56,358,'BREITTAL',.13,18)
  if(n*zoom>650){
    name(203,-102,'Basalthang',-.25,13)
    name(-337,67,'Farnhöhen',.10,13)
    name(337,392,'Quellsee',-.17,12,true)
  }
  if(n*zoom>1030){
    name(-251,156,'Waldsee',-.13,12,true)
    name(250,46,'Moorauge',-.88,12,true)
    name(-112,-309,'Nordufer',-.31,12)
    name(-415,-160,'Bucht',.1,12,true)
    name(77,89,'Kieselbach',.49,12,true)
    name(406,219,'Steilufer',-1.08,13)
  }
  c.restore()
}

function border(c,n,s,X,Y,k){
  c.save()
  c.strokeStyle='#eee6c789';c.lineWidth=.85*k
  c.strokeRect(.5,.5,n-1,n-1)
  c.font=font(11*k,600,false);c.textAlign='center';c.textBaseline='middle'
  c.fillStyle='#ffefd6b0'
  for(let i=1;i<40;i++){
    const p=i*25-500, x=X(p), y=Y(p)
    const len=(i%4===0?7:i%2===0?4:2)*k
    line(c,x,0,x,len); line(c,x,n,x,n-len)
    line(c,0,y,len,y); line(c,n,y,n-len,y)
    if(i%4!==2||n<430)continue
    if(x>19*k&&x<n-78*k)c.fillText(String.fromCharCode(65+(i-2)/4),x,12*k)
    if(y>19*k&&y<n-49*k)c.fillText((i+2)/4,11*k,y)
  }
  const metres=s*100>n*.40?25:s*100>n*.20?50:100
  const w=s*metres, ox=k*20, oy=n-21*k
  c.fillStyle='#0a1a1b66';c.fillRect(0,oy-21*k,ox+w+18*k,n)
  c.lineWidth=k;c.strokeStyle=PAPER;c.strokeRect(ox,oy,w,4*k)
  c.fillStyle=PAPER;c.fillRect(ox,oy,w*.5,4*k)
  c.font=font(12*k,600,false);c.textAlign='left'
  c.fillText('0',ox-1,oy-10*k)
  c.textAlign='right';c.fillText(metres+' m',ox+w+2,oy-10*k)
  c.restore()
}

function north(c,n,k){
  c.save()
  c.translate(n-k*40,52*k);c.scale(k,k)
  disk(c,0,0,27,'#10231f60','#fef3da61',1)
  disk(c,0,0,19,null,'#fef3daaa',.8)
  for(let i=0;i<32;i++){
    c.rotate(TAU/32)
    if(i%8===7)continue
    c.strokeStyle='#f6eddaca'; c.lineWidth=i%4===3?1.2:.68
    line(c,0,19,0,i%4===3?23.5:21)
  }
  for(let i=0;i<4;i++){
    const length=[26,19,23,19][i]
    c.beginPath();c.moveTo(-4,-4);c.lineTo(0,-length);c.lineTo(4,-4);c.lineTo(0,0);c.closePath()
    c.fillStyle=i?PAPER:GOLD;c.fill()
    c.lineWidth=1;c.strokeStyle=i?PAPER:GOLD;c.stroke()
    c.beginPath();c.moveTo(0,0);c.lineTo(0,-length);c.lineTo(4,-4);c.closePath()
    c.fillStyle=INK;c.fill()
    c.rotate(Math.PI*.5)
  }
  disk(c,0,0,2.4,INK,PAPER,.9)
  c.font=font(16,800);c.textAlign='center';c.textBaseline='middle';c.fillStyle=PAPER;c.fillText('N',0,-35)
  c.restore()
}
function cardinal(c,n,k,wind){
  c.save();c.translate(n-k*40,n-k*46);c.scale(k,k)
  disk(c,0,0,20,'#1027249c','#ffefcc99',1)
  c.fillStyle=PAPER;c.font=font(11.5,700);c.textBaseline='middle'
  letters(c,'WIND',0,30,1)
  c.rotate(Math.atan2(wind.x,-wind.z))
  c.strokeStyle=PAPER;c.lineWidth=1.8;c.lineJoin=c.lineCap='round'
  c.beginPath();c.moveTo(-6,-4);c.lineTo(0,-12);c.lineTo(6,-4);c.stroke()
  line(c,0,-12,0,12)
  line(c,-4,4,0,8);line(c,0,8,4,4)
  line(c,-4,9,0,13);line(c,0,13,4,9)
  c.restore()
}

const markerColors={stasis:AQUA,trace:'#ffdd97',danger:'#fa8e6e',bear:'#ffb2b4',sight:'#dce4c3'}
function token(c,type,x,y,k,active=true,hover=false){
  c.save();c.translate(x,y);c.scale(k,k)
  const color=type==='camp'?(active?GOLD:PAPER):type==='waypoint'?GOLD:markerColors[type]||PAPER
  const fill=type==='camp'&&active
  c.lineJoin=c.lineCap='round'
  if(hover)disk(c,0,0,19,'#fffada22',PAPER,.9)
  if(type==='waypoint'){
    c.rotate(Math.PI/4);c.fillStyle=INK;c.strokeStyle=GOLD
    c.lineWidth=2.5;c.fillRect(-6,-6,12,12);c.strokeRect(-6,-6,12,12)
    disk(c,0,0,2.6,GOLD)
  }else{
    disk(c,0,0,type==='camp'?13:10,fill?GOLD:'#102222ec',fill?INK:color,1.4)
    c.fillStyle=c.strokeStyle=fill?INK:color
    c.lineWidth=1.7
    if(type==='camp'){
      line(c,-6.9,5,1.4,-7);line(c,6.9,5,-1.4,-7)
      c.beginPath();c.moveTo(0,-4);c.lineTo(-5.4,5.6);c.lineTo(5.4,5.6);c.closePath();c.fill()
      c.fillStyle=fill?GOLD:INK
      c.beginPath();c.moveTo(0,.1);c.lineTo(-2.2,5.7);c.lineTo(2.2,5.7);c.fill()
    }else if(type==='stasis'){
      disk(c,0,0,5,null,color,1.2);disk(c,0,0,2,color)
    }else if(type==='danger'){
      line(c,0,-5,0,1.2);disk(c,0,4.2,1.3,color)
    }else if(type==='bear'){
      disk(c,-4,-3.3,2.3,color);disk(c,4,-3.3,2.3,color)
      disk(c,0,1.15,5.1,color);disk(c,0,2.6,1.5,INK)
    }else if(type==='trace'){
      c.lineWidth=1.9;line(c,0,5,0,-6);line(c,0,1,-4,-3);line(c,0,1,4,-3)
      disk(c,0,1.3,2.5,color)
    }else{
      c.beginPath();c.moveTo(-6,0)
      c.quadraticCurveTo(0,-8,6,0);c.quadraticCurveTo(0,8,-6,0);c.stroke()
      disk(c,0,0,1.6,color)
    }
  }
  c.restore()
}
function arrow(c,x,y,k,yaw,hint){
  c.save()
  c.translate(x,y); c.scale(k,k);c.rotate(yaw)
  const depth=hint?20:70, view=c.createRadialGradient(0,0,0,0,0,depth)
  view.addColorStop(0,'rgba(255,213,94,.6)');view.addColorStop(1,'rgba(255,223,99,0)')
  c.fillStyle=view;c.beginPath();c.moveTo(0,0);c.arc(0,0,depth,-2.16,-.98);c.fill()
  disk(c,0,0,13,'#192b28bf','#fdf7d4be',.87)
  c.beginPath();c.moveTo(0,-10.8);c.lineTo(7.5,7.8);c.lineTo(0,4.6);c.lineTo(-7.5,7.8);c.closePath()
  c.lineJoin='round';c.lineWidth=2;c.strokeStyle=INK;c.stroke()
  c.fillStyle=GOLD;c.fill()
  c.restore()
}

function label(c,n,k,t,text,blocked){
  c.font=font(14.5*k,600)
  const w=Math.min(n*.42,c.measureText(text).width)+12*k, h=20*k
  const r=t.r+4*k
  const candidates=[[r,-.5*h],[-r-w,-.5*h],[-.5*w,r],[-.5*w,-r-h]]
  const box=candidates.map(([x,y])=>({x:t.x+x,y:t.y+y,w,h})).find(a=>
    a.x>3&&a.y>3&&a.x+a.w<n-3&&a.y+a.h<n-3&&
    blocked.every(b=>a.x>b.x+b.w+2||a.x+a.w+2<b.x||a.y>b.y+b.h+2||a.y+a.h+2<b.y))
  if(!box)return
  t.box=box
  blocked.push(box)
  c.fillStyle='#11221fca';c.fillRect(box.x,box.y,w,h)
  c.fillStyle=t.type==='camp'&&t.active||t.type==='waypoint'?GOLD:markerColors[t.type]||PAPER
  c.textAlign='center';c.textBaseline='middle'
  c.fillText(text,box.x+.5*w,box.y+.51*h,w-9*k)
}

export function createMap(canvas,{onWaypoint,onCamp}={}){
  const c=canvas.getContext('2d',{alpha:false})
  const pointers=new Map(), cleanup=[]
  const originalTouch=canvas.style.touchAction, originalCursor=canvas.style.cursor
  canvas.style.touchAction='none';canvas.style.cursor='crosshair'
  let n=0,s=1,k=1,zoom=1,fx=0,fy=0,dpr=1
  let plate,underlay,printed='',state=null,hot=null,tokens=[],hover,dragging=false,dead=false
  const X=x=>n/2+(x-fx)*s, Y=z=>n/2+(z-fy)*s
  const toWorld=({x,y})=>({x:(x-n/2)/s+fx,z:(y-n/2)/s+fy})
  const local=e=>{
    const b=canvas.getBoundingClientRect()
    return {x:(e.clientX-b.left)*n/b.width,y:(e.clientY-b.top)*n/b.height}
  }
  const visible=(x,y,r)=>x>=-r&&x<=n+r&&y>=-r&&y<=n+r
  const between=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  function pick(p){
    let best=Infinity, t
    for(const a of tokens){
      const b=a.box
      if(b&&(a.type==='camp'||a.type==='waypoint')&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)return a
      const d=between(a,p)
      if(d<best&&d<Math.max(a.r+6,15)){best=d;t=a}
    }
    return t
  }

  function draw(data){
    if(dead||!data?.player)return
    state=data
    n=Math.min(canvas.clientWidth,canvas.clientHeight)
    if(!n)return
    dpr=clamp(window.devicePixelRatio||1,1,2)
    const px=Math.round(dpr*n)
    dpr=px/n
    if(canvas.width!==px||canvas.height!==px){
      canvas.width=canvas.height=px
      printed=''
    }
    k=clamp(n/670,.74,1.22)
    s=n*zoom/1000
    // Keep the hillshade and labels static while icons move.
    const key=[n,px,zoom,fx,fy,document.fonts?.status].join('|')
    if(printed!==key){
      plate??=printPlate()
      if(!underlay||underlay.width!==px)underlay=surface(px)
      const b=underlay.getContext('2d',{alpha:false})
      b.setTransform(dpr,0,0,dpr,0,0)
      plate(b,X,Y,s)
      regionalNames(b,n,s,X,Y,zoom)
      border(b,n,s,X,Y,k);north(b,n,k)
      printed=key
    }
    c.setTransform(1,0,0,1,0,0);c.drawImage(underlay,0,0)
    c.setTransform(dpr,0,0,dpr,0,0)
    const {player,wind,waypoint,markers=[],unlocked=[]}=data
    const pxl=X(player.x), pyl=Y(player.z)
    const pin=14*k
    // Clip distant pins along their bearing rather than into a false corner.
    const edgePin=(x,y,ox=n*.5,oy=n*.5)=>{
      const dx=x-ox,dy=y-oy
      const t=Math.min(1,dx===0?1:((dx>0?n-pin:pin)-ox)/dx,dy===0?1:((dy>0?n-pin:pin)-oy)/dy)
      return [ox+dx*t,oy+dy*t]
    }
    const [ax,ay]=edgePin(pxl,pyl)
    const off=!visible(pxl,pyl,0)
    const lock=[{x:ax-pin,y:ay-pin,w:pin*2,h:pin*2},{x:n-76*k,y:0,w:76*k,h:84*k},
      {x:n-76*k,y:n-76*k,w:76*k,h:76*k},{x:0,y:n-42*k,w:n*.20+36*k,h:42*k}]
    tokens=[]
    const placed=[{x:ax,y:ay,r:pin},{x:n-40*k,y:52*k,r:28*k},{x:n-40*k,y:n-46*k,r:22*k}]
    const index=t=>{
      // Fan out co-located pins rather than painting one over the next.
      // Leader lines end at the true location even at the overview scale.
      const x=t.x,y=t.y,pad=t.r+2*k
      t.x=clamp(x,pad,n-pad)
      t.y=clamp(y,pad,n-pad)
      const free=(u,v)=>u>=pad&&v>=pad&&u<=n-pad&&v<=n-pad&&
        !(u<n*.20+36*k&&v>n-42*k)&&
        placed.every(a=>(a.x-u)**2+(a.y-v)**2>=(t.r+a.r+k*2)**2)
      if(!free(t.x,t.y)){
        const bearing=Math.atan2(y-ay,x-ax)
        spread:for(let r=5*k;r<=95*k;r+=5*k){
          for(let i=0;i<24;i++){
            const a=bearing+TAU*i/24*(i%2?1:-1)
            const u=x+r*Math.cos(a),v=y+r*Math.sin(a)
            if(free(u,v)){t.x=u;t.y=v;break spread}
          }
        }
      }
      if(Math.hypot(t.x-x,t.y-y)>t.r){
        const fill=markerColors[t.type]||PAPER
        c.strokeStyle=INK;c.lineWidth=2.2*k;line(c,t.x,t.y,x,y)
        c.strokeStyle=fill;c.lineWidth=1.1*k;line(c,t.x,t.y,x,y)
        disk(c,x,y,1.9*k,fill,INK,k)
      }
      tokens.push(t)
      placed.push(t)
      lock.push({x:t.x-t.r,y:t.y-t.r,w:t.r*2,h:t.r*2})
    }
    if(waypoint){
      const x=X(waypoint.x), y=Y(waypoint.z)
      const distance=Math.round(Math.hypot(player.x-waypoint.x,player.z-waypoint.z))
      c.strokeStyle=GOLD;c.lineWidth=1.6*k;c.setLineDash([6*k,5*k])
      line(c,pxl,pyl,x,y);c.setLineDash([])
      const [tx,ty]=off?edgePin(x,y):edgePin(x,y,ax,ay)
      index({x:tx,y:ty,type:'waypoint',r:10*k,label:distance+' m'})
    }
    camps.forEach((camp,i)=>{
      const x=X(camp.x),y=Y(camp.z)
      if(!visible(x,y,0))return
      index({x,y,type:'camp',r:13*k,label:camp.name,camp:i,active:unlocked.includes(i)})
    })
    for(const m of markers){
      const x=X(m.x),y=Y(m.z)
      if(!visible(x,y,0))continue
      index({x,y,type:m.type,r:10*k,label:m.label,target:{x:m.x,z:m.z}})
    }
    hot=hover&&pick(hover)
    if(wind)cardinal(c,n,k,wind)
    for(const t of tokens)token(c,t.type,t.x,t.y,k,t.active,t===hot)
    arrow(c,ax,ay,k,off?Math.atan2(pxl-ax,ay-pyl):player.yaw,off)
    if(hot?.label)label(c,n,k,hot,hot.label,lock)
    for(const t of tokens){
      if(t===hot||!t.label)continue
      if(t.type==='waypoint'||n>=430||n*zoom>=600)label(c,n,k,t,t.label,lock)
    }
  }

  function transform(from,to,factor=1){
    const fixed=toWorld(from)
    zoom=clamp(zoom*factor,1,5)
    s=n*zoom/1000
    const max=500-500/zoom
    fx=clamp(fixed.x-(to.x-n/2)/s,-max,max)
    fy=clamp(fixed.z-(to.y-n/2)/s,-max,max)
    draw(state)
  }
  const center=([a,b])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
  const handle=(type,fn,opt)=>{
    canvas.addEventListener(type,fn,opt)
    cleanup.push(()=>canvas.removeEventListener(type,fn,opt))
  }
  // Selecting a tent may scroll its controls under the finger. Suppress
  // the synthetic click that would otherwise use the new layout.
  handle('touchstart',e=>e.preventDefault(),{passive:false})
  handle('pointerdown',e=>{
    if(!n||e.button!==0)return
    e.preventDefault()
    const pos=local(e)
    canvas.setPointerCapture?.(e.pointerId)
    pointers.set(e.pointerId,{...pos,start:pos})
    if(pointers.size>1)dragging=true
  })
  handle('pointermove',e=>{
    if(!n)return
    const p=local(e), a=pointers.get(e.pointerId)
    if(!a){
      hover=p
      const t=pick(p)
      canvas.style.cursor=t?.type==='camp'||t?.type==='waypoint'?'pointer':zoom>1?'grab':'crosshair'
      if(t!==hot)draw(state)
      return
    }
    const start=dragging?a:a.start
    if(between(p,a.start)>5)dragging=true
    const before=[...pointers.values()]
    pointers.set(e.pointerId,{...p,start:a.start})
    if(!dragging)return
    hover=null;canvas.style.cursor='grabbing'
    if(pointers.size>1){
      const after=[...pointers.values()]
      const ratio=between(...after)/Math.max(1,between(...before))
      transform(center(before),center(after),ratio)
    }else transform(start,p)
  })
  handle('pointerup',e=>{
    if(!pointers.has(e.pointerId))return
    const p=local(e), a=pointers.get(e.pointerId), t=pick(p)
    pointers.delete(e.pointerId)
    const tap=!dragging&&between(p,a.start)<=5&&visible(p.x,p.y,0)
    if(!pointers.size){
      dragging=false
      canvas.style.cursor=zoom>1?'grab':'crosshair'
    }
    if(!tap)return
    const w=state.waypoint
    const near=w&&Math.hypot(X(w.x)-p.x,Y(w.z)-p.y)<8
    if(t?.type==='camp')onCamp?.(t.camp)
    else if(t?.type==='waypoint'||near)onWaypoint?.(null)
    else onWaypoint?.(t?.target||toWorld(p))
  })
  const cancel=e=>{
    pointers.delete(e.pointerId)
    if(!pointers.size)dragging=false
  }
  handle('pointercancel',cancel);handle('lostpointercapture',cancel)
  handle('pointerleave',()=>{hover=null;if(hot)draw(state)})
  handle('contextmenu',e=>{e.preventDefault();onWaypoint?.(null)})
  handle('wheel',e=>{
    if(!n||!state)return
    e.preventDefault()
    const p=local(e)
    transform(p,p,Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?n:1),-240,240)*.002))
  },{passive:false})
  return {
    draw,
    reset(){
      fx=fy=0;zoom=1;hover=null;pointers.clear();dragging=false
      canvas.style.cursor='crosshair';draw(state)
    },
    dispose(){
      dead=true;cleanup.forEach(fn=>fn())
      pointers.clear();canvas.style.touchAction=originalTouch;canvas.style.cursor=originalCursor
      plate=underlay=state=null
    }
  }
}
