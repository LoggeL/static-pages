import * as T from 'three'
import {PI,TAU,v3} from './math.js'

// Parts use a common finish atlas so each movable assembly is one draw.
export const paint={
  yellow:[0xffb623,1],gold:[0xd77a07,1],orange:[0xef641f,1],cream:[0xffe6a1,1],
  black:[0x1d272b,2],deep:[0x10191e,2],iron:[0x526266,2],shine:[0xc0caca,3],steel:[0x819397,3],copper:[0x98664a,3],
  rubber:[0x202426,4],lug:[0x2a2e2f,4],mud:[0x4a4237,4],nappa:[0x353c3b,4],
  lamp:[0xe6fcff,5],red:[0xff1d06,6],orangeLamp:[0xff9f10,7],visor:[0x422516,8],
  jacket:[0x76805c,9],seam:[0xb19a71,9],olive:[0x474f3b,9],pack:[0x966437,9],trousers:[0x353c41,9],
  decal:[0xffffff,10],pale:[0xe9e1d4,1],dial:[0x50e2f8,11]
}
const {sin,cos,abs,sign,pow}=Math
function graphics(){
  if(typeof document==='undefined'){
    const tex=new T.DataTexture(new Uint8Array([224,211,183,255]),1,1)
    tex.needsUpdate=true
    return tex
  }
  const c=document.createElement('canvas')
  c.width=512;c.height=512
  const p=c.getContext('2d')
  for(const [i,t,a,b] of [[0,'URSPUR','#142329','#ffbf47'],[1,'X4  /  07','#efac28','#192931'],[2,'NEBELTAL','#292e2d','#dad3ad'],[3,'UT   047','#e7e2d1','#202725']]){
    p.fillStyle=a;p.fillRect(0,i*128,512,128)
    p.strokeStyle=b;p.lineWidth=4;p.strokeRect(12,128*i+11,488,106)
    p.fillStyle=b;p.textAlign='center';p.textBaseline='middle'
    p.font='900 95px "Barlow Condensed", Impact, sans-serif'
    p.fillText(t,256,128*i+68,438)
  }
  const u=new T.CanvasTexture(c);u.colorSpace=T.SRGBColorSpace;u.anisotropy=4
  return u
}
export function quadPaint(env,light){
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.1,roughness:.7})
  const labels=graphics()
  const finish=shader=>{
    shader.uniforms.qLight={value:light}
    shader.uniforms.qLabels={value:labels}
    shader.vertexShader='varying vec3 qLocal; varying vec3 qStyle; attribute float finish;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nqLocal=position; qStyle=vec3(uv,finish);')
    shader.fragmentShader='varying vec3 qLocal; varying vec3 qStyle;uniform vec3 qLight;uniform sampler2D qLabels;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float k=qStyle.z;
        float metal=step(1.5,k)*(1.-step(3.5,k));
        float tread=step(3.5,k)*(1.-step(4.5,k));
        float cloth=step(8.5,k)*(1.-step(9.5,k));
        float visor=step(7.5,k)*(1.-step(8.5,k));
        vec2 st=qLocal.xy+vec2(.73,.39)*qLocal.z;
        vec4 spot=texture2D(uWeather,st*1.7);
        vec4 patina=texture2D(uWeather,st*.294);
        if(k>9.5&&k<10.5) diffuseColor.rgb=texture2D(qLabels,qStyle.xy).rgb;
        if(tread>.5){
          float dirt=smoothstep(.35,.8,patina.r+.47*(spot.r-.47)+.25*(spot.b-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.125,.077,.038),dirt*.61);
        }
        if(cloth>.5){
          diffuseColor.rgb*=.79+.41*patina.r+.115*(spot.b-.5);
          diffuseColor.rgb*=1.-.086*step(.6,spot.g);
        }
        diffuseColor.rgb*=.95+.1*spot.g+.092*(spot.a-.5);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=k<1.5?.312:.67;
        roughnessFactor=mix(roughnessFactor,k<2.5?.49:.27,metal);
        roughnessFactor+=.172*tread+.18*cloth-.489*visor+.18*(spot.r-.5);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=.039+metal*(k<2.5?.44:.68)+.34*visor;
      `)
      .replace('#include <opaque_fragment>',`
        vec3 eye=normalize(vViewPosition);
        vec3 worldReflect=reflect(-eye,normal)*mat3(viewMatrix);
        float sky=smoothstep(-.032,.37,worldReflect.y);
        float rim=pow(1.-clamp(dot(eye,normal),.0,1.),3.);
        vec3 reflection=mix(vec3(.103,.116,.099),vec3(.49,.733,.93),sky)*(.15+.85*uDay);
        outgoingLight+=reflection*(.146*metal+.276*rim+.019)*(1.-.9*tread-.91*cloth);
        if(visor>.5)outgoingLight=reflection*vec3(1.,.51,.19)*(.316+.29*rim)+outgoingLight*.63;
        if(k>4.5&&k<5.5) outgoingLight+=diffuseColor.rgb*(.43+.75*qLight.x+3.3*qLight.y);
        if(k>5.5&&k<6.5) outgoingLight+=diffuseColor.rgb*(.107+.53*qLight.x+3.1*qLight.z);
        if(k>6.5&&k<7.5) outgoingLight+=diffuseColor.rgb*(.12+.85*qLight.x);
        if(k>10.5)outgoingLight+=diffuseColor.rgb;
        #include <opaque_fragment>
      `)
  }
  if(env?.uni?.uWeather&&env.decorate)env.decorate(mat,'quad-paint',finish)
  else{
    mat.onBeforeCompile=shader=>{
      const tex=new T.DataTexture(new Uint8Array([128,128,128,128]),1,1)
      tex.needsUpdate=true
      shader.uniforms.uWeather={value:tex}
      shader.fragmentShader='uniform sampler2D uWeather; const float uDay=1.;\n'+shader.fragmentShader
      finish(shader)
    }
  }
  return mat
}

const plusZ=v3(0,0,1)
export function makePart(mat,name,build){
  const p=[],n=[],c=[],surface=[],uv=[],idx=[],q=v3(),normal=v3()
  let coord=new T.Matrix4()
  const transform=([x,y,z,rx=0,ry=0,rz=0])=>new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z)
  function local(t,fn){
    const keep=coord
    coord=coord.clone().multiply(t.isMatrix4?t:transform(t))
    fn();coord=keep
  }
  function add(g,[shade,k],t=[0,0,0],label=-1){
    const {position,normal:ns,uv:st}=g.attributes,base=p.length/3,m=coord.clone().multiply(t.isMatrix4?t:transform(t))
    const color=new T.Color(shade)
    for(let i=0;i<position.count;i++){
      q.fromBufferAttribute(position,i).applyMatrix4(m)
      normal.fromBufferAttribute(ns,i).transformDirection(m)
      p.push(q.x,q.y,q.z);n.push(normal.x,normal.y,normal.z)
      c.push(color.r,color.g,color.b);surface.push(k)
      if(label>=0)uv.push(.01+.98*st.getX(i),.75-label*.25+.008+.234*st.getY(i))
      else uv.push(0,0)
    }
    if(g.index)for(const i of g.index.array)idx.push(base+i)
    else for(let i=0;i<position.count;i++)idx.push(base+i)
  }
  function link(a,b,fn){
    const start=v3(...a),d=v3(...b).sub(start),mid=start.addScaledVector(d,.5)
    const length=d.length()
    const m=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(plusZ,d.normalize())).setPosition(mid)
    local(m,()=>fn(length))
  }
  function loft(color,rows,count=12,exponent=.32){
    const pts=[],faces=[]
    const f=(a,e)=>sign(a)*pow(abs(a)<1e-6?0:abs(a),e)
    for(const [j,[z,x,y,w,h,exp=exponent]] of rows.entries()){
      for(let i=0;i<count;i++){
        const a=i*TAU/count
        pts.push(x+w*.5*f(cos(a),exp),y+h*.5*f(sin(a),exp),z)
        const k=j*count+i,b=j*count+(i+1)%count
        if(j)faces.push(k-count,b-count,k,b-count,b,k)
      }
    }
    for(const j of [0,rows.length-1]){
      const [z,x,y]=rows[j],index=pts.length/3
      pts.push(x,y,z)
      for(let i=0;i<count;i++){
        const a=j*count+i,b=j*count+(i+1)%count
        if(j)faces.push(index,a,b);else faces.push(index,b,a)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
    g.setIndex(faces);g.computeVertexNormals();add(g,color)
  }
  function box(color,t,[w,h,d],bevel=0){
    if(bevel<=0){add(new T.BoxGeometry(w,h,d),color,t);return}
    const k=Math.min(w*.41,h*.41,d*.41,bevel)
    local(t,()=>loft(color,[[-d*.5,0,0,w-2*k,h-2*k,.21],[k-d*.5,0,0,w,h],[d*.5-k,0,0,w,h],[d*.5,0,0,w-2*k,h-2*k,.21]],12,.254))
  }
  const disk=(color,t,r,d,N=16,r2=r)=>add(new T.CylinderGeometry(r2,r,d,N).rotateX(PI/2),color,t)
  const ring=(color,t,r,d,N=22,seg=6)=>add(new T.TorusGeometry(r,d,seg,N),color,t)
  const ball=(color,t,size,N=16)=>add(new T.SphereGeometry(1,N,Math.floor(N*.66)).scale(...size),color,t)
  const rod=(col,a,b,r,N=9,r2=r)=>link(a,b,l=>disk(col,[0,0,0],r,l,N,r2))
  const bar=(col,a,b,w,h,r=0)=>link(a,b,l=>box(col,[0,0,0],[w,h,l],r))
  const pipe=(col,path,r,steps=path.length*2,sides=7)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(q=>v3(...q))),steps,r,sides),col)
  const tag=(i,t,w,h)=>add(new T.PlaneGeometry(w,h),paint.decal,t,i)
  build({local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag,add})
  const g=new T.BufferGeometry()
  for(const [key,ary,size] of [['position',p,3],['normal',n,3],['color',c,3],['finish',surface,1],['uv',uv,2]]){
    g.setAttribute(key,new T.Float32BufferAttribute(ary,size))
  }
  g.setIndex(idx)
  const mesh=new T.Mesh(g,mat)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name=name
  return mesh
}
