import * as T from 'three'
import {rand,TAU,clamp,smooth,mix} from './math.js'

// All surface detail is generated once. Two signed normal components, cavity
// lighting and local relief fit into a single mipmapped RGBA texture. The maps
// wrap at both edges so moving through a cell never reveals a seam.
const size=512, count=size*size, mask=size-1
const at=(x,y)=>(x&mask)+size*(y&mask)

function field(rng,cells){
  const grid=Float32Array.from({length:cells*cells},()=>rng()-.5)
  const out=new Float32Array(count)
  for(let y=0;y<size;y++){
    const v=y*cells/size,z=v|0,az=smooth(0,1,v-z),k=z*cells,l=((z+1)%cells)*cells
    for(let x=0;x<size;x++){
      const u=x*cells/size,i=u|0,ax=smooth(0,1,u-i),b=(i+1)%cells
      out[y*size+x]=mix(mix(grid[k+i],grid[k+b],ax),mix(grid[l+i],grid[l+b],ax),az)
    }
  }
  return out
}

function encode(name,hue,relief,depth,strength,occlusion){
  const pixels=new Uint8Array(count*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,k=i*4
    const l=relief[at(x-1,y)],r=relief[at(x+1,y)],u=relief[at(x,y-1)],d=relief[at(x,y+1)]
    const a=relief[at(x-1,y-1)]-relief[at(x+1,y+1)]
    const b=relief[at(x+1,y-1)]-relief[at(x-1,y+1)]
    const dx=((l-r)*2+a-b)*strength,dz=((u-d)*2+a+b)*strength
    const inv=1/Math.sqrt(1+dx*dx+dz*dz)
    const close=(l+r+u+d)*.25
    const wide=(relief[at(x-5,y)]+relief[at(x+5,y)]+relief[at(x,y-5)]+relief[at(x,y+5)])*.25
    const shade=Math.min(.09,(relief[i]*2-close-wide)*occlusion)
    pixels[k]=Math.round((.5+.5*dx*inv)*255)
    pixels[k+1]=Math.round((.5+.5*dz*inv)*255)
    pixels[k+2]=clamp(hue[i]+shade,.052,.96)*255
    pixels[k+3]=clamp(depth[i])*255
  }
  const texture=new T.DataTexture(pixels,size,size)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.anisotropy=6
  texture.generateMipmaps=true
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.name='Urspur · '+name
  texture.needsUpdate=true
  return texture
}

function gravel(rng,large,mid,fine){
  const hue=new Float32Array(count),depth=new Float32Array(count),relief=new Float32Array(count)
  for(let i=0;i<count;i++){
    const a=large[i]*.32+mid[i]*.48+fine[i]*.46+(rng()-.5)*.49
    relief[i]=a*.68
    hue[i]=.486+a*.35
    depth[i]=.25+a*.18
  }
  // Polygonal mineral chips with softened edges, an inclined top face and a
  // dark line in the soil where rain has washed the grit away.
  for(let k=0;k<2300;k++){
    const cx=rng()*size,cz=rng()*size,a=TAU*rng(),ax=Math.cos(a),az=Math.sin(a)
    const width=1.1+8.8*rng()**4,length=width*(.49+.54*rng())
    const b=width*1.41,tilt=(rng()-.5)*.37
    const color=.267+rng()*.382,loft=(.16+.19*rng())*width
    const facet=.77+rng()*.29,plane=.81+.41*rng()
    for(let y=Math.floor(cz-b);y<=cz+b;y++)for(let x=Math.floor(cx-b);x<=cx+b;x++){
      const u=((x-cx)*ax+(y-cz)*az)/width,v=((x-cx)*az-(y-cz)*ax)/length
      const i=at(x,y)
      const r=Math.max(Math.abs(u)*.93,Math.abs(v),Math.abs(u*.58-v*.83)*facet,Math.abs(u*.73+v*.74)*plane)
                  +.118*fine[i]+.16*mid[i]
      if(r>1.3)continue
      const f=1-smooth(.61,1.04,r)
      const s=1-smooth(.92,1.28,r)
      const h=loft*(1+u*tilt-v*.15)
      hue[i]=mix(hue[i]*(1-.47*s),color+fine[i]*.116,f)
      relief[i]=mix(relief[i]-.16*s,h+fine[i]*.14,f)
      depth[i]=mix(depth[i]-.07*s,.48+h*.125,f)
    }
  }
  return encode('Kies',hue,relief,depth,.149,.119)
}

function leafLitter(rng,large,mid,fine){
  const hue=new Float32Array(count),depth=new Float32Array(count),relief=new Float32Array(count)
  for(let i=0;i<count;i++){
    const mixN=.41*large[i]+.51*mid[i]+.42*fine[i]+.27*(rng()-.5)
    relief[i]=mixN
    hue[i]=.398+mixN*.55
    depth[i]=.18+.25*mixN
  }
  // Curled blades have a central vein, swept silhouette and a raised tip.
  for(let k=0;k<11400;k++){
    const cx=rng()*size,cz=rng()*size,a=TAU*rng(),ax=Math.cos(a),az=Math.sin(a)
    const leaf=k>11222, bent=leaf?1:0
    const length=leaf?6+rng()*14:3+rng()**2*9
    const width=leaf?2.16+4*rng():.75+rng()*.78
    const flect=1.4*(rng()-.5),color=(leaf?.6:.34)+.34*rng()
    const wiggle=rng()*.8,h=.18+rng()*.4+bent*.28
    const full=.8+width,step=Math.max(1,Math.ceil(length*1.29))
    for(let j=-step;j<=step;j++){
      const u=j/step,q=u*length,cap=1-u*u
      const drift=cap*width*flect+.6*Math.sin(q*.44)*wiggle
      const w=full*(leaf?cap*(.94+.16*u):.22+.68*cap)
      const mx=cx+ax*q+az*drift,mz=cz+az*q-ax*drift
      for(let m=-Math.ceil(w);m<=w;m++){
        const i=at(Math.floor(mx+az*m),Math.floor(mz-ax*m))
        const v=Math.abs(m)/Math.max(w,.02),coverage=1-smooth(.43,1,v)
        if(coverage<=0)continue
        const hue0=color*(1-.18*v)+fine[i]*.14
        const vein=leaf?.09*Math.cos(q*2.7-v*4)-.14*smooth(.28,0,v):0
        hue[i]=mix(hue[i],hue0+vein,coverage)
        relief[i]=mix(relief[i],h*(1.16-.62*v+vein),coverage)
        depth[i]=mix(depth[i],(leaf?.78:.4)+u*.042+vein*.6,coverage)
      }
    }
  }
  return encode('Bodenlaub',hue,relief,depth,.202,.24)
}

function bedrock(rng,large,mid,fine){
  const hue=new Float32Array(count),depth=new Float32Array(count),relief=new Float32Array(count)
  // Two offset grids of cells form interlocking fracture networks. Warping
  // their boundaries breaks up regular tiling and creates thin mineral seams.
  const cells=9
  const ux=Float32Array.from({length:cells*cells},()=>rng()*.95)
  const uz=Float32Array.from({length:cells*cells},()=>rng()*.95)
  const density=Float32Array.from({length:cells*cells},()=>rng()-.5)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x
    const u=x*cells/size+large[i]*.45+mid[i]*.094
    const v=y*cells/size+large[at(x+211,y+272)]*.34+mid[i]*.11
    const ip=Math.floor(u),jp=Math.floor(v)
    let d1=9,d2=9,block=0
    for(let j=jp-1;j<=jp+1;j++)for(let p=ip-1;p<=ip+1;p++){
      const ix=(p+cells)%cells+cells*((j+cells)%cells)
      const r=(u-p-ux[ix])**2+(v-j-uz[ix])**2
      if(r<d1){d2=d1;d1=r;block=ix}
      else if(r<d2)d2=r
    }
    const cut=Math.sqrt(d2)-Math.sqrt(d1)
    const crack=1-smooth(.006,.041,cut)
    const shelf=smooth(.008,.22,cut)
    const rough=mid[i]*.61+fine[i]*.49+large[i]*.85
    const seam=1-smooth(.004,.078,Math.abs(large[i]+mid[i]*.33+fine[i]*.09))
    const grain=(rng()-.5)*.21
    relief[i]=shelf*1.31+rough*.94-crack*.45+density[block]*1.18+grain
    hue[i]=.43+shelf*.07+rough*.235+grain*.49+seam*.128+density[block]*.147-crack*.21
    depth[i]=.28+shelf*.28+rough*.39+grain*.4+density[block]*.24
  }
  return encode('Schiefer',hue,relief,depth,.167,.152)
}

export function surfaceMaps(){
  const rng=rand(702036),large=field(rng,12),mid=field(rng,66),fine=field(rng,195)
  return {
    stones:gravel(rng,large,mid,fine),
    leaf:leafLitter(rng,large,mid,fine),
    rock:bedrock(rng,large,mid,fine)
  }
}
