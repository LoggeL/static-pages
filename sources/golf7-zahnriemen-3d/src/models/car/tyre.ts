import * as THREE from 'three';
import { canvasTexture } from './util';

/**
 * Unwrap the tyre round the axle. The long direction follows the circumference, the other
 * follows the profile from the outboard bead over the shoulders to the inboard bead.
 */
export function tyreSurface(geometry: THREE.BufferGeometry, profile: [number, number][], segments: number): void {
  const arc = [0];
  for (let i = 1; i < profile.length; ++i) {
    const [r, z] = profile[i];
    arc.push(arc[i - 1] + Math.hypot(r - profile[i - 1][0], z - profile[i - 1][1]));
  }
  const uv: number[] = [];
  for (let i = 1; i < arc.length; ++i) {
    for (const distance of [arc[i - 1], arc[i]]) {
      for (let k = 0; k <= segments; ++k) {
        uv.push(k / segments, distance / arc[arc.length - 1]);
      }
    }
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
}

/** The deep drainage grooves are real geometry. The alternating sipes and mould marks
 * are shallow enough to put on a single shared height map instead of thousands of facets. */
export function tyreCompound(): THREE.MeshStandardMaterial {
  const bump = canvasTexture(2048, 512, (ctx, width, height) => {
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#d4d4d4';
    for (const y of [20, 32, 90, 94, 418, 485]) ctx.fillRect(0, y, width, 2);
    for (let i = 0; i < 4; ++i) {
      const x = (i + 0.5) * width / 4;
      ctx.save();
      ctx.translate(x, 45);
      ctx.scale(-1, -1);
      ctx.textAlign = 'center';
      ctx.font = 'bold 28px Arial, sans-serif';
      ctx.fillText(i % 2 ? 'RADIAL' : 'TUBELESS', 0, 0);
      ctx.restore();
      for (const side of [-1, 1]) {
        for (let j = 0; j < 20; j++) ctx.fillRect(x + side * (106 + j * 6), 53, 3, 12);
      }
    }
    const cut = (x: number, y: number, dx: number, dy: number, width: number): void => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * 0.7, y + dy * 0.32, x + dx, y + dy);
      ctx.stroke();
    };
    ctx.strokeStyle = '#252525';
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 64; ++i) {
        const x = i * 32 + (side === 1 ? 12 : 0) + (i % 2 ? 2 : 0);
        cut(x, 256 + side * 141, 13, -side * 79, 5);
        cut(x + 13, 256 + side * 135, 9, -side * 48, 1.8);
        cut(x + 13, 256 + side * 44, -16, -side * 34, 3);
      }
    }
  });
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({
    color: 0x292a2d,
    map: bump,
    roughness: 0.79,
    bumpMap: bump,
    bumpScale: 1.15,
  });
}
