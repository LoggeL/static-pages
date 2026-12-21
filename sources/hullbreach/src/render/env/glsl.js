/** GLSL shared by the environment shaders. */

/** Tiling gradient and cell noise with an integer hash; only used while baking. */
export const HASH = /* glsl */`
uvec3 pcg3(uvec3 v){
  v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
  v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v;
}
vec3 hash3(ivec3 c, int per, uint seed){
  c = ((c % per) + per) % per;
  return vec3(pcg3(uvec3(c) + uvec3(seed*7919u, seed*104729u, seed*1299709u))) * (1.0/4294967295.0);
}
float gnoise(vec3 p, int per, uint seed){
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p);
  vec3 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  #define G(o) dot(normalize(hash3(i+ivec3 o, per, seed)*2.0-1.0+1e-4), f-vec3 o)
  float r = mix(mix(mix(G((0,0,0)), G((1,0,0)), u.x), mix(G((0,1,0)), G((1,1,0)), u.x), u.y),
                mix(mix(G((0,0,1)), G((1,0,1)), u.x), mix(G((0,1,1)), G((1,1,1)), u.x), u.y), u.z);
  #undef G
  return r*1.55;
}
float pfbm(vec3 p, int per, uint seed, int oct){
  float s = 0.0, a = 0.5; int q = per;
  for (int i = 0; i < oct; i++){ s += a*gnoise(p*float(q), q, seed+uint(i)*17u); q *= 2; a *= 0.5; }
  return s;
}
/* x: distance to the nearest point, y: second nearest, z: random id */
vec3 worley(vec3 p, int per, uint seed){
  p *= float(per); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); vec3 r = vec3(9.0, 9.0, 0.0);
  for (int z=-1; z<=1; z++) for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++){
    ivec3 o = ivec3(x,y,z); vec3 h = hash3(i+o, per, seed); vec3 d = vec3(o)+h-f; float l = dot(d,d);
    if (l < r.x) r = vec3(l, r.x, h.x*0.37+h.y*0.63); else if (l < r.y) r.y = l;
  }
  return vec3(sqrt(r.xy), r.z);
}
`;

/**
 * Runtime noise. One fetch of uNoise holds four octaves (wavelength T/4 to T/32 of the tile):
 * r, g, a are independent zero-mean fBm channels, b is inverted cell noise (0..1).
 */
export const NOISE = /* glsl */`
uniform sampler3D uNoise;
const mat3 ROT = mat3(0.36,0.48,-0.80, -0.80,0.60,0.0, 0.48,0.64,0.60);
float fbm8(vec3 p){ return texture(uNoise,p).r + 0.0909*texture(uNoise,ROT*p*11.0+0.37).g; }
float fbm12(vec3 p){ return texture(uNoise,p).r + 0.0909*texture(uNoise,ROT*p*11.0+0.37).g + 0.0083*texture(uNoise,p.zxy*121.0+0.71).a; }
vec3 vnoise(vec3 p){ return texture(uNoise,p).rga; }
float sat(float x){ return clamp(x,0.0,1.0); }
float remap(float x,float a,float b){ return clamp((x-a)/(b-a),0.0,1.0); }
`;

export const FULL_VERT = /* glsl */`
varying vec3 vDir;
void main(){
  vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
  vDir = transpose(mat3(viewMatrix)) * v;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

/** Black body colour (linear, brightest channel 1), CPU side. */
export function blackbody(t) {
  const k = t / 100; let r, g, b;
  if (k <= 66) { r = 255; g = 99.47 * Math.log(k) - 161.12; b = k <= 19 ? 0 : 138.52 * Math.log(k - 10) - 305.04; } else {
    r = 329.7 * (k - 60) ** -0.1332; g = 288.12 * (k - 60) ** -0.0755; b = 255;
  }
  const c = [r, g, b].map((x) => (Math.min(255, Math.max(0, x)) / 255) ** 2.2);
  const m = Math.max(...c); return c.map((x) => x / m);
}
