/** Materials of the timing module, derived from the shared palette. */
import * as THREE from 'three';
import type { Materials } from '../../core/materials';
import { canvasTexture, grainTexture, rng } from './util';

export type Mats = ReturnType<typeof createMats>;

export function createMats(shared: Materials) {
  const castGrain = grainTexture(7, 40, 1.4);
  castGrain.repeat.set(7, 7);
  const coarseGrain = grainTexture(23, 24, 1.5);
  coarseGrain.repeat.set(6, 6);
  const fineGrain = grainTexture(41, 64, 1.2);
  fineGrain.repeat.set(14, 14);

  const std = (color: number, roughness: number, metalness: number, bump?: THREE.Texture, bumpScale = 1): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    if (bump) {
      m.bumpMap = bump;
      m.bumpScale = bumpScale;
    }
    return m;
  };

  return {
    // castings
    block: std(0x5d6167, 0.64, 0.7, coarseGrain, 0.7),
    blockPad: std(0x8d9197, 0.34, 0.9),
    head: std(0x9ea3a9, 0.52, 0.78, castGrain, 0.45),
    cast: std(0xa9aeb4, 0.46, 0.82, castGrain, 0.35),
    castDark: std(0x73777d, 0.52, 0.78, castGrain, 0.4),
    machined: shared.machinedAluminium,
    // plastics and rubber
    headCover: std(0x2a2d33, 0.4, 0.08, fineGrain, 0.3),
    cover: std(0x2a2d32, 0.5, 0.06, fineGrain, 0.4),
    coverRib: std(0x3a3f46, 0.44, 0.06),
    intake: std(0x34373c, 0.52, 0.06, fineGrain, 0.4),
    plastic: shared.blackPlastic,
    greyPlastic: shared.greyPlastic,
    whitePlastic: shared.whitePlastic,
    rubber: shared.rubber,
    hose: shared.hose,
    connector: std(0x0f1012, 0.45, 0.05),
    tabPurple: std(0x7d55c7, 0.4, 0.05),
    tabGreen: std(0x2f9e63, 0.4, 0.05),
    tabWhite: std(0xe8e6dc, 0.45, 0),
    orange: std(0xf08a1c, 0.4, 0.05),
    yellow: std(0xf2c522, 0.38, 0.1),
    // metals
    steel: shared.steel,
    darkSteel: shared.darkSteel,
    zinc: shared.zinc,
    chrome: shared.chrome,
    brass: shared.brass,
    copper: shared.copper,
    sinter: std(0x8c939c, 0.4, 0.92),
    sinterDark: std(0x5f656e, 0.46, 0.9),
    polished: std(0xc9ced4, 0.2, 1),
    paintBlack: std(0x1d2025, 0.34, 0.5, fineGrain, 0.15),
    paintGrey: std(0x3a3f47, 0.4, 0.5),
    exhaust: std(0x5b4a3d, 0.72, 0.65, coarseGrain, 0.9),
    heatShield: std(0xb4b8bc, 0.46, 0.9, castGrain, 0.25),
    pipe: std(0x8b867d, 0.48, 0.88),
    /** Zinc-flake coated screws: bright, so that they are found against black plastic. */
    screw: std(0xd2d6da, 0.3, 0.9),
    screwRecess: std(0x15171b, 0.6, 0.4),
    clip: std(0xd9bd62, 0.32, 0.92),
    // single-use fasteners
    boltOld: std(0x756b5f, 0.6, 0.72, fineGrain, 0.5),
    boltNew: std(0xdde2e8, 0.22, 0.96),
    lockPatch: std(0x2f7fe0, 0.4, 0.1),
    // wearing parts, old and new
    pulleyOld: std(0x6f6d68, 0.58, 0.78, fineGrain, 0.45),
    pulleyNew: std(0xd7dce2, 0.18, 1),
    sealOld: std(0x2a2118, 0.7, 0.1),
    sealNew: std(0x1c5fb8, 0.4, 0.05),
    capOld: std(0x4b4338, 0.65, 0.4),
    capNew: std(0xe5b524, 0.35, 0.65),
    pumpOld: std(0x7f7c74, 0.66, 0.62, coarseGrain, 0.6),
    pumpNew: std(0xc7ccd3, 0.38, 0.85, castGrain, 0.3),
    crust: std(0xd9a0b2, 0.85, 0),
    grime: std(0x2e261b, 0.8, 0.15),
    gasketNew: std(0x2f9e63, 0.5, 0.05),
    // special tools
    toolSteel: std(0xc2c7cc, 0.24, 0.97),
    toolBlack: std(0x2a2d33, 0.32, 0.85),
    toolRed: shared.toolRed,
    toolBlue: shared.toolBlue,
    toolYellow: std(0xf0b21a, 0.34, 0.4),
    bridgePaint: std(0xb7362c, 0.34, 0.45),
    markWhite: std(0xf4f4ee, 0.5, 0),
    markYellow: std(0xffd21f, 0.45, 0),
  };
}

/** Belt back of a new belt: white lettering and arrows. */
export function beltPrintNew(): THREE.CanvasTexture {
  const t = canvasTexture(1024, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(236,240,245,0.95)';
    ctx.font = '700 30px Arial, Helvetica, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('EA288 1.6 TDI · 145 Z × 25 · HNBR', 24, h * 0.52);
    ctx.fillStyle = 'rgba(255,205,40,0.95)';
    ctx.fillText('▶▶ LAUFRICHTUNG ▶▶', 640, h * 0.52);
    ctx.fillRect(590, 6, 8, h - 12);
    ctx.fillRect(988, 6, 8, h - 12);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Belt back of a worn belt: transverse cracks, frayed edges, faded remains of the print. */
export function beltPrintWorn(): THREE.CanvasTexture {
  const random = rng(97);
  const t = canvasTexture(1024, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(150,140,122,0.2)';
    ctx.font = '700 28px Arial, Helvetica, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('1.6 TDI · 145 Z', 120, h * 0.5);
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = `rgba(${150 + random() * 40},${135 + random() * 30},110,${0.05 + random() * 0.16})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 14, 1 + random() * 2);
    }
    for (let i = 0; i < 70; i++) {
      let x = random() * w;
      let y = random() < 0.5 ? 0 : h * random() * 0.4;
      const end = Math.min(h, y + h * (0.35 + random() * 0.65));
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.lineWidth = 1.2 + random() * 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      while (y < end) {
        y += 6 + random() * 8;
        x += (random() - 0.5) * 9;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(165,150,128,0.5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
