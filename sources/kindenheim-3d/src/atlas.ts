import './atlas.css';
import * as THREE from 'three';
import atlasUrl from './atlas/map.json?url';
import { isFormControlTarget, type CameraRig } from './camera';
import { resolveAssetUrl } from './url';
import type { TerrainSystem } from './terrain';

type Point = [number, number];
type Vec = [number, number, number];
type Data = {
  spots: [string, string, number, number, number | null, number, number, number | null, number][];
  houses: [string, number, number][];
  streets: [string, string, number, number, number][];
  fields: [number, string, string, string, number, number, string, number, string, Point[][], number][];
};
type Target = {
  id: string;
  name: string;
  detail: string;
  x: number;
  z: number;
  tab: number;
  camera?: [Vec, Vec, number];
  rings?: Point[][];
  heading?: number;
};
type Context = {
  map: TerrainSystem;
  scene: THREE.Scene;
  rig: CameraRig;
  available: () => boolean;
  tractor: () => Point;
  drive: (atFarm: boolean) => void;
  setFlying: (flying: boolean) => void;
  error: () => void;
};
const crops: Record<string, string> = {
  BARLEY: 'Gerste',
  CANOLA: 'Raps',
  GRAPE: 'Reben',
  GRASS: 'Grünland',
  MAIZE: 'Mais',
  OAT: 'Hafer',
  SUGARBEET: 'Zuckerrüben',
  SUNFLOWER: 'Sonnenblumen',
  WHEAT: 'Weizen',
};
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/([aou])e/g, '$1')
    .replace(/strasse/g, 'str')
    .replace(/[^a-z0-9]/g, '');
const labels = ['Flugziele', 'Straßenblicke', 'Adressen', 'Felder'];
const colors = ['#ffda88', '#93e8ff', '#ffd0b6', '#b0f69d'];

function makeTargets(data: Data, map: TerrainSystem): Target[][] {
  const height = (x: number, z: number) => map.getTerrainHeight(x, z);
  const spots: Target[] = data.spots.map(([key, name, ex, ez, ey, x, z, ty, fov], i) => {
    const h = height(x, z);
    let eye: Vec = [ex, ey ?? h + Math.hypot(ex - x, ez - z) * 0.88, ez];
    let aim: Vec = [x, Math.max(h + 1, ty ?? h + 2), z];
    // Aim at the workbench, not at the older LS25 floor datum.
    if (key === 'hof2') {
      eye = [-260.75, 74.18, 393.05];
      aim = [-260.77, 73.46, 399.63];
    }
    if (key === 'hof3') {
      eye[1] = height(ex, ez) + 2.4;
      aim[1] = height(x, z) + 2.1;
    }
    // Our riparian woodland is taller than the viewer's. Frame the bridge and clear the canopy.
    if (key === 'bach3') {
      x = -317.3;
      z = 210.8;
      name = 'Kinderbach · Brücke an der Triftstraße';
      const deck = height(-315.88, 201.6);
      eye = [-314.6, deck + 4, 191];
      aim = [x, deck + 1, z];
    }
    if (['dorf47', 'dorf23', 'dorf49'].includes(key)) {
      eye = [x + (ex - x) * 1.6, h + 73, z + (ez - z) * 1.6];
      aim[1] = h + 5;
    }
    if (key === 'dorf55') eye[1] += 18;
    if (key === 'dorf13') eye[1] += 115;
    if (key === 'dorf51') name = 'Judenberg von oben';
    return {
      id: key === 'hof' ? 'starthof' : key,
      name,
      x,
      z,
      tab: 0,
      camera: [eye, aim, fov],
      detail: key.startsWith('hof') ? 'Raiffeisenstraße 47' : 'Rundflug · ' + (i + 1) + ' / ' + data.spots.length,
    };
  });
  const sequence = new Map<string, number>();
  const streets = data.streets.map(([id, name, x, z, heading]) => {
    const seq = (sequence.get(name) ?? 0) + 1;
    sequence.set(name, seq);
    return {
      id,
      name,
      x,
      z,
      heading,
      tab: 1,
      detail: 'Straßenblick ' + seq + ' · ' + Math.round((heading + 360) % 360) + '°',
    };
  });
  const landmarkNames: Record<string, string> = {
    'Hauptstraße 58': 'Martinskirche',
    'Hauptstraße 77': 'Rathaus · Historisches Gemeindehaus',
    'Hauptstraße 44': 'Weingut Raspfambert',
    'Hauptstraße 107': 'Winzerhof',
    'Raiffeisenstraße 16': 'Maschinenhof',
  };
  const houses = data.houses.map(([name, x, z]) => ({
    id: 'haus-' + norm(name),
    name,
    x,
    z,
    tab: 2,
    detail: landmarkNames[name] ?? 'Kindenheim · Hausansicht',
  }));
  houses.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  const fields = data.fields.map(([num, title, town, lot, x, z, crop, area, soil, rings, rows]) => ({
    id: 'feld-' + num,
    name: (title || town) + ' · ' + num,
    tab: 3,
    x,
    z,
    rings,
    detail: [
      town + (lot ? ' ' + lot : ''),
      crops[crop],
      (area / 10000).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' ha',
      soil,
      rows ? rows + ' Rebzeilen' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  }));
  return [spots, streets, houses, fields];
}

function pointInRings(x: number, z: number, rings: Point[][]) {
  let inside = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [u, v] = ring[i],
        [a, b] = ring[j];
      if (v > z !== b > z && x < ((a - u) * (z - v)) / (b - v) + u) inside = !inside;
    }
  return inside;
}

export function installAtlas(ctx: Context) {
  const dialog = byId<HTMLDialogElement>('atlas'),
    input = byId<HTMLInputElement>('atlas-query');
  const results = byId('atlas-results'),
    count = byId('atlas-count'),
    controls = byId('atlas-flight');
  const hud = byId('hud'),
    canvas = byId<HTMLCanvasElement>('atlas-canvas'),
    brush = canvas.getContext('2d')!;
  const tabs = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-tab]'));
  const ortho = new Image(),
    half = ctx.map.halfSizeM;
  let tabsData: Target[][] = [],
    all: Target[] = [],
    filtered: Target[] = [],
    tab = 0;
  let active: Target | undefined, hover: Target | undefined, request: Promise<void> | undefined;
  let path: THREE.LineSegments | undefined;
  let zoom = 1,
    cx = 0,
    cz = 0,
    scale = 1,
    w = 0,
    h = 0,
    serial = 0;
  const toScreen = (x: number, z: number): Point => [w / 2 + (x - cx) * scale, h / 2 + (z - cz) * scale];
  const fromScreen = (x: number, y: number): Point => [cx + (x - w / 2) / scale, cz + (y - h / 2) / scale];
  const setHash = (hash = '') =>
    history.replaceState(null, '', location.pathname + location.search + (hash ? '#' + hash : ''));
  const isAtlasHash = () => /^#(karte($|\/)|starthof$)/.test(location.hash);
  function close() {
    serial++;
    if (dialog.open) dialog.close();
    if (location.hash === '#karte') setHash();
  }
  function clearLine() {
    if (!path) return;
    ctx.scene.remove(path);
    path.geometry.dispose();
    (path.material as THREE.Material).dispose();
    path = undefined;
  }
  function leave() {
    close();
    if (isAtlasHash()) setHash();
    clearLine();
    if (active) ctx.setFlying(false);
    active = undefined;
    hud.classList.remove('atlas-active');
    controls.hidden = true;
  }
  function drive(atFarm: boolean) {
    leave();
    ctx.drive(atFarm);
  }
  function fieldPose(t: Target): [Vec, Vec, number] {
    const verts: number[] = [],
      box = new THREE.Box2();
    for (const ring of t.rings!) {
      let [ax, az] = ring.at(-1)!;
      for (const [bx, bz] of ring) {
        box.expandByPoint(new THREE.Vector2(bx, bz));
        const steps = Math.ceil(Math.hypot(ax - bx, az - bz) / 3);
        for (let i = 0; i < steps; i++)
          for (const j of [i, i + 1]) {
            const x = ax + ((bx - ax) * j) / steps,
              z = az + ((bz - az) * j) / steps;
            verts.push(x, ctx.map.getRenderedSurfaceHeight(x, z) + 0.4, z);
          }
        ax = bx;
        az = bz;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    path = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0xffe185, depthTest: false, depthWrite: false, transparent: true })
    );
    path.name = 'Feldgrenze';
    path.renderOrder = 10;
    ctx.scene.add(path);
    const { x, y: z } = box.getCenter(new THREE.Vector2()),
      size = box.getSize(new THREE.Vector2());
    const r = Math.max(42, size.x / ctx.rig.camera.aspect, size.y) * 1.32,
      y = ctx.map.getTerrainHeight(x, z);
    return [[x, y + r, z + r * 0.39], [x, y, z], 56];
  }
  function pose(t: Target): [Vec, Vec, number] {
    if (t.camera) return t.camera;
    if (t.rings) return fieldPose(t);
    const { x, z, heading } = t,
      y = ctx.map.getTerrainHeight(x, z);
    if (heading !== undefined) {
      const a = (heading * Math.PI) / 180,
        tx = x + Math.sin(a) * 17,
        tz = z - Math.cos(a) * 17;
      return [[x, y + 2.55, z], [tx, ctx.map.getTerrainHeight(tx, tz) + 2.04, tz], 68];
    }
    if (t.name === 'Hauptstraße 58') return [[14, 91, -18], [-31, 77, -68], 53];
    if (t.name === 'Hauptstraße 77') return [[9, 78, -70], [x, y + 6, z], 53];
    return [[x - 12, y + 27, z + 22], [x, y + 3, z], 50];
  }
  function visit(t: Target, instant = false) {
    if (!ctx.available()) return;
    close();
    clearLine();
    const [eye, aim, fov] = pose(t);
    const previous = active;
    active = t;
    tab = t.tab;
    ctx.setFlying(true);
    hud.classList.add('atlas-active');
    controls.hidden = false;
    byId('atlas-view').textContent = t.name;
    byId('atlas-detail').textContent = t.detail;
    byId('atlas-drive').hidden = !(t.id === 'starthof' || t.id.startsWith('hof'));
    setHash(t.id === 'starthof' ? 'starthof' : 'karte/' + t.id);
    // Do not fly through a wall when entering the workshop or passing between street views.
    const cut =
      instant ||
      t.tab === 1 ||
      t.id === 'hof2' ||
      previous?.id === 'hof2' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    ctx.rig.flyTo(eye, aim, cut ? 0 : 0.94, fov, 48);
  }
  function step(dir: number) {
    if (!active) return;
    const entries = tabsData[active.tab],
      n = entries.indexOf(active);
    visit(entries[(n + dir + entries.length) % entries.length]);
  }
  const pins = new Map<Target, Point>();
  function layoutPins() {
    pins.clear();
    // Offset coincident cameras in screen space only. Leader lines retain the exact map location.
    for (const t of filtered) {
      if (t.tab !== 0) continue;
      const [x, y] = toScreen(t.x, t.z);
      if (x < 0 || x > w || y < 0 || y > h) continue;
      for (let j = 0; j < 125; j++) {
        const angle = j * 2.39996,
          r = 6.9 * Math.sqrt(j);
        const u = x + r * Math.sin(angle),
          v = y + r * Math.cos(angle);
        if (u < 11 || u > w - 11 || v < 11 || v > h - 21 || (u > w - 54 && v < 138)) continue;
        if ([...pins.values()].some(([a, b]) => Math.hypot(u - a, v - b) < 21)) continue;
        pins.set(t, [u, v]);
        if (r > 12) {
          brush.strokeStyle = '#1f2c20c9';
          brush.lineWidth = 1.5;
          brush.beginPath();
          brush.moveTo(x, y);
          brush.lineTo(u, v);
          brush.stroke();
        }
        break;
      }
    }
  }
  function draw() {
    if (!dialog.open || !canvas.clientWidth) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    brush.setTransform(dpr, 0, 0, dpr, 0, 0);
    brush.fillStyle = '#21322b';
    brush.fillRect(0, 0, w, h);
    scale = (Math.min(w, h) * zoom) / (half * 2);
    cx = THREE.MathUtils.clamp(cx, -half + half / zoom, half - half / zoom);
    cz = THREE.MathUtils.clamp(cz, -half + half / zoom, half - half / zoom);
    const [u, v] = toScreen(-half, -half),
      side = half * scale * 2;
    if (ortho.naturalWidth) brush.drawImage(ortho, u, v, side, side);
    brush.fillStyle = 'rgba(6,23,19,.24)';
    brush.fillRect(u, v, side, side);
    layoutPins();
    const selected = hover ?? active;
    const mark = (t: Target, hi: boolean) => {
      const [x, y] = pins.get(t) ?? toScreen(t.x, t.z);
      brush.fillStyle = hi ? '#fff' : colors[t.tab];
      brush.strokeStyle = hi ? '#ffcd68' : '#122621';
      brush.lineWidth = hi ? 2.5 : 1.6;
      if (t.rings) {
        brush.beginPath();
        for (const ring of t.rings) {
          ring.forEach(([a, b], i) => {
            if (!i) brush.moveTo(...toScreen(a, b));
            else brush.lineTo(...toScreen(a, b));
          });
          brush.closePath();
        }
        brush.strokeStyle = hi ? '#ffe174' : '#daf7caba';
        brush.lineWidth = hi ? 2.5 : 1;
        brush.fillStyle = hi ? '#fcc85580' : '#90e9a428';
        brush.fill('evenodd');
        brush.stroke();
        return;
      }
      if (x < 0 || x > w || y < 0 || y > h) return;
      const label = t.tab === 0,
        radius = label ? (hi ? 13 : 10) : hi ? 8 : Math.min(5, 2.4 + zoom * 0.4);
      brush.beginPath();
      brush.arc(x, y, radius, 0, Math.PI * 2);
      brush.fill();
      brush.stroke();
      if (label) {
        brush.textAlign = 'center';
        brush.textBaseline = 'middle';
        brush.font = '750 10px system-ui';
        brush.fillStyle = '#101e16';
        brush.fillText(String(tabsData[0].indexOf(t) + 1), x, y + 0.4);
      }
    };
    for (const t of filtered) if (t !== selected) mark(t, false);
    if (selected && filtered.includes(selected)) mark(selected, true);
    const [tx, ty] = toScreen(...ctx.tractor());
    brush.beginPath();
    brush.arc(tx, ty, 5.4, 0, Math.PI * 2);
    brush.fillStyle = '#2cd8a3';
    brush.fill();
    brush.lineWidth = 2;
    brush.strokeStyle = '#fff';
    brush.stroke();
    byId('atlas-hover').textContent = hover?.name ?? '';
  }
  function focusTarget(t?: Target) {
    hover = t;
    draw();
  }
  function refresh() {
    if (!tabsData.length) return;
    const query = norm(input.value),
      scope = query ? all : tabsData[tab];
    filtered = query ? scope.filter((t) => norm(t.name + t.detail + t.id).includes(query)) : scope;
    if (query) {
      const priority = (t: Target) =>
        norm(t.id) === query || norm(t.name) === query ? 2 : t.tab === 3 && t.id.slice(5) === query ? 1 : 0;
      filtered.sort((a, b) => priority(b) - priority(a));
    }
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === tab && !query)));
    count.textContent = filtered.length + ' ' + (query ? 'Treffer' : labels[tab]);
    results.replaceChildren();
    results.scrollTop = 0;
    hover = undefined;
    const list = document.createDocumentFragment();
    for (const [i, t] of filtered.entries()) {
      const btn = document.createElement('button'),
        number = document.createElement('i');
      number.textContent = String(t.tab === 0 ? tabsData[0].indexOf(t) + 1 : t.tab === 3 ? t.id.slice(5) : i + 1);
      const text = document.createElement('span'),
        small = document.createElement('small');
      text.textContent = t.name;
      small.textContent = t.detail;
      text.append(small);
      btn.append(number, text);
      btn.setAttribute('aria-current', String(t === active));
      btn.onclick = () => visit(t);
      btn.onfocus = () => focusTarget(t);
      btn.onpointerenter = (e) => {
        if (e.pointerType !== 'touch') focusTarget(t);
      };
      list.append(btn);
    }
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Kein Treffer. Probiere „Triftstraße 3“ oder „Feld 949“.';
      list.append(empty);
    }
    results.append(list);
    byId('atlas-note').textContent =
      tab === 3
        ? 'Grenzen, Boden und Anbau nach Jonnys Spielkarte.'
        : 'Ziel wählen und losfliegen. Der grüne Punkt zeigt deinen Traktor.';
    draw();
  }
  function ensureData() {
    return (request ??= fetch(atlasUrl)
      .then(async (response) => {
        if (!response.ok) throw new Error('Karte fehlt');
        tabsData = makeTargets(await response.json(), ctx.map);
        all = tabsData.flat();
      })
      .catch((err) => {
        request = undefined;
        throw err;
      }));
  }
  async function open(id?: string) {
    if (!ctx.available()) return;
    const current = ++serial;
    if (!id) {
      dialog.showModal();
      if (!ortho.src) ortho.src = resolveAssetUrl('data/terrain/orthophoto.jpg');
      input.value = '';
      if (!tabsData.length) count.textContent = 'Lade Kartendaten …';
      if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
      else byId('atlas-close').focus({ preventScroll: true });
    }
    try {
      await ensureData();
    } catch {
      if (current === serial) {
        leave();
        ctx.error();
      }
      return;
    }
    if (current !== serial) return;
    if (id) {
      const target = all.find((t) => t.id === id);
      if (target) visit(target, true);
      else {
        leave();
        ctx.error();
      }
    } else {
      refresh();
      results.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    }
  }
  function route() {
    if (location.hash === '#karte') void open();
    else if (location.hash === '#starthof') void open('starthof');
    else if (location.hash.startsWith('#karte/')) void open(location.hash.slice(7));
    else if (active || dialog.open) leave();
  }
  function hit(px: number, py: number) {
    const [x, z] = fromScreen(px, py);
    let best: Target | undefined,
      closest = 22;
    for (const t of filtered) {
      if (t.rings && pointInRings(x, z, t.rings)) return t;
      const pos = pins.get(t);
      const d = pos ? Math.hypot(px - pos[0], py - pos[1]) : Math.hypot(x - t.x, z - t.z) * scale;
      if (d < closest) {
        closest = d;
        best = t;
      }
    }
    return best;
  }
  function zoomBy(factor: number, x = w / 2, y = h / 2) {
    const [wx, wz] = fromScreen(x, y),
      before = zoom;
    zoom = THREE.MathUtils.clamp(zoom * factor, 1, 16);
    cx += (wx - cx) * (1 - before / zoom);
    cz += (wz - cz) * (1 - before / zoom);
    draw();
  }
  let drag: { x: number; y: number; cx: number; cz: number; id: number; moved: boolean } | undefined;
  canvas.onpointerdown = (e) => {
    if (drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.offsetX, y: e.offsetY, cx, cz, id: e.pointerId, moved: false };
  };
  canvas.onpointermove = (e) => {
    if (!drag) {
      focusTarget(hit(e.offsetX, e.offsetY));
      return;
    }
    if (e.pointerId !== drag.id) return;
    const dx = e.offsetX - drag.x,
      dy = e.offsetY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) {
      cx = drag.cx - dx / scale;
      cz = drag.cz - dy / scale;
      focusTarget();
    }
  };
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const t = drag.moved ? undefined : hit(e.offsetX, e.offsetY);
    drag = undefined;
    if (t) visit(t);
  };
  canvas.onlostpointercapture = () => {
    drag = undefined;
  };
  canvas.onpointerleave = () => focusTarget();
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.35 : 1 / 1.35, e.offsetX, e.offsetY);
    },
    { passive: false }
  );
  byId('atlas-in').onclick = () => zoomBy(1.7);
  byId('atlas-out').onclick = () => zoomBy(1 / 1.7);
  byId('atlas-reset').onclick = () => {
    zoom = 1;
    cx = cz = 0;
    draw();
  };
  new ResizeObserver(draw).observe(canvas);
  ortho.onload = draw;
  ortho.onerror = () => {
    byId('atlas-note').textContent = 'Das Luftbild fehlt. Die Ziele sind über die Liste erreichbar.';
  };
  tabs.forEach(
    (b, i) =>
      (b.onclick = () => {
        tab = i;
        input.value = '';
        refresh();
      })
  );
  results.onpointerleave = () => focusTarget();
  byId('btn-atlas').onclick = () => void open();
  byId('atlas-start').onclick = byId('atlas-drive').onclick = () => drive(true);
  byId('atlas-back').onclick = () => drive(false);
  byId('atlas-prev').onclick = () => step(-1);
  byId('atlas-next').onclick = () => step(1);
  byId('atlas-reopen').onclick = () => void open();
  byId('atlas-close').onclick = close;
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dialog.onclick = (e) => {
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom))
      close();
  };
  input.oninput = refresh;
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && filtered[0]) {
      e.preventDefault();
      visit(filtered[0]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      results.querySelector('button')?.focus();
    }
  };
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || isFormControlTarget(e.target) || !ctx.available()) return;
    if (e.code === 'KeyK') {
      e.preventDefault();
      void open();
    }
    if (active && e.code === 'Escape') {
      e.preventDefault();
      drive(false);
    }
  });
  // Close the atlas before the courtyard's own hash listener checks whether it can open.
  window.addEventListener(
    'hashchange',
    () => {
      if (location.hash === '#jonny') leave();
    },
    true
  );
  window.addEventListener('hashchange', route);
  route();
  return {
    leave,
    get open() {
      return dialog.open;
    },
    get flying() {
      return !!active;
    },
  };
}
