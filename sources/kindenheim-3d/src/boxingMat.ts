import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function ringCanvas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#205965';
  c.fillRect(0, 0, 1024, 512);
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side < 0 ? 0 : 1024, 0);
    c.scale(-side, 1);
    c.fillStyle = side < 0 ? '#2568af' : '#c74637';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(156, 0);
    c.lineTo(48, 154);
    c.lineTo(48, 358);
    c.lineTo(156, 512);
    c.lineTo(0, 512);
    c.fill();
    c.restore();
  }
  c.strokeStyle = '#dfb35f';
  c.lineWidth = 9;
  c.strokeRect(16, 16, 992, 480);
  c.strokeStyle = '#f6ebc5';
  c.lineWidth = 3;
  c.strokeRect(29, 29, 966, 454);
  c.save();
  c.translate(512, 256);
  c.globalAlpha = .54;
  c.strokeStyle = c.fillStyle = '#e9cf87';
  for (const r of [131, 117]) {
    c.lineWidth = r === 131 ? 7 : 3;
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.stroke();
  }
  for (const angle of [-.54, 0, .54]) {
    c.save();
    c.translate(0, 82);
    c.rotate(angle);
    const h = angle ? 141 : 178;
    c.fillRect(-3, -h + 8, 6, h);
    for (let j = 0; j < 5; j++) for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 10, -h + 25 + j * 16, 6, 14, s * .72, 0, 2 * Math.PI);
      c.fill();
    }
    c.beginPath();
    c.ellipse(0, -h + 10, 6, 15, 0, 0, 2 * Math.PI);
    c.fill();
    c.restore();
  }
  c.restore();

  // A woven finish and some light wear in the footprint of the sparring area.
  c.fillStyle = '#06172220';
  for (let y = 0; y < 512; y += 3) c.fillRect(0, y, 1024, 1);
  c.fillStyle = '#fff6db12';
  for (let x = 0; x < 1024; x += 3) c.fillRect(x, 0, 1, 512);
  for (const x of [307, 717]) {
    const fade = c.createRadialGradient(x, 256, 0, x, 256, 215);
    fade.addColorStop(0, '#f7ede630');
    fade.addColorStop(1, '#f7ede600');
    c.fillStyle = fade;
    c.fillRect(x - 215, 0, 430, 512);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Local Y=0 is the standing surface. The front and sides stay clear for the camera. */
export function createBoxingMat(): THREE.Group {
  const mat = new THREE.Group();
  mat.name = 'BoxingMat';
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 1.7).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: ringCanvas(), roughness: .95 })
  );
  surface.receiveShadow = true;
  mat.add(surface);

  const parts: THREE.BufferGeometry[] = [];
  function part(geometry: THREE.BufferGeometry, hex: number) {
    const colour = new THREE.Color(hex);
    const colours = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) colour.toArray(colours, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    parts.push(geometry);
  }
  part(new THREE.BoxGeometry(3.3, .136, 1.7).translate(0, -.072, 0), 0x17424a);
  part(new THREE.BoxGeometry(3.302, .027, 1.704).translate(0, -.014, 0), 0xe7b657);
  part(new THREE.BoxGeometry(3.302, .012, 1.704).translate(0, -.116, 0), 0x937244);
  const x = 1.565, z = -.798;
  for (const side of [-1, 1]) {
    const colour = side < 0 ? 0x2167bc : 0xcc392d;
    const profile = [[.068, 0], [.091, .04], [.09, .146], [.079, .16], [.088, .174], [.1, .21],
      [.1, 1.006], [.095, 1.034], [.081, 1.052], [.052, 1.06], [0, 1.062]];
    part(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 18).translate(side * x, 0, z), colour);
    for (const y of [.22, .97]) {
      part(new THREE.CylinderGeometry(.102, .102, .032, 18, 1, true).translate(side * x, y, z), 0xf3e7c9);
      part(new THREE.CylinderGeometry(.102, .102, .009, 18, 1, true).translate(side * x, y - .03, z), 0xe3b158);
    }
    part(new THREE.BoxGeometry(.24, .132, .01).translate(side * 1.527, -.072, .853), colour);
  }
  for (const y of [.39, .846]) {
    const rope = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-x, y, z), new THREE.Vector3(0, y - .125, z), new THREE.Vector3(x, y, z)
    );
    part(new THREE.TubeGeometry(rope, 28, .018, 8), 0xefe0bd);
    for (const side of [-1, 1]) {
      const sleeve = new THREE.LineCurve3(rope.getPoint(.5 + side * .399), rope.getPoint(.5 + side * .478));
      part(new THREE.TubeGeometry(sleeve, 2, .024, 10), side < 0 ? 0x2862af : 0xb8342a);
    }
  }
  const frame = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }));
  frame.castShadow = frame.receiveShadow = true;
  mat.add(frame);
  return mat;
}
