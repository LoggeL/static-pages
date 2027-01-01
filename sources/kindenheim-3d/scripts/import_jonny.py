"""Reproject the Kindenheim part of Jonny's Stand 208 viewer, without executing ZIP scripts."""

import argparse
import csv
import json
from io import StringIO
from math import cos, hypot, radians, sin
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src' / 'atlas'
# Both datasets use ETRS89/UTM 32N, world Z points south. In the viewer Y=0 is 64 m NHN.
E, N = 439700, 5495200
DATA = ROOT.parent.parent / 'public/kindenheim-3d/data'
META = json.loads((DATA / 'meta.json').read_text())
DX, DZ = E - META['projection']['centerUtmE'], META['projection']['centerUtmN'] - N
LIMIT = META['halfMapSizeM'] - 18
BASE = 'Daten/Kindenheim-Flug/'


def point(x, z):
    return [round(x + DX, 2), round(z + DZ, 2)]


def inside(p):
    return max(map(abs, p)) < LIMIT


def source(archive, name):
    return archive.read(BASE + name).decode('utf-8-sig')


def obj(archive, name):
    text = source(archive, name + '.js')
    return json.JSONDecoder().raw_decode(text[text.index('{') :])[0]


def rows(archive, name):
    return csv.DictReader(StringIO(source(archive, name + '.csv')), delimiter=';')


def write(name, data):
    OUT.mkdir(exist_ok=True)
    (OUT / name).write_text(
        json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n'
    )


def landmarks(archive, live):
    # Only viewpoints with a counterpart in the playable scene. Keep the original headings.
    keep = {
        'hof': ('Starthof', [0, 1, 2, 3, 4]),
        'trift3': ('Triftstraße 3', [0]),
        'wein': ('Weingut Kreutzenberger', [0, 7]),
        'bach': ('Kinderbach', [0, 3]),
        'henkel': ('Weingut Henkel', [0]),
        'neiss': ('Halle an der Triftstraße', [0, 2]),
        'stahl': ('Weingut Stahlheber', [0]),
        'reben': ('Wingert am Starthof', [0]),
        'juden': ('Judenberg', [0, 1]),
        'anding': ('Andingstraße', [0, 1]),
        'garten': ('Raiffeisenstraße 54', [0]),
        'k26': ('Richtung Quirnheim', [0]),
    }
    res = []
    for tour in live['tours']:
        key = tour['key']
        if key not in keep:
            continue
        title, take = keep[key]
        for j in take:
            detail, kh, *_ = tour['views'][j]
            x, y, z, yaw, pitch, fov, *_ = map(float, kh.split()[1:])
            if not inside(point(x, z)):
                continue
            # Reframe low shots for orbit control and our local buildings.
            tx, tz = point(tour['x'], tour['z'])
            length = min(75, max(8, hypot(tour['x'] - x, tour['z'] - z)))
            if key == 'hof' and j in [1, 2, 3]:
                length = [0, 23, 7, 23][j]
            y0 = y + 64 - META['minElevationM']
            pitch, yaw = radians(pitch), radians(yaw)
            t = point(x + length * sin(yaw), z - length * cos(yaw))
            v = [*point(x, z), round(y0, 2), *t, round(y0 + length * sin(pitch) / cos(pitch), 2), fov]
            name = title if j == 0 else title + ' · ' + detail
            if key == 'hof' and j == 0:
                v[3:6] = [tx, tz, 74]
            res.append([key + (str(j) if j else ''), name, *v])
    for name, x, z, span, number in obj(archive, 'stand32/gruen')['dorfTour']:
        tx, tz = point(x, z)
        if name in ('Raiffeisenstraße', 'Neiss-Halle'):
            continue
        r = min(520, span * 0.38)
        res.append(
            [
                'dorf' + str(number),
                name,
                round(tx - r * 0.5, 2),
                round(tz + r * 0.8, 2),
                None,
                tx,
                tz,
                None,
                54,
            ]
        )
    return res


def atlas(archive):
    live = obj(archive, 'live-data86')
    houses = sorted(
        [[s, *point(x, z)] for s, x, z, k, *_ in live['places'] if k == 'Haus' and inside(point(x, z))]
    )
    # The five bespoke models aren't in the viewer's generic house index.
    buildings = json.loads((DATA / 'osm/kindenheim_scene.json').read_text())['buildings']
    for b in buildings:
        if b.get('landmarkKey'):
            name = b['addr']['street'] + ' ' + b['addr']['housenumber']
            if not any(row[0] == name for row in houses):
                houses.append([name, *b['center']])
    houses.sort(key=lambda q: q[0])
    atlas_text = archive.read('Daten/Kindenheim-Strassenatlas/Abschnitte.csv').decode('utf-8-sig')
    streets = []
    for q in csv.DictReader(StringIO(atlas_text), delimiter=';'):
        x, z = point(float(q['X']), float(q['Z']))
        if q['Ort'] != 'Kindenheim' or not inside([x, z]):
            continue
        assert abs(float(q['E']) - META['projection']['centerUtmE'] - x) < 0.02
        assert abs(META['projection']['centerUtmN'] - float(q['N']) - z) < 0.02
        streets.append([q['Nr'], q['Strasse'], x, z, round(float(q['KH29'].split()[4]), 2)])
    soils = {q['Kaufnummer']: q['PF vorwiegend'] for q in rows(archive, 'Bodenarten')}
    # Use the actual field outline, not the price/owner/savegame overlays. No residential lots.
    plots, clipped = {}, set()
    flur = obj(archive, 'stand31/flur')
    drills = []
    for num, town, lot, name, x, z, ring, crop, area, *extra in flur['flur30']:
        # motor29.js sownTile. Retain the complete field on the boundary so the
        # canvas clips the outer ring and any holes consistently.
        spec = flur['drill39'].get(str(num))
        if spec and ring and crop != 'GRAPE':
            rings = [[point(px, pz) for px, pz in path] for path in [ring, *extra[4]] if path]
            if any(max(map(abs, p)) <= META['halfMapSizeM'] for p in rings[0]):
                drills.append([*spec, rings])
        if not inside(point(x, z)) or not ring or not crop or str(num) not in soils:
            continue
        pts = [point(px, pz) for px, pz in ring]
        rings = [pts] + [[point(px, pz) for px, pz in hole] for hole in extra[4]]
        if any(len(r) < 3 or not all(inside(p) for p in r) for r in rings):
            clipped.add(num)
            continue
        row = plots.setdefault(
            num, [num, name, town, lot, *point(x, z), crop, area, soils[str(num)], [], extra[6]]
        )
        row[9].extend(rings)
    fields = [q for n, q in plots.items() if n not in clipped]
    data = {'spots': landmarks(archive, live), 'streets': streets, 'houses': houses, 'fields': fields}
    assert len(streets) > 160 and len(houses) > 300 and len(fields) > 450
    print({k: len(v) for k, v in data.items()}, sorted({q[6] for q in fields}))
    write('map.json', data)
    write('drills.json', drills)


def plantings(archive):
    bounds = obj(archive, 'stand32/rand')
    hedges, edges = [], []
    for _, style, x, z, a, b, _, kind, height, *_ in bounds['rand35']:
        start, end = point(x, z), point(a, b)
        if not inside(start) or not inside(end):
            continue
        if style == 0:
            hedges.append([[start, end], 0.84, height, 0])
        else:
            edges.append([*start, *end, kind, height])
    measurements = {int(q['Streifen']): q for q in rows(archive, 'Heckenprobe')}
    # Position lines only. Hedge meshes, UVs and textures in hecke30 are not distributed.
    anchors = obj(archive, 'stand30/hecken')['hecke30']['rows']
    village = source(archive, 'stand32/hecken-ort.js').split('rows.push(...')[1]
    anchors += json.JSONDecoder().raw_decode(village)[0]
    for num, _, line in anchors:
        pts = [point(x, z) for x, _, z in line]
        if len(pts) < 2 or not all(inside(p) for p in pts):
            continue
        m = measurements.get(num, {})
        wild = int(m.get('Ort') == 'Feldhecke')
        width = float(m.get('Breite im Viewer m', 0.85))
        height = float(m.get('Zielhöhe m', 1.35))
        # One straight bay per line is sufficient on collinear stretches.
        clean = []
        for p in pts:
            if len(clean) >= 2:
                (x, z), (a, b) = clean[-2:]
                if abs((a - x) * (p[1] - z) - (b - z) * (p[0] - x)) < 0.045:
                    clean.pop()
            clean.append(p)
        hedges.append([clean, width, height, wild])
    plants = [
        [*point(x, z), k, round(h, 2)]
        for x, z, k, h in obj(archive, 'stand32/gruen')['dorfNeu']
        if inside(point(x, z))
    ]
    print(len(hedges), 'hedges,', len(edges), 'fences/walls,', len(plants), 'planting points')
    write('garden.json', {'hedges': hedges, 'edges': edges, 'plants': plants})


def courtyard(archive):
    # The plan is in metres relative to the centre of the machine hall. Extract
    # only the boundaries needed by the vehicle and camera collision system.
    page = archive.read('Daten/Kindenheim-Starthof/index.html').decode('utf-8-sig')
    data = json.JSONDecoder().raw_decode(page.split('const data=', 1)[1])[0]
    plan = data['plan']

    def paths(key):
        result = []
        for part in plan[key].split('M')[1:]:
            points = [[float(v) for v in pair.split(',')] for pair in part.rstrip('Z').split()]
            if len(points) > 2 and points[-1] == points[0]:
                points.pop()
            assert len(points) >= 2 and all(len(p) == 2 and max(map(abs, p)) < 64 for p in points)
            result.append(points)
        return result

    geo = {key: paths(key)[0] for key in ('west', 'hinten', 'oben', 'park', 'front', 'zaun')}
    write('farm.json', geo)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip', type=Path)
    with ZipFile(parser.parse_args().zip) as archive:
        assert obj(archive, 'version86')['seq'] == 208
        atlas(archive)
        plantings(archive)
        courtyard(archive)
