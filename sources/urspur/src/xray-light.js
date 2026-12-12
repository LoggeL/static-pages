import * as T from 'three'
import {v3} from './math.js'

// All coordinates here are expressed relative to the dinosaur. Distance
// fields follow its actual three-dimensional pose, including the pulse.
const common=`
  uniform float t, unit, reach, blast, radius, aspect;
  uniform vec3 contact, centre, star, pathDir, inspect;
  float sat(float x){return clamp(x,0.,1.);}
  // Carry some of the impulse through an overlying plate or jaw. This axis is
  // frozen at impact so the pattern stays in place during the final orbit.
  vec3 stressField(vec3 offset){
    float facing=max(0.,dot(offset,inspect));
    return offset-inspect*min(facing,2.4)*.892;
  }
  float sq(float x){return x*x;}
  float wave(float x,float w){return exp(-sq(x/w));}
  float pop(){
    return exp(-max(0.,t-1.153)*3.19)*smoothstep(1.087,1.173,t);
  }
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float mottling(vec3 p){
    vec3 l=floor(p),u=fract(p);u*=u*(3.-2.*u);
    vec2 k=l.xy+l.z*vec2(67.,113.);
    vec2 m=k+vec2(67.,113.);
    float a=mix(mix(hash(k),hash(k+vec2(1.,0.)),u.x),mix(hash(k+vec2(0.,1.)),hash(k+1.),u.x),u.y);
    float b=mix(mix(hash(m),hash(m+vec2(1.,0.)),u.x),mix(hash(m+vec2(0.,1.)),hash(m+1.),u.x),u.y);
    return mix(a,b,u.z);
  }
`
const vary=`
  varying vec3 vNorm,vEye,vLocal,vBase,vInk;
  varying float variation,vDepth;
`
const castVertex=common+vary+`
  #include <common>
  #include <skinning_pars_vertex>
  void main(){
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vInk=color;
    vBase=position/unit;
    vLocal=transformed;
    vDepth=-(modelViewMatrix*vec4(transformed-contact,0.)).z/(unit*length(modelViewMatrix[0].xyz));
    variation=0.;
    #ifdef INSIDE
      vec3 r=stressField((transformed-centre)/radius);
      float pressure=exp(-dot(r,r)*3.2);
      float edgeWave=wave(length(r)-blast,.283);
      float timing=smoothstep(1.15,1.49,t);
      vec3 axis=normalize(vec3(.001)+r+pathDir*.132);
      float k=.51+.49*sin(color.b*95.);
      float offset=pressure*(.033+.158*k)*timing;
      offset+=edgeWave*.057*smoothstep(1.13,1.29,t)*exp(-blast*.46);
      transformed+=axis*radius*offset;
      variation=k*pressure*timing;
    #endif
    vNorm=normalMatrix*objectNormal;
    vec4 mv=modelViewMatrix*vec4(transformed,1.);
    vEye=-mv.xyz;
    gl_Position=projectionMatrix*mv;
  }
`
const outerFragment=common+vary+`
  void main(){
    vec3 n=normalize(vNorm),v=normalize(vEye);
    float rim=1.-sat(dot(n,v));
    float edge=rim*rim;
    float d=distance(vLocal,contact)/unit;
    float k=distance(vLocal,centre)/radius;
    float cut=smoothstep(-.19,.348,reach-d);
    float band=wave(d-reach,.038)+.45*wave(d-reach,.186);
    float grit=mottling(vBase*42.);
    float shine=mottling(vBase*14.);
    float yy=vLocal.y/unit;
    float ripple=yy+.0045*sin(vLocal.z/unit*59.)+.002*sin(vLocal.x/unit*91.);
    float scan=sin(ripple*166.+t*4.);
    float scanLine=pow(sat(scan),10.);
    float brine=.773+.139*grit+.146*shine;
    float sweep=wave(k-blast,.096)*smoothstep(1.149,1.28,t)*exp(-blast*.397);
    float lens=wave(d,.15+t*.59)*exp(-t*6.7);
    vec3 turquoise=vec3(.094,.784,1.);
    vec3 solar=vec3(1.,.317,.036);
    float key=sat(dot(n,normalize(vec3(-.41,.63,.24))));
    #ifdef OUTER
      vec3 cold=vec3(.012,.148,.209)*(.443+.757*brine)+turquoise*(.24*scanLine+.68*edge);
      float lum=dot(vInk,vec3(.21,.72,.07));
      cold+=turquoise*lum*.5;
      float alpha=cut*min(.932,.023+.031*shine+.028*scanLine+.082*rim+.736*pow(rim,2.819));
      cold+=vec3(.052,.227,.303)*key*brine;
      cold+=solar*sweep*1.6;
      float iris=wave(k,.426)*pop();
      alpha+=sweep*.204;
      cold+=vec3(1.,.581,.157)*(iris+band*1.25);
      alpha+=.52*band;
      gl_FragColor=vec4(cold,sat(alpha));
    #else
      vec3 ground=vInk*(.308+1.092*key+.137*rim)*(.734+.421*grit);
      ground+=vec3(.026,.191,.313)*edge;
      vec3 body=vec3(.003,.018,.043)*(.707+.711*shine)+.074*vec3(.014,.371,.594)*key;
      body+=turquoise*edge*(.083+rim*.255);
      body+=vec3(.051,.493,.709)*(.029*scanLine+.077*rim+.083*shine*edge);
      body*=brine*(.9+.5*dot(vInk,vec3(.21,.72,.07)));
      vec3 tint=mix(ground,body,cut);
      tint+=turquoise*(.312*band+.103*wave(d-reach,.339));
      tint+=solar*(.537*band+3.318*lens+.209*wave(k-blast,.398)*pop());
      gl_FragColor=vec4(tint,1.);
    #endif
  }
`
const castFragment=common+vary+`
  // A sparse crystal lattice. The expanding stress front separates
  // facets only around the centre of contact.
  float seam(vec3 p){
    vec2 a=floor(p.xy),b=fract(p.xy);
    float low=5.,high=5.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 o=vec2(float(i),float(j));
      vec2 k=o+a;
      vec2 dif=o+vec2(hash(k),hash(k+511.21))*.798+.101-b;
      float d=dot(dif,dif);
      if(d<low){high=low;low=d;}
      else if(d<high)high=d;
    }
    return sqrt(high)-sqrt(low);
  }
  void main(){
    float shellDistance=distance(vLocal,contact)/unit;
    float show=smoothstep(-.1,.531,reach-shellDistance);
    if(show<.003)discard;
    vec3 n=normalize(vNorm),view=normalize(vEye);
    float nv=sat(dot(n,view)),rim=pow(1.-nv,1.73);
    vec3 key=normalize(vec3(-.362,.69,.512));
    float nl=sat(dot(n,key));
    float sky=n.y*.46+.54;
    float spec=pow(sat(dot(normalize(key+view),n)),27.);
    float tag=vInk.x,id=vInk.z,level=vInk.y;
    float pigment=dot(cos(42.*vBase+2.*sin(vBase.yxz*16.)),vec3(.263,.424,.289));
    float cloud=mottling(vBase*17.64);
    float coral=mottling(vBase*74.+.26*pigment);
    float pores=mottling(vBase*178.897);
    float marrow=.533+.316*cloud+.17*coral+.103*pigment+.134*pores;
    float lattice=sin(vBase.z*59.+37.*cloud+id);
    vec3 ice=vec3(.272,.761,.947),teal=vec3(.028,.602,.935),ocean=vec3(.005,.051,.172);
    vec3 pearl=vec3(.921,.971,.903);
    vec3 warm=vec3(.997,.189,.026);
    vec3 c=vec3(0.);
    float organ=0.;
    if(tag<.5||abs(tag-8.)<.48||abs(tag-6.)<.48||abs(tag-5.)<.48){
      float frosted=.22+.697*sky;
      vec3 deep=mix(vec3(.039,.145,.22),vec3(.081,.363,.414),id);
      c=mix(deep,ice,.343*nv+.259*frosted);
      c=mix(c,pearl,.357*nl+.145*nv+.09*cloud);
      c*=.156+.726*nl+.167*sky;
      c+=teal*(.172*rim+.883*pow(1.-nv,5.));
      if(abs(tag-6.)<.48)c=mix(c,ocean,.298);
      if(abs(tag-8.)<.48)c*=vec3(1.087,1.027,.952);
      if(abs(tag-5.)<.48)c=mix(c,pearl,.16);
      float vein=pow(sat(.5+.5*sin(pigment*.744+cloud*27.+vBase.x*48.+coral*3.)),14.);
      c*=1.-.163*vein;
      c+=pearl*spec*.68;
    }else if(tag<1.5){
      c=mix(ocean,teal,.253+.384*nl)+.225*rim*ice+.151*spec*pearl;
    }else if(abs(tag-4.)<.48||tag>8.5){
      float w=sin(t*12.-vBase.z*6.+vBase.x*2.+vBase.y*3.);
      c=(tag>8.5?vec3(.099,.569,.73):vec3(1.,.188,.048))*(.613+.35*nl+.223*rim+.64*pow(sat(w),6.));
      c+=pearl*spec*.132;
    }else{
      organ=1.;
      vec3 deep=vec3(.032,.014,.078),light=vec3(.341,.051,.23),border=vec3(.516,.236,.689);
      if(tag<2.5){
        deep=vec3(.25,.008,.021);light=vec3(1.344,.095,.043);border=vec3(1.,.514,.173);
      }else if(tag>6.5){
        deep=vec3(.023,.026,.097);light=vec3(.099,.151,.407);border=vec3(.181,.372,.61);
      }
      float beat=.059+.145*pow(sat(sin(6.7*t+.031*id)),6.);
      float capillary=.136*pow(sat(lattice),12.);
      c=mix(deep,light,clamp(.142+.48*nl+.147*cloud+beat,0.,1.));
      c+=border*(.49*rim+.16*spec+capillary);
      c+=light*.1*marrow;
    }
    c*=level*marrow;
    // Near edges scatter white, while receding surfaces sink into a cool haze.
    float submerged=smoothstep(.03,1.489,vDepth);
    float grazing=.27+.73*pow(1.-nv,1.8);
    c=mix(c,ocean*1.169+c*vec3(.131,.268,.319),submerged*(1.-.683*organ));
    c+=vec3(.004,.118,.23)*submerged*grazing;
    c+=teal*wave(vDepth,.616)*rim*.203;
    vec3 r=(vLocal-centre)/radius;
    float d=length(stressField(r));
    float spark=distance(star,vLocal)/radius;
    float orange=pop(),front=wave(d-blast,.154);
    float stress=exp(-d*d*1.77)*smoothstep(1.112,1.467,t);
    if(stress>.053){
      vec3 q=r*6.385;
      q.xy+=vec2(.31,-.23)*q.z+.08*sin(q.zy*5.);
      q.x+=q.y*.681;
      float crack=seam(q);
      if(crack<.042*stress&&variation>.037)discard;
      c*=1.-.86*stress*(1.-smoothstep(.0,.08,crack));
      c+=vec3(2.84,.616,.076)*stress*wave(crack-.048*stress,.016);
    }
    // Light passes under neighboring edges and comes back through the cast.
    float heat=wave(spark,.179)*1.421*sat(1.-(t-1.23)*1.084)+wave(spark,.732)*.087;
    heat+=front*smoothstep(1.124,1.323,t)*exp(-d*.53)*1.333;
    heat+=orange*(2.62*wave(d,.282)+.274*wave(d,1.482));
    heat+=.641*wave(d,.624)*smoothstep(1.16,1.552,t);
    float away=1.-smoothstep(1.8,5.4,shellDistance);
    c=mix(c*.63+ocean*.16,c,away);
    c*=mix(vec3(1.),vec3(.99,.351,.156),sat(heat*1.952));
    c+=(warm*heat+vec3(1.,.622,.133)*max(0.,heat-1.24)*.811);
    c+=teal*(.263+.22*rim)*wave(shellDistance-reach,.482);
    gl_FragColor=vec4(c,show);
  }
`
const screenVertex=`
  varying vec2 coord;
  void main(){
    coord=position.xy;
    gl_Position=vec4(position.xy,1.,1.);
  }`
const backdrop=common+`
  varying vec2 coord;
  void main(){
    vec2 p=coord*vec2(aspect,1.);
    float d=length(p);
    vec3 b=mix(vec3(.015,.074,.115),vec3(.001,.006,.02),smoothstep(.0,1.473,d));
    float dotGrid=length(fract(p*12.)-.5);
    float grid=1.-smoothstep(.028,.057,dotGrid);
    float edge=pow(sat(abs(coord.x)*abs(coord.y)),.8);
    float fleck=hash(floor(gl_FragCoord.xy));
    float flash=exp(-7.3*t)*wave(d,.856)+pop()*.137*wave(d,.803);
    b+=vec3(1.,.49,.136)*flash;
    b+=vec3(.071,.386,.539)*grid*.095;
    b*=.911+.142*fleck-.421*edge;
    gl_FragColor=vec4(b,.649+.283*smoothstep(0.,.311,t)+.045*edge);
  }
`
export function xrayMaterials(){
  const u={t:0,unit:1,reach:0,blast:0,radius:1,aspect:1,contact:v3(),centre:v3(),star:v3(),pathDir:v3(),inspect:v3()}
  const uniforms=Object.fromEntries(Object.entries(u).map(([k,value])=>[k,{value}]))
  function layer(vertexShader,fragmentShader,options={}){
    return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:true,depthTest:true,toneMapped:false,...options})
  }
  const screen=layer(screenVertex,backdrop,{depthFunc:T.AlwaysDepth})
  const clear=layer(screenVertex,'void main(){gl_FragColor=vec4(0.);}',{colorWrite:false,depthFunc:T.AlwaysDepth})
  const back=layer(castVertex,outerFragment,{vertexColors:true})
  const skeleton=layer(castVertex,castFragment,{vertexColors:true,defines:{INSIDE:1}})
  const mask=layer(castVertex,'void main(){gl_FragColor=vec4(0.);}',{vertexColors:true,colorWrite:false})
  const sheen=layer(castVertex,outerFragment,{vertexColors:true,defines:{OUTER:1},depthFunc:T.EqualDepth,depthWrite:false})
  const ambient=layer(castVertex,common+vary+`
    void main(){
      if(reach-distance(vLocal,contact)/unit<.143)discard;
      gl_FragColor=vec4(0.);
    }
  `,{defines:{INSIDE:1},vertexColors:true,colorWrite:false})
  return {uniforms,screen,clear,back,skeleton,mask,sheen,ambient}
}
