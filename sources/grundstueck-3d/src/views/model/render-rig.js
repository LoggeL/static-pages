// Renderer, Licht und Nachbearbeitung für 2,5D und 3D. Gezeichnet wird nur auf Anforderung.
// Ablauf (hohe Qualität): Szene in ein MSAA-HDR-Ziel → Umgebungsverdeckung (GTAO) →
// Zusammensetzen mit Tonwertkurve über dem Hintergrund (Papier bzw. Himmel).
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Richtung zur Nachmittagssonne (Hof/Garten), siehe ARCHITECTURE.md
const SUN_HEIGHT = THREE.MathUtils.degToRad(38);
export const SUN_DIRECTION = new THREE.Vector3(
  0.45 * Math.cos(SUN_HEIGHT), Math.sin(SUN_HEIGHT), -0.89 * Math.cos(SUN_HEIGHT),
).normalize();

const AO_MAX_PIXELS = 2.4e6; // darüber wird die Verdeckung kleiner gerechnet

// ---------------------------------------------------------------------------
// Umgebungslicht: gemalter Himmel mit Wolken und Horizont (auch als Spiegelbild im Glas)
// ---------------------------------------------------------------------------
const NOISE_GLSL = /* glsl */`
  float rigHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float rigNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(rigHash(i), rigHash(i + vec2(1.0, 0.0)), f.x), mix(rigHash(i + vec2(0.0, 1.0)), rigHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float rigFbm(vec2 p) {
    return rigNoise(p) * 0.55 + rigNoise(p * 2.13 + 7.1) * 0.3 + rigNoise(p * 4.37 + 19.7) * 0.15;
  }`;

function createEnvironment(renderer) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sunDir: { value: SUN_DIRECTION } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunDir;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float az = atan(d.z, d.x);
        // Himmel: heller warmer Dunst am Horizont, ruhiges Blau im Zenit
        vec3 sky = mix(vec3(0.99, 0.93, 0.84), vec3(0.60, 0.70, 0.88), smoothstep(0.02, 0.55, d.y));
        vec2 cp = d.xz / (d.y + 0.22) * 1.4;
        float cloud = smoothstep(0.48, 0.82, rigFbm(cp)) * smoothstep(0.03, 0.2, d.y);
        sky = mix(sky, vec3(1.32, 1.28, 1.22), cloud * 0.8);
        float glow = pow(max(dot(d, sunDir), 0.0), 24.0);
        sky += vec3(1.5, 1.1, 0.7) * glow;
        // Silhouette von Bäumen und Dächern, gibt Scheiben etwas zu spiegeln
        float ring = vec2(cos(az), sin(az)).x * 9.0 + sin(az) * 13.0;
        float ridge = 0.035 + 0.14 * rigFbm(vec2(az * 5.0, ring * 0.2)) * rigNoise(vec2(az * 2.3, 3.0));
        vec3 far = mix(vec3(0.10, 0.12, 0.09), vec3(0.30, 0.22, 0.18), step(0.62, rigNoise(vec2(az * 9.0, 11.0))));
        vec3 col = mix(far, sky, smoothstep(ridge - 0.008, ridge + 0.008, d.y));
        // Boden: warmes Streulicht von unten
        vec3 ground = mix(vec3(0.30, 0.27, 0.21), vec3(0.42, 0.36, 0.28), smoothstep(0.0, 0.8, -d.y));
        col = mix(col, ground, smoothstep(0.0, 0.03, -d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const geometry = new THREE.SphereGeometry(40, 48, 24);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(geometry, material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0, 0.1, 100);
  pmrem.dispose();
  geometry.dispose();
  material.dispose();
  return target;
}

// ---------------------------------------------------------------------------
// Hintergrund in Bildschirmfarben, damit die Papiertöne exakt bleiben
// ---------------------------------------------------------------------------
const rgb = (hex) => new THREE.Vector3(
  parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255,
);

const BACKDROP_GLSL = /* glsl */`
  uniform float uSky;      // 0 = Papier, 1 = Himmel
  uniform float uCalm;     // Ausschnitt "nur Haus": Himmel ruhiger
  uniform vec3 uPaper;
  uniform vec3 uPaperEdge;
  uniform vec3 uHorizon;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyTop;
  uniform vec3 uHills;
  uniform vec3 uLandFar;
  uniform vec3 uLandNear;
  uniform mat4 uProjInv;
  uniform mat4 uCamWorld;
  uniform float uHorizonY; // Bildhöhe des Horizonts (0 unten, 1 oben)
  uniform float uSpan;     // senkrechter Bildwinkel in rad
  ${NOISE_GLSL}
  vec3 backdrop(vec2 uv) {
    float d = length((uv - vec2(0.5, 0.55)) * vec2(1.15, 1.25));
    vec3 paper = mix(uPaper, uPaperEdge, smoothstep(0.15, 0.95, d));
    if (uSky < 0.5) return paper;
    vec4 a = uProjInv * vec4(uv * 2.0 - 1.0, -1.0, 1.0);
    vec4 b = uProjInv * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
    vec3 dir = normalize((uCamWorld * vec4(b.xyz / b.w - a.xyz / a.w, 0.0)).xyz);
    // Höhe über dem gezeigten Horizont; er bleibt auch beim Blick von oben knapp im Bild
    float y = (uv.y - uHorizonY) * uSpan;
    float az = atan(dir.z, dir.x);
    vec3 sky = mix(uHorizon, uSkyMid, smoothstep(0.004, 0.085, y));
    sky = mix(sky, uSkyTop, smoothstep(0.07, 0.42, y));
    vec2 cp = normalize(dir.xz + 1e-5) / (max(y, 0.0) + 0.16);
    float cloud = smoothstep(0.5, 0.86, rigFbm(cp * 1.25)) * smoothstep(0.02, 0.14, y);
    sky = mix(sky, vec3(0.975, 0.965, 0.945), cloud * 0.75);
    // unter dem Horizont: heller Dunst, nach unten ruhige Weite
    vec3 land = mix(uHorizon, uLandFar, smoothstep(0.0, 0.085, -y));
    land = mix(land, uLandNear, smoothstep(0.07, 0.45, -y));
    land *= 1.0 + (rigFbm(dir.xz / (max(-dir.y, 0.0) + 0.1) * 1.3) - 0.5) * 0.1 * smoothstep(0.03, 0.16, -y);
    vec3 col = mix(sky, land, smoothstep(-0.003, 0.004, -y));
    // ferne Höhenzüge im Dunst als weicher Horizont
    float crest = 0.008 + 0.03 * rigFbm(vec2(az * 3.2, 1.7)) + 0.005 * rigNoise(vec2(az * 38.0, 5.0));
    float hill = smoothstep(crest + 0.003, crest - 0.004, y) * smoothstep(-0.045, -0.002, y);
    col = mix(col, mix(uHorizon, uHills, 0.45 + 0.35 * smoothstep(crest, 0.0, y)), hill);
    // Schleier am Horizont
    col = mix(col, uHorizon, 0.35 * exp(-abs(y + 0.012) * 55.0));
    return mix(col, paper, uCalm);
  }`;

const QUAD_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

export function createRenderRig({ canvas, quality = 'high' } = {}) {
  const low = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: low, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // nur einmal je Bild, nicht auch im AO-Durchgang
  renderer.info.autoReset = false; // Zähler über alle Durchgänge eines Bildes

  const scene = new THREE.Scene();
  const environment = createEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.92;

  const sun = new THREE.DirectionalLight('#ffdfb4', 3.3);
  sun.castShadow = true;
  const shadowSize = Math.min(low ? 1024 : 4096, renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.intensity = 0.92;
  // Schwaches Gegenlicht ohne Schatten: die Schattenseiten behalten Form
  const fill = new THREE.DirectionalLight('#dde4f0', 0.55);
  fill.position.set(-0.75, 0.35, 0.6);
  scene.add(sun, sun.target, fill);

  const backdropUniforms = {
    uSky: { value: 0 },
    uCalm: { value: 0 },
    uPaper: { value: rgb('#f6f3ec') },
    uPaperEdge: { value: rgb('#e8e3d7') },
    uHorizon: { value: rgb('#eceae2') },
    uSkyMid: { value: rgb('#bdd3e8') },
    uSkyTop: { value: rgb('#8cb0d8') },
    uHills: { value: rgb('#93a597') },
    uLandFar: { value: rgb('#cdd2c3') },
    uLandNear: { value: rgb('#d3d2c2') },
    uProjInv: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uHorizonY: { value: 0.8 },
    uSpan: { value: 0.66 },
  };

  const shadowBox = new THREE.Box3(new THREE.Vector3(-20, -3, -20), new THREE.Vector3(20, 10, 20));

  // ---- Schatten an einen Quader anpassen ----
  function fitShadows(box3) {
    if (box3 && !box3.isEmpty()) shadowBox.copy(box3);
    const center = shadowBox.getCenter(new THREE.Vector3());
    const radius = shadowBox.getSize(new THREE.Vector3()).length() / 2;
    sun.position.copy(center).addScaledVector(SUN_DIRECTION, radius + 30);
    sun.target.position.copy(center);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();

    const view = new THREE.Matrix4().lookAt(sun.position, center, THREE.Object3D.DEFAULT_UP)
      .setPosition(sun.position).invert();
    const bounds = new THREE.Box3();
    const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      p.set(
        i & 1 ? shadowBox.max.x : shadowBox.min.x,
        i & 2 ? shadowBox.max.y : shadowBox.min.y,
        i & 4 ? shadowBox.max.z : shadowBox.min.z,
      ).applyMatrix4(view);
      bounds.expandByPoint(p);
    }
    const cam = sun.shadow.camera;
    cam.left = bounds.min.x - 0.5;
    cam.right = bounds.max.x + 0.5;
    cam.bottom = bounds.min.y - 0.5;
    cam.top = bounds.max.y + 0.5;
    cam.near = Math.max(0.5, -bounds.max.z - 25); // Bäume/Nachbarn über dem Ausschnitt werfen mit
    cam.far = -bounds.min.z + 2;
    cam.updateProjectionMatrix();
    const texel = Math.max(cam.right - cam.left, cam.top - cam.bottom) / shadowSize;
    // in Weltmaß: groß genug gegen Streifen, klein genug, damit Schatten am Fuß anschließen
    sun.shadow.normalBias = texel * 1.4;
    sun.shadow.bias = -(texel * 0.35) / (cam.far - cam.near);
  }
  fitShadows(shadowBox);

  // ---- Nachbearbeitung ----
  let post = null;
  if (!low) {
    const sceneTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const gtao = new GTAOPass(scene, new THREE.PerspectiveCamera(), 1, 1);
    gtao.output = GTAOPass.OUTPUT.Off;
    gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 0.9, scale: 1.25, samples: 16, distanceFallOff: 1 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    // three nimmt auch bei orthografischer Kamera den Strahl zum Augpunkt an; hier sind die Strahlen parallel.
    gtao.gtaoMaterial.fragmentShader = gtao.gtaoMaterial.fragmentShader.replace(
      'vec3 viewDir = normalize(-viewPos.xyz);',
      `#if PERSPECTIVE_CAMERA == 1
        vec3 viewDir = normalize(-viewPos.xyz);
      #else
        vec3 viewDir = vec3(0.0, 0.0, 1.0);
      #endif`,
    );
    // Durchsichtiges (Glas, ausgeblendete Nachbarn, Flächenmarkierungen) verdeckt nichts
    const hidden = [];
    gtao._overrideVisibility = () => {
      scene.traverseVisible((o) => {
        const m = o.material;
        const skip = o.isPoints || o.isLine || o.isSprite
          || (m && !Array.isArray(m) && (m.transparent || !m.visible || !m.depthWrite));
        if (skip) hidden.push(o);
      });
      for (const o of hidden) o.visible = false;
    };
    gtao._restoreVisibility = () => {
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    };

    const composite = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...backdropUniforms,
        tColor: { value: sceneTarget.texture },
        tAO: { value: gtao.gtaoMap },
        uAoStrength: { value: 0.9 },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: /* glsl */`
        uniform sampler2D tColor;
        uniform sampler2D tAO;
        uniform float uAoStrength;
        varying vec2 vUv;
        ${BACKDROP_GLSL}
        void main() {
          vec4 c = texture2D(tColor, vUv);
          vec3 back = backdrop(vUv);
          gl_FragColor = vec4(back, 1.0);
          if (c.a > 0.001) {
            vec3 col = c.rgb / c.a;
            // besonnte Flächen weniger abdunkeln: Verdeckung betrifft vor allem das Streulicht
            float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float ao = texture2D(tAO, vUv).r;
            col *= mix(1.0, ao, uAoStrength * (1.0 - 0.4 * smoothstep(0.3, 1.1, lum)));
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            gl_FragColor = vec4(mix(back, gl_FragColor.rgb, min(c.a, 1.0)), 1.0);
          }
          gl_FragColor.rgb += (rigHash(gl_FragCoord.xy) - 0.5) / 255.0;
        }`,
    });
    post = { sceneTarget, gtao, composite, quad: new FullScreenQuad(composite) };
  }

  // Ohne Nachbearbeitung: Hintergrund zuerst als Vollbild, dann die Szene darüber
  let backdropQuad = null;
  if (low) {
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: backdropUniforms,
      vertexShader: QUAD_VERTEX,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        ${BACKDROP_GLSL}
        void main() {
          gl_FragColor = vec4(backdrop(vUv) + (rigHash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
        }`,
    });
    backdropQuad = { material, quad: new FullScreenQuad(material) };
  }

  // Wo der Horizont im Bild liegt. Beim Blick steil nach unten läge er weit über dem Bild: dann wird
  // er weich unter den oberen Rand gezogen, damit immer ein Streifen Himmel bleibt.
  const ahead = new THREE.Vector3(), eye = new THREE.Vector3();
  function placeHorizon(camera) {
    if (!camera.isPerspectiveCamera) return;
    camera.getWorldDirection(ahead);
    const down = Math.asin(THREE.MathUtils.clamp(-ahead.y, -1, 1));
    ahead.y = 0;
    if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
    eye.setFromMatrixPosition(camera.matrixWorld);
    ahead.normalize().multiplyScalar(camera.far * 0.5).add(eye).project(camera);
    const real = down > 1.2 ? 4 : ahead.y * 0.5 + 0.5;
    const limit = THREE.MathUtils.lerp(0.8, 0.86, THREE.MathUtils.smoothstep(down, 0.45, 0.95));
    const knee = limit - 0.14;
    backdropUniforms.uHorizonY.value = real <= knee ? real : knee + 0.14 * (1 - Math.exp(-(real - knee) / 0.14));
    backdropUniforms.uSpan.value = THREE.MathUtils.degToRad(camera.fov / camera.zoom);
  }

  function render(camera) {
    camera.updateMatrixWorld();
    placeHorizon(camera);
    backdropUniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
    backdropUniforms.uCamWorld.value.copy(camera.matrixWorld);
    renderer.shadowMap.needsUpdate = true;
    renderer.info.reset();

    if (!post) {
      renderer.setRenderTarget(null);
      renderer.autoClear = false;
      renderer.clear();
      backdropQuad.quad.render(renderer);
      renderer.render(scene, camera);
      renderer.autoClear = true;
      return;
    }

    const { sceneTarget, gtao, quad } = post;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(sceneTarget);
    renderer.render(scene, camera);

    const perspective = camera.isPerspectiveCamera ? 1 : 0;
    if (gtao.gtaoMaterial.defines.PERSPECTIVE_CAMERA !== perspective) {
      gtao.gtaoMaterial.defines.PERSPECTIVE_CAMERA = perspective;
      gtao.gtaoMaterial.needsUpdate = true;
    }
    gtao.camera = camera;
    gtao.render(renderer, null, sceneTarget);

    renderer.setRenderTarget(null);
    quad.render(renderer);
  }

  function setSize(w, h, pixelRatio = 1) {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    if (!post) return;
    const width = Math.max(1, Math.floor(w * pixelRatio));
    const height = Math.max(1, Math.floor(h * pixelRatio));
    const samples = width * height > 4e6 ? 2 : 4; // bei sehr feinen Bildschirmen genügt weniger MSAA
    if (post.sceneTarget.samples !== samples) {
      post.sceneTarget.samples = samples;
      post.sceneTarget.dispose();
    }
    post.sceneTarget.setSize(width, height);
    const k = Math.min(1, Math.sqrt(AO_MAX_PIXELS / (width * height)));
    post.gtao.setSize(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)));
  }

  return {
    renderer,
    scene,
    setStyle(style) { backdropUniforms.uSky.value = style === '3d' ? 1 : 0; },
    setScope(scope) { backdropUniforms.uCalm.value = scope === 'house' ? 0.55 : 0; },
    fitShadows,
    setSize,
    render,
    dispose() {
      if (post) {
        post.sceneTarget.dispose();
        post.gtao.dispose();
        post.gtao.gtaoMaterial.dispose(); // von GTAOPass.dispose() nicht erfasst
        post.gtao.blendMaterial.dispose();
        post.composite.dispose();
        post.quad.dispose();
      }
      if (backdropQuad) {
        backdropQuad.material.dispose();
        backdropQuad.quad.dispose();
      }
      environment.dispose();
      scene.environment = null;
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
