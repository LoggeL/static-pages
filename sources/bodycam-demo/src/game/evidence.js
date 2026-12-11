import { Vector3 } from "three";
import { damp } from "../core/math.js";

const screen = new Vector3(), to = new Vector3();
const text = {
  prints: "Find the photos above the living room fireplace.",
  train: "Find the note and ticket on the kitchen fridge.",
  exit: "Return to the front porch with both frames.",
};

function inFrame(game, clue) {
  const { camera, world } = game;
  const eye = camera.position;
  if (world.roomAt(eye)?.name !== clue.room) return null;
  to.subVectors(clue.point, eye);
  const dist = to.length();
  if (to.dot(clue.normal) > -dist * 0.39) return null;
  screen.copy(clue.point).project(camera);
  if (screen.z < -1 || screen.z > 1 || Math.abs(screen.x) > 0.57 || Math.abs(screen.y) > 0.56) return null;
  if (!world.lineOfSight(eye, clue.point)) return null;
  if (dist > 2.5) return "Move closer";
  if (Math.abs(screen.x) > 0.29 || Math.abs(screen.y) > 0.31) return "Center the evidence";
  // Auch das untere Ticket bzw. die Ränder der beiden Abzüge müssen im Bild sein.
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    screen.copy(clue.point);
    if (clue.id === "prints") screen.x += 0.34 * i; else screen.z += 0.16 * i;
    screen.y += (clue.id === "prints" ? 0.16 : 0.34) * j;
    if (!world.lineOfSight(eye, screen)) return "Find a clear angle";
    screen.project(camera);
    if (Math.abs(screen.x) > 0.84 || Math.abs(screen.y) > 0.79 || screen.z > 1) return "Step back a little";
  }
  for (const a of game.manager.enemies) {
    if (!a.alive) continue;
    const t = screen.subVectors(a.pos, eye).dot(to) / (dist * dist);
    if (t <= 0 || t >= 1) continue;
    screen.copy(eye).addScaledVector(to, t);
    if (screen.y < a.pos.y + 1.75 && Math.hypot(screen.x - a.pos.x, screen.z - a.pos.z) < 0.32) return "View blocked";
  }
  return "ready";
}

export class CaseFile {
  constructor(clues) {
    this.clues = clues;
    this.captures = [];
    this.returned = false;
    this.pending = null;
    this.prompt = null;
    this.foreground = 1;
    this.reminderAt = 16;
    this.guide = document.getElementById("finder");
  }

  get next() { return this.clues.find(c => !this.captures.some(f => f.id === c.id)); }
  get goal() { return text[this.next?.id || "exit"]; }
  brief(touch) {
    const key = touch ? "TAP PHOTO" : "PRESS G";
    return this.captures.length ? this.goal.toUpperCase() : key + " TO SAVE A FRAME. GET BOTH CLUES AND RETURN TO THE PORCH.";
  }

  update(game, dt) {
    const { camera, input, player, osd, time, quiet } = game;
    const pressed = input.wasPressed("capture") || (quiet && input.wasPressed("fire"));
    if (!this.next) {
      const { x, z } = player.position;
      this.returned = z >= 0.65 && z <= 2.78 && Math.abs(x) < 3.28;
      if (pressed || time > this.reminderAt) {
        this.reminderAt = time + 10;
        osd.setSubtitle(this.goal.toUpperCase(), 3);
      }
      this.foreground = damp(this.foreground, 1, 12, dt);
      return;
    }

    camera.updateMatrixWorld();
    let candidate, status;
    for (const c of this.clues) {
      if (this.captures.some(f => f.id === c.id)) continue;
      status = inFrame(game, c);
      if (status) { candidate = c; break; }
    }
    const ready = status === "ready";
    this.guide.hidden = !ready;
    const busy = !quiet && (player.ads > 0.01 || game.weapons.action || input.isDown("fire"));
    this.foreground = busy ? 1 : damp(this.foreground, ready ? 0 : 1, 14, dt);
    if (this.prompt && osd.hint?.text === this.prompt && !candidate) osd.setHint(null);
    if (candidate) {
      const key = input.touch ? "TAP PHOTO" : quiet ? "CLICK OR G" : "G";
      this.prompt = (ready ? key : status.toUpperCase()) + "  /  " + candidate.title.toUpperCase();
      if (ready) {
        game.introLine = 3;
        osd.setSubtitle(null);
      }
      osd.setHint(this.prompt, 0.35);
      if (pressed && ready) {
        this.pending = candidate;
        this.foreground = 0;
      }
    } else if (pressed || time > this.reminderAt) {
      this.reminderAt = time + 16;
      osd.setHint(null);
      osd.setSubtitle(this.goal.toUpperCase(), 3.5);
    }
  }

  record(game) {
    const c = this.pending;
    this.pending = null;
    // Unmittelbar nach dem letzten WebGL-Pass. DOM-Bedienelemente und Hilfen
    // bleiben außen vor, Zeit und Linse sind Teil des tatsächlichen Bildes.
    const { osd, renderer, audio } = game;
    const clock = new Date(osd.epoch + osd.time * 1000);
    const stamp = [clock.getHours(), clock.getMinutes(), clock.getSeconds()].map(v => String(v).padStart(2, "0")).join(":");
    let image;
    try { image = renderer.domElement.toDataURL("image/jpeg", 0.93); }
    catch { osd.setHint("FRAME NOT SAVED. TRY AGAIN.", 2); return; }
    if (image.length < 50) { osd.setHint("FRAME NOT SAVED. TRY AGAIN.", 2); return; }
    this.captures.push({ id: c.id, title: c.title, stamp, image });
    this.guide.hidden = true;
    game.introLine = 3;
    this.reminderAt = game.time + 13;
    audio.play("light_click", { rate: 1.32, db: -3 });
    audio.play("cloth", { db: -7, delay: 0.064 });
    osd.setHint("FRAME SAVED  " + this.captures.length + " / 2", 1.8);
    osd.setSubtitle(this.goal.toUpperCase(), 4);
  }
}
