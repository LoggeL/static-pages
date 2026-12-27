import * as THREE from 'three';
import type { PartHandle } from '../core/types';

// A second WebGL context needs its own GPU resources. Keep only the pixels in common.
// Texture.copy normally marks the original Source for re-upload as well.
function copyMap(map: THREE.Texture): THREE.Texture {
  const local = Object.create(map) as THREE.Texture;
  local.source = new THREE.TextureSource(map.image);
  return local.clone();
}

/** One still frame of the real assembly, independent of subsequent work on the car. */
export function specimen(handle: PartHandle) {
  const geometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const materials = new Map<THREE.Material, THREE.Material>();
  const maps = new Map<THREE.Texture, THREE.Texture>();
  const material = (from: THREE.Material): THREE.Material => {
    const known = materials.get(from);
    if (known) return known;
    const to = from.clone();
    // Preserve the paint shader that keeps stripes off the inner panels.
    to.onBeforeCompile = from.onBeforeCompile;
    for (const [key, value] of Object.entries(from)) {
      if (!(value instanceof THREE.Texture)) continue;
      if (value.isRenderTargetTexture) {
        Reflect.set(to, key, null);
        continue;
      }
      if (!maps.has(value)) maps.set(value, copyMap(value));
      Reflect.set(to, key, maps.get(value));
    }
    materials.set(from, to);
    return to;
  };

  function copy(node: THREE.Object3D): THREE.Object3D {
    const item = node.clone(false);
    if (item instanceof THREE.Mesh) {
      const geo = item.geometry;
      if (!geometries.has(geo)) geometries.set(geo, new THREE.BufferGeometry().copy(geo));
      item.geometry = geometries.get(geo)!;
      // The window regulator folds the vertices below the waistline back
      // into the door skin. Inspect the complete pane, even when lowered.
      if (node === handle.object && node.userData.restPositions) {
        const glass = node.userData.restPositions() as Float32Array;
        item.geometry.setAttribute('position', new THREE.BufferAttribute(glass.slice(), 3));
        item.geometry.computeBoundingSphere();
        item.geometry.computeBoundingBox();
      }
      item.material = Array.isArray(item.material) ? item.material.map(material) : material(item.material);
    }
    for (const child of node.children) {
      if (child.visible && !(child instanceof THREE.Light)) item.add(copy(child));
    }
    return item;
  }

  // Ignore the lift, hinge angle and travel to the storage rack. Keep the true size
  // and all relative transforms, including the hidden root of a detached part.
  const part = copy(handle.object);
  part.visible = true;
  part.matrixAutoUpdate = true;
  part.position.set(0, 0, 0);
  part.quaternion.identity();
  const wheel = /^car\.wheel[FR][LR]$/.test(handle.id);
  const localView = handle.view.dir.clone().applyQuaternion(
    new THREE.Quaternion().setFromRotationMatrix(handle.object.matrixWorld).invert(),
  );
  const bounds = (): THREE.Box3 => new THREE.Box3().setFromObject(part, true);
  const shape = bounds().getSize(new THREE.Vector3());
  if (handle.spinAxis) {
    part.quaternion.setFromUnitVectors(handle.spinAxis, new THREE.Vector3(0, 1, 0));
  } else if (!wheel) {
    if (localView.y < -0.5) part.rotation.x = Math.PI;
    if (shape.z > shape.x * 1.18) part.rotateY(localView.x > 0 ? -Math.PI / 2 : Math.PI / 2);
    else if (localView.z < -0.5) part.rotateY(Math.PI);
  }

  const box = bounds();
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z);
  const scale = span > 1e-6 ? 2 / span : 1;
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  part.position.copy(box.getCenter(new THREE.Vector3())).negate();
  root.add(part);
  const height = size.y * scale;
  const tilt = height < 0.6 ? 0.75 : height < 1.2 ? 0.49 : 0.22;

  // Separate physical subassemblies only. Keep decals, seals, fasteners and
  // surfaces batched by material attached to the piece they belong to.
  const spread: { node: THREE.Object3D; origin: THREE.Vector3; offset: THREE.Vector3 }[] = [];
  let spreadYaw = -1.02;
  function shift(node: THREE.Object3D, x: number, y: number, z: number): void {
    spread.push({ node, origin: node.position.clone(), offset: new THREE.Vector3(x, y, z).multiplyScalar(span) });
  }
  if (wheel) {
    part.traverse(node => {
      if (node.name === 'tyre') shift(node, 0, 0, -0.55);
      else if (/^car\.wheelBolt/.test(node.name)) shift(node, 0, 0, 0.42);
    });
  } else if (/^car\.door(?:Carrier)?[FR][LR]$/.test(handle.id)) {
    const side = handle.id.endsWith('L') ? 1 : -1;
    part.traverse(node => {
      if (node.name === 'car.doorTrim') shift(node, -0.28 * side, 0, 0);
      else if (/^car\.mirror\.|^mirrorCorner\./.test(node.name)) shift(node, 0.34 * side, 0, 0);
      else if (/^doorHandle/.test(node.name)) shift(node, 0.17 * side, 0, 0);
      else if (/^car\.window/.test(node.userData.partId ?? '')) shift(node, -0.1 * side, 0.16, 0);
    });
  } else if (/^car\.(headlight|fogLamp)[LR]$/.test(handle.id)) {
    const side = handle.id.endsWith('L') ? 1 : -1;
    spreadYaw = -0.65 * side;
    for (const node of part.children) {
      if (/^(lamp|fog)Lens\./.test(node.name)) shift(node, 0.11 * side, 0, 0.4);
      if (node.name.startsWith('car.headlightHousing.')) shift(node, -0.05 * side, 0, -0.34);
    }
  } else if (handle.id === 'timing.tensioner') {
    for (const node of part.children) {
      if (node.name === 'timing.eccentric') shift(node, 0, 0, 0.32);
      else if (node === part.children[0] || node.name === 'timing.tensionPointer') shift(node, 0, 0, -0.32);
    }
  } else if (handle.id === 'timing.lowerIdler' || handle.id === 'timing.upperIdler') {
    if (part.children.length === 2) {
      shift(part.children[0], 0, 0, -0.32);
      shift(part.children[1], 0, 0, 0.32);
    }
  } else if (handle.id === 'car.liner') {
    for (const node of part.children) if (node.name.startsWith('car.linerScrew')) shift(node, -0.33, 0, 0);
  }

  const lenses = [...materials.entries()].filter(([mat]) => mat.name === 'car.lens');
  const section = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  return {
    root, height, tilt, size, spreadYaw, canSpread: spread.length > 0,
    spread(amount: number): void {
      for (const { node, origin, offset } of spread) node.position.copy(origin).addScaledVector(offset, amount);
      for (const [source, mat] of lenses) mat.opacity = THREE.MathUtils.lerp(source.opacity, 0.43, amount);
    },
    cut(at: number | null): void {
      const planes = at === null ? null : [section];
      section.constant = (at ?? 0) * size.x * scale * 0.5;
      for (const [source, mat] of materials) {
        mat.clippingPlanes = planes;
        mat.side = planes ? THREE.DoubleSide : source.side;
      }
    },
    dispose(): void {
      part.traverse(node => { if (node instanceof THREE.InstancedMesh) node.dispose(); });
      for (const geo of geometries.values()) geo.dispose();
      for (const mat of materials.values()) mat.dispose();
      for (const map of maps.values()) map.dispose();
    },
  };
}

/** A machined platter with engraved index marks and three amber inserts. */
export function platter() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.translate(512, 512);
  const metal = c.createRadialGradient(0, 0, 120, 0, 0, 512);
  metal.addColorStop(0, '#525b68');
  metal.addColorStop(0.94, '#393f4a');
  metal.addColorStop(1, '#262a30');
  c.fillStyle = metal;
  c.fillRect(-512, -512, 1024, 1024);
  function arc(radius: number, line: number, color: string, start = 0, end = Math.PI * 2): void {
    c.strokeStyle = color;
    c.lineWidth = line;
    c.beginPath();
    c.arc(0, 0, radius, start, end);
    c.stroke();
  }
  for (let r = 120; r < 455; r += 3) arc(r, 1, '#15191f3d');
  arc(458, 3, '#20242c');
  arc(461, 1, '#8e97a4');
  arc(500, 2, '#20242c');
  arc(508, 3, '#737b86');
  for (let i = 0; i < 180; i++) {
    c.fillStyle = i % 15 === 0 ? '#ffbc37' : i % 5 === 0 ? '#c1c6cd' : '#78818e';
    c.fillRect(-1, 492, 2, i % 5 === 0 ? -22 : -10);
    c.rotate(Math.PI / 90);
  }
  for (let i = 0; i < 3; i++) arc(502, 5, '#ffb22f', (2 * i - 0.12) * Math.PI / 3, (2 * i + 0.12) * Math.PI / 3);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const group = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.CircleGeometry(1.47, 128), new THREE.MeshStandardMaterial({ map, roughness: 0.7, metalness: 0.25 }));
  cap.rotation.x = -Math.PI / 2;
  const edge = new THREE.Mesh(
    new THREE.CylinderGeometry(1.47, 1.43, 0.1, 128, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x343b47, metalness: 0.7, roughness: 0.34 }),
  );
  edge.position.y = -0.05;
  group.add(cap, edge);
  cap.material.transparent = edge.material.transparent = true;
  cap.renderOrder = edge.renderOrder = -20;
  return {
    group,
    opacity(value: number): void {
      cap.material.opacity = edge.material.opacity = value;
    },
    dispose(): void {
      map.dispose();
      for (const m of [cap, edge]) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
