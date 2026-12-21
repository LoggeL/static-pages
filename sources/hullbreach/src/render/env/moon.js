import * as THREE from 'three';
import { NOISE } from './glsl.js';

/** Small cratered moon: a view-facing quad with an analytic sphere, so the limb stays round. */
export function createMoon({ noise, rock, dir, radius, sunDir, sunColor, gain = 1, albedo = [0.42, 0.40, 0.37], order = 3, seed = 0, shine = [0, 0, 0] }) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false,
    uniforms: { uNoise: { value: noise }, uRock: { value: rock }, uDir: { value: dir }, uR: { value: radius }, uSun: { value: sunDir }, uCol: { value: new THREE.Vector3(albedo[0] * sunColor.r, albedo[1] * sunColor.g, albedo[2] * sunColor.b).multiplyScalar(gain) }, uSeed: { value: seed }, uShine: { value: new THREE.Vector3(...shine) } },
    vertexShader: 'uniform vec3 uDir; uniform float uR; varying vec2 vP; varying vec3 vX, vY, vZ; void main(){ vZ = -uDir; vX = normalize(cross(vec3(0.1,1.0,0.05),vZ)); vY = cross(vZ,vX); vP = position.xy*1.05; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*(uDir+(vX*vP.x+vY*vP.y)*uR),1.0); gl_Position.z = 0.0; }',
    fragmentShader: `${NOISE}
uniform sampler3D uRock; uniform vec3 uSun, uCol, uShine; uniform float uSeed; varying vec2 vP; varying vec3 vX, vY, vZ;
void main(){
  float r = length(vP), w = fwidth(r); float a = 1.0-smoothstep(1.0-w,1.0+w,r); if (a <= 0.0) discard;
  float z = sqrt(max(0.0,1.0-r*r)); vec3 n = normalize(vX*vP.x+vY*vP.y+vZ*z); vec3 p = n*0.5+uSeed;
  vec4 r1 = texture(uRock, p*0.72), r2 = texture(uRock, p*2.3+0.3); vec3 g = r1.xyz*0.30+r2.xyz*0.13; g -= n*dot(g,n); vec3 m = normalize(n-g*0.55);
  float mare = smoothstep(0.02,0.24,fbm8(p*0.55+0.2)); float al = mix(1.0,0.46,mare)*(1.0+0.5*r1.a+0.35*r2.a+0.3*fbm8(p*3.0));
  float l = max(dot(m,uSun),0.0)*smoothstep(-0.03,0.09,dot(n,uSun)); l /= mix(1.0,max(l,0.05)+z,0.55)*1.0+0.25; /* flat lunar limb instead of a Lambert ball */
  gl_FragColor = vec4((uCol*al*l*1.55+uShine*al*max(z,0.2))*a, a);
}` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; return m;
}
