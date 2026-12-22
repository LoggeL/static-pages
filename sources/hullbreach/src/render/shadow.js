import * as THREE from 'three';

/**
 * Sun shadows. Importing this file changes how three.js reads them, for every lit material:
 *  - the map is a 16 bit depth texture that the hardware compares and filters. Four fetches give exactly the 4x4 filter of PCFSoftShadowMap,
 *    which needs sixteen and unpacks every one; the map takes a quarter of the memory traffic.
 *  - surfaces turned away from the sun do not look into the map, and flash lights that do not reach a pixel are not evaluated.
 * Any directional light with castShadow works as before; Pipeline.render gives it the right kind of map.
 */
const C = THREE.ShaderChunk, must = (text, from, to) => { if (!text.includes(from)) throw new Error(`three.js has changed: ${from.slice(0, 60)}`); return text.replace(from, () => to); };
if (!C.shadowmap_pars_fragment.includes('sampler2DShadow')) {
  const s = C.shadowmap_pars_fragment, from = s.indexOf('float getShadow('), to = s.indexOf('vec2 cubeToUV('); if (from < 0 || to < from) throw new Error('three.js has changed: getShadow');
  C.shadowmap_pars_fragment = must(s.slice(0, from) + /* glsl */`
	float getShadow( highp sampler2DShadow map, vec2 size, float shadowIntensity, float bias, float radius, vec4 at ) {
		vec3 p = at.xyz / at.w; p.z += bias;
		if ( any( lessThan( p.xy, vec2( 0. ) ) ) || any( greaterThan( p.xyz, vec3( 1. ) ) ) ) return 1.;
		float lit;
		if ( radius < .5 ) lit = textureLod( map, p, 0. );
		else {
			// weights 1-f, 1, 1, f per axis over four texels, two of them per fetch
			vec2 t = p.xy * size + .5, f = fract( t ), base = floor( t ) - .5, w0 = 2. - f, w1 = 1. + f;
			vec2 a = ( base - 1. + 1. / w0 ) / size, b = ( base + 1. + f / w1 ) / size;
			lit = ( textureLod( map, vec3( a, p.z ), 0. ) * w0.x * w0.y + textureLod( map, vec3( b.x, a.y, p.z ), 0. ) * w1.x * w0.y
				+ textureLod( map, vec3( a.x, b.y, p.z ), 0. ) * w0.x * w1.y + textureLod( map, vec3( b, p.z ), 0. ) * w1.x * w1.y ) / 9.;
		}
		// the edge of the map fades out instead of cutting a line across a hull
		vec2 q = abs( p.xy * 2. - 1. ); float rim = smoothstep( .96, 1., max( q.x, q.y ) );
		return mix( 1., lit, shadowIntensity * ( 1. - rim ) );
	}
	` + s.slice(to), 'uniform sampler2D directionalShadowMap[', 'uniform highp sampler2DShadow directionalShadowMap[');
  let l = C.lights_fragment_begin; const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  l = must(l, call, `if ( directLight.visible ) ${call.replace(/ /, '  ')}`);                                    // the first one belongs to the point lights
  l = must(l, 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', 'directLight.color *= ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0. ) ? getShadow( directionalShadowMap');
  C.lights_fragment_begin = l;
}

/** Depth that can be sampled with a comparison. Shaders get the depth texture; the colour attachment exists only because three.js wants one. */
class ShadowTarget extends THREE.WebGLRenderTarget {
  constructor(size) {
    const depth = new THREE.DepthTexture(size, size, THREE.UnsignedShortType); depth.format = THREE.DepthFormat; depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    super(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth, generateMipmaps: false });
    this.ready = false;
  }
  get texture() { return this.ready ? this.depthTexture : this.textures[0]; }
  set texture(t) { this.textures[0] = t; }
}

/** Gives every shadow light of the scene a map that fits the shader; returns the first one. */
export function adoptShadows(renderer, scene) {
  let sun = null;
  for (const l of scene.children) {
    if (!l.isDirectionalLight || !l.castShadow) continue; const S = l.shadow, n = S.mapSize.x; sun ||= l;
    if (S.map instanceof ShadowTarget && S.map.width === n) continue;
    S.map?.dispose(); S.map = new ShadowTarget(n); renderer.initRenderTarget(S.map); S.map.ready = true; S.camera.updateProjectionMatrix();
  }
  return sun;
}

/**
 * Draws the shadow map on its own, before anything else touches the screen target: changing targets in the middle of a picture makes tile-based GPUs
 * write out and read back every sample. three.js only draws shadows inside render(), so this renders a scene that holds nothing but the light
 * and hands over the real one once the shadow pass has started.
 */
export class ShadowPass {
  constructor() {
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.none = []; this.casters = null; const self = this;
    this.door = new THREE.Object3D(); Object.defineProperty(this.door, 'children', { get: () => self.casters || self.none, set() {} });
    this.scene.children = this.list = [null, this.door]; this.real = null; this.begun = function (light) { self.update.call(this, light); self.casters = self.real.children; };
  }

  draw(renderer, scene, camera, light) {
    const S = light.shadow; this.update = S.updateMatrices; this.real = scene; this.list[0] = light; S.updateMatrices = this.begun;
    const auto = renderer.autoClear, to = renderer.getRenderTarget(); renderer.autoClear = false; renderer.setRenderTarget(null);
    try { renderer.render(this.scene, camera); } finally { delete S.updateMatrices; this.casters = this.real = null; renderer.autoClear = auto; }
    if (S.map) { const gl = renderer.getContext(); renderer.setRenderTarget(S.map); gl.invalidateFramebuffer(gl.FRAMEBUFFER, COLOR); }
    renderer.setRenderTarget(to);
  }
}
const COLOR = [0x8ce0];

const X = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3(), O = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4(), W = new THREE.Vector3();
const NOBODY = [];

/**
 * Aims the shadow map and decides when it has to be drawn again. Between two drawings the map sticks to the ship it was drawn for, so the shadows of a hull
 * on itself stay put while the ship flies and turns; it is renewed as soon as anything else in it has drifted by more than `slack` metres.
 */
export class SunShadow {
  constructor(sun) {
    this.sun = sun; this.level = null; this.focus = null; this.drift = Infinity; this.age = 0; this.r = 0; this.ref = null; this.centre = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.count = 0;
    this.drawn = new THREE.Matrix4(); this.frame = new THREE.Matrix4(); this.right = new THREE.Vector3(); this.up = new THREE.Vector3(); sun.shadow.autoUpdate = false;
  }

  setLevel(l) { this.level = l; const S = this.sun.shadow; S.mapSize.set(l.size, l.size); S.radius = l.soft ? 1 : 0; this.drift = Infinity; }
  /** Something changed its shape or place at once. */
  renew() { this.drift = Infinity; }

  /** Is a sphere inside the beam that the map covers? */
  covers(p, radius) { return this.coversAt(p.x, p.y, p.z, radius); }
  coversAt(x, y, z, radius) { const f = this.focus, { right: a, up: b } = this, r = this.r + radius; if (!f) return false; x -= f.x; y -= f.y; z -= f.z; return Math.abs(x * a.x + y * a.y + z * a.z) < r && Math.abs(x * b.x + y * b.y + z * b.z) < r; }

  /** Call once per frame. dir: towards the sun, p and r: what has to be covered, ref: body to stick to (origin, quat, vel, omega, radius), bodies: everything that moves */
  aim(dir, p, r, ref = null, bodies = NOBODY, dt = 0) {
    const { sun } = this, S = sun.shadow, L = this.level, C = S.camera; r = 160 * 1.1 ** Math.ceil(Math.log(r / 160) / Math.log(1.1) - .01);
    this.focus = p; this.age++;
    if (this.right.lengthSq() < .5 || this.dir.distanceToSquared(dir) > 1e-10) { M.lookAt(dir, O.set(0, 0, 0), UP); this.right.setFromMatrixColumn(M, 0); this.up.setFromMatrixColumn(M, 1); this.dir.copy(dir); this.drift = Infinity; }
    if (ref) this.frame.compose(ref.origin || ref.pos, ref.quat, ONE); else this.frame.identity();
    let worst = ref?.omega ? ref.omega.length() * ref.radius * .7 : 0;
    for (const B of bodies) {
      if (B === ref || B.dead || !this.covers(B.pos, B.radius)) continue; if (ref?.velAt) ref.velAt(B.pos, W); else W.copy(ref?.vel || O.set(0, 0, 0));
      worst = Math.max(worst, W.distanceTo(B.vel) + (B.omega ? B.omega.length() * B.radius : 0));
    }
    this.drift += worst * dt;
    const moved = P.copy(this.centre).applyMatrix4(this.frame).distanceTo(p);
    if (S.map && r === this.r && ref === this.ref && this.drift <= L.slack && this.age < L.every && moved < r * .04) { S.matrix.copy(this.drawn).multiply(M.copy(this.frame).invert()); S.needsUpdate = false; return; }
    // snap to whole texels so edges do not crawl
    const tex = 2 * r / S.mapSize.x; X.copy(p).addScaledVector(this.right, -(p.dot(this.right) % tex)).addScaledVector(this.up, -(p.dot(this.up) % tex));
    if (C.right !== r) { C.left = C.bottom = -r; C.right = C.top = r; C.near = 1; C.far = 5000; C.updateProjectionMatrix(); }
    S.normalBias = Math.min(.5, Math.max(.02, tex * 1.4)); sun.target.position.copy(X); sun.position.copy(X).addScaledVector(dir, 2500); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    this.r = r; this.ref = ref; this.drift = 0; this.age = 0; this.count++; S.needsUpdate = true;
    S.updateMatrices(sun); this.drawn.copy(S.matrix).multiply(this.frame); this.centre.copy(p).applyMatrix4(M.copy(this.frame).invert());
  }
}
