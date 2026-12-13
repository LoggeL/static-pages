import {rng,clamp} from './math.js'

// All factory lettering, stencils, trees and ground cover share one cutout atlas.
export function makeAtlas(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=2048
  const g=canvas.getContext('2d')
  const r=rng(752)
  function poly(points,color){
    g.fillStyle=color;g.beginPath();g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.closePath();g.fill()
  }
  function text(msg,x,y,width,height,font,color){
    g.save()
    g.font=font
    g.fillStyle=color
    g.textBaseline='alphabetic'
    g.textAlign='center'
    const size=g.measureText(msg)
    g.translate(x,y)
    g.scale(width/size.width,height/size.actualBoundingBoxAscent)
    g.fillText(msg,0,0)
    g.restore()
  }
  const yellow='#ffb81b',white='#eeeada',dark='#192125'
  const bold='900 260px Condensed'
  text('01',512,844,961,736,bold,white)
  g.fillStyle=yellow;g.fillRect(79,910,848,32)
  text('WERK',512,1323,819,179,bold,white)
  text('N O R D',512,1466,801,103,bold,yellow)
  g.fillStyle=yellow;g.fillRect(22,1558,980,203)
  text('KEIN ZUTRITT',512,1724,863,123,bold,dark)
  text('03',1280,1953,476,370,bold,white)
  poly([[1792,1552],[2036,2009],[1548,2009]],dark)
  poly([[1792,1610],[1997,1980],[1587,1980]],yellow)
  poly([[1734,1748],[1860,1748],[1808,1825],[1864,1825],[1753,1961],[1776,1865],[1726,1865]],dark)
  // Worn enamel at several scales.
  for(let i=0;i<4700;i++){
    const x=r()*1013,y=r()*1790,s=r()**5*6+.51
    g.clearRect(x,y,s*1.6,s)
  }
  for(const [x,y,alpha] of [[4,1897,.8],[262,1932,.6],[452,1937,.87],[689,1890,.5]]){
    g.globalAlpha=alpha
    let a=x,b=y
    for(let i=0;i<45;i++){
      const c=a+1+r()*7,d=b+(r()-.5)*18
      g.strokeStyle='#1f1810';g.lineWidth=r()*3+.4
      g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()
      a=c;b=d
    }
  }
  g.globalAlpha=1
  function branch(x,y,len,angle,depth,w,shade){
    if(depth<0)return
    const px=x+Math.sin(angle)*len,py=y-Math.cos(angle)*len
    const k=shade*(.69+r()*.58)
    const col=depth>2?'#39372c':'rgb('+Math.floor(k*.74)+' '+Math.floor(k)+' '+Math.floor(k*.72)+')'
    g.strokeStyle=col
    g.lineWidth=w
    g.beginPath();g.moveTo(x,y);g.lineTo(px,py);g.stroke()
    if(depth<1){
      for(let j=0;j<4;j++){
        g.fillStyle=col
        g.beginPath()
        g.ellipse(px+len*(r()-.5),py+len*(r()-.5),1+r()*2,1.3+r()*6,angle+r()-.5,0,Math.PI*2)
        g.fill()
      }
    }else{
      branch(px,py,len*.59,angle+(r()-.5),depth-1,w*.62,shade)
      for(const s of [-1,1]){
        branch(x+(px-x)*.67,y+(py-y)*.67,len*(.33+r()*.28),angle+s*(.41+r()*.78),depth-1,w*.59,shade)
      }
    }
  }
  g.save()
  g.beginPath();g.rect(1034,6,490,1008);g.clip()
  poly([[1264,1011],[1293,1011],[1282,38]],'#3a332a')
  for(let i=0;i<138;i++){
    const t=r(),y=t*840+48
    const angle=(i%2?-1:1)*(.92+r()*.91)
    const len=(t*.76+.24)*(.42+r()*.66)*141
    branch(1280,y,len,angle,4,len*.071,37+r()*59)
  }
  g.restore()
  g.save()
  g.beginPath();g.rect(1543,6,495,1008);g.clip()
  for(let i=0;i<29;i++)branch(1792+(r()-.5)*106,1012,(.34+r()*.66)*335,(r()-.5)*1.12,6,9,47+r()*63)
  g.restore()
  for(let i=0;i<620;i++){
    const x=1170+r()*716,y=1524,h=r()**2*377+35,a=(r()-.5)*1.85
    const dx=Math.sin(a)*h*.6
    poly([[x-4,y],[x+5,y],[x+dx*.42,y-h*.78],[x+dx,y-h],[x+dx*.34-2,y-h*.74]],r()<.61?'#877f45':'#b8a76a')
  }
  return canvas
}
