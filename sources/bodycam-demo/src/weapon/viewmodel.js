// Waffe und Arme im Kameraraum: Haltung, Trägheit, Rückstoß, Nachladen, Mündungsfeuer.
import * as THREE from "three";
import { Arm, HandPoses } from "./arms.js";
import { armExpression } from "../player/armExpression.js";
import { TIMELINES } from "./timelines.js";
import { Spring, clamp, clamp01, damp, lerp, smoother, smooth, rand, fbm1, DEG } from "../core/math.js";
import { placeholderViewmodel } from "./placeholder.js";
import { muzzleTextures } from "../fx/textures.js";

const HIP = {
  rifle: { pos: [0.108, -0.2, -0.17], aim: [0.02, -0.085, -0.95], roll: -4, pivot: [0.09, -0.22, 0.02] },
  pistol: { pos: [0.065, -0.19, -0.37], aim: [-0.005, -0.09, -1.4], roll: -3, pivot: [0.04, -0.28, -0.05] },
};
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, "YXZ");
const UP = new THREE.Vector3(0, 1, 0);

function rel(root, obj) {
  return new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(obj.matrixWorld);
}
function sample(track, t) {
  // [t, a, b…] linear zwischen Stützstellen mit weicher Kurve
  if (t <= track[0][0]) return [track[0], track[0], 0];
  for (let i = 1; i < track.length; i++) {
    if (t <= track[i][0]) {
      const a = track[i - 1], b = track[i];
      return [a, b, smoother((t - a[0]) / Math.max(1e-4, b[0] - a[0]))];
    }
  }
  const last = track[track.length - 1];
  return [last, last, 1];
}

/** Rein additiv: addiert Licht, lässt aber die Deckung (Alpha) der Waffenebene unverändert. */
const LIGHT_ONLY = {
  blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

export class Viewmodel {
  constructor(events) {
    this.events = events;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(82, 16 / 9, 0.012, 10);
    this.flashLight = new THREE.PointLight(0xffa44d, 0, 3, 2);
    this.scene.add(this.flashLight);
    this.recoil = { back: new Spring(26, 0.6), pitch: new Spring(22, 0.5), yaw: new Spring(20, 0.55), roll: new Spring(24, 0.45) };
    this.sway = { yaw: new Spring(9, 0.62), pitch: new Spring(10, 0.62), x: new Spring(8, 0.7), y: new Spring(9, 0.65) };
    this.flashTime = 0;
    this.retract = 0;
    this.sprintBlend = 0;
    this.nod = 0;
    this.slideBack = 0;
    this.time = 0;
    this.targets = new Map();
  }

  async load(assets) {
    let gltf;
    try { gltf = await assets.gltf("models/viewmodel.glb"); }
    catch (e) { console.warn("viewmodel.glb fehlt, Platzhalter", e); gltf = placeholderViewmodel(); }
    assets.release("models/viewmodel.glb");
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    this.weapons = {};
    for (const name of ["rifle", "pistol"]) {
      const root = model.getObjectByName(`${name}_root`);
      const get = (n) => root.getObjectByName(`${name}_${n}`);
      const w = { root, name, nodes: {}, local: {} };
      for (const n of ["muzzle", "sight", "mag", "charging", "ejection", "light", "hand_R", "hand_L", "mag_grab", "dot", "slide", "bolt"]) {
        const o = get(n);
        w.nodes[n] = o;
        if (o) w.local[n] = rel(root, o);
      }
      const pos = (n, d) => (w.local[n] ? new THREE.Vector3().setFromMatrixPosition(w.local[n]) : new THREE.Vector3(...d));
      w.muzzle = pos("muzzle", [0, 0.06, -0.55]);
      w.sight = pos("sight", [0, 0.12, 0.12]);
      w.ejection = pos("ejection", [0.03, 0.06, -0.1]);
      w.light = pos("light", [0.04, 0.05, -0.4]);
      w.dotZ = pos("dot", [0, w.sight.y, w.sight.z - 0.13]).z;
      w.magRest = w.nodes.mag ? { p: w.nodes.mag.position.clone(), q: w.nodes.mag.quaternion.clone() } : null;
      w.grabToMag = w.local.mag && w.local.mag_grab ? new THREE.Matrix4().copy(w.local.mag_grab).invert().multiply(w.local.mag) : new THREE.Matrix4();
      w.slideRest = w.nodes.slide?.position.clone();
      w.chargingRest = w.nodes.charging?.position.clone();
      this.weapons[name] = w;
    }
    this.armR = new Arm(model, "R");
    this.armL = new Arm(model, "L");
    this.poses = new HandPoses(model, gltf.animations);
    this.casings = {
      rifle: model.getObjectByName("casing_rifle"), pistol: model.getObjectByName("casing_pistol"),
    };
    Object.values(this.casings).forEach((c) => c?.removeFromParent());
    for (const w of Object.values(this.weapons)) { this.scene.add(w.root); w.root.visible = false; }
    this.scene.add(model);

    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      for (const m of [].concat(o.material)) {
        // Wie in den Referenzen: dunkle Ärmel und Handschuhe, mattschwarze Waffen, aber mit sichtbarer Struktur
        const tone = { mat_arms: [1.35, 1.27, 1.06], mat_rifle_a: [1.15, 1.15, 1.15], mat_rifle_b: [1.15, 1.15, 1.15], mat_pistol: [1.1, 1.1, 1.1] }[m.name];
        if (tone && !m.userData.toned) { m.color.setRGB(m.color.r * tone[0], m.color.g * tone[1], m.color.b * tone[2]); m.userData.toned = true; }
        if (/glass|lens/i.test(m.name)) {
          m.transparent = true; m.opacity = Math.min(m.opacity, 0.16); m.depthWrite = false;
          m.transmission = 0; m.roughness = 0.05;
        }
      }
    });
    await this.buildFlash(assets);
    this.buildDot();
    return this;
  }

  async buildFlash(assets) {
    const names = ["muzzle_0", "muzzle_1", "muzzle_2", "muzzle_3", "muzzle_side_0", "muzzle_side_1"];
    const loaded = await Promise.all(names.map((n) => assets.texture(`textures/${n}.webp`).catch(() => null)));
    const fallback = muzzleTextures();
    const tex = loaded.map((t, i) => t ?? fallback[i < 4 ? 0 : 1]);
    tex.forEach((t) => (t.colorSpace = THREE.SRGBColorSpace));
    this.flashFront = tex.slice(0, 4);
    this.flashSide = tex.slice(4);
    const mat = (map) => new THREE.MeshBasicMaterial({
      map, color: new THREE.Color(5.5, 3.9, 2.4), transparent: true, ...LIGHT_ONLY,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    this.flash = new THREE.Group();
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), mat(this.flashFront[0]));
    this.flash.add(front);
    this.flashFrontMesh = front;
    this.flashSideMeshes = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.PlaneGeometry(0.34, 0.17);
      g.rotateY(Math.PI / 2); // Mündung der Textur (u = 0,12) an den Lauf, Flamme nach vorn
      g.translate(0, 0, -0.14);
      const m = new THREE.Mesh(g, mat(this.flashSide[i]));
      m.rotation.z = i * Math.PI * 0.5 + 0.4;
      this.flash.add(m);
      this.flashSideMeshes.push(m);
    }
    this.flash.visible = false;
    this.flash.renderOrder = 10;
    this.scene.add(this.flash);
  }

  buildDot() {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, "rgba(255,60,30,1)");
    grad.addColorStop(0.42, "rgba(255,20,10,0.35)");
    grad.addColorStop(1, "rgba(255,0,0,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: new THREE.Color(7, 1.2, 0.7), transparent: true,
      ...LIGHT_ONLY, depthTest: false, depthWrite: false }));
    this.dot.renderOrder = 20;
    this.dot.scale.setScalar(0.0042);
    this.scene.add(this.dot);
  }

  setEnvironment(env, intensity = 1) {
    this.scene.environment = env;
    this.scene.environmentIntensity = intensity;
  }

  kick(spec, ads) {
    const k = lerp(1, 0.72, ads);
    const r = spec.recoil;
    this.recoil.back.impulse((r.back * 26) / 0.5 * k);
    this.recoil.pitch.impulse(((r.pitch + rand(-r.pitchRand, r.pitchRand)) * DEG * 22) / 0.52 * k);
    this.recoil.yaw.impulse((rand(-r.yaw, r.yaw) * DEG * 20) / 0.5 * k);
    this.recoil.roll.impulse((rand(-r.roll, r.roll) * DEG * 24) / 0.5);
    this.flashTime = 0.036;
    const f = this.flashFrontMesh;
    f.material.map = this.flashFront[(Math.random() * 4) | 0];
    f.rotation.z = rand(-Math.PI, Math.PI);
    f.scale.setScalar(rand(0.75, 1.35));
    for (const m of this.flashSideMeshes) {
      m.material.map = this.flashSide[(Math.random() * 2) | 0];
      m.scale.set(1, rand(0.7, 1.3), rand(0.7, 1.35));
      m.rotation.z = rand(-Math.PI, Math.PI);
    }
  }

  /** Transformationen der Handziele (Kameraraum) für diesen Frame. */
  handTarget(w, name, out) {
    const root = w.root;
    const fromLocal = (m4) => {
      _m.multiplyMatrices(root.matrixWorld, m4);
      _m.decompose(out.position, out.quaternion, _w);
      return out;
    };
    const grab = w.local.mag_grab ?? w.local.hand_L;
    if (name === "fore") return fromLocal(w.local.hand_L ?? new THREE.Matrix4());
    if (name === "mag") return fromLocal(grab);
    if (name === "magLow") {
      fromLocal(grab);
      out.position.add(_v.set(-0.045, -0.15, 0.03).applyQuaternion(root.quaternion));
      return out;
    }
    if (name === "pouch") {
      fromLocal(grab);
      out.position.set(-0.21, -0.52, -0.12);
      return out;
    }
    if (name === "bolt") {
      fromLocal(grab);
      const y = w.name === "pistol" ? 0.045 : 0.025;
      const z = w.name === "pistol" ? 0.03 : -0.06;
      out.position.set(-0.052, y, z).applyMatrix4(root.matrixWorld);
      return out;
    }
    return fromLocal(grab);
  }

  update(dt, { player, state, world }) {
    this.time += dt;
    const t = this.time;
    const w = this.weapons[state.current];
    for (const x of Object.values(this.weapons)) x.root.visible = x === w && player.alive;
    this.model_visible(player.alive);
    if (!player.alive) { this.flash.visible = false; this.dot.visible = false; this.flashLight.intensity = 0; return; }

    const ads = smooth(player.ads);
    const hip = HIP[state.current];
    // Grundhaltung Hüfte: Griff unten rechts, Mündung knapp unter die Bildmitte
    const pos = _v.fromArray(hip.pos).clone();
    _m.lookAt(pos, _w.fromArray(hip.aim), UP);
    const quat = new THREE.Quaternion().setFromRotationMatrix(_m);
    quat.multiply(_q.setFromAxisAngle(_w.set(0, 0, 1), hip.roll * DEG));
    // Zielen: Kamera genau auf den Augpunkt
    const adsPos = w.sight.clone().multiplyScalar(-1);
    pos.lerp(adsPos, ads);
    quat.slerp(_q.identity(), ads);

    // Freies Zielen: Waffe dreht um die Schulter bzw. beim Zielen um das Auge
    const relYaw = clamp(player.yaw + player.aimX - player.viewYaw, -0.45, 0.45);
    const relPitch = clamp(player.pitch + player.aimY - player.viewPitch, -0.35, 0.35);
    const R = new THREE.Quaternion().setFromEuler(_e.set(relPitch, relYaw, 0));
    const pivot = new THREE.Vector3().fromArray(hip.pivot).multiplyScalar(1 - ads);
    pos.sub(pivot).applyQuaternion(R).add(pivot);
    quat.premultiply(R);

    // Trägheit: die Waffe hinkt Drehungen und Schritten hinterher
    const k = lerp(1, 0.28, ads);
    const rate = player.viewRate ?? { yaw: 0, pitch: 0 };
    this.sway.yaw.target = clamp(-rate.yaw * 0.03, -0.16, 0.16);
    this.sway.pitch.target = clamp(-rate.pitch * 0.025, -0.11, 0.11);
    const cos = Math.cos(player.viewYaw), sin = Math.sin(player.viewYaw);
    const strafe = player.velocity.x * cos - player.velocity.z * sin;
    const forward = -player.velocity.x * sin - player.velocity.z * cos;
    this.sway.x.target = clamp(-strafe * 0.006, -0.025, 0.025);
    this.sway.y.target = clamp(-Math.abs(forward) * 0.004 - player.vy * 0.01, -0.05, 0.03);
    Object.values(this.sway).forEach((s) => s.update(dt));
    const half = player.phase * Math.PI;
    const amp = player.moveBlend * lerp(1, 0.18, ads);
    const exert = 1 - player.stamina;
    const breathe = Math.sin((player.breathPhase ?? 0) * Math.PI * 2) * (1 - player.holdBreath);
    const tremor = (0.0011 + player.stress * 0.0022 + exert * 0.0015) * (1 - player.holdBreath * 0.7);
    pos.x += this.sway.x.x * k + Math.sin(half - 0.5) * 0.011 * amp + fbm1(t * 7.3, 2) * tremor * 0.7 + this.sway.yaw.x * 0.09 * k;
    pos.y += this.sway.y.x * k - Math.abs(Math.cos(half - 0.35)) * 0.012 * amp + breathe * 0.0035 * (1 + exert * 2) * k
      + fbm1(t * 6.1, 4) * tremor * 0.7;
    _e.set(
      this.sway.pitch.x * k + Math.cos(half * 2 - 0.4) * 0.014 * amp + breathe * 0.006 * (1 + exert) * lerp(1, 0.6, ads) + fbm1(t * 5.4, 9) * tremor * 2.4,
      this.sway.yaw.x * k + Math.sin(half - 0.9) * 0.02 * amp + fbm1(t * 4.8, 12) * tremor * 2.4,
      this.sway.yaw.x * 0.5 * k - relYaw * 0.22 * (1 - ads) + Math.sin(half) * 0.03 * amp - player.lean * 0.05,
    );
    quat.multiply(_q.setFromEuler(_e));

    // Sprint: Waffe quer vor den Körper
    const sprint = player.sprinting && player.speed > 2.4 && !state.action ? 1 : 0;
    this.sprintBlend = damp(this.sprintBlend, sprint, 8, dt);
    const sb = this.sprintBlend;
    if (sb > 0.001) {
      const run = Math.sin(half * 1) * 0.02;
      pos.x += (-0.05 + run) * sb; pos.y += (-0.03 + Math.abs(run) * 0.6) * sb; pos.z += 0.05 * sb;
      quat.multiply(_q.setFromEuler(_e.set(-0.28 * sb, 0.7 * sb, 0.35 * sb + run * 2 * sb)));
    }

    // Wand im Weg: Waffe hochnehmen und an den Körper ziehen
    let wall = 0;
    if (world) {
      const from = player.camera.position;
      const dir = _w.set(0, -0.12, -1).applyQuaternion(quat).applyQuaternion(player.camera.quaternion).normalize();
      const reach = w.name === "rifle" ? 0.88 : 0.68;
      const hit = world.raycast(from, dir, reach);
      if (hit) wall = clamp01((reach - hit.distance) / 0.4);
    }
    this.retract = damp(this.retract, wall, 12, dt);
    if (this.retract > 0.001) {
      pos.z += 0.055 * this.retract; pos.y -= 0.075 * this.retract; pos.x += 0.03 * this.retract;
      quat.multiply(_q.setFromEuler(_e.set(0.7 * this.retract, 0.35 * this.retract, -0.3 * this.retract)));
    }

    // Nachladen / Prüfen
    const action = state.action;
    let tl = null;
    if (action && TIMELINES[state.current][action.name]) {
      tl = TIMELINES[state.current][action.name];
      const [a, b, f] = sample(tl.pose, action.t);
      pos.x += lerp(a[1][0], b[1][0], f); pos.y += lerp(a[1][1], b[1][1], f); pos.z += lerp(a[1][2], b[1][2], f);
      quat.multiply(_q.setFromEuler(_e.set(lerp(a[2][0], b[2][0], f) * DEG, lerp(a[2][1], b[2][1], f) * DEG, lerp(a[2][2], b[2][2], f) * DEG)));
      const [na, nb, nf] = sample(tl.nod, action.t);
      this.nod = damp(this.nod, lerp(na[1], nb[1], nf) * DEG, 14, dt);
    } else this.nod = damp(this.nod, 0, 10, dt);

    // Waffenwechsel
    if (state.switching > 0) {
      const s = smooth(state.switching);
      pos.y -= 0.32 * s; pos.z += 0.06 * s;
      quat.multiply(_q.setFromEuler(_e.set(-0.9 * s, 0.3 * s, 0)));
    }

    // Rückstoß
    Object.values(this.recoil).forEach((s) => s.update(dt));
    pos.add(_w.set(0, 0, this.recoil.back.x).applyQuaternion(quat));
    pos.y += this.recoil.pitch.x * 0.07;
    quat.multiply(_q.setFromEuler(_e.set(this.recoil.pitch.x, this.recoil.yaw.x, this.recoil.roll.x)));

    w.root.position.copy(pos);
    w.root.quaternion.copy(quat);
    w.root.updateMatrixWorld(true);
    this.current = w;

    this.animateParts(w, state, dt);
    this.animateArms(w, state, tl, dt);

    // Mündungsfeuer
    this.flashTime -= dt;
    const flashing = this.flashTime > 0;
    this.flash.visible = flashing;
    this.flash.position.copy(w.muzzle).applyMatrix4(w.root.matrixWorld);
    this.flash.quaternion.copy(w.root.quaternion);
    this.flash.scale.setScalar(w.name === "rifle" ? 1 : 0.72);
    this.flashLight.position.copy(this.flash.position).add(_w.set(0, 0.05, -0.05));
    this.flashLight.intensity = flashing ? 2.6 : this.flashLight.intensity * Math.exp(-dt / 0.015);

    // Roter Punkt (kollimiert: bleibt auf der Visierlinie)
    this.dot.visible = w.name === "rifle" && ads > 0.55 && !action && this.retract < 0.3;
    if (this.dot.visible) {
      const origin = _v.copy(w.sight).applyMatrix4(w.root.matrixWorld);
      const dir = _w.set(0, 0, -1).applyQuaternion(w.root.quaternion);
      this.dot.position.copy(origin).addScaledVector(dir, Math.max(0.08, w.sight.z - w.dotZ));
      this.dot.material.opacity = clamp01((ads - 0.55) / 0.35);
    }
  }

  model_visible(v) {
    if (!this.armsRoot) this.armsRoot = this.armR?.upper?.parent;
    if (this.armsRoot) this.armsRoot.parent.visible = v;
  }

  animateParts(w, state, dt) {
    const ammo = state.ammo[state.current];
    const back = state.sinceShot < 0.05 ? 1 - Math.abs(state.sinceShot / 0.05 - 0.4) : 0;
    if (w.nodes.slide) {
      const locked = ammo.loaded === 0 && !(state.action?.name === "reloadEmpty" && state.action.t > 1.76);
      const z = Math.max(back, locked ? 0.85 : 0) * 0.032;
      w.nodes.slide.position.copy(w.slideRest).z += z;
    }
    if (w.nodes.charging && w.chargingRest) {
      w.nodes.charging.position.copy(w.chargingRest);
    }
  }

  animateArms(w, state, tl, dt) {
    const action = state.action;
    const right = this.targets.get("R") ?? { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    const left = this.targets.get("L") ?? { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    this.targets.set("R", right); this.targets.set("L", left);
    if (w.local.hand_R) {
      _m.multiplyMatrices(w.root.matrixWorld, w.local.hand_R).decompose(right.position, right.quaternion, _w);
    }
    let poseL = w.name === "rifle" ? "grip_handguard_L" : "grip_pistol_support_L";
    const poseFor = { fore: poseL, mag: "grip_mag_L", magLow: "grip_mag_L", pouch: "relaxed_L", bolt: "relaxed_L", charge: "grip_charge_L" };
    let magMode = "gun";
    let blendName = poseL, blendName2 = poseL, blend = 0;
    if (tl) {
      const [a, b, f] = sample(tl.hand, action.t);
      const ta = this.handTarget(w, a[1], { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() });
      const tb = this.handTarget(w, b[1], { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() });
      left.position.lerpVectors(ta.position, tb.position, f);
      left.quaternion.slerpQuaternions(ta.quaternion, tb.quaternion, f);
      // Bogen: Hand weicht dem Gehäuse seitlich aus
      left.position.x -= Math.sin(f * Math.PI) * 0.025 * (a[1] !== b[1] ? 1 : 0);
      blendName = poseFor[a[1]]; blendName2 = poseFor[b[1]]; blend = f;
      for (const [time, mode] of tl.mag) if (action.t >= time) magMode = mode;
    } else this.handTarget(w, "fore", left);

    if (w.nodes.mag && w.magRest) {
      const mag = w.nodes.mag;
      mag.visible = magMode === "gun" || magMode === "hand";
      mag.position.copy(w.magRest.p);
      mag.quaternion.copy(w.magRest.q);
      if (magMode === "hand") {
        _m.compose(left.position, left.quaternion, _w.set(1, 1, 1)).multiply(w.grabToMag);
        const parentInv = new THREE.Matrix4().copy(mag.parent.matrixWorld).invert();
        parentInv.multiply(_m).decompose(mag.position, mag.quaternion, _w);
      }
      if (magMode === "drop" && this.lastMagMode !== "drop") {
        this.events.emit("weapon:magdrop", { mag, weapon: w.name });
      }
    }
    this.lastMagMode = magMode;

    this.armR.setStance?.(w.name);
    this.armL.setStance?.(w.name);
    armExpression(action, this.armL, this.armR, magMode === "hand" ? null : left);
    this.armR.solve(right);
    this.armL.solve(left);
    this.poses.apply(w.name === "rifle" ? "grip_trigger_R" : "grip_pistol_R");
    this.poses.apply(blendName);
    if (blend > 0) this.poses.apply(blendName2, blend);
  }

  /** Mündung, Richtung (auf 18 m eingeschossen), Auswurf und Lampe in Weltkoordinaten. */
  worldPoints(camera) {
    const w = this.current;
    if (!w) return null;
    camera.updateMatrixWorld();
    const toWorld = (v) => v.applyMatrix4(w.root.matrixWorld).applyMatrix4(camera.matrixWorld);
    const muzzle = toWorld(w.muzzle.clone());
    const sight = toWorld(w.sight.clone());
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(w.root.quaternion).applyQuaternion(camera.quaternion);
    const target = sight.clone().addScaledVector(forward, 18);
    const dir = target.sub(muzzle).normalize();
    const ejection = toWorld(w.ejection.clone());
    const light = toWorld(w.light.clone());
    const ejectDir = new THREE.Vector3(1, 0.55, 0.25).applyQuaternion(w.root.quaternion).applyQuaternion(camera.quaternion).normalize();
    return { muzzle, dir, forward, ejection, ejectDir, light };
  }
}
