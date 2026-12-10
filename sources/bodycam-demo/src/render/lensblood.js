// Spritzer auf der Linse: bleiben kleben, trocknen und verblassen langsam.
import * as THREE from "three";
import { rand } from "../core/math.js";

export class LensBlood {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 640; this.canvas.height = 360;
    this.ctx = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.amount = 0;
    this.fadeTimer = 0;
  }
  /** Unregelmäßiger Tropfen mit dickerem Rand, wie Spritzer auf Glas. */
  drop(x, y, r) {
    const g = this.ctx;
    const grad = g.createRadialGradient(x, y, 0, x, y, r * 1.15);
    grad.addColorStop(0, "rgba(74,3,0,0.7)");
    grad.addColorStop(0.62, "rgba(70,3,0,0.82)");
    grad.addColorStop(0.86, "rgba(46,1,0,0.92)");
    grad.addColorStop(1, "rgba(60,2,0,0)");
    g.fillStyle = grad;
    const n = 11, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, k = r * rand(0.72, 1.18);
      pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k * 1.08]);
    }
    g.beginPath();
    g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    g.fill();
  }

  splash(count, side = 0) {
    const g = this.ctx;
    const cx = 320 + side * 190 + rand(-90, 90), cy = 180 + rand(-90, 110);
    // Spritzrichtung: Tröpfchen laufen strahlförmig auseinander
    const dir = rand(0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const a = dir + rand(-1.3, 1.3), d = Math.pow(Math.random(), 1.4) * 150;
      const x = cx + Math.cos(a) * d + rand(-18, 18), y = cy + Math.sin(a) * d * 0.7 + rand(-14, 14);
      const r = Math.pow(Math.random(), 3.2) * 9 + 0.8;
      this.drop(x, y, r);
      // Schweif in Flugrichtung aus immer kleineren Punkten
      if (r > 2.5 && Math.random() < 0.6) {
        for (let k = 1; k <= 3; k++) this.drop(x + Math.cos(a) * r * k * 1.1, y + Math.sin(a) * r * k * 0.8, r * (0.42 - k * 0.09));
      }
      // schwere Tropfen laufen ein Stück nach unten
      if (r > 6.5 && Math.random() < 0.5) {
        const len = rand(10, 34);
        g.strokeStyle = "rgba(62,3,0,0.55)";
        g.lineWidth = r * 0.32;
        g.lineCap = "round";
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rand(-3, 3), y + len * 0.5, x + rand(-3, 3), y + len); g.stroke();
        this.drop(x, y + len, r * 0.3);
      }
    }
    this.amount = 1;
    this.texture.needsUpdate = true;
  }
  update(dt) {
    if (this.amount <= 0) return;
    this.fadeTimer += dt;
    if (this.fadeTimer < 0.4) return;
    this.fadeTimer = 0;
    this.ctx.globalCompositeOperation = "destination-out";
    this.ctx.fillStyle = "rgba(0,0,0,0.035)";
    this.ctx.fillRect(0, 0, 640, 360);
    this.ctx.globalCompositeOperation = "source-over";
    this.amount = Math.max(0, this.amount - 0.012);
    if (this.amount === 0) this.ctx.clearRect(0, 0, 640, 360);
    this.texture.needsUpdate = true;
  }
  clear() {
    this.ctx.clearRect(0, 0, 640, 360);
    this.amount = 0;
    this.texture.needsUpdate = true;
  }
}
