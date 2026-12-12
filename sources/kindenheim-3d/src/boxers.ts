import * as THREE from 'three';

/** Independent envelopes, from 0 to 1. Local forward is +Z, soles at Y=0. */
export interface BoxerPose {
  jab: number;
  cross: number;
  guard: number;
  hit: number;
  win: number;
  loss: number;
  ready: number;
  wave: number;
}

const V = THREE.Vector3;
const up = new V(0, 1, 0);
const { sin, cos, PI } = Math;
const mix = THREE.MathUtils.lerp;
type Ring = [height: number, width: number, depth: number, forward?: number];
type Point = [number, number, number];
type Bone = THREE.Bone;

// Only the flannel needs a map. The last row is reserved for unpatterned surfaces.
function checkedCotton(): THREE.DataTexture {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const yarn = (x: number) => x % 16;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const col = yarn(x);
      const row = yarn(y);
      let value = (row < 6 ? 0.6 : 1) * (col < 6 ? 0.6 : 1);
      if (row === 11 || col === 11) value *= 1.5;
      const i = (y * size + x) * 4;
      const c = y >= 112 ? 255 : Math.min(255, Math.floor(207 * value));
      pixels.set([c, c, c, 255], i);
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** All pieces are authored in the coordinate system of their joint. A single
 * skinned draw per figure moves the pieces without rebuilding geometry. */
class Tailor {
  private positions: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private joints: number[] = [];
  private indices: number[] = [];
  private seams: number[] = [];
  private bones: Bone[] = [];

  joint(name: string): Bone {
    const b = new THREE.Bone();
    b.name = name;
    this.bones.push(b);
    return b;
  }

  shape(b: Bone, color: number, rows: Ring[], n = 16, center: Point = [0, 0, 0],
    angle = 0, plaid = 0, pitch = 0, arc?: (y: number, u: number) => number): void {
    const joint = this.bones.indexOf(b);
    const tint = new THREE.Color(color);
    const rot = new THREE.Euler(pitch, 0, angle);
    const p = new V();
    for (let j = 0; j < rows.length; j++) {
      const [y, rx, rz, dz = 0] = rows[j];
      const first = this.positions.length / 3;
      if (!arc) this.seams.push(first, first + n);
      for (let i = 0; i <= n; i++) {
        const a = arc ? arc(y, i / n) : i * (2 * PI / n);
        p.set(sin(a) * rx, y, dz + cos(a) * rz).applyEuler(rot);
        this.positions.push(p.x + center[0], p.y + center[1], p.z + center[2]);
        // Gentle occlusion around hems, the brow and under folded seams.
        const shade = 0.73 + 0.27 * Math.min(j, 2) / 2;
        this.colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        this.uv.push(i / n * plaid, plaid ? (y - rows[0][0]) * 1.26 : 0.947);
        this.joints.push(joint, 0, 0, 0);
        if (j && i) {
          const k = first + i;
          this.indices.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
        }
      }
    }
  }

  oval(b: Bone, color: number, center: Point, rx: number, ry: number, rz: number, angle = 0, n = 12, pitch = 0): void {
    const rows: Ring[] = [];
    const count = Math.max(5, Math.floor(n / 2));
    for (let i = 0; i <= count; i++) {
      const a = PI * (i / count - 0.5);
      const w = Math.max(0.001, cos(a));
      rows.push([ry * sin(a), rx * w, rz * w]);
    }
    this.shape(b, color, rows, n, center, angle, 0, pitch);
  }

  finish(plaid: boolean): THREE.SkinnedMesh {
    const g = new THREE.BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    if (plaid) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.joints, 4));
    const weights = new Float32Array(this.joints.length);
    for (let i = 0; i < weights.length; i += 4) weights[i] = 1;
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    g.computeVertexNormals();
    const normals = g.getAttribute('normal');
    const v = new V();
    for (let i = 0; i < this.seams.length; i += 2) {
      const a = this.seams[i], b = this.seams[i + 1];
      v.set(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b), normals.getZ(a) + normals.getZ(b)).normalize();
      normals.setXYZ(a, v.x, v.y, v.z);
      normals.setXYZ(b, v.x, v.y, v.z);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.71, map: plaid ? checkedCotton() : null });
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.add(...this.bones);
    mesh.bind(new THREE.Skeleton(this.bones));
    // Include the raised hands, not just the first idle pose.
    mesh.boundingSphere = new THREE.Sphere(new V(0, 1.1, 0.12), 1.37);
    g.boundingSphere = mesh.boundingSphere.clone();
    mesh.receiveShadow = mesh.castShadow = true;
    return mesh;
  }
}

function makeHead(t: Tailor, head: Bone, farmer: boolean, skin: number, hair: number): void {
  const shade = farmer ? 0x9b5438 : 0xaa6745;
  const shadow = 0x34211c;
  const cream = 0xffe6bc;
  t.shape(head, skin, [
    [-0.136, .026, .035, .043], [-.118, .068, .068, .037], [-.07, .099, .096, .012],
    [-.024, .106, .106, .005], [.022, .105, .104], [.078, .104, .115, -.006],
    [.118, .088, .09], [.144, .012, .012],
  ], 20);
  t.oval(head, hair, [0, .027, -.051], .109, .121, .098, 0, 18);
  for (const s of [-1, 1]) {
    t.oval(head, skin, [.104 * s, -.017, -.009], .022, .043, .027, -.18 * s);
    t.oval(head, shade, [.119 * s, -.016, -.002], .009, .025, .014);
    t.oval(head, hair, [.094 * s, .041, .018], .017, .054, .051, -.21 * s);
    t.oval(head, 0xfff1de, [.041 * s, .004, .098], .022, .0125, .012);
    t.oval(head, farmer ? 0x425449 : 0x374159, [.041 * s, .004, .108], .0105, .012, .006);
    t.oval(head, 0x150f0f, [.041 * s, .004, .112], .006, .0076, .004);
    t.oval(head, 0xfffbef, [.041 * s + .003, .008, .116], .0024, .0024, .0018, 0, 8);
    t.oval(head, hair, [.045 * s, .027, .099], .03, .009, .01, -.065 * s);
    t.oval(head, skin, [.053 * s, -.035, .068], .037, .033, .02);
  }
  t.oval(head, skin, [0, -.017, .11], .019, .042, .023, 0, 12, -.37);
  t.oval(head, farmer ? 0xde9063 : 0xe9a175, [0, -.033, .131], .027, .021, .023);
  if (farmer) {
    t.shape(head, hair, [
      [-.156, .017, .024, .061], [-.144, .059, .069, .044], [-.107, .087, .094, .028],
      [-.072, .102, .096, .019], [-.054, .101, .081, .012], [-.049, .08, .069, .025],
    ], 16);
    for (const s of [-1, 1]) {
      t.oval(head, hair, [.092 * s, -.049, .044], .019, .068, .032, -.15 * s);
      t.oval(head, 0x633822, [.032 * s, -.06, .117], .042, .017, .022, -.36 * s);
      t.oval(head, 0x76452c, [.031 * s, -.053, .127], .032, .007, .01, -.33 * s);
    }
    // Six-panel field cap, contrasting piping and a sewn wheat badge.
    t.shape(head, 0x245d44, [
      [.052, .111, .133, -.013], [.077, .122, .138, -.01], [.124, .112, .123, -.012],
      [.151, .083, .091, -.015], [.165, .043, .047, -.018], [.169, .001, .001, -.018],
    ], 20);
    t.oval(head, 0x204c38, [0, .061, .138], .115, .01, .083, 0, 18, .105);
    t.oval(head, 0x387254, [0, .066, .137], .114, .008, .08, 0, 18, .105);
    t.oval(head, 0x143827, [0, .167, -.017], .017, .01, .016);
    t.oval(head, 0xf3cb80, [0, .102, .121], .025, .026, .007, 0, 14, -.25);
    for (const s of [-1, 1]) t.oval(head, 0x205d45, [.007 * s, .101, .129], .005, .012, .003, -.46 * s);
  } else {
    t.oval(head, hair, [0, .105, -.009], .116, .062, .135, -.12, 16);
    t.oval(head, 0x6a4328, [-.029, .113, .076], .098, .049, .058, .25, 16);
    t.oval(head, 0x825431, [-.003, .135, .095], .089, .025, .042, .34, 16);
    t.oval(head, 0x614028, [.077, .12, .03], .046, .044, .079, .4);
  }
  const lipY = farmer ? -.081 : -.076;
  const lipZ = farmer ? .121 : .107;
  t.oval(head, shadow, [0, lipY, lipZ], .032, .009, .007);
  t.oval(head, cream, [0, lipY + .003, lipZ + .004], .025, .0045, .006);
  for (const s of [-1, 1]) t.oval(head, shadow, [.027 * s, lipY + .004, lipZ - .003], .015, .003, .005, .42 * s, 8);
}

function makeGlove(t: Tailor, b: Bone, s: number, farmer: boolean): void {
  const leather = farmer ? 0xd63027 : 0x155fbd;
  const dark = farmer ? 0x7d1718 : 0x143b74;
  t.shape(b, leather, [
    [-.12, .049, .053], [-.09, .078, .077], [-.06, .091, .09], [-.016, .101, .108],
    [.023, .105, .112], [.063, .097, .103], [.099, .077, .081], [.119, .046, .05],
    [.128, .02, .024], [.13, .001, .001],
  ], 18, [0, .006, 0], 0, 0, PI / 2);
  t.shape(b, dark, [[-.083, .082, .084], [-.079, .086, .087], [-.074, .085, .087]], 18, [0, .006, 0], 0, 0, PI / 2);
  t.oval(b, leather, [-s * .079, -.045, -.016], .042, .052, .071, s * .13);
  t.shape(b, dark, [[-.215, .042, .042], [-.21, .07, .068], [-.13, .075, .075], [-.085, .083, .086], [-.063, .056, .064]], 14, [0, 0, 0], 0, 0, PI / 2);
  t.shape(b, 0xf6ebd7, [[-.18, .073, .072], [-.151, .077, .074], [-.126, .078, .076]], 14, [0, 0, 0], 0, 0, PI / 2);
  t.oval(b, 0xf6ebd7, [.099 * s, .02, .014], .006, .027, .03);
  t.oval(b, dark, [.105 * s, .02, .014], .003, .017, .018);
}

function makeTorso(t: Tailor, body: Bone, farmer: boolean, pants: number, shirt: number, skin: number): void {
  const w = farmer ? .23 : .203;
  const depth = farmer ? .164 : .138;
  const jacket = farmer ? pants : 0x9f542a;
  const seam = farmer ? 0x527597 : 0xc98b4a;
  const buttons = 0xe8b859;
  t.oval(body, skin, [0, .602, .018], .082, .123, .083);
  t.shape(body, shirt, [
    [.045, .15, .108], [.19, w * .92, depth], [.31, w * .95, depth],
    [.462, w, depth * .97], [.527, w, depth * .84], [.562, w * .78, depth * .64],
    [.58, .094, .083, .009], [.583, .026, .027, .012],
  ], 24, [0, 0, 0], 0, farmer ? 2 : 0);
  t.shape(body, jacket, [
    [.005, .167, .125], [.047, .19, .145], [.113, w * .943, depth * 1.035], [.223, w, depth * 1.073],
    [.294, w, depth * 1.055], [.35, w * .975, depth * 1.044], [.36, w * .978, depth * 1.047],
    [.365, w * .945, depth * .974],
  ], 24);
  if (!farmer) {
    t.shape(body, 0x563220, [[.01, .174, .128], [.016, .199, .147], [.058, .2, .15], [.065, .188, .143]]);
    t.oval(body, buttons, [0, .042, .15], .038, .022, .007);
    // Open V of the driver's work vest with narrow ochre edge binding.
    const rows: Ring[] = [
      [.328, .201, .146], [.353, .207, .147], [.46, .218, .143], [.522, .218, .129],
      [.56, .182, .105], [.586, .105, .093], [.59, .079, .062],
    ];
    const collar = (y: number) => Math.max(0, y - .35) * 2.67;
    t.shape(body, jacket, rows, 26, [0, 0, 0], 0, 0, 0,
      (y, u) => collar(y) + u * (2 * PI - 2 * collar(y)));
    for (const s of [-1, 1]) {
      t.shape(body, seam, rows, 2, [0, .001, .001], 0, 0, 0, (y, u) => s * collar(y) + .07 * (u - .5));
    }
  }
  for (const s of [-1, 1]) {
    if (farmer) {
      t.oval(body, pants, [s * .114, .452, .125], .032, .134, .026, -.13 * s, 12, -.31);
      t.oval(body, pants, [s * .122, .55, 0], .032, .04, .123, 0, 12);
      t.oval(body, pants, [s * .114, .444, -.115], .032, .139, .026, -.13 * s, 12, .36);
      t.oval(body, buttons, [s * .103, .365, .171], .014, .014, .01);
      t.oval(body, 0xcd4531, [s * .066, .538, .11], .039, .071, .018, -.62 * s, 10, -.23);
    } else {
      t.shape(body, 0x69391e, [[.182, .204, .15], [.198, .205, .151]], 8, [0, 0, 0], 0, 0, 0,
        (_, u) => .58 * s + .47 * (u - .5));
    }
  }
  if (farmer) {
    t.oval(body, seam, [0, .269, .168], .091, .065, .012);
    t.oval(body, 0x2d4d70, [0, .271, .171], .084, .059, .013);
    t.oval(body, seam, [0, .324, .176], .086, .004, .006);
    t.oval(body, 0xd6ac60, [.055, .301, .183], .019, .012, .004);
  } else {
    for (let i = 0; i < 5; i++) t.oval(body, buttons, [0, .104 + i * .055, .147], .008, .008, .006, 0, 8);
    t.oval(body, 0xe8dcc4, [0, .534, .004], .12, .048, .11);
  }
}

function makeSide(t: Tailor, s: number, farmer: boolean, pants: number, shirt: number, skin: number) {
  const arm = t.joint('Sleeve' + s);
  const forearm = t.joint('Forearm' + s);
  const glove = t.joint('Glove' + s);
  const thigh = t.joint('Thigh' + s);
  const shin = t.joint('Shin' + s);
  const boot = t.joint('Boot' + s);
  const r = farmer ? .093 : .081;
  t.shape(arm, shirt, [
    [-.064, .005, .005], [-.043, .066, .068], [.021, r, r], [.128, r * .98, r * .98],
    [.181, .08, .08], [.186, .069, .069],
  ], 16, [0, 0, 0], 0, farmer ? 1 : 0);
  t.shape(arm, farmer ? 0x992d23 : 0xcebd9c, [[.158, .087, .087], [.165, .089, .089], [.188, .084, .084], [.192, .06, .06]]);
  t.shape(arm, skin, [[.112, .062, .06], [.195, .073, .07], [.25, .07, .066], [.32, .055, .056]]);
  t.oval(forearm, skin, [0, 0, 0], .057, .055, .057);
  t.shape(forearm, skin, [[0, .056, .056], [.055, .067, .066], [.112, .062, .059], [.22, .047, .049], [.29, .039, .04]]);
  makeGlove(t, glove, s, farmer);
  t.shape(thigh, pants, [
    [-.089, .049, .074], [-.049, .104, .11], [.027, .114, .123], [.14, .106, .119],
    [.3, .083, .092], [.372, .089, .091], [.404, .081, .085], [.451, .076, .081],
  ]);
  t.oval(shin, pants, [0, 0, 0], .083, .073, .084);
  t.shape(shin, pants, [
    [0, .082, .084], [.052, .083, .092], [.157, .08, .085], [.28, .068, .075],
    [.31, .073, .078], [.337, .071, .076], [.38, .081, .082], [.386, .042, .05],
  ]);
  t.shape(shin, farmer ? 0x345775 : 0x455665, [
    [.344, .074, .076], [.35, .08, .08], [.37, .082, .085], [.382, .08, .084], [.388, .075, .077],
  ]);
  const leather = farmer ? 0x68422b : 0x362b26;
  t.shape(boot, leather, [[.047, .076, .079], [.1, .076, .086], [.15, .076, .086], [.171, .078, .087], [.184, .07, .083], [.184, .041, .047]]);
  t.shape(boot, 0x272321, [[0, .076, .143, .05], [.009, .086, .157, .052], [.033, .087, .159, .05], [.039, .083, .153, .05]]);
  t.oval(boot, leather, [0, .064, .052], .083, .057, .15, 0, 16, .08);
  t.shape(boot, 0x3e291e, [[.151, .076, .087], [.159, .079, .088], [.166, .078, .088]], 16);
  for (let i = 0; i < 3; i++) t.oval(boot, 0x977559, [0, .104 + i * .013, .108 - i * .012], .052, .005, .014, 0, 8);
  return { s, arm, forearm, glove, thigh, shin, boot };
}

const dir = new V(), bend = new V(), pivot = new V(), delta = new V();
function span(b: Bone, a: THREE.Vector3, e: THREE.Vector3, length: number): void {
  b.position.copy(a);
  delta.subVectors(e, a);
  b.scale.y = delta.length() / length;
  b.quaternion.setFromUnitVectors(up, delta.normalize());
}

/** Two-bone IK with a pole for the knee or elbow. Planted feet and the
 * animated contact points stay fixed while the shoulders turn. */
function reach(upper: Bone, lower: Bone, a: THREE.Vector3, end: THREE.Vector3, pole: THREE.Vector3, u: number, l: number): void {
  dir.subVectors(end, a);
  const distance = Math.max(.001, dir.length());
  dir.multiplyScalar(1 / distance);
  const along = (u * u - l * l + distance * distance) / (2 * distance);
  const height = Math.sqrt(Math.max(0, u * u - along * along));
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  pivot.copy(a).addScaledVector(dir, along).addScaledVector(bend, height);
  span(upper, a, pivot, u);
  span(lower, pivot, end, l);
}

export function createBoxer(role: 'jonny' | 'player'): {
  root: THREE.Group;
  pose: (timeSeconds: number, pose: BoxerPose) => void;
} {
  const farmer = role === 'jonny';
  const skin = farmer ? 0xd99060 : 0xe9a173;
  const pants = farmer ? 0x254466 : 0x374555;
  const shirt = farmer ? 0xdb4938 : 0xede3c8;
  const hair = farmer ? 0x502e20 : 0x4c3021;
  const lead = farmer ? -1 : 1;
  const root = new THREE.Group();
  root.name = farmer ? 'Bauer Jonny' : 'Traktorfahrer';
  const t = new Tailor();
  const hips = t.joint('Hips');
  const body = t.joint('Chest');
  const head = t.joint('Head');
  t.oval(hips, pants, [0, .028, 0], farmer ? .209 : .19, .145, .143, 0, 20);
  makeTorso(t, body, farmer, pants, shirt, skin);
  makeHead(t, head, farmer, skin, hair);
  const sides = [-1, 1].map(s => makeSide(t, s, farmer, pants, shirt, skin));
  root.add(t.finish(farmer));

  const anchor = new V(), target = new V(), pole = new V(), ankle = new V();
  function pose(time: number, p: BoxerPose): void {
    const { guard, hit, jab, cross, win, loss, wave } = p;
    const phase = time * (farmer ? 6.1 : 6.7) + (farmer ? 2 : 0);
    const breath = sin(phase * .37);
    const ready = p.ready * (1 - Math.max(loss, win));
    const action = Math.max(jab, cross);
    const bounce = ready * (.017 * sin(phase * 2) + .008 * cos(phase));
    const sway = ready * .023 * sin(phase);
    const h = (farmer ? .958 : .939) - ready * .068 + bounce + .005 * breath - .034 * loss;
    const z = .012 * breath + sway + .067 * action - .065 * hit;
    const twist = lead * (-.45 * ready - .26 * jab + .99 * cross + .21 * guard);
    hips.position.set(.5 * sway, h, z);
    hips.rotation.y = twist * .46;
    body.position.copy(hips.position);
    body.rotation.set(.02 + .12 * ready + .1 * action - .38 * hit + .125 * guard + .26 * loss - .09 * win,
      twist, -.4 * sway + .04 * lead * (cross - jab), 'YXZ');
    head.position.set(0, .723, .04).applyQuaternion(body.quaternion).add(body.position);
    head.rotation.set(.024 + .09 * ready + .16 * guard + .48 * loss - .15 * win - .43 * hit + .022 * breath,
      twist * .28 + .11 * sin(phase * .49) * (1 - ready), .13 * hit * lead + .06 * wave);

    for (const { s, arm, forearm, glove, thigh, shin, boot } of sides) {
      const front = s === lead;
      const sign = front ? 1 : -1;
      boot.position.set(s * (.148 + .05 * ready), 0, sign * (.034 + .21 * ready));
      boot.rotation.y = s * (.145 + (front ? 0 : .57) * ready);
      anchor.set(s * .098, 0, 0).applyQuaternion(hips.quaternion).add(hips.position);
      ankle.copy(boot.position);
      ankle.y = .123;
      reach(thigh, shin, anchor, ankle, pole.set(s * (.3 + (front ? 0 : .67)), 0, 1), .443, .421);

      const punch = front ? jab : cross;
      const lift = Math.max(win, s < 0 ? wave : 0);
      anchor.set(s * (farmer ? .213 : .19), .504, .01).applyQuaternion(body.quaternion).add(body.position);
      target.set(s * .308, h - .115, z + .196);
      target.x = mix(target.x, s * .169, ready);
      target.y = mix(target.y, h + (front ? .482 : .53) + .014 * cos(phase + s), ready);
      target.z = mix(target.z, (front ? .45 : .317) + z + .018 * sin(phase + s), ready);
      target.x = mix(target.x, s * .095, guard);
      target.y = mix(target.y, h + .66, guard);
      target.z = mix(target.z, z + .365, guard);
      target.x = mix(target.x, s * .051, punch);
      target.y = mix(target.y, 1.409, punch) - .081 * hit;
      target.z = mix(target.z, front ? .958 : .929, punch) - .15 * hit;
      target.x = mix(target.x, s * (.49 + .106 * wave * sin(phase * 1.6)), lift);
      target.y = mix(target.y, h + .935 + .154 * win + .025 * sin(phase), lift);
      target.z = mix(target.z, .195, lift);
      reach(arm, forearm, anchor, target, pole.set(s * .48, -1, -.32), .315, .381);
      glove.position.copy(target);
      glove.quaternion.copy(forearm.quaternion);
      glove.rotateX(-PI / 2);
    }
  }
  pose(0, { jab: 0, cross: 0, guard: 0, hit: 0, win: 0, loss: 0, ready: 0, wave: 0 });
  return { root, pose };
}
