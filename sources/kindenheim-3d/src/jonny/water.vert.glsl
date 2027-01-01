varying vec3 wp;varying vec2 bank;
 void main(){wp=position;bank=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
