/** The tool that appears at a part while the player works on it. */
import * as THREE from 'three';
import type { Materials } from '../core/materials';
import type { CreateToolModel } from '../core/types';

export interface ToolSpot {
  /** Where the working end goes (world). */
  position: THREE.Vector3;
  /** Drive axis, pointing away from the part (world, unit). */
  axis: THREE.Vector3;
  cameraUp: THREE.Vector3;
}

type Style = 'spin' | 'swing' | 'turn' | 'pull';

function styleOf(tool: string): Style {
  if (tool === 'impact') return 'spin';
  if (tool === 'crankSocket') return 'turn';
  if (['ratchet', 'torx', 'xzn', 'allen', 'spanner', 'torqueWrench', 'tensionerKey', 'counterHold'].includes(tool)) return 'swing';
  return 'pull';
}

const STROKE = 0.9;

export class ToolView {
  private readonly holder = new THREE.Group();
  private readonly swing = new THREE.Group();
  private readonly cache = new Map<string, THREE.Object3D | null>();
  private readonly origin = new THREE.Vector3();
  private readonly axis = new THREE.Vector3(0, 0, 1);
  private mode: 'off' | 'stroke' | 'hold' = 'off';
  private style: Style = 'pull';
  private time = 0;

  constructor(
    scene: THREE.Scene,
    private readonly create: CreateToolModel,
    private readonly materials: Materials,
  ) {
    this.holder.name = 'game.tool';
    this.holder.visible = false;
    this.holder.add(this.swing);
    scene.add(this.holder);
  }

  private model(tool: string): THREE.Object3D | null {
    let object = this.cache.get(tool);
    if (object === undefined) {
      object = this.create(tool, this.materials)?.object ?? null;
      this.cache.set(tool, object);
    }
    return object;
  }

  private place(tool: string, spot: ToolSpot): boolean {
    const model = this.model(tool);
    this.swing.clear();
    if (!model) {
      this.hide();
      return false;
    }
    this.swing.add(model);
    this.swing.rotation.set(0, 0, 0);
    this.origin.copy(spot.position);
    this.axis.copy(spot.axis).normalize();
    // handle upward as seen on screen, or toward the camera's up when working vertically
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(this.axis, -this.axis.y);
    if (up.lengthSq() < 0.1) up.copy(spot.cameraUp).addScaledVector(this.axis, -spot.cameraUp.dot(this.axis));
    if (up.lengthSq() < 1e-4) up.set(1, 0, 0).addScaledVector(this.axis, -this.axis.x);
    up.normalize().applyAxisAngle(this.axis, -0.6);
    const right = new THREE.Vector3().crossVectors(up, this.axis).normalize();
    this.holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, this.axis));
    this.holder.position.copy(this.origin);
    this.holder.scale.setScalar(1);
    this.holder.visible = true;
    this.style = styleOf(tool);
    this.time = 0;
    return true;
  }

  /** A short piece of work: approach, work, pull away. */
  stroke(tool: string, spot: ToolSpot): void {
    if (this.place(tool, spot)) {
      this.mode = 'stroke';
      this.update(0);
    }
  }

  /** Stay at the part until released; the angle follows the minigame. */
  hold(tool: string, spot: ToolSpot): void {
    if (this.place(tool, spot)) this.mode = 'hold';
  }

  /** Turn around the drive axis (radians, positive = tightening, seen from outside). */
  setTurn(angle: number): void {
    if (this.mode === 'hold') this.swing.rotation.z = -angle;
  }

  /** Finish a held tool by pulling it away. */
  release(): void {
    if (this.mode !== 'hold') return;
    this.mode = 'stroke';
    this.time = STROKE * 0.7;
  }

  hide(): void {
    this.mode = 'off';
    this.holder.visible = false;
  }

  get visible(): boolean {
    return this.holder.visible;
  }

  update(dt: number): void {
    if (this.mode === 'off') return;
    this.time += dt;
    if (this.mode === 'hold') {
      const approach = Math.max(0, 1 - this.time / 0.25);
      this.holder.position.copy(this.origin).addScaledVector(this.axis, approach * approach * 0.09);
      return;
    }
    const t = this.time / STROKE;
    if (t >= 1) {
      this.hide();
      return;
    }
    let lift = 0;
    if (t < 0.2) {
      lift = (1 - t / 0.2) ** 2 * 0.1;
    } else if (t < 0.7) {
      const k = (t - 0.2) / 0.5;
      if (this.style === 'swing') this.swing.rotation.z = Math.sin(k * Math.PI * 5) * 0.4;
      else if (this.style === 'spin') this.swing.rotation.z = -k * Math.PI * 14;
      else if (this.style === 'turn') this.swing.rotation.z = -k * Math.PI * 0.8;
      else this.swing.rotation.z = Math.sin(k * Math.PI * 2) * 0.12;
      lift = k * k * (this.style === 'pull' ? 0.07 : 0.015);
    } else {
      const k = (t - 0.7) / 0.3;
      lift = (this.style === 'pull' ? 0.07 : 0.015) + k * k * 0.1;
      this.holder.scale.setScalar(1 - k * k * 0.9);
    }
    this.holder.position.copy(this.origin).addScaledVector(this.axis, lift);
  }
}
