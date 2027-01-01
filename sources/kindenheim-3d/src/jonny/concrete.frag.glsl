#include <map_fragment>
    #ifdef USE_MAP
    float metres=vMapUv.y*3.28;
    float joint=abs(fract(metres/3.28+.5)-.5)*3.28;
    float aa=max(fwidth(metres),.0025);
    float band=(1.-smoothstep(.008,.015+aa,joint))*.45*min(1.,.023/aa);
    float streak=.032*cos(vMapUv.x*20.55)+.016*sin(metres*.59);
    diffuseColor.rgb*=1.+streak-band;
    #endif
