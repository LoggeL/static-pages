import * as T from 'three'
import {createDinosaur} from './dinosaurs.js'
import {internalCast} from './xray-bones.js'
import {unpackPose} from './impact.js'
import {v3,smooth} from './math.js'

const organLayers=new WeakMap()
function organs(cast){
  if(organLayers.has(cast.geometry))return organLayers.get(cast.geometry)
  const part=new T.BufferGeometry()
  for(const [name,attribute] of Object.entries(cast.geometry.attributes))part.setAttribute(name,attribute)
  part.setIndex(cast.geometry.index)
  part.setDrawRange(cast.heart.start,cast.heart.count+cast.lungs.count)
  organLayers.set(cast.geometry,part)
  return part
}

// This scene lives only while a recorded contact is being inspected. Geometry
// and weights are shared with the animation, never baked to screen pixels.
const vertex=`
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 normalView, tag;
  varying float scanY;
  void main(){
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    normalView=normalMatrix*objectNormal;
    tag=color;
    scanY=transformed.y;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
  }`
const bones=`
  varying vec3 normalView,tag;
  varying float scanY;
  uniform float seconds;
  void main(){
    vec3 n=normalize(normalView);
    float rim=pow(1.-clamp(abs(n.z),0.,1.),2.);
    float key=.35+.55*max(0.,dot(n,normalize(vec3(-.6,.68,.43))))+.28*rim;
    float kind=floor(tag.r+.5);
    vec3 col=mix(vec3(.18,.48,.62),vec3(.85,.96,.93),key);
    if(kind==9. || kind==4.) col=vec3(.18,.61,.68)*(.63+key*.42);
    if(kind==7.) col=vec3(.5,.31,.31)*(.41+.48*key);
    if(kind==8.) col*=vec3(.86,.95,1.);
    if(kind==2.) col=mix(vec3(.76,.035,.075),vec3(1.,.51,.30),key*key)+.064*cos(seconds*5.8);
    if(kind==3.) col=mix(vec3(.42,.12,.19),vec3(1.,.53,.39),key);
    #ifdef ORGAN
      if(kind!=2. && kind!=3.)discard;
      gl_FragColor=vec4(col,kind==2.?.88:.51);
    #else
      gl_FragColor=vec4(col*(.837+.12*tag.g+.064*tag.b),1.);
    #endif
  }`
const veil=`
  varying vec3 normalView;
  varying float scanY;
  uniform float seconds,unit;
  void main(){
    vec3 n=normalize(normalView);
    float rim=pow(1.-abs(n.z),2.6);
    float shine=.33+.34*max(0.,dot(n,normalize(vec3(-.3,.86,.48))));
    float scan=.5+.5*cos(scanY/unit*142.+seconds*1.1);
    float k=.063+.47*rim+scan*.046+shine*.058;
    gl_FragColor=vec4(.059+.32*rim,.58+.32*rim,.73+.27*rim,k);
  }`
const backdrop=`
  varying vec2 coord;
  uniform vec2 size,centre;
  void main(){
    vec2 p=(coord*size-centre)/size.y;
    float d=length(p);
    vec2 uv=mod(p*16.+.5,1.)-.5;
    float dotGrid=1.-smoothstep(.007,.033,length(uv));
    vec2 w=abs(uv)/max(fwidth(p*16.),vec2(.001));
    float line=1.-smoothstep(.0,.93,min(w.x,w.y));
    vec3 color=mix(vec3(.052,.194,.226),vec3(.018,.072,.089),smoothstep(.0,.74,d));
    color+=vec3(.41,.81,.94)*(.033*line+.178*dotGrid);
    gl_FragColor=vec4(color,1.);
  }`
const flat=`
  varying vec2 coord;
  void main(){coord=uv;gl_Position=vec4(position.xy,.99999,1.);}
`
const marker=`
  varying vec2 xy;
  void main(){
    float r=length(xy),glow=exp(-r*r*5.);
    float edge=1.-smoothstep(.47,.54,r);
    float ring=edge*smoothstep(.39,.46,r);
    float dot=1.-smoothstep(.12,.17,r);
    gl_FragColor=vec4(mix(vec3(1.,.61,.12),vec3(1.,1.,.89),dot),
      clamp(dot+ring+.38*glow,0.,1.));
  }`

export class Inspection{
  constructor(item,shot,material){
    this.scene=new T.Scene()
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.01,180)
    this.owned=[]
    this.frame=shot
    const d=createDinosaur(item.kind,!!item.rare,material)
    this.d=d
    const {mesh}=d,cast=internalCast(d)
    this.readable=unpackPose(mesh,shot.pose)
    if(!this.readable)return
    this.scene.add(mesh)
    mesh.computeBoundingBox()
    mesh.frustumCulled=mesh.castShadow=mesh.receiveShadow=false
    const box=mesh.boundingBox
    this.center=box.getCenter(v3());this.dim=box.getSize(v3())
    this.unit=cast.unit
    const start=this.start=v3(...shot.start),end=this.end=v3(...shot.end)
    const dir=this.direction=end.clone().sub(start).normalize()
    this.side=dir.x>.01?-1:1
    this.angle=this.side*(Math.PI*.5-.48*(dir.z>0?1:-1)*Math.abs(dir.x))
    this.skin=false;this.close=false
    const own=item=>{this.owned.push(item);return item}
    const uniforms=this.uniforms={seconds:{value:0},unit:{value:this.unit},size:{value:new T.Vector2()},centre:{value:new T.Vector2()}}
    const layer=(code,settings={})=>own(new T.ShaderMaterial({
      vertexShader:vertex,fragmentShader:code,uniforms,vertexColors:true,toneMapped:false,...settings
    }))
    const bg=new T.Mesh(own(new T.PlaneGeometry(2,2)),layer(backdrop,{
      vertexShader:flat,vertexColors:false,depthTest:false,depthWrite:false
    }))
    bg.frustumCulled=false;bg.renderOrder=-5
    this.scene.add(bg)
    const add=(g,mat,n)=>{
      const other=new T.SkinnedMesh(g,mat)
      other.bind(mesh.skeleton,mesh.bindMatrix)
      other.frustumCulled=false;other.renderOrder=n
      this.scene.add(other)
      return other
    }
    this.inside=[
      add(cast.geometry,layer(bones),1),
      add(organs(cast),layer(bones,{transparent:true,defines:{ORGAN:1},depthFunc:T.GreaterDepth,depthWrite:false}),2),
      add(mesh.geometry,layer(veil,{depthWrite:false,transparent:true,depthTest:false}),3)
    ]
    const key=new T.DirectionalLight(0xfff0ce,2.52),rim=new T.DirectionalLight(0xb7eaff,3.8)
    key.position.set(6,7,5);rim.position.set(-5,5,-4)
    this.scene.add(key,rim,new T.HemisphereLight(0xe4f6ff,0xd1b780,1.78))
    // A three-dimensional ray in the recorded pose. The narrow, bright
    // segment runs from the visible surface to the site used for scoring.
    const wire=(a,b,color,width,alpha,n)=>{
      const vec=b.clone().sub(a)
      const geo=own(new T.CylinderGeometry(1,1,1,12))
      const mat=own(new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,depthTest:false,opacity:alpha}))
      const line=new T.Mesh(geo,mat)
      line.position.lerpVectors(a,b,.5)
      line.quaternion.setFromUnitVectors(v3(0,1,0),vec.clone().normalize())
      line.scale.set(width,Math.max(.00001,vec.length()),width)
      line.renderOrder=n;this.scene.add(line)
      return line
    }
    this.lines=[]
    for(let i=0;i<8;i++){
      const a=start.clone().addScaledVector(dir,-this.unit*(i*.31+.045))
      const b=a.clone().addScaledVector(dir,-.197*this.unit)
      this.lines.push(wire(a,b,0xffca50,.015*this.unit,.98-.08*i,5))
    }
    this.path=[
      wire(start,end,0xff890e,.061*this.unit,.31,5),
      wire(start,end,0xffda73,.024*this.unit,1,6)
    ]
    this.dot=new T.Mesh(own(new T.PlaneGeometry(1,1)),layer(marker,{vertexShader:`
      varying vec2 xy;
      void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      transparent:true,vertexColors:false,depthTest:false,depthWrite:false}))
    this.dot.renderOrder=10;this.scene.add(this.dot)
    this.replayTime=null
    const crystal=own(new T.OctahedronGeometry(1))
    const amber=own(new T.MeshBasicMaterial({color:0xffbf39,transparent:true,opacity:.91,depthWrite:false,depthTest:false}))
    const rimLight=own(new T.LineBasicMaterial({color:0xfff1b1,depthWrite:false,depthTest:false,transparent:true}))
    this.crystal=new T.Mesh(crystal,amber)
    this.crystal.quaternion.setFromUnitVectors(v3(0,0,1),dir)
    this.crystal.renderOrder=8
    const facets=new T.LineSegments(own(new T.EdgesGeometry(crystal)),rimLight)
    facets.renderOrder=9
    this.crystal.add(facets)
    this.scene.add(this.crystal)
  }
  dispose(){
    this.d.mesh.skeleton.dispose()
    for(const x of this.owned)x.dispose()
  }
  setPath(k=1){
    const len=Math.max(.00001,this.start.distanceTo(this.end)*k)
    for(const m of this.path){
      m.position.lerpVectors(this.start,this.end,k*.5)
      m.scale.y=len
    }
  }
  draw(room,bounds,photo,dt=0){
    const r=room.g.renderer,cam=this.camera,w=innerWidth,h=innerHeight
    const bw=photo?w:bounds.width,bh=photo?h:bounds.height
    const cx=photo?w*.5:bounds.x+bw*.5,cy=photo?h*.5:bounds.y+bh*.5
    const target=this.close?this.start.clone().lerp(this.end,this.skin?0:.78):this.center
    const big=Math.max(this.dim.z,this.dim.x)
    const full=Math.min(bw/(big*1.145),bh/(this.dim.y*1.38+this.dim.x*.32))
    const ppm=room.zoom*(this.close?Math.max(1.37*full,Math.min(bw/(5*this.unit),bh/(3.63*this.unit))):full)
    cam.left=-cx/ppm;cam.right=(w-cx)/ppm;cam.top=cy/ppm;cam.bottom=(cy-h)/ppm
    const up=room.tilt,a=room.yaw
    cam.position.set(Math.sin(a)*Math.cos(up),Math.sin(up),Math.cos(a)*Math.cos(up))
    cam.position.multiplyScalar(55).add(target);cam.lookAt(target)
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    this.uniforms.seconds.value=room.t
    this.uniforms.size.value.set(w,h);this.uniforms.centre.value.set(cx,h-cy)
    this.d.mesh.visible=this.skin
    for(const m of [...this.inside,...this.path])m.visible=!this.skin
    const anchor=this.skin?this.start:this.end
    let pulse=0
    // Replay the saved segment in the original pose, without advancing the
    // world clock, firing a new projectile or touching the player's profile.
    if(this.replayTime!=null){
      this.replayTime+=dt
      const age=this.replayTime
      if(age>=1.94){
        this.replayTime=null
        this.setPath()
        room.syncButtons()
      }else{
        const k=smooth(.82,1.56,age)
        this.crystal.position.lerpVectors(this.start,this.end,k)
        if(age<.82)this.crystal.position.addScaledVector(this.direction,-2.39*this.unit*(1-age/.82))
        const radius=Math.max(4.5/ppm,this.unit*.053)*smooth(0,.1,age)*smooth(1.71,1.55,age)
        this.crystal.scale.set(radius,radius,radius*3.1)
        this.setPath(k)
        pulse=smooth(1.44,1.59,age)*smooth(1.93,1.59,age)
      }
    }
    this.crystal.visible=this.replayTime!=null
    this.dot.visible=this.replayTime==null||this.replayTime>1.46
    this.dot.position.copy(anchor)
    this.dot.scale.setScalar((50+4*Math.sin(room.t*5)+pulse*44)/ppm)
    this.dot.quaternion.copy(cam.quaternion)
    r.info.reset();r.setRenderTarget(null);r.render(this.scene,cam)
    const pin=room.g.ui.layer.querySelector('.hitPin')
    if(!photo&&pin){
      const xy=anchor.clone().project(cam),x=w*(xy.x+1)*.5,y=h*(1-xy.y)*.5
      pin.hidden=!this.dot.visible||x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom
      const ax=x<cx?1:-1
      pin.classList.toggle('west',ax<0)
      pin.classList.toggle('low',y<bounds.top+76)
      pin.style.left=x+'px';pin.style.top=y+'px'
    }
  }
}
