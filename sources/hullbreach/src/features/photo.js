import * as THREE from 'three';
import { clamp } from '../math.js';
import { FORMATS, PhotoView } from '../ui/photo.js';

const E = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), RANGE = 9000;
/** Vertical angle of view of a lens on a 36 x 24 mm frame. */
const angle = (mm) => 2 * Math.atan(12 / mm) * 180 / Math.PI, lens = (fov) => 12 / Math.tan(fov * Math.PI / 360);

/** Photo mode: the battle stands still, a free camera flies through it and saves pictures. Everything returns as it was. */
export class Photo {
  constructor(game) { this.game = game; this.view = new PhotoView(this); this.shown = false; this.speed = 60; this.pos = new THREE.Vector3(); this.before = { quat: new THREE.Quaternion(), pos: new THREE.Vector3(), up: new THREE.Vector3() }; }

  clear() { if (this.shown) this.leave(); }
  get isOpen() { return this.game.overlay === 'photo'; }

  open() {
    const g = this.game, C = g.camera, B = this.before; if (!g.openOverlay('photo')) return; g.timeScale = 0; this.shown = true; this.env = g.env; B.exposure = g.env.exposure; B.fov = C.fov; B.near = C.near; B.pos.copy(C.position); B.quat.copy(C.quaternion); B.up.copy(C.up); g.pipeline.setScale(1);
    this.near = g.mode === 'walk' ? .06 : .4; this.reset(); this.view.open(); g.audio.play('ui_click', { own: true });
  }
  /** Back to the picture the battle was left with. */
  reset() { const B = this.before; this.pos.copy(B.pos); E.setFromQuaternion(B.quat); this.yaw = E.y; this.pitch = E.x; this.roll = E.z; this.mm = lens(B.fov); this.ev = 0; this.format = this.format || 'full'; this.view.sync(); }
  close() { this.game.closeOverlay(); this.leave(); }
  leave() { const C = this.game.camera, B = this.before; this.shown = false; if (this.env) this.env.exposure = B.exposure; C.fov = B.fov; C.near = B.near; C.position.copy(B.pos); C.quaternion.copy(B.quat); C.up.copy(B.up); C.updateProjectionMatrix(); C.updateMatrixWorld(); this.view.close(); this.env = null; }

  press(k) {
    if (k === 'KeyO') { if (this.isOpen) this.close(); else this.open(); return this.isOpen || !this.game.overlay; } if (!this.isOpen) return false;
    if (k === 'Escape') this.close(); else if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') this.save(); else if (k === 'KeyH') this.view.toggle(); else if (k === 'KeyX') { this.reset(); } return true;
  }

  look(dx, dy) { const k = .0042 * angle(this.mm) / 55; this.yaw += dx * k; this.pitch = clamp(this.pitch + dy * k, -1.55, 1.55); }
  pace(steps) { this.speed = clamp(this.speed * Math.exp(-steps * .16), 2, 900); this.view.sync(); }

  input(dt) {
    if (!this.isOpen) { if (this.shown) this.leave(); return false; } const I = this.game.input, x = I.axis('KeyA', 'KeyD'), y = I.axis('KeyF', 'KeyR'), z = I.axis('KeyW', 'KeyS'), q = I.axis('KeyE', 'KeyQ');
    if (q) { this.roll = clamp(this.roll + q * dt * .7, -Math.PI / 2, Math.PI / 2); this.view.sync(); }
    if (x || y || z) { v.set(x, y, z).normalize().applyEuler(E.set(this.pitch, this.yaw, 0)); this.pos.addScaledVector(v, this.speed * dt * (I.has('ShiftLeft') ? 4 : 1)); const P = this.game.player.pos; if (this.pos.distanceTo(P) > RANGE) this.pos.sub(P).setLength(RANGE).add(P); } return true;
  }

  camera(C) { if (!this.isOpen) return false; C.position.copy(this.pos); C.quaternion.setFromEuler(E.set(this.pitch, this.yaw, this.roll)); C.fov = angle(this.mm); C.near = this.near; this.game.env.exposure = this.before.exposure * 2 ** this.ev; return true; }

  /** Draw once more and read the canvas in the same task, because the browser throws the picture away afterwards. */
  save() {
    const g = this.game, src = g.renderer.domElement; g.cameraFrame(0); g.renderFrame(0); const W = src.width, H = src.height, r = FORMATS[this.format]?.ratio || W / H, w = Math.min(W, Math.round(H * r)), h = Math.min(H, Math.round(W / r)), out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(src, Math.round((W - w) / 2), Math.round((H - h) / 2), w, h, 0, 0, w, h);
    g.audio.play('shutter', { own: true }); this.view.flash(); const t = Math.floor(g.world.time), name = `hullbreach-${g.envId}-${Math.floor(t / 60)}-${String(t % 60).padStart(2, '0')}-${this.count = (this.count || 0) + 1}.png`;
    out.toBlob((blob) => { if (!blob) { this.view.note('Das Bild ließ sich nicht speichern'); return; } this.last = { name, w, h, size: blob.size }; const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 20000); this.view.note(`${name}, ${w} × ${h}`); }, 'image/png');
  }
}
