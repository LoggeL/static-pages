// Append this GLSL declaration before main(). Call from #include
// <normal_fragment_maps> after computing relief and before surfaceGradient:
// plumage(vDermis, diffuseColor.rgb, roughnessFactor, relief);
export const plumeShader = `
void plumage(vec2 derm, inout vec3 pigment, inout float roughness, inout float relief) {
  if (derm.x >= 0.0) return;
  // A negative strength packs the span coordinate of a feather vane.
  float s=-derm.x-2.0, u=abs(s), t=derm.y;
  float shaft=1.-smoothstep(.014,.059+min(.92,fwidth(s)),u);
  float sweep=(.23-.142*t)*u+.028*u*u;
  float p=46.*(t-sweep)+.33*sin(13.*t+1.4*u)+.104*sin(43.*t+4.3*s);
  float crisp=1.-smoothstep(.19,.82,fwidth(p));
  float barb=(sin(6.283185*p)+.37*sin(14.03*p)+.22*cos(31.3*p))*crisp;
  float stripe=sin(37.*(t-.23*u)+1.2*sin(31.*t))*(1.-smoothstep(.07,.31,fwidth(t)));
  float sheen=(.85+.087*s+.15*barb+.065*stripe+.12*t)*(.95+.05*sin(8.*u));
  pigment*=sheen*(1.-.17*smoothstep(.57,1.,u));
  pigment+=vec3(.11,.084,.056)*shaft*(1.-.63*t)*crisp;
  roughness=.75-.098*shaft-.054*s+.024*barb;
  relief=.000192*barb+.00112*shaft+.0004*stripe;
}`
