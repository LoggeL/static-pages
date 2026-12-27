/**
 * Translucent "x-ray" look for occluders. Shared materials are never modified: meshes temporarily
 * get a ghost material and receive their original material object back afterwards.
 */
import * as THREE from 'three';

interface Ghosted {
  original: THREE.Material | THREE.Material[];
  applied: THREE.Material | THREE.Material[];
  castShadow: boolean;
  renderOrder: number;
}

/** Large body panels (`userData.faintGhost`) are drawn much weaker: seen edge on they form bars. */
const FAINT = 0.3;

const VERTEX = /* glsl */ `
  #include <common>
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    vNormalView = transformedNormal;
    #include <begin_vertex>
    #include <project_vertex>
    vViewPos = -mvPosition.xyz;
  }`;

const FRAGMENT = /* glsl */ `
  uniform vec3 tint;
  uniform float strength;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    float facing = abs(dot(normalize(vNormalView), normalize(vViewPos)));
    float rim = pow(1.0 - facing, 3.0);
    // Strong enough that a single part (an install preview) reads, weak enough to look through.
    gl_FragColor = vec4(tint * (0.75 + rim * 0.9), (0.065 + rim * 0.38) * strength);
  }`;

export class Ghoster {
  private readonly meshes = new Map<THREE.Mesh, Ghosted>();
  private readonly materials = new Map<THREE.Material, THREE.ShaderMaterial>();
  private readonly faint = new Map<THREE.Material, THREE.ShaderMaterial>();

  private ghostOf(source: THREE.Material, faint: boolean): THREE.Material {
    const cache = faint ? this.faint : this.materials;
    let ghost = cache.get(source);
    if (!ghost) {
      const color = (source as THREE.MeshStandardMaterial).color;
      const tint = new THREE.Color(0.38, 0.52, 0.75);
      if (color?.isColor) tint.lerp(color, 0.35);
      ghost = new THREE.ShaderMaterial({
        uniforms: { tint: { value: tint }, strength: { value: faint ? FAINT : 1 } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
      });
      ghost.name = `ghost:${source.name}`;
      cache.set(source, ghost);
    }
    return ghost;
  }

  private ghostFor(mesh: THREE.Mesh, material: THREE.Material | THREE.Material[]): THREE.Material | THREE.Material[] {
    const faint = mesh.userData.faintGhost === true;
    return Array.isArray(material) ? material.map((m) => this.ghostOf(m, faint)) : this.ghostOf(material, faint);
  }

  set(objects: THREE.Object3D[]): void {
    const wanted = new Set<THREE.Mesh>();
    for (const object of objects) {
      object.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) wanted.add(o as THREE.Mesh);
      });
    }
    for (const [mesh, record] of this.meshes) {
      if (wanted.has(mesh)) continue;
      // A module may have swapped the material meanwhile; then its choice wins.
      if (mesh.material === record.applied) mesh.material = record.original;
      mesh.castShadow = record.castShadow;
      mesh.renderOrder = record.renderOrder;
      this.meshes.delete(mesh);
    }
    for (const mesh of wanted) {
      if (this.meshes.has(mesh)) continue;
      const original = mesh.material;
      const applied = this.ghostFor(mesh, original);
      this.meshes.set(mesh, { original, applied, castShadow: mesh.castShadow, renderOrder: mesh.renderOrder });
      mesh.material = applied;
      mesh.castShadow = false;
      mesh.renderOrder = 5;
    }
  }

  /** Re-apply to meshes whose material was replaced by their module while ghosted. */
  sync(): void {
    for (const [mesh, record] of this.meshes) {
      if (mesh.material === record.applied) continue;
      record.original = mesh.material;
      record.applied = this.ghostFor(mesh, record.original);
      mesh.material = record.applied;
    }
  }

  dispose(): void {
    this.set([]);
    for (const cache of [this.materials, this.faint]) {
      for (const material of cache.values()) material.dispose();
      cache.clear();
    }
  }
}
