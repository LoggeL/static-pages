import * as THREE from 'three';
import type { TerrainSystem } from './terrain';

export interface TourCheckpoint {
  id: number;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radiusM: number;
}

export interface TourStateSnapshot {
  activeIndex: number;
  total: number;
  completed: boolean;
  currentCheckpoint: TourCheckpoint | null;
  distanceToNextM: number;
  elapsedSec: number;
  drivenKm: number;
  justReachedName: string | null;
  justCompleted: boolean;
}

export const WEINLESE_CHECKPOINTS: TourCheckpoint[] = [
  {
    id: 1,
    name: 'Rathaus & Martinskirche',
    subtitle: 'Hauptstraße · Historische Ortsmitte',
    x: -27.6,
    z: -52.0,
    radiusM: 9.5,
  },
  {
    id: 2,
    name: 'Weingut Raspfambert',
    subtitle: 'Hauptstraße 44 · Pfälzer Hofreite',
    x: 77.0,
    z: -78.3,
    radiusM: 9.5,
  },
  {
    id: 3,
    name: 'Weinberge Nordhang',
    subtitle: 'Feldweg zwischen den Rebzeilen · über dem Burgweg',
    // On the field track between the vine rows (way/1459204107), not at the Burgweg junction below
    x: 320.0,
    z: -298.0,
    radiusM: 11.0,
  },
  {
    id: 4,
    name: 'Winzerhof Hauptstraße 107',
    subtitle: 'Westlicher Ortsrand · Fachwerk-Scheune',
    x: -429.1,
    z: 108.0,
    radiusM: 11.5,
  },
  {
    id: 5,
    name: 'Landwirtschaftliche Halle',
    subtitle: 'Raiffeisenstraße 16 · Maschinenhof',
    // In the yard in front of the hall's west gable with the open drive-in door (agri_halle colliders.json)
    x: 472.0,
    z: -6.4,
    radiusM: 12.0,
  },
  {
    id: 6,
    name: 'Ortsschild Kindenheim Ost',
    subtitle: 'L 450 · Ziel zwischen den Weinbergen',
    x: 564.5,
    z: -243.1,
    radiusM: 11.5,
  },
];

/** The full name and distance are already in the HUD. Anchor just the numbered pin over the route. */
function createCheckpointLabelSprite(num: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 156;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('[tour] 2D canvas context unavailable for the checkpoint label');

  ctx.fillStyle = 'rgba(16, 22, 18, 0.88)';
  ctx.strokeStyle = '#f2c56c';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 149);
  ctx.arc(64, 61, 54, Math.PI * 0.77, Math.PI * 2.23);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff4d8';
  ctx.font = '800 73px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // No size attenuation and no depth test: a waypoint label that stays legible from any distance and is
  // not swallowed by the house it stands behind.
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    sizeAttenuation: false,
    toneMapped: false,
    fog: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.center.set(0.5, 0.04);
  sprite.scale.set(0.052, 0.064, 1);
  sprite.renderOrder = 50;
  return sprite;
}

/**
 * Soft ring draped on the terrain at the capture radius (vertex alpha: 0 at both rims, 1 in the middle).
 * Vertices are in world space relative to the checkpoint origin on the ground.
 */
function createGroundRingGeometry(
  terrain: TerrainSystem,
  cx: number,
  cz: number,
  baseY: number,
  radiusM: number,
  halfWidthM: number
): THREE.BufferGeometry {
  const segments = 72;
  const radii = [radiusM - halfWidthM, radiusM, radiusM + halfWidthM];
  const alphas = [0, 1, 0];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    for (let r = 0; r < 3; r++) {
      const x = Math.cos(a) * radii[r];
      const z = Math.sin(a) * radii[r];
      positions.push(x, terrain.getTerrainHeight(cx + x, cz + z) - baseY + 0.16, z);
      colors.push(alphas[r], alphas[r], alphas[r]);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let r = 0; r < 2; r++) {
      const a = i * 3 + r;
      const b = (i + 1) * 3 + r;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

export class WeinleseTourGame {
  public readonly group = new THREE.Group();
  public readonly arrowGroup = new THREE.Group();

  private readonly terrain: TerrainSystem;
  private readonly checkpoints = WEINLESE_CHECKPOINTS;
  private readonly checkpointNodes: {
    group: THREE.Group;
    ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  }[] = [];
  private arrowMaterial: THREE.MeshBasicMaterial | null = null;

  public activeIndex = 0;
  public completed = false;
  public elapsedSec = 0;
  public drivenMeters = 0;
  public arrowEnabled = true;

  private tourTimerStarted = false;
  private prevX: number | null = null;
  private prevZ: number | null = null;
  private animTime = 0;

  constructor(terrain: TerrainSystem) {
    this.terrain = terrain;
    this.group.name = 'WeinleseTourCheckpoints';
    this.arrowGroup.name = 'TractorGuideArrow';

    this.buildCheckpointMeshes();
    this.buildGuideArrow();
    this.syncCheckpointVisibility();
  }

  private buildCheckpointMeshes(): void {
    for (const cp of this.checkpoints) {
      const g = new THREE.Group();
      const gy = this.terrain.getTerrainHeight(cp.x, cp.z);
      g.position.set(cp.x, gy, cp.z);

      // Capture area: a soft ring lying on the ground at the radius that counts as "reached"
      const ring = new THREE.Mesh(
        createGroundRingGeometry(this.terrain, cp.x, cp.z, gy, cp.radiusM, 0.5),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.0, 0.72, 0.24),
          vertexColors: true,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
          toneMapped: false,
        })
      );
      ring.renderOrder = 4;
      g.add(ring);

      const sprite = createCheckpointLabelSprite(cp.id);
      sprite.position.y = 5;
      g.add(sprite);

      this.group.add(g);
      this.checkpointNodes.push({ group: g, ring });
    }
  }

  private buildGuideArrow(): void {
    // Flat double chevron ("»") pointing along +Z towards the next checkpoint. Unlit and slightly
    // translucent, so it reads as a quiet HUD hint over the cab instead of a lump of gold metal.
    const chevron = new THREE.Shape();
    const half = 0.46; // half width
    const len = 0.42; // tip length
    const thick = 0.17; // stroke thickness along the pointing axis
    chevron.moveTo(0, len);
    chevron.lineTo(half, 0);
    chevron.lineTo(half, -thick);
    chevron.lineTo(0, len - thick - 0.02);
    chevron.lineTo(-half, -thick);
    chevron.lineTo(-half, 0);
    chevron.closePath();

    const geo = new THREE.ShapeGeometry(chevron);
    // Shape XY → lie flat (XZ) with +Y of the shape pointing along +Z
    geo.rotateX(Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.8, 0.36),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.arrowMaterial = mat;

    const front = new THREE.Mesh(geo, mat);
    front.position.z = 0.3;
    const back = new THREE.Mesh(geo, mat);
    back.position.z = -0.14;
    back.scale.setScalar(0.82);
    // Tilted so the chevrons are seen as arrows from the chase camera behind and above the tractor
    const tilt = new THREE.Group();
    tilt.rotation.x = -0.5;
    tilt.scale.setScalar(0.7);
    tilt.add(front, back);
    this.arrowGroup.add(tilt);
    this.arrowGroup.renderOrder = 7;
  }

  private syncCheckpointVisibility(): void {
    this.checkpointNodes.forEach((node, idx) => {
      node.group.visible = !this.completed && idx === this.activeIndex;
    });
  }

  public getCheckpoints(): TourCheckpoint[] {
    return this.checkpoints;
  }

  public getActiveCheckpoint(): TourCheckpoint | null {
    if (this.completed) return null;
    return this.checkpoints[this.activeIndex] ?? null;
  }

  public restart(): void {
    this.activeIndex = 0;
    this.completed = false;
    this.elapsedSec = 0;
    this.tourTimerStarted = false;
    this.syncCheckpointVisibility();
  }

  public setArrowVisible(visible: boolean): void {
    this.arrowEnabled = visible;
    this.arrowGroup.visible = visible && !this.completed;
  }

  public update(dt: number, tractorPos: THREE.Vector3, tractorSpeedMps: number, showArrowInView: boolean): TourStateSnapshot {
    this.animTime += dt;

    if (this.prevX !== null && this.prevZ !== null) {
      const stepDist = Math.hypot(tractorPos.x - this.prevX, tractorPos.z - this.prevZ);
      if (stepDist < 15) {
        this.drivenMeters += stepDist;
      }
    }
    this.prevX = tractorPos.x;
    this.prevZ = tractorPos.z;

    if (!this.tourTimerStarted && Math.abs(tractorSpeedMps) > 0.4) {
      this.tourTimerStarted = true;
    }
    if (this.tourTimerStarted && !this.completed) {
      this.elapsedSec += dt;
    }

    let justReachedName: string | null = null;
    let justCompleted = false;
    let distanceToNextM = 0;

    const activeCp = this.getActiveCheckpoint();
    if (activeCp) {
      const dx = activeCp.x - tractorPos.x;
      const dz = activeCp.z - tractorPos.z;
      distanceToNextM = Math.hypot(dx, dz);

      // Gently pulse the capture ring.
      const node = this.checkpointNodes[this.activeIndex];
      if (node) {
        const breathe = 0.5 + 0.5 * Math.sin(this.animTime * 2.1);
        node.ring.material.opacity = 0.28 + 0.12 * breathe;
      }

      // Guide chevrons above the cab roof, fading in beyond the checkpoint's own ring
      this.arrowGroup.visible = this.arrowEnabled && showArrowInView && distanceToNextM > 30;
      if (this.arrowGroup.visible) {
        this.arrowGroup.position.set(
          tractorPos.x,
          tractorPos.y + 4.1 + Math.sin(this.animTime * 2.6) * 0.07,
          tractorPos.z
        );
        this.arrowGroup.rotation.set(0, Math.atan2(dx, dz), 0);
        if (this.arrowMaterial) {
          const fadeIn = THREE.MathUtils.smoothstep(distanceToNextM, 30, 60);
          this.arrowMaterial.opacity = 0.62 * fadeIn;
        }
      }

      // Check checkpoint capture!
      if (distanceToNextM <= activeCp.radiusM) {
        justReachedName = activeCp.name;
        this.activeIndex++;
        if (this.activeIndex >= this.checkpoints.length) {
          this.completed = true;
          justCompleted = true;
          this.arrowGroup.visible = false;
        }
        this.syncCheckpointVisibility();
      }
    } else {
      this.arrowGroup.visible = false;
    }

    return {
      activeIndex: this.activeIndex,
      total: this.checkpoints.length,
      completed: this.completed,
      currentCheckpoint: this.getActiveCheckpoint(),
      distanceToNextM,
      elapsedSec: this.elapsedSec,
      drivenKm: this.drivenMeters / 1000,
      justReachedName,
      justCompleted,
    };
  }
}
