import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const HALF_PI = PI / 2;
const axleXs = [-2.56, 2.12];

// Painted LEDs retain legible strokes under mipmapping, even far down the road.
// The route is separated from the destination by three blank columns.
function destination() {
  const signs = {
    W: [17, 17, 17, 21, 21, 21, 10],
    1: [4, 12, 4, 4, 4, 4, 14],
    E: [31, 16, 16, 30, 16, 16, 31],
    R: [30, 17, 17, 30, 20, 18, 17],
    K: [17, 18, 20, 24, 20, 18, 17],
    S: [15, 16, 16, 14, 1, 1, 30],
    B: [30, 17, 17, 30, 17, 17, 30],
    U: [17, 17, 17, 17, 17, 17, 14],
  };
  const zoom = 8, w = 65 * zoom, h = 9 * zoom;
  const pixels = new Uint8Array(w * h * 4);
  let offset = 2;
  for (const letter of 'W1 WERKSBUS') {
    if (letter === ' ') { offset += 2; continue; }
    signs[letter].forEach((bits, row) => {
      for (let col = 0; col < 5; col++) {
        if (!(bits & (16 >> col))) continue;
        for (let y = -2; y < 10; y++) for (let x = -2; x < 10; x++) {
          const i = 4 * (((7 - row) * zoom + y) * w + (offset + col) * zoom + x);
          const r = Math.hypot(x - 3.5, y - 3.5);
          const a = r < 3.75 ? 1 : Math.max(0, 0.56 - 0.19 * (r - 3.75));
          pixels[i] = Math.max(pixels[i], a * 255);
          pixels[i + 1] = Math.max(pixels[i + 1], a * (offset < 14 ? 233 : 178));
          pixels[i + 2] = Math.max(pixels[i + 2], a * (offset < 14 ? 153 : 62));
          pixels[i + 3] = 255;
        }
      }
    });
    offset += 6;
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.75, 1.5, 1.12), toneMapped: false });
}

// Curved corners, a raked windscreen and actual cutouts above the tyres.
// The perimeter runs from the nose around the driver's side (+Z).
function bodyBelt(low, high, arches = false, offset = 0) {
  const front = 4.355 + offset, rear = -4.389 - offset, side = 1.202 + offset, radius = 0.232;
  const pos = [], norms = [], uv = [];
  const contour = [];
  const arch = (x, sign, y) => contour.push([x, sign * side, 0, sign, y]);
  for (let i = 0; i < 4; i++) {
    const cx = i === 0 || i === 3 ? front - radius : rear + radius;
    const cz = i < 2 ? side - radius : radius - side;
    for (let j = 0; j <= 7; j++) {
      const t = (i + j / 7) * HALF_PI, c = Math.cos(t), s = Math.sin(t);
      contour.push([cx + radius * c, cz + radius * s, c, s, 0]);
    }
    if (arches && !(i % 2)) {
      const sign = i ? -1 : 1;
      for (const ax of (i ? axleXs : [...axleXs].reverse())) {
        arch(ax + sign * .515, sign, 0);
        for (let j = 0; j <= 32; j++) {
          const a = PI * j / 32;
          arch(ax + sign * .515 * Math.cos(a), sign, .46 + .515 * Math.sin(a));
        }
        arch(ax - sign * .515, sign, 0);
      }
    }
  }
  function vertex([x, z, nx, nz, cut], top) {
    const y = top ? high : Math.max(low, Math.min(cut, high));
    const rake = Math.max(0, y - 1.08) * .056;
    pos.push(x - rake * Math.max(0, x - 4.0) / .355, y, z);
    norms.push(nx, nx > 0 && high > 1.08 ? nx * .056 : 0, nz);
    uv.push(x, y);
  }
  contour.forEach((v, i) => {
    const u = contour[(i + 1) % contour.length];
    if (v[4] >= high && u[4] >= high) return;
    vertex(v, false); vertex(v, true); vertex(u, true);
    vertex(v, false); vertex(u, true); vertex(u, false);
  });
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  result.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return result;
}

function headlampHalos() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = Math.hypot((i + .5) / n - .5, (j + .5) / n - .5) * 2;
    const alpha = Math.max(0, Math.exp(-4.5 * r) - .011) * 210;
    data.set([255, 241, 202, alpha], 4 * (j * n + i));
  }
  const map = new THREE.DataTexture(data, n, n);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
}

// A narrow wash from the ceiling tubes, visible through the upper glazing.
function cabinWash() {
  const data = new Uint8Array(64 * 4);
  for (let i = 0; i < 64; i++) {
    const t = i / 63;
    data.set([255, 163, 63, 135 * t ** 3], 4 * i);
  }
  const map = new THREE.DataTexture(data, 1, 64);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
}

/** 8.80 × 2.45 × 3.08 m. Nose +X, platform -Z, road at y=0. */
export function makeBus() {
  const bus = new THREE.Group();
  bus.name = 'W1 · Werksbus';
  const batches = new Map();
  const V = THREE.Vector3;
  const paint = (color, roughness = .5, metalness = .08, emission = .06) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: emission });
  const lit = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const ivory = paint(0xffefd7, .31, .12, .17);
  const teal = paint(0x087d7b, .34, .18, .24);
  const yellow = paint(0xffbd25, .35, .14, .45);
  const iron = paint(0x192832, .43, .22);
  const rubber = paint(0x10161b, .85, .01);
  const chrome = paint(0xc0d0cc, .29, .5, .15);
  const darkSteel = paint(0x4f6168, .37, .4);
  const coolGlass = new THREE.MeshPhongMaterial({
    color: 0x206478, specular: 0x91e8ff, shininess: 40, emissive: 0x0b2530,
    transparent: true, opacity: .31, depthWrite: false, side: THREE.DoubleSide,
  });
  coolGlass.forceSinglePass = true;
  const ceiling = paint(0xfbc379, .65, .05, .8);
  const linen = paint(0xde9552, .75, .02, .44);
  const fabric = paint(0x2d5156, .82, 0, .35);
  const light = lit(0xffe6af), white = lit(0xfffbe6), red = lit(0xff4131), amber = lit(0xffad27);
  const board = destination(), flare = headlampHalos(), wash = cabinWash();

  function add(mat, geo, x = 0, y = 0, z = 0, rot = null) {
    if (geo.index) geo = geo.toNonIndexed();
    if (rot) geo.applyQuaternion(rot.isQuaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)));
    geo.translate(x, y, z);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(geo);
  }
  function box(mat, x, y, z, w, h, d, radius = 0, rot = null) {
    const geo = radius ? new RoundedBoxGeometry(w, h, d, radius > .09 ? 3 : 1, radius) : new THREE.BoxGeometry(w, h, d);
    add(mat, geo, x, y, z, rot);
  }
  function disk(mat, x, y, z, r, depth, rot = [HALF_PI, 0, 0], n = 24) {
    add(mat, new THREE.CylinderGeometry(r, r, depth, n), x, y, z, rot);
  }
  function oval(mat, x, y, z, rx, ry, rz) {
    add(mat, new THREE.SphereGeometry(1, 12, 8).scale(rx, ry, rz), x, y, z);
  }
  function rod(mat, p, q, r, n = 6) {
    const a = new V(...p), b = new V(...q), dir = b.clone().sub(a);
    const mid = a.add(b).multiplyScalar(.5);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), n);
    add(mat, g, mid.x, mid.y, mid.z, new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir.normalize()));
  }
  function sign(x, y, z, width, angle) {
    add(board, new THREE.PlaneGeometry(width, width * 9 / 65), x, y, z, [0, angle, 0]);
  }

  // Floor, sill and colour-blocked outer skin.
  box(iron, 0, .46, 0, 8.60, .46, 1.76, .09);
  box(iron, 0, .84, 0, 8.48, .15, 2.315, .07);
  box(fabric, 0, .945, 0, 8.46, .06, 2.28);
  for (const [m, a, b] of [
    [iron, .25, .33], [teal, .33, .714], [yellow, .714, .765], [ivory, .765, 1.13],
  ]) add(m, bodyBelt(a, b, true));
  add(iron, bodyBelt(1.13, 1.205));
  add(coolGlass, bodyBelt(1.205, 2.585, false, -.014));
  add(iron, bodyBelt(2.585, 2.733));
  add(yellow, bodyBelt(2.733, 2.762));
  box(ivory, -.065, 2.837, 0, 8.645, .221, 2.45, .107);
  box(ceiling, -.045, 2.674, 0, 8.36, .141, 2.295, .065);

  // Roof air-conditioning pack with fan shrouds, louvers and service hatch.
  box(ivory, -.83, 2.977, 0, 3.52, .16, 1.53, .082);
  for (const x of [-1.97, -.98]) {
    disk(darkSteel, x, 3.066, 0, .419, .016, null, 36);
    disk(iron, x, 3.075, 0, .385, .009, null, 36);
    for (let j = -5; j <= 5; j++) {
      const z = j * .068;
      box(darkSteel, x, 3.078, z, 2 * Math.sqrt(.386 ** 2 - z ** 2), .004, .022);
    }
  }
  for (let j = 0; j < 11; j++) box(darkSteel, -.29 + j * .084, 3.079, 0, .036, .002, .97);
  box(darkSteel, 2.026, 2.955, 0, .99, .057, 1.21, .026);
  box(ivory, 2.026, 2.98, 0, .895, .047, 1.105, .02);

  // Wheel wells, sidewalls, two-tone hubcaps and the ring of six lug nuts.
  for (const x of axleXs) {
    disk(iron, x, .46, 0, .112, 2.1, [HALF_PI, 0, 0], 12);
    for (const d of [-1, 1]) {
      disk(rubber, x, .46, d * 1.047, .46, .25, [HALF_PI, 0, 0], 40);
      add(rubber, new THREE.TorusGeometry(.416, .044, 8, 40), x, .46, d * 1.154);
      add(iron, new THREE.TorusGeometry(.316, .015, 6, 32), x, .46, d * 1.18);
      disk(chrome, x, .46, d * 1.18, .278, .042, [HALF_PI, 0, 0], 32);
      disk(darkSteel, x, .46, d * 1.204, .231, .012);
      disk(chrome, x, .46, d * 1.211, .117, .026);
      for (let j = 0; j < 6; j++) {
        const a = j * PI / 3;
        disk(chrome, x + Math.sin(a) * .164, .46 + Math.cos(a) * .164, d * 1.214, .021, .016, [HALF_PI, 0, 0], 6);
      }
      add(iron, new THREE.TorusGeometry(.514, .021, 6, 32, PI), x, .46, d * 1.198);
      for (const edge of [-1, 1]) box(iron, x + .514 * edge, .365, d * 1.196, .042, .21, .046);
      box(rubber, x - .54, .222, d * 1.036, .036, .235, .26);
    }
  }

  // Side glazing: real transparent panes between the posts. Warm interior detail
  // is seen through the glazing and does not rely on any extra scene lights.
  for (const d of [-1, 1]) {
    const posts = d < 0 ? [-4.18,-3.22,-1.69,-.27,1.21,2.77,4.14] : [-4.18,-3.22,-1.69,-.22,1.25,2.77,4.14];
    for (const x of posts) box(iron, x, 1.91, d * 1.172, .078, 1.46, .077);
    box(iron, -.015, 2.334, d * 1.192, 8.22, .038, .035);
    box(iron, 3.454, 2.472, d * 1.201, 1.404, .294, .035, .012);
    sign(3.454, 2.475, d * 1.221, 1.225, d > 0 ? 0 : PI);
    box(light, -.08, 2.562, d * .756, 7.965, .056, .089, .018);
    for (let i = 1; i < posts.length - 1; i++) {
      const x = (posts[i] + posts[i - 1]) / 2, width = posts[i] - posts[i - 1] - .12;
      box(light, x, 2.53, d * 1.103, width - .075, .046, .044, .014);
      add(wash, new THREE.PlaneGeometry(width, .77), x, 2.157, d * 1.143, [0, d > 0 ? 0 : PI, 0]);
    }
    box(linen, -.075, 1.163, d * 1.121, 8.17, .082, .105);
    rod(yellow, [-3.93,2.31,d*.568], [3.632,2.31,d*.568], .022);
    for (const x of [-3.13,-1.766,-.199,1.297,2.701]) {
      rod(yellow, [x,.981,d*.568], [x,2.602,d*.568], .022);
      rod(chrome, [x,2.31,d*.566], [x,2.31,d*1.164], .016);
    }
    for (const x of [-3.95,-1.76,1.41,2.69,4.03]) box(amber, x, .491, d * 1.208, .126, .052, .017, .008);
    box(iron, -3.649, .966, d * 1.206, .806, .22, .016);
    for (let j = 0; j < 4; j++) box(darkSteel, -3.65, .896 + j * .046, d * 1.217, .753, .013, .011);
    for (let j = 0; j < 3; j++) {
      const x = .344 + j * .194;
      box(teal, x, .956, d * 1.207, .119, .257, .014, 0, [0,0,-.389]);
    }
  }
  for (const x of [-.98, 3.454]) {
    const hw = x < 0 ? .678 : .642;
    for (const side of [-1, 1]) {
      const cx = x + side * hw * .5;
      box(iron, cx, .774, -1.205, hw, .849, .029);
      box(fabric, cx, .801, -1.22, hw - .133, .661, .008);
      box(yellow, cx, .402, -1.222, hw - .072, .043, .005);
      box(yellow, cx, 1.084, -1.221, hw - .111, .028, .007);
      rod(yellow, [cx - side * .213, 1.196, -1.112], [cx - side * .213, 2.032, -1.112], .016);
    }
    for (const dx of [-hw, 0, hw]) box(iron, x + dx, 1.394, -1.196, .071, 2.055, .058);
    disk(yellow, x - hw + .017, 1.249, -1.222, .042, .005, [HALF_PI,0,0], 12);
  }

  // Upholstered seats, driver's desk and a small seated silhouette.
  function seat(x, z) {
    box(fabric, x, 1.117, z, .405, .35, .255);
    box(fabric, x, 1.268, z, .445, .13, .455, .047);
    box(fabric, x - .199, 1.515, z, .116, .555, .445, .048, [0,0,.088]);
    box(linen, x - .224, 1.792, z, .119, .078, .424, .032);
  }
  for (const d of [-1, 1]) {
    for (const x of [-3.776,-3.028,-2.262,-1.452,-.682,.106,.914,1.713,2.514]) {
      if (d < 0 && x > -1.7 && x < -.2) continue;
      seat(x, d * .846);
    }
  }
  seat(3.412, .645);
  box(iron, 3.99, 1.248, .558, .534, .301, 1.077, .081);
  rod(iron, [3.97,1.257,.678], [3.743,1.492,.678], .045);
  add(iron, new THREE.TorusGeometry(.19, .021, 5, 18), 3.743, 1.492, .678, [0, HALF_PI, -.7, 'ZYX']);
  box(iron, 3.477, 1.573, .651, .259, .526, .425, .119);
  box(teal, 3.509, 1.792, .65, .211, .071, .264, .033);
  oval(linen, 3.519, 1.937, .65, .122, .151, .121);
  oval(iron, 3.456, 1.984, .65, .095, .103, .124);
  oval(teal, 3.506, 2.039, .65, .139, .069, .134);
  oval(iron, 3.592, 2.015, .65, .117, .011, .129);
  oval(linen, 3.645, 1.921, .65, .017, .014, .014);
  for (const s of [-1, 1]) {
    oval(linen, 3.508, 1.914, .65 + s * .119, .021, .034, .013);
    oval(iron, 3.628, 1.944, .65 + s * .05, .009, .014, .01);
    rod(iron, [3.632,1.88,.65], [3.628,1.885,.65+s*.024], .003);
    oval(linen, 3.785, 1.58, .678 + s * .166, .046, .04, .044);
  }
  for (const z of [.478, .816]) {
    rod(iron, [3.52,1.728,z], [3.608,1.501,z], .058);
    rod(iron, [3.606,1.50,z], [3.77,1.586,z], .047);
  }

  // Broad front visor, wipers, wing mirrors, and the rear lamp clusters.
  box(iron, 4.227, 2.537, 0, .152, .392, 2.166, .068);
  sign(4.313, 2.56, 0, 2.02, HALF_PI);
  box(iron, -4.353, 2.48, 0, .071, .318, 2.063);
  sign(-4.394, 2.477, 0, 1.74, -HALF_PI);
  box(iron, -4.37, 1.173, 0, .058, .125, 1.942);
  box(iron, 4.308, 1.122, 0, .103, .188, 2.105, .043);
  for (const s of [-1, 1]) {
    const z = s * .862;
    rod(iron, [4.354,1.17,s*.22], [4.344,1.379,s*.691], .016);
    rod(iron, [4.35,1.283,s*.278], [4.334,1.467,s*.924], .02);
    rod(iron, [4.207,2.56,s*.956], [4.331,2.482,s*1.18], .029);
    rod(iron, [4.331,2.482,s*1.18], [4.33,2.256,s*1.18], .025);
    box(iron, 4.324, 2.092, s * 1.15, .137, .409, .15, .061);
    box(chrome, 4.251, 2.09, s * 1.15, .014, .349, .108, .006);
    box(amber, 4.393, 2.074, s * 1.153, .007, .057, .101);
    box(amber, 4.265, 2.83, s * .895, .024, .053, .13);
    box(red, -4.385, 2.822, s * .889, .029, .063, .121);

    box(iron, 4.339, .661, z, .082, .246, .522, .038);
    box(chrome, 4.38, .665, z, .021, .172, .388, .01);
    box(white, 4.392, .665, z, .016, .132, .353, .008);
    box(light, 4.381, .826, s * .817, .018, .035, .517);
    box(amber, 4.382, .651, s * 1.082, .018, .092, .053);
    add(flare, new THREE.PlaneGeometry(.716, .716), 4.4, .665, z, [0, HALF_PI, 0]);
    box(iron, -4.358, .718, s * .913, .064, .594, .211, .025);
    box(red, -4.394, .627, s * .913, .012, .35, .115);
    box(amber, -4.394, .849, s * .913, .012, .068, .115);
  }
  for (let j = 0; j < 4; j++) box(iron, 4.367, .551 + j * .055, 0, .031, .031, 1.08);
  for (let j = -1; j <= 1; j++) box(teal, 4.361, .911, j * .091, .009, .152, .055, 0, [-.389,0,0]);
  box(iron, 4.35, .321, 0, .1, .128, 1.93, .052);
  box(ivory, 4.39, .419, 0, .019, .125, .498);
  box(ivory, -4.389, .554, 0, .021, .118, .492);

  // Batch by material so that the complete vehicle needs fewer than 20 draws.
  for (const [mat, geometries] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries, false), mat);
    mesh.castShadow = !mat.isMeshBasicMaterial && !mat.transparent;
    mesh.receiveShadow = !mat.isMeshBasicMaterial;
    mesh.name = mat === board ? 'W1' : mat === flare ? 'Lichtschein' : 'Werksbus';
    mesh.renderOrder = mat === flare ? 2 : mat === wash ? -1 : 0;
    bus.add(mesh);
    for (const piece of geometries) piece.dispose();
  }
  return bus;
}
