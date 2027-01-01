vec2 a=(worldXZ-origin)*.5+.5;
  vec2 uv0=worldXZ*.5;
  vec2 f=fract(a);a=floor(a);
  float farMix=smoothstep(12.,44.,length(vViewPosition));
  vec2 dx=dFdx(uv0),dy=dFdy(uv0);
  vec3 m0=mix(readCell(a,uv0,dx,dy,farMix),readCell(a+vec2(1.,0.),uv0,dx,dy,farMix),f.x);
  vec3 m1=mix(readCell(a+vec2(0.,1.),uv0,dx,dy,farMix),readCell(a+vec2(1.),uv0,dx,dy,farMix),f.x);
  vec3 base=mix(m0,m1,f.y);
  vec4 furrow=texture2D(drillMap,(worldXZ-origin+vec2(2.))/2048.);
  if(showCrops>.5&&furrow.a>.008){
   vec3 tilled=textureGrad(terrainAtlas,vec3(uv0,0.),dx,dy).rgb;
   vec3 tint=furrow.rgb/max(furrow.a,.001)*(.94+.26*(tilled.g-.4));
   tilled=mix(tilled,tint,.21+.59*farMix);
   base=mix(base,pow(max(tilled,vec3(.001)),vec3(2.2)),smoothstep(.10,.85,furrow.a));
  }
  vec4 q0=texture2D(cells,(a+.5)/1025.);
  vec4 q1=texture2D(cells,(a+vec2(1.5,.5))/1025.);
  vec4 q2=texture2D(cells,(a+vec2(.5,1.5))/1025.);
  vec4 q3=texture2D(cells,(a+1.5)/1025.);
  float vergeDist=mix(mix(q0.b,q1.b,f.x),mix(q2.b,q3.b,f.x),f.y)*255./36.-3.4;
  float crop=max(max(max(q0.g,q1.g),max(q2.g,q3.g)),max(max(q0.a,q1.a),max(q2.a,q3.a)));
  if(vergeDist<2.25 && crop>6.5/255. && showCrops>.5){
   vec3 turf=textureGrad(terrainAtlas,vec3(uv0,5.),dx,dy).rgb;
   float gap=1.56+.042*sin(dot(worldXZ,vec2(.44,.16)))+.056*cos(dot(worldXZ,vec2(.61,-.51)));
   base=mix(pow(turf*vec3(.98,1.055,.94),vec3(2.2)),base,smoothstep(gap-.05,gap+.39,vergeDist));
  }
  // Match the straight surveyed side of field 369 in the near and middle distance.
  if(worldXZ.x> -544.0 && worldXZ.x< -427.0 && worldXZ.y> -67.0 && worldXZ.y< -23.0) {
   vec2 endA=vec2(-542.30653545,-24.69614394);
   vec2 edgeDir=normalize(vec2(114.30653545,-37.66135772));
   vec2 delta=worldXZ-endA;
   float t369=dot(delta,edgeDir);
   float into369=dot(delta,vec2(edgeDir.y,-edgeDir.x));
   if(t369>0.0 && worldXZ.x< -428.0 && into369>-.24 && into369<2.1) {
     vec3 cropSoil=textureGrad(terrainAtlas,vec3(uv0,0.),dx,dy).rgb;
     if(showCrops>.5)cropSoil=mix(cropSoil,leafColour(9.)*(.94+.26*(cropSoil.g-.4)),.21+.59*farMix);
     base=mix(base,pow(max(vec3(.001),cropSoil),vec3(2.2)),smoothstep(-.018,.032,into369)*(1.0-smoothstep(1.75,2.1,into369)));
   }
  }
  diffuseColor.rgb*=base;
