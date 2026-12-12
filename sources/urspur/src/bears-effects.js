import * as T from 'three'
import {PI,TAU,clamp,smooth,col,v3} from './math.js'

// All the comic puffs, individual sparkles and star trails are billboards
// in a single dynamic buffer. The buffer is dormant between appearances.
const star=[1,.47,1,.47,1,.47,1,.47,1,.47]
const gleam=[1,.25,1,.25,1,.25,1,.25]
const puff=[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
const cloud=[1,.97,.81,.97,1,.89,1,.89,.76,.98,1,.9,.98,.89,.8,.99,1,.93,.8,1,.88,.94]
const starburst=Array.from({length:26},(_,i)=>i%2?.54:1+i%3*.13)
const hues=[0xffe457,0xff4968,0x64ffe0,0xffac2f,0xfffdd8,0xed82eb].map(c=>col(c))
const white=col(0xfffdef),honey=col(0xffb226),plum=col(0x9d2955),silver=col(0xe4eeff)
const MAX=5600
export class BearEffects{
  constructor(scene,camera,rng){
    this.rng=rng
    this.fx=[]
    this.camera=camera
    const g=new T.BufferGeometry()
    this.p=new Float32Array(MAX*3)
    this.c=new Float32Array(MAX*4)
    this.i=new Uint16Array(MAX*3)
    g.setAttribute('position',new T.BufferAttribute(this.p,3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color',new T.BufferAttribute(this.c,4).setUsage(T.DynamicDrawUsage))
    g.setIndex(new T.BufferAttribute(this.i,1).setUsage(T.DynamicDrawUsage))
    this.mesh=new T.Mesh(g,new T.MeshBasicMaterial({
      vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
      toneMapped:false,forceSinglePass:true
    }))
    this.mesh.name='Sternenwirbel'
    this.mesh.frustumCulled=this.mesh.visible=false
    this.mesh.renderOrder=3
    this.right=v3(1,0,0)
    this.up=v3(0,1,0)
    scene.add(this.mesh)
  }
  clear(){this.fx.length=0;this.mesh.visible=false}
  stamp(outline,x,y,z,r,ratio,rotation,c,opacity){
    if(opacity<=.005||r<=0||this.num+outline.length+1>MAX)return
    const first=this.num++, p=this.p,colors=this.c,idx=this.i
    const len=outline.length,right=this.right,up=this.up
    p[first*3]=x;p[first*3+1]=y;p[first*3+2]=z
    colors[first*4]=c.r
    colors[first*4+1]=c.g
    colors[first*4+2]=c.b
    colors[first*4+3]=opacity
    for(let i=0;i<len;i++){
      const n=this.num++, a=TAU*i/len+rotation+PI/2
      const u=r*outline[i]*Math.cos(a),v=r*outline[i]*Math.sin(a)*ratio
      p[n*3]=x+right.x*u+up.x*v
      p[n*3+1]=y+right.y*u+up.y*v
      p[n*3+2]=z+right.z*u+up.z*v
      colors[n*4]=c.r;colors[n*4+1]=c.g;colors[n*4+2]=c.b
      colors[n*4+3]=opacity
      idx[this.tris++]=first;idx[this.tris++]=n;idx[this.tris++]=(i+1===len?first+1:n+1)
    }
  }
  puff(x,y,z,r=.22,count=4){
    const rng=this.rng
    for(let k=0;k<count;k++){
      const a=TAU*k/count+.14*rng(),speed=r*(1.9+rng()*2.2)
      const dx=Math.cos(a)*speed,dz=Math.sin(a)*speed,dy=r*(2.5+rng()*2)
      this.fx.push({shape:cloud,x,y,z,dx,dy,dz,r:r*(.54+.63*rng()),a,spin:rng()-.5,
        c:rng()<.5?white:silver,age:0,life:.36+rng()*.46})
    }
  }
  sparkle(x,y,z,r=.26,count=11){
    const rng=this.rng
    for(let k=0;k<count;k++){
      const a=TAU*(k+rng()*.6)/count,tilt=(rng()-.5)*PI,speed=r*(7+rng()*9)
      const dx=Math.cos(a)*speed*Math.cos(tilt),dz=Math.sin(a)*speed*Math.cos(tilt)
      const dy=Math.sin(tilt)*speed+speed*.28
      this.fx.push({shape:k%3?star:gleam,x,y,z,dx,dy,dz,r:r*(.36+rng()*.72),a,
        spin:(rng()-.5)*11,c:hues[k%hues.length],age:0,life:.5+rng()*.65})
    }
  }
  impact(x,y,z,r){
    this.puff(x,y,z,r*.49,9)
    this.sparkle(x,y,z,r*.37,28)
    this.fx.push({shape:starburst,x,y,z,r,a:0,age:0,life:.43})
  }
  trail(x,y,z){
    const rng=this.rng,a=rng()*TAU
    this.fx.push({shape:rng()>.57?star:puff,x,y,z,dx:Math.cos(a),dy:rng(),dz:Math.sin(a),
      r:rng()*.126+.056,a,spin:(rng()-.5)*15,c:hues[0|rng()*hues.length],age:0,life:rng()*.23+.153})
  }
  update(dt,flights){
    this.num=this.tris=0
    if(this.camera){
      this.right.set(1,0,0).applyQuaternion(this.camera.quaternion)
      this.up.set(0,1,0).applyQuaternion(this.camera.quaternion)
    }
    const items=this.fx
    let write=0
    for(const f of items){
      f.age+=dt
      const k=f.age/f.life
      if(k>=1)continue
      items[write++]=f
      const {x,y,z,shape,c}=f
      if(shape===starburst){
        const r=f.r*smooth(0,.122,k)*(1+k*.61),alpha=smooth(1,.31,k)
        this.stamp(shape,x,y,z,r,1,k*.17,plum,alpha)
        this.stamp(shape,x,y,z,r*.881,1,k*.17,honey,alpha)
        this.stamp(shape,x,y,z,r*.782,1,k*.17,hues[0],alpha)
        this.stamp(shape,x,y,z,r*.633,1,k*.17,white,alpha)
        continue
      }
      f.x+=f.dx*dt;f.y+=f.dy*dt;f.z+=f.dz*dt
      f.a+=f.spin*dt
      if(shape===cloud){
        const r=f.r*(.5+1.12*k)
        this.stamp(shape,x,y,z,r,1,f.a,c,.83*(1-k))
      }else{
        f.dy-=3.9*dt
        const r=f.r*(1-k*k)
        this.stamp(shape,x,y,z,r,1,f.a,c,clamp(2-k*2))
        if(shape===star)this.stamp(shape,x,y,z,r*.42,1,f.a,white,1-k)
      }
    }
    items.length=write
    for(const f of flights){
      const {x,y,z,k}=f
      this.stamp(puff,x,y,z,.42,1,k,hues[0],.28)
      this.stamp(star,x,y,z,.397,1,11*k,plum,1)
      this.stamp(star,x,y,z,.348,1,11*k,hues[0],1)
      this.stamp(star,x,y,z,.22,1,11*k,white,1)
      this.stamp(gleam,x,y,z,.126,1,-9*k,honey,1)
    }
    this.mesh.visible=this.tris>0
    if(this.tris>0){
      const g=this.mesh.geometry
      g.setDrawRange(0,this.tris)
      for(const attr of [g.attributes.position,g.attributes.color,g.index]){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,attr===g.index?this.tris:this.num*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
}
