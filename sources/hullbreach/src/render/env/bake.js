import * as THREE from 'three';
import { HASH } from './glsl.js';

const triangle = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  return g;
};

/** A screen-filling mesh for the far scene; the fragment shader gets the world ray in vDir. */
export function fullscreen(material, order = 0) {
  const m = new THREE.Mesh(triangle(), material);
  m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false;
  return m;
}

const BAKE_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Direction of a cube face texel, following the GL face convention. */
const CUBE_DIR = `
uniform int uFace;
vec3 cubeDir(vec2 uv){
  vec2 s = uv*2.0-1.0; vec3 d;
  if (uFace==0) d = vec3(1.0,-s.y,-s.x); else if (uFace==1) d = vec3(-1.0,-s.y,s.x);
  else if (uFace==2) d = vec3(s.x,1.0,s.y); else if (uFace==3) d = vec3(s.x,-1.0,-s.y);
  else if (uFace==4) d = vec3(s.x,-s.y,1.0); else d = vec3(-s.x,-s.y,-1.0);
  return normalize(d);
}`;

/** Runs fragment shaders into 2D, cube and 3D targets once, while a map is created. */
export class Baker {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene(); this.camera = new THREE.Camera();
    this.mesh = fullscreen(null); this.scene.add(this.mesh);
  }

  material(fragment, uniforms = {}, defines = {}) {
    return new THREE.ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: `varying vec2 vUv;\n${fragment}`, uniforms, defines, depthTest: false, depthWrite: false });
  }

  draw(material, target, layer) {
    const r = this.renderer, prev = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false; this.mesh.material = material;
    r.setRenderTarget(target, layer); r.render(this.scene, this.camera);
    r.setRenderTarget(prev); r.autoClear = auto;
  }

  target2D(w, h, fragment, uniforms, { type = THREE.HalfFloatType, format = THREE.RGBAFormat, wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.ClampToEdgeWrapping, mips = false } = {}) {
    const rt = new THREE.WebGLRenderTarget(w, h, { type, format, wrapS, wrapT, depthBuffer: false, generateMipmaps: mips,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const m = this.material(fragment, uniforms);
    this.draw(m, rt); m.dispose();
    return rt;
  }

  /** The fragment shader calls cubeDir(vUv). */
  cube(size, fragment, uniforms = {}, { type = THREE.HalfFloatType, mips = true, defines } = {}) {
    const rt = new THREE.WebGLCubeRenderTarget(size, { type, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const face = { value: 0 };
    const m = this.material(CUBE_DIR + fragment, { ...uniforms, uFace: face }, defines);
    for (let i = 0; i < 6; i++) { face.value = i; rt.texture.generateMipmaps = mips && i === 5; this.draw(m, rt, i); }
    rt.texture.generateMipmaps = false; m.dispose();
    return rt;
  }

  /** The fragment shader reads the tile coordinate from cell(). */
  volume(size, fragment, uniforms = {}, { type = THREE.HalfFloatType, wrap = THREE.RepeatWrapping, mips = true } = {}) {
    const rt = new THREE.WebGL3DRenderTarget(size, size, size, { type, format: THREE.RGBAFormat, depthBuffer: false });
    const t = rt.texture;
    t.type = type; t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = wrap; t.magFilter = THREE.LinearFilter;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = false;
    const z = { value: 0 };
    const m = this.material(`uniform float uZ; vec3 cell(){ return vec3(vUv, uZ); }\n${fragment}`, { ...uniforms, uZ: z });
    for (let i = 0; i < size; i++) { z.value = (i + 0.5) / size; t.generateMipmaps = mips && i === size - 1; this.draw(m, rt, i); }
    t.generateMipmaps = false; m.dispose();
    return rt;
  }

  dispose() { this.mesh.geometry.dispose(); }
}

/** r, g, a: independent four-octave fBm around 0; b: inverted cell noise 0..1. */
export const bakeNoise = (baker, size = 128) => baker.volume(size, `${HASH}
void main(){
  vec3 p = cell();
  float w = (1.0-worley(p,5,3u).x)*0.6 + (1.0-worley(p,11,5u).x)*0.27 + (1.0-worley(p,23,9u).x)*0.13;
  gl_FragColor = vec4(pfbm(p,4,11u,4), pfbm(p,4,57u,4), clamp(w,0.0,1.0), pfbm(p,4,131u,4));
}`);

/** Rock micro relief: rgb is the height gradient, a the height itself. Grit, cracks and pits. */
export const bakeRock = (baker, size = 96) => baker.volume(size, `${HASH}
float pits(vec3 p, int per, uint seed){
  vec3 w = worley(p,per,seed); float r = mix(0.16,0.42,w.z*w.z); float d = w.x/r;
  return d < 1.0 ? (d*d-1.0)*0.9*r + 0.22*r*smoothstep(0.75,1.0,d) : 0.22*r*exp(-(d-1.0)*5.0);
}
float height(vec3 p){
  float n = pfbm(p,5,21u,4);
  float ridge = 1.0-abs(gnoise(p*6.0,6,77u))*1.6;
  vec3 c = worley(p + 0.03*vec3(gnoise(p*8.0,8,5u),gnoise(p*8.0,8,6u),gnoise(p*8.0,8,7u)),4,31u);
  float crack = -0.10*(1.0-smoothstep(0.0,0.07,c.y-c.x));
  return n*0.42 + ridge*0.07 + crack + pits(p,4,41u)*0.55 + pits(p,9,43u)*0.34 + pits(p,19,47u)*0.2;
}
void main(){
  vec3 p = cell(); const float e = 0.6/${size}.0; float h = height(p);
  vec3 g = vec3(height(p+vec3(e,0,0))-height(p-vec3(e,0,0)), height(p+vec3(0,e,0))-height(p-vec3(0,e,0)), height(p+vec3(0,0,e))-height(p-vec3(0,0,e)))/(2.0*e);
  gl_FragColor = vec4(g, h);
}`);
