// Ablauf eines Einsatzes: verbindet Welt, Spieler, Waffen, Gegner, Effekte, Ton und Bild.
import * as THREE from "three";
import { Events } from "../core/events.js";
import { Weather } from "../fx/weather.js";
import { CaseFile } from "./evidence.js";
import { decorateHouse } from "../world/keepsakes.js";
import { World } from "../world/world.js";
import { Player } from "../player/player.js";
import { Weapons } from "../weapon/weapons.js";
import { Viewmodel } from "../weapon/viewmodel.js";
import { Effects } from "../fx/effects.js";
import { EnemyManager } from "../enemy/manager.js";
import { SPECS } from "../weapon/timelines.js";
import { clamp, clamp01, damp, lerp, rand, DEG } from "../core/math.js";

const PEN = { wood: 0.24, plaster: 0.2, fabric: 0.45, glass: 0.1, tile: 0.06, concrete: 0.05, metal: 0.015, dirt: 0.04, grass: 0.04, gravel: 0.04 };
const DOOR_HINT = "F  OPEN DOOR";
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

/** kürzester Abstand zwischen Strahl (bis maxT) und Strecke a-b */
function raySegment(origin, dir, maxT, a, b) {
  const u = _v.subVectors(b, a).clone();
  const w0 = a.clone().sub(origin);
  const B = u.dot(dir), A = u.lengthSq(), D = u.dot(w0), E = dir.dot(w0);
  const den = A - B * B;
  let s = den > 1e-6 ? clamp((B * E - D) / den, 0, 1) : 0;
  let t = clamp(E + B * s, 0, maxT);
  s = clamp(_w.copy(origin).addScaledVector(dir, t).sub(a).dot(u) / Math.max(A, 1e-6), 0, 1);
  const p = a.clone().addScaledVector(u, s);
  const q = origin.clone().addScaledVector(dir, clamp(p.clone().sub(origin).dot(dir), 0, maxT));
  return { dist: p.distanceTo(q), point: q, t };
}

export class Game {
  constructor({ renderer, pipeline, osd, input, assets, audio, settings, onEnd }) {
    this.renderer = renderer;
    this.pipeline = pipeline;
    this.osd = osd;
    this.input = input;
    this.assets = assets;
    this.audio = audio;
    this.settings = settings;
    this.onEnd = onEnd;
    this.events = new Events();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(82, 16 / 9, 0.05, 200);
    this.player = new Player(this.camera, this.events);
    this.weapons = new Weapons(this.events);
    this.viewmodel = new Viewmodel(this.events);
    this.effects = new Effects(this.scene, this.events);
    this.time = 0;
    this.state = "loading";
    this.env = null;
    this.bind();
  }

  /** Gibt alles auf der Grafikkarte frei, bevor das Haus für die andere Tageszeit neu geladen wird. */
  dispose() {
    this.manager?.dispose();
    this.weather?.dispose();
    this.effects.clear();
    const seen = new Set();
    const free = (o) => { if (o && !seen.has(o)) { seen.add(o); o.dispose?.(); } };
    for (const scene of [this.scene, this.viewmodel.scene]) {
      scene.traverse((o) => {
        free(o.geometry);
        free(o.skeleton);
        if (o.isLight) free(o);
        for (const m of [].concat(o.material ?? [])) {
          for (const v of Object.values(m)) if (v?.isTexture) free(v);
          for (const u of Object.values(m.uniforms ?? {})) if (u.value?.isTexture) free(u.value);
          free(m);
        }
      });
      if (scene.background?.isTexture) free(scene.background);
    }
    this.world?.dispose();
  }

  async load(mode, onPrepare) {
    this.mode = mode;
    this.world = new World(this.scene, this.events, this.renderer);
    const probe = this.pipeline.quality.probes;
    const [, , enemyGltf] = await Promise.all([
      this.world.load(this.assets, mode, probe, onPrepare),
      this.viewmodel.load(this.assets),
      this.assets.gltf("models/enemy.glb").catch((e) => { console.warn("enemy.glb fehlt", e); return null; }),
    ]);
    this.enemyGltf = enemyGltf;
    this.clues = decorateHouse(this.world, this.renderer);
    this.weather = new Weather(this.scene, this.world, mode);
    this.audio.setOcclusion((pos) => (this.world.lineOfSight(this.camera.position, _v.set(pos.x, pos.y, pos.z)) ? 0 : 1));
    const au = this.pipeline.matAdapt.uniforms;
    if (mode === "night") { au.uKey.value = 0.085; au.uMin.value = -3.2; au.uMax.value = 3.4; }
    else { au.uKey.value = 0.09; au.uMin.value = -2.6; au.uMax.value = 3.5; }
    this.state = "ready";
  }

  start(retry = false) {
    const level = this.world.level;
    this.player.settings = this.settings;
    this.player.reset(level.spawnPlayer.pos, level.spawnPlayer.yaw ?? 0);
    this.readLight = 1;
    this.evidence = this.settings.mission === "evidence" && this.clues.length ? new CaseFile(this.clues) : null;
    this.quiet = !!this.evidence && this.settings.difficulty === "quiet";
    this.effects.clear();
    this.manager?.dispose();
    for (const door of this.world.doors) door.reset();
    if (!retry || !this.layout) {
      this.layout = { spawns: this.quiet ? [] : this.pickSpawns(), seed: (Math.random() * 0xffffffff) >>> 0 };
    }
    this.weapons.reset(this.layout.seed);
    this.weather.reset(this.layout.seed);
    this.viewmodel.nod = 0;
    this.manager = new EnemyManager({
      seed: this.layout.seed,
      scene: this.scene, world: this.world, events: this.events,
      assets: { enemyGltf: this.enemyGltf }, difficulty: this.settings.difficulty,
    });
    this.manager.spawn(this.layout.spawns, { patrols: level.patrols });
    this.manager.updateProbes?.((p) => this.world.probeFor(p));
    this.world.panes.forEach((p, i) => { p.broken = false; p.mesh.visible = true; this.world.collision.brokenPanes.delete(i); });
    this.stats = { evidence: this.evidence?.captures, shots: 0, hits: 0, kills: 0, heads: 0, time: 0, total: this.manager.total };
    this.time = 0;
    this.endTimer = 0;
    this.state = "play";
    this.probeTimer = 0;
    this.pipeline.cut();
    this.pipeline.lens.clear();
    this.osd.startRecording(this.mode);
    this.doorExplained = false;
    this.cleared = null;
    this.osd.setMessage("CAM CONNECTED", "#52ff6b", 1.7, 30);
    this.introLine = 0;
    this.audio.stopAll?.();
    this.audio.setWeather(this.weather.intensity);
    this.audio.ambience(this.mode);
    this.audio.foley("radio", null);
    this.warmUp(level.spawnPlayer);
  }

  /**
   * Jeden Effekt einmal erzeugen, solange das Bild noch schwarz ist. Sonst übersetzt die Grafikkarte
   * die Shader erst beim ersten Schuss und das Spiel stockt spürbar.
   */
  warmUp({ pos, yaw = 0 }) {
    const at = new THREE.Vector3().fromArray(pos);
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const p = at.clone().addScaledVector(forward, 2).setY(at.y + 1.3);
    const n = forward.clone().negate();
    for (const surface of ["concrete", "wood", "metal", "glass", "dirt"]) this.effects.impact(p, n, surface);
    this.effects.blood(p, n);
    this.effects.splatter(p, n);
    this.effects.smoke(p, n, 1);
    this.effects.flash(p, 1);
    this.effects.enemyShot(p, n, this.camera.position);
    this.effects.tracer(p, at);
    this.effects.casing(this.viewmodel.casings.rifle, p, n, this.player.velocity);
    this.viewmodel.flashTime = 0.1;
    this.warm = true;
  }

  pickSpawns() {
    const level = this.world.level;
    const start = _w.fromArray(level.spawnPlayer.pos).clone();
    const eye = start.clone().setY(start.y + 1.45);
    const all = level.spawnEnemies.filter((s) => {
      const p = new THREE.Vector3().fromArray(s.pos);
      return p.distanceTo(start) > 8 && !this.world.lineOfSight(eye, p.setY(p.y + 1.4));
    });
    const pool = all.length >= 6 ? all : level.spawnEnemies.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, this.settings.difficulty === "hard" ? 11 : 7);
  }

  bind() {
    const ev = this.events;
    ev.on("weapon:fire", (e) => this.fire(e));
    ev.on("weapon:sound", ({ name }) => this.audio.foley(name, null));
    ev.on("weapon:check", ({ text }) => this.osd.setHint(text, 2.4));
    ev.on("weapon:mode", ({ mode }) => this.osd.setHint(mode === "auto" ? "FULL AUTO" : "SEMI AUTO", 1.4));
    ev.on("weapon:nomag", () => this.osd.setHint("OUT OF MAGAZINES", 2));
    ev.on("weapon:dry", () => { if (!this.weapons.ammo[this.weapons.current].loaded) this.osd.setHint("CLICK - R RELOAD / 2 PISTOL", 2); });
    ev.on("weapon:magdrop", ({ mag, weapon }) => {
      mag.updateMatrixWorld(true);
      this.camera.updateMatrixWorld();
      const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
      _m4.multiplyMatrices(this.camera.matrixWorld, mag.matrixWorld).decompose(pos, quat, scl);
      const vel = this.player.velocity.clone().add(new THREE.Vector3(-0.3, -0.6, 0).applyQuaternion(this.camera.quaternion));
      this.effects.dropMag(mag, pos, quat, vel, weapon);
    });
    ev.on("body:bounce", ({ kind, pos, surface, first }) => {
      if (kind === "casing") { if (first) this.audio.casing(pos, surface, this.weapons.current); }
      else this.audio.foley("mag_drop", pos);
    });
    ev.on("door:sound", ({ name, pos }) => this.audio.foley(name, pos));
    ev.on("player:footstep", ({ loudness, gait }) => {
      const hit = this.world.groundHit(this.player.position.x, this.player.position.z, this.player.position.y + 0.4);
      this.audio.footstep(null, hit?.surface ?? "concrete", loudness, gait);
      if (Math.random() < (gait === "sprint" ? 0.9 : 0.4)) this.audio.foley(Math.random() < 0.5 ? "gear" : "cloth", null);
    });
    ev.on("player:startle", ({ strain, variant }) => {
      this.audio.play(variant ? "breath_panic_in" : "gasp", { db: -6, group: "startle" });
      this.audio.play("cloth", { db: -2, delay: 0.06 });
      if (!this.settings.stabilized) {
        this.player.flinchPitch.impulse(-0.4 * strain);
        this.player.flinchRoll.impulse((variant ? 0.35 : -0.35) * strain);
      }
    });
    ev.on("player:recover", () => {
      this.audio.play("cloth", { db: -2 });
      this.audio.play("breath_heavy_out", { db: -8, delay: 0.13, group: "startle" });
    });
    ev.on("player:land", () => this.audio.footstep(null, "concrete", 1, "land"));
    ev.on("player:bodyfall", ({ position }) => this.audio.foley("body_fall", position));
    ev.on("player:death", () => {
      this.audio.playerDeath();
      this.osd.setSubtitle(null);
      this.osd.setHint(null);
      this.state = "dead";
      this.endTimer = 0;
    });
    ev.on("enemy:shot", (e) => this.enemyShot(e));
    ev.on("enemy:voice", ({ pos, type, id }) => {
      this.audio.voice(pos, type, id);
      if (pos && this.camera.position.distanceTo(_v.copy(pos)) < 12) this.player.stress = clamp01(this.player.stress + 0.05);
    });
    ev.on("enemy:footstep", ({ pos, surface, running }) => this.audio.footstep(pos, surface ?? "wood", running ? 0.9 : 0.5, running ? "sprint" : "walk"));
    ev.on("enemy:reload", ({ pos }) => this.audio.foley("mag_out", pos));
    ev.on("enemy:bodyfall", ({ pos }) => this.audio.foley("body_fall", pos));
    ev.on("enemy:death", () => { this.stats.kills++; });
  }

  // ---- Ballistik ----
  /** Verfolgt ein Geschoss durch Welt und Gegner/Spieler. */
  trace(origin, dir, power, shooter) {
    const from = origin.clone();
    let remaining = 90;
    for (let i = 0; i < 4 && power > 0.2; i++) {
      const wall = this.world.raycast(from, dir, remaining);
      const maxT = wall ? wall.distance : remaining;
      if (shooter === "player") {
        const hit = this.manager.hitscan(from, dir, maxT);
        if (hit) { this.hitEnemy(hit, dir, power); return hit.point; }
      } else if (this.hitPlayer(from, dir, maxT, power)) return from;
      if (!wall) return from.addScaledVector(dir, remaining);

      this.effects.impact(wall.point, wall.normal, wall.surface, wall.door?.pivot);
      if (this.camera.position.distanceTo(wall.point) < 22) this.audio.impact(wall.point, wall.surface);
      this.events.emit("bullet:impact", { point: wall.point, normal: wall.normal });
      if (shooter !== "player") {
        const d = this.camera.position.distanceTo(wall.point);
        if (d < 2.2) this.player.suppress((2.2 - d) / 3);
      }
      if (wall.door) wall.door.impulse(wall.door.sideOf(from) * rand(0.5, 1.1));
      let exit = null;
      if (wall.surface === "glass") {
        if (wall.pane >= 0) {
          const pane = this.world.breakPane(wall.pane);
          if (pane) {
            this.audio.foley("glass_break", pane.center);
            for (let k = 0; k < 40; k++) {
              const p = new THREE.Vector3(rand(pane.box.min.x, pane.box.max.x), rand(pane.box.min.y, pane.box.max.y), rand(pane.box.min.z, pane.box.max.z));
              this.effects.chip(p, new THREE.Vector3(rand(-0.6, 0.6), rand(-0.5, 1), rand(-0.6, 0.6)).addScaledVector(dir, rand(0.5, 2)), [0.75, 0.85, 0.85], rand(0.01, 0.035));
            }
          }
        }
        exit = wall.point.clone().addScaledVector(dir, 0.012);
        power *= 0.9;
      } else {
        const depth = PEN[wall.surface] ?? 0.04;
        const probe = wall.point.clone().addScaledVector(dir, depth);
        const back = this.world.raycast(probe, dir.clone().negate(), depth);
        if (!back || back.distance > depth - 0.008) return wall.point;
        exit = back.point.clone().addScaledVector(dir, 0.008);
        this.effects.impact(back.point, dir.clone(), wall.surface, wall.door?.pivot);
        power *= 0.6;
      }
      remaining -= from.distanceTo(exit);
      from.copy(exit);
    }
    return from;
  }

  hitEnemy(hit, dir, power) {
    const spec = this.weapons.spec;
    const amount = spec.damage * power; // Rumpfwert; Trefferzonen wertet der EnemyManager
    this.manager.damage(hit, amount, dir);
    this.effects.blood(hit.point, hit.normal ?? dir.clone().negate());
    this.effects.blood(hit.point, dir);
    this.audio.impact(hit.point, "flesh");
    const near = this.camera.position.distanceTo(hit.point);
    if (near < 2.6) this.pipeline.lens.splash(Math.round(26 * (1 - near / 2.6)) + 4);
    this.stats.hits++;
    if (hit.zone === "head") this.stats.heads++;
    const behind = this.world.raycast(hit.point, dir, 2.4);
    if (behind) this.effects.splatter(behind.point, behind.normal, behind.door?.pivot);
  }

  hitPlayer(origin, dir, maxT, power) {
    const p = this.player;
    if (!p.alive) return false;
    // Körper hinter der Brustkamera
    const back = _v.set(0, 0, 0.14).applyAxisAngle(THREE.Object3D.DEFAULT_UP, p.viewYaw);
    const eye = p.camera.position.clone().add(back);
    const hips = eye.clone().setY(p.position.y + 0.3);
    const head = eye.clone().setY(eye.y + 0.3);
    const headHit = raySegment(origin, dir, maxT, head, head.clone().setY(head.y + 0.06));
    const body = raySegment(origin, dir, maxT, hips, eye.clone().setY(eye.y + 0.1));
    const hard = this.settings.difficulty === "hard";
    if (headHit.dist < 0.11) { p.damage((hard ? 120 : 75) * power, origin); this.audio.playerHurt(1, origin); return true; }
    if (body.dist < 0.23) {
      const amount = (hard ? rand(40, 52) : rand(18, 27)) * power;
      p.damage(amount, origin);
      this.audio.playerHurt(amount / 60, origin);
      this.pipeline.lens.splash(4, rand(-1, 1));
      this.audio.tinnitus(0.35);
      return true;
    }
    return false;
  }

  enemyShot({ origin, dir }) {
    if (this.state !== "play" && this.state !== "dead") return;
    this.effects.enemyShot(origin, dir, this.camera.position);
    const env = this.world.roomAt(origin)?.reverb ?? "outdoor";
    this.audio.gunshot({ weapon: "enemy", pos: origin, env });
    // Vorbeiflug am Kopf: Überschallknall und Zusammenzucken
    const eye = this.camera.position;
    const t = clamp(_v.subVectors(eye, origin).dot(dir), 0, 90);
    const closest = origin.clone().addScaledVector(dir, t);
    const miss = closest.distanceTo(eye);
    const blocked = this.world.raycast(origin, dir, Math.max(0, t - 0.4), { ignoreGlass: true });
    const end = this.trace(origin, dir, 1, "enemy");
    if (this.player.alive && miss < 2.4 && miss > 0.2 && (!blocked || blocked.distance > t - 1.2)) {
      this.audio.bulletCrack(closest);
      this.player.suppress(clamp01(1.15 - miss / 2.4));
      if (miss < 0.5) this.audio.tinnitus(0.12);
    }
    if (Math.random() < 0.35 && end) this.effects.tracer(origin, end);
  }

  fire({ weapon, spec }) {
    const pts = this.viewmodel.worldPoints(this.camera);
    if (!pts) return;
    const ads = this.player.ads;
    const dir = pts.dir.clone();
    const spread = spec.spread * DEG * lerp(1.8, 0.45, ads) * (1 + this.player.moveBlend * 1.2 + this.player.stress * 0.5);
    dir.x += rand(-spread, spread); dir.y += rand(-spread, spread); dir.z += rand(-spread, spread);
    dir.normalize();
    // Mündung steckt hinter einer Wand: Treffer an der Wand
    const eye = this.camera.position;
    const toMuzzle = _v.subVectors(pts.muzzle, eye);
    const len = toMuzzle.length();
    const block = this.world.raycast(eye, toMuzzle.divideScalar(len), len, { ignoreGlass: true });
    const origin = block ? eye.clone() : pts.muzzle.clone();

    this.viewmodel.kick(spec, ads);
    const r = spec.recoil;
    this.player.flinchPitch.impulse(r.camPitch * DEG * 30 * rand(0.7, 1.3));
    this.player.flinchYaw.impulse(r.camYaw * DEG * 26 * rand(-1, 1));
    this.player.flinchRoll.impulse(rand(-0.25, 0.25));
    // Mündungsklettern: die Waffe bleibt leicht oben
    this.player.aimY += r.pitch * DEG * 0.16 * lerp(1, 0.7, ads);
    this.player.aimX += rand(-0.12, 0.12) * DEG;
    this.player.stress = clamp01(this.player.stress + 0.02);

    const room = this.world.roomAt(eye);
    this.audio.gunshot({ weapon, pos: null, env: room?.reverb ?? "outdoor" });
    if (room?.indoor) this.audio.tinnitus(room.reverb === "small" ? 0.09 : 0.045);
    this.effects.flash(pts.muzzle.clone().addScaledVector(pts.forward, 0.15), weapon === "rifle" ? 1 : 0.75);
    if (this.weapons.burst > 2 || weapon === "pistol") this.effects.smoke(pts.muzzle, pts.forward, 0.8);
    this.effects.casing(this.viewmodel.casings[weapon], pts.ejection, pts.ejectDir, this.player.velocity);
    this.stats.shots++;
    this.events.emit("player:shot", { origin, dir });
    this.trace(origin, dir, 1, "player");
  }

  nearbyDoor() {
    const forward = _v.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    let best = null, score = Infinity;
    for (const door of this.world.doors) {
      const to = _w.copy(door.center).sub(this.camera.position);
      to.y = 0;
      const d = to.length();
      if (d > 1.9) continue;
      const facing = to.normalize().dot(forward);
      if (facing < 0.25) continue;
      const s = d - facing;
      if (s < score) { score = s; best = door; }
    }
    return best;
  }

  interact() {
    const best = this.nearbyDoor();
    if (!best) return;
    this.doorExplained = true;
    if (this.osd.hint?.text === DOOR_HINT) this.osd.setHint(null);
    if (this.player.sprinting || this.input.isDown("sprint")) {
      best.open(this.player.position, 8, 1);
      this.player.flinchPitch.impulse(1.4);
      this.player.drop.impulse(-0.5);
    } else if (best.shouldClose()) best.close();
    else best.open(this.player.position, 2.7);
  }

  update(dt) {
    if (this.state === "loading" || this.state === "ready") return;
    this.time += dt;
    if (this.warm && this.time > 0.18) { this.warm = false; this.effects.clear(); }
    const p = this.player;
    const input = this.input;
    if (p.alive) {
      const [dx, dy] = input.consumeLook();
      p.look(dx, dy, dt);
    } else input.consumeLook();
    if (this.state === "play" && !this.cleared) this.stats.time += dt;

    if (!this.quiet) this.weapons.update(dt, input, p);
    else if (p.alive && input.wasPressed("light")) {
      this.weapons.light = !this.weapons.light;
      this.audio.foley("light_click", null);
    }
    if (input.wasPressed("interact") && p.alive) this.interact();
    // Schießen und Zielen brechen den Sprint ab
    if (input.isDown("fire") || input.isDown("ads")) this.sprintBlock = 0.35;
    this.sprintBlock = Math.max(0, (this.sprintBlock ?? 0) - dt);
    const sprintHeld = input.isDown("sprint");
    if (this.sprintBlock > 0) input.held.delete("sprint");
    p.update(dt, input, this.world, this.manager.blockers());
    if (sprintHeld) input.held.add("sprint");
    this.world.update(dt, this.manager.enemies, p);
    if (p.alive) this.camera.rotateX(this.viewmodel.nod);

    const light = this.weapons.light && p.alive;
    this.manager.update(dt, { position: p.position, eye: p.camera.position, velocity: p.velocity, crouched: p.crouched, alive: p.alive, lightOn: light, reloading: this.weapons.action?.name?.startsWith("reload") ?? false });
    this.world.setCapsules(this.manager.capsules());

    this.probeTimer -= dt;
    if (this.probeTimer <= 0) {
      this.probeTimer = 0.25;
      const env = this.world.probeFor(this.camera.position);
      if (env !== this.env) { this.env = env; this.viewmodel.setEnvironment(env, this.mode === "night" ? 1.2 : 2.1); }
      this.manager.updateProbes?.((pos) => this.world.probeFor(pos));
      this.room = this.world.roomAt(this.camera.position);
      this.audio.setEnvironment(this.room?.reverb ?? "outdoor");
    }

    this.updateCameraFov();
    if (!this.quiet) this.viewmodel.update(dt, { player: p, state: this.weapons, world: this.world });
    const rain = this.weather.update(dt, this.camera);
    this.audio.setWeather(rain);

    let flashlight = { on: false };
    if (light && this.quiet) {
      const dir = this.camera.getWorldDirection(new THREE.Vector3());
      const pos = this.camera.position.clone().addScaledVector(dir, 0.06);
      flashlight = { on: true, pos, dir };
    } else if (light) {
      const pts = this.viewmodel.worldPoints(this.camera);
      flashlight = { on: true, pos: pts.light, dir: pts.forward };
    }
    if (this.evidence && light) {
      // Schaltet bei Nahaufnahmen auf Leselicht, damit das helle Papier Zeichnung behält.
      const clue = this.clues.find(c => c.room === this.room?.name);
      const distance = clue ? _v.subVectors(clue.point, this.camera.position).length() : 5;
      const alignment = clue ? this.camera.getWorldDirection(_w).dot(_v) / Math.max(distance, 0.001) : 0;
      const gain = Math.min(1, Math.max(0.008, 0.028 * distance ** 1.7 + Math.max(0, distance - 2.6) * 0.53));
      const focus = clamp01((alignment - 0.61) / 0.23);
      flashlight.gain = this.readLight = damp(this.readLight, lerp(1, gain, focus), 10, dt);
    } else this.readLight = 1;
    if (this.mode === "night") {
      // Mit Lampe belichtet die Kamera auf den Kegel: darin bleibt Zeichnung, daneben wird es schwarz
      const au = this.pipeline.matAdapt.uniforms;
      au.uMax.value = damp(au.uMax.value, light ? 1.9 : 3.4, 5, dt);
    }
    const indoor = this.room?.indoor ? 1 : 0;
    this.effects.update(dt, {
      quality: this.pipeline.quality,
      world: this.world, camera: this.camera, flashlight,
      ambient: this.mode === "night" ? 0.08 : indoor ? 0.45 : 1,
      env: this.mode === "night" ? 0.006 : indoor ? 0.07 : 0.03,
    });

    // Ton
    const fwd = _v.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const up = _w.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.audio.setListener(this.camera.position, fwd, up);
    this.audio.setPlayerState({ exertion: 1 - p.stamina, health: p.health / 100, stress: p.stress, crouched: p.crouched, holdingBreath: p.holdBreath > 0.5 });
    this.audio.update(dt);

    // Bild
    const fu = this.pipeline.matFinal.uniforms;
    const beat = Math.pow(Math.max(0, Math.sin(this.time * Math.PI * 2 * (1.5 + p.stress))), 8);
    const low = p.health < 45 && p.alive ? (45 - p.health) / 45 : 0;
    fu.uDamage.value = p.damageFlash;
    fu.uDamageDir.value.copy(p.damageDir);
    fu.uStress.value = clamp01(p.stress * 0.55 + low * (0.45 + beat * 0.35));
    fu.uSat.value = 0.54 - low * 0.25;
    fu.uDeath.value = p.deathBlend;
    fu.uYawVel.value = p.alive && !this.settings.stabilized ? (p.viewRate?.yaw ?? 0) : 0;
    fu.uWarm.value = damp(fu.uWarm.value, indoor ? 1 : 0.4, 3, dt);
    this.fade = clamp01((this.time - 0.2) / 0.35);

    // Funk zu Beginn
    if (this.state !== "play") this.introLine = 3;
    if (this.introLine === 0 && this.time > 1.8) {
      this.introLine = 1;
      this.osd.setSubtitle(this.evidence ? "DISPATCH: LIVING ROOM, LEFT OF THE ENTRANCE. CHECK THE FIREPLACE." : "DISPATCH: ARMED SUSPECTS REPORTED IN THE HOUSE.", 3.4);
      this.audio.foley("radio", null);
    }
    if (this.introLine === 1 && this.time > 5.4) {
      this.introLine = 2;
      this.osd.setSubtitle(this.evidence ? this.evidence.brief(this.input.touch) : "DISPATCH: SECURE THE BUILDING. NO BACKUP.", 3.4);
    }
    if (!input.touch && !this.cleared && this.state === "play" && (!this.doorExplained || this.osd.hint?.text === DOOR_HINT)) {
      const door = this.nearbyDoor();
      if (door && !door.shouldClose() && !this.doorExplained && !this.osd.hint) {
        this.doorExplained = true;
        this.osd.setHint(DOOR_HINT, 3);
      } else if ((!door || door.shouldClose()) && this.osd.hint?.text === DOOR_HINT) this.osd.setHint(null);
    }

    // Ende
    if (this.evidence && this.state === "play" && !this.cleared) this.evidence.update(this, dt);
    if (this.state === "play" && (this.evidence ? this.evidence.returned : this.manager.aliveCount === 0)) {
      if (!this.cleared) {
        // Das Ergebnis steht am Ziel fest. Die Kamera läuft während des Funks weiter.
        this.cleared = { ...this.stats };
        this.introLine = 3;
        this.osd.setHint(null);
        this.osd.setSubtitle(this.evidence ? "DISPATCH: BOTH FRAMES RECEIVED. YOU'RE CLEAR." : "DISPATCH: COPY THAT. BUILDING SECURED.", 4);
        this.audio.foley("radio", null);
        if (this.evidence) {
          this.finish(true);
          return;
        }
      }
      this.endTimer += dt;
      if (this.endTimer > 4.2) this.finish(true);
    }
    if (this.state === "dead") {
      this.endTimer += dt;
      if (this.endTimer > 1.7 && this.endTimer - dt <= 1.7) {
        this.osd.setMessage("CAM DISCONNECTED", "#ff4136", 60, 34);
        this.audio.foley("radio", null);
      }
      if (this.endTimer > 4.4) this.finish(false);
    }
  }

  finish(won) {
    if (this.state === "ended") return;
    this.state = "ended";
    this.onEnd?.(won, (won && this.cleared) || this.stats);
  }

  updateCameraFov() {
    const aspect = this.camera.aspect;
    const half = (this.settings.fovH * DEG) / 2;
    let v = (2 * Math.atan(Math.tan(half) / aspect)) / DEG;
    v = clamp(v, 55, 98) - 5 * this.player.ads;
    if (Math.abs(this.camera.fov - v) > 0.01) {
      this.camera.fov = v;
      this.camera.updateProjectionMatrix();
    }
    if (this.viewmodel.camera.fov !== v || this.viewmodel.camera.aspect !== aspect) {
      this.viewmodel.camera.fov = v;
      this.viewmodel.camera.aspect = aspect;
      this.viewmodel.camera.updateProjectionMatrix();
    }
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
    if (this.state === "loading" || this.state === "ready") return;
    this.pipeline.matFinal.uniforms.uFade.value = this.fade ?? 1;
    // Beim Einrahmen sinken die Arme aus dem Bild. Die Weltkamera bleibt fest.
    this.viewmodel.camera.rotation.x = (1 - (this.evidence?.foreground ?? 1)) * 0.85;
    this.pipeline.render({
      scene: this.scene, camera: this.camera, vmScene: this.quiet ? null : this.viewmodel.scene, vmCamera: this.viewmodel.camera,
      dt, time: this.time,
    });
    if (this.evidence?.pending && this.state === "play") this.evidence.record(this);
  }
}

const _m4 = new THREE.Matrix4();
