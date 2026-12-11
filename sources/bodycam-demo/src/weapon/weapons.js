// Zustandsautomat der Waffen: Schießen, Nachladen, Magazin prüfen, Wechseln.
import { SPECS, TIMELINES } from "./timelines.js";
import { clamp01 } from "../core/math.js";
import { beginGesture, advanceGesture } from "../player/strain.js";
import { makeRng } from "../enemy/math.js";

export class Weapons {
  constructor(events) {
    this.events = events;
    this.reset();
  }

  reset(seed = 1) {
    this.gestureRng = makeRng(seed ^ 0x7f5a21);
    this.current = "rifle";
    this.next = null;
    this.ammo = {};
    for (const [name, s] of Object.entries(SPECS)) {
      this.ammo[name] = { loaded: s.magSize + 1, mags: Array(s.spareMags).fill(s.magSize) };
    }
    this.mode = { rifle: "auto", pistol: "semi" };
    this.action = null;
    this.switching = 0;
    this.cooldown = 0;
    this.sinceShot = 9;
    this.light = false;
    this.shotsFired = 0;
    this.burst = 0;
  }

  get spec() { return SPECS[this.current]; }

  start(name) {
    const def = TIMELINES[this.current][name];
    this.action = { name, t: 0, sound: 0, committed: false, def };
    this.events.emit("weapon:action", { name, weapon: this.current });
  }

  reload() {
    const a = this.ammo[this.current], s = this.spec;
    if (!a.mags.length) { this.events.emit("weapon:nomag", {}); return; }
    if (a.loaded >= s.magSize + 1) { this.magCheck(); return; }
    this.start(a.loaded === 0 ? "reloadEmpty" : "reload");
  }

  magCheck() {
    const a = this.ammo[this.current], s = this.spec;
    this.start("magCheck");
    const f = Math.max(0, a.loaded - 1) / s.magSize;
    const text = a.loaded === 0 ? "EMPTY" : f > 0.9 ? "FULL" : f > 0.65 ? "NEARLY FULL" : f > 0.38 ? "ABOUT HALF" : f > 0.12 ? "LOW" : "NEARLY EMPTY";
    this.action.report = `${text} - ${a.mags.length} SPARE`;
  }

  commit() {
    const a = this.ammo[this.current];
    let best = 0;
    for (let i = 1; i < a.mags.length; i++) if (a.mags[i] > a.mags[best]) best = i;
    const fresh = a.mags.splice(best, 1)[0] ?? 0;
    if (a.loaded > 0) {
      if (a.loaded > 1) a.mags.push(a.loaded - 1);
      a.loaded = fresh + 1;
    } else a.loaded = fresh;
  }

  switchTo(name) {
    if (name === this.current || this.next) return;
    this.next = name;
    this.action = null;
    this.events.emit("weapon:sound", { name: "weapon_switch" });
  }

  update(dt, input, player) {
    this.cooldown -= dt;
    this.sinceShot += dt;
    if (this.sinceShot > 0.25) this.burst = 0;
    if (!player.alive) { player.ads = Math.max(0, player.ads - dt * 5); return; }

    if (this.next) {
      this.switching = Math.min(1, this.switching + dt / 0.24);
      if (this.switching >= 1) { this.current = this.next; this.next = null; this.events.emit("weapon:sound", { name: "weapon_raise" }); }
    } else this.switching = Math.max(0, this.switching - dt / 0.3);

    if (input.wasPressed("rifle")) this.switchTo("rifle");
    if (input.wasPressed("pistol")) this.switchTo("pistol");
    if (input.wasPressed("swap") || input.wheel) this.switchTo(this.current === "rifle" ? "pistol" : "rifle");

    const ready = !this.action && !this.next && this.switching < 0.15;
    if (ready && input.wasPressed("reload")) this.reload();
    else if (ready && input.wasPressed("magCheck")) this.magCheck();
    if (input.wasPressed("fireMode") && this.spec.modes.length > 1) {
      const modes = this.spec.modes;
      this.mode[this.current] = modes[(modes.indexOf(this.mode[this.current]) + 1) % modes.length];
      this.events.emit("weapon:sound", { name: "fire_mode" });
      this.events.emit("weapon:mode", { mode: this.mode[this.current] });
    }
    if (input.wasPressed("light")) {
      this.light = !this.light;
      this.events.emit("weapon:sound", { name: "light_click" });
    }

    // Zielen und Atem anhalten
    const wantAds = input.isDown("ads") && !this.action && !this.next && this.switching < 0.2;
    const prevAds = player.ads;
    player.ads = clamp01(player.ads + (wantAds ? dt / 0.27 : -dt / 0.2));
    if (prevAds === 0 && player.ads > 0) this.events.emit("weapon:sound", { name: "ads_in" });
    if (prevAds === 1 && player.ads < 1) this.events.emit("weapon:sound", { name: "ads_out" });
    const holding = input.isDown("breath") && player.ads > 0.7 && player.stamina > 0.12;
    player.holdBreath = clamp01(player.holdBreath + (holding ? dt * 4 : -dt * 3));
    if (holding) player.stamina = clamp01(player.stamina - dt * 0.3);

    // Abzug
    const auto = this.mode[this.current] === "auto";
    const trigger = auto ? input.isDown("fire") : input.wasPressed("fire");
    if (trigger && this.cooldown <= 0 && !this.next && this.switching < 0.3) {
      const a = this.ammo[this.current];
      if (this.action) {
        if (this.action.name === "magCheck" && input.wasPressed("fire")) this.action = null;
      } else if (a.loaded > 0) {
        a.loaded--;
        this.cooldown = 60 / this.spec.rpm;
        this.sinceShot = 0;
        this.burst++;
        this.shotsFired++;
        this.events.emit("weapon:fire", { weapon: this.current, spec: this.spec, empty: a.loaded === 0 });
      } else if (input.wasPressed("fire")) {
        this.cooldown = 0.2;
        this.events.emit("weapon:sound", { name: "dry_fire" });
        this.events.emit("weapon:dry", {});
      }
    }

    // laufende Aktion
    const act = this.action;
    if (act) {
      if (act.name.startsWith("reload") && act.strain === undefined) {
        beginGesture(act, player, this.gestureRng);
      }
      act.t += advanceGesture(act, dt, this.events);
      const sounds = act.def.sounds;
      while (act.sound < sounds.length && act.t >= sounds[act.sound][0]) {
        this.events.emit("weapon:sound", { name: sounds[act.sound][1] });
        act.sound++;
      }
      if (!act.committed && act.def.commit && act.t >= act.def.commit) { act.committed = true; this.commit(); }
      if (act.report && !act.reported && act.t > 0.95) { act.reported = true; this.events.emit("weapon:check", { text: act.report }); }
      if (act.t >= act.def.duration) this.action = null;
    }
  }
}
