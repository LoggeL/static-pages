// Prozedurale Effekt-Texturen (Rauch, Einschusslöcher, Blut, Ersatz-Mündungsfeuer).
import * as THREE from "three";

let seed = 11;
const rnd = (a = 0, b = 1) => a + ((seed = (seed * 48271) % 2147483647) / 2147483647) * (b - a);

function canvas(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blob(g, x, y, r, color, alpha) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${color},${alpha})`);
  grad.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grad;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}

export function smokeTexture() {
  return canvas(128, (g) => {
    for (let i = 0; i < 70; i++) {
      const a = rnd(0, 6.28), d = rnd(0, 36);
      blob(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(9, 26), "255,255,255", rnd(0.05, 0.16));
    }
  });
}

export function muzzleTextures() {
  const front = canvas(128, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, 6.28), d = rnd(4, 40);
      blob(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(6, 20), "255,150,50", rnd(0.2, 0.6));
    }
    blob(g, 64, 64, 30, "255,240,200", 1);
  });
  const side = canvas(128, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) {
      const x = rnd(10, 118);
      blob(g, x, 64 + rnd(-1, 1) * (1 - x / 128) * 26, rnd(5, 18) * (1 - x / 180), "255,160,60", rnd(0.2, 0.6));
    }
    blob(g, 28, 64, 24, "255,240,210", 1);
  });
  return [front, side];
}

export function holeTexture(kind) {
  return canvas(128, (g) => {
    const light = kind === "wood" ? "176,140,92" : kind === "metal" ? "190,190,196" : kind === "dirt" ? "70,56,40" : "205,200,190";
    if (kind === "glass") {
      g.strokeStyle = "rgba(235,245,245,0.85)";
      for (let i = 0; i < 13; i++) {
        let a = (i / 13) * 6.28 + rnd(-0.2, 0.2), r = 4;
        g.lineWidth = rnd(0.5, 1.8);
        g.beginPath(); g.moveTo(64, 64);
        while (r < rnd(30, 62)) { r += rnd(6, 14); a += rnd(-0.25, 0.25); g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
        g.stroke();
      }
      blob(g, 64, 64, 12, "240,250,250", 0.9);
      return;
    }
    // ausgebrochener Rand, dunkler Kern
    for (let i = 0; i < 38; i++) {
      const a = rnd(0, 6.28), d = rnd(4, kind === "metal" ? 12 : 24);
      blob(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(4, 12), light, rnd(0.35, 0.85));
    }
    if (kind === "wood") {
      g.strokeStyle = `rgba(${light},0.8)`;
      for (let i = 0; i < 9; i++) {
        g.lineWidth = rnd(1, 3);
        g.beginPath(); g.moveTo(64 + rnd(-8, 8), 64 + rnd(-8, 8)); g.lineTo(64 + rnd(-10, 10), 64 + rnd(-46, 46)); g.stroke();
      }
    }
    for (let i = 0; i < 60; i++) {
      const a = rnd(0, 6.28), d = rnd(16, 54);
      blob(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(0.8, 3), "40,34,28", rnd(0.2, 0.7));
    }
    blob(g, 64, 64, 17, "12,10,9", 1);
    blob(g, 64, 64, 10, "0,0,0", 1);
  });
}

export function bloodTexture() {
  return canvas(256, (g) => {
    const red = "86,6,4";
    for (let i = 0; i < 26; i++) blob(g, 128 + rnd(-30, 30), 128 + rnd(-30, 30), rnd(10, 34), red, rnd(0.5, 0.95));
    for (let i = 0; i < 220; i++) {
      const a = rnd(0, 6.28), d = Math.pow(rnd(), 0.6) * 118;
      blob(g, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d + d * d * 0.001, rnd(1, 7) * (1 - d / 160), red, rnd(0.5, 1));
    }
    for (let i = 0; i < 9; i++) {
      const x = 128 + rnd(-44, 44), y = 128 + rnd(-10, 34), len = rnd(20, 90);
      const grad = g.createLinearGradient(x, y, x, y + len);
      grad.addColorStop(0, `rgba(${red},0.85)`); grad.addColorStop(1, `rgba(${red},0.1)`);
      g.fillStyle = grad; g.fillRect(x, y, rnd(1.5, 4), len);
    }
  });
}
