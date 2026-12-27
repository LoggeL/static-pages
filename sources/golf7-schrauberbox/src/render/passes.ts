/** Screen space passes: ambient occlusion, highlight mask/glow and the final composite. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

function fullscreenMaterial(
  uniforms: Record<string, THREE.IUniform>,
  fragmentShader: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
}

// ---------------------------------------------------------------------------
// Ambient occlusion (half resolution, from the depth buffer only)
// ---------------------------------------------------------------------------

export class AmbientOcclusion {
  private readonly targets = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
  private readonly quad = new FullScreenQuad();
  private readonly full = new THREE.Vector2(1, 1);

  private readonly sample = fullscreenMaterial(
    {
      tDepth: { value: null },
      projection: { value: new THREE.Matrix4() },
      projectionInverse: { value: new THREE.Matrix4() },
      texel: { value: new THREE.Vector2() },
      aspect: { value: 1 },
    },
    /* glsl */ `
    uniform sampler2D tDepth;
    uniform mat4 projection;
    uniform mat4 projectionInverse;
    uniform vec2 texel;
    uniform float aspect;
    varying vec2 vUv;

    // Always reconstruct at the centre of a full resolution depth texel: half resolution pixel
    // centres fall between texels and would otherwise produce banding.
    vec3 viewPos(vec2 uv) {
      vec2 c = (floor(uv / texel) + 0.5) * texel;
      float d = texture2D(tDepth, c).x;
      vec4 p = projectionInverse * vec4(vec3(c, d) * 2.0 - 1.0, 1.0);
      return p.xyz / p.w;
    }

    void main() {
      vec2 uv = (floor(vUv / texel + 0.25) + 0.5) * texel;
      if (texture2D(tDepth, uv).x >= 1.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
      vec3 p = viewPos(uv);
      vec3 x1 = viewPos(uv + vec2(texel.x, 0.0)) - p;
      vec3 x0 = p - viewPos(uv - vec2(texel.x, 0.0));
      vec3 y1 = viewPos(uv + vec2(0.0, texel.y)) - p;
      vec3 y0 = p - viewPos(uv - vec2(0.0, texel.y));
      vec3 dx = abs(x1.z) < abs(x0.z) ? x1 : x0;
      vec3 dy = abs(y1.z) < abs(y0.z) ? y1 : y0;
      vec3 n = normalize(cross(dx, dy));

      float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float toUv = projection[1][1] * 0.5 / max(0.05, -p.z);
      float occ = 0.0;
      const int COUNT = 18;
      for (int i = 0; i < COUNT; i++) {
        // two scales: fine creases between parts and wide cavities (wheel arch, underside)
        bool wide = i >= 10;
        // Keep the radius in metres. Zooming in on a tensioner should bring out its
        // small contact patches rather than project a dark halo from the wing.
        float radius = min(wide ? 0.32 : 0.053, (wide ? 0.22 : 0.08) / toUv);
        float a = wide ? (float(i - 10) + noise) / 8.0 : (float(i) + noise) / 10.0;
        float r = max(texel.y * 1.5, radius * toUv * mix(0.07, 1.0, a * a));
        float th = (float(i) * 2.399963) + noise * 6.2831853;
        vec2 tap = uv + vec2(cos(th) / aspect, sin(th)) * r;
        if (any(lessThan(tap, vec2(0.0))) || any(greaterThan(tap, vec2(1.0)))) continue;
        vec3 v = viewPos(tap) - p;
        float len = length(v) + 1e-5;
        float cosine = dot(v, n) / len;
        float falloff = 1.0 - smoothstep(radius * 0.6, radius * 1.8, len);
        occ += max(0.0, cosine - 0.075) * falloff * (wide ? 1.15 : 1.0);
      }
      float ao = exp(-occ * (3.7 / float(COUNT)));
      // Carry the sample's actual view distance with it through both bilateral
      // passes. Packing z/(z+1) into GB keeps sub-mm precision around the engine.
      float packedZ = 255.0 * (-p.z / (1.0 - p.z));
      gl_FragColor = vec4(ao, floor(packedZ) / 255.0, fract(packedZ), 1.0);
    }`,
  );

  private readonly blur = fullscreenMaterial(
    { tMap: { value: null }, step: { value: new THREE.Vector2() } },
    /* glsl */ `
    uniform sampler2D tMap;
    uniform vec2 step;
    varying vec2 vUv;

    float dist(vec2 packedZ) {
      float d = dot(packedZ, vec2(1.0, 1.0 / 255.0));
      return d / max(1.0 - d, 0.001);
    }

    void main() {
      vec3 centre = texture2D(tMap, vUv).rgb;
      float z = dist(centre.gb);
      float sigma = 0.002 + 0.009 * z;
      float sum = centre.r;
      float total = 1.0;
      for (int i = 1; i <= 3; i++) {
        float spatial = exp(-float(i * i) / 5.2);
        for (int side = -1; side <= 1; side += 2) {
          vec3 tap = texture2D(tMap, vUv + step * float(i * side)).rgb;
          float w = spatial * exp(-abs(dist(tap.gb) - z) / sigma);
          sum += tap.r * w;
          total += w;
        }
      }
      gl_FragColor = vec4(sum / total, centre.gb, 1.0);
    }`,
  );

  /** Full resolution size of the scene buffer. */
  setSize(width: number, height: number): void {
    this.full.set(width, height);
    const w = Math.max(1, Math.round(width / 2));
    const h = Math.max(1, Math.round(height / 2));
    for (const t of this.targets) t.setSize(w, h);
  }

  render(renderer: THREE.WebGLRenderer, depth: THREE.Texture, camera: THREE.PerspectiveCamera): THREE.Texture {
    const [a, b] = this.targets;
    const s = this.sample.uniforms;
    s.tDepth.value = depth;
    (s.projection.value as THREE.Matrix4).copy(camera.projectionMatrix);
    (s.projectionInverse.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (s.texel.value as THREE.Vector2).set(1 / this.full.x, 1 / this.full.y);
    s.aspect.value = a.width / a.height;
    this.quad.material = this.sample;
    renderer.setRenderTarget(a);
    this.quad.render(renderer);

    const u = this.blur.uniforms;
    this.quad.material = this.blur;
    u.tMap.value = a.texture;
    (u.step.value as THREE.Vector2).set(1 / a.width, 0);
    renderer.setRenderTarget(b);
    this.quad.render(renderer);
    u.tMap.value = b.texture;
    (u.step.value as THREE.Vector2).set(0, 1 / a.height);
    renderer.setRenderTarget(a);
    this.quad.render(renderer);
    return a.texture;
  }

  dispose(): void {
    for (const t of this.targets) t.dispose();
    this.sample.dispose();
    this.blur.dispose();
    this.quad.dispose();
  }
}

// ---------------------------------------------------------------------------
// Highlight: silhouette mask (also through occluders) plus a blurred glow
// ---------------------------------------------------------------------------

export type HighlightKind = 'target' | 'hover';
const LAYERS: Record<HighlightKind, number> = { target: 29, hover: 30 };

export class Highlighter {
  private readonly meshes: Record<HighlightKind, THREE.Object3D[]> = { target: [], hover: [] };
  readonly mask = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, samples: 4 });
  private readonly glowTargets = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
  private readonly quad = new FullScreenQuad();
  private readonly maskMaterials: Record<HighlightKind, THREE.ShaderMaterial>;
  private readonly clear = new THREE.Color();

  private readonly blur = fullscreenMaterial(
    { tMap: { value: null }, step: { value: new THREE.Vector2() } },
    /* glsl */ `
    uniform sampler2D tMap;
    uniform vec2 step;
    varying vec2 vUv;
    void main() {
      vec4 sum = texture2D(tMap, vUv) * 0.18;
      float weights[4] = float[4](0.16, 0.12, 0.08, 0.05);
      for (int i = 0; i < 4; i++) {
        vec2 o = step * float(i + 1);
        sum += (texture2D(tMap, vUv + o) + texture2D(tMap, vUv - o)) * weights[i];
      }
      gl_FragColor = sum;
    }`,
  );

  constructor() {
    const make = (full: THREE.Vector4, visible: THREE.Vector4): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        uniforms: {
          tDepth: { value: null },
          resolution: { value: new THREE.Vector2(1, 1) },
          near: { value: 0.1 },
          far: { value: 10 },
          full: { value: full },
          visibleChannel: { value: visible },
        },
        vertexShader: /* glsl */ `
          #include <common>
          varying float vDist;
          void main() {
            #include <begin_vertex>
            #include <project_vertex>
            vDist = -mvPosition.z;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDepth;
          uniform vec2 resolution;
          uniform float near;
          uniform float far;
          uniform vec4 full;
          uniform vec4 visibleChannel;
          varying float vDist;
          void main() {
            float d = texture2D(tDepth, gl_FragCoord.xy / resolution).x;
            float sceneDist = near * far / (far - d * (far - near));
            float seen = step(vDist, sceneDist + 0.004 + vDist * 0.004);
            gl_FragColor = full + visibleChannel * seen;
          }`,
      });
    this.maskMaterials = {
      target: make(new THREE.Vector4(1, 0, 0, 0), new THREE.Vector4(0, 1, 0, 0)),
      hover: make(new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 0, 1)),
    };
  }

  get active(): boolean {
    return this.meshes.target.length > 0 || this.meshes.hover.length > 0;
  }

  get glow(): THREE.Texture {
    return this.glowTargets[0].texture;
  }

  set(kind: HighlightKind, objects: THREE.Object3D[]): void {
    const layer = LAYERS[kind];
    for (const mesh of this.meshes[kind]) mesh.layers.disable(layer);
    const list: THREE.Object3D[] = [];
    for (const object of objects) {
      object.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.layers.enable(layer);
          list.push(o);
        }
      });
    }
    this.meshes[kind] = list;
  }

  setSize(width: number, height: number): void {
    this.mask.setSize(width, height);
    const w = Math.max(1, Math.round(width / 4));
    const h = Math.max(1, Math.round(height / 4));
    for (const t of this.glowTargets) t.setSize(w, h);
    for (const m of Object.values(this.maskMaterials)) (m.uniforms.resolution.value as THREE.Vector2).set(width, height);
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    depth: THREE.Texture,
    pixelRatio: number,
  ): void {
    const background = scene.background;
    const layers = camera.layers.mask;
    const autoClear = renderer.autoClear;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);

    scene.background = null;
    renderer.setRenderTarget(this.mask);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.autoClear = false;
    for (const kind of ['target', 'hover'] as const) {
      if (!this.meshes[kind].length) continue;
      const material = this.maskMaterials[kind];
      material.uniforms.tDepth.value = depth;
      material.uniforms.near.value = camera.near;
      material.uniforms.far.value = camera.far;
      scene.overrideMaterial = material;
      camera.layers.set(LAYERS[kind]);
      renderer.setRenderTarget(this.mask);
      renderer.render(scene, camera);
    }
    scene.overrideMaterial = null;
    scene.background = background;
    camera.layers.mask = layers;
    renderer.autoClear = autoClear;
    renderer.setClearColor(this.clear, alpha);

    const [a, b] = this.glowTargets;
    const step = this.blur.uniforms.step.value as THREE.Vector2;
    this.quad.material = this.blur;
    this.blur.uniforms.tMap.value = this.mask.texture;
    step.set((1.3 * pixelRatio) / a.width, 0);
    renderer.setRenderTarget(b);
    this.quad.render(renderer);
    this.blur.uniforms.tMap.value = b.texture;
    step.set(0, (1.3 * pixelRatio) / a.height);
    renderer.setRenderTarget(a);
    this.quad.render(renderer);
  }

  dispose(): void {
    this.set('target', []);
    this.set('hover', []);
    this.mask.dispose();
    for (const t of this.glowTargets) t.dispose();
    for (const m of Object.values(this.maskMaterials)) m.dispose();
    this.blur.dispose();
    this.quad.dispose();
  }
}

// ---------------------------------------------------------------------------
// Composite: AO, tone mapping, grading, highlight overlay
// ---------------------------------------------------------------------------

export function createCompositeMaterial(): THREE.ShaderMaterial {
  const material = fullscreenMaterial(
    {
      tScene: { value: null },
      tAO: { value: null },
      tDepth: { value: null },
      depthRange: { value: new THREE.Vector2() },
      tMask: { value: null },
      tGlow: { value: null },
      aoStrength: { value: 0 },
      highlight: { value: 0 },
      outline: { value: new THREE.Vector2() },
      pixelRatio: { value: 1 },
      time: { value: 0 },
    },
    /* glsl */ `
    uniform sampler2D tScene;
    uniform sampler2D tAO;
    uniform sampler2D tDepth;
    uniform vec2 depthRange;
    uniform sampler2D tMask;
    uniform sampler2D tGlow;
    uniform float aoStrength;
    uniform float highlight;
    uniform vec2 outline;
    uniform float pixelRatio;
    uniform float time;
    varying vec2 vUv;

    vec3 overlay(vec3 col, vec3 tint, float inside, float seen, float dil, float outer, float glow,
                 float glowGain, float fill, float hiddenFill) {
      float edge = clamp(dil - inside, 0.0, 1.0);
      float rim = clamp(outer - max(dil, inside), 0.0, 1.0);
      // square root so that tiny targets (bolt heads) still get a visible halo
      float halo = clamp(sqrt(glow) * 1.3 - 0.06, 0.0, 1.0) * (1.0 - max(inside, dil));
      float hidden = clamp(inside - seen, 0.0, 1.0);
      float stripe = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / (7.0 * pixelRatio)));
      col = mix(col, vec3(0.02, 0.025, 0.035), rim * 0.5);
      col = mix(col, tint, halo * glowGain);
      col = mix(col, tint, clamp(seen, 0.0, 1.0) * fill);
      col = mix(col, tint, hidden * hiddenFill * (0.45 + stripe));
      col = mix(col, tint, edge);
      return col;
    }

    // Bilateral upsampling: a narrow foreground feature (e.g. a hose) must
    // not inherit the occlusion of the engine behind it, or vice versa.
    float occlusion() {
      float d = texture2D(tDepth, vUv).r;
      float z = depthRange.x * depthRange.y / (depthRange.y - d * (depthRange.y - depthRange.x));
      vec2 size = vec2(textureSize(tAO, 0));
      vec2 pos = vUv * size - 0.5;
      vec2 f = fract(pos);
      vec2 base = floor(pos) + 0.5;
      float sum = 0.008;
      float total = 0.008;
      for (int i = 0; i < 4; i++) {
        vec2 corner = vec2(i % 2, i / 2);
        vec3 tap = texture2D(tAO, (base + corner) / size).rgb;
        float depth = dot(tap.gb, vec2(1.0, 1.0 / 255.0));
        float delta = (depth / max(1.0 - depth, 0.001) - z) / (0.003 + z * 0.009);
        vec2 w = mix(1.0 - f, f, corner);
        float weight = w.x * w.y / (1.0 + delta * delta);
        sum += weight * tap.r;
        total += weight;
      }
      return sum / total;
    }

    void main() {
      vec3 col = texture2D(tScene, vUv).rgb;
      if (aoStrength > 0.0) col *= mix(1.0, occlusion(), aoStrength);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>

      // grading in display space: a touch of contrast, lifted toe (dark engine parts stay readable)
      vec3 c = gl_FragColor.rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.045);
      vec3 toe = 1.0 - c;
      c += 0.019 * toe * toe * toe * toe;
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.12;

      if (highlight > 0.5) {
        vec4 m = texture2D(tMask, vUv);
        vec4 g = texture2D(tGlow, vUv);
        // The quarter-res glow covers a much wider radius than the outline.
        // Skip 36 mask lookups outside it, especially on high-DPI phones.
        if (max(max(g.r, g.b), max(m.r, m.b)) > 0.0) {
          vec4 dil = m;
          vec4 outer = m;
          for (int i = 0; i < 12; i++) {
            float a = float(i) * 0.5235988;
            vec2 o = vec2(cos(a), sin(a)) * outline;
            dil = max(dil, texture2D(tMask, vUv + o));
            dil = max(dil, texture2D(tMask, vUv + o * 0.55));
            outer = max(outer, texture2D(tMask, vUv + o * 1.75));
          }
          float pulse = 0.5 + 0.5 * sin(time * 3.8);
          c = overlay(c, vec3(1.0, 0.70, 0.10), m.r, m.g, dil.r, outer.r, g.r,
                      0.33 + 0.34 * pulse, 0.03 + 0.09 * pulse, 0.09 + 0.08 * pulse);
          c = overlay(c, vec3(0.72, 0.93, 1.0), m.b, m.a, dil.b, outer.b, g.b, 0.4, 0.09, 0.1);
        }
      }

      // unstructured dither against banding in the soft gradients
      float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(c + (noise - 0.5) / 255.0, 1.0);
    }`,
  );
  material.toneMapped = true;
  return material;
}
