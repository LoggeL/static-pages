/**
 * The workshop / studio environment that every PBR surface reflects. It is a small scene of
 * emissive panels that is prefiltered once with PMREM, so no image files are needed.
 *
 * Match the workshop's ceiling strips, windows and sectional door. A darker floor and the
 * lift posts give the metal something dark to reflect between the bright light sources.
 */
import * as THREE from 'three';

// Reflection proxy for models/workshop/room. It is built only while baking the PMREM.
const ROOM = { w: 9.5, h: 3.9, d: 10.6, x: -0.65, z: 0.3 } as const;

function panel(
  w: number,
  h: number,
  color: number,
  intensity: number,
  position: [number, number, number],
  lookAt: [number, number, number],
): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  material.color.multiplyScalar(intensity);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.position.set(...position);
  m.lookAt(...lookAt);
  return m;
}

/**
 * A panel whose light fades out towards its edges (added onto the wall behind it). Hard-edged boxes
 * show up in the nearly flat, glossy bonnet as grey patches that look like paint.
 */
function softbox(
  w: number,
  h: number,
  color: number,
  intensity: number,
  position: [number, number, number],
  lookAt: [number, number, number],
): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(w, h, 12, 12);
  const uv = geometry.getAttribute('uv');
  const base = new THREE.Color(color).multiplyScalar(intensity);
  const colors: number[] = [];
  for (let i = 0; i < uv.count; i++) {
    const across = Math.sin(Math.PI * uv.getY(i));
    const along = THREE.MathUtils.smoothstep(0.5 - Math.abs(uv.getX(i) - 0.5), 0, 0.22);
    const k = across * across * along;
    colors.push(base.r * k, base.g * k, base.b * k);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const m = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  m.position.set(...position);
  m.lookAt(...lookAt);
  return m;
}

function buildRoom(): THREE.Scene {
  const scene = new THREE.Scene();

  // Shell with a vertical gradient baked into vertex colours.
  const geometry = new THREE.BoxGeometry(ROOM.w, ROOM.h, ROOM.d, 1, 8, 1);
  geometry.translate(ROOM.x, ROOM.h / 2, ROOM.z);
  const position = geometry.getAttribute('position');
  const colors: number[] = [];
  const low = new THREE.Color().setRGB(0.038, 0.041, 0.046);
  const mid = new THREE.Color().setRGB(0.19, 0.2, 0.22);
  const high = new THREE.Color().setRGB(0.063, 0.071, 0.083);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / ROOM.h;
    if (y < 0.4) c.copy(low).lerp(mid, THREE.MathUtils.smoothstep(y, 0.2, 0.4));
    else c.copy(mid).lerp(high, THREE.MathUtils.smoothstep(y, 0.7, 1));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  scene.add(panel(ROOM.w, ROOM.d, 0xe9dfd4, 0.14, [ROOM.x, 0.01, ROOM.z], [ROOM.x, 1, ROOM.z]));
  // Indirect bounce in the bay, without a rectangular line across the bumpers.
  scene.add(softbox(5.2, 7.6, 0xfff3e5, 0.16, [0, 0.02, 0], [0, 1, 0]));
  for (const x of [-4.3, -2.35, 2.35]) {
    for (const z of [-2.9, 0, 2.9]) {
      scene.add(panel(0.22, 2.02, 0xf3f8ff, 12, [x, 3.51, z], [x, 0, z]));
    }
  }

  // The headlamps, glass and machined faces pick up the individual window frames.
  for (const x of [-3.35, -1.15, 1.15, 3.35]) {
    for (const dx of [-0.395, 0.395]) {
      scene.add(panel(0.74, 0.9, 0xd7e9ff, 4.6, [x + dx, 2.55, 5.57], [x + dx, 2.55, 0]));
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = -1.6 + i * 0.64;
    scene.add(panel(0.52, 0.21, 0xd6e8ff, 3.4, [x, 1.97, -4.87], [x, 1.97, 0]));
  }
  scene.add(panel(1.5, 0.95, 0xd7e9ff, 3.8, [-5.37, 2.4, -3.1], [0, 2.4, -3.1]));
  scene.add(softbox(5.2, 0.85, 0xffefdd, 3.1, [-5.2, 1.85, 0.65], [0, 1.0, 0.65]));
  scene.add(softbox(4.6, 1.0, 0xcfdeff, 2.6, [3.95, 2.05, -0.35], [0, 1.0, -0.35]));

  // A few dark and coloured shapes so that reflections have structure.
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number): void => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    scene.add(m);
  };
  for (const x of [-1.35, 1.35]) box(0.2, 2.9, 0.3, 0x252a32, x, 1.45, 0);
  for (const z of [-3.9, -1.45, 1.45, 3.9]) box(ROOM.w, 0.17, 0.14, 0x272e35, ROOM.x, 3.79, z);
  box(0.6, 1.0, 2.4, 0x431d21, 3.7, 0.5, 0.8);
  box(0.5, 2.1, 1.0, 0x14181f, 3.7, 1.05, -2.6);
  box(3.9, 2.95, 0.1, 0x686b72, 0, 1.475, -4.94);
  box(0.7, 1.1, 0.7, 0x161a20, -4.8, 0.55, -2.4);

  return scene;
}

export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = buildRoom();
  const target = pmrem.fromScene(room, 0.009, 0.1, 40, { position: new THREE.Vector3(0, 1.15, 0) });
  room.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return target;
}
