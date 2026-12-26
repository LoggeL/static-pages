/** The building: painted floor, block walls, roller door, windows, ceiling with light strips. */
import * as THREE from 'three';
import { mesh } from '../../core/geometry';
import { bake, box, canvas2d, canvasTexture, cyl, FONT, noShadow, paint, pipe, random, rbox, sign } from './util';

export const ROOM = { x0: -5.4, x1: 4.1, z0: -5.0, z1: 5.6, h: 3.9 } as const;
export const SIDES = ['left', 'right', 'back', 'front'] as const;
export type Side = (typeof SIDES)[number];
const W = ROOM.x1 - ROOM.x0;
const D = ROOM.z1 - ROOM.z0;
const CX = (ROOM.x0 + ROOM.x1) / 2;
const CZ = (ROOM.z0 + ROOM.z1) / 2;

// ---------------------------------------------------------------------------
// Floor
// ---------------------------------------------------------------------------

function floorTextures(): { map: THREE.Texture; roughness: THREE.Texture } {
  const SIZE = 2048;
  const [colour, c] = canvas2d(SIZE, SIZE);
  const [rough, r] = canvas2d(SIZE / 2, SIZE / 2);
  const rnd = random(7);
  // metres -> canvas pixels
  const px = (x: number): number => ((x - ROOM.x0) / W) * SIZE;
  const pz = (z: number): number => ((z - ROOM.z0) / D) * SIZE;
  const sx = SIZE / W;
  const sz = SIZE / D;

  c.fillStyle = '#706f6c';
  c.fillRect(0, 0, SIZE, SIZE);
  r.fillStyle = 'rgb(96,96,96)';
  r.fillRect(0, 0, SIZE / 2, SIZE / 2);

  // Large soft variation of the epoxy coat, from upscaled noise. (Canvas gradients would be
  // dithered in a regular pattern that shows as fine stripes close up.)
  for (const [cells, strength] of [
    [14, 0.12],
    [52, 0.07],
  ]) {
    const [noise, n] = canvas2d(cells, cells);
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        const light = rnd() > 0.5;
        n.fillStyle = light ? `rgba(158,163,170,${rnd() * strength * 2})` : `rgba(36,38,44,${rnd() * strength * 2})`;
        n.fillRect(x, y, 1, 1);
      }
    }
    const [soft, m] = canvas2d(cells * 6, cells * 6);
    m.imageSmoothingQuality = 'high';
    m.drawImage(noise, 0, 0, soft.width, soft.height);
    c.imageSmoothingQuality = 'high';
    c.drawImage(soft, 0, 0, SIZE, SIZE);
  }
  // Fine aggregate in the epoxy. The eye should go to the fasteners and parts.
  for (let i = 0; i < 26000; i++) {
    const v = Math.floor(62 + rnd() * 100);
    c.fillStyle = `rgba(${v},${v},${v},0.37)`;
    c.fillRect(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 1.2, 1 + rnd() * 1.2);
  }
  for (let i = 0; i < 5000; i++) {
    const v = Math.floor(60 + rnd() * 90);
    r.fillStyle = `rgba(${v},${v},${v},0.55)`;
    r.fillRect(rnd() * SIZE * 0.5, rnd() * SIZE * 0.5, 1 + rnd() * 4, 1 + rnd() * 4);
  }

  const line = (x0: number, z0: number, x1: number, z1: number, width: number, style: string): void => {
    c.strokeStyle = style;
    c.lineWidth = width * sx;
    c.beginPath();
    c.moveTo(px(x0), pz(z0));
    c.lineTo(px(x1), pz(z1));
    c.stroke();
  };
  const frame = (x0: number, z0: number, x1: number, z1: number, width: number, style: string): void => {
    c.strokeStyle = style;
    c.lineWidth = width * sx;
    c.strokeRect(px(x0), pz(z0), (x1 - x0) * sx, (z1 - z0) * sz);
  };

  // work bay: slightly darker coat, yellow border
  c.fillStyle = 'rgba(24,30,40,0.16)';
  c.fillRect(px(-2.45), pz(-3.0), 4.9 * sx, 6.1 * sz);
  frame(-2.45, -3.0, 2.45, 3.1, 0.09, '#d9a514');
  frame(-2.58, -3.13, 2.58, 3.23, 0.025, 'rgba(235,238,240,0.75)');

  // Hatched margins around the base plates, clear of the service cart.
  for (const side of [-1, 1]) {
    c.save();
    c.beginPath();
    const zx0 = side * 1.29 - 0.23;
    c.rect(px(zx0), pz(-0.38), 0.46 * sx, 0.76 * sz);
    c.clip();
    c.fillStyle = '#d9a514';
    c.fillRect(px(zx0), pz(-0.38), 0.46 * sx, 0.76 * sz);
    c.strokeStyle = '#17181a';
    c.lineWidth = 0.07 * sx;
    for (let k = -10; k < 14; k++) {
      c.beginPath();
      c.moveTo(px(zx0) + k * 0.14 * sx, pz(-0.38));
      c.lineTo(px(zx0) + (k - 5) * 0.14 * sx, pz(0.42));
      c.stroke();
    }
    c.restore();
  }

  // painted lettering, readable from the front of the bay
  c.fillStyle = 'rgba(236,239,242,0.82)';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${0.2 * sz}px ${FONT}`;
  c.fillText('ARBEITSPLATZ 1', px(0), pz(2.86));
  c.font = `600 ${0.11 * sz}px ${FONT}`;
  c.fillText('HEBEBÜHNE · MAX. 3,5 t', px(0), pz(-2.74));

  // walkway towards the office door
  line(-4.3, -4.8, -4.3, 5.4, 0.06, 'rgba(236,239,242,0.7)');
  line(-5.2, -4.8, -5.2, 5.4, 0.06, 'rgba(236,239,242,0.7)');

  // yellow / black threshold of the roller door
  for (let i = 0; i < 28; i++) {
    c.fillStyle = i % 2 ? '#17181a' : '#d9a514';
    c.fillRect(px(-1.96 + i * 0.14), pz(-4.9), 0.14 * sx, 0.14 * sz);
  }

  // expansion joints
  for (const x of [-3.3, 3.05]) line(x, ROOM.z0, x, ROOM.z1, 0.014, 'rgba(25,27,30,0.8)');
  for (const z of [-3.55, 3.75]) line(ROOM.x0, z, ROOM.x1, z, 0.014, 'rgba(25,27,30,0.8)');

  // Two inset panels of galvanised drain grating.
  c.fillStyle = '#303137';
  c.fillRect(px(-1.11), pz(3.415), 2.22 * sx, 0.19 * sz);
  for (const x of [-1.1, 0]) {
    const metal = c.createLinearGradient(px(x), pz(3.42), px(x + 0.06), pz(3.6));
    metal.addColorStop(0, '#55595e');
    metal.addColorStop(0.42, '#898e93');
    metal.addColorStop(1, '#66696c');
    c.fillStyle = metal;
    c.fillRect(px(x), pz(3.425), 1.09 * sx, 0.17 * sz);
    for (let i = 0; i < 21; i++) {
      const start = px(x + 0.029 + i * 0.051);
      c.fillStyle = '#adb0b3';
      c.fillRect(start, pz(3.444), 0.024 * sx, 0.136 * sz);
      c.fillStyle = '#1c2025';
      c.fillRect(start, pz(3.444), 0.021 * sx, 0.128 * sz);
    }
  }

  // oil drips and tyre marks from years of work
  const stain = (x: number, z: number, radius: number, alpha: number): void => {
    const g = c.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), radius * sx);
    g.addColorStop(0, `rgba(22,18,12,${alpha})`);
    g.addColorStop(0.6, `rgba(28,24,16,${alpha * 0.6})`);
    g.addColorStop(1, 'rgba(30,26,18,0)');
    c.fillStyle = g;
    c.fillRect(px(x) - radius * sx, pz(z) - radius * sz, radius * 2 * sx, radius * 2 * sz);
    const rg = r.createRadialGradient(px(x) / 2, pz(z) / 2, 0, px(x) / 2, pz(z) / 2, (radius * sx) / 2);
    rg.addColorStop(0, 'rgba(48,48,48,0.5)');
    rg.addColorStop(1, 'rgba(60,60,60,0)');
    r.fillStyle = rg;
    r.fillRect(px(x) / 2 - radius * sx, pz(z) / 2 - radius * sz, radius * 2 * sx, radius * 2 * sz);
  };
  stain(0.12, 1.55, 0.16, 0.24);
  stain(-0.05, 1.15, 0.07, 0.3);
  stain(0.3, 1.0, 0.04, 0.28);
  stain(-0.45, -1.5, 0.09, 0.18);
  for (let i = 0; i < 40; i++) {
    stain(-1 + rnd() * 2.2, 0.2 + rnd() * 2, 0.006 + rnd() * 0.017, 0.1 + rnd() * 0.22);
  }
  // Scrubbed-in wheel tracks have lighter channels between the tread blocks.
  for (const x of [-0.775, 0.775]) {
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 0.041;
      c.strokeStyle = i % 2 ? 'rgba(27,25,26,0.09)' : 'rgba(27,25,26,0.11)';
      c.lineWidth = 0.035 * sx;
      c.beginPath();
      c.moveTo(px(a - 0.05), pz(ROOM.z0));
      c.bezierCurveTo(px(a + 0.12), pz(-2.6), px(a - 0.02), pz(-0.4), px(a), pz(1.32));
      c.stroke();
    }
  }

  // The dynamic contact map covers the lift. Bake the darker perimeter here
  // so the walls and threshold meet the floor on lower quality settings too.
  c.save();
  for (let edge = 0; edge < 4; edge++) {
    const shade = c.createLinearGradient(0, 0, 0, SIZE * 0.058);
    shade.addColorStop(0, 'rgba(10,12,16,0.53)');
    shade.addColorStop(0.25, 'rgba(10,12,16,0.2)');
    shade.addColorStop(1, 'rgba(10,12,16,0)');
    c.fillStyle = shade;
    c.fillRect(0, 0, SIZE, SIZE * 0.058);
    c.translate(SIZE, 0);
    c.rotate(Math.PI / 2);
  }
  c.restore();

  const map = new THREE.CanvasTexture(colour);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const roughness = new THREE.CanvasTexture(rough);
  roughness.anisotropy = 8;
  return { map, roughness };
}

function floor(): THREE.Mesh {
  const { map, roughness } = floorTextures();
  const material = new THREE.MeshStandardMaterial({
    map,
    roughnessMap: roughness,
    roughness: 1,
    metalness: 0.02,
    envMapIntensity: 0.75,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(CX, 0, CZ);
  m.receiveShadow = true;
  m.name = 'workshop.floor';
  return m;
}

// ---------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------

/** Painted block work, 2 m x 2 m per tile, light grey so the material colour can tint it. */
function blockTexture(): THREE.CanvasTexture {
  const rnd = random(23);
  const texture = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#e9e9e9';
    c.fillRect(0, 0, 512, 512);
    const rows = 8;
    const h = 512 / rows;
    const w = 128;
    for (let row = 0; row < rows; row++) {
      const offset = row % 2 ? w / 2 : 0;
      for (let i = -1; i < 5; i++) {
        const v = 224 + Math.floor(rnd() * 26);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(i * w + offset + 2, row * h + 2, w - 4, h - 4);
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.fillRect(i * w + offset + 2, row * h + 2, w - 4, 2);
      }
      c.fillStyle = 'rgba(70,70,70,0.35)';
      c.fillRect(0, row * h, 512, 2);
    }
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(80,80,80,0.12)' : 'rgba(255,255,255,0.18)';
      c.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

const DADO = 1.15;

interface WallSpec {
  length: number;
  /** centre of the wall on the floor and the direction it faces */
  x: number;
  z: number;
  rotation: number;
}

const WALLS: Record<Side, WallSpec> = {
  left: { length: D, x: ROOM.x0, z: CZ, rotation: Math.PI / 2 },
  right: { length: D, x: ROOM.x1, z: CZ, rotation: -Math.PI / 2 },
  back: { length: W, x: CX, z: ROOM.z0, rotation: 0 },
  front: { length: W, x: CX, z: ROOM.z1, rotation: Math.PI },
};

/** A group on a wall: local +X runs along the wall, +Y up, +Z into the room. x = 0 is the wall centre. */
export function wallFrame(name: Side): THREE.Group {
  const spec = WALLS[name];
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.rotation;
  return group;
}

function walls(): Record<Side, THREE.Group> {
  const result = {} as Record<Side, THREE.Group>;
  const texture = blockTexture();
  const surface = (width: number, height: number, color: number): THREE.MeshStandardMaterial => {
    const map = texture.clone();
    map.repeat.set(width / 2, height / 2);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color, map, roughness: 0.82, metalness: 0 });
  };
  const trim = paint(0xb4382c, 0.4, 0.2);
  const pilaster = paint(0x4a505a, 0.55, 0.3);

  for (const name of SIDES) {
    const { length } = WALLS[name];
    const wall = wallFrame(name);
    const lower = new THREE.Mesh(new THREE.PlaneGeometry(length, DADO), surface(length, DADO, 0x4b525c));
    lower.position.y = DADO / 2;
    const upper = new THREE.Mesh(
      new THREE.PlaneGeometry(length, ROOM.h - DADO),
      surface(length, ROOM.h - DADO, 0xb7b9bb),
    );
    upper.position.y = DADO + (ROOM.h - DADO) / 2;
    lower.receiveShadow = upper.receiveShadow = true;
    wall.add(lower, upper);
    const stripe = box([length, 0.05, 0.012], [0, DADO, 0.006], trim);
    wall.add(stripe);
    // steel columns give the walls depth (positions along the wall, clear of doors and windows)
    const spacing = {
      left: [-4.9, -1.9, 1.9, 4.9],
      right: [-4.9, -1.9, 1.9, 4.9],
      back: [-3.9, -1.7, 3.0],
      front: [-4.45, -2.25, 0, 2.25, 4.45],
    }[name];
    for (const x of spacing) {
      wall.add(box([0.16, ROOM.h, 0.11], [x, ROOM.h / 2, 0.055], pilaster));
      wall.add(box([0.22, 0.12, 0.14], [x, 0.06, 0.07], pilaster));
    }
    // cable tray
    wall.add(box([length, 0.045, 0.09], [0, 3.38, 0.06], paint(0x8d939a, 0.4, 0.8)));
    result[name] = wall;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Windows and doors
// ---------------------------------------------------------------------------

function skyMaterial(): THREE.MeshBasicMaterial {
  const texture = canvasTexture(256, 160, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9fc4ee');
    g.addColorStop(0.65, '#e3eefa');
    g.addColorStop(1, '#f7f4ea');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const rnd = random(3);
    c.fillStyle = 'rgba(70,86,104,0.28)';
    for (let i = 0; i < 9; i++) {
      const bw = 18 + rnd() * 44;
      const bh = 14 + rnd() * 36;
      c.fillRect(i * 28 + rnd() * 10 - 8, h - bh, bw, bh);
    }
  });
  const material = new THREE.MeshBasicMaterial({ map: texture });
  material.color.setScalar(1.35);
  return material;
}

function windowUnit(width: number, height: number, sky: THREE.Material, frame: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), sky);
  pane.position.z = 0.012;
  g.add(pane);
  const t = 0.05;
  g.add(box([width + t * 2, t, 0.07], [0, height / 2 + t / 2, 0.035], frame));
  g.add(box([width + t * 2, t, 0.07], [0, -height / 2 - t / 2, 0.035], frame));
  g.add(box([t, height, 0.07], [-width / 2 - t / 2, 0, 0.035], frame));
  g.add(box([t, height, 0.07], [width / 2 + t / 2, 0, 0.035], frame));
  g.add(box([0.028, height, 0.045], [0, 0, 0.022], frame));
  g.add(box([width, 0.028, 0.045], [0, height * 0.18, 0.022], frame));
  g.add(box([width + 0.16, 0.035, 0.12], [0, -height / 2 - t - 0.015, 0.06], frame));
  return g;
}

/** Windows and doors, added to the wall groups. */
function openings(sides: Record<Side, THREE.Group>): void {
  const sky = skyMaterial();
  const frame = paint(0x2d3238, 0.4, 0.6);
  const slat = paint(0x89949e, 0.43, 0.44);
  const steel = paint(0x6f767e, 0.4, 0.85);

  const front = new THREE.Group();
  for (const x of [-3.35, -1.15, 1.15, 3.35]) {
    const w = windowUnit(1.55, 0.9, sky, frame);
    w.position.set(x, 2.55, 0);
    front.add(w);
  }

  const left = new THREE.Group();
  const sideWindow = windowUnit(1.5, 0.95, sky, frame);
  sideWindow.position.set(3.4, 2.4, 0);
  left.add(sideWindow);

  // sectional roller door on the back wall
  const back = new THREE.Group();
  const doorX = 0 - CX;
  const doorW = 3.9;
  const doorH = 2.95;
  const count = 21;
  const slatH = doorH / count;
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(doorW, slatH - 0.008, 0.035), slat, count - 2);
  const m = new THREE.Matrix4();
  let index = 0;
  for (let i = 0; i < count; i++) {
    // two rows are replaced by glazing
    if (i === 13 || i === 14) continue;
    m.makeTranslation(0, slatH * (i + 0.5), 0);
    slats.setMatrixAt(index++, m);
  }
  const door = new THREE.Group();
  door.position.set(doorX, 0, 0.045);
  slats.receiveShadow = true;
  door.add(slats, box([doorW, doorH + 0.08, 0.012], [0, doorH / 2 + 0.04, 0.007], frame));
  door.add(box([doorW, slatH * 2 - 0.008, 0.025], [0, slatH * 14, 0.005], slat));
  for (let i = 0; i < 6; i++) {
    const glass = new THREE.PlaneGeometry(0.52, slatH * 2 - 0.07);
    const uv = glass.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 6);
    const pane = new THREE.Mesh(glass, sky);
    pane.position.set(-1.6 + i * 0.64, slatH * 14, 0.023);
    door.add(pane);
    door.add(box([0.574, slatH * 2 - 0.02, 0.01], [-1.6 + i * 0.64, slatH * 14, 0.017], frame));
  }
  door.add(box([doorW, 0.05, 0.05], [0, 0.025, 0], frame));
  for (const side of [-1, 1]) {
    door.add(box([0.11, doorH + 0.25, 0.13], [side * (doorW / 2 + 0.05), (doorH + 0.25) / 2, 0.02], steel));
    door.add(box([0.044, doorH + 0.07, 0.04], [side * (doorW / 2 - 0.01), (doorH + 0.07) / 2, 0.041], frame));
    for (const y of [0.12, 0.92, 1.72, 2.52]) {
      door.add(cyl(0.013, 0.014, [side * (doorW / 2 + 0.05), y, 0.091], frame, 'z', 6));
    }
    door.add(box([0.034, 0.055, 0.065], [side * 0.124, 0.91, 0.049], frame));
  }
  door.add(rbox([doorW + 0.3, 0.3, 0.24], [0, doorH + 0.2, 0.05], steel, 0.05));
  door.add(cyl(0.016, 0.27, [0, 0.91, 0.079], frame, 'x', 12));
  back.add(door);

  const gate = sign(0.9, 0.2, (c, w, h) => {
    c.fillStyle = '#1f5fbf';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.font = `700 ${h * 0.44}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TOR 1 · FREIHALTEN', w / 2, h / 2, w * 0.92);
  });
  gate.position.set(doorX, 3.62, 0.02);
  back.add(gate);

  // office door with a small window on the left wall
  const unit = new THREE.Group();
  unit.position.set(-3.35, 0, 0);
  unit.add(box([1.06, 2.16, 0.06], [0, 1.08, 0.03], frame));
  unit.add(rbox([0.94, 2.08, 0.045], [0, 1.045, 0.05], paint(0x36597f, 0.45, 0.3), 0.008));
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x1d2a38, roughness: 0.1, metalness: 0.4, emissive: 0x2a3440 }),
  );
  glass.position.set(0, 1.55, 0.074);
  unit.add(glass);
  unit.add(cyl(0.032, 0.008, [0.396, 1.02, 0.075], steel, 'z', 16));
  unit.add(cyl(0.013, 0.048, [0.396, 1.02, 0.102], steel, 'z', 12));
  unit.add(cyl(0.012, 0.14, [0.34, 1.02, 0.126], steel, 'x', 12));
  const label = sign(0.4, 0.1, (c, w, h) => {
    c.fillStyle = '#eef0f2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#20242b';
    c.font = `700 ${h * 0.55}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('BÜRO', w / 2, h / 2);
  });
  label.position.set(0, 2.0, 0.075);
  unit.add(label);
  left.add(unit);

  sides.front.add(front);
  sides.left.add(left);
  sides.back.add(back);
}

// ---------------------------------------------------------------------------
// Ceiling
// ---------------------------------------------------------------------------

function ceiling(): THREE.Group {
  const root = new THREE.Group();
  const roof = paint(0x2b2f36, 0.9, 0.2);
  const beam = paint(0x4b515b, 0.5, 0.6);
  const housing = paint(0xc9cdd3, 0.45, 0.4);
  const glow = new THREE.MeshBasicMaterial({ color: 0xffffff });
  glow.color.setRGB(3.4, 3.55, 3.8);

  const lid = mesh(new THREE.PlaneGeometry(W, D), roof);
  lid.rotation.x = Math.PI / 2;
  lid.position.set(CX, ROOM.h, CZ);
  root.add(lid);

  for (const z of [-3.9, -1.45, 1.45, 3.9]) {
    root.add(box([W, 0.02, 0.14], [CX, ROOM.h - 0.02, z], beam));
    root.add(box([W, 0.17, 0.018], [CX, ROOM.h - 0.11, z], beam));
    root.add(box([W, 0.02, 0.14], [CX, ROOM.h - 0.2, z], beam));
  }

  for (const x of [-4.3, -2.35, 2.35]) {
    for (const z of [-2.9, 0, 2.9]) {
      root.add(rbox([0.3, 0.07, 2.1], [x, 3.55, z], housing, 0.02));
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 2.02), glow);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(x, 3.513, z);
      root.add(lamp);
      for (const dz of [-0.8, 0.8]) root.add(cyl(0.004, ROOM.h - 3.58, [x, (ROOM.h + 3.58) / 2, z + dz], beam, 'y', 6));
    }
  }

  // ventilation duct and compressed air line
  const duct = paint(0xa9b0b8, 0.35, 0.85);
  root.add(cyl(0.19, D, [ROOM.x1 - 0.45, 3.46, CZ], duct, 'z', 24));
  for (let z = ROOM.z0 + 1; z < ROOM.z1 - 0.5; z += 1.25) {
    root.add(cyl(0.198, 0.04, [ROOM.x1 - 0.45, 3.46, z], beam, 'z', 24));
    root.add(cyl(0.007, 0.25, [ROOM.x1 - 0.45, ROOM.h - 0.125, z], beam, 'y', 6));
  }
  root.add(
    pipe(
      [
        [ROOM.x1 - 0.06, 3.3, ROOM.z0 + 0.1],
        [ROOM.x1 - 0.06, 3.3, ROOM.z1 - 0.15],
      ],
      0.022,
      paint(0x2e6fc4, 0.35, 0.5),
      2,
    ),
  );
  return noShadow(root);
}

export interface Room {
  floor: THREE.Mesh;
  ceiling: THREE.Group;
  sides: Record<Side, THREE.Group>;
}

export function buildRoom(): Room {
  const frames = walls();
  openings(frames);
  const sides = {} as Record<Side, THREE.Group>;
  // bake relative to a neutral parent so the wall's own placement ends up in the geometry
  for (const name of SIDES) sides[name] = bake(new THREE.Group().add(noShadow(frames[name])), `workshop.wall.${name}`);
  return { floor: floor(), ceiling: bake(ceiling(), 'workshop.ceiling'), sides };
}
