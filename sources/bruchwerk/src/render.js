import {CAPACITY} from './kernel.js'
import {Visibility} from './visibility.js'
const ROWS=CAPACITY/128
import {CastingRenderer} from './molten.js'
import {TankRenderer} from './towerWater.js'
import {River,makeRavine,makeCanyon,makeQuarry} from './river.js'
import {V,X,Y,Z,Q,C,cameraFrame,orthographic,perspective,clamp} from './math.js'
import {MeshBatch,GpuMesh} from './geometry.js'
import {blocks} from './district.js'
import {makeCity,makeValley,makeYard} from './yard.js'
import {makeAtlas} from './atlas.js'
import * as shader from './shaders.js'

// Direct WebGL 2. Vertex data stays in rest coordinates. Each piece indexes
// two RGBA32F texels: translation / state and a unit quaternion. A sleeping
// island or an unchanged static wall needs no geometry or pose upload.
export function program(g,vert,frag) {
  function compile(type,src){
    const s=g.createShader(type)
    g.shaderSource(s,src)
    g.compileShader(s)
    if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s))
    return s
  }
  const p=g.createProgram()
  for(const [type,src] of [[g.VERTEX_SHADER,vert],[g.FRAGMENT_SHADER,frag]]){
    const s=compile(type,src);g.attachShader(p,s);g.deleteShader(s)
  }
  g.linkProgram(p)
  if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p))
  const loc={}
  for(let i=0;i<g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i++){
    const name=g.getActiveUniform(p,i).name
    loc[name]=g.getUniformLocation(p,name)
  }
  return {p,loc,use(){g.useProgram(p)},i(name,n){if(loc[name])g.uniform1i(loc[name],n)},
    f(name,n){if(loc[name])g.uniform1f(loc[name],n)},v2(name,x,y){if(loc[name])g.uniform2f(loc[name],x,y)},
    v3(name,v){if(loc[name])g.uniform3f(loc[name],v.x,v.y,v.z)},v4(name,x,y,z,w){if(loc[name])g.uniform4f(loc[name],x,y,z,w)},
    matrix(name,a){if(loc[name])g.uniformMatrix4fv(loc[name],false,a)}}
}
export function bind(g,slot,texture,target=g.TEXTURE_2D) {
  g.activeTexture(g.TEXTURE0+slot)
  g.bindTexture(target,texture)
}
function target(g,width,height,withDepth,shadow=false) {
  const fb=g.createFramebuffer()
  g.bindFramebuffer(g.FRAMEBUFFER,fb)
  const attach=(format,slot,filter)=>{
    const tex=g.createTexture()
    g.bindTexture(g.TEXTURE_2D,tex)
    g.texStorage2D(g.TEXTURE_2D,1,format,width,height)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,filter)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,filter)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
    if(shadow)g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE)
    g.framebufferTexture2D(g.FRAMEBUFFER,slot,g.TEXTURE_2D,tex,0)
    return tex
  }
  const color=shadow?null:attach(withDepth?g.RGBA8:g.R8,g.COLOR_ATTACHMENT0,g.LINEAR)
  const depth=withDepth?attach(g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT,shadow?g.LINEAR:g.NEAREST):null
  if(shadow){g.drawBuffers([g.NONE]);g.readBuffer(g.NONE)}
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Grafikspeicher für Renderziel nicht verfügbar')
  g.bindFramebuffer(g.FRAMEBUFFER,null)
  return {width,height,color,depth,fb,bind(){g.bindFramebuffer(g.FRAMEBUFFER,fb);g.viewport(0,0,width,height)},
    destroy(){g.deleteFramebuffer(fb);g.deleteTexture(color);g.deleteTexture(depth)}}
}
export function imageTex(g,source,wrap=false){
  const t=g.createTexture()
  g.bindTexture(g.TEXTURE_2D,t)
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,source)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wrap?g.REPEAT:g.CLAMP_TO_EDGE)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
  g.generateMipmap(g.TEXTURE_2D)
  return t
}
const loadImage=async url=>{
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}
async function arrayTex(g,what,size,asset,progress){
  const arr=g.TEXTURE_2D_ARRAY,t=g.createTexture()
  g.bindTexture(arr,t)
  g.texStorage3D(arr,Math.log2(size)+1,g.RGBA8,size,size,11)
  g.texParameteri(arr,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
  const ext=g.getExtension('EXT_texture_filter_anisotropic')
  if(ext)g.texParameterf(arr,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,g.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
  const cv=document.createElement('canvas')
  cv.width=cv.height=size
  const ctx=cv.getContext('2d',{alpha:false})
  await Promise.all(Array.from({length:11},async(_,i)=>{
    const img=await loadImage(asset('textures/'+i+'-'+what+'.webp'))
    let src=img
    if(img.width!==size){
      ctx.drawImage(img,0,0,size,size)
      src=cv
    }
    g.bindTexture(arr,t)
    g.texSubImage3D(arr,0,0,0,i,size,size,1,g.RGBA,g.UNSIGNED_BYTE,src)
    progress()
  }))
  g.bindTexture(arr,t)
  g.generateMipmap(arr)
  return t
}

export class Renderer {
  constructor(canvas,asset) {
    this.canvas=canvas
    const g=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',depth:false,stencil:false})
    if(!g)throw Error('Dieses Spiel benötigt WebGL 2. Prüfe, ob die Hardwarebeschleunigung im Browser aktiviert ist.')
    this.g=g
    this.asset=asset
    this.mobile=matchMedia('(pointer:coarse)').matches||innerWidth<740
    this.batch=new MeshBatch(131072)
    this.sceneMesh=new GpuMesh(g,this.batch,true)
    this.shadowShader=program(g,shader.shadowVS,shader.depthFS)
    this.meshShader=program(g,shader.meshVS,shader.meshFS)
    this.skyShader=program(g,shader.screen,shader.skyFS)
    this.postShader=program(g,shader.screen,shader.postFS)
    this.aoShader=program(g,shader.screen,shader.aoFS)
    this.poseTexture=g.createTexture()
    g.bindTexture(g.TEXTURE_2D,this.poseTexture)
    g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,256,ROWS)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
    this.pose=new Float32Array(CAPACITY*8)
    this.uploaded=new Float32Array(CAPACITY*8)
    this.zero()
    this.stress=false
    this.quality=this.mobile?1:2
    this.resScale=1
    this.light(0)
    this.frameStats={}
  }
  async init(onProgress=()=>{}){
    const g=this.g
    const size=this.mobile?512:1024
    let done=0
    const progress=()=>onProgress(++done/26)
    const array=what=>arrayTex(g,what,size,this.asset,progress)
    const sky=async key=>{
      const img=await loadImage(this.asset('textures/'+key+'.webp'))
      progress();return imageTex(g,img,true)
    }
    const task=Promise.all([array('color'),array('normal'),sky('quarry_03'),sky('alps_field')])
    const yard=makeYard()
    this.yard=new GpuMesh(g,yard.mesh)
    this.trees=new GpuMesh(g,yard.trees)
    progress()
    await document.fonts.load('900 100px Condensed')
    this.atlas=imageTex(g,makeAtlas())
    progress()
    ;[this.maps,this.norms,this.clouds,this.hills]=await task
    this.resize()
  }
  environment(water,site={}){
    this.site=site
    this.casting=null
    if(site.casting)this.castingRenderer??=new CastingRenderer(this.g)
    if(site.rail&&!this.valley){
      const built=makeValley()
      this.valley=new GpuMesh(this.g,built.mesh)
      this.alpine=new GpuMesh(this.g,built.trees)
    }
    if(site.city&&!this.district){
      this.visibility=new Visibility(this.g)
      const built=makeCity(blocks())
      this.district=new GpuMesh(this.g,built.mesh)
      this.avenue=new GpuMesh(this.g,built.trees)
    }
    if(water){
      this.gorges??={}
      const basin=site.surge?3:water.stages
      if(!this.gorges[basin]){
        const crag=site.surge?makeQuarry():water.stages===1?makeRavine():makeCanyon(),g=this.g
        this.gorges[basin]={ravine:new GpuMesh(g,crag.mesh),pines:new GpuMesh(g,crag.trees),river:new River(g,water)}
      }
      Object.assign(this,this.gorges[basin])
    }
    this.water=water
    this.light(this.mode)
  }
  zero(){
    this.pose.fill(0)
    for(let i=0;i<CAPACITY;i++)this.pose[i*8+3]=-1
    this.pose[3]=0;this.pose[7]=1
    this.poseRows=1
    this.uploaded.fill(NaN)
    this.forceShadow=true
    this.batch.reset()
    this.visibility?.reset()
    this.sceneMesh.rewind()
  }
  light(mode){
    this.mode=mode
    const [sun,light,air,daylight,exposure]=[
      [[-.88,.75,.67],[2.65,1.94,1.25],[.695,.768,.803],0,.92],
      [[.8,.46,-.45],[2.28,1.15,.53],[.94,.731,.547],.48,.84],
      [[-.7,1,-.38],[.73,.81,.94],[.657,.723,.78],.64,.95]
    ][mode]
    this.sun=V(...sun).normalize()
    this.sunTint=V(...light);this.airTint=V(...air)
    this.daylight=daylight;this.exposure=exposure
    if(this.site?.casting){this.sunTint.multiplyScalar(.49);this.exposure*=.81}
    const factor=this.site?.city?15.7:this.site?.lightScale||1
    const aim=V(0,this.site?.city?12:6,0)
    this.localOrigin=null
    this.lightVP=orthographic(cameraFrame(aim.clone().addScaledVector(this.sun,66*factor),aim),28*factor,1,135*factor)
    this.forceShadow=true
  }
  resize(){
    const g=this.g
    const w=innerWidth,h=innerHeight
    const cap=[.84,1.55,3.8,7.1][this.quality]*1e6
    const pixel=Math.min(Math.max(1,devicePixelRatio),Math.sqrt(cap/(w*h)),[1,1.35,1.6,2][this.quality])*this.resScale
    const width=Math.max(2,Math.round(w*pixel)),height=Math.max(2,Math.round(h*pixel))
    const shadowSize=[1024,1536,2560,4096][this.quality]
    if(this.shadow?.width!==shadowSize){
      this.shadow?.destroy()
      this.shadow=target(g,shadowSize,shadowSize,true,true)
      this.forceShadow=true
    }
    if(this.frame?.width===width&&this.frame?.height===height)return
    this.canvas.width=width;this.canvas.height=height
    this.frame?.destroy();this.ao?.destroy()
    this.frame=target(g,width,height,true)
    this.ao=target(g,Math.ceil(width*.5),Math.ceil(height*.5),false)
  }
  sync(parts){
    // Part IDs grow monotonically within a site, even when the tape is rewound.
    this.poseRows=Math.max(this.poseRows,Math.ceil(parts.length/128))
    const a=this.pose
    if(this.site.city&&parts.length!==this.visibility.number)this.visibility.extend(this.batch,parts)
    for(let i=1;i<parts.length;i++){
      const p=parts[i],o=i*8
      if(p.gone){a[o+3]=-1;continue}
      if(p.fixed&&a[o+3]>=1){
        a[o+3]=1+clamp(this.stress?p.stress:p.damage)
        continue
      }
      p.pos.toArray(a,o)
      a[o+3]=p.fixed?1+clamp(this.stress?p.stress:p.damage):0
      p.rot.toArray(a,o+4)
    }
    return a
  }
  flush(data){
    const g=this.g,old=this.uploaded
    let rows=0,start=-1
    bind(g,0,this.poseTexture)
    for(let row=0;row<=this.poseRows;row++){
      const index=row*1024
      let changed=false
      if(row<this.poseRows){
        for(let i=index;i<index+1024;i++){
          if(old[i]!==data[i]){changed=true;break}
        }
      }
      if(changed){
        if(start<0)start=row
      }else if(start>=0){
        rows+=row-start
        const src=data.subarray(start*1024,index)
        old.set(src,start*1024)
        g.texSubImage2D(g.TEXTURE_2D,0,0,start,256,row-start,g.RGBA,g.FLOAT,src)
        start=-1
      }
    }
    this.frameStats.rows=rows
    return rows>0
  }
  atmosphere(program,cam){
    program.v3('eye',cam.eye);program.v3('sun',this.sun)
    program.v3('sunTint',this.sunTint);program.v3('airTint',this.airTint)
    const overhead=clamp((cam.eye.y-104)/610)
    program.f('airScale',this.site?.city?.17-overhead*.132:this.site?.airScale||1)
    program.f('exposure',this.exposure);program.f('daylight',this.daylight)
    program.i('clouds',5);program.i('hills',6)
  }
  // The upstream plane tracks the actual reservoir level, including
  // displaced volume. Its reflected camera is clipped at the waterline.
  reflection(camera){
    const w=this.water
    this.mirrorLevel=-1
    if(!w||!this.quality)return null
    const level=(w.report[1]+(w.surge?w.report[13]:0))/(w.width*w.first*w.dx*w.dx)
    if(camera.eye.y<level+.05||level<.1)return null
    const {width,height}=this.frame
    const scale=[0,.29,.45,.61][this.quality]
    const rw=Math.max(1,Math.round(width*scale)),rh=Math.max(1,Math.round(height*scale))
    if(this.mirror?.width!==rw||this.mirror?.height!==rh){
      this.mirror?.destroy()
      this.mirror=target(this.g,rw,rh,true)
    }
    const eye=camera.eye.clone(),back=camera.back.clone()
    eye.y=2*level-eye.y;back.y=-back.y
    const frame=perspective(cameraFrame(eye,eye.clone().sub(back)),2*Math.atan(camera.t),camera.aspect,camera.near,camera.far)
    this.mirrorLevel=level
    this.mirrorVP=frame.vp
    return frame
  }
  // A second, tightly framed depth map resolves railings and foundations
  // near a city block. The sun and the distant skyline stay in world space.
  localShadow(camera){
    this.useLocal=this.site.city&&this.quality>1&&camera.focusDistance<425
    if(!this.useLocal){
      this.localOrigin=null
      return false
    }
    const size=this.quality===3?2560:1792
    if(this.localMap?.width!==size){
      this.localMap?.destroy()
      this.localMap=target(this.g,size,size,true,true)
      this.localOrigin=null
    }
    const distance=camera.focusDistance
    const radius=distance<87?58:distance<165?89:distance<270?133:192
    const center=camera.eye.clone().addScaledVector(camera.back,-distance)
    if(this.localOrigin&&radius===this.localRadius&&this.localOrigin.distanceToSquared(center)<(radius*.16)**2)return false
    this.localOrigin=center;this.localRadius=radius
    const frame=cameraFrame(center.clone().addScaledVector(this.sun,258),center)
    this.localVP=orthographic(frame,radius,1,527)
    return true
  }
  uploadCanal(m){
    const c=this.canal,g=this.g
    m.i('hasCanal',c?1:0)
    if(!c){m.i('canalGrid',0);return}
    const create=!this.canalGrid
    if(create)this.canalGrid=g.createTexture()
    bind(g,11,this.canalGrid)
    if(create){
      g.texStorage2D(g.TEXTURE_2D,1,g.RG32F,c.w,c.h)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
    }
    if(this.lastCanal!==c||c.revision!==this.lastWave){
      g.texSubImage2D(g.TEXTURE_2D,0,0,0,c.w,c.h,g.RG,g.FLOAT,c.data)
      this.lastCanal=c;this.lastWave=c.revision
    }
    m.i('canalGrid',11)
  }
  scene(camera,destination,yard,trees,data,effects,clipY=-10000){
    const g=this.g
    let calls=0
    destination.bind()
    g.clear(g.DEPTH_BUFFER_BIT)
    bind(g,1,this.maps,g.TEXTURE_2D_ARRAY);bind(g,2,this.norms,g.TEXTURE_2D_ARRAY)
    bind(g,3,this.atlas);bind(g,4,this.shadow.depth)
    bind(g,5,this.clouds);bind(g,6,this.hills)
    const sky=this.skyShader
    g.disable(g.DEPTH_TEST)
    g.bindVertexArray(null)
    sky.use()
    this.atmosphere(sky,camera)
    sky.v3('right',camera.right.clone().multiplyScalar(camera.t*camera.aspect))
    sky.v3('up',camera.up.clone().multiplyScalar(camera.t))
    sky.v3('forward',camera.back.clone().negate())
    g.drawArrays(g.TRIANGLES,0,3);calls++
    g.enable(g.DEPTH_TEST)
    const m=this.meshShader
    m.use()
    m.i('poses',0);m.i('maps',1);m.i('norms',2);m.i('atlas',3);m.i('shadows',4)
    m.matrix('vp',camera.vp);m.matrix('lightVP',this.lightVP)
    if(this.useLocal){
      bind(g,10,this.localMap.depth)
      m.matrix('localVP',this.localVP)
    }
    m.i('localShadows',this.useLocal?10:4)
    m.f('localTexel',this.useLocal?1/this.localMap.width:0)
    m.f('clipY',clipY)
    m.f('clearSight',clipY>0?0:this.water||this.site.rail?camera.focusDistance:this.site.city?6:camera.focusDistance*.56)
    m.f('texel',1/this.shadow.width);m.f('detail',this.quality>1&&clipY<0?1:0)
    m.f('viewStress',this.stress?1:0);m.f('simTime',effects?.time||0)
    const f=effects?.flash
    if(f){
      m.v4('flash',f.p.x,f.p.y,f.p.z,f.intensity)
      m.v3('flashColor',f.color)
    }else m.v4('flash',0,0,0,0)
    this.atmosphere(m,camera)
    this.uploadCanal(m)
    if(this.casting)this.castingRenderer.upload(this.casting,m)
    else{m.i('floorHeat',0);m.v4('furnace',-1,0,0,0)}
    if(this.site.city)calls+=this.visibility.city(camera.vp,yard,this.sceneMesh,trees,data,camera.eye.y>700)
    else{yard.draw();this.sceneMesh.draw();trees.draw();calls+=3}
    return calls
  }
  render(camera,data,effects,dt=0){
    const g=this.g
    const yard=this.site?.city?this.district:this.site?.rail?this.valley:this.water?this.ravine:this.yard
    const trees=this.site?.city?this.avenue:this.site?.rail?this.alpine:this.water?this.pines:this.trees
    let calls=0
    const reflected=this.reflection(camera)
    const reframe=this.localShadow(camera)
    this.sceneMesh.upload()
    const changed=this.flush(data)
    g.disable(g.BLEND)
    g.enable(g.DEPTH_TEST)
    g.depthMask(true)
    if(this.forceShadow||changed||reframe){
      this.shadowShader.use()
      this.shadowShader.i('poses',0)
      g.enable(g.POLYGON_OFFSET_FILL)
      g.polygonOffset(1.05,1.35)
      if(this.forceShadow||changed){
        this.shadow.bind()
        g.clear(g.DEPTH_BUFFER_BIT)
        this.shadowShader.matrix('vp',this.lightVP)
        yard.draw();this.sceneMesh.draw();calls+=2
      }
      if(this.useLocal){
        this.localMap.bind()
        g.clear(g.DEPTH_BUFFER_BIT)
        this.shadowShader.matrix('vp',this.localVP)
        calls+=this.visibility.city(this.localVP,yard,this.sceneMesh,null,data)
      }
      g.disable(g.POLYGON_OFFSET_FILL)
      this.forceShadow=false
    }
    if(reflected)calls+=this.scene(reflected,this.mirror,yard,trees,data,effects,this.mirrorLevel-.064)
    calls+=this.scene(camera,this.frame,yard,trees,data,effects)
    if(this.casting)calls+=this.castingRenderer.draw(camera,effects?.time||0)
    if(this.water)calls+=this.river.draw(this,camera,this.water,effects?.time||0)
    if(this.tanks?.some(t=>t?.exposed)){
      this.tankRenderer??=new TankRenderer(g,this.tanks.find(t=>t?.exposed).width)
      calls+=this.tankRenderer.draw(this,camera,this.tanks,effects?.time||0)
    }
    if(effects)calls+=effects.draw(camera,dt)
    g.bindVertexArray(null)
    g.disable(g.DEPTH_TEST)
    g.disable(g.BLEND)
    const {width:w,height:h}=this.frame
    bind(g,1,this.frame.depth)
    if(this.quality>0){
      this.ao.bind()
      const a=this.aoShader
      a.use();a.i('depth',1)
      a.v4('proj',camera.near,camera.far,camera.t*camera.aspect,camera.t)
      a.v2('res',w,h)
      g.drawArrays(g.TRIANGLES,0,3);calls++
    }
    g.bindFramebuffer(g.FRAMEBUFFER,null)
    g.viewport(0,0,w,h)
    bind(g,0,this.frame.color)
    bind(g,2,this.ao.color)
    const p=this.postShader
    p.use();p.i('scene',0);p.i('depth',1);p.i('ao',2)
    p.v2('inv',1/w,1/h);p.v2('nearFar',camera.near,camera.far)
    p.f('detail',this.quality>0?1:0);p.f('hit',effects?.kick||0)
    g.drawArrays(g.TRIANGLES,0,3);calls++
    if(effects)calls+=effects.drawAir(camera)
    Object.assign(this.frameStats,{calls,width:w,height:h,triangles:(this.site.city?this.visibility.sent:this.sceneMesh.icount+yard.icount+trees.icount)/3})
  }
}
