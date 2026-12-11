// Aufnahme-Einblendung der Bodycam. Eigene Strichschrift, damit sie auf jedem System gleich aussieht.
import * as THREE from "three";

const GLYPHS = {
  A: "06 02 20 42 46|04 44", B: "06 00 30 41 42 33 03|33 44 45 36 06", C: "41 30 10 01 05 16 36 45",
  D: "00 30 41 45 36 06 00", E: "40 00 06 46|03 33", F: "40 00 06|03 33", G: "41 30 10 01 05 16 36 45 43 23",
  H: "00 06|40 46|03 43", I: "10 30|20 26|16 36", J: "40 45 36 16 05", K: "00 06|40 03|13 46", L: "00 06 46",
  M: "06 00 23 40 46", N: "06 00 46 40", O: "10 30 41 45 36 16 05 01 10", P: "06 00 30 41 42 33 03",
  Q: "10 30 41 45 36 16 05 01 10|24 46", R: "06 00 30 41 42 33 03|23 46", S: "41 30 10 01 02 13 33 44 45 36 16 05",
  T: "00 40|20 26", U: "00 05 16 36 45 40", V: "00 26 40", W: "00 16 23 36 40", X: "00 46|40 06",
  Y: "00 23 40|23 26", Z: "00 40 06 46",
  0: "10 30 41 45 36 16 05 01 10|14 32", 1: "11 20 26|16 36", 2: "01 10 30 41 42 06 46",
  3: "01 10 30 41 42 33 13|33 44 45 36 16 05", 4: "30 04 44|30 36", 5: "40 00 03 33 44 45 36 06",
  6: "30 10 01 05 16 36 45 44 33 03", 7: "00 40 16", 8: "10 30 41 42 33 13 02 01 10|13 04 05 16 36 45 44 33",
  9: "43 13 02 01 10 30 41 45 36 16",
  "/": "06 40", ":": "21 22|24 25", "-": "13 33", ".": "25 26", ",": "25 16", "!": "20 24|25 26",
  "?": "01 10 30 41 42 23 24|25 26", "'": "20 21", "(": "30 21 25 36", ")": "10 21 25 16", "+": "12 14|13 33",
  "%": "06 40|01 11|35 45", "…": "05 06|25 26|45 46",
};
const PATHS = Object.fromEntries(
  Object.entries(GLYPHS).map(([k, v]) => [k, v.split("|").map((s) => s.split(" ").map((p) => [+p[0], +p[1]]))]),
);
const UMLAUT = { "Ä": "A", "Ö": "O", "Ü": "U" };

function drawText(ctx, text, x, y, cap, color, { align = "left", skew = 0.21, weight = 0.13, shadow = true } = {}) {
  const adv = cap * 0.8, w = cap * 0.52;
  const chars = [...text.toUpperCase().replace(/ß/g, "SS")];
  const width = chars.length * adv - (adv - w);
  if (align === "right") x -= width;
  if (align === "center") x -= width / 2;
  const pass = (dx, dy, style) => {
    ctx.strokeStyle = ctx.fillStyle = style;
    ctx.lineWidth = Math.max(1, cap * weight);
    ctx.lineCap = "square"; ctx.lineJoin = "miter";
    let cx = x + dx;
    for (const ch of chars) {
      const map = (px, py) => [cx + (px / 4) * w + (1 - py / 6) * cap * skew, y + dy + (py / 6) * cap];
      if (ch === "▶") {
        ctx.beginPath(); ctx.moveTo(...map(0, 0.6)); ctx.lineTo(...map(4.6, 3)); ctx.lineTo(...map(0, 5.4)); ctx.fill();
      } else {
        const paths = PATHS[UMLAUT[ch] ?? ch];
        if (paths) {
          ctx.beginPath();
          for (const seg of paths) seg.forEach(([px, py], i) => {
            const q = UMLAUT[ch] ? map(px, 1.4 + py * (4.6 / 6)) : map(px, py);
            if (i) ctx.lineTo(...q); else ctx.moveTo(...q);
          });
          if (UMLAUT[ch]) for (const dxp of [1, 3]) { ctx.moveTo(...map(dxp, -0.4)); ctx.lineTo(...map(dxp, -0.1)); }
          ctx.stroke();
        }
      }
      cx += adv;
    }
  };
  if (shadow) pass(cap * 0.12, cap * 0.12, "rgba(0,0,0,0.68)");
  pass(0, 0, color);
  return width;
}

export class Osd {
  constructor(captions) {
    this.captions = captions;
    this.width = 1920;
    this.height = 1080;
    this.canvas = document.createElement("canvas");
    this.canvas.width = 1920; this.canvas.height = 1080;
    this.ctx = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.unit = "HOUSE 17";
    this.message = null; // {text, color, until, y, cap}
    this.subtitle = null;
    this.hint = null;
    this.last = "";
    this.time = 0;
  }
  startRecording(mode) {
    // Die Aufnahme folgt der Tageszeit im Haus und bleibt in der Pause stehen.
    const d = new Date();
    this.epoch = d.setHours(mode === "night" ? 22 : 14);
    this.time = 0;
    this.hint = this.subtitle = this.message = null;
    this.last = "";
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.last = "";
  }

  setMessage(text, color = "#4dff6a", seconds = 1.6, cap = 30) {
    this.message = text ? { text, color, until: this.time + seconds, cap } : null;
  }
  setSubtitle(text, seconds = 4) { this.subtitle = text ? { text, until: this.time + seconds } : null; }
  setHint(text, seconds = 2.5) { this.hint = text ? { text, until: this.time + seconds } : null; }

  update(dt, { visible = true } = {}) {
    this.time += dt;
    if (this.message && this.time > this.message.until) this.message = null;
    if (this.subtitle && this.time > this.subtitle.until) this.subtitle = null;
    if (this.hint && this.time > this.hint.until) this.hint = null;
    const d = new Date(this.epoch + this.time * 1000);
    const date = `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
    const clock = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
    // Nur der Aufnahmestempel kommt durch die Linse. Hilfen bleiben lesbar.
    const subtitle = this.subtitle?.text ?? "";
    const hint = this.hint?.text ?? "";
    if (this.captions.firstElementChild.textContent !== hint) this.captions.firstElementChild.textContent = hint;
    if (this.captions.lastElementChild.textContent !== subtitle) this.captions.lastElementChild.textContent = subtitle;
    const key = [visible, date, clock, this.message?.text, this.unit].join("|");
    if (key === this.last) return;
    this.last = key;
    const c = this.ctx;
    const w = this.width, h = this.height;
    c.setTransform(1920 / w, 0, 0, 1080 / h, 0, 0);
    c.clearRect(0, 0, w, h);
    const cap = Math.min(w / 30, Math.max(11, Math.min(w, h) / 45));
    if (visible) {
      const white = "#edf0eb";
      const y = h * 0.089;
      const stamp = w / cap < 40 ? clock : `${date} ${clock}`;
      drawText(c, `${this.unit} ▶`, w * 0.06, y, cap, white);
      const recW = drawText(c, "REC", w * 0.93, y, cap, white, { align: "right" });
      drawText(c, stamp, w * 0.93 - recW - cap * 1.8, y, cap, white, { align: "right" });
    }
    if (this.message) drawText(c, this.message.text, w / 2, h / 2 - cap / 2, this.message.cap * cap / 24, this.message.color, { align: "center" });
    this.texture.needsUpdate = true;
  }
}
