varying vec2 worldXZ;
 uniform highp sampler2DArray terrainAtlas;
 uniform sampler2D cells;
 uniform sampler2D drillMap;
 uniform vec2 origin;
 uniform float showCrops;
 vec3 leafColour(float c) {
  if(c<5.5)return vec3(.51,.60,.29); if(c<6.5)return vec3(.45,.55,.215);
  if(c<7.5)return vec3(.776,.656,.363);if(c<8.5)return vec3(.645,.543,.193);
  if(c<9.5)return vec3(.77,.646,.348);if(c<10.5)return vec3(.50,.50,.23);
  if(c<12.5)return vec3(.318,.465,.204);if(c<13.5)return vec3(.55,.54,.145);
  if(c<18.)return vec3(.78,.66,.36);return vec3(.399,.48,.21);
 }
 vec3 readCell(vec2 a,vec2 uv0,vec2 dx,vec2 dy,float farMix) {
  vec4 tap=floor(texture2D(cells,(a+.5)/1025.)*255.+.5);
  vec2 c=tap.rg;
  bool seeded=c.y>6.5 && showCrops>.5;
  float layer=seeded ? 5. : c.x;
  vec3 soil=textureGrad(terrainAtlas,vec3(uv0,layer),dx,dy).rgb;
  float crop=max(c.y,tap.a);
  if(!seeded && showCrops>.5) {
    if(tap.a>6.5)soil=mix(soil,vec3(.39,.335,.268),.70);
    if(crop>4.5) {
      vec3 tint=leafColour(crop)*(.94+.26*(soil.g-.4));
      soil=mix(soil,tint,crop<6.5?.22+.39*farMix:.21+.59*farMix);
    }
  }
  return pow(max(soil,vec3(.001)),vec3(2.2));
 }
