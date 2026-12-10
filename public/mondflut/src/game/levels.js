// Level-Design: acht Planeten und die Sandbox „Schöpfung“.
// Winkel stehen hier in Grad (0 = rechts, 90 = unten, -90 = oben), Radien in Zellen ab Planetenmitte.
import { MAT, polar, angleOf, radiusOf } from '../sim/terrain.js';

const TAU = Math.PI * 2;
const rad = (deg) => (deg * Math.PI) / 180;
const wrapDeg = (deg) => ((deg % 360) + 360) % 360;
const at = (deg, r) => polar(rad(deg), r);

// Periodisches Höhenprofil durch Stützpunkte [Grad, Radius]. Monotone kubische Interpolation:
// kein Überschwingen, Beckenränder und -böden liegen also exakt auf den angegebenen Radien.
function profile(points) {
  const p = points.map(([d, r]) => [wrapDeg(d), r]).sort((a, b) => a[0] - b[0]);
  const n = p.length;
  const h = p.map(([d], i) => wrapDeg(p[(i + 1) % n][0] - d));
  const slope = p.map(([, r], i) => (p[(i + 1) % n][1] - r) / h[i]);
  const tangent = p.map((_, i) => {
    const prev = (i + n - 1) % n;
    if (slope[prev] * slope[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[prev];
    const w2 = h[i] + 2 * h[prev];
    return (w1 + w2) / (w1 / slope[prev] + w2 / slope[i]);
  });
  return (angle) => {
    const d = wrapDeg((angle * 180) / Math.PI);
    let i = n - 1;
    while (i >= 0 && p[i][0] > d) i--;
    if (i < 0) i = n - 1;
    const j = (i + 1) % n;
    const t = wrapDeg(d - p[i][0]) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      p[i][1] * (2 * t3 - 3 * t2 + 1) +
      tangent[i] * h[i] * (t3 - 2 * t2 + t) +
      p[j][1] * (-2 * t3 + 3 * t2) +
      tangent[j] * h[i] * (t3 - t2)
    );
  };
}

// Planet aus Stützpunkten, mit einem Hauch Zufallsrauheit. material(grad, tiefe, radius) → MAT.
function planet(terrain, rng, points, material, rough = 0.3) {
  const base = profile(points);
  const p1 = rng() * TAU;
  const p2 = rng() * TAU;
  const radius = (a) => base(a) + rough * (0.7 * Math.sin(a * 21 + p1) + 0.3 * Math.sin(a * 47 + p2));
  terrain.setPlanet(radius, (a, depth) => material(wrapDeg((a * 180) / Math.PI), depth, radius(a)));
}

// Standard-Schichtung: Sand am Ufer, Schnee auf Gipfeln, Fels in der Tiefe.
const layers = ({ sand = 0, snow = 99, rock = 8, top = MAT.SOIL } = {}) => (_deg, depth, r) => {
  if (depth > rock) return MAT.ROCK;
  if (r > snow) return MAT.SNOW;
  if (r < sand) return MAT.SAND;
  return top;
};

// Ruhendes Wasser zwischen zwei Winkeln (im Uhrzeigersinn) bis zum Pegel `level`.
// bodies = [[grad, r, radius]]: Platz für Schwimmkörper aussparen, sonst schleudert die Verdrängung sie hinaus.
function pool(sim, from, to, level, { minR = 0, bodies = [] } = {}) {
  const span = wrapDeg(to - from);
  const holes = bodies.map(([d, r, size]) => ({ ...at(d, r), size }));
  return sim.fill((x, y) => {
    const r = radiusOf(x, y);
    if (r > level || r < minR) return false;
    if (holes.some((h) => Math.hypot(x - h.x, y - h.y) < h.size)) return false;
    return wrapDeg((angleOf(x, y) * 180) / Math.PI - from) <= span;
  });
}

// Schwebende Schale (Zwischenbecken), nach außen offen.
function cup(terrain, deg, r, half, depth, mat = MAT.ROCK, thick = 1.5) {
  const d = (half / r) * (180 / Math.PI);
  const pts = [
    at(deg - d * 1.15, r + depth),
    at(deg - d * 0.8, r + 0.8),
    at(deg, r - 0.4),
    at(deg + d * 0.8, r + 0.8),
    at(deg + d * 1.15, r + depth),
  ];
  for (let i = 0; i + 1 < pts.length; i++) {
    terrain.addCapsule(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, thick, mat);
  }
}

function rock(terrain, deg, r, size, mat = MAT.ROCK) {
  const p = at(deg, r);
  terrain.addCircle(p.x, p.y, size, mat);
}

function capsule(terrain, d1, r1, d2, r2, size, mat = MAT.ROCK) {
  const a = at(d1, r1);
  const b = at(d2, r2);
  terrain.addCapsule(a.x, a.y, b.x, b.y, size, mat);
}

function tunnel(terrain, d1, r1, d2, r2, size) {
  const a = at(d1, r1);
  const b = at(d2, r2);
  terrain.carveCapsule(a.x, a.y, b.x, b.y, size);
}

// Wesen setzen. Ohne r stellt die Welt das Objekt auf die Oberfläche.
function put(world, type, deg, opts = {}) {
  const a = rad(deg);
  return world.add({ type, angle: Math.atan2(Math.sin(a), Math.cos(a)), ...opts });
}

// ---------------------------------------------------------------------------------------------
// 1 · Flut: Wo der Mond schwebt, will das Meer hin.
const gisela = {
  id: 'giselas-garten',
  name: 'Giselas Garten',
  tagline: 'Ein Planet, zwei Beete, ein Schluck Ozean.',
  intro: [
    'Guten Abend. Du bist der Mond. Ja, die Stelle war frei.',
    'Beweg Maus oder Finger, und du schwebst mit. Halte gedrückt, und das Meer will zu dir.',
    'Oma Giselas Radieschen haben Durst. Trag ihnen eine Handvoll Ozean über den Hügel und lass los.',
  ],
  hint: 'Halten, bis eine Wasserkugel an dir hängt. Sachte rüberziehen, loslassen. Rechtsklick, Shift oder zweiter Finger schiebt Wasser weg.',
  tools: ['tide'],
  par: 75,
  theme: {
    sky: ['#0b1130', '#2c1e5c'],
    nebula: '#5a3f9e',
    soil: '#8a5a58',
    soilDeep: '#2d1d38',
    rim: '#93dd7c',
    rock: '#8c86ab',
    waterShallow: '#63ead9',
    waterDeep: '#15489a',
    foam: '#f0fffb',
    accent: '#ffd37a',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-90, 54], [-76, 52.5], [-62, 47.5], [-51, 50.5], [-39, 45], [-27, 50.5], [-12, 49.5], [3, 44],
        [17, 49.5], [34, 53], [50, 46], [68, 32], [92, 22], [118, 32], [143, 22], [168, 32], [186, 46],
        [200, 52], [222, 46.5], [248, 49],
      ],
      layers({ sand: 46 }),
    );
    // Findling im Westen, auf dem ein Sternsplitter wohnt.
    rock(terrain, 222, 57, 3.2);

    pool(sim, 45, 195, 45.8);

    put(world, 'house', -90);
    put(world, 'house', -70);
    put(world, 'garden', -39, { need: 110 });
    put(world, 'garden', 3, { need: 110 });
    put(world, 'duck', 85, { r: 46.5 });
    put(world, 'duck', 135, { r: 46.5 });
    put(world, 'shard', 118, { r: 56 });
    put(world, 'shard', 222, { r: 63 });
    put(world, 'shard', -18, { r: 59 });
  },
};

// ---------------------------------------------------------------------------------------------
// 2 · Wasserrad: Oben eingießen, unten arbeitet es.
const klapperhorn = {
  id: 'klapperhorn',
  name: 'Das Licht am Klapperhorn',
  tagline: 'Kein Wasser, kein Strom, kein Leuchten.',
  intro: [
    'Leuchtturmwärter Piet sitzt im Dunkeln und tut, als wäre das Absicht.',
    'Sein Licht hängt an einem Wasserrad. Gieß oben in den Mühlteich, bergab erledigt sich der Rest.',
  ],
  hint: 'Wasser in den Teich neben dem Turm tragen: Es läuft die Rinne hinab und dreht das Rad. Mehr Schwung, mehr Strom.',
  tools: ['tide'],
  par: 100,
  theme: {
    sky: ['#0a0f26', '#3a2150'],
    nebula: '#7a3f78',
    soil: '#8d5b43',
    soilDeep: '#2a1a2a',
    rim: '#e7a84f',
    rock: '#7f7390',
    waterShallow: '#55dcc8',
    waterDeep: '#0f3f7c',
    foam: '#f4fff6',
    accent: '#ffe08a',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-125, 58], [-109, 57], [-93, 48.5], [-79, 54], [-62, 49.5], [-43, 47.5], [-30, 46.5], [-20, 42],
        [-9, 41], [10, 34], [35, 25], [70, 19], [100, 28], [130, 19], [158, 32], [174, 47], [190, 52],
        [211, 46], [226, 50],
      ],
      layers({ sand: 41, snow: 55.5 }),
      0.2,
    );
    // Schwebende Schale im Westen: ein Zwischenbecken für Neugierige.
    cup(terrain, 207, 58, 6, 5);

    pool(sim, -6, 170, 41);

    put(world, 'lighthouse', -124, { wheel: 'muehle' });
    put(world, 'wheel', -16, { id: 'muehle', need: 4.5 });
    put(world, 'house', 185);
    put(world, 'house', 225);
    put(world, 'duck', 70, { r: 41.8 });
    put(world, 'shard', -46, { r: 50.5 });
    put(world, 'shard', 207, { r: 62 });
    put(world, 'shard', 100, { r: 52 });
  },
};

// ---------------------------------------------------------------------------------------------
// 3 · Brände und Wolke: Wasser findet jedes Loch.
const funkenfels = {
  id: 'funkenfels',
  name: 'Funkenfels',
  tagline: 'Drei Brände, eine Wolke.',
  intro: [
    'Bäcker Brösel hat drei Öfen angelassen. Frag nicht, wie.',
    'Neu: die Wolke (unten antippen oder Taste 2). Halten saugt auf. Rechtsklick, Shift oder zweiter Finger lässt regnen.',
    'Einer der Brände wohnt in einer Höhle. Zum Glück findet Wasser jedes Loch.',
  ],
  hint: 'In die Höhle führt nur das Loch oben. Gieß hinein: Der Boden ist schief, das Wasser findet den Weg.',
  tools: ['tide', 'cloud'],
  par: 120,
  theme: {
    sky: ['#12081f', '#4a1c3c'],
    nebula: '#8e3a52',
    soil: '#9a6148',
    soilDeep: '#2e1722',
    rim: '#d9b96a',
    rock: '#87707e',
    waterShallow: '#6ff0f0',
    waterDeep: '#12508c',
    foam: '#f2ffff',
    accent: '#ff9d5c',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-102, 56], [-90, 57], [-78, 55.5], [-65, 48], [-52, 50], [-40, 54], [0, 53], [18, 52], [32, 46],
        [48, 36], [75, 20], [105, 28], [130, 20], [152, 36], [166, 49], [178, 56], [189, 57], [200, 43],
        [211, 57], [226, 50], [244, 48],
      ],
      layers({ sand: 44, snow: 99, rock: 5 }),
    );
    // Höhle unter der Landbrücke: Schacht oben, schiefer Boden bis zum Ofen.
    tunnel(terrain, -31, 60, -30, 46, 3.8);
    tunnel(terrain, -30, 45.5, 6, 40, 4.8);

    pool(sim, 37, 166, 45.5);

    put(world, 'fire', -91, { kind: 'house', need: 130 });
    put(world, 'fire', 200, { kind: 'tree', need: 130 });
    put(world, 'fire', 6, { kind: 'house', need: 130, r: 35.4 });
    put(world, 'house', -52);
    put(world, 'house', 232);
    put(world, 'duck', 100, { r: 46.3 });
    put(world, 'shard', -22, { r: 42.5 });
    put(world, 'shard', -66, { r: 61 });
    put(world, 'shard', 178, { r: 63 });
  },
};

// ---------------------------------------------------------------------------------------------
// 4 · Arche: Wenn das Boot nicht über den Berg kann, muss das Meer hinauf.
const zwiebackpass = {
  id: 'zwiebackpass',
  name: 'Der Zwiebackpass',
  tagline: 'Berge sind nur sehr trockene Meere.',
  intro: [
    'Kapitän Zwieback hat im Bergsee geankert. Seitdem sucht er den Ausgang.',
    'Der Hafen liegt hinter dem Pass. Boote können nicht klettern, aber Seen können steigen.',
  ],
  hint: 'Füll den Bergsee, bis er über den Pass schwappt. Die Wolke (2) schleppt am meisten. Dann schieb das Boot hinterher.',
  tools: ['tide', 'cloud'],
  par: 150,
  theme: {
    sky: ['#081426', '#1c3d63'],
    nebula: '#2f6a8c',
    soil: '#66788a',
    soilDeep: '#1a2438',
    rim: '#dcecf5',
    rock: '#8f9ab5',
    waterShallow: '#7ee3f2',
    waterDeep: '#16408a',
    foam: '#ffffff',
    accent: '#ffc96b',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-176, 59], [-162, 52], [-146, 43], [-125, 40], [-106, 43], [-90, 41.5], [-73, 49], [-60, 51.5],
        [-48, 49.5], [-28, 43.5], [-8, 37], [20, 27], [55, 23], [90, 31], [118, 23], [146, 33], [161, 49],
        [172, 58],
      ],
      layers({ sand: 43, snow: 54, rock: 6 }),
    );
    // Gipfelzacken links und rechts.
    capsule(terrain, 178, 55, 178, 62, 2.6, MAT.SNOW);

    pool(sim, -164, -66, 47.5, { bodies: [[-118, 47, 2.8]] }); // Bergsee
    pool(sim, -18, 158, 40.5); // Meer

    put(world, 'boat', -118, { r: 47 });
    put(world, 'harbor', 78, { accepts: 'boat', radius: 9 });
    put(world, 'house', -61);
    put(world, 'house', 163);
    put(world, 'duck', 40, { r: 41.5 });
    put(world, 'shard', -60, { r: 59 });
    put(world, 'shard', 178, { r: 68 });
    put(world, 'shard', 105, { r: 52 });
  },
};

// ---------------------------------------------------------------------------------------------
// 5 · Frost: Wasser, das ausläuft, kann sich selbst zustöpseln.
const troepfelheim = {
  id: 'troepfelheim',
  name: 'Tröpfelheim',
  tagline: 'Die Zisterne hat keinen Stöpsel. Das war schon immer so.',
  intro: [
    'In Tröpfelheim läuft alles. Leider vor allem die Zisterne, direkt in den Keller.',
    'Neu: der Frost (unten antippen oder Taste 3). Er hält Wasser genau dort fest, wo es gerade ist, auch mitten im Abfluss.',
    'Rechtsklick, Shift oder zweiter Finger taut wieder auf. Frau Rübsams Kellerbeet mag das Leck übrigens sehr.',
  ],
  hint: 'Erst darf der Keller trinken. Dann Wasser in die Zisterne und den Abfluss zufrieren. Eis hält 20 Sekunden.',
  tools: ['tide', 'cloud', 'frost'],
  par: 180,
  theme: {
    sky: ['#05101f', '#173a4a'],
    nebula: '#2c8a74',
    soil: '#5f6078',
    soilDeep: '#1c1a33',
    rim: '#9ee8c4',
    rock: '#7b86a8',
    waterShallow: '#5fe0d2',
    waterDeep: '#143c8e',
    foam: '#ecfffa',
    accent: '#ffd88a',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-112, 61], [-100, 51.5], [-89, 50], [-82, 49.8], [-70, 59], [-60, 53], [-51, 47], [-45, 44.5],
        [-38, 42.5], [-29, 47], [-18, 43], [0, 37], [25, 28], [60, 20], [90, 30], [120, 20], [150, 35],
        [170, 47], [188, 54], [215, 46], [233, 51],
      ],
      layers({ sand: 42, snow: 57.5 }),
      0.15,
    );
    // Der Abfluss führt in Frau Rübsams Keller. Eine geschlossene Höhle, damit kein Fels in der Luft hängt.
    tunnel(terrain, -81, 53, -81, 36, 2.6);
    tunnel(terrain, -81, 34.5, -52, 34.5, 7.5);

    pool(sim, -3, 165, 41.5);

    put(world, 'cistern', -90, { r: 55.5, radius: 9, need: 330 });
    put(world, 'garden', -69, { r: 26.1, need: 140 });
    put(world, 'house', -22);
    put(world, 'house', 215);
    put(world, 'house', -113);
    put(world, 'duck', 80, { r: 42.3 });
    put(world, 'shard', -70, { r: 66 });
    put(world, 'shard', 188, { r: 62 });
    put(world, 'shard', 92, { r: 50 });
  },
};

// ---------------------------------------------------------------------------------------------
// 6 · Wal: Wasser trägt alles, sogar Walter.
const walter = {
  id: 'walter',
  name: 'Walter will heim',
  tagline: 'Ein Wal, ein Bergsee, viele Fragen.',
  intro: [
    'Walter ist beim Springen etwas zu weit gesprungen. Jetzt liegt er im Bergsee.',
    'Zum Tragen ist er zu schwer. Aber Wasser trägt alles, sogar Walter.',
    'Zwischen ihm und dem Ozean gähnt eine Schlucht. Gähn zurück: mit Wasser.',
  ],
  hint: 'Erst die Schlucht füllen, dann den Bergsee, bis er überläuft. Walter reitet die Welle, du darfst nachschieben.',
  tools: ['tide', 'cloud', 'frost'],
  par: 180,
  theme: {
    sky: ['#06122a', '#143157'],
    nebula: '#b0527a',
    soil: '#a3706a',
    soilDeep: '#2b2142',
    rim: '#f2cf8e',
    rock: '#7e789e',
    waterShallow: '#4fd8e8',
    waterDeep: '#0d357e',
    foam: '#effcff',
    accent: '#ff9f8a',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-180, 58], [-165, 55], [-149, 43], [-128, 40], [-110, 43], [-97, 50.5], [-87, 48], [-76, 38],
        [-62, 33], [-50, 36], [-40, 47], [-30, 49], [-18, 45.5], [0, 36], [22, 28], [60, 23], [92, 30],
        [125, 22], [150, 32], [166, 48],
      ],
      layers({ sand: 43, snow: 55 }),
    );

    pool(sim, -164, -98, 49, { bodies: [[-127, 46.8, 4.9]] }); // Bergsee
    pool(sim, -9, 162, 40.5); // Ozean

    put(world, 'whale', -127, { r: 46.8 });
    put(world, 'harbor', 80, { accepts: 'whale', radius: 10 });
    put(world, 'house', -31);
    put(world, 'house', 180);
    put(world, 'duck', 40, { r: 41.5 });
    put(world, 'duck', -150, { r: 50 });
    put(world, 'shard', -62, { r: 36 });
    put(world, 'shard', -98, { r: 61 });
    put(world, 'shard', 112, { r: 51 });
  },
};

// ---------------------------------------------------------------------------------------------
// 7 · Lavaschlote und Durstlinge: Schubsen statt schleppen, werfen statt gießen.
const schlotterland = {
  id: 'schlotterland',
  name: 'Schlotterland',
  tagline: 'Heiß hier. Und alle haben Durst.',
  intro: [
    'Zwei Lavaschlote husten Glut, und die Durstlinge trinken dir alles weg.',
    'Langsames Wasser lieben sie. Schnelles Wasser … sehr viel weniger.',
    'Oben liegt ein Hochsee. Stoßen (rechte Maustaste, Shift oder zweiter Finger) schubst ihn über den Rand.',
  ],
  hint: 'Wirf eine Wasserkugel auf die Durstlinge oder lass es kräftig auf sie regnen. Dann kipp den Hochsee in die Krater, bis die Schlote zu Stein werden.',
  tools: ['tide', 'cloud', 'frost'],
  par: 150,
  theme: {
    sky: ['#14060f', '#3d0f2e'],
    nebula: '#a12f4a',
    soil: '#4c3640',
    soilDeep: '#160c18',
    rim: '#ff8a4c',
    rock: '#5d5068',
    waterShallow: '#52f2da',
    waterDeep: '#0b4a80',
    foam: '#eafff8',
    accent: '#ffb347',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-90, 50], [-98, 51.5], [-82, 51.5], [-105, 60.5], [-75, 60.5], [-122, 49.5], [-58, 49.5], [-139, 57],
        [-41, 57], [-159, 45], [-21, 45], [0, 48], [18, 45], [38, 34], [62, 20], [90, 30], [116, 20],
        [142, 34], [162, 45], [180, 49],
      ],
      (deg, depth, r) => (depth <= 6 && r > 52 ? MAT.ROCK : depth < 3 && r < 43 ? MAT.SAND : MAT.BASALT),
    );

    pool(sim, -105, -75, 59); // Hochsee
    pool(sim, 28, 152, 43.5); // Meer

    put(world, 'vent', -123, { need: 340 });
    put(world, 'vent', -57, { need: 340 });
    put(world, 'drinker', -165, { speed: 3 });
    put(world, 'drinker', -8, { speed: 3 });
    put(world, 'drinker', 174, { speed: 2.4 });
    put(world, 'house', 3);
    put(world, 'duck', 90, { r: 44.3 });
    put(world, 'shard', -90, { r: 67 });
    put(world, 'shard', -139, { r: 64 });
    put(world, 'shard', 90, { r: 52 });
  },
};

// ---------------------------------------------------------------------------------------------
// 8 · Sonnenwurm: Munition auf Wurmhöhe, Schwung als Waffe.
const sonnenwurm = {
  id: 'sonnenwurm',
  name: 'Der Sonnenwurm',
  tagline: 'Er will dein Meer. Du willst, dass er duscht.',
  intro: [
    'Der Sonnenwurm kreist um den Planeten und schlürft die Meere weg. Ohne zu fragen.',
    'Er hasst Wasser, besonders schnelles. Wirf es ihm an den Kopf oder regne ihm in den Nacken.',
    'Die schwebenden Schalen halten Wasser auf Wurmhöhe. Munition mit Aussicht.',
  ],
  hint: 'Mit den Gezeiten eine Kugel holen, Schwung nehmen, loslassen. Die Wolke (2) trifft von oben, der Frost (3) rettet Reserven.',
  tools: ['tide', 'cloud', 'frost'],
  par: 240,
  viewWidth: 150, // die Wurmbahn (Radius 67) braucht auf schmalen Schirmen mehr Platz
  theme: {
    sky: ['#0d0310', '#3a0d1f'],
    nebula: '#c2551f',
    soil: '#6e3f52',
    soilDeep: '#1d0d22',
    rim: '#ffc45c',
    rock: '#8a6a76',
    waterShallow: '#5ff5e0',
    waterDeep: '#17338a',
    foam: '#fffdf0',
    accent: '#ffcf4a',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-90, 50.5], [-72, 47], [-55, 31], [-30, 19], [-5, 31], [14, 46], [30, 50.5], [46, 46], [65, 31],
        [90, 19], [115, 31], [134, 46], [150, 50.5], [166, 46], [185, 31], [210, 19], [235, 31], [254, 47],
      ],
      layers({ sand: 45, rock: 7 }),
    );
    // Drei Munitionsschalen über den Gipfeln.
    for (const deg of [-90, 30, 150]) cup(terrain, deg, 56, 7, 4.5, MAT.BRASS, 1.4);

    pool(sim, -70, 10, 43.5);
    pool(sim, 50, 130, 43.5);
    pool(sim, 170, 250, 43.5);

    put(world, 'wyrm', -150, { orbit: 67 });
    put(world, 'house', -76);
    put(world, 'house', 16);
    put(world, 'house', 164);
    put(world, 'duck', 90, { r: 44.3 });
    put(world, 'shard', -90, { r: 59 });
    put(world, 'shard', 30, { r: 59 });
    put(world, 'shard', 150, { r: 59 });
  },
};

export const LEVELS = [
  gisela,
  klapperhorn,
  funkenfels,
  zwiebackpass,
  troepfelheim,
  walter,
  schlotterland,
  sonnenwurm,
];

// ---------------------------------------------------------------------------------------------
// Sandbox: keine Ziele, alle Werkzeuge, möglichst viel zum Spielen.
export const SANDBOX = {
  id: 'schoepfung',
  name: 'Schöpfung',
  tagline: 'Kein Ziel, keine Eile, viel Wasser.',
  intro: [
    'Sonntag. Du hast eine Welt, alle Kräfte und nichts vor.',
    '1 Gezeiten, 2 Wolke, 3 Frost. Rechtsklick, Shift oder zweiter Finger macht jeweils das Gegenteil.',
  ],
  hint: 'Bau Eisrutschen, trink die Höhle leer, dreh am Rad. Der Wal hat nichts dagegen.',
  tools: ['tide', 'cloud', 'frost'],
  par: 0,
  theme: {
    sky: ['#090c2b', '#2a1b5e'],
    nebula: '#4a52b8',
    soil: '#7d5878',
    soilDeep: '#231a40',
    rim: '#8fe6a2',
    rock: '#8a88b4',
    waterShallow: '#62efe4',
    waterDeep: '#1a3f9c',
    foam: '#f3fffd',
    accent: '#ffdd8a',
  },
  build({ terrain, sim, world, rng }) {
    planet(
      terrain,
      rng,
      [
        [-100, 59], [-84, 51], [-72, 54], [-52, 48], [-36, 44], [-22, 42.5], [-6, 36], [25, 24], [55, 19],
        [80, 30], [105, 20], [128, 40], [143, 54], [158, 51], [182, 52], [200, 51], [214, 55], [228, 40],
        [241, 39], [252, 55],
      ],
      layers({ sand: 43, snow: 56.5 }),
    );
    // Unterirdischer See mit Loch zum Mondstrohhalm-Trinken.
    tunnel(terrain, 163, 34, 202, 34, 8);
    tunnel(terrain, 182, 34, 182, 58, 5);
    // Schwebende Schale und Brocken.
    cup(terrain, -40, 59, 7, 5);
    cup(terrain, 118, 56, 5, 4);
    rock(terrain, 12, 58, 3.5);
    rock(terrain, 5, 63, 2);

    pool(sim, -8, 135, 42, { bodies: [[55, 40.4, 4.9]] }); // Ozean
    pool(sim, 150, 214, 38, { minR: 20 }); // Höhlensee
    pool(sim, 216, 250, 51, { bodies: [[235, 50.4, 2.8]] }); // Bergsee

    put(world, 'whale', 55, { r: 40.4 });
    put(world, 'boat', 235, { r: 50.4 });
    put(world, 'duck', 20, { r: 42.8 });
    put(world, 'duck', 100, { r: 42.8 });
    put(world, 'duck', 190, { r: 38.8 });
    put(world, 'wheel', -26, { id: 'spielrad' });
    put(world, 'house', -101);
    put(world, 'house', 160);
    put(world, 'house', 206);
    put(world, 'house', 138);
    put(world, 'shard', 182, { r: 48 });
    put(world, 'shard', -40, { r: 63 });
    put(world, 'shard', 12, { r: 66 });
  },
};
