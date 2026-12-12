import * as T from "three"
import {rand, clamp, mix, noise, TAU} from "./math.js"

// All vegetation shares this cutout atlas. Drawn just once at startup, in local
// plant coordinates (the root is at 0,0 and the tip at 0,1).
export const FERN=0, CYCAD=1, CEDAR=2, PINE=3, LEAF=4, GRASS=5, REED=6,
  OATS=7, BARK=8, SCALE=9, STONE=10, BLOOM=11, GINKGO=12, MOSS=13, BOUGH=14, WHITE=15

export function makeAtlas(quality=2){
  const R=rand(3042022), W=quality===2?768:512
  const cv=document.createElement('canvas')
  cv.width=cv.height=W*4
  const c=cv.getContext('2d')
  c.save()
  const tile=k=>{
    c.restore();c.save()
    c.setTransform(W,0,0,-W,(k%4+.5)*W,((k>>2)+1)*W)
    c.beginPath();c.rect(-.5,0,1,1);c.clip();c.lineCap='round'
  }
  const grey=v=>{const s=clamp(v|0,0,255);return 'rgb('+s+','+s+','+s+')'}
  function line(x,y,u,v,size,color){
    c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  function blade(x,y,u,v,thick,curl,color,vein=0){
    const l=Math.hypot(u-x,v-y)||1,nx=(v-y)/l,ny=(x-u)/l
    const a=mix(x,u,.55)+nx*curl,b=mix(y,v,.55)+ny*curl
    c.fillStyle=color;c.beginPath();c.moveTo(x,y)
    c.quadraticCurveTo(a+nx*thick,b+ny*thick,u,v)
    c.quadraticCurveTo(a-nx*thick,b-ny*thick,x,y);c.fill()
    if(vein){
      c.strokeStyle='rgba(255,244,185,.36)';c.lineWidth=vein
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(a,b,u,v);c.stroke()
    }
  }

  for(const k of [FERN,CYCAD]){
    tile(k)
    const fern=k===FERN,N=fern?17:31
    blade(0,0,0,1,.025,.005,'#dfd1a0',.005)
    line(0,0,0,.4,.017,'#e1cf9e')
    for(let i=0;i<N;i++){
      const t=i/N,y=.109+t*.822
      for(const s of [-1,1]){
        const len=(fern?.46:.425)*(1-Math.pow(t,1.8))*(.77+.2*Math.sin(.28+t*3.2))*(.94+.08*R())
        const dy=Math.min(1-y,.07+len*(.13+.28*t+.08*R()))
        const a=y+.022*R()
        if(fern){
          const n=6+Math.floor(len*29)
          line(0,a,len*s,a+dy,.005,'#e5e0b7')
          for(let j=0;j<n;j++){
            const t2=j/n,z=t2*len*s,b=a+dy*t2
            const wid=(.021+.009*R())*(1-t2*t2*.93)
            for(const sign of [-1,1]){
              const nx=z+s*len*(.11+R()*.05), ny=b+sign*wid+.014
              blade(z,b,nx,ny,wid*.57,.003*s,grey(154+R()*97))
            }
          }
        } else {
          const curl=s*(.041-.037*t+.047*R()),a2=Math.min(.99,a+dy+.042*R())
          blade(0,a,s*len,a2,(.031+.018*R())*(1-.54*t),curl,grey(102+R()*142),.0025)
          if(R()<.25)blade(0,a+.006,s*len*.95,a2-.028,.009,curl,grey(143+R()*109))
        }
      }
    }
    blade(0,.84,.025,1,.045,-.012,'#e6e9a1')
  }

  // Branchlets are sparse near the stem. Several layers of individual
  // sprays overlap in 3D without turning the whole crown into a solid mass.
  for(const k of [CEDAR,PINE]){
    tile(k)
    const cedar=k===CEDAR,N=cedar?13:10
    blade(0,0,0,1,.021,.003,'#a8805e')
    line(0,.01,0,.2,.018,'#87674e')
    for(let i=0;i<N;i++){
      const t=i/N
      for(const s of [-1,1]){
        const a=.092+t*.765+.051*R()
        const u=s*(.334+.107*R())*(.767+.223*Math.sin(t*5.4+.373))*(1-.69*t*t)
        const v=Math.min(.969,a+.157*(1-t)+.131*R())
        line(0,a,u,v,.006,'#977861')
        const count=cedar?10:7
        for(let j=count-1;j>=0;j--){
          if(R()<.071)continue
          const q=j/count
          const x=q*u, y=mix(a,v,q)
          for(const d of [-1,1]){
            const w=Math.min((.053+.091*R())*(1-q*.664),y*.9,.988-y)
            const x1=clamp(x+s*(w*.61+.042*R()),-.495,.495), y1=y+d*w
            const val=111+69*q+43*R()
            blade(x,y,x1,y1,w*(cedar?.18:.34),.006*s*d,grey(val*.76))
            for(let m=0;m<13;m++){
              const b=m/13,jx=mix(x,x1,b),jy=mix(y,y1,b)
              const L=(.018+R()*.052)*(1-b*.56),b2=m%2?-1:1
              blade(jx,jy,clamp(jx+s*L*(1+b2*.6),-.49,.49),clamp(jy+d*L*(.84-b2*.63),.008,.995),
                (cedar?.004:.01)*(1-b*.47),.003*b2,grey(val+R()*67))
            }
          }
        }
      }
    }
    for(let j=0;j<20;j++){
      const a=.795+.009*j
      blade(0,a,(R()-.5)*.19*(1-j/20),Math.min(.997,a+.107),.009,0,grey(199+55*R()))
    }
  }

  tile(LEAF)
  for(const s of [-1,1]){
    c.fillStyle=grey(s===1?173:218)
    c.beginPath();c.moveTo(0,.043);c.bezierCurveTo(s*.44,.13,s*.38,.61,0,1);c.fill()
    for(let j=0;j<31;j++){
      const t=j/31
      const x=s*(.063+.21*Math.sin(.53+t*2.7))*(1-.14*t)
      blade(0,.1+t*.79,x,.173+t*.731,.023*R()+.005,.041*s,j%2?'#ffffff4d':'#3e471b4f')
    }
    for(let j=0;j<273;j++){
      const t=R(),x=s*.271*Math.sin(.38+t*2.49)*R()
      c.fillStyle=j%2?'#faf89183':'#3a382552'
      c.beginPath();c.arc(x,.15+.7*t,.001+.008*R(),0,TAU);c.fill()
    }
  }
  blade(0,0,0,1,.014,.001,'#eee7c1')

  for(const k of [GRASS,REED,OATS,BLOOM]){
    tile(k)
    const n=k===BLOOM?6:[57,34,8][k-GRASS]
    for(let i=0;i<n;i++){
      const tx=(R()-.5), bx=tx*.64+R()*.12-.06
      const base=clamp(bx,-.4,.4), y=R()*.115
      const x=clamp(tx,-.49,.49), top=(.48+.515*R()-.256*Math.abs(x)*2)*(k===REED?.95:1)
      const curl=(R()-.59)*.153
      const width=(k===REED?.017:.012)*(.65+.9*R())
      if(k===GRASS||k===REED){
        blade(base,y,x,top,width,curl,grey(107+R()*148),.0014)
        if(k===REED && i%4===0){
          line(base,.062,x,top+.021,.005,'#d7c88e')
          line(x,top,x+(x-base)*.12,top+.113,.019,'#735346')
          line(x+.006,top,x+.006+(x-base)*.12,top+.113,.004,'#d29660')
        }
      } else {
        const h=Math.min(top,.785)
        line(base,y,x,h,.005,grey(156+R()*90))
        blade(mix(base,x,.32),h*.36,x+(R()-.5)*.31,h*.8,.016,.01,grey(191+R()*64))
        if(k===OATS){
          line(x,h,x+(x-base)*.18,h+.154,.003,'#e3ce8d')
          for(let j=0;j<28;j++){
            const sx=x+(x-base)*.006*j,sy=h+.005*j
            const dx=(j%2?1:-1)*(.017+.028*R())*(1-j/37)
            blade(sx,sy,sx+dx,sy+.037,.006,.003,grey(193+62*R()))
            line(sx,sy,sx+dx*1.35,sy+.069,.0016,'#ffe9b2')

          }
        }else{
          for(let j=0;j<7;j++){
            const a=j*TAU/7
            blade(x,h,clamp(x+.047*Math.sin(a),-.497,.497),h+.041*Math.cos(a),.026,.007,'#fcfbd4')
          }
          c.fillStyle='#ffae3c';c.beginPath();c.arc(x,h,.013,0,TAU);c.fill()
        }
      }
    }
  }

  // Textured trunk strips, seen up close at walking height.
  tile(BARK)
  c.fillStyle='#b9a79c';c.fillRect(-.5,0,1,1)
  for(let j=0;j<42;j++){
    const x=j/41-.5
    for(let i=0;i<5;i++){
      const y=R()*1.41-.42,l=.13+R()*.38,w=.013+R()*.029
      const xx=x+.011*(R()-.5),u=xx+.013*(R()-.5)
      const bend=(R()-.5)*.028
      blade(xx,y,u,y+l,w,bend,grey(78+R()*124))
      blade(xx,y,u,y+l,w*.42,bend,grey(44+R()*99))
      blade(xx+w*.53,y,u+w*.47,y+l,w*.26,bend,grey(160+R()*90))
    }
  }
  for(let j=0;j<610;j++){
    const x=R()-.5,y=R()
    blade(x,y,x+.011*R()-.005,y+.018+.08*R(),.006,.004,grey(95+R()*147))
  }
  tile(SCALE)
  c.fillStyle='#887264';c.fillRect(-.5,0,1,1)
  for(let i=0;i<11;i++)for(let j=0;j<9;j++){
    const x=(j+i%2*.5)/8-.55,y=i/10
    c.fillStyle=grey(100+R()*94)
    c.beginPath();c.moveTo(x,y-.04);c.lineTo(x+.079,y+.019)
    c.lineTo(x+.06,y+.1);c.lineTo(x-.038,y+.096);c.lineTo(x-.073,y+.01);c.fill()
    line(x,y-.04,x+.079,y+.019,.012,grey(152+R()*93))
    line(x,y-.04,x-.073,y+.01,.009,grey(76+R()*72))
  }
  tile(STONE)
  const im=c.createImageData(W,W),p=im.data
  for(let j=0,i=0;j<W;j++)for(let q=0;q<W;q++,i+=4){
    const x=q/W,y=j/W,st=noise(x*6+39,y*6+321),fine=noise(x*52,y*55)
    const fault=noise(x*11+st*.25,y*26+fine*.17)
    const n=193+24*st+15*fine+21*fault+29*(R()-.5)+9*noise(x*153,y*153)
      -Math.max(0,1-Math.abs(fault)*16)*29
    p[i]=p[i+1]=p[i+2]=n;p[i+3]=255
  }
  c.putImageData(im,W*2,W*2)

  // Fan-leaf sprays, with paired lobes and a few bright veins.
  tile(GINKGO)
  function fan(x,y,angle,r,shade){
    c.save();c.translate(x,y);c.rotate(angle)
    c.fillStyle=grey(shade);c.beginPath();c.moveTo(0,0)
    for(let i=0;i<18;i++){
      const a=i/17*2.15-1.075, w=r*((i===8||i===9)?.713:.96+.098*R())
      c.lineTo(Math.sin(a)*w,Math.cos(a)*w)
    }
    c.fill()
    for(let i=1;i<8;i++){
      const a=i/8*2.15-1.075
      line(0,0,Math.sin(a)*r*.918,Math.cos(a)*r*.918,.0014,'#ffffe652')
    }
    c.restore()
  }
  blade(0,-.045,.014,.96,.024,-.016,'#865c42')
  for(let i=0;i<13;i++){
    const t=i/13
    for(const s of [-1,1]){
      const root=.081+t*.743+.035*R()
      const x=s*(.306+.071*R())*(.878+.126*Math.sin(t*5.36))*(1-.768*t*t)
      const y=Math.min(.91,root+.063+.109*R())
      line(0,root,x,y,.007,'#b48655')
      for(let j=0;j<7;j++){
        const d=(j+.17)/7,bx=x*d,by=mix(root,y,d)
        const reach=.043+.062*R(),dir=j%2?1:-1
        const nx=bx+s*reach*.716,ny=by+dir*reach
        line(bx,by,nx,ny,.0033,'#d7c371')
        const theta=Math.atan2(nx-bx,ny-by)
        for(let l=-1;l<=1;l++)fan(nx,ny,-theta+l*.99,(.035+.034*R())*(1-t*.37),112+R()*142)
      }
    }
  }
  tile(MOSS)
  for(let p=0;p<17;p++){
    let x=(R()-.5)*.81,y=.024*R()
    const n=7+Math.floor(R()*20)
    const w=R()*.012+.007
    for(let i=0;i<n;i++){
      const xx=x+.043*(R()-.5),yy=y+.034
      line(x,y,xx,yy,w*(1-.69*i/n),grey(119+R()*85))
      for(let j=0;j<3;j++){
        const sign=R()>.5?1:-1
        blade(x,y,xx+(.014+.057*R())*sign,yy+.087*R(),.012,.013*sign,grey(114+141*R()))
      }
      x=xx;y=yy
    }
  }
  tile(BOUGH)
  // Large interleaved boughs retain a silhouette when individual needles
  // are narrower than a pixel.
  blade(0,-.052,.008,1.02,.051,.003,'#b99f84')
  for(let j=0;j<32;j++){
    const t=j/32,y=.043+t*.828
    for(const sign of [-1,1]){
      const x=sign*(.35+.119*R())*(1-.69*t*t),v=Math.min(.947,y+.14*R())
      line(0,y,x,v,.012,grey(124+R()*97))
      for(let i=0;i<22;i++){
        const u=(i+.28)/22,px=x*u,py=mix(y,v,u),tint=136+74*u+41*R()
        const len=(.029+.083*R())*(1-.71*u*u)
        for(const s of [-1,1])blade(px,py,px+sign*len*.79,py+len*s,.026,.008*s,grey(tint))
      }
    }
  }
  tile(WHITE)
  c.fillStyle='white';c.fillRect(-.5,0,1,1)
  c.restore()
  // Transparent gutters prevent neighbouring atlas tiles from bleeding into
  // very small mipmaps on the distant tree line.
  c.setTransform(1,0,0,1,0,0)
  for(let k=0;k<15;k++){
    if(k===BARK||k===SCALE||k===STONE)continue
    const x=(k%4)*W,y=(k>>2)*W,r=k===BOUGH?W*.026:W*.007
    c.clearRect(x,y,r,W);c.clearRect(x+W-r,y,r,W)
    c.clearRect(x,y,W,r);c.clearRect(x,y+W-r,W,r)
  }
  const tex=new T.CanvasTexture(cv)
  tex.anisotropy=2
  tex.name="Urspur · Blattwerk"
  return tex
}
