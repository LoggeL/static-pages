// Leitungen aus designServices(): Rohre und Kabel mit Fittingen, Dosen, Leuchten und den Stationen im HWR.
// Punkte liegen als [u, v, Höhe] vor.

const RADIUS = {
  water: { supply: 0.03, riser: 0.026, junction: 0.022, outlet: 0.018 },
  power: { supply: 0.026, riser: 0.023, junction: 0.017, outlet: 0.013 },
};

function fitting(part, route, end, prev) {
  const mat = route.system;
  const [u, v, y] = end;
  if (route.system === 'water') {
    // Eckventil mit Drehgriff
    part.cyl('zinc', [u, v, y - 0.028], [u, v, y + 0.032], 0.024);
    part.cyl('zinc', [u, v, y + 0.032], [u, v, y + 0.052], 0.009);
    part.torus(mat, [u, v, y + 0.056], 0.03, 0.007, 'y', 14);
    return;
  }
  if (route.id.includes('licht')) {
    part.cyl('zinc', [u, v, y - 0.012], [u, v, y + 0.018], 0.075, 0.035, 24);
    part.cyl('lamp', [u, v, y - 0.032], [u, v, y - 0.012], 0.092, 0.092, 24);
    return;
  }
  const vertical = Math.abs(prev[2] - y) > 0.01;
  const half = route.id.includes('steck') ? 0.055 : 0.045;
  if (vertical) {
    part.box('windowFrame', u - 0.016, v - half, u + 0.016, v + half, y - half, y + half, 0.012);
    for (const s of [-1, 1]) part.ball(mat, [u + s * 0.018, v, y], 0.012);
  } else part.box(mat, u - half, v - half, u + half, v + half, y - 0.03, y + 0.03, 0.012);
}

function drawRoute(part, route) {
  const r = RADIUS[route.system]?.[route.mark] ?? 0.015;
  const pts = route.points;
  const mat = route.system;
  for (let i = 0; i + 1 < pts.length; i++) part.cyl(mat, pts[i], pts[i + 1], r, r, 8);
  // Bögen und Muffen an den Knickpunkten
  for (let i = 1; i + 1 < pts.length; i++) part.ball(mat, pts[i], r * 1.4);
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (route.mark === 'outlet') fitting(part, route, last, pts[pts.length - 2]);
  else {
    part.ball(mat, first, r * 1.4);
    part.ball(mat, last, r * 1.4);
  }
  if (route.mark === 'riser') {
    for (const p of [first, last]) part.cyl('zinc', [p[0], p[1], p[2] - 0.012], [p[0], p[1], p[2] + 0.012], r * 2.1, r * 2.1, 14);
  }
  if (route.mark === 'supply') {
    // Übergabepunkt an der Grundstücksgrenze
    part.cyl(mat, [first[0] - 0.02, first[1], first[2]], [first[0] + 0.05, first[1], first[2]], r * 3, r * 3, 18);
    part.cyl('zinc', [first[0] + 0.05, first[1], first[2]], [first[0] + 0.075, first[1], first[2]], r * 2.2, r * 2.2, 18);
  }
}

// Wasserzähler mit Absperrhähnen auf einer Montageplatte
function waterStation(part, [u, v, y], wall) {
  part.box('zinc', wall, v - 0.2, wall + 0.014, v + 0.2, y - 0.17, y + 0.17, 0.004);
  part.cyl('water', [u, v - 0.17, y], [u, v + 0.17, y], 0.028);
  part.cyl('zinc', [u - 0.04, v, y], [u + 0.045, v, y], 0.072, 0.072, 28);
  part.cyl('windowFrame', [u + 0.045, v, y], [u + 0.052, v, y], 0.058, 0.058, 28);
  part.box('steel', u + 0.052, v - 0.004, u + 0.056, v + 0.004, y - 0.008, y + 0.045);
  for (const s of [-1, 1]) {
    part.ball('zinc', [u, v + s * 0.125, y], 0.038);
    part.box('water', u - 0.008, v + s * 0.125 - 0.01, u + 0.012, v + s * 0.125 + 0.01, y + 0.03, y + 0.085, 0.006);
  }
}

// Zählerschrank mit Sichtfenster
function powerStation(part, [, v, y], wall) {
  const face = wall + 0.13;
  part.box('appliance', wall, v - 0.11, face, v + 0.11, y - 0.28, y + 0.28, 0.012);
  part.box('windowFrame', face - 0.004, v - 0.092, face + 0.008, v + 0.092, y - 0.262, y + 0.262, 0.006);
  part.box('darkGlass', face + 0.006, v - 0.06, face + 0.012, v + 0.06, y + 0.07, y + 0.19, 0.003);
  part.box('power', face + 0.006, v - 0.075, face + 0.012, v + 0.075, y - 0.03, y - 0.005);
  for (let i = 0; i < 5; i++) part.box('steel', face + 0.006, v - 0.062 + i * 0.027, face + 0.014, v - 0.045 + i * 0.027, y - 0.14, y - 0.09, 0.003);
  part.cyl('zinc', [face + 0.012, v + 0.07, y - 0.2], [face + 0.024, v + 0.07, y - 0.2], 0.009);
}

export function buildServices(builder, spec, design) {
  if (!design) return;
  const wall = spec.footprint.wallExt;
  for (const route of design.routes || []) {
    if (!Array.isArray(route.points) || route.points.length < 2) continue;
    drawRoute(builder.at(route.level || 'eg', `svc-${route.system}`), route);
  }
  for (const st of design.stations || []) {
    const level = st.level || 'eg';
    const part = builder.at(level, `svc-${st.system}`);
    (st.system === 'water' ? waterStation : powerStation)(part, st.point, wall);
    // Standfüße, damit die Station auch ohne Außenwand (Puppenhaus) nicht schwebt
    const [, v, y] = st.point;
    const floor = spec.levels[level].yFloor;
    for (const s of [-1, 1]) part.cyl('zinc', [wall + 0.02, v + s * 0.08, floor], [wall + 0.02, v + s * 0.08, y - 0.15], 0.012);
  }
}
