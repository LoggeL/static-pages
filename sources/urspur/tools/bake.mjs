import * as T from 'three'
import {createDinosaur} from '../src/dinosaurs.js'
import {ids} from '../src/species.js'

// Bake hemispherical accessibility into the bind pose. Uniform spiral
// directions and a tiny orthographic CPU rasterizer avoid a GPU dependency
// in the offline build. Nearby vertices share the same atlas seam.
export function bake(geometry,total=32){
  geometry.computeBoundingBox()
  const box=geometry.boundingBox,center=box.getCenter(new T.Vector3())
  const dim=box.getSize(new T.Vector3()).length()
  const v=geometry.attributes.position.array,nor=geometry.attributes.normal.array,ix=geometry.index.array
  const side=768,scale=(side-4)/dim
  const p=new Float32Array(v.length),weight=new Float32Array(v.length/3),lit=weight.slice()
  const pixels=new Float32Array(side**2)
  for(let i=0;i<total;i++){
    const az=2.39996323*i,f=1-2*(i+.5)/total,s=Math.sqrt(1-f*f)
    const w=new T.Vector3(s*Math.cos(az),f,s*Math.sin(az))
    const u=new T.Vector3(w.z,0,-w.x).normalize()
    const b=new T.Vector3().crossVectors(w,u)
    for(let k=0;k<v.length;k+=3){
      const x=(v[k]-center.x)*scale,y=(v[k+1]-center.y)*scale,z=(v[k+2]-center.z)*scale
      p[k]=x*u.x+z*u.z+side/2
      p[k+1]=x*b.x+y*b.y+z*b.z+side/2
      p[k+2]=x*w.x+y*w.y+z*w.z
    }
    pixels.fill(-1e6)
    for(let t=0;t<ix.length;t+=3){
      const a=ix[t]*3,b=ix[t+1]*3,c=ix[t+2]*3
      const x=p[a],y=p[a+1],z=p[a+2],x1=p[b],y1=p[b+1],z1=p[b+2],x2=p[c],y2=p[c+1],z2=p[c+2]
      const A=x1-x,B=x2-x,C=y1-y,D=y2-y,det=A*D-B*C
      if(Math.abs(det)<.01)continue
      const minX=Math.ceil(Math.min(x,x1,x2)),maxX=Math.floor(Math.max(x,x1,x2))
      const minY=Math.ceil(Math.min(y,y1,y2)),maxY=Math.floor(Math.max(y,y1,y2))
      for(let j=minY;j<=maxY;j++)for(let k=minX;k<=maxX;k++){
        const s=((k-x)*D-(j-y)*B)/det,t=((j-y)*A-(k-x)*C)/det
        if(s<0||t<0||s+t>1)continue
        const idx=j*side+k
        pixels[idx]=Math.max(pixels[idx],z+s*(z1-z)+t*(z2-z))
      }
    }
    for(let j=0;j<weight.length;j++){
      const k=3*j,dp=w.x*nor[k]+w.y*nor[k+1]+w.z*nor[k+2]
      if(dp<.02)continue
      const depth=pixels[Math.round(p[k+1])*side+Math.round(p[k])]-p[k+2]
      weight[j]+=dp
      if(depth<.62+.49/dp)lit[j]+=dp
      else if(depth>scale*.69)lit[j]+=dp*.14
    }
  }
  const ao=lit.map((x,j)=>weight[j]>.1?x/weight[j]:1),tmp=lit
  for(let f=0;f<3;f++){
    tmp.fill(0);weight.fill(0)
    for(let t=0;t<ix.length;t+=3){
      const a=ix[t],b=ix[t+1],c=ix[t+2]
      tmp[a]+=ao[b]+ao[c];tmp[b]+=ao[c]+ao[a];tmp[c]+=ao[a]+ao[b]
      weight[a]+=2;weight[b]+=2;weight[c]+=2
    }
    for(let j=0;j<ao.length;j++)if(weight[j])ao[j]=.5*ao[j]+.5*tmp[j]/weight[j]
  }
  return Buffer.from(ao.map(x=>Math.min(255,Math.round(255*(.318+.682*Math.pow(x,.83)))))).toString('base64')
}
export function tables(){
  const output={}
  for(const id of ids){
    const d=createDinosaur(id,false,null)
    output[id]=bake(d.mesh.geometry)
  }
  return output
}
