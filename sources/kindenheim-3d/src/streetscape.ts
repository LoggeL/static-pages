import * as THREE from 'three';

// Selected rows on Hauptstraße, measured in the village GLBs. Origin at the
// midpoint of a Pfalz_Window_Glass lower edge. +Z points into the street.
// Only use windows with matching sloped sill faces. The offsets skip doors
// and odd-sized openings. No geometry search needed during loading.
// Palette, x/y/z, yaw, sill depth, glass width, next windows along the wall.
const rows: [number, number, number, number, number, number, number, number[]][] = [
  [1, -369.976, 72.700, 85.380, -2.71183, 0.225, 0.958, [-2.262, -6.783, -9.045]],
  [0, -245.295, 67.160, 24.798, -2.88160, 0.225, 1.094, [-2.289, -4.578]],
  [2, -174.142, 62.723, 6.679, -2.86540, 0.225, 1.085, [-2.369, -4.738, -7.107]],
  [1, -142.182, 62.235, -12.438, 0.34816, 0.225, 1.009, [-4.657]],
  [0, -126.476, 60.816, -10.109, -2.77841, 0.225, 1.069, [-4.150, -6.225, -8.300]],
  [0, -70.177, 60.152, -40.594, 0.34591, 0.225, 0.997, [-2.887, -5.773]],
  [2, -55.673, 59.336, -49.149, 0.34936, 0.225, 1.038, [-2.255, -9.019]],
  [0, -54.064, 58.784, -37.874, -2.79022, 0.225, 1.076, [-2.703, -8.108, -10.811]],
  [1, 16.962, 59.141, -70.174, 0.30705, 0.225, 0.956, [-2.420, -4.841]],
  [0, 34.257, 55.810, -66.101, -2.91466, 0.225, 0.942, [-1.901, -3.802, -5.702]],
  [2, 105.178, 56.749, -86.570, -2.74676, 0.225, 1.028, [-2.578, -5.155]],
  [0, 146.137, 53.951, -109.704, -2.58194, 0.160, 1.158, [-3.368]],
  [1, 157.935, 52.922, -116.899, -2.67857, 0.225, 1.036, [-2.644, -7.933, -10.577]],
  [2, 194.165, 53.333, -143.568, 0.40173, 0.225, 0.971, [-2.085, -4.170]],
  [0, 282.842, 48.591, -162.919, -2.86675, 0.226, 0.980, [-2.534, -5.068]],
];

const palettes = [
  { pot: 0xb25837, blooms: [0xec1d31, 0xfd3a32, 0xbe1034] },
  { pot: 0x5e493d, blooms: [0xcb1646, 0xe44575, 0xffedda] },
  { pot: 0x92462c, blooms: [0xfff9ea, 0xffeddd, 0xe52439] },
];

// One shared geometry per planting. Metres, with the back edge of the sill
// at z=0. The sloped stone surface drops by 12 mm towards the street.
function planter(style: number): THREE.BufferGeometry {
  const { pot, blooms } = palettes[style];
  let seed = 391 + style;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const positions: number[] = [], colors: number[] = [], faces: number[] = [];
  const color = new THREE.Color();
  function point(x: number, y: number, z: number, hex: number, shade = 1): number {
    positions.push(x, y, z);
    color.setHex(hex).multiplyScalar(shade);
    colors.push(color.r, color.g, color.b);
    return positions.length / 3 - 1;
  }
  // Tapered clay trough, recessed foot, shadow below the rolled rim, soil.
  function ring(halfWidth: number, halfDepth: number, y: number, shade: number, hex = pot) {
    const start = positions.length / 3;
    for (const [i, j] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      const z = .127 + j * halfDepth;
      point(i * halfWidth, y - .012 * z / .225, z, hex, shade);
    }
    if (!start) return;
    for (let i = 0; i < 4; i++) {
      const a = start + i, b = start + (i + 1) % 4;
      faces.push(a - 4, b - 4, b, a - 4, b, a);
    }
  }
  ring(.386, .079, -.003, .26);
  ring(.386, .079, .013, .5);
  ring(.412, .095, .127, .87);
  ring(.412, .095, .132, .42);
  ring(.423, .103, .134, .72);
  ring(.423, .103, .156, 1.12);
  ring(.408, .090, .156, 1.17);
  ring(.408, .090, .148, .36, 0x442d1c);
  const end = positions.length / 3;
  faces.push(end - 4, end - 3, end - 2, end - 4, end - 2, end - 1);

  // Cupped leaves with a lit edge. Flowers are made of overlapping florets.
  function rosette(x: number, y: number, z: number, radius: number, tilt: number, hex: number, leaf: boolean) {
    const angle = rand() * Math.PI * 2;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const center = point(x, y, z, hex, leaf ? .48 : .76);
    const count = leaf ? 10 : 6;
    for (let i = 0; i < count; i++) {
      const a = angle + i * Math.PI * 2 / count;
      const r = radius * (.88 + .23 * rand()) * (leaf && i % 2 ? .77 : 1);
      const v = Math.sin(a) * r, h = (.14 + .3 * rand()) * r;
      point(x + Math.cos(a) * r, y + c * h - s * v, Math.max(.009, z + s * h + c * v), hex, .72 + rand() * .58);
      faces.push(center, center + 1 + (i + 1) % count, center + 1 + i);
    }
  }
  const greens = [0x345621, 0x44672b, 0x5f832e, 0x789037, 0x36592d];
  function leaf(x: number, y: number, z: number, radius: number, tilt: number) {
    rosette(x, y, z, radius, tilt, greens[Math.floor(rand() * greens.length)], true);
  }
  // Thin stems embedded in the foliage connect the raised flower heads.
  function stem(x: number, y: number, z: number, x2: number, y2: number, z2: number) {
    const a = point(x - .003, y, z, 0x294425);
    const b = point(x + .003, y, z, 0x294425);
    const c = point(x2 + .002, y2, z2, 0x52632b);
    const d = point(x2 - .002, y2, z2, 0x52632b);
    faces.push(a, b, c, a, c, d);
  }
  function bloom(x: number, y: number, z: number, hex: number) {
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 10) * .043;
      rosette(x + Math.sin(a) * r, y + .022 - r * .8, z + Math.cos(a) * r,
        .018 + rand() * .011, .15 + rand() * 1.5, hex, false);
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .158 + rand() * .025;
    const y = .245 + rand() * .066;
    for (let j = 0; j < 24; j++) {
      const a = j * 2.4, r = Math.sqrt(rand()) * .1;
      leaf(x + Math.sin(a) * r, y - r * .98 + rand() * .027, .155 + Math.cos(a) * r,
        .043 + rand() * .037, .18 + rand() * 1.53);
    }
    stem(x, .13, .14, x, y + .074, .134);
    stem(x, .19, .14, x - .046, y + .032, .225);
    bloom(x, y + .052, .134, blooms[i % 3]);
    bloom(x - .046, y + .01, .225, blooms[(i + 1) % 3]);
    if (i % 2) continue;
    // Overhanging shoots stay outside the stone lip.
    const drop = 6 + Math.floor(rand() * 7);
    for (let j = 0; j < drop; j++) {
      leaf(x + .032 * Math.sin(j * 2), .202 - j * .023, .26 + .036 * Math.sin(j * Math.PI / drop),
        .06 - .025 * j / drop, .9 + rand() * .9);
    }
    stem(x, .197, .16, x, .2, .261);
    stem(x, .2, .261, x + .028, .255 - drop * .02, .309);
    bloom(x + .028, .255 - drop * .02, .309, blooms[i % 3]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

export function addStreetscape(buildings: THREE.Group): void {
  const plants = palettes.map((_, i) => planter(i));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide });
  const matrix = new THREE.Matrix4();

  for (const [style, x, y, z, yaw, depth, width, offsets] of rows) {
    const lod = new THREE.LOD();
    lod.name = 'Hauptstrasse_Geraniums';
    lod.position.set(x, y, z);
    lod.rotation.y = yaw;
    const row = new THREE.InstancedMesh(plants[style], material, offsets.length + 1);
    row.castShadow = row.receiveShadow = true;
    [0, ...offsets].forEach((dx, i) => {
      matrix.makeScale(width, 1 + .09 * Math.sin(x + i * 3.8), depth / .225);
      matrix.setPosition(dx, 0, 0);
      row.setMatrixAt(i, matrix);
      row.setColorAt(i, new THREE.Color().setScalar(.92 + .15 * Math.cos(x + i)));
    });
    lod.addLevel(row, 0);
    lod.addLevel(new THREE.Group(), 54, .08);
    buildings.add(lod);
  }
}
