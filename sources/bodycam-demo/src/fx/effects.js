// Sichtbare Wirkung in der Welt: Staub, Splitter, Einschusslöcher, Blut, Hülsen, Magazine,
// Mündungsblitze, Waffenlampe, Staubteilchen in der Luft.
import * as THREE from "three";
import { smokeTexture, holeTexture, bloodTexture, muzzleTextures } from "./textures.js";
import { rand } from "../core/math.js";

const DUST = {
  concrete: [0.52, 0.5, 0.47], plaster: [0.74, 0.72, 0.66], wood: [0.42, 0.32, 0.2], tile: [0.65, 0.65, 0.62],
  metal: [0.4, 0.4, 0.4], glass: [0.8, 0.85, 0.86], dirt: [0.28, 0.22, 0.15], grass: [0.26, 0.26, 0.16],
  gravel: [0.46, 0.43, 0.38], fabric: [0.5, 0.46, 0.4], flesh: [0.25, 0.01, 0.01],
};
const MAX_P = 700;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

// Gemeinsame Projektion für den hellen Kern und den kühleren Streuring.
// So gilt dieselbe Verdeckung für beide, auch an schmalen Türspalten.
const BEAM_ANGLE = 0.62, BEAM_POWER = 20.8;
function beamProfile() {
  const size = 128, data = new Uint8Array(size * size * 4);
  const scale = 2 * Math.tan(BEAM_ANGLE) / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) * scale;
    const cos = 1 / Math.sqrt(1 + r * r);
    const core = 19 * THREE.MathUtils.smoothstep(cos, Math.cos(0.30), Math.cos(0.114));
    // Helligkeit des ursprünglichen Streulichts in rund drei Metern Entfernung.
    const rim = 1.8 * THREE.MathUtils.smoothstep(cos, Math.cos(BEAM_ANGLE), Math.cos(0.062));
    const i = 4 * (y * size + x), k = 255 / BEAM_POWER;
    data[i] = Math.round(k * (core + rim * 0.82));
    data[i + 1] = Math.round(k * (core + rim * 0.86));
    data[i + 2] = Math.round(k * (core + rim));
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

class Particles {
  constructor(scene, map, blending, lit) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.offset = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4); // xyz, Größe
    this.color = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4);
    this.rot = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P), 1);
    for (const [n, a] of [["aOffset", this.offset], ["aColor", this.color], ["aRot", this.rot]]) {
      a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a);
    }
    this.uniforms = { tMap: { value: map }, uLight: { value: 1 } };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending,
      vertexShader: /* glsl */ `
        attribute vec4 aOffset, aColor; attribute float aRot;
        varying vec2 vUv; varying vec4 vColor;
        void main() {
          vUv = uv; vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(aOffset.xyz, 1.0);
          // Dicht vor der Linse ausblenden, sonst werden Wölkchen zu grossen weissen Flecken
          vColor.a *= smoothstep(0.25, 1.4, -mv.z);
          float c = cos(aRot), s = sin(aRot);
          mv.xy += mat2(c, s, -s, c) * position.xy * aOffset.w;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform float uLight;
        varying vec2 vUv; varying vec4 vColor;
        void main() {
          vec4 t = texture2D(tMap, vUv);
          gl_FragColor = vec4(vColor.rgb * ${lit ? "uLight" : "1.0"}, vColor.a * t.a);
          if (gl_FragColor.a < 0.004) discard;
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.list = [];
    scene.add(this.mesh);
  }
  add(p) {
    if (this.list.length >= MAX_P) this.list.shift();
    this.list.push({ age: 0, rot: rand(0, 6.28), spin: rand(-1, 1), drag: 2, gravity: 0, grow: 0, ...p });
  }
  update(dt) {
    let n = 0;
    this.list = this.list.filter((p) => (p.age += dt) < p.life);
    for (const p of this.list) {
      const k = Math.exp(-p.drag * dt);
      p.vel.multiplyScalar(k);
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = p.age / p.life;
      this.offset.setXYZW(n, p.pos.x, p.pos.y, p.pos.z, p.size + p.grow * Math.sqrt(t));
      const fade = Math.min(1, p.age / 0.04) * (1 - t) * (1 - t * 0.3);
      this.color.setXYZW(n, p.color[0], p.color[1], p.color[2], p.alpha * fade);
      this.rot.setX(n, (p.rot += p.spin * dt));
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.offset.needsUpdate = this.color.needsUpdate = this.rot.needsUpdate = true;
  }
  clear() { this.list.length = 0; this.mesh.geometry.instanceCount = 0; }
}

export class Effects {
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    this.group = new THREE.Group();
    scene.add(this.group);
    const smoke = smokeTexture();
    this.dust = new Particles(this.group, smoke, THREE.NormalBlending, true);
    this.glow = new Particles(this.group, smoke, THREE.AdditiveBlending, false);

    // Splitter
    this.chips = [];
    const chipGeo = new THREE.TetrahedronGeometry(1);
    this.chipMesh = new THREE.InstancedMesh(chipGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), 220);
    this.chipMesh.frustumCulled = false;
    this.chipMesh.count = 0;
    this.chipMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(220 * 3), 3);
    this.group.add(this.chipMesh);

    // Einschüsse und Blutflecken
    this.holeMats = {};
    for (const k of ["concrete", "wood", "metal", "dirt", "glass"]) this.holeMats[k] = this.decalMaterial(holeTexture(k), 0xffffff);
    this.bloodMat = this.decalMaterial(bloodTexture(), 0xffffff);
    this.decals = [];
    this.decalGeo = new THREE.PlaneGeometry(1, 1);

    this.bodies = []; // Hülsen und Magazine mit einfacher Physik
    this.casingProto = {};

    // Blitzlichter (fester Vorrat, damit keine Shader neu übersetzt werden)
    this.flashes = Array.from({ length: 4 }, () => {
      const light = new THREE.PointLight(0xffa24a, 0, 9, 1.8);
      this.group.add(light);
      return { light, t: 0 };
    });
    const [front] = muzzleTextures();
    this.enemyFlash = Array.from({ length: 6 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: front, color: new THREE.Color(7, 4.6, 2.4), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false }));
      s.visible = false;
      this.group.add(s);
      return { sprite: s, t: 0 };
    });
    this.tracers = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4, 1, true).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      this.group.add(m);
      return { mesh: m, t: 0 };
    });

    this.spot = new THREE.SpotLight(0xf3f6ff, 0, 38, BEAM_ANGLE, 0.08, 1.55);
    this.spot.map = beamProfile();
    this.spot.addEventListener("dispose", () => this.spot.map.dispose());
    this.group.add(this.spot, this.spot.target);
    this.spot.castShadow = true;
    this.spot.shadow.autoUpdate = false;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.camera.near = 0.1;
    this.spot.shadow.bias = -0.00012;
    this.spot.shadow.normalBias = 0.012;

    this.buildMotes();
  }

  decalMaterial(map, color) {
    return new THREE.MeshStandardMaterial({ map, color, transparent: true, depthWrite: false, roughness: 0.95,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }

  buildMotes() {
    const N = 420;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos.set([rand(-4, 4), rand(0, 3), rand(-4, 4)], i * 3);
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
    this.moteUniforms = {
      uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uSpotPos: { value: new THREE.Vector3() },
      uSpotDir: { value: new THREE.Vector3(0, 0, -1) }, uSpot: { value: 0 }, uAmbient: { value: 0.05 }, uScale: { value: 600 },
    };
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.moteUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime, uSpot, uAmbient, uScale; uniform vec3 uCenter, uSpotPos, uSpotDir;
        varying float vA;
        void main() {
          vec3 p = position + vec3(sin(uTime * 0.11 + seed * 31.0), sin(uTime * 0.07 + seed * 17.0), cos(uTime * 0.09 + seed * 53.0)) * 0.5;
          p.xz = mod(p.xz - uCenter.xz + 4.0, 8.0) - 4.0 + uCenter.xz;
          vec3 to = p - uSpotPos;
          float d = length(to);
          float cone = smoothstep(0.9, 0.975, dot(to / d, uSpotDir));
          vA = uAmbient * (0.4 + seed) + uSpot * cone * 2.4 / (1.0 + d * d * 0.35);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA *= smoothstep(0.15, 0.7, -mv.z);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.0025 + seed * 0.004) * uScale / -mv.z, 1.0, 5.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(c));
          gl_FragColor = vec4(vec3(1.0, 0.96, 0.9) * vA, a);
        }`,
    }));
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
  }

  impact(point, normal, surface, parent = null) {
    const color = (DUST[surface] ?? DUST.concrete).map((c) => c * 0.55);
    const n = normal;
    if (surface === "flesh") return this.blood(point, n);
    const dir = () => _v.set(rand(), rand(), rand()).multiplyScalar(0.6).add(n).clone();
    for (let i = 0; i < 9; i++) {
      this.dust.add({ pos: point.clone().addScaledVector(n, 0.02), vel: dir().multiplyScalar(rand(0.2, 1.9)), color,
        alpha: rand(0.16, 0.38), size: rand(0.025, 0.06), grow: rand(0.14, 0.38), life: rand(0.45, 1.4), drag: 3.5, gravity: 0.15 });
    }
    const chips = surface === "metal" ? 0 : surface === "glass" ? 10 : 7;
    for (let i = 0; i < chips; i++) this.chip(point, dir().multiplyScalar(rand(1.2, 4.5)), color, rand(0.004, 0.016));
    if (surface === "metal" || surface === "concrete") {
      for (let i = 0; i < (surface === "metal" ? 12 : 3); i++) {
        this.glow.add({ pos: point.clone(), vel: dir().multiplyScalar(rand(2, 7)), color: [8, 4.2, 1.4], alpha: 1,
          size: rand(0.008, 0.02), life: rand(0.05, 0.25), drag: 1, gravity: 9 });
      }
    }
    const matKey = surface === "wood" ? "wood" : surface === "metal" ? "metal" : surface === "glass" ? "glass"
      : surface === "dirt" || surface === "grass" || surface === "gravel" ? "dirt" : "concrete";
    this.decal(this.holeMats[matKey], point, n, surface === "glass" ? rand(0.12, 0.2) : rand(0.055, 0.085), parent);
  }

  chip(pos, vel, color, size) {
    if (this.chips.length >= 220) this.chips.shift();
    this.chips.push({ pos: pos.clone(), vel, size, age: 0, life: rand(1.2, 3), color, rx: rand(0, 6), ry: rand(0, 6), rest: false });
  }

  blood(point, normal) {
    for (let i = 0; i < 14; i++) {
      this.dust.add({ pos: point.clone(), vel: _v.set(rand(), rand(), rand()).multiplyScalar(0.8).add(normal).clone().multiplyScalar(rand(0.3, 1.8)),
        color: DUST.flesh, alpha: rand(0.4, 0.85), size: rand(0.025, 0.07), grow: rand(0.1, 0.3), life: rand(0.25, 0.7), drag: 4, gravity: 2.5 });
    }
  }

  splatter(point, normal, parent = null) { this.decal(this.bloodMat, point, normal, rand(0.35, 0.85), parent); }

  decal(material, point, normal, size, parent) {
    if (this.decals.length >= 180) this.decals.shift().removeFromParent();
    const m = new THREE.Mesh(this.decalGeo, material);
    m.position.copy(point).addScaledVector(normal, 0.006 + Math.random() * 0.002);
    m.quaternion.setFromUnitVectors(Z, normal).multiply(_q.setFromAxisAngle(Z, material === this.bloodMat ? rand(-0.3, 0.3) : rand(0, 6.28)));
    m.scale.setScalar(size);
    m.renderOrder = 2;
    (parent ?? this.group).add(m);
    if (parent) parent.worldToLocal(m.position), m.quaternion.premultiply(parent.getWorldQuaternion(_q).invert());
    this.decals.push(m);
  }

  smoke(point, dir, amount = 1) {
    this.dust.add({ pos: point.clone(), vel: dir.clone().multiplyScalar(rand(0.3, 0.9)).add(_v.set(0, 0.12, 0)),
      color: [0.62, 0.6, 0.57], alpha: 0.09 * amount, size: 0.04, grow: rand(0.25, 0.45), life: rand(0.7, 1.4), drag: 2.2 });
  }

  flash(pos, strength = 1) {
    const f = this.flashes.reduce((a, b) => (a.t <= b.t ? a : b));
    f.light.position.copy(pos);
    f.light.intensity = 9 * strength;
    f.t = 0.036;
  }
  enemyShot(muzzle, dir, camPos) {
    this.flash(muzzle, 1.3);
    const f = this.enemyFlash.reduce((a, b) => (a.t <= b.t ? a : b));
    f.sprite.position.copy(muzzle).addScaledVector(dir, 0.08);
    f.sprite.scale.setScalar(rand(0.25, 0.55));
    f.sprite.material.rotation = rand(0, 6.28);
    f.sprite.visible = true;
    f.t = 0.05;
    for (let i = 0; i < 3; i++) this.smoke(muzzle, dir, 1.4);
  }
  tracer(from, to) {
    const t = this.tracers.reduce((a, b) => (a.t <= b.t ? a : b));
    const len = from.distanceTo(to);
    if (len < 3) return;
    const start = Math.random() * 0.5, seg = Math.min(4, len * 0.4);
    const dir = _v.subVectors(to, from).normalize();
    t.mesh.position.copy(from).addScaledVector(dir, len * start + seg / 2);
    t.mesh.scale.set(1, 1, seg);
    t.mesh.lookAt(to);
    t.mesh.visible = true;
    t.t = 0.035;
  }

  casing(proto, pos, dir, inherit) {
    if (!proto) return;
    const mesh = proto.clone();
    mesh.visible = true;
    mesh.position.copy(pos);
    this.group.add(mesh);
    const vel = dir.clone().multiplyScalar(rand(1.6, 2.6)).add(inherit);
    this.bodies.push({ mesh, vel, spin: new THREE.Vector3(rand(-25, 25), rand(-25, 25), rand(-25, 25)), age: 0, life: 14, radius: 0.006, kind: "casing", bounces: 0 });
    this.trimBodies();
  }
  dropMag(source, pos, quat, vel, weapon) {
    const mesh = source.clone();
    mesh.visible = true;
    mesh.position.copy(pos);
    mesh.quaternion.copy(quat);
    this.group.add(mesh);
    this.bodies.push({ mesh, vel: vel.clone(), spin: new THREE.Vector3(rand(-3, 3), rand(-3, 3), rand(-3, 3)), age: 0, life: 60, radius: 0.025, kind: "mag", bounces: 0, weapon });
    this.trimBodies();
  }
  trimBodies() { while (this.bodies.length > 70) this.group.remove(this.bodies.shift().mesh); }

  update(dt, { world, camera, flashlight, ambient, env, quality }) {
    this.dust.uniforms.uLight.value = ambient;
    this.dust.update(dt);
    this.glow.update(dt);

    let n = 0;
    this.chips = this.chips.filter((c) => (c.age += dt) < c.life);
    for (const c of this.chips) {
      if (!c.rest) {
        c.vel.y -= 9.8 * dt;
        c.pos.addScaledVector(c.vel, dt);
        c.rx += dt * 12; c.ry += dt * 9;
        if (c.vel.y < 0) {
          const h = world.groundHeight(c.pos.x, c.pos.z, c.pos.y + 0.3);
          if (h !== null && c.pos.y <= h + c.size) {
            c.pos.y = h + c.size * 0.6;
            if (c.vel.y > -1) c.rest = true;
            c.vel.y *= -0.3; c.vel.x *= 0.5; c.vel.z *= 0.5;
          }
        }
      }
      _m.compose(c.pos, _q.setFromEuler(new THREE.Euler(c.rx, c.ry, 0)), _s.setScalar(c.size));
      this.chipMesh.setMatrixAt(n, _m);
      this.chipMesh.instanceColor.setXYZ(n, c.color[0] * 0.8, c.color[1] * 0.8, c.color[2] * 0.8);
      n++;
    }
    this.chipMesh.count = n;
    this.chipMesh.instanceMatrix.needsUpdate = true;
    this.chipMesh.instanceColor.needsUpdate = true;

    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      b.age += dt;
      if (b.age > b.life) { this.group.remove(b.mesh); this.bodies.splice(i, 1); continue; }
      if (b.rest) continue;
      b.vel.y -= 9.8 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.spin.x * dt; b.mesh.rotation.y += b.spin.y * dt; b.mesh.rotation.z += b.spin.z * dt;
      if (b.vel.y < 0) {
        const hit = world.groundHit(b.mesh.position.x, b.mesh.position.z, b.mesh.position.y + 0.4);
        if (hit && b.mesh.position.y <= hit.point.y + b.radius) {
          b.mesh.position.y = hit.point.y + b.radius;
          const speed = -b.vel.y;
          if (speed > 0.6 && b.bounces < 3) {
            this.events.emit("body:bounce", { kind: b.kind, pos: b.mesh.position, surface: hit.surface, first: b.bounces === 0 });
            b.bounces++;
          }
          if (speed < 0.7) {
            b.rest = true;
            if (b.kind === "mag") b.mesh.rotation.set(0, b.mesh.rotation.y, Math.PI / 2);
            else b.mesh.rotation.x = 0;
          }
          b.vel.y = speed * 0.32; b.vel.x *= 0.55; b.vel.z *= 0.55; b.spin.multiplyScalar(0.5);
        }
      }
    }

    for (const f of this.flashes) {
      f.t -= dt;
      if (f.t <= 0) f.light.intensity *= Math.exp(-dt / 0.015);
      if (f.light.intensity < 0.02) f.light.intensity = 0;
    }
    for (const f of this.enemyFlash) { f.t -= dt; if (f.t <= 0) f.sprite.visible = false; }
    for (const t of this.tracers) { t.t -= dt; if (t.t <= 0) t.mesh.visible = false; }

    // Licht und Shader bleiben bestehen. Nur bei eingeschalteter Lampe einen Tiefenpass anfordern.
    const on = !!flashlight?.on;
    this.spot.intensity = on ? BEAM_POWER * (flashlight.gain ?? 1) : 0;
    this.spot.shadow.needsUpdate = on;
    if (on) {
      const low = quality ? quality.probes <= 64 : world.lowShadows;
      const size = low ? 512 : 1024;
      world.setLowShadows(low);
      this.spot.shadow.mapSize.set(size, size);
      this.spot.position.copy(flashlight.pos);
      this.spot.target.position.copy(flashlight.pos).add(flashlight.dir);
      this.spot.target.updateMatrixWorld();
    }
    const u = this.moteUniforms;
    u.uTime.value += dt;
    u.uCenter.value.copy(camera.position);
    u.uAmbient.value = env;
    u.uSpot.value = on ? 1 : 0;
    if (on) { u.uSpotPos.value.copy(flashlight.pos); u.uSpotDir.value.copy(flashlight.dir); }
  }

  clear() {
    this.dust.clear(); this.glow.clear();
    this.chips.length = 0; this.chipMesh.count = 0;
    this.decals.forEach((d) => d.removeFromParent()); this.decals.length = 0;
    this.bodies.forEach((b) => this.group.remove(b.mesh)); this.bodies.length = 0;
  }
}
