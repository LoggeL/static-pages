/** Screen position of the target marker, pinned to the edge of the free area when out of sight. */
import * as THREE from 'three';
import type { Insets } from './camera';

export interface Marker {
  x: number;
  y: number;
  onScreen: boolean;
}

const MARGIN = 30;

/** `camera.matrixWorld` must be up to date. Coordinates are CSS pixels of the viewport. */
export function markerAt(
  point: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  insets: Insets,
): Marker {
  const left = insets.left;
  const top = insets.top;
  const right = Math.max(left + 2 * MARGIN, width - insets.right);
  const bottom = Math.max(top + 2 * MARGIN, height - insets.bottom);

  const local = point.clone().applyMatrix4(camera.matrixWorld.clone().invert());
  const behind = local.z > -camera.near;
  const ndc = point.clone().project(camera);
  const x = ((ndc.x + 1) / 2) * width;
  const y = ((1 - ndc.y) / 2) * height;
  if (!behind && x >= left && x <= right && y >= top && y <= bottom) return { x, y, onScreen: true };

  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  // behind the camera the projection is mirrored, so use the direction in view space
  let dx = behind ? local.x : x - cx;
  let dy = behind ? -local.y : y - cy;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dy = 1;
  const halfWidth = (right - left) / 2 - MARGIN;
  const halfHeight = (bottom - top) / 2 - MARGIN;
  const k = Math.min(halfWidth / Math.max(Math.abs(dx), 1e-9), halfHeight / Math.max(Math.abs(dy), 1e-9));
  dx *= k;
  dy *= k;
  return { x: cx + dx, y: cy + dy, onScreen: false };
}
