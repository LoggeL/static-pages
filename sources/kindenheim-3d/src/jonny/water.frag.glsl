varying vec3 wp;varying vec2 bank;
 uniform float tick,pond,mist,pool;uniform vec3 hz,zen,toSun;
 float seed(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float grain(vec2 p){vec2 i=floor(p),u=fract(p);u*=u*(3.-2.*u);
 return mix(mix(seed(i),seed(i+vec2(1,0)),u.x),mix(seed(i+vec2(0,1)),seed(i+vec2(1)),u.x),u.y);}
 void main(){
  vec3 eye=cameraPosition-wp;
  float d=length(eye);vec3 v=eye/max(.01,d);vec2 p=wp.xz;
  float t=tick*mix(1.,.51,pond),h=1.-smoothstep(20.,96.,d);
  float ca=grain(p*.47+vec2(-.12*t,.034*t));
  float cb=grain(p*vec2(3.2,5.6)+vec2(.39*t,-.58*t));
  float co=grain(p*vec2(7.5,15.)+vec2(-1.3*t,.24*t));
  vec2 slope=vec2(sin(dot(p,vec2(4.4,8.2))+ca*6.-t*1.54),sin(dot(p,vec2(-7.3,13.4))+cb*2.+t*1.87))*.031;
  slope+=vec2(cb-.5,co-.5)*vec2(.105,.18)*h;
  slope+=.021*vec2(sin(dot(p,vec2(1.81,-2.27))-t),sin(dot(p,vec2(2.8,1.57))+1.33*t));
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  float fres=pow(1.-clamp(dot(n,v),0.,1.),4.);
  vec3 r=reflect(-v,n);
  float sun=clamp(dot(r,toSun),0.,1.);
  vec3 reflection=mix(hz,zen,sqrt(max(r.y,0.)));
  float shallow=mix(1.-smoothstep(.05,1.04,bank.x+ca*.19),.04,pond);
  vec3 deep=mix(vec3(.021,.071,.061),vec3(.033,.087,.085),pond);
  vec3 bed=mix(deep,vec3(.128,.152,.096),shallow)*(.79+.38*ca+.21*(cb-.5));
  float leaves=smoothstep(.35,.68,grain(p*.26+r.xz*1.7)+.09*(co-.5));
  reflection=mix(reflection,vec3(.058,.093,.041),leaves*(1.-smoothstep(.0,.54,r.y))*.81);
  float glitter=smoothstep(-.21,.01,toSun.y)*(.19*pow(sun,60.)+.82*pow(sun,540.))*(.33+.67*h);
  if(pool>.5){
   float glow=.46+.54*toSun.y;
   float caustics=pow(abs(sin((p.x+.1*cb)*6.+ca*8.+t*.84)*cos(p.y*6.+co*1.1-t*.58)),8.);
   bed=mix(vec3(.016,.198,.257),vec3(.034,.371,.442),.51+.56*(ca-.45)+.39*(cb-.46))*glow+.029*caustics*smoothstep(-.21,.01,toSun.y);
   reflection=mix(reflection,hz,.32);
  }
  vec3 water=mix(bed*(.51+.59*toSun.y),reflection,.115+.48*fres+.08*(cb-.5));
  water+=vec3(1.,.91,.73)*glitter+vec3(.016,.023,.019)*(co-.5)*h;
  water=mix(hz,water,exp(-d*d*mist*mist));
  gl_FragColor=vec4(water,1.);
  #include <colorspace_fragment>
 }
