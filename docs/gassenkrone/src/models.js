'use strict';
// Gelenke bleiben einzeln beweglich. Die Flächen eines Gelenks teilen sich einen Draw Call.
const Miniatures = (() => {
  const T = THREE;
  const pi = Math.PI,
    sin = Math.sin,
    cos = Math.cos,
    V = (...p) => new T.Vector3(...p);
  const iron = 0x9caec0,
    steel = 0x485870,
    bronze = 0xd38438,
    gold = 0xf6bd55,
    brown = 0x64371f,
    wood = 0x9c5b2e,
    ebony = 0x1d1418,
    bone = 0xffe6ad,
    shade = 0x292430,
    white = 0xf6f1db,
    stone = 0x62707d;
  const patterns = [
    [0x1767b8, 0x71dfff, 0x113a72],
    [0xd2381e, 0xff9638, 0x811c1b],
  ];
  const joint = (parent, x = 0, y = 0, z = 0, name = '') => {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.name = name;
    parent?.add(g);
    return g;
  };
  const mat = new T.MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0x171312 });
  function geom(p, geo, c, x, y, z, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    if (geo.index) geo = geo.toNonIndexed();
    geo.deleteAttribute('uv');
    geo.scale(w, h, d);
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);
    const a = geo.attributes.position,
      arr = new Float32Array(a.count * 3),
      color = new T.Color(c);
    for (let i = 0; i < a.count; i++) {
      const f = 0.925 + 0.075 * sin(a.getY(i) * 3);
      arr[i * 3] = color.r * f;
      arr[i * 3 + 1] = color.g * f;
      arr[i * 3 + 2] = color.b * f;
    }
    geo.setAttribute('color', new T.BufferAttribute(arr, 3));
    (p.parts ??= []).push(geo);
  }
  function fuse(container) {
    container.traverse((obj) => {
      if (!obj.parts) return;
      const geo = T.mergeGeometries(obj.parts);
      obj.add(new T.Mesh(geo, mat));
      delete obj.parts;
    });
    return container;
  }
  function oval(p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    geom(p, new T.SphereGeometry(1, 12, 8), c, x, y, z, w, h, d, rx, ry, rz);
  }
  function tuft(p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    geom(p, new T.DodecahedronGeometry(1), c, x, y, z, w, h, d, rx, ry, rz);
  }
  function slab(p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, rr = 0) {
    const g = rr ? new T.RoundedBoxGeometry(w, h, d, 1, rr) : new T.BoxGeometry(w, h, d);
    geom(p, g, c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  function tube(p, c, x, y, z, rt, rb, h, rz = 0, rx = 0, sy = 1, segments = 12) {
    geom(p, new T.CylinderGeometry(rt, rb, h, segments), c, x, y, z, 1, 1, sy, rx, 0, rz);
  }
  function stick(p, c, a, b, r1, r2 = r1, n = 9) {
    const start = V(...a),
      end = V(...b),
      dir = end.clone().sub(start),
      mid = start.clone().lerp(end, 0.5);
    const g = new T.CylinderGeometry(r2, r1, dir.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()));
    geom(p, g, c, mid.x, mid.y, mid.z);
  }
  function chain(p, c, path, r) {
    for (let j = 1; j < path.length; j++)
      stick(p, c, path[j - 1], path[j], Array.isArray(r) ? r[j - 1] : r, Array.isArray(r) ? r[j] : r);
  }
  function medallion(p, c, x, y, z, r, depth = 0.03) {
    tube(p, c, x, y, z, r, r, depth, 0, pi / 2, 1, 14);
  }
  function diamond(p, c, x, y, z, r) {
    slab(p, c, x, y, z, r, r, 0.027, 0, 0, pi / 4);
  }
  function crest(p, teal, light, trim) {
    for (let j = 0; j < 16; j++) {
      const a = -0.75 + j * 0.153,
        tint = j % 3 === 0 ? 0x99deff : teal;
      stick(
        p,
        j % 3 ? teal : light,
        [0, 0.517 * cos(a) + 0.11, -0.5 * sin(a)],
        [0, 0.785 * cos(a) + 0.131, -0.747 * sin(a)],
        0.064,
        0.108,
      );
    }
    chain(
      p,
      trim,
      [
        [0, 0.44, 0.402],
        [0, 0.575, 0.228],
        [0, 0.635, -0.097],
        [0, 0.47, -0.39],
        [0, 0.173, -0.513],
      ],
      0.064,
    );
  }
  function fur(p, c, x, y, z, w, h, d) {
    tuft(p, c, x, y, z, w, h, d);
    for (let j = 0; j < 7; j++) {
      const a = j * 0.92;
      tuft(
        p,
        j % 2 ? c : 0x9f6335,
        x + w * 0.69 * cos(a),
        y - 0.07,
        z + d * 0.68 * sin(a),
        0.11,
        h * 1.1,
        0.105,
        -0.2,
        0,
        0.4 * cos(a),
      );
    }
  }
  function warrior(era, type, team) {
    const heavy = type === 2,
      scout = type === 1,
      prehistoric = era === 0;
    const [color, bright, dark] = patterns[team];
    const trim = [bone, gold, 0xf5c15d, gold][era],
      plate = [0x9e5e37, bronze, 0x899cb0, 0x95b0c9][era];
    const skin = heavy ? 0xc77749 : scout ? 0xf0af7b : 0xde8853;
    const hair = scout ? 0x9f3f1e : heavy ? 0x472722 : 0x492821;
    const model = joint(null),
      base = joint(model, 0, 0.96, 0, 'root'),
      body = joint(base, 0, 0, 0, 'torso');
    const W = heavy ? 1.13 : scout ? 0.87 : 1;
    for (let side of [-1, 1]) {
      const leg = joint(base, side * 0.217 * W, 0, 0, 'leg' + side);
      const shank = joint(leg, 0, -0.415, 0, 'shin' + side);
      tube(leg, prehistoric ? skin : 0x494356, 0, -0.23, 0, 0.19, 0.139, 0.46);
      oval(leg, prehistoric ? skin : steel, 0, -0.415, 0, 0.145, 0.16, 0.149);
      tube(shank, heavy && era >= 1 ? plate : brown, 0, -0.215, 0, 0.15, 0.123, 0.36);
      tube(shank, era >= 1 && heavy ? trim : wood, 0, -0.086, 0, 0.169, 0.17, 0.082);
      tube(shank, era >= 1 ? dark : 0xce9355, 0, -0.315, 0, 0.145, 0.154, 0.055);
      slab(shank, 0x3e231e, 0, -0.427, 0.057, 0.313, 0.231, 0.467, 0, 0, 0, 0.074);
      slab(shank, 0x211920, 0, -0.503, 0.07, 0.332, 0.087, 0.467, 0, 0, 0, 0.027);
      if (era && heavy) oval(shank, iron, 0, -0.372, 0.19, 0.167, 0.114, 0.156);
    }
    // Gürtel, Mantel, gegliederter Brustpanzer.
    const skirt = prehistoric ? 0x955525 : color;
    tube(body, skirt, 0, 0.08, 0, 0.34 * W, 0.443 * W, 0.361, 0, 0, 0.77);
    tube(body, dark, 0, -0.079, 0, 0.444 * W, 0.447 * W, 0.07, 0, 0, 0.77);
    for (let i = 0; i < 12; i++) {
      const a = (i * pi) / 6;
      if (heavy || prehistoric)
        slab(
          body,
          i % 2 ? 0x613720 : 0x8c4c27,
          sin(a) * 0.393 * W,
          0.003,
          cos(a) * 0.306,
          0.159,
          0.265,
          0.064,
          -0.15 * cos(a),
          a,
          0.18 * sin(a),
          0.018,
        );
    }
    slab(body, color, 0, -0.005, 0.362, 0.28, 0.361, 0.048, -0.19);
    diamond(body, trim, 0, -0.007, 0.39, 0.093);
    tube(
      body,
      prehistoric ? 0xaf6a36 : scout ? 0x71391e : plate,
      0,
      0.583,
      0,
      0.485 * W,
      0.333 * W,
      0.785,
      0,
      0,
      0.72,
    );
    oval(body, prehistoric ? 0xac6233 : scout ? dark : plate, 0, 0.764, 0, 0.485 * W, 0.27, 0.347);
    slab(body, color, 0, 0.536, 0.302, 0.35 * 0.99, 0.626, 0.063, 0.103, 0, 0, 0.025);
    for (const side of [-1, 1]) {
      slab(body, dark, side * 0.16, 0.536, 0.338, 0.028, 0.585, 0.035, 0.103);
      stick(body, brown, [side * 0.34 * W, 0.916, 0.176], [side * 0.155, 0.34, 0.29], 0.053);
      medallion(body, trim, side * 0.299 * W, 0.817, 0.274, 0.069, 0.056);
    }
    tube(body, 0x3e2218, 0, 0.237, 0, 0.39 * W, 0.391 * W, 0.146, 0, 0, 0.82);
    slab(body, trim, 0, 0.235, 0.339, 0.251, 0.178, 0.057, 0, 0, 0, 0.028);
    slab(body, brown, 0, 0.235, 0.374, 0.148, 0.081, 0.027);
    diamond(body, trim, 0, 0.625, 0.368, 0.171);
    diamond(body, dark, 0, 0.625, 0.394, 0.092);
    oval(body, skin, 0, 1, 0, 0.23, 0.276, 0.227);
    tube(body, color, 0, 0.982, 0, 0.336, 0.442, 0.167, 0, 0, 0.86);
    tube(body, bright, 0, 0.92, 0, 0.419, 0.443, 0.035, 0, 0, 0.86);
    // Mantel und Halskette.
    if (heavy || scout || era > 0) {
      const cape = joint(body, 0, 0.94, -0.249, 'cape');
      slab(cape, dark, 0, -0.49, -0.19, 0.833 * W, 1.052, 0.09, 0.32, 0, 0, 0.063);
      for (let j = -2; j < 3; j++)
        oval(
          cape,
          j % 2 ? dark : color,
          j * 0.151 * W,
          -0.51,
          -0.24,
          0.146,
          0.572,
          0.063,
          0.295,
          0,
          0.05 * j,
        );
    }
    const head = joint(body, 0, 1.451, 0.029, 'head');
    if (era === 3) {
      for (const side of [-1, 1]) {
        slab(
          body,
          scout ? color : plate,
          side * 0.319,
          0.542,
          0.284,
          0.221,
          0.555,
          0.102,
          0,
          side * 0.456,
          -side * 0.17,
          0.037,
        );
        for (let j = 0; j < 3; j++) medallion(body, trim, side * 0.243, 0.406 + j * 0.104, 0.36, 0.027);
      }
      if (scout) {
        tuft(head, bright, 0.327, 0.522, -0.147, 0.086, 0.363, 0.069, -0.705, 0, -0.33);

        diamond(head, trim, 0, 0.432, 0.482, 0.13);
      }
    }
    if (prehistoric) {
      for (let j = -3; j <= 3; j++)
        tube(
          body,
          bone,
          j * 0.087,
          0.763 + j * j * 0.014,
          0.405 - j * j * 0.012,
          0.043,
          0.005,
          0.14 + 0.05 * cos(j),
          -0.14 * j,
        );
    }
    // Ausdruck, Haare und Gesichtsbemalung.
    slab(head, skin, 0, 0.016, 0.018, 0.812, 0.804, 0.763, 0, 0, 0, 0.22);
    for (let side of [-1, 1]) {
      oval(head, skin, side * 0.39, -0.017, 0.017, 0.082, 0.135, 0.098);
      oval(head, white, side * 0.167, 0.024, 0.386, 0.109, 0.088, 0.034);
      oval(head, 0x322624, side * 0.164, 0.023, 0.412, 0.051, 0.081, 0.028);
      oval(head, 0xfffcde, side * 0.164 - 0.017, 0.059, 0.438, 0.013, 0.018, 0.009);
      slab(
        head,
        ebony,
        side * 0.168,
        0.122,
        0.407,
        0.275,
        0.073,
        0.054,
        0,
        0,
        side * (scout ? 0.15 : 0.255),
        0.022,
      );
      if (prehistoric || scout) {
        for (let i = 0; i < 2; i++)
          slab(
            head,
            color,
            side * (0.21 + 0.052 * i),
            -0.086,
            0.398 - 0.008 * i,
            0.035,
            0.12,
            0.02,
            0,
            side * 0.13,
            -0.32 * side,
          );
      }
    }
    tuft(head, 0xd58455, 0, -0.051, 0.419, 0.079, 0.102, 0.087);
    slab(head, 0x672e1d, 0, -0.197, 0.401, 0.186, 0.035, 0.028, 0, 0, -0.05, 0.011);
    if (!scout) {
      oval(head, hair, 0, -0.276, 0.152, 0.396, 0.242, 0.307);
      for (let j = -3; j <= 3; j++) {
        tuft(
          head,
          j % 2 ? hair : 0x613322,
          j * 0.093,
          -0.342 + j * j * 0.011,
          0.337 - j * j * 0.015,
          0.106,
          0.183,
          0.118,
          0.12,
          0,
          j * 0.06,
        );
      }
      for (let side of [-1, 1]) {
        tuft(head, hair, 0.34 * side, -0.125, 0.265, 0.092, 0.213, 0.122);
        oval(head, hair, 0.114 * side, -0.135, 0.425, 0.161, 0.071, 0.066, 0, 0, -side * 0.22);
      }
      slab(head, 0x2a1817, 0, -0.221, 0.462, 0.137, 0.025, 0.02);
    }
    oval(head, hair, 0, 0.16, -0.062, 0.45, 0.391, 0.439);
    if (prehistoric && heavy) {
      // Bärenfell mit Ohren, Schnauze und zwei Eckzähnen.
      tuft(head, 0x673521, 0, 0.357, -0.01, 0.619, 0.438, 0.564);
      for (let side of [-1, 1]) {
        oval(head, 0x58301d, side * 0.402, 0.624, 0.012, 0.148, 0.148, 0.109);
        oval(head, 0xa35d33, side * 0.409, 0.636, 0.089, 0.092, 0.093, 0.05);
        tuft(head, 0x733c1e, side * 0.429, 0.126, -0.035, 0.162, 0.391, 0.374);
        oval(head, ebony, side * 0.196, 0.433, 0.445, 0.069, 0.061, 0.045);
        oval(head, gold, side * 0.189, 0.446, 0.483, 0.015, 0.021, 0.014);
        tube(head, bone, side * 0.317, 0.176, 0.411, 0.059, 0, 0.211);
      }
      oval(head, 0xb97844, 0, 0.317, 0.454, 0.19, 0.133, 0.146);
      oval(head, ebony, 0, 0.371, 0.567, 0.098, 0.054, 0.06);
    } else if (prehistoric || (scout && era === 1)) {
      for (let j = 0; j < 12; j++) {
        const a = (j * pi) / 6;
        tuft(
          head,
          j % 3 ? hair : scout ? 0xc3692b : 0x6a3620,
          sin(a) * 0.312,
          0.349 + 0.054 * cos(j * 4),
          cos(a) * 0.29,
          0.168,
          0.222,
          0.17,
          0.19,
          a,
          -0.31,
        );
      }
      tube(head, color, 0, 0.223, 0.02, 0.462, 0.463, 0.112, 0, 0, 0.989);
      tube(head, bright, 0, 0.26, 0.02, 0.465, 0.465, 0.029);
      medallion(head, trim, 0, 0.222, 0.495, 0.061);
      if (!scout) {
        tuft(head, hair, -0.05, 0.582, -0.207, 0.184, 0.198, 0.22);
        for (let j = -1; j < 2; j++)
          tuft(
            head,
            j === 0 ? bright : color,
            0.28 + j * 0.064,
            0.573,
            -0.093,
            0.082,
            0.264,
            0.063,
            -0.44 - 0.32 * j,
            0,
            -0.45,
          );
      } else {
        oval(head, 0x9c4019, 0, 0.465, -0.434, 0.21, 0.205, 0.226);
        for (let j = 0; j < 6; j++)
          tuft(
            head,
            hair,
            0.048 * sin(j * 3),
            0.4 - j * 0.134,
            -0.572 - 0.013 * j,
            0.165 - 0.01 * j,
            0.15,
            0.138,
          );
        tube(head, trim, 0, -0.203, -0.64, 0.117, 0.086, 0.093);
      }
    } else if (scout) {
      oval(head, dark, 0, 0.172, -0.15, 0.539, 0.508, 0.524);
      oval(head, color, 0, 0.349, -0.043, 0.529, 0.233, 0.535);
      for (const side of [-1, 1]) {
        tuft(head, color, 0.399 * side, -0.021, 0.001, 0.137, 0.408, 0.449, 0.047, 0, 0.116 * side);
        stick(head, trim, [0.328 * side, 0.174, 0.389], [0, 0.301, 0.453], 0.027);
      }
      diamond(head, trim, 0, 0.309, 0.475, 0.102);
    } else {
      const helmet = era === 1 ? bronze : era === 2 ? steel : iron;
      oval(head, helmet, 0, 0.208, 0, 0.487, 0.397, 0.482);
      tube(head, era === 2 ? iron : trim, 0, 0.195, 0, 0.498, 0.498, 0.091);
      tube(head, shade, 0, 0.141, 0, 0.489, 0.493, 0.029);
      if (era === 1 || (era === 3 && heavy)) crest(head, color, bright, trim);
      else {
        oval(head, trim, 0, 0.26, 0, 0.047, 0.373, 0.508);
        if (era === 3) {
          tube(head, iron, 0, 0.553, 0, 0.06, 0.237, 0.251);
          oval(head, trim, 0, 0.703, 0, 0.061, 0.061, 0.061);
        }
        if (era === 2)
          for (let side of [-1, 1])
            chain(
              head,
              bone,
              [
                [side * 0.339, 0.345, 0],
                [side * 0.558, 0.392, 0.034],
                [side * 0.641, 0.526, 0.035],
                [side * 0.657, 0.701, 0.065],
              ],
              [0.129, 0.105, 0.065, 0],
            );
        for (const side of [-1, 1]) medallion(head, trim, 0.29 * side, 0.196, 0.411, 0.038);
      }
      for (const side of [-1, 1]) {
        slab(head, helmet, side * 0.398, -0.064, 0.098, 0.115, 0.47, 0.424, -0.27, 0, 0, 0.039);
        if (heavy || era === 1)
          slab(
            head,
            plate,
            side * 0.336,
            -0.12,
            0.34,
            0.127,
            0.411,
            0.127,
            0.05,
            0.54 * side,
            0.17 * side,
            0.022,
          );
      }
      slab(head, trim, 0, 0.052, 0.478, 0.078, 0.334, 0.059, 0.063, 0, 0, 0.02);
      if (heavy && era >= 2) {
        tube(head, shade, 0, -0.028, 0.068, 0.445, 0.457, 0.357, 0, 0, 1);
        tube(head, plate, 0, -0.19, 0.068, 0.476, 0.392, 0.372);
        for (let j = -3; j <= 3; j++)
          slab(
            head,
            steel,
            0.086 * j,
            -0.155,
            0.511 - j * j * 0.008,
            0.038,
            0.193,
            0.045,
            0.19,
            0.18 * j,
            0,
            0.013,
          );
        tube(head, trim, 0, -0.015, 0.064, 0.49, 0.48, 0.038);
      }
    }
    for (let side of [-1, 1]) {
      const upper = joint(body, side * 0.466 * W, 0.811, 0.012, 'arm' + side);
      const elbow = joint(upper, 0, -0.353, 0, 'elbow' + side);
      const palm = joint(elbow, 0, -0.336, 0, 'hand' + side);
      oval(upper, skin, 0, -0.18, 0, 0.149, 0.271, 0.153);
      oval(upper, skin, 0, -0.357, 0, 0.132, 0.134, 0.134);
      tube(elbow, skin, 0, -0.146, 0, 0.142, 0.112, 0.306);
      const cuff = heavy && !prehistoric ? plate : brown;
      tube(elbow, cuff, 0, -0.177, 0, 0.153, 0.143, 0.19);
      tube(elbow, trim, 0, -0.246, 0, 0.153, 0.142, 0.041);
      tube(elbow, bright, 0, -0.116, 0, 0.16, 0.154, 0.038);
      oval(palm, heavy && era > 0 ? steel : skin, 0, -0.03, 0.024, 0.151, 0.156, 0.168);
      oval(palm, heavy && era > 0 ? iron : skin, -side * 0.116, -0.02, 0.054, 0.072, 0.077, 0.076);
      if (prehistoric) {
        fur(upper, 0x84472c, 0, 0.034, 0, heavy ? 0.33 : 0.237, heavy ? 0.204 : 0.153, 0.241);
        tube(upper, color, 0, -0.21, 0, 0.17, 0.17, 0.073);
      } else {
        oval(
          upper,
          scout ? dark : plate,
          0,
          0.014,
          0,
          heavy ? 0.309 : 0.225,
          heavy ? 0.216 : 0.171,
          heavy ? 0.311 : 0.238,
        );
        tube(upper, trim, 0, -0.068, 0, heavy ? 0.304 : 0.228, heavy ? 0.289 : 0.211, 0.059);
        tube(upper, color, 0, -0.158, 0, 0.191, 0.183, 0.091);
      }
      if (scout) {
        if (side === -1) {
          if (prehistoric) {
            stick(palm, brown, [0, -0.037, 0], [0, 0.636, 0.037], 0.018);
            stick(palm, 0xd18e51, [0.06, 0, 0], [0, 0.566, 0.15], 0.018);
            oval(palm, brown, 0, 0.598, 0.096, 0.066, 0.132, 0.076, 0.4);
            oval(palm, stone, 0, 0.633, 0.067, 0.067, 0.067, 0.067);
          } else {
            const path = [
              [0, -0.887, 0.023],
              [0, -0.612, 0.192],
              [0, -0.26, 0.248],
              [0, 0, 0.18],
              [0, 0.26, 0.248],
              [0, 0.612, 0.192],
              [0, 0.887, 0.023],
            ];
            chain(palm, era === 3 ? gold : wood, path, [0.014, 0.046, 0.039, 0.037, 0.039, 0.046, 0.014]);
            stick(palm, bone, path[0], path[path.length - 1], 0.008);
            stick(palm, brown, [0, -0.119, 0.174], [0, 0.119, 0.174], 0.066);
          }
        }
      } else if (side === -1) {
        const tool = joint(palm, 0, 0, 0, 'gear');
        if (prehistoric) {
          tube(tool, wood, 0, 0.229, 0, 0.087, 0.07, 0.948);
          tube(tool, 0x744022, 0, 0.68, 0, 0.194, 0.085, 0.79);
          tuft(tool, wood, 0, 1.016, 0, 0.198, 0.232, 0.203);
          for (const y of [0.54, 0.94])
            tube(tool, 0xe5bb7b, 0, y, 0, 0.122 + (y - 0.5) * 0.181, 0.119 + (y - 0.5) * 0.181, 0.052);
          for (let j = 0; j < 5; j++)
            tuft(
              tool,
              stone,
              0.15 * cos(j * 2.7),
              0.68 + j * 0.079,
              0.15 * sin(j * 2.7),
              0.081,
              0.089,
              0.092,
            );
        } else if (era === 1) {
          tube(tool, brown, 0, 0.308, 0, 0.045, 0.045, 2.179);
          tube(tool, gold, 0, 1.32, 0, 0.097, 0.075, 0.132);
          tuft(tool, bronze, 0, 1.526, 0, 0.101, 0.267, 0.1);
          tube(tool, color, 0, 1.19, 0, 0.072, 0.064, 0.175);
        } else {
          tube(tool, brown, 0, -0.04, 0, 0.054, 0.05, 0.535);
          oval(tool, gold, 0, -0.293, 0, 0.089, 0.076, 0.089);
          slab(tool, gold, 0, 0.166, 0, 0.416, 0.088, 0.113, 0, 0, 0, 0.033);
          diamond(tool, color, 0, 0.17, 0.066, 0.1);
          const len = heavy ? 1.236 : 1.034;
          slab(tool, 0xd3e0ee, 0, 0.19 + len * 0.5, 0, 0.151, len, 0.072);
          tube(tool, 0xd3e0ee, 0, 0.178 + len + 0.094, 0, 0, 0.108, 0.223, 0, 0, 0.605, 4);
          slab(tool, iron, 0, 0.17 + len * 0.5, 0.04, 0.036, len, 0.016);
        }
      } else if (heavy || era > 0) {
        const shield = joint(palm, 0.034, -0.04, 0.166, 'shield');
        const rad = heavy ? 0.536 : 0.366;
        medallion(shield, prehistoric ? wood : plate, 0, 0, 0, rad, 0.112);
        medallion(shield, trim, 0, 0, 0.047, rad * 0.96, 0.059);
        medallion(shield, color, 0, 0, 0.076, rad * 0.846, 0.055);
        medallion(shield, dark, 0, 0, 0.114, rad * 0.656);
        if (era >= 2) {
          for (const j of [0, pi / 2]) slab(shield, trim, 0, 0, 0.14, rad * 1.52, 0.083, 0.045, 0, 0, j);
        } else diamond(shield, trim, 0, 0, 0.14, rad * 0.885);
        oval(shield, plate, 0, 0, 0.165, rad * 0.325, 0.157, rad * 0.383, pi / 2);
        for (let j = 0; j < 8; j++)
          medallion(
            shield,
            trim,
            0.765 * rad * cos((j * pi) / 4),
            0.765 * rad * sin((j * pi) / 4),
            0.118,
            0.021,
          );
      }
    }
    return fuse(model);
  }
  function rig(model) {
    const o = { model };
    model.traverse((g) => {
      if (g.name) o[g.name] = g;
    });
    return o;
  }
  function pose(r, type, t, step = 0, walk = false, sw = 0, flash = 0) {
    const move = walk ? 1 : 0,
      breath = sin(t * 3),
      gait = sin(step),
      swing = sw > 0 ? sin((1 - sw / 0.41) * pi) : 0;
    const heavy = type === 2,
      scout = type === 1;
    r.root.position.y = 0.953 + move * 0.043 * Math.abs(gait) + 0.01 * breath - 0.06 * swing;
    r.torso.rotation.set(
      0.096 * move + 0.201 * swing - 0.185 * flash,
      0.146 * gait * move + 0.414 * swing - 0.1,
      0.02 * breath,
    );
    r.head.rotation.set(
      -0.05 - 0.102 * move + 0.027 * breath,
      -0.088 * gait * move - 0.2 * swing - 0.137,
      0.018 * breath,
    );
    if (r.cape) r.cape.rotation.x = 0.175 * move + 0.043 * breath;
    for (let side of [-1, 1]) {
      const f = side * gait * move,
        flex = Math.max(0, side * cos(step)) * move;
      r['leg' + side].rotation.set(
        -f * 0.575 - 0.15 * flex - 0.212 + 0.206 * side * (1 - move) - 0.21 * swing,
        0,
        0.107 * side,
      );
      r['shin' + side].rotation.x = 0.29 + 0.64 * flex + 0.312 * swing;
      const anim = side === -1;
      let a = anim ? -0.315 - 0.07 * f : 0.05 + 0.192 * f;
      let bend = anim ? -0.986 : -1.076;
      if (scout) {
        a = anim ? -0.349 - 0.835 * swing : -0.198 + 0.378 * swing;
        bend = anim ? -0.913 + 0.475 * swing : -1.1 - 0.408 * swing;
      } else if (anim) {
        a += -0.816 * swing;
        bend += 0.52 * swing;
      }
      const arm = r['arm' + side],
        el = r['elbow' + side],
        hand = r['hand' + side];
      arm.rotation.set(a + 0.037 * breath, 0, side * (anim ? 0.315 : 0.249));
      el.rotation.set(bend, side * 0.097, 0);
      hand.rotation.set(-a - bend + (anim ? swing * (scout ? 1.8 : 1.28) : 0), side * 0.134, 0);
    }
    if (scout) r['hand-1'].rotation.y = 0.857;
    if (r.gear) r.gear.rotation.set(0.134 + 0.059 * breath, -0.24, 0.311);
    if (r.shield) r.shield.rotation.set(0.016, -0.14, 0.017);
  }
  function fort(era, team) {
    const g = joint(null),
      [color, bright, dark] = patterns[team];
    // Modellmaß 1 = rund ein Drittel einer Figur.
    const rock = era === 3 ? 0x8c8787 : brown;
    for (let i = 0; i < 5; i++) {
      const h = 1.28 + 0.18 * (i % 2);
      for (let d of [-1, 1]) {
        tube(g, i % 2 ? brown : wood, d * (1.16 + i * 0.298), h * 0.5, -0.32, 0.168, 0.192, h);
        tube(g, 0xe6b472, d * (1.16 + i * 0.298), h + 0.16, -0.32, 0, 0.168, 0.322);
      }
    }
    if (!era) {
      tube(g, 0xb97844, 0, 1.132, 0, 0.335, 1.914, 2.32, 0, 0, 0.87);
      tube(g, color, 0, 1.472, 0, 0.797, 1.01, 0.31, 0, 0, 0.879);
      tube(g, 0x66371c, 0, 0.218, 0, 1.64, 1.94, 0.39, 0, 0, 0.88);
      for (let j = 0; j < 12; j++) {
        const a = (pi * j) / 6;
        stick(
          g,
          brown,
          [cos(a) * 1.848, 0, sin(a) * 1.636],
          [-0.32 * cos(a), 3.12, -0.32 * sin(a)],
          0.074,
          0.039,
        );
      }
      slab(g, 0x241815, 0, 0.527, 1.323, 0.811, 1.25, 0.115, -0.32);
      for (let d of [-1, 1]) {
        chain(
          g,
          bone,
          [
            [1.166 * d, 0, 1.231],
            [d * 0.942, 1.02, 1.306],
            [d * 0.561, 1.66, 1.031],
            [d * 0.129, 1.993, 0.705],
          ],
          [0.17, 0.124, 0.091, 0],
        );
      }
      tuft(g, bone, 0, 1.77, 1.006, 0.348, 0.43, 0.305);
      for (let d of [-1, 1]) tuft(g, ebony, d * 0.156, 1.771, 1.231, 0.067, 0.085, 0.077);
    } else {
      const h = 2 + era * 0.28;
      slab(g, rock, 0, h * 0.5, 0, 3.55, h, 1.912);
      for (let side of [-1, 1]) {
        const x = side * 1.25;
        if (era === 3) {
          tube(g, 0xb0aaa2, x, h * 0.55, 0, 0.762, 0.817, h * 1.1);
          for (let i = 0; i < 6; i++)
            slab(
              g,
              0xb0aaa2,
              x + 0.57 * sin((pi * i) / 3),
              h + 0.38,
              0.57 * cos((pi * i) / 3),
              0.39,
              0.39,
              0.39,
            );
          tube(g, 0x605958, x, h, 0, 0.831, 0.742, 0.34);
        } else {
          for (let j = -2; j < 3; j++)
            tube(g, j % 2 ? wood : brown, x + j * 0.255, h * 0.533, 0.863, 0.174, 0.179, h * 1.066);
          tube(g, era === 1 ? 0xcc9244 : 0x344459, x, h + 0.566, 0, 0.095, 1.307, 1.16, 0, 0, 1, 6);
        }
        slab(g, ebony, x, h * 0.72, 0.998, 0.128, 0.462, 0.153);
        slab(g, color, x, h * 0.39, 1.061, 0.61, 0.931, 0.073);
        diamond(g, bright, x, h * 0.39, 1.122, 0.246);
      }
      slab(g, ebony, 0, 0.993, 0.974, 1.48, 1.986, 0.099);
      for (let j = -3; j <= 3; j++)
        slab(g, j % 2 ? 0x674229 : brown, 0.18 * j, 0.864, 1.022, 0.162, 1.707, 0.178);
      for (const y of [0.35, 1.396]) slab(g, steel, 0, y, 1.123, 1.249, 0.106, 0.085);
      slab(g, wood, 0, 1.813, 1.058, 1.702, 0.203, 0.186);
      medallion(g, gold, 0, 2.06, 1.233, 0.316, 0.102);
      medallion(g, color, 0, 2.06, 1.311, 0.242);
      diamond(g, bone, 0, 2.06, 1.349, 0.196);
      if (era < 3) tube(g, era === 1 ? 0xc68b43 : steel, 0, h + 0.295, 0, 0.05, 1.39, 0.991, 0, 0, 1, 4);
    }
    const top = era * 0.34 + 3.696;
    tube(g, wood, 0, top * 0.5, 0, 0.045, 0.066, top);
    oval(g, gold, 0, top, 0.005, 0.104, 0.133, 0.097);
    for (let j = 0; j < 10; j++)
      slab(
        g,
        j === 9 ? bright : color,
        -0.089 - j * 0.127,
        top - 0.436 - 0.07 * sin(j * 0.648),
        0.047 + 0.079 * cos(j * 0.63),
        0.14,
        0.595 - 0.01 * j,
        0.052,
      );
    diamond(g, bone, -0.405, top - 0.481, 0.181, 0.235);
    return fuse(g);
  }

  const templates = new Map();
  function figure(era, type, team = 0) {
    const key = [era, type, team].join('-');
    if (!templates.has(key)) templates.set(key, type === 3 ? fort(era, team) : warrior(era, type, team));
    return rig(templates.get(key).clone());
  }
  let gl = null,
    tried = false;
  function renderer() {
    if (!tried) {
      tried = true;
      try {
        gl = new T.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'low-power',
          preserveDrawingBuffer: true,
        });
        gl.setClearColor(0, 0);
        gl.domElement.className = 'scene3d';
      } catch {
        gl = null;
      }
    }
    return gl;
  }
  function studio() {
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xfff6e5, 0xfbc4b2, 1.39));
    const add = (c, intensity, x, y, z) => {
      const l = new T.DirectionalLight(c, intensity);
      l.position.set(x, y, z);
      scene.add(l);
    };
    add(0xffedcd, 2.14, -4, 7, 3);
    add(0x9acfff, 1.24, 4, 2, 3);
    add(0xffd681, 2.08, 1, 1, -2);
    return scene;
  }
  let contactMap;
  function contact(plane, radius) {
    if (!contactMap) {
      const el = document.createElement('canvas');
      el.width = el.height = 128;
      const d = el.getContext('2d'),
        g = d.createRadialGradient(64, 64, 3, 64, 64, 64);
      g.addColorStop(0, 'rgba(24,9,13,.83)');
      g.addColorStop(0.52, 'rgba(20,10,5,.53)');
      g.addColorStop(1, 'rgba(26,4,3,0)');
      d.fillStyle = g;
      d.fillRect(0, 0, 128, 128);
      contactMap = new T.CanvasTexture(el);
    }
    const shade = new T.Mesh(
      new T.PlaneGeometry(2 * radius, 2 * radius),
      new T.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false }),
    );
    shade.rotation.x = -pi / 2;
    shade.scale.y = 1.28;
    plane.add(shade);
  }
  function release(scene) {
    scene?.traverse((m) => {
      if (m.material?.map === contactMap) {
        m.material.dispose();
        m.geometry.dispose();
      }
    });
  }
  function display(epoch, type, team = 0, size = 512, portrait = false) {
    if (!renderer()) return null;
    const scene = studio(),
      cam = new T.OrthographicCamera(-1.92, 1.92, 1.92, -1.92, 0.1, 65);
    if (portrait) {
      cam.top = cam.right = 1.176;
      cam.bottom = cam.left = -1.176;
      cam.updateProjectionMatrix();
    }
    const obj = figure(epoch, type, team);
    if (type === 3) obj.model.scale.setScalar(0.626);
    const pivot = joint(scene);
    pivot.add(obj.model);
    if (!portrait) contact(pivot, 1.14);
    const viewY = type === 3 ? 1.36 : portrait ? 2.38 : 1.648;
    cam.position.set(0, viewY + 2.42, 11);
    cam.lookAt(0, viewY, 0);
    gl.setSize(size, size, false);
    const render = (angle = 0.42, t = 0, move = false, step = 0, sw = 0) => {
      pivot.rotation.y = angle;
      if (type !== 3) pose(obj, type, t, step, move, sw);
      gl.render(scene, cam);
    };
    render();
    return {
      render,
      canvas: gl.domElement,
      stop: () => {
        release(scene);
        gl.domElement.remove();
      },
    };
  }
  let fight;
  function assemble(layer, battle) {
    if (!renderer()) return false;
    const scene = studio(),
      camera = new T.OrthographicCamera(0, 1120, 375, -92, 0.1, 2800);
    const pitch = 0.156;
    camera.position.set(0, Math.sin(pitch) * 1300, Math.cos(pitch) * 1300);
    camera.rotation.x = -pitch;
    let width = 0,
      height = 0;
    const reset = () => {
      const r = layer.getBoundingClientRect();
      const w = Math.min(2100, Math.round(r.width * Math.min(window.devicePixelRatio, 1.65))),
        h = Math.max(1, Math.round((w * r.height) / r.width));
      if (width !== w || height !== h) {
        width = w;
        height = h;
        gl.setSize(w, h, false);
        camera.top = (((375 * h) / w) * 1120) / 467;
        camera.bottom = (((-92 * h) / w) * 1120) / 467;
        camera.updateProjectionMatrix();
      }
    };
    layer.prepend(gl.domElement);
    const fortresses = battle.gates.map((gate, i) => {
      const model = figure(i ? battle.foeAge : battle.age, 3, i).model;
      const pad = joint(scene, i ? 1092 : 28, 0, -12);
      pad.scale.set(i ? -49 : 49, 49, 49);
      pad.add(model);
      model.rotation.y = 0.63;
      contact(pad, 3.8);
      return model;
    });
    const units = new Map();
    function draw() {
      reset();
      for (const [u, r] of units)
        if (!battle.units.includes(u)) {
          release(r.wrap);
          scene.remove(r.wrap);
          units.delete(u);
        }
      for (const u of battle.units) {
        if (!units.has(u)) {
          const r = figure(u.era, u.type, u.team);
          r.wrap = joint(scene);
          r.wrap.add(r.model);
          contact(r.wrap, 1.11);
          const z = u.type === 2 ? 24.55 : u.type === 1 ? 20.5 : 22.3;
          r.wrap.scale.set(u.team ? -z : z, z, z);
          units.set(u, r);
        }
        const r = units.get(u);
        r.wrap.position.set(u.x, 0, ((((u.y - 375) * height) / width) * 1120) / 467 / Math.sin(pitch));
        r.model.rotation.y = 0.903 + 0.033 * sin(battle.time * 2 + u.index);
        pose(r, u.type, battle.time + u.index, u.step * 0.8, u.moving, u.swing, u.flash / 0.14);
      }
      for (let i = 0; i < 2; i++)
        fortresses[i].position.x = battle.gates[i].flash * 0.4 * sin(battle.time * 61);
      gl.render(scene, camera);
    }
    fight = { scene, draw };
    draw();
    return true;
  }
  function stopBattle() {
    if (fight) {
      release(fight.scene);
      fight = null;
      gl.domElement.remove();
    }
  }
  return { display, assemble, draw: () => fight?.draw(), stopBattle, renderer };
})();
