/**
 * The workshop / studio environment that every PBR surface reflects. It is a small scene of
 * emissive panels that is prefiltered once with PMREM, so no image files are needed.
 *
 * The layout matches the workshop module: light strips run along Z under the ceiling, a daylight
 * window band sits on the front wall and soft boxes at body height draw long highlights along the
 * flanks of the car. The floor and a low panel ring are deliberately fairly bright, so that parts
 * seen from underneath still have something to reflect.
 */
import * as THREE from 'three';

const ROOM = { w: 11, h: 4.2, d: 12 } as const;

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
  geometry.translate(0, ROOM.h / 2, 0);
  const position = geometry.getAttribute('position');
  const colors: number[] = [];
  const low = new THREE.Color().setRGB(0.12, 0.115, 0.11);
  const mid = new THREE.Color().setRGB(0.3, 0.31, 0.33);
  const high = new THREE.Color().setRGB(0.11, 0.12, 0.14);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / ROOM.h;
    if (y < 0.35) c.copy(low).lerp(mid, y / 0.35);
    else c.copy(mid).lerp(high, (y - 0.35) / 0.65);
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  // Floor: warm mid grey with a brighter pool in the middle (bounce light for undersides).
  scene.add(panel(ROOM.w, ROOM.d, 0xffffff, 0.27, [0, 0.01, 0], [0, 1, 0]));
  scene.add(panel(4.6, 6.2, 0xfff1e0, 0.58, [0, 0.02, 0], [0, 1, 0]));

  // Ceiling light strips.
  for (const x of [-2.35, 2.35]) {
    for (const z of [-2.9, 0, 2.9]) {
      scene.add(panel(0.34, 2.35, 0xf4f8ff, 7.5, [x, ROOM.h - 0.05, z], [x, 0, z]));
    }
  }
  scene.add(panel(0.22, 3.2, 0xffffff, 4.5, [0, ROOM.h - 0.06, -0.2], [0, 0, -0.2]));

  // Soft boxes at body height: warm on the working side (-X), cool opposite.
  scene.add(softbox(4.2, 1.2, 0xfff0dd, 3.0, [-5.3, 1.75, 0.6], [0, 1.0, 0.6]));
  scene.add(softbox(3.6, 0.7, 0xdce8ff, 1.5, [5.3, 2.05, -0.4], [0, 1.0, -0.4]));
  // Daylight window band on the front wall.
  for (const x of [-3, -1, 1, 3]) {
    scene.add(panel(1.5, 0.85, 0xcfe2ff, 2.8, [x, 2.6, 5.85], [x, 1.5, 0]));
  }
  // Low panels near the floor, all round.
  scene.add(panel(5, 0.35, 0xffffff, 0.75, [-5.4, 0.35, 0], [0, 0.6, 0]));
  scene.add(panel(5, 0.35, 0xffffff, 0.55, [5.4, 0.35, 0], [0, 0.6, 0]));
  scene.add(panel(4, 0.35, 0xffffff, 0.55, [0, 0.35, 5.9], [0, 0.6, 0]));
  scene.add(panel(4, 0.35, 0xffffff, 0.45, [0, 0.35, -5.9], [0, 0.6, 0]));

  // A few dark and coloured shapes so that reflections have structure.
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number): void => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    scene.add(m);
  };
  box(0.6, 1.0, 2.4, 0x241512, 4.9, 0.5, 0.8);
  box(0.5, 2.1, 1.0, 0x14181f, 4.9, 1.05, -2.6);
  box(3.2, 2.6, 0.1, 0x30343a, -1.0, 1.3, -5.9);
  box(0.3, 3.2, 0.3, 0x1a0f0e, -3.4, 1.6, -3.4);
  box(0.7, 1.1, 0.7, 0x161a20, -4.8, 0.55, -2.4);

  return scene;
}

export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = buildRoom();
  const target = pmrem.fromScene(room, 0.015, 0.1, 40, { position: new THREE.Vector3(0, 1.15, 0) });
  room.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return target;
}
