/**
 * Soft contact shadows on the workshop floor (y = 0): everything near the floor is rendered once
 * from below into a small texture, blurred, and laid onto the floor. The lower an object, the
 * darker its patch, so the shadow under the car fades as the lift goes up.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FULLSCREEN_VERTEX } from './passes';

const AREA = { w: 6.4, d: 7.6 } as const;
/** Occluders higher than this do not darken the floor. */
const REACH = 2.1;
const SIZE = { w: 320, h: 384 } as const;

export class ContactShadow {
  readonly plane: THREE.Mesh;
  private readonly camera = new THREE.OrthographicCamera(-AREA.w / 2, AREA.w / 2, AREA.d / 2, -AREA.d / 2, 0, REACH);
  private readonly targets: THREE.WebGLRenderTarget[];
  private readonly quad = new FullScreenQuad();
  private readonly clear = new THREE.Color();

  private readonly capture = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { reach: { value: REACH } },
    vertexShader: /* glsl */ `
      #include <common>
      varying float vHeight;
      void main() {
        #include <begin_vertex>
        #include <project_vertex>
        vHeight = -mvPosition.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform float reach;
      varying float vHeight;
      void main() {
        float h = clamp(vHeight / reach, 0.0, 1.0);
        // Preserve the actual footprint under the tyres, jack pads and trolley wheels
        // separately from the broad shadow thrown by the underside.
        float foot = 1.0 - smoothstep(0.0, 0.09, vHeight);
        float body = pow(1.0 - h, 2.25);
        gl_FragColor = vec4(foot, body, 0.0, 1.0);
      }`,
  });

  private readonly blur = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { tMap: { value: null }, wide: { value: false }, step: { value: new THREE.Vector2() } },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap;
      uniform vec2 step;
      uniform bool wide;
      varying vec2 vUv;
      void main() {
        vec2 centre = texture2D(tMap, vUv).rg;
        vec2 sum = centre * 0.2270;
        sum += (texture2D(tMap, vUv + step * 1.3846).rg + texture2D(tMap, vUv - step * 1.3846).rg) * 0.3162;
        sum += (texture2D(tMap, vUv + step * 3.2308).rg + texture2D(tMap, vUv - step * 3.2308).rg) * 0.0703;
        // The second, wider blur acts only on elevated objects.
        if (wide) sum.r = centre.r;
        gl_FragColor = vec4(sum, 0.0, 1.0);
      }`,
  });

  constructor() {
    this.camera.position.set(0, 0.006, 0);
    this.camera.up.set(0, 0, 1);
    this.camera.lookAt(0, 1, 0);
    this.camera.updateMatrixWorld(true);
    this.targets = [0, 1].map(
      (i) => new THREE.WebGLRenderTarget(SIZE.w, SIZE.h, { depthBuffer: i === 0, stencilBuffer: false }),
    );
    // The capture result and the final blurred map both live in targets[0].
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: { tMap: { value: this.targets[0].texture }, strength: { value: 0.93 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap;
        uniform float strength;
        varying vec2 vUv;
        void main() {
          // plane v runs toward -Z, the captured image toward +Z
          vec2 occlusion = texture2D(tMap, vec2(vUv.x, 1.0 - vUv.y)).rg;
          float o = 1.0 - (1.0 - occlusion.x * 0.84) * (1.0 - occlusion.y * 0.8);
          vec2 edge = smoothstep(vec2(0.0), vec2(0.08), vUv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - vUv);
          gl_FragColor = vec4(0.004, 0.005, 0.008, o * strength * edge.x * edge.y);
        }`,
    });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(AREA.w, AREA.d), material);
    this.plane.rotation.x = -Math.PI / 2;
    this.plane.position.y = 0.0022;
    this.plane.renderOrder = -10;
    this.plane.name = 'stage.contactShadow';
    this.plane.raycast = () => {};
  }

  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
    const background = scene.background;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    scene.background = null;
    scene.overrideMaterial = this.capture;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(this.targets[0]);
    renderer.clear();
    renderer.render(scene, this.camera);
    scene.overrideMaterial = null;
    scene.background = background;
    renderer.setClearColor(this.clear, alpha);

    this.quad.material = this.blur;
    for (const [radius, wide] of [[0.85, false], [3.6, true]] as const) {
      this.blur.uniforms.wide.value = wide;
      this.pass(renderer, 0, 1, radius / SIZE.w, 0);
      this.pass(renderer, 1, 0, 0, radius / SIZE.h);
    }
  }

  private pass(renderer: THREE.WebGLRenderer, from: number, to: number, x: number, y: number): void {
    this.blur.uniforms.tMap.value = this.targets[from].texture;
    (this.blur.uniforms.step.value as THREE.Vector2).set(x, y);
    renderer.setRenderTarget(this.targets[to]);
    this.quad.render(renderer);
  }

  dispose(): void {
    for (const t of this.targets) t.dispose();
    this.capture.dispose();
    this.blur.dispose();
    this.quad.dispose();
    this.plane.geometry.dispose();
    (this.plane.material as THREE.Material).dispose();
  }
}
