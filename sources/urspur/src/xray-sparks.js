import * as T from 'three'
import {TAU,rand,v3,smooth} from './math.js'
import {shard} from './crystal.js'

// The crystal, its wake and the burst share one curved path in the frozen
// model's space. The head leaves the exact point where the fly-by ended.
const common=`
  uniform float t,unit,reach,blast,radius,aspect,spindle;
  uniform vec3 contact,centre,star,pathDir;
  float sat(float x){return clamp(x,0.,1.);}
  float sq(float x){return x*x;}
  float wave(float x,float w){return exp(-sq(x/w));}
  float impact(){return max(0.,t-1.15);}
  vec3 start(){return contact-.5*spindle*pathDir;}
  vec3 arc(float u){
    vec3 a=start(),b=contact+pathDir*(.39*distance(contact,centre));
    if(u<0.)return a+pathDir*u*distance(centre,a);
    return mix(mix(a,b,u),mix(b,centre,u),u);
  }
  mat3 basis(vec3 aim){
    vec3 a=normalize(aim);
    vec3 b=normalize(cross(a,abs(a.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.)));
    return mat3(b,cross(a,b),a);
  }
  mat2 rotate2(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
`
// A soft camera-facing glow, with two narrow anamorphic streaks. Because the
// centre is a 3D point its position follows the turn of the camera naturally.
const haloV=common+`
  varying vec2 coord;
  void main(){
    coord=position.xy;
    float r=max(radius*1.034,spindle*1.77);
    vec4 v=modelViewMatrix*vec4(star,1.);
    v.xy+=position.xy*r*vec2(1.643,1.);
    gl_Position=projectionMatrix*v;
  }
`
const haloF=common+`
  varying vec2 coord;
  void main(){
    vec2 p=coord*vec2(1.643,1.);
    float d=length(p);
    float f=exp(-impact()*5.32)*smoothstep(1.062,1.159,t)+exp(-t*14.)*.61;
    float tail=exp(-impact()*3.24);
    float a=atan(p.y,p.x);
    float ghost=wave(d,.15)+.417*wave(d,.285)+.152*wave(d,.544);
    float glow=wave(d,.049)*.073+.124*ghost;
    float rays=pow(abs(sin(a*6.99+3.*sin(a*15.+.026*t))),7.);
    float line=wave(p.y,.0034)*wave(p.x,.73)+.284*wave(p.y,.025)*wave(p.x,.874);
    float diag=wave(p.y-p.x*.497,.0043)*wave(d,.414);
    glow+=line*(.055+.796*f)+diag*f*.24;
    glow+=f*(ghost+1.052*wave(d,.12)+.14*rays*wave(d,.524));
    vec3 tint=mix(vec3(1.,.215,.018),vec3(1.37,.822,.307),wave(d,.102));
    tint+=vec3(.236,.137,.072)*f;
    gl_FragColor=vec4(tint*glow*tail,1.);
  }
`

// The wake is made of a translucent core and rotating filaments. Width is in
// dinosaur coordinates. Cross-sections turn toward the camera individually.
function wakeGeometry(){
  const p=[],idx=[],rows=60
  for(let j=0;j<7;j++){
    const k=j*(rows+1)*2
    for(let i=0;i<=rows;i++){
      const u=i/rows
      p.push(u,-1,j,u,1,j)
      if(i){
        const n=k+i*2
        idx.push(n-2,n-1,n,n,n-1,n+1)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setIndex(idx)
  return geo
}
const wakeV=common+`
  varying vec3 atlas;
  void main(){
    float s=position.x;
    float k=position.z;
    float u=min(1.,t/1.15)-s*(.87+.77*spindle/distance(start(),centre));
    vec3 p=arc(u),dir=p-arc(u-.01);
    float radius=s*(.096+.148*s);
    float width=position.z<.5?.22:.012;
    float phi=k*2.39996+9.4*u-2.7*t;
    vec3 bias=basis(dir)*vec3(cos(phi),sin(phi),0.);
    if(k>.5)p+=bias*radius*spindle*(.62+sin(s*2.84+k)*.481);
    vec4 eye=modelViewMatrix*vec4(p,1.);
    vec3 tangent=(modelViewMatrix*vec4(normalize(dir),0.)).xyz;
    vec3 side=normalize(cross(tangent,eye.xyz));
    float scale=length(modelViewMatrix[0].xyz);
    eye.xyz+=side*position.y*spindle*width*scale*(1.-s*.633);
    atlas=position;
    gl_Position=projectionMatrix*eye;
  }
`
const wakeF=common+`
  varying vec3 atlas;
  void main(){
    float s=atlas.x;
    float root=wave(atlas.y,.67);
    float bright=atlas.z<.5?1.19*root+.933*wave(atlas.y,.144):root*.885;
    float flicker=.819+.181*sin(26.*s+atlas.z-7.5*t);
    float scatter=pow(sat(1.-s),1.4)*smoothstep(.026,.143,s);
    float tail=1.-smoothstep(1.17,1.771,t);
    vec3 c=mix(vec3(1.,.117,.01),vec3(1.61,.704,.091),exp(-3.2*s));
    gl_FragColor=vec4(c*(bright*flicker*scatter*tail),1.);
  }
`


// One geometry holds a spray of little asymmetric prisms. The large ones
// tumble slowly while tiny glints race along the spreading wave.
function shardsGeometry(){
  const p=[],seed=[],flight=[],r=rand(7057)
  const tip=[0,0,.687],base=[-.14,.13,-.313],a=[.221,0,-.116],b=[-.17,.177,-.06],c=[-.107,-.199,.035]
  for(let i=0;i<241;i++){
    const tilt=r()*2-1,spin=r()*TAU,rho=Math.sqrt(1-tilt*tilt)
    const v=[rho*Math.cos(spin),rho*Math.sin(spin),tilt]
    const kind=i<52?0:i<146?1:2
    const id=[r(),r(),r(),kind]
    for(const k of [tip,a,b,tip,b,c,tip,c,a,base,b,a,base,c,b,base,a,c]){
      p.push(...k);seed.push(...id);flight.push(...v)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seed,4))
  geo.setAttribute('flight',new T.Float32BufferAttribute(flight,3))
  geo.computeVertexNormals()
  return geo
}
const shardsV=common+`
  attribute vec4 seed;
  attribute vec3 flight;
  varying vec3 tint;
  varying float fade;
  void main(){
    bool contactSpark=seed.w>1.5;
    bool glint=seed.w>.5;
    float j=seed.x,k=seed.y,l=seed.z;
    float when=contactSpark?.072*l:1.15+.132*l*l;
    float age=max(0.,t-when);
    float velocity=contactSpark?.284+.684*j:.421+.924*j;
    float decay=glint?3.475:2.021;
    float distance=(1.-exp(-age*decay))*velocity*(glint?1.653:1.012);
    float size=glint?.036+.057*l:.033+.195*k*k;
    vec3 n=normal,p=position;
    if(glint){
      p.xy*=.14+.27*j;
      p.z*=.31+2.3*exp(-age*6.);
    }else{
      mat2 spin=rotate2(k*16.+age*(4.+12.*l));
      p.zy=spin*p.zy;n.zy=spin*n.zy;
      spin=rotate2(j*52.+age*(8.-11.*j));
      p.xy=spin*p.xy;n.xy=spin*n.xy;
    }
    vec3 centrePos=contactSpark?contact:centre;
    vec3 dir=normalize(flight+(contactSpark?-.756:.282)*pathDir);
    mat3 frame=basis(dir);
    float life=glint?(.73+.87*l)*(contactSpark?.683:1.):1.814+.67*j;
    fade=step(when,t)*(1.-smoothstep(life*.17,life,age));
    float scale=contactSpark?mix(spindle,radius,.278):radius;
    vec3 loc=dir*(distance+.014*j)+frame*p*(size*fade);
    loc.y-=age*age*(glint?.054:.235)*(.654+.83*j);
    vec3 vNorm=normalize(normalMatrix*frame*n);
    vec4 v=modelViewMatrix*vec4(centrePos+loc*scale,1.);
    float key=sat(dot(vNorm,normalize(vec3(-.351,.725,.628))));
    float rim=1.-abs(dot(normalize(v.xyz),vNorm));
    vec3 ice=mix(vec3(.047,.256,.392),vec3(.923,1.21,1.38),.088+.753*key+.127*rim);
    vec3 copper=mix(vec3(.822,.113,.016),vec3(2.7,.904,.164),.233+key*.69);
    tint=mix(ice,copper,exp(-2.41*age)*.94);
    if(glint)tint=vec3(2.13,.572,.113)*(1.+2.5*l);
    if(glint&&l<.288)tint=vec3(.25,1.283,1.69);
    tint*=1.+.287*sin(k*31.+age*15.);
    gl_Position=projectionMatrix*v;
  }
`
const shardsF=`
  varying vec3 tint;
  varying float fade;
  void main(){
    if(fade<.003)discard;
    gl_FragColor=vec4(tint,fade);
  }
`
export function createSparks(group,uniforms,env={}){
  uniforms.spindle={value:1}
  function add(geometry,vert,frag,order,glow=false){
    const material=new T.ShaderMaterial({
      uniforms,vertexShader:vert,fragmentShader:frag,transparent:true,toneMapped:false,
      depthWrite:!glow,depthTest:!glow,side:glow?T.DoubleSide:T.FrontSide,
      blending:glow?T.AdditiveBlending:T.NormalBlending
    })
    material.forceSinglePass=true
    const object=new T.Mesh(geometry,material)
    object.renderOrder=order
    object.frustumCulled=false
    group.add(object)
    return object
  }
  // Continue the flight with the very same faceted crystal and spin.
  const am={t:{value:1},night:{value:0},sun:{value:env.sunDir||v3(.55,.82,.16).normalize()},
    hot:{value:v3(1.34,.561,.074)},rim:{value:v3(.604,.058,.009)}}
  const gem=shard(am)
  gem.material.transparent=true
  gem.material.toneMapped=false
  gem.renderOrder=8
  gem.frustumCulled=false
  group.add(gem)
  const back=v3(),right=v3(),up=v3(),basis=new T.Matrix4()
  const spray=add(shardsGeometry(),shardsV,shardsF,9)
  const plume=add(wakeGeometry(),wakeV,wakeF,10,true)
  const glow=add(new T.PlaneGeometry(2,2),haloV,haloF,11,true)
  return function(t,source,control,end){
    gem.visible=t<1.368
    if(gem.visible){
      const k=Math.min(1.,t/1.15)
      am.t.value=1.+t/1.3
      am.night.value=1.-(env.daylight?.value??1)
      back.copy(source).lerp(control,k).sub(right.copy(control).lerp(end,k)).normalize()
      right.set(back.z,0,-back.x)
      if(right.lengthSq()<.0001)right.set(1,0,0)
      right.normalize()
      up.crossVectors(back,right)
      gem.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,back))
      gem.rotateZ(9.41*am.t.value+.343)
      gem.position.copy(uniforms.star.value)
      gem.scale.setScalar(uniforms.spindle.value/.18*(1.-smooth(1.13,1.368,t)))
    }
    spray.visible=t>0
    plume.visible=t<1.772
    glow.visible=t<2.649
  }
}
