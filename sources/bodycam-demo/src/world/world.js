// Level laden und alle Weltabfragen (Strahl, Kapsel, Räume, Licht-Probes).
import * as THREE from "three";
import { Collision, SURFACES } from "./collision.js";
import { shapedParts } from "./shaped.js";
import { Door } from "./doors.js";
import { patchStaticMaterial, capsuleUniforms, MAX_CAPSULES } from "./materials.js";
import { clamp } from "../core/math.js";

const PREFIX = /^(vis|decal|door|col|glass)_/;
const DOWN = new THREE.Vector3(0, -1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();

function rootNode(mesh) {
  // oberster Vorfahr (bzw. Mesh selbst), dessen Name ein Vertrags-Präfix hat
  let found = null;
  for (let o = mesh; o; o = o.parent) if (PREFIX.test(o.name)) found = o;
  return found;
}
function inherit(obj, key) {
  for (let o = obj; o; o = o.parent) if (o.userData?.[key] !== undefined) return o.userData[key];
  return undefined;
}

export class World {
  constructor(scene, events, renderer) {
    this.scene = scene;
    this.events = events;
    this.renderer = renderer;
    this.doors = [];
    this.panes = [];
    this.probes = [];
    this.roomMaterials = new Map();
    this.detailCasters = [];
    this.root = new THREE.Group();
    scene.add(this.root);
  }

  async load(assets, mode, probeSize = 128, onPrepare) {
    this.mode = mode;
    this.lowShadows = probeSize <= 64;
    const level = await assets.json("level/level.json");
    this.level = level;
    const skyFile = level.sky?.[mode];
    const lmDefs = level.lightmaps?.[mode] ?? level.lightmaps?.day ?? [];
    const loadMap = async (def) => {
      const t = await assets.texture(`level/${def.file}`);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.channel = 1;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      return { texture: t, intensity: Math.PI * (def.scale ?? 1) };
    };
    const [gltf, lightmaps, sky] = await Promise.all([
      assets.gltf("level/level.glb"),
      Promise.all(lmDefs.map(loadMap)),
      skyFile ? assets.texture(`level/${skyFile}`) : null,
    ]);
    assets.release("level/level.glb");
    gltf.scene.updateMatrixWorld(true);
    const meshes = [];
    const doorNodes = new Set();
    gltf.scene.traverse((o) => {
      if (/^door_/.test(o.name) && !(o.parent && /^door_/.test(o.parent.name))) doorNodes.add(o);
      if (o.isMesh) meshes.push(o);
    });

    const col = [];
    const glassCol = [];
    const statics = [];
    const glass = [];
    for (const mesh of meshes) {
      const node = rootNode(mesh) ?? mesh;
      const kind = node.name.split("_")[0];
      if (kind === "door") continue;
      if (kind === "col") {
        const surface = node.name.split("_")[1];
        const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
        if (surface === "glass") glassCol.push({ geometry, key: node.name.replace(/^col_glass_/, "").replace(/\.\d+$/, "") });
        else col.push({ geometry, surface: SURFACES.includes(surface) ? surface : "concrete" });
        continue;
      }
      (kind === "glass" ? glass : statics).push({ mesh, node, kind });
    }

    // Scheiben: Sichtmesh und Kollision paaren
    glass.forEach(({ mesh, node }, i) => {
      const key = node.name.replace(/^glass_/, "").replace(/\.\d+$/, "");
      const box = new THREE.Box3().setFromObject(mesh);
      this.panes.push({ key, mesh, box, center: box.getCenter(new THREE.Vector3()), broken: false });
      mesh.material = new THREE.MeshStandardMaterial({
        color: 0x9aa6a4, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.16, depthWrite: false,
        side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 1.6,
      });
      mesh.renderOrder = 3;
      mesh.receiveShadow = true;
      this.root.attach(mesh);
    });
    for (const g of glassCol) {
      const pane = this.panes.findIndex((p) => p.key === g.key);
      col.push({ geometry: g.geometry, surface: "glass", pane });
    }
    if (!col.length) col.push({ geometry: new THREE.BoxGeometry(80, 0.2, 80).translate(0, -0.1, 0), surface: "concrete" });
    this.collision = new Collision(col);
    // Kugeln und Blicke: bei durchsichtigen Gegenständen die sichtbare Form statt der Box
    this.sight = new Collision(shapedParts(col, statics.filter((s) => s.kind === "vis").map((s) => s.mesh)));
    this.sight.brokenPanes = this.collision.brokenPanes;

    // Statische Geometrie: Lightmaps und Raumzuordnung
    const cache = new Map();
    const unlit = new Set((level.lamps ?? []).filter((l) => l.node && l[mode] === false).map((l) => l.node));
    for (const { mesh, node, kind } of statics) {
      const lmIndex = inherit(mesh, "lm") ?? 0;
      const lm = lightmaps[lmIndex];
      const center = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
      const room = this.roomAt(center)?.name ?? "out";
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const out = mats.map((src) => {
        const key = `${src.uuid}|${lmIndex}|${room}|${kind}`;
        let m = cache.get(key);
        if (!m) {
          m = src.clone();
          if (unlit.has(node.name)) m.emissiveIntensity = 0;
          if (lm && mesh.geometry.attributes.uv1) {
            m.lightMap = lm.texture;
            m.lightMapIntensity = lm.intensity;
          }
          if (m.map) m.map.anisotropy = 8;
          if (m.normalMap) m.normalMap.anisotropy = 4;
          if (kind === "decal") {
            m.transparent = true; m.depthWrite = false;
            m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
          }
          patchStaticMaterial(m);
          cache.set(key, m);
          if (!this.roomMaterials.has(room)) this.roomMaterials.set(room, []);
          this.roomMaterials.get(room).push(m);
        }
        return m;
      });
      mesh.material = Array.isArray(mesh.material) ? out : out[0];
      // Wände sind teils einzelne Flächen. Nur für den Tiefenpass von beiden Seiten zeichnen.
      // Glas und aufgeklebte Details bekommen Schatten, verdecken die Lichtquelle aber nicht.
      mesh.receiveShadow = true;
      if (kind === "vis" && out.every((m) => !m.transparent)) {
        const name = out[0].name;
        const shell = !name || /^(wall_|floor_|brick_|tile_|roof|ceiling|siding|corrugated|wainscot|trim|door_paint|cabinet|concrete)/.test(name);
        if (shell) {
          for (const m of out) m.shadowSide = THREE.DoubleSide;
          mesh.castShadow = true;
        } else if (!/^(grass|bark|ground_|paper|glass_|bulb_|void)/.test(name) && !/^vis_out_atlas[456]$/.test(node.name)) {
          // Große Sammelmeshes für Bäume, Gras und verstreutes Hofinventar liegen fast immer im Lichtkegel.
          this.detailCasters.push(mesh);
          mesh.castShadow = !this.lowShadows;
        }
      }
      if (kind === "decal") mesh.renderOrder = 1;
      mesh.matrixAutoUpdate = false;
      this.root.attach(mesh);
      mesh.updateMatrix();
    }
    if (!lightmaps.length) this.scene.add(new THREE.HemisphereLight(0xbfc8d4, 0x3a3228, mode === "night" ? 0.05 : 1.4));

    let i = 0;
    for (const node of doorNodes) {
      const door = new Door(node, i++, this.events);
      this.root.add(door.pivot);
      this.doors.push(door);
    }

    if (sky) {
      sky.mapping = THREE.EquirectangularReflectionMapping;
      sky.colorSpace = THREE.SRGBColorSpace;
      this.scene.background = sky;
      this.scene.backgroundIntensity = mode === "night" ? 0.55 : 2.4;
    } else this.scene.background = new THREE.Color(mode === "night" ? 0x05070b : 0xb9c2c9);

    await onPrepare?.();
    this.captureProbes(probeSize);
    return this;
  }

  /** Rundumbilder je Raum: Spiegelungen und Umgebungslicht für Waffe, Gegner, Türen. */
  captureProbes(size) {
    const points = this.level.probes?.length ? this.level.probes : [{ pos: [0, 1.5, 0], room: "out" }];
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
    const cam = new THREE.CubeCamera(0.05, 120, rt);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const dynamic = this.doors.map((d) => d.pivot);
    dynamic.forEach((o) => (o.visible = false));
    for (const p of points) {
      cam.position.fromArray(p.pos);
      cam.update(this.renderer, this.scene);
      const target = pmrem.fromCubemap(rt.texture);
      const room = this.roomAt(cam.position);
      this.probes.push({ pos: cam.position.clone(), room: room?.name ?? "out", env: target.texture, target });
    }
    dynamic.forEach((o) => (o.visible = true));
    pmrem.dispose();
    rt.dispose();
    for (const [room, mats] of this.roomMaterials) {
      const own = this.probes.find((p) => p.room === room);
      const probe = own ?? this.probes[0];
      for (const m of mats) { m.envMap = probe.env; m.envMapIntensity = 1; m.needsUpdate = true; }
    }
    for (const door of this.doors) {
      const env = this.probeFor(door.center);
      door.pivot.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.envMap = env;
        o.receiveShadow = true;
        o.castShadow = !o.material.transparent;
      });
    }
    for (const pane of this.panes) pane.mesh.material.envMap = this.probeFor(pane.center);
  }

  setLowShadows(low) {
    if (this.lowShadows === low) return;
    this.lowShadows = low;
    for (const mesh of this.detailCasters) mesh.castShadow = !low;
  }

  probeFor(pos) {
    const room = this.roomAt(pos)?.name ?? "out";
    let best = null, bd = Infinity;
    for (const p of this.probes) {
      const d = p.pos.distanceToSquared(pos) + (p.room === room ? 0 : 400);
      if (d < bd) { bd = d; best = p; }
    }
    return best?.env ?? null;
  }

  roomAt(p) {
    let best = null, bv = Infinity;
    for (const r of this.level?.rooms ?? []) {
      if (p.x < r.min[0] || p.x > r.max[0] || p.z < r.min[2] || p.z > r.max[2] || p.y < r.min[1] - 0.3 || p.y > r.max[1] + 0.3) continue;
      const v = (r.max[0] - r.min[0]) * (r.max[2] - r.min[2]);
      if (v < bv) { bv = v; best = r; }
    }
    return best;
  }

  // ---- Abfragen ----
  raycast(origin, dir, maxDist = 100, opts) {
    let best = this.sight.raycast(origin, dir, maxDist, opts);
    for (const door of this.doors) {
      const h = door.raycast(origin, dir, best ? best.distance : maxDist);
      if (h) best = h;
    }
    return best;
  }
  lineOfSight(a, b) {
    _d.subVectors(b, a);
    const len = _d.length();
    if (len < 0.05) return true;
    _d.divideScalar(len);
    return !this.raycast(a, _d, len - 0.04, { ignoreGlass: true });
  }
  groundHit(x, z, fromY = 2, maxDist = 12) {
    return this.collision.raycast(_a.set(x, fromY, z), DOWN, maxDist);
  }
  groundHeight(x, z, fromY = 2) {
    return this.groundHit(x, z, fromY)?.point.y ?? null;
  }
  collideSphere(center, radius) {
    _b.copy(center);
    const push = this.collision.pushCapsule(_b, _b, radius);
    if (push.lengthSq() < 1e-10) return null;
    center.add(push);
    return push.clone().normalize();
  }
  /** Wände per Kapsel (ab Kniehöhe), Boden per Strahlen. feet wird verschoben. */
  collideCapsule(feet, radius = 0.3, height = 1.75, pushVel = null, previous = null) {
    const lift = 0.3;
    const start = _a.set(feet.x, feet.y + lift + radius, feet.z);
    const end = _b.set(feet.x, feet.y + Math.max(lift + radius + 0.01, height - radius), feet.z);
    const push = this.collision.pushCapsule(start, end, radius);
    feet.x += push.x;
    feet.z += push.z;
    if (push.y < 0) feet.y += push.y;
    for (const door of this.doors) door.collide(feet, radius, pushVel, previous);
    let ground = -Infinity;
    const r = radius * 0.6;
    for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const h = this.groundHeight(feet.x + ox, feet.z + oz, feet.y + 0.45);
      if (h !== null && h > ground) ground = h;
    }
    const onGround = ground > feet.y - 0.32;
    return { onGround, ground: onGround ? ground : null };
  }

  breakPane(index) {
    const pane = this.panes[index];
    if (!pane || pane.broken) return null;
    pane.broken = true;
    pane.mesh.visible = false;
    this.collision.brokenPanes.add(index);
    return pane;
  }

  setCapsules(list) {
    const u = capsuleUniforms;
    const n = Math.min(list.length, MAX_CAPSULES);
    for (let i = 0; i < n; i++) {
      const c = list[i];
      u.uCapA.value[i].set(c.a.x, c.a.y, c.a.z, c.radius);
      u.uCapB.value[i].set(c.b.x, c.b.y, c.b.z, 0);
    }
    u.uCapCount.value = n;
  }

  update(dt, actors = [], player = null) {
    for (const d of this.doors) d.update(dt, actors, player);
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => { o.geometry?.dispose(); [].concat(o.material ?? []).forEach((m) => m.dispose()); });
    this.probes.forEach((p) => p.target.dispose());
  }
}
