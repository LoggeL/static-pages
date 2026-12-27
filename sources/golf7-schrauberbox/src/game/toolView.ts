/** The tool that appears at a part while the player works on it. */
import * as THREE from 'three';
import type { Materials } from '../core/materials';
import type { CreateToolModel, PartHandle, PartId, Task } from '../core/types';
import { planLever, type Lever } from './toolClearance';

export interface ToolSpot {
  /** Where the working end goes (world). */
  position: THREE.Vector3;
  /** Drive axis, pointing away from the part (world, unit). */
  axis: THREE.Vector3;
  cameraUp: THREE.Vector3;
  handle?: PartHandle;
  action?: Task['each'];
  taskId?: string;
  lookup?: (id: PartId) => PartHandle | undefined;
}

// Dimensions of the moving parts in models/workshop/tools.ts, in metres.
const LEVERS: Partial<Record<string, Lever>> = {
  ratchet: { length: 0.21, depth: 0.057, radius: 0.015, extend: true, compact: 0.018 },
  torx: { length: 0.20, depth: 0.067, radius: 0.015, extend: true, compact: 0.024 },
  xzn: { length: 0.21, depth: 0.103, radius: 0.015, extend: true },
  torqueWrench: { length: 0.476, depth: 0.062, radius: 0.019, start: 0.025, extend: true, compact: 0.022 },
  crankSocket: { length: 0.47, depth: 0.086, radius: 0.017, extend: true },
  impact: { length: 0.219, depth: 0.155, radius: 0.054, start: 0.04 },
  counterHold: { length: 0.46, depth: 0.012, radius: 0.017, start: 0.05 },
  spanner: { length: 0.228, depth: 0, radius: 0.009 },
  sensorSpanner: { length: 0.164, depth: 0, radius: 0.010 },
  allen: { length: 0.17, depth: 0.044, radius: 0.007 },
  tensionerKey: { length: 0.20, depth: 0.031, radius: 0.012 },
  clampPliers: { length: 0.24, depth: 0, radius: 0.035 },
};
const ease = THREE.MathUtils.smoothstep;

// Leave the reaction tool seated while the second tool works on the fastener.
const SUPPORT: Partial<Record<string, [string, PartId]>> = {
  'damper.bolts': ['spanner', 'timing.crankBolt'],
  'coversDamper.torque': ['spanner', 'timing.crankBolt'],
  'beltOff.camBolt': ['counterHold', 'timing.camSprocket'],
  'sprockets.hppNut': ['counterHold', 'timing.hppSprocket'],
  'preTorque.cam': ['counterHold', 'timing.camSprocket'],
  'preTorque.hpp': ['counterHold', 'timing.camSprocket'],
  'finalTorque.cam': ['counterHold', 'timing.camSprocket'],
  'finalTorque.hpp': ['counterHold', 'timing.hppSprocket'],
  'tension.torque': ['tensionerKey', 'timing.tensioner'],
};

interface Model {
  body: THREE.Object3D;
  drive?: THREE.Object3D;
  extension?: THREE.Object3D;
  finishes: Map<THREE.Material, number>;
}

/** Distance from the indicated anchor back into the socket. */
function engagement(tool: string, part: string, h?: PartHandle): number {
  if (tool === 'counterHold' || tool === 'hand') return 0;
  if (tool === 'torx' || tool === 'allen' || tool === 'xzn' || tool === 'tensionerKey') return 0.002;
  if (part === 'timing.g495') return 0.012;
  if (tool === 'spanner' && part === 'timing.crankBolt') return 0.008;
  if (tool === 'spanner') return part === 'car.batteryClamp' ? 0 : 0.003;
  if (part === 'timing.hppNut') return 0.008; // the stud stands proud of the nut
  if (part.startsWith('car.wheelBolt')) return 0.012;
  if (part.startsWith('car.fuelFilter')) return 0.009;
  return h?.spinAxis ? Math.min(0.01, h.anchor.length() * 0.65) : 0;
}

export class ToolView {
  private readonly holder = new THREE.Group();
  private readonly swing = new THREE.Group();
  private readonly cache = new Map<string, Model | null>();
  private readonly origin = new THREE.Vector3();
  private readonly mounted = new THREE.Vector3();
  private readonly axis = new THREE.Vector3(0, 0, 1);
  private readonly inverseStart = new THREE.Quaternion();
  private readonly delta = new THREE.Quaternion();
  private mode: 'off' | 'stroke' | 'hold' | 'release' = 'off';
  private active?: Model;
  private support?: ToolView;
  private handle?: PartHandle;
  private eccentric?: THREE.Object3D;
  private tool = '';
  private installing = false;
  private tightening = false;
  private travel = 0;
  private clearance = Infinity;
  private seat = 0;
  private sweep = 0;
  private turn = 0;
  private time = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly create: CreateToolModel,
    private readonly materials: Materials,
    private readonly supporting = false,
  ) {
    this.holder.name = supporting ? 'game.counterhold' : 'game.tool';
    this.holder.visible = false;
    this.holder.add(this.swing);
    scene.add(this.holder);
  }

  private model(tool: string): Model | null {
    if (this.cache.has(tool)) return this.cache.get(tool)!;
    const body = this.create(tool, this.materials)?.object;
    if (!body) {
      this.cache.set(tool, null);
      return null;
    }
    // Fade the tool at the ends of its travel without shrinking the steel
    // or altering the same chrome/rubber on tools hanging on the wall.
    const finishes = new Map<THREE.Material, number>();
    const copies = new Map<THREE.Material, THREE.Material>();
    const clone = (source: THREE.Material): THREE.Material => {
      let m = copies.get(source);
      if (!m) {
        m = source.clone();
        m.transparent = true;
        copies.set(source, m);
        finishes.set(m, source.opacity);
      }
      return m;
    };
    body.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clone) : clone(mesh.material);
    });
    const model = { body, drive: body.getObjectByName('tool.drive'), extension: body.getObjectByName('tool.extension'), finishes };
    this.cache.set(tool, model);
    return model;
  }

  private pair(spot: ToolSpot): void {
    this.support?.hide();
    const pair = SUPPORT[spot.taskId ?? ''];
    if (!pair) return;
    const [tool, id] = pair;
    const handle = spot.lookup?.(id);
    if (!handle?.object.visible) return;
    this.support ??= new ToolView(this.scene, this.create, this.materials, true);
    this.support.hold(tool, {
      position: handle.object.localToWorld(handle.anchor.clone()),
      axis: spot.axis, cameraUp: spot.cameraUp, handle, action: 'use',
    });
    this.support.update(0.15);
  }

  private place(tool: string, spot: ToolSpot): boolean {
    this.holder.visible = false;
    this.pair(spot);
    if (tool === 'lockSet' && spot.handle) {
      // The actual pin is already travelling in its bore. Do not animate
      // a second generic pin on its handle. Keep the sprung arm supported.
      const arm = spot.handle.id === 'timing.auxLockPin' ? spot.lookup?.('timing.auxTensioner') : undefined;
      if (!arm) {
        this.hide();
        return false;
      }
      spot = { ...spot, handle: arm, action: 'use' };
      tool = 'spanner';
    }
    if (tool === 'hand' && /^car\.wheel[FR][LR]$/.test(spot.handle?.id ?? '')) tool = 'wheelGrips';
    if (tool === 'spanner' && spot.handle?.id === 'timing.g495') tool = 'sensorSpanner';
    const model = this.model(tool);
    this.swing.clear();
    if (!model) {
      this.hide();
      return false;
    }
    this.active = model;
    this.tool = tool;
    this.handle = spot.handle;
    const h = this.handle;
    const id = h?.id ?? '';
    this.eccentric = tool === 'tensionerKey' ? h?.object.getObjectByName('timing.eccentric') : undefined;
    this.installing = spot.action === 'install';
    this.tightening = this.installing || tool === 'torqueWrench' || tool === 'crankSocket'
      || /tight|snug|\.stop|mountOn|height|\.tension$/i.test(spot.taskId ?? '');
    this.swing.add(model.body);
    this.swing.rotation.set(0, 0, 0);
    this.axis.copy(spot.axis).normalize();
    this.origin.copy(spot.position);
    this.seat = engagement(tool, id, h);
    const fork = tool === 'counterHold' && h;
    const deep = tool === 'spanner' && id === 'timing.crankBolt';
    const offset = deep ? 0.074 : 0;
    const sleeve = model.body.getObjectByName('tool.deepRing');
    if (sleeve) sleeve.visible = deep;
    if (h) {
      h.object.getWorldQuaternion(this.inverseStart);
      if (h.spinAxis) this.axis.copy(h.spinAxis).applyQuaternion(this.inverseStart).normalize();
      if (id === 'timing.auxTensioner' || id === 'timing.tensioner' || fork) this.axis.set(0, 0, 1).applyQuaternion(this.inverseStart);
      if (id === 'car.batteryClamp') this.axis.set(0, 0, 1);
      if (id === 'timing.supportBridge') this.axis.set(0, 1, 0);
      if (id === 'timing.g495') this.axis.copy(h.anchor).normalize();
      this.inverseStart.invert();
    }

    const up = new THREE.Vector3(0, 1, 0).projectOnPlane(this.axis);
    if (up.lengthSq() < 0.1) up.copy(spot.cameraUp).projectOnPlane(this.axis);
    if (up.lengthSq() < 1e-4) up.set(1, 0, 0).projectOnPlane(this.axis);
    if (h && (fork || deep || this.eccentric)) up.set(0, 1, 0).transformDirection(h.object.matrixWorld);
    up.normalize();
    const right = new THREE.Vector3().crossVectors(up, this.axis).normalize();
    const basis = new THREE.Matrix4().makeBasis(right, up, this.axis);
    this.holder.quaternion.setFromRotationMatrix(basis);
    if (tool === 'hand' && (id === 'car.liner' || /^car\.(padSpring|caliper|brakePads|brakeCarrier|brakeDisc|dustShield|hub)[FR][LR]$/.test(id))) {
      // Reach into the arch from the side. The fingertips stay on the part,
      // while the forearm clears the top of the liner and the fender lip.
      const rear = /\.(padSpring|caliper|brakePads|brakeCarrier)/.test(id);
      const side = id.endsWith('L') ? 1 : -1;
      this.holder.rotateZ(id === 'car.liner' ? -1.45 : (rear ? -side : side) * 0.96);
      this.holder.rotateX(id === 'car.liner' ? 0.98 : 0.81);
    }
    this.holder.position.copy(this.origin);
    this.time = this.turn = 0;
    this.travel = 0.055;
    this.clearance = Infinity;
    this.sweep = 0.1;
    const size = tool === 'spanner' && id === 'car.batteryClamp' ? 0.68 : 1;
    model.body.scale.setScalar(size);
    const lever = LEVERS[tool];
    if (lever) {
      if (fork || id === 'car.batteryClamp' || id === 'timing.auxTensioner' || this.eccentric) this.contactPoint();
      this.mounted.copy(this.origin);
      basis.setPosition(this.origin.clone().addScaledVector(this.axis, offset - this.seat));
      const brace = this.eccentric && this.supporting;
      const angle = brace || tool === 'impact' ? Math.PI : fork || deep || this.eccentric ? 0 : -0.5;
      const half = brace || deep || fork || tool === 'impact' ? 0 : this.eccentric || tool === 'crankSocket' ? 0.53 : 0.34;
      const travel = spot.action !== 'use' && h?.spinAxis ? h.removeOffset?.length() ?? 0 : 0;
      let profile = size === 1 ? lever : { ...lever, length: lever.length * size, radius: lever.radius * size };
      const shaft = model.body.getObjectByName('tool.shaft');
      if (shaft) {
        // The 370 mm version fits between the engine mount and the fender.
        const length = id.startsWith('timing.mountBolt') ? 0.37 : lever.length;
        shaft.scale.y = length / lever.length;
        profile = { ...lever, length };
      }
      // Index the yoke on the three bores, the deep ring between damper bolts
      // and the adjusting key on the six sides of the eccentric's socket.
      const positions = brace ? 1 : fork ? 3 : deep ? 4 : this.eccentric ? 6 : 36;
      const plan = planLever(this.scene, h?.object, basis, profile, angle, half, travel, this.travel, positions);
      this.holder.rotateZ(plan.centre);
      this.sweep = plan.halfSweep;
      this.travel = Math.min(this.travel, plan.lift);
      if (travel > 0) this.clearance = plan.lift;
      model.body.position.z = offset + plan.extension;
      if (model.extension) {
        model.extension.visible = plan.extension > 0;
        const fraction = plan.extension > 0 ? plan.extension / 0.09 : 1;
        model.extension.scale.z = fraction;
        model.extension.position.z = model.extension.userData.seat * (1 - fraction) - plan.extension;
      }
      if (model.drive) {
        model.drive.position.z = -plan.extension;
        const diameter = id.startsWith('timing.damperBolt') ? 0.0175 : id === 'timing.tensionerNut' ? 0.023 : id === 'timing.hppNut' ? 0.036 : id.startsWith('car.hubNut') ? 0.038 : id.startsWith('car.wheelBolt') || id === 'timing.camBolt' ? 0.031
          : id.startsWith('timing.mountBolt') || id.startsWith('timing.bracketBolt') ? 0.027 : 0;
        const base = tool === 'ratchet' ? 0.022 : tool === 'torqueWrench' ? 0.024 : 0;
        const fit = base && diameter ? diameter / base : 1;
        const depth = model.extension?.userData.seat ?? 0.04;
        model.drive.scale.set(fit, fit, 1 + Math.min(plan.extension, 0) / depth);
      }
    }
    this.holder.visible = true;
    return true;
  }

  private contactPoint(): void {
    const h = this.handle;
    if (!h) return;
    if (this.tool === 'counterHold') {
      // The clickable anchor is on the rim, but the yoke straddles the hub.
      h.object.localToWorld(this.origin.set(0, 0, 0.020));
    } else if (h.id === 'car.batteryClamp') {
      h.object.getObjectByName('batteryClamp.head')?.localToWorld(this.origin.set(-0.025, 0.008, 0.0125));
    } else if (h.spinAxis || this.tool === 'hand' || h.id === 'timing.tensioner' || h.id === 'timing.auxTensioner' || h.id === 'timing.g495') {
      h.object.localToWorld(this.origin.copy(h.anchor));
    }
  }

  stroke(tool: string, spot: ToolSpot): void {
    if (this.place(tool, spot)) {
      this.mode = 'stroke';
      this.update(0);
    }
  }

  hold(tool: string, spot: ToolSpot): void {
    if (this.place(tool, spot)) {
      this.mode = 'hold';
      this.update(0);
    }
  }

  /** Positive = tightening, seen from outside. */
  setTurn(angle: number): void {
    if (this.mode === 'hold' && Number.isFinite(angle)) this.turn = -angle;
  }

  release(): void {
    if (this.mode !== 'hold') return;
    this.mode = 'release';
    this.time = 0;
  }

  hide(): void {
    this.support?.hide();
    this.mode = 'off';
    this.holder.visible = false;
    this.handle = undefined;
    this.eccentric = undefined;
    this.active = undefined;
  }

  get visible(): boolean {
    return this.holder.visible;
  }

  update(dt: number): void {
    if (this.mode === 'off' || !this.active) return;
    this.time += dt;
    this.support?.update(dt);
    const { drive, finishes } = this.active;
    const stroke = this.mode === 'stroke';
    const release = this.mode === 'release';
    const t = this.time / (release ? 0.19 : this.handle?.duration ?? 0.7);
    if ((stroke || release) && t >= 1) {
      this.hide();
      return;
    }
    if (this.tool === 'wheelGrips' && this.handle) {
      // The wheel tips onto its back after clearing the arch. Follow its hub
      // instead of the clickable face anchor, including when fitting it again.
      const { object } = this.handle;
      object.getWorldPosition(this.holder.position);
      object.getWorldQuaternion(this.holder.quaternion);
      const end = stroke ? Math.min(t, 1 - t) : release ? 0.1 * (1 - t) : t;
      const open = 1 - ease(end, 0, 0.09);
      for (const hand of this.active.body.children) {
        hand.position.set(hand.scale.x * open * 0.008, 0, open * open * 0.09);
      }
      for (const [m, opacity] of finishes) m.opacity = opacity * ease(end, 0, 0.05);
      return;
    }
    this.contactPoint();
    const engage = release ? 1 - ease(t, 0, 1) : ease(t, 0, 0.15) - (stroke ? ease(t, 0.81, 1) : 0);
    let alpha = release ? 1 - ease(t, 0.6, 1) : ease(t, 0, 0.075) - (stroke ? ease(t, 0.91, 1) : 0);
    let lift = this.travel * (1 - engage);
    if (Number.isFinite(this.clearance)) {
      // Only show the wrench where the handle actually fits. Finish pulling
      // the loose screw by hand instead of driving it through a fender.
      const room = this.clearance - (this.origin.dot(this.axis) - this.mounted.dot(this.axis));
      lift = Math.min(lift, Math.max(0, room));
      alpha *= ease(room, 0, Math.min(0.012, this.clearance) || 0.001);
    }
    for (const [m, opacity] of finishes) m.opacity = opacity * alpha;
    this.holder.position.copy(this.origin).addScaledVector(this.axis, lift - this.seat);
    let lever = this.turn;
    let shaft = this.turn;
    if (stroke) {
      const direction = this.tightening ? -1 : 1;
      const phase = this.installing ? 1 - t : t;
      const work = ease(phase, 0.15, 0.4);
      const reset = ease(phase, 0.4, 0.58);
      // The return stroke of a ratchet must never undo a fastener.
      lever = drive ? (2 * (work - reset) - 1) * this.sweep * (this.installing ? 1 : direction)
        : (2 * ease(t, 0.17, 0.73) - 1) * this.sweep * direction;
      shaft = direction * (2 * this.sweep * work + (this.tool === 'impact' ? 6 * Math.PI : 0) * ease(t, 0.15, 0.8));
      if (this.handle?.spinAxis && drive && Number.isFinite(this.clearance)) {
        // Derive socket rotation from the current bolt pose, not camera time.
        this.handle.object.getWorldQuaternion(this.delta).multiply(this.inverseStart);
        const projection = this.delta.x * this.axis.x + this.delta.y * this.axis.y + this.delta.z * this.axis.z;
        shaft = 2 * Math.atan2(projection, this.delta.w);
      }
    } else if (drive && this.sweep > 0) {
      // Re-index a long bar within its available arc instead of swinging the
      // handle through the block on every revolution of the crankshaft.
      const period = 2 * this.sweep;
      const p = (Math.abs(this.turn) / period) % 1;
      lever = (2 * (p < 0.78 ? p / 0.78 : 1 - ease(p, 0.78, 1)) - 1) * this.sweep * (this.turn > 0 ? 1 : -1);
    }
    if (this.tool === 'impact' || this.tool === 'counterHold') lever = 0;
    if (this.eccentric) lever = this.eccentric.rotation.z;
    if (this.handle?.id === 'timing.auxTensioner') lever = this.handle.object.rotation.z - 0.3;
    this.swing.rotation.z = THREE.MathUtils.clamp(lever, -this.sweep, this.sweep);
    if (this.tool === 'sensorSpanner') {
      // Move the open jaw sideways clear of the wire before lifting off.
      this.active.body.position.y = 0.021 * ease(1 - engage, 0, 0.55);
      this.holder.position.addScaledVector(this.axis, this.travel * ease(1 - engage, 0.55, 1) - lift);
    }
    if (drive) drive.rotation.z = shaft - this.swing.rotation.z;
  }
}
