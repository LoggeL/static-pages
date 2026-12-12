import * as THREE from 'three';

type Random = () => number;
type Point = [number, number, number];

// A single sRGB atlas for the enamel sign, sawn oak, bundled straw and a white
// corner for vertex-coloured hardware/flowers. No extra asset requests.
function yardAtlas(random: Random): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 1024, 1024);
  c.fillStyle = '#a77a57';
  c.fillRect(0, 270, 760, 754);
  c.save();
  c.beginPath();
  c.rect(0, 270, 760, 754);
  c.clip();
  for (let i = 0; i < 1800; i++) {
    const x = random() * 765;
    const y = 110 + random() * 920;
    c.lineWidth = i < 85 ? 2 + random() * 18 : .5 + random() * 1.8;
    c.strokeStyle = i % 3 === 0 ? '#3d201038' : '#f6d5aa2b';
    c.beginPath();
    for (let n = 0; n < 9; n++) c.lineTo(x + Math.sin(.47 * n + x * .02) * 2 + random(), y + n * 25);
    c.stroke();
  }
  for (let i = 0; i < 30; i++) {
    const x = random() * 760, y = 280 + 730 * random();
    for (let j = 0; j < 5; j++) {
      c.beginPath();
      c.ellipse(x, y, 3 + j * 2, 6 + j * 5, .04, 0, Math.PI * 2);
      c.strokeStyle = '#4025124f';
      c.stroke();
      if (!j) { c.fillStyle = '#44291a9c'; c.fill(); }
    }
  }
  c.restore();

  c.fillStyle = '#c39141';
  c.fillRect(770, 270, 254, 476);
  for (const colour of ['#80542980', '#ffed9b92', '#b58342cc', '#ecbd64cc']) {
    c.strokeStyle = colour;
    c.lineWidth = 1.3;
    c.beginPath();
    for (let i = 0; i < 1300; i++) {
      const x = 777 + 240 * random(), y = 272 + 464 * random();
      c.moveTo(x, y);
      c.lineTo(x + random() * 14 - 7, y + random() * 32);
    }
    c.stroke();
  }

  c.fillStyle = '#133e37';
  c.fillRect(0, 0, 1024, 256);
  const gold = '#e6b664';
  c.strokeStyle = gold;
  c.lineWidth = 6;
  c.strokeRect(12, 12, 1000, 232);
  c.lineWidth = 2;
  c.strokeRect(22, 22, 980, 212);
  c.textAlign = 'center';
  c.font = '900 126px Georgia, serif';
  c.fillStyle = '#030f0d';
  c.fillText('HOFBOXEN', 515, 149, 734);
  c.fillStyle = '#fff1cb';
  c.fillText('HOFBOXEN', 512, 143, 734);
  c.font = '800 43px Arial, sans-serif';
  c.fillStyle = gold;
  c.fillText('K I N D E N H E I M', 512, 206);
  for (const side of [-1, 1]) {
    c.save();
    c.translate(512 + side * 403, 208);
    c.scale(side, 1);
    c.fillRect(-180, -22, 80, 3);
    c.rotate(.15);
    c.fillRect(0, -135, 4, 135);
    for (let n = 0; n < 5; n++) {
      for (const sign of [-1, 1]) {
        c.beginPath();
        c.ellipse(2 + sign * 13, -38 - n * 21, 7.5, 19, sign * .76, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.beginPath();
    c.ellipse(2, -142, 8, 18, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  c.fillStyle = '#34241744';
  for (let i = 0; i < 2200; i++) c.fillRect(random() * 1024, random() * 255, random() * 5, random() * 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The double gate stands behind the mat, local +Z faces the street. */
export function createBoxingYard(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'SparringYard';
  let seed = 401;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const texture = yardAtlas(rand);
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colours: number[] = [], indices: number[] = [];
  const tint = new THREE.Color();
  // Batch in yard coordinates. Grain runs along local Y, even on the braces.
  function add(g: THREE.BufferGeometry, at: Point, colour: number, surface: 'wood' | 'straw' | 'plain' | 'sign' = 'plain') {
    const offset = positions.length / 3;
    const { position, normal, uv } = g.attributes;
    const u0 = rand() * 610 + 6;
    tint.setHex(colour);
    if (surface === 'wood') tint.multiplyScalar(.78 + rand() * .30);
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i) + at[1];
      positions.push(position.getX(i) + at[0], y, position.getZ(i) + at[2]);
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      const shade = .5 + .5 * THREE.MathUtils.smoothstep(y, -.08, .36);
      colours.push(tint.r * shade, tint.g * shade, tint.b * shade);
      const u = uv.getX(i), v = uv.getY(i);
      if (surface === 'wood') uvs.push((u0 + 130 * u) / 1024, .015 + .70 * v);
      else if (surface === 'straw') uvs.push(.77 + .22 * u, .30 + .41 * v);
      else if (surface === 'sign') uvs.push(.005 + .99 * u, .754 + .242 * v);
      else uvs.push(.88, .11);
    }
    const index = g.index;
    for (let i = 0; i < (index?.count ?? position.count); i++) indices.push(offset + (index ? index.getX(i) : i));
  }
  function box(at: Point, dims: Point, colour: number, rotation = 0, surface: 'wood' | 'straw' | 'plain' = 'plain') {
    add(new THREE.BoxGeometry(...dims).rotateZ(rotation), at, colour, surface);
  }
  function post(at: Point, w: number, h: number, d: number, rotation = 0, colour = 0xdec7af) {
    box(at, [w, h, d], colour, rotation, 'wood');
  }
  function band(at: Point, r: number, h: number, colour: number, bottom = r) {
    add(new THREE.CylinderGeometry(r, bottom, h, r < .01 ? 4 : r < .04 ? 8 : 24), at, colour);
  }
  const iron = 0x373733;
  const lamps: Point[] = [];
  const rivet = new THREE.SphereGeometry(.014, 6, 4);
  box([0, 1.11, -1.285], [3.73, 2.71, .055], 0x31221c);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      post([side * (.089 + j * .163), 1.13, -1.215 + rand() * .009], .157, 2.63, .082, 0, 0xe7d9ca);
    }
    post([side * 1.83, 1.19, -1.20], .168, 2.78, .203, 0, 0xc3b2a1);
    post([side * .06, 1.12, -1.147], .102, 2.59, .055);
    // Mirrored braces run from the bottom hinge to the top of each leaf.
    post([side * .932, 1.015, -1.145], .129, 2.186, .055, side * .757);
    for (const y of [.205, 1.825]) {
      post([side * .934, y, -1.141], .155, 1.638, .066, Math.PI / 2);
      box([side * 1.528, y, -1.101], [.558, .062, .026], iron);
      band([side * 1.762, y, -1.083], .026, .126, 0x484742);
      for (const x of [1.32, 1.47, 1.645]) {
        add(rivet, [side * x, y, -1.085], 0x887663);
      }
    }
    box([side * .07, .998, -1.114], [.086, .179, .028], iron);
    add(new THREE.TorusGeometry(.051, .009, 6, 14), [side * .07, .964, -1.075], 0x907650);
    band([side * .07, 1.02, -1.082], .017, .05, iron);

    // Festoon in two short arcs, leaving the lettering clear of wires.
    const wire = Array.from({ length: 19 }, (_, j) => {
      const t = j / 18;
      return new THREE.Vector3(side * (.882 + 1.04 * t), 2.52 - t * (1 - t) * 1.47, -1.028);
    });
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 18, .007, 5), [0, 0, 0], iron);
    for (const j of [2, 6, 10, 14, 17]) {
      const p = wire[j];
      band([p.x, p.y - .031, p.z], .023, .06, 0x342f22);
      lamps.push([p.x, p.y - .093, p.z]);
    }
  }
  post([0, 2.516, -1.198], .136, 3.856, .238, Math.PI / 2);
  post([0, 2.613, -1.204], .07, 3.985, .302, Math.PI / 2, 0x94897a);
  box([0, 2.256, -1.095], [1.90, .487, .082], 0x33261a);
  add(new THREE.PlaneGeometry(1.87, .462), [0, 2.256, -1.052], 0xffffff, 'sign');
  for (const x of [-.87, .87]) for (const y of [2.099, 2.412]) {
    add(rivet, [x, y, -1.048], 0xd5a057);
  }

  // Twine-bound straw bales at the left of the training area.
  const straw = new THREE.PlaneGeometry(.004, .072);
  for (const [x, y, z] of [[-2.083, .143, -.44], [-2.174, .571, -.535]]) {
    box([x, y, z], [.858, .429, .58], 0xfff6d9, 0, 'straw');
    for (const dx of [-.236, .236]) box([x + dx, y, z], [.018, .438, .586], 0x8c6332);
    for (let j = 0; j < 65; j++) {
      add(straw.rotateZ(rand() - .5), [x + (rand() - .5) * .84, y + rand() * .438 - .2, z + .292], j % 2 ? 0xf3cb79 : 0xb88239);
    }
  }

  // Small wine cask. Staves bow out at the centre between the iron hoops.
  const barrelX = 2.068, barrelZ = -.446;
  const profile = [[-.125,.291],[.14,.341],[.38,.359],[.636,.342],[.86,.294]];
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI / 10;
    const stave = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), 2, a, .31);
    add(stave, [barrelX, 0, barrelZ], 0xffe6cb, 'wood');
  }
  band([barrelX, .417, barrelZ], .282, .867, 0x765135);
  for (const [y, r] of [[.035,.339],[.22,.362],[.577,.357],[.79,.321]]) {
    band([barrelX, y, barrelZ], r, .044, 0x464846);
  }
  band([barrelX, .852, barrelZ], .298, .016, 0xb9895a);

  // Terracotta and geraniums, also seen along the village's main street.
  const blossom = new THREE.IcosahedronGeometry(.026);
  function flowers(x: number, y: number, z: number) {
    band([x, y + .107, z], .146, .22, 0xbf5f39, .103);
    band([x, y + .202, z], .16, .052, 0xcf7853);
    band([x, y + .23, z], .138, .008, 0x392215);
    for (let i = 0; i < 62; i++) {
      const a = i * 2.4, radius = .237 * Math.sqrt(rand());
      const leaf = new THREE.IcosahedronGeometry(.066, 0).scale(1, .41, 1.26).rotateX(rand() - .45).rotateY(a);
      const at: Point = [x + radius * Math.sin(a), y + .396 - .6 * radius + .035 * rand(), z + radius * Math.cos(a)];
      add(leaf, at, [0x53752e, 0x678639, 0x385428, 0x597330][i % 4]);
      if (i % 5 === 0) {
        const cy = at[1] + .076;
        band([at[0], cy - .056, at[2]], .004, .11, 0x375124);
        for (let j = 0; j < 7; j++) {
          const t = j * 2.4;
          add(blossom, [at[0] + Math.sin(t) * .034, cy + rand() * .035, at[2] + Math.cos(t) * .033],
            [0xc42828, 0xf3382a, 0xff6042][j % 3]);
        }
      }
    }
  }
  flowers(barrelX, .86, barrelZ);
  flowers(-1.938, .785, -.515);
  const solids = new THREE.BufferGeometry();
  solids.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  solids.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  solids.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  solids.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  solids.setIndex(indices);
  const mesh = new THREE.Mesh(solids, new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, roughness: .82 }));
  mesh.receiveShadow = mesh.castShadow = true;
  group.add(mesh);
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(.042, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffcf78, emissive: 0xffb747, emissiveIntensity: 3.2 }),
    lamps.length
  );
  for (let i = 0; i < lamps.length; i++) bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...lamps[i]));
  group.add(bulbs);
  return group;
}
