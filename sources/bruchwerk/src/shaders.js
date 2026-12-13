export const prefix=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler2D;
precision highp sampler2DShadow;
`
export const screen=prefix+`
out vec2 uv;
void main(){
  uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`
const mv=`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 texcoord;
layout(location=3) in vec3 tint;
layout(location=4) in vec2 info;
uniform mat4 vp;
uniform highp sampler2D poses;
vec3 rotate(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
void pose(out vec4 base,out vec4 q){
  int i=int(info.x)*2;
  ivec2 at=ivec2(i&255,i>>8);
  base=texelFetch(poses,at,0);
  q=texelFetch(poses,at+ivec2(1,0),0);
}
`
export const shadowVS=prefix+mv+`
void main(){
  vec4 base,q;pose(base,q);
  vec3 world=rotate(q,position)+base.xyz;
  gl_Position=base.w<0.?vec4(2.,2.,2.,1.):vp*vec4(world,1.);
}`
export const depthFS=prefix+'void main(){}'
export const meshVS=prefix+mv+`
out vec3 world;
out vec3 N;
out vec2 uv;
flat out vec3 albedo;
flat out float state;
flat out int mat;
flat out float id;
uniform highp sampler2D canalGrid;
uniform bool hasCanal;
float tide(ivec2 p){
  return texelFetch(canalGrid,clamp(p,ivec2(0),textureSize(canalGrid,0)-1),0).r;
}
void main(){
  vec4 base,q;pose(base,q);
  N=rotate(q,normal);
  world=rotate(q,position)+base.xyz;
  albedo=tint*2.;
  uv=texcoord;
  mat=int(info.y);
  // Valley streams use the same material but have ordinary UVs, no
  // simulation grid. Never use them as indices into the pose texture.
  if(mat==24&&!hasCanal)uv=vec2(0.);
  if(mat==24&&hasCanal){
    ivec2 at=ivec2(texcoord);
    vec2 wave=texelFetch(canalGrid,at,0).rg;
    float dx=tide(at-ivec2(1,0))-tide(at+ivec2(1,0));
    float dz=tide(at-ivec2(0,1))-tide(at+ivec2(0,1));
    world.y+=wave.x;
    N=normalize(vec3(dx,1.8,dz));
    uv=wave;
  }
  state=base.w;
  id=info.x;
  gl_Position=base.w<0.?vec4(2.,2.,2.,1.):vp*vec4(world,1.);
}`
const color=`
uniform vec3 sun,eye;
uniform float daylight;
uniform sampler2D clouds;
uniform sampler2D hills;
uniform vec3 sunTint;
uniform vec3 airTint;
uniform float exposure,airScale;
const float pi=3.14159265;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
vec3 sky(vec3 d,float level){
  float u=atan(d.x,-d.z)*(.5/pi);
  float a=asin(clamp(d.y,-.999,.999));
  vec3 ambient=textureLod(clouds,vec2(.449+u,clamp((.5-max(.038,a+.071)/pi)*1.796,0.,.976)),level).rgb;
  vec3 mountain=textureLod(hills,vec2(.308+u,clamp((.5-(a+.062)*1.46/pi)*1.796,0.,.982)),level).rgb;
  float blue=smoothstep(.04,.21,mountain.b-mountain.r);
  vec3 air=mix(airTint,vec3(.39,.66,.85),smoothstep(.0,.68,a));
  float cloudMask=smoothstep(-.018,.133,a)*max(blue,smoothstep(.038,.189,a));
  vec3 base=mix(mountain*vec3(.51,.68,.78)+vec3(.02,.038,.06),ambient*vec3(1.18,1.28,1.29)+.103,cloudMask);
  base=mix(base,air,.23+.59*exp(-max(0.,a+.021)*11.));
  float highlight=max(0.,dot(d,sun));
  base=mix(base,vec3(.23,.33,.52)+base*.21,daylight*.64);
  return base+vec3(1.,.772,.51)*(pow(highlight,32.)*.42+pow(highlight,550.)*.88+pow(highlight,3100.)*2.);
}
vec3 film(vec3 x){
  x=max(x*exposure,vec3(0.));
  vec3 y=(x*(2.12*x+.096))/(x*(2.06*x+.764)+.136);
  return pow(clamp(y,0.,1.),vec3(.47));
}
vec3 air(vec3 rgb,vec3 d,float dist){
  dist*=airScale;
  float haze=1.-exp(-.012*max(0.,dist-32.)-.000002*dist*dist);
  float hot=pow(max(0.,dot(d,sun)),6.);
  return mix(rgb,airTint+sunTint*hot*.19,haze);
}
`
export const skyFS=prefix+color+`
in vec2 uv;out vec4 outColor;
uniform vec3 right,up,forward;
void main(){
  vec2 p=uv*2.-1.;
  vec3 dir=normalize(forward+p.x*right+p.y*up);
  outColor=vec4(sky(dir,0.),1.);
}`
export const meshFS=prefix+color+`
in vec3 world;
in vec3 N;
in vec2 uv;
flat in vec3 albedo;
flat in float state;
flat in int mat;
uniform highp sampler2D floorHeat;
uniform vec4 furnace;
flat in float id;
uniform mat4 lightVP;
uniform highp sampler2DArray maps;
uniform highp sampler2DArray norms;
uniform sampler2D atlas;
uniform sampler2DShadow shadows;
uniform float texel,localTexel;
uniform sampler2DShadow localShadows;
uniform mat4 localVP;
uniform float viewStress,simTime,clipY,clearSight;
uniform float detail;
uniform vec4 flash;
uniform vec3 flashColor;
out vec4 outColor;

vec3 mappedNormal(vec3 n,vec2 st,vec3 bump,float strength) {
  vec3 dp1=dFdx(world),dp2=dFdy(world);
  vec2 duv1=dFdx(st),duv2=dFdy(st);
  vec3 perp2=cross(dp2,n),perp1=cross(n,dp1);
  vec3 T=perp2*duv1.x+perp1*duv2.x;
  vec3 B=perp2*duv1.y+perp1*duv2.y;
  float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1.e-16));
  return normalize(n+(T*bump.x-B*bump.y)*strength*inv);
}
float farShade(vec3 n,float cosine){
  vec3 c=(lightVP*vec4(world+n*(.016+.02*(1.-cosine)),1.)).xyz*.5+.5;
  float edge=smoothstep(.43,.5,max(abs(c.x-.5),abs(c.y-.5)));
  if(edge>=1.||c.z>1.||c.z<0.)return 1.;
  float bias=.000095+.00018*(1.-cosine);
  c.z-=bias;
  float s=0.;
  float r=texel*(1.17+.8*(1.-cosine));
  s+=texture(shadows,c+vec3(-.84*r,-.63*r,0.));
  s+=texture(shadows,c+vec3(.63*r,-.84*r,0.));
  s+=texture(shadows,c+vec3(-.63*r,.84*r,0.));
  s+=texture(shadows,c+vec3(.84*r,.63*r,0.));
  if(detail>.5){
    s+=texture(shadows,c+vec3(.28*r,.35*r,0.));
    s+=texture(shadows,c+vec3(-.29*r,-.35*r,0.));
    s+=texture(shadows,c+vec3(.33*r,-.31*r,0.));
    s+=texture(shadows,c+vec3(-.33*r,.26*r,0.));
    s*=.5;
  }
  return mix(s*.25,1.,edge);
}
float shade(vec3 n,float cosine){
  if(localTexel<=0.)return farShade(n,cosine);
  vec3 c=(localVP*vec4(world+n*(.024+.04*(1.-cosine)),1.)).xyz*.5+.5;
  float edge=smoothstep(.372,.495,max(abs(c.x-.5),abs(c.y-.5)));
  if(edge>=1.||c.z<=.0||c.z>=1.)return farShade(n,cosine);
  c.z-=.000053+.000088*(1.-cosine);
  float r=localTexel*(.68+.46*(1.-cosine));
  float s=texture(localShadows,c+vec3(-r,-.44*r,0.))+
          texture(localShadows,c+vec3(.44*r,-r,0.))+
          texture(localShadows,c+vec3(-.44*r,r,0.))+
          texture(localShadows,c+vec3(r,.44*r,0.));
  return edge>0.?mix(s*.25,farShade(n,cosine),edge):.25*s;
}
float dirt(vec2 q){
  return texture(maps,vec3(q,3.)).r;
}
void main(){
  if(world.y<clipY)discard;
  vec3 view=eye-world;
  float dist=length(view);
  // Only decorative foreground can fade. Never hide a pickable object.
  if(id==0.&&mat!=24&&clearSight>0.&&world.y>.051){
    float limit=clearSight*(mat==14||mat==18?.86:.55);
    if(dist<limit&&dist<limit-2.4*hash(floor(gl_FragCoord.xy)))discard;
  }
  view/=max(.001,dist);
  vec3 n=normalize(N);
  if(dot(n,view)<0.)n=-n;
  vec3 geo=n;
  vec3 c=albedo;
  float rough=.82,metal=0.,shine=0.;
  // Keep the entire cutout path together. In WebKit, allowing discarded
  // atlas texels to fall through the general PBR path can leave black quads.
  if(mat==13||mat==14){
    vec4 stamp=texture(atlas,uv);
    if(stamp.a<.32)discard;
    vec3 surface=albedo*stamp.rgb;
    bool foliage=mat==14;
    vec3 normal=foliage?normalize(n+vec3(0.,1.4,0.)):n;
    float cosine=max(0.,dot(normal,sun));
    float diffuse=foliage?.14+cosine*.78:cosine;
    float lit=shade(geo,cosine);
    vec3 hemi=mix(vec3(.168,.141,.129),vec3(.39,.585,.818),normal.y*.5+.5);
    vec3 radiance=pow(max(surface,vec3(0.)),vec3(2.2))*(hemi*(.63-.1*daylight)+sunTint*diffuse*lit);
    outColor=vec4(air(film(radiance),-view,dist),1.);
    return;
  }
  bool facade=mat==20||mat==21||mat==22;
  bool glass=mat==10;
  vec2 pane=vec2(0.);
  float frame=0.,seed=0.,blind=0.;
  if(facade){
    // Infill uses rest coordinates so its mullions and roller blinds travel
    // with an individual panel. Thin profiles fade gracefully at distance.
    vec2 cells=vec2(uv.x/(mat==20?1.73:3.47),-uv.y/3.6);
    vec2 at=fract(cells),fw=min(vec2(.26),fwidth(cells)*.67);
    pane=floor(cells)+vec2(id*.79,.35);
    vec2 border=abs(at-.5);
    float margin=mat==20?.015:.147;
    vec2 size=mat==20?vec2(.484,.434):vec2(.353,.287);
    vec2 profile=smoothstep(size-fw-.006,size+fw+.006,border+vec2(0.,.051));
    seed=hash(pane+2.);
    float center=1.-smoothstep(.007,.018+fw.x,border.x);
    frame=max(profile.x,profile.y);
    if(mat!=20)frame=max(frame,center*.96);
    float top=1.-smoothstep(.006,.018+fw.y,abs(at.y-.61));
    frame=max(frame,top*.77);
    glass=frame<.5;
    blind=smoothstep(.86-seed*.45,.872-seed*.45,at.y)*step(.77,seed);
  }
  bool ground=mat==5||mat==15;
  if(mat<=8||mat==15||mat==18||mat==19){
    float index=mat==15?8.:mat==18?9.:mat==19?10.:float(mat);
    vec3 surface=texture(maps,vec3(uv,index)).rgb;
    vec2 sampleUV=uv;
    vec3 bump=texture(norms,vec3(sampleUV,index)).xyz*2.-1.;
    if(mat==18)surface*=.67+.78*dirt(uv*.72);
    if(ground){
      vec2 xy=world.xz;
      float wet=dirt(xy*.037+.8)*.7+dirt(xy*.087)*.3;
      float gravel=smoothstep(.31,.6,dirt(xy*.041))*smoothstep(4.,24.,length(xy));
      surface=mix(surface,texture(maps,vec3(xy*.143,6.)).rgb*.84,gravel*.9);
      float rim=smoothstep(.38,.433,wet)*.69;
      surface=mix(surface,surface*vec3(.69,.7,.71),rim);
      surface*=.67+.62*dirt(xy*.117);
      // Parallel tyre marks and patched aggregate at different scales.
      float track=abs(abs(xy.x+.13*xy.y-8.28+.025*xy.y*xy.y)-.93);
      surface*=1.-.19*(1.-smoothstep(.1,.22,track))*smoothstep(-2.,8.,xy.y);
      surface*=1.-.14*(1.-smoothstep(.088,.24,abs(abs(xy.y+.047*xy.x-12.8)-.96)));
      rough=mix(.92,.24,rim);
      shine=rim*.25;
      bump*=1.-rim*.83;
    }
    if(id>0.){
      float age=dirt(uv*vec2(1.2,.23)+.25);
      surface*=mix(.54,1.19,smoothstep(.086,.633,age));
      surface*=mix(.56,1.,smoothstep(.12,2.1,world.y+age*.61));
    }
    c*=surface;
    n=mappedNormal(n,sampleUV,bump,mat==2?1.38:ground?1.32:1.04);
    if(mat==2||mat==3){rough=.57;metal=.22;}
    if(mat==6)c*=.87+.34*hash(floor(uv*178.));
  }else if(facade){
    vec3 surface=texture(maps,vec3(uv*.333,mat==21?1.:4.)).rgb;
    float grime=texture(maps,vec3(uv*.19,3.)).r;
    if(glass){
      c=mat==20?albedo:vec3(.27,.39,.45);
      c*=.81+grime*.19;
      rough=.185;metal=.44;
    }else{
      c=mat==20?vec3(.192,.24,.254):c*surface*1.3;
      c*=.64+.5*grime;
      rough=.63;
    }
  }else if(mat==9||glass){
    float grime=texture(maps,vec3(uv*.78,3.)).r;
    float tex=texture(maps,vec3(uv*.5,0.)).r;
    c*=.63+grime*.40+tex*.226;
    metal=glass?.4:.41;
    rough=glass?.16:clamp(.27+grime*.51,.32,.71);
    if(!glass)c=mix(c,vec3(.34,.174,.075),.66*(1.-smoothstep(.083,.218,grime)));
  }else if(mat==25){
    // Hills beyond the city limits. World-space masks avoid visible tiling
    // high above the playing field, even when looking straight down.
    vec2 p=world.xz*.011;
    float forest=dirt(p*.29+vec2(.65,.32))*.47+dirt(p*.74)*.31+dirt(p*3.9)*.22;
    float ridge=smoothstep(.15,.43,1.-n.y+.34*forest);
    vec3 hill=mix(vec3(.123,.218,.153),vec3(.433,.469,.304),smoothstep(.21,.56,forest));
    hill=mix(hill,vec3(.319,.341,.341)*(.64+.93*forest),ridge);
    hill*=.59+.42*max(0.,dot(n,sun))+.14*ridge;
    float farHaze=smoothstep(245.,915.,dist);
    outColor=vec4(air(mix(hill,airTint,farHaze*.47),-view,dist),1.);
    return;
  }else if(mat==26){
    // Distant housing gets tiny bands of windows without more geometry.
    vec2 grid=uv/vec2(2.62,3.41);
    vec2 co=fract(grid);
    vec2 aa=min(vec2(.35),fwidth(grid)*.55);
    vec2 mask=1.-smoothstep(vec2(.315,.294)-aa,vec2(.323,.302)+aa,abs(co-.5));
    float lit=hash(floor(grid));
    vec3 window=mix(vec3(.116,.193,.233),vec3(.34,.441,.48),lit);
    c=mix(c,window,mask.x*mask.y*(1.-abs(n.y))*.84);
    c*=.77+.23*smoothstep(0.,8.,world.y);
  }else if(mat==24){
    vec2 st=world.xz*.091-vec2(.009,.058)*simTime;
    vec2 warp=texture(norms,vec3(st*.317,8.)).xy-.5;
    vec2 ripple=texture(norms,vec3(st+warp*.032,6.)).xy-.5;
    ripple+=.81*(texture(norms,vec3(st.yx*2.17+vec2(.042,-.13)*simTime,8.)).xy-.5);
    float roughWater=dirt(st*.87+warp*.043);
    n=normalize(n+vec3(ripple.x,0.,ripple.y)*(.63+uv.y));
    vec3 reflection=sky(reflect(-view,n),2.6);
    float wave=smoothstep(.09,.62,roughWater+.14*ripple.x+warp.y*.27);
    float foam=clamp(smoothstep(.63,.91,roughWater+.26*(ripple.x+ripple.y))*.45+uv.y*(.72+roughWater*1.76)+.54*abs(uv.x),0.,1.);
    float spec=pow(max(0.,dot(sun,reflect(-view,n))),93.);
    float lit=shade(geo,.85);
    vec3 water=mix(vec3(.033,.26,.285),vec3(.18,.463,.448),wave)*(.46+.62*lit);
    water=mix(water,reflection,.12+.46*pow(max(0.,1.-dot(view,n)),3.));
    water+=foam*vec3(.59,.58,.54)+spec*sunTint*.69;
    outColor=vec4(air(water,-view,dist),1.);
    return;
  }else if(mat==23){
    rough=.244;metal=.22;
  }else if(mat==12){
    float stripe=step(.49,fract(uv.x*5.-uv.y*.75));
    c=mix(c,vec3(.096,.109,.115),stripe);
    c*=.73+dirt(uv)*.58;
  }else if(mat==16){
    float noise=dirt(world.xz*.19);
    if(noise<.22)discard;
    c*=.61+noise*.69;
  }
  if(id>0.&&state>1.04&&viewStress<.5){
    float damage=state-1.;
    vec2 at=uv*1.4+id*.1657;
    vec2 g=fract(at),h=floor(at);
    float smallest=9.,second=9.;
    for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
      vec2 w=vec2(float(x),float(y));
      vec2 delta=w+vec2(hash(h+w),hash(h+w+76.2))-g;
      float d=dot(delta,delta);
      second=min(second,max(smallest,d));smallest=min(smallest,d);
    }
    c*=1.-.77*(1.-smoothstep(.0,.012+.042*damage,second-smallest))*smoothstep(.1,.56,damage);
  }
  float ndl=max(0.,dot(n,sun));
  float sunCos=max(0.,dot(geo,sun));
  float sunVis=shade(geo,sunCos);
  float nv=max(.0001,dot(n,view));
  vec3 H=normalize(sun+view);
  float nh=max(.0,dot(n,H)),vh=max(.0,dot(view,H));
  vec3 base=pow(max(c,vec3(.0)),vec3(2.2));
  vec3 f0=mix(vec3(.037),base,metal);
  float a=rough*rough,a2=a*a;
  float h=(nh*nh*(a2-1.)+1.);
  float D=a2/(pi*h*h+.0001);
  float k=(rough+1.)*(rough+1.)*.125;
  float G=.25/((nv*(1.-k)+k)*(ndl*(1.-k)+k));
  vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
  float occlusion=(.47+.53*smoothstep(-.05,1.15,world.y));
  vec3 hemi=mix(vec3(.168,.141,.129),vec3(.39,.585,.818),n.y*.5+.5);
  hemi*=.63-.1*daylight;
  vec3 radiance=(base*(1.-metal*.65)+D*G*F*1.37)*sunTint*ndl*sunVis;
  radiance+=base*hemi*occlusion;
  float fres=pow(max(0.,1.-nv),4.);
  vec3 refl=reflect(-view,n);
  if(glass){
    float fac=.57+fres*.4;
    vec3 reflection=sky(refl,1.8);
    float structure=smoothstep(-.15,.048,refl.y);
    vec3 color=mix(vec3(.095,.137,.16),reflection,structure);
    radiance=mix(base*.29+vec3(.008,.018,.024),color*color*vec3(.46,.79,.96),fac);
    radiance+=F*D*G*sunTint*ndl*sunVis*.62;
    radiance*=.52+.6*hash(vec2(id,id*.071));
    if(facade){
      float strand=floor((refl.x+refl.z)*24.+.5);
      float skyline=smoothstep(.0,.015,refl.y+.28-.31*hash(vec2(strand,.94)));
      vec3 reflected=mix(vec3(.027,.053,.074),reflection*reflection,skyline);
      vec3 tint=mat==20?albedo:vec3(.61,.78,.85);
      radiance=(.041+.35*reflected)*tint*tint*(.62+.54*seed)+radiance*.48;
      radiance=mix(radiance,vec3(.116,.139,.158)*(.68+.37*sunVis),blind*.64);
      if(seed>.961)radiance+=vec3(.27,.161,.064)*(.76+daylight);
      radiance*=1.-frame*.57;
    }
  }else if(shine>.012)radiance+=vec3(.24,.36,.48)*shine*(.4+2.*fres);
  else if(metal>.0)radiance+=vec3(.09,.147,.21)*(.22+fres)*smoothstep(-.1,.6,refl.y);
  if(mat==11)radiance+=c*c;
  vec3 df=flash.xyz-world;
  radiance+=flashColor*base*flash.w*(.14+max(0.,dot(n,normalize(df))))/(1.+dot(df,df));
  if(furnace.x>=0.){
    vec2 ctrl=world.x<0.?furnace.xy:furnace.zw;
    float dx=abs(world.x)-4.8;
    float stream=smoothstep(.03,5.,ctrl.y);
    float remaining=smoothstep(.0,3.8,ctrl.x);
    vec3 origin=vec3(dx,world.y-8.3,world.z+6.37);
    float vat=remaining*5.7/(.95+dot(origin,origin)*.81);
    vec3 chute=vec3(dx,world.y-3.85,world.z+2.7);
    float poolHeat=0.;
    if(world.y<3.6){
      ivec2 c=ivec2(world.x*5.+52.,(world.z+7.6)*5.);
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        ivec2 at=c+ivec2(i,j)*5;
        if(at.x>=0&&at.y>=0&&at.x<104&&at.y<96){
          vec4 melt=texelFetch(floorHeat,at,0);
          poolHeat+=min(1.,melt.w*7.)*.28;
        }
      }
    }
    float warm=vat+stream*17./(1.+dot(chute,chute))+poolHeat/(.39+world.y*world.y);
    radiance+=vec3(1.,.139,.008)*(.057+base)*warm;
  }
  vec3 result=film(radiance);
  if(viewStress>.5&&id>0.&&state>=1.){
    float stress=clamp(state-1.,0.,1.);
    vec3 heat=mix(vec3(.12,.74,.85),vec3(1.,.75,.12),smoothstep(.1,.7,stress));
    heat=mix(heat,vec3(1.,.084,.018),smoothstep(.66,.96,stress));
    result=mix(result,heat*(.25+.75*result),.84);
  }
  outColor=vec4(air(result,-view,dist),1.);
}`

export const aoFS=prefix+`
in vec2 uv;
out vec4 outColor;
uniform sampler2D depth;
uniform vec4 proj;
uniform vec2 res;
vec3 positionAt(vec2 tc){
  ivec2 pixel=ivec2(clamp(floor(tc*res+.01),vec2(0.),res-1.));
  tc=(vec2(pixel)+.5)/res;
  float d=texelFetch(depth,pixel,0).x;
  float z=proj.x*proj.y/(proj.y+d*(proj.x-proj.y));
  return vec3((tc*2.-1.)*proj.zw*z,-z);
}
void main(){
  vec3 p=positionAt(uv);
  if(p.z < -94.){outColor=vec4(1.);return;}
  vec2 inv=1./res;
  vec3 l=positionAt(uv-vec2(inv.x,0.)),r=positionAt(uv+vec2(inv.x,0.));
  vec3 d=positionAt(uv-vec2(0.,inv.y)),u=positionAt(uv+vec2(0.,inv.y));
  vec3 normal=normalize(cross(abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p,abs(d.z-p.z)<abs(u.z-p.z)?p-d:u-p));
  float angle=6.2831853*fract(52.982*.01*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))*100.);
  vec2 axis=vec2(cos(angle),sin(angle));
  float occ=0.;
  float radius=clamp(.65/-p.z*res.y/proj.w,5.,62.);
  for (int i=0;i<14;i++){
    float s=(float(i)+1.)*.07143;
    vec2 sampleUV=uv+axis*inv*(1.72+s*s*radius);
    vec3 v=positionAt(sampleUV)-p;
    float sq=dot(v,v)+.0001;
    occ+=max(0.,dot(normal,v)*inversesqrt(sq)-.073)*max(0.,1.-sq*.49);
    axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
  }
  outColor=vec4(vec3(clamp(1.-occ*(2.03/14.),.37,1.)),1.);
}`
export const postFS=prefix+`
in vec2 uv;
out vec4 outColor;
uniform sampler2D scene;
uniform sampler2D depth;
uniform sampler2D ao;
uniform vec2 inv;
uniform vec2 nearFar;
uniform float detail;
uniform float hit;
float eyeDepth(vec2 tc){
  float d=texture(depth,tc).r;
  return nearFar.x*nearFar.y/(nearFar.y+(nearFar.x-nearFar.y)*d);
}
float luma(vec3 x){return dot(x,vec3(.299,.587,.114));}
vec3 antialias(vec3 c){
  float w=luma(texture(scene,uv-vec2(inv.x,0.)).rgb),e=luma(texture(scene,uv+vec2(inv.x,0.)).rgb);
  float s=luma(texture(scene,uv-vec2(0.,inv.y)).rgb),n=luma(texture(scene,uv+vec2(0.,inv.y)).rgb);
  float m=luma(c);
  float lo=min(m,min(min(n,s),min(w,e))),hi=max(m,max(max(n,s),max(w,e)));
  if(hi-lo<max(.04,hi*.125))return c;
  vec2 dir=vec2(n-s,w-e);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.052),-3.5,3.5)*inv;
  vec3 a=.5*(texture(scene,uv-.24*dir).rgb+texture(scene,uv+.24*dir).rgb);
  vec3 b=.5*a+.25*(texture(scene,uv-.59*dir).rgb+texture(scene,uv+.59*dir).rgb);
  float y=luma(b);
  return mix(c,(y<lo||y>hi)?a:b,.73);
}
void main(){
  vec3 color=antialias(texture(scene,uv).rgb);
  float depth0=eyeDepth(uv);
  if(detail>.5&&depth0<94.){
    float occlusion=0.,weight=0.;
    for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){
      vec2 t=uv+vec2(float(i),float(j))*inv*1.52;
      float w=1./(.07+abs(eyeDepth(t)-depth0));
      occlusion+=texture(ao,t).r*w;weight+=w;
    }
    color*=pow(occlusion/weight,1.21);
  }
  float d=length((uv-.5)*vec2(.94,1.05));
  color=clamp((color-.445)*1.082+.447,0.,1.);
  color=mix(vec3(luma(color)),color,1.021);
  color*=1.-.43*smoothstep(.22,.86,d)*smoothstep(.0,.56,d);
  color+=vec3(.043,.023,-.01)*smoothstep(.42,.95,luma(color));
  color+=vec3(-.029,.009,.024)*(1.-smoothstep(.18,.56,luma(color)));
  color+=vec3(.046,.025,.004)*hit;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  outColor=vec4(color+(grain-.5)*.009,1.);
}`
