import {CAPACITY} from './kernel.js'

// Cull draw ranges, never physics. A replay uses its own transform texture,
// so the frustum tests must use the exact same historical poses as the GPU.
export class Frustum {
  constructor(){this.planes=new Float32Array(24)}
  set(m){
    for(let i=0;i<6;i++){
      const n=i>>1,s=i%2?-1:1
      const x=m[3]+s*m[n],y=m[7]+s*m[4+n],z=m[11]+s*m[8+n],w=m[15]+s*m[12+n]
      const f=1/Math.hypot(x,y,z),k=4*i,p=this.planes
      p[k]=x*f;p[k+1]=y*f;p[k+2]=z*f;p[k+3]=w*f
    }
    return this
  }
  intersects(x,y,z,r){
    const p=this.planes
    for(let j=0;j<24;j+=4){
      if(p[j]*x+p[j+1]*y+p[j+2]*z+p[j+3]< -r)return false
    }
    return true
  }
}

// City terrain is authored in street order. Adjacent runs usually share
// one corner of the same block, even for lamps and road markings.
function terrain(batch){
  const step=384,out=new Float32Array(6*Math.ceil(batch.ni/step))
  const f=batch.f,index=batch.indices
  for(let i=0,j=0;i<batch.ni;i+=step,j+=6){
    let x=Infinity,y=Infinity,z=Infinity,u=-Infinity,v=-Infinity,w=-Infinity
    const end=Math.min(batch.ni,i+step)
    for(let at=i;at<end;at++){
      const k=index[at]*8
      x=Math.min(f[k],x);y=Math.min(f[k+1],y);z=Math.min(f[k+2],z)
      u=Math.max(f[k],u);v=Math.max(f[k+1],v);w=Math.max(f[k+2],w)
    }
    out[j]=(x+u)*.5;out[j+1]=(y+v)*.5;out[j+2]=(z+w)*.5
    out[j+3]=.5*Math.hypot(u-x,v-y,w-z)+.35
    out[j+4]=i;out[j+5]=end
  }
  return out
}
export class Visibility {
  constructor(gl){
    this.gl=gl
    this.multi=gl.getExtension('WEBGL_multi_draw')
    this.terrain=new WeakMap()
    this.frustum=new Frustum()
    this.counts=new Int32Array(CAPACITY)
    this.offsets=new Int32Array(CAPACITY)
    this.radii=new Float32Array(CAPACITY)
    this.first=new Int32Array(CAPACITY)
    this.end=new Int32Array(CAPACITY)
    this.reset()
  }
  reset(){this.number=1;this.groups=[]}
  extend(batch,parts){
    const f=batch.f
    for(let i=this.number;i<parts.length;i++){
      const p=parts[i]
      // Fittings can be wider than collision hulls, e.g. arches and crane
      // trusses. Take the radius in local coordinates over all vertices.
      const k0=p.indexStart,end=k0+p.indexCount
      let max=0
      for(let j=k0;j<end;j++){
        const k=batch.indices[j]*8
        max=Math.max(max,f[k]*f[k]+f[k+1]*f[k+1]+f[k+2]*f[k+2])
      }
      this.radii[i]=Math.sqrt(max)+.12
      this.first[i]=k0
      this.end[i]=end
      const lot=!p.free&&p.lot||null
      let g=this.groups.at(-1)
      if(!g||g.lot!==lot){
        g={lot,first:i,end:i+1,x:lot?.x||0,y:(lot?.height||0)*.5,z:lot?.z||0,r:0}
        this.groups.push(g)
      }
      g.end=i+1
      if(lot){
        const {x,y,z}=p.home
        g.r=Math.max(g.r,Math.hypot(x-g.x,y-g.y,z-g.z)+this.radii[i])
      }
    }
    this.number=parts.length
  }
  include(start,end){
    if(end<=start)return
    const n=this.runs-1
    // A small gap is cheaper to submit than a separate disjoint draw.
    if(n>=0&&start-this.tail<=this.gap){
      this.counts[n]+=end-this.tail
      this.total+=end-this.tail
    }else{
      this.offsets[this.runs]=start*4
      this.counts[this.runs++]=end-start
      this.total+=end-start
    }
    this.tail=end
  }
  draw(mesh,data){
    this.runs=this.total=0
    const frustum=this.frustum
    this.gap=this.multi?360:3930
    if(data){
      // Intact lots have a single bound. Once a piece comes free the
      // block falls back to individual historical poses for the whole run.
      for(const group of this.groups){
        if(group.lot&&group.lot.removed===0){
          if(frustum.intersects(group.x,group.y,group.z,group.r))this.include(this.first[group.first],this.end[group.end-1])
          continue
        }
        for(let i=group.first;i<group.end;i++){
          const k=i*8
          if(data[k+3]>=0&&frustum.intersects(data[k],data[k+1],data[k+2],this.radii[i]))this.include(this.first[i],this.end[i])
        }
      }
    }else{
      let spans=this.terrain.get(mesh)
      if(!spans){spans=terrain(mesh.batch);this.terrain.set(mesh,spans)}
      for(let i=0;i<spans.length;i+=6){
        if(frustum.intersects(spans[i],spans[i+1],spans[i+2],spans[i+3]))this.include(spans[i+4],spans[i+5])
      }
    }
    if(!this.runs)return 0
    if(this.total>mesh.icount*.88||!this.multi&&this.runs>36){
      mesh.draw()
      this.sent+=mesh.icount
      return 1
    }
    this.sent+=this.total
    const g=this.gl
    g.bindVertexArray(mesh.vao)
    if(this.multi&&this.runs>1){
      this.multi.multiDrawElementsWEBGL(g.TRIANGLES,this.counts,0,g.UNSIGNED_INT,this.offsets,0,this.runs)
      return 1
    }
    for(let j=0;j<this.runs;j++)g.drawElements(g.TRIANGLES,this.counts[j],g.UNSIGNED_INT,this.offsets[j])
    return this.runs
  }
  city(vp,yard,scene,trees,data,panorama=false){
    if(panorama){
      yard.draw();scene.draw();trees.draw()
      this.sent=yard.icount+scene.icount+trees.icount
      return 3
    }
    this.frustum.set(vp)
    this.sent=0
    return this.draw(yard)+this.draw(scene,data)+(trees?this.draw(trees):0)
  }
}
