/* Über mich: Lampe im Dunkeln, Getriebe, Generator, Halteprobe, Rauschen->Entscheidung, Drehkarten. */
import { createRenderer, Scene, Camera, Mesh, material, box, cylinder, torus, extrude, merge, transform } from '../lib/gl.js';

export default function (root, bx) {
  for (const part of [hero, gearbox, maker, grit, quote, cards]) {
    try { part(root, bx); } catch (err) { console.error(`[about ${part.name}] ${err?.stack || err}`); }
  }
}

const TAU = Math.PI * 2;

/* ================================================================ Kopf: Der Zeiger ist eine Lampe */
function hero(root, bx) {
  const { $, $$, env, clamp, damp, rand } = bx;
  const el = $('.about-hero', root), photo = $('.about-photo', el), img = $('img', photo), cv = $('.about-dust', el);
  const h1 = $('.about-h1', el), hint = $('.about-hint', el), roles = $$('.about-role', el);
  const HUES = { warm: [255, 214, 160], lime: [194, 249, 112], cyan: [99, 227, 255], red: [255, 96, 80] };

  const hue = [...HUES.warm];
  let want = HUES.warm, locked = null;
  const L = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0, idle: 99, core: 0, R: 420, placed: false };
  const geo = { w: 0, h: 0, top: 0, fx: 0, fy: 0, hx: 0, hy: 0, small: false };
  hint.textContent = env.coarse ? 'Licht antippen oder ziehen' : 'Die Maus ist Ihre Lampe';
  if (!env.coarse) el.classList.add('is-lamp');

  const layout = () => {
    const w = el.clientWidth, h = el.clientHeight;
    const pw = photo.clientWidth, ph = photo.clientHeight;
    if (!w || !h || !pw || !ph) return;
    const scale = Math.max(pw / 1774, ph / 887);
    const [px, py] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    Object.assign(geo, {
      w, h, small: w < 760, top: photo.offsetTop,
      fx: (pw - 1774 * scale) * px + 1150 * scale,
      fy: photo.offsetTop + (ph - 887 * scale) * py + 285 * scale,
      hx: h1.getBoundingClientRect().left - el.getBoundingClientRect().left + h1.clientWidth * 0.4,
      hy: h1.getBoundingClientRect().top - el.getBoundingClientRect().top + h1.clientHeight * 0.5,
    });
    L.R = w < 760 ? Math.max(250, w * 0.74) : clamp(Math.min(w, h) * 0.56, 340, 640);
    if (!L.placed) { L.x = L.tx = geo.fx; L.y = L.ty = geo.fy; L.placed = true; }
  };

  /* Staubteilchen (normierte Koordinaten) */
  const COUNT = env.coarse || innerWidth < 760 ? 260 : 680;
  const dust = Array.from({ length: COUNT }, (_, i) => {
    const bokeh = i % 46 === 0;
    return { x: Math.random(), y: Math.random(), z: bokeh ? 1 : Math.pow(Math.random(), 1.7) * 0.85 + 0.15, bokeh, vx: 0, vy: 0, p: rand(0, TAU), s: rand(0.3, 1) };
  });
  const makeSprite = ([r, g, b], soft) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    const mix = (v) => Math.round(v + (255 - v) * 0.45);
    if (soft) {
      gr.addColorStop(0, `rgba(${r},${g},${b},.55)`); gr.addColorStop(0.75, `rgba(${r},${g},${b},.4)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    } else {
      gr.addColorStop(0, `rgba(${mix(r)},${mix(g)},${mix(b)},1)`); gr.addColorStop(0.3, `rgba(${r},${g},${b},.85)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    }
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
  };
  const sprites = new Map(Object.values(HUES).map((c) => [c, [makeSprite(c, false), makeSprite(c, true)]]));

  const canvas = bx.fit(cv, () => layout());
  new ResizeObserver(layout).observe(el);
  document.fonts?.ready.then(layout);
  layout();

  const aim = (e) => {
    const r = el.getBoundingClientRect();
    L.tx = e.clientX - r.left; L.ty = e.clientY - r.top; L.idle = 0;
    L.overUi = !!e.target.closest('a, button');
  };
  el.addEventListener('pointermove', aim);
  el.addEventListener('pointerdown', aim);
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') L.idle = 1.6; });

  const paintRoles = () => roles.forEach((b) => b.setAttribute('aria-pressed', String(locked === b.dataset.hue)));
  const show = (name) => { want = HUES[name] || HUES.warm; el.dataset.hue = name || ''; el.style.setProperty('--hue', want.join(' ')); };
  for (const b of roles) {
    const h = b.dataset.hue;
    b.addEventListener('pointerenter', () => show(h));
    b.addEventListener('focus', () => show(h));
    b.addEventListener('pointerleave', () => show(locked));
    b.addEventListener('blur', () => show(locked));
    b.addEventListener('click', (e) => {
      locked = locked === h ? null : h; paintRoles(); show(locked);
      bx.sfx('pop');
      const r = b.getBoundingClientRect();
      bx.burst(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2, { color: `rgb(${HUES[h]})`, count: 16, power: 0.7 });
    });
  }

  let auto = 0;
  bx.loop(el, (dt, t) => {
    const { w, h } = geo;
    if (!w) { layout(); return; }
    L.idle += dt;
    const user = L.idle < 3.2;
    if (!user && !env.reducedMotion) {
      auto += dt;
      const k = 0.5 - 0.5 * Math.cos(auto * 0.36);
      const toX = geo.small ? w * 0.3 : Math.max(w * 0.2, geo.hx), toY = geo.small ? geo.hy : h * 0.68;
      L.tx = geo.fx + (toX - geo.fx) * k + Math.sin(auto * 0.93) * w * 0.035;
      L.ty = geo.fy + (toY - geo.fy) * k + Math.sin(auto * 0.71) * h * 0.035;
    }
    const lambda = user ? 16 : 1.6;
    const ox = L.x, oy = L.y;
    L.x = damp(L.x, L.tx, lambda, dt); L.y = damp(L.y, L.ty, lambda, dt);
    const mvx = L.x - ox, mvy = L.y - oy;
    for (let i = 0; i < 3; i++) hue[i] = damp(hue[i], want[i], 9, dt);
    const rgb = `${hue[0] | 0},${hue[1] | 0},${hue[2] | 0}`;

    /* Lampe aufs Foto, leichte Parallaxe, Schatten der Überschrift */
    const flick = env.reducedMotion ? 1 : 1 + Math.sin(t * 11) * 0.006 + Math.sin(t * 27) * 0.004;
    const parX = env.reducedMotion ? 0 : -(L.x / w - 0.5) * 16, parY = env.reducedMotion ? 0 : -(L.y / h - 0.5) * 10;
    L.px = damp(L.px, parX, 4, dt); L.py = damp(L.py, parY, 4, dt);
    photo.style.translate = `${L.px.toFixed(1)}px ${L.py.toFixed(1)}px`;
    photo.style.setProperty('--lx', `${(L.x - L.px).toFixed(1)}px`);
    photo.style.setProperty('--ly', `${(L.y - L.py - geo.top).toFixed(1)}px`);
    photo.style.setProperty('--lr', `${(L.R * flick).toFixed(0)}px`);
    h1.style.setProperty('--sx', `${clamp((geo.hx - L.x) * 0.04, -26, 26).toFixed(1)}px`);
    h1.style.setProperty('--sy', `${clamp((geo.hy - L.y) * 0.04, -22, 26).toFixed(1)}px`);

    /* Licht und Staub */
    const { ctx } = canvas, cw = canvas.w, ch = canvas.h;
    if (!cw) return;
    ctx.clearRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = 'lighter';
    const R = L.R;
    let g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, R * 0.95);
    g.addColorStop(0, `rgba(${rgb},${locked || want !== HUES.warm ? 0.26 : 0.13})`); g.addColorStop(0.45, `rgba(${rgb},${locked || want !== HUES.warm ? 0.1 : 0.045})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(L.x - R, L.y - R, R * 2, R * 2);

    const [dot, bok] = sprites.get(want);
    for (const p of dust) {
      let x = p.x * cw, y = p.y * ch;
      const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy);
      if (!env.reducedMotion) {
        if (d < R * 0.42) { const f = (1 - d / (R * 0.42)) * p.z * 0.9; p.vx += mvx * f; p.vy += mvy * f; }
        const k = Math.exp(-2.4 * dt); p.vx *= k; p.vy *= k;
        x += (Math.sin(t * 0.35 + p.p) * 7 * p.z + p.vx * 5) * dt;
        y += (-(5 + 11 * p.z) * p.s + Math.cos(t * 0.5 + p.p * 2) * 5 + p.vy * 5) * dt;
        p.x = (x / cw + 1) % 1; p.y = (y / ch + 1) % 1;
      }
      const lit = d < R ? Math.pow(1 - d / R, 1.5) : 0;
      const tw = 0.72 + 0.28 * Math.sin(t * 2.6 * p.s + p.p);
      const a = (p.bokeh ? lit * 0.34 + 0.012 : lit * 1.15 * p.z + 0.07 * p.z) * tw;
      if (a < 0.018) continue;
      const size = p.bokeh ? 16 + p.s * 30 : 2 + p.z * p.z * 6.5 * (0.6 + p.s * 0.6);
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(p.bokeh ? bok : dot, x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    /* Die Lampe selbst: nur solange jemand sie führt */
    L.core = damp(L.core, user && !L.overUi ? 1 : 0, 10, dt);
    if (L.core > 0.02) {
      const c = L.core;
      g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, 46);
      g.addColorStop(0, `rgba(255,255,255,${0.95 * c})`); g.addColorStop(0.12, `rgba(${rgb},${0.7 * c})`); g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.x, L.y, 46, 0, TAU); ctx.fill();
      g = ctx.createLinearGradient(L.x - 190, 0, L.x + 190, 0);
      g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.5, `rgba(${rgb},${0.45 * c})`); g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.fillRect(L.x - 190, L.y - 0.7, 380, 1.4);
      ctx.strokeStyle = `rgba(${rgb},${0.55 * c})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(L.x, L.y, 24, t * 0.8, t * 0.8 + TAU * 0.72); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  });
}

/* ================================================================ Verstehen: Getriebe zusammensetzen */
function gearbox(root, bx) {
  const { $, env, clamp, damp, lerp } = bx;
  const stage = $('.about-gear', root), view = $('.about-view', stage), cv = $('canvas', view);
  const status = $('.about-status', stage), tip = $('.about-tip', stage), button = $('.about-gear-next', stage);
  const MOD = 0.09, DEPTH = 0.26, FOV = 34, TILT = 0.24, YAW = -0.13;

  const DEFS = [
    { N: 12, slot: [-2.05, 1.95], color: '#8ba297', hub: '#c2f970', fixed: true },
    { N: 22, slot: [-0.663, 1.303], color: '#c2f970', hub: '#eef3ea', tray: [1.72, -1.82] },
    { N: 13, slot: [0.544, 2.315], color: '#63e3ff', hub: '#eef3ea', tray: [-0.02, -2.28] },
    { N: 20, slot: [1.855, 1.618], color: '#ffc04d', hub: '#eef3ea', tray: [-1.76, -1.84] },
    { N: 12, slot: [1.605, 0.2], color: '#8ba297', hub: '#ff5141', fixed: true },
  ];
  const radii = (N) => {
    const rp = (MOD * N) / 2, rr = rp - MOD * 1.12;
    return { rp, ro: rp + MOD * 0.92, rr, ri: rr - Math.max(0.085, rr * 0.19) };
  };
  const polar = (N, f, r) => [Math.cos((f * TAU) / N) * r, Math.sin((f * TAU) / N) * r];
  const tooth = (N, i) => {
    const R = radii(N);
    return [[-0.5, R.rr], [-0.3, R.rr], [-0.22, R.rp], [-0.13, R.ro], [0.13, R.ro], [0.22, R.rp], [0.3, R.rr]].map(([f, r]) => polar(N, i + f, r));
  };

  const gears = DEFS.map((d, i) => ({
    ...d, ...radii(d.N), i, placed: !!d.fixed, angle: 0, landing: false, pop: 0,
    pos: d.fixed ? [...d.slot, 0] : [...d.tray, 0.12],
    spin: d.fixed ? 0 : (i * 1.7) % 1,
  }));

  /* Zahneingriff: Winkel von Rad i aus Winkel von Rad i-1 */
  const meshAngle = (i, prev) => {
    const a = gears[i - 1], b = gears[i];
    const phi = Math.atan2(b.slot[1] - a.slot[1], b.slot[0] - a.slot[0]);
    const pa = (phi - prev) / (TAU / a.N);
    return phi + Math.PI - (0.5 - pa) * (TAU / b.N);
  };
  const chain = [0];
  for (let i = 1; i < gears.length; i++) chain[i] = meshAngle(i, chain[i - 1]);
  gears.forEach((g) => { g.angle = g.fixed ? chain[g.i] : g.spin; });

  let drive = 0, running = false, boost = 0, grab = null, hover = -1, hintT = 0, focus = -1, focusT = 0;
  let flash = 0;
  const loose = gears.filter((g) => !g.fixed);
  const count = () => loose.filter((g) => g.placed).length;
  const paint = () => {
    status.textContent = running ? 'Getriebe läuft' : `Getriebe steht · ${count()} von 3`;
    button.textContent = running || count() === 3 ? 'Neu zerlegen' : 'Teil einsetzen';
    tip.textContent = running ? 'Alles greift ineinander.' : 'Räder auf ihre Ringe ziehen';
    stage.classList.toggle('is-running', running);
  };

  /* ---------- Ansicht: WebGL, sonst flache 2D-Zeichnung ---------- */
  const R = createRenderer(cv);
  const view3d = R ? make3d() : make2d();

  function gearGeometry(g) {
    const parts = [];
    for (let i = 0; i < g.N; i++) {
      parts.push(extrude([polar(g.N, i - 0.5, g.ri), ...tooth(g.N, i), polar(g.N, i + 0.5, g.rr), polar(g.N, i + 0.5, g.ri), polar(g.N, i, g.ri)], DEPTH));
    }
    const hubR = g.N > 16 ? 0.25 : 0.19, flat = { rotation: [Math.PI / 2, 0, 0] };
    if (g.N > 16) {
      const spokes = g.N > 20 ? 6 : 5, len = g.ri - hubR * 0.6;
      for (let k = 0; k < spokes; k++) {
        const a = (k / spokes) * TAU, mid = hubR * 0.6 + len / 2;
        parts.push(transform(box(len + 0.04, 0.13, DEPTH * 0.55), { position: [Math.cos(a) * mid, Math.sin(a) * mid, 0], rotation: [0, 0, a] }));
      }
    } else parts.push(transform(cylinder(g.ri + 0.01, g.ri + 0.01, DEPTH * 0.5, 36), flat));
    parts.push(transform(cylinder(hubR, hubR, DEPTH * 1.3, 32), flat));
    parts.push(transform(torus(g.ri + 0.012, 0.028, 56, 8), { position: [0, 0, DEPTH / 2 - 0.01] }));
    return merge(parts);
  }

  function make3d() {
    const scene = new Scene({
      sky: '#b6cfc2', ground: '#18231f', sun: { dir: [-0.35, 0.55, 0.75], color: '#fff6e6' },
      lights: [{ position: [-3.2, -1, 2.4], color: '#63e3ff', range: 7, intensity: 0.45 }, { position: [3, 2.6, 1.8], color: '#c2f970', range: 6, intensity: 0.3 }],
    });
    const cam = new Camera({ fov: FOV });
    let dist = 10, yaw = YAW, W = 0, H = 0;
    const aim = [0, 0, 0];
    const place = () => {
      const c = Math.cos(TILT);
      cam.target = aim;
      cam.position = [aim[0] + Math.sin(yaw) * c * dist, aim[1] + Math.sin(TILT) * dist, Math.cos(yaw) * c * dist];
    };
    const size = () => {
      W = cv.clientWidth; H = cv.clientHeight;
      if (!W || !H) return;
      dist = Math.max(6.75, 6.2 / (W / H)) / (2 * Math.tan((FOV * Math.PI) / 360));
      place(); cam.width = W; cam.height = H; cam.update(W / H);
    };
    new ResizeObserver(size).observe(cv);
    size();

    const dark = material({ color: '#2d433a', metal: 0.5, shine: 30, spec: 0.5, rim: 0.2 });
    const pinMat = material({ color: '#73897e', metal: 0.75, shine: 70, spec: 0.8, rim: 0.3 });
    const flat = { rotation: [Math.PI / 2, 0, 0] };
    const pinGeo = transform(cylinder(0.085, 0.085, 0.72, 20), flat);
    const bossGeo = transform(cylinder(0.25, 0.25, 0.12, 28), flat);
    gears.forEach((g, i) => {
      const [x, y] = g.slot;
      const boss = new Mesh(bossGeo, dark); boss.position = [x, y, -0.36]; scene.add(boss);
      const pin = new Mesh(pinGeo, pinMat); pin.position = [x, y, -0.02]; scene.add(pin);
      if (i) {
        const [px, py] = gears[i - 1].slot, len = Math.hypot(x - px, y - py);
        const bar = new Mesh(box(len, 0.22, 0.09), dark);
        bar.position = [(x + px) / 2, (y + py) / 2, -0.38]; bar.rotation = [0, 0, Math.atan2(y - py, x - px)];
        scene.add(bar);
      }
    });
    for (const g of gears) {
      const geo = gearGeometry(g);
      g.mat = material({ color: g.color, metal: g.fixed ? 0.7 : 0.42, shine: 46, spec: 0.7, rim: 0.22, rimColor: '#ffffff' });
      g.mesh = new Mesh(geo, g.mat);
      const cap = new Mesh(transform(cylinder(0.12, 0.14, 0.12, 24), flat), material({ color: g.hub, emissive: g.fixed ? (g.i ? '#000000' : '#34451c') : '#000000', metal: 0.35, spec: 0.8 }));
      cap.position = [0, 0, DEPTH * 0.68];
      const key = new Mesh(box(0.045, 0.17, 0.05), material({ color: '#0c1411', unlit: true }));
      key.position = [0, 0, DEPTH * 0.68 + 0.07];
      g.mesh.add(cap, key); g.cap = cap;
      g.shadow = new Mesh(geo, material({ color: '#000000', unlit: true, opacity: 0.34, depthWrite: false }));
      scene.add(g.shadow, g.mesh);
      if (!g.fixed) {
        g.ghost = new Mesh(geo, material({ color: g.color, unlit: true, opacity: 0.13, depthWrite: false }));
        g.ghost.position = [g.slot[0], g.slot[1], -0.04];
        g.ring = new Mesh(torus(g.rp, 0.022, 72, 8), material({ color: g.color, unlit: true, opacity: 0.6, depthWrite: false }));
        g.ring.position = [g.slot[0], g.slot[1], 0.02];
        scene.add(g.ghost, g.ring);
      }
    }
    return {
      toWorld(px, py, z) {
        const ray = cam.ray((px / W) * 2 - 1, 1 - (py / H) * 2);
        const k = (z - ray.origin[2]) / ray.dir[2];
        return [ray.origin[0] + ray.dir[0] * k, ray.origin[1] + ray.dir[1] * k];
      },
      toScreen: (p) => cam.project(p),
      render(t, dt) {
        if (!W) { size(); if (!W) return; }
        yaw = damp(yaw, YAW + (env.reducedMotion ? 0 : Math.sin(t * 0.31) * (running ? 0.2 : 0.07)), 3, dt);
        aim[0] = damp(aim[0], running ? 0.08 : 0, 2.6, dt); aim[1] = damp(aim[1], running ? 1.27 : 0, 2.6, dt);
        place();
        const next = loose.find((g) => !g.placed);
        for (const g of gears) {
          const s = 1 + g.pop * 0.12 * Math.sin(g.pop * Math.PI);
          const tilt = g.placed || grab?.g === g ? 0 : -0.16;
          g.tilt = damp(g.tilt ?? tilt, tilt, 10, dt);
          g.mesh.position = g.pos; g.mesh.rotation = [g.tilt, 0, g.angle]; g.mesh.scale = [s, s, 1];
          const lift = 0.1 + Math.max(0, g.pos[2]) * 0.5;
          g.shadow.position = [g.pos[0] + lift, g.pos[1] - lift * 1.3, -0.29]; g.shadow.rotation = [0, 0, g.angle];
          g.mat.emissive = grab?.g === g || hover === g.i ? '#1d2a20' : running && g.i === 4 ? '#3a1410' : '#000000';
          if (g.ghost) {
            const want = !g.placed;
            g.ghost.visible = g.ring.visible = want;
            const hot = (grab?.g === g) || (focus === g.i && focusT > 0);
            g.ghost.rotation = [0, 0, chain[g.i]];
            g.ghost.material.opacity = hot ? 0.34 : 0.12;
            g.ring.material.opacity = hot ? 1 : next === g ? 0.55 + 0.35 * Math.sin(t * 4) : 0.34;
            const rs = hot ? 1.05 + 0.03 * Math.sin(t * 9) : 1;
            g.ring.scale = [rs, rs, 1];
          }
        }
        gears[4].cap.material.emissive = running ? '#8a2a1f' : '#000000';
        gears[4].cap.material.color = running ? '#ff7a6c' : '#ff5141';
        scene.lights[1].intensity = 0.3 + flash * 2;
        R.render(scene, cam);
      },
    };
  }

  function make2d() {
    const s = bx.fit(cv);
    const scale = () => Math.min(s.w / 6.1, s.h / 6.6) || 1;
    return {
      toWorld: (px, py) => [(px - s.w / 2) / scale(), (s.h / 2 - py) / scale()],
      toScreen: (p) => ({ x: s.w / 2 + p[0] * scale(), y: s.h / 2 - p[1] * scale() }),
      render() {
        const { ctx } = s, k = scale();
        if (!s.w) return;
        ctx.clearRect(0, 0, s.w, s.h);
        const draw = (g, x, y, angle, alpha) => {
          ctx.save(); ctx.translate(s.w / 2 + x * k, s.h / 2 - y * k); ctx.rotate(-angle); ctx.globalAlpha = alpha;
          ctx.beginPath();
          for (let i = 0; i < g.N; i++) tooth(g.N, i).forEach(([px, py]) => ctx.lineTo(px * k, -py * k));
          ctx.closePath(); ctx.fillStyle = g.color; ctx.fill();
          ctx.beginPath(); ctx.arc(0, 0, g.ri * k * 0.7, 0, TAU); ctx.fillStyle = '#0c1411'; ctx.fill();
          ctx.fillStyle = g.color; ctx.fillRect(-g.ri * k * 0.7, -3, g.ri * k * 1.4, 6); ctx.fillRect(-3, -g.ri * k * 0.7, 6, g.ri * k * 1.4);
          ctx.beginPath(); ctx.arc(0, 0, 0.14 * k, 0, TAU); ctx.fillStyle = g.hub; ctx.fill();
          ctx.restore();
        };
        loose.forEach((g) => { if (!g.placed) draw(g, ...g.slot, chain[g.i], 0.14); });
        gears.forEach((g) => draw(g, g.pos[0], g.pos[1], g.angle, 1));
        ctx.globalAlpha = 1;
      },
    };
  }

  /* ---------- Eingabe ---------- */
  const hit = (px, py) => {
    let best = null, bestD = 1.08;
    for (const g of loose) {
      const [x, y] = view3d.toWorld(px, py, g.pos[2]);
      const d = Math.hypot(x - g.pos[0], y - g.pos[1]) / g.ro;
      if (d < bestD) { bestD = d; best = g; }
    }
    return best;
  };
  const screenOf = (p) => {
    const q = view3d.toScreen(p), r = cv.getBoundingClientRect();
    return [r.left + q.x, r.top + q.y];
  };
  const place = (g) => {
    g.placed = true; g.landing = true; g.target = [...g.slot, 0];
    paint();
  };
  const unplace = (g) => {
    g.placed = false; g.landing = false; running = false; paint();
  };
  const reset = () => {
    running = false;
    loose.forEach((g) => { g.placed = false; g.landing = false; });
    bx.sfx('whoosh'); paint();
  };

  cv.addEventListener('touchstart', (e) => {
    const t = e.touches[0], r = cv.getBoundingClientRect();
    if (hit(t.clientX - r.left, t.clientY - r.top)) e.preventDefault();
  }, { passive: false });
  cv.addEventListener('pointermove', (e) => {
    if (grab || e.pointerType !== 'mouse') return;
    const r = cv.getBoundingClientRect(), g = hit(e.clientX - r.left, e.clientY - r.top);
    hover = g ? g.i : -1;
    cv.style.cursor = g ? 'grab' : 'default';
  });
  cv.addEventListener('pointerleave', () => { hover = -1; });

  bx.drag(cv, {
    start(s) {
      const g = hit(s.x, s.y);
      if (!g) return false;
      const [x, y] = view3d.toWorld(s.x, s.y, g.pos[2]);
      grab = { g, ox: g.pos[0] - x, oy: g.pos[1] - y, moved: 0, was: g.placed };
      g.landing = false; hintT = 0;
      cv.style.cursor = 'grabbing';
      bx.sfx('pop', 0.6);
      return true;
    },
    move(s) {
      if (!grab) return;
      grab.moved += Math.abs(s.dx) + Math.abs(s.dy);
      if (grab.moved < 6) return;
      const g = grab.g;
      if (g.placed) unplace(g);
      const [x, y] = view3d.toWorld(s.x, s.y, 0.55);
      g.pos = [clamp(x + grab.ox, -2.7, 2.7), clamp(y + grab.oy, -2.9, 2.9), 0.55];
    },
    end() {
      if (!grab) return;
      const { g, moved, was } = grab;
      grab = null; cv.style.cursor = 'grab';
      if (moved < 6) {
        focus = g.i; focusT = 2.2;
        if (!was) tip.textContent = 'Auf den leuchtenden Ring ziehen';
        return;
      }
      const d = Math.hypot(g.pos[0] - g.slot[0], g.pos[1] - g.slot[1]);
      const wrong = loose.find((o) => o !== g && !o.placed && Math.hypot(g.pos[0] - o.slot[0], g.pos[1] - o.slot[1]) < 0.45);
      if (d < 0.75) place(g);
      else if (wrong) {
        bx.sfx('buzz'); bx.shake(view, 10);
        g.target = [...g.tray, 0.12];
        tip.textContent = 'Passt nicht. Auf die Größe achten.';
        focus = g.i; focusT = 2;
      } else g.target = [g.pos[0], g.pos[1], 0.12];
    },
  });

  button.addEventListener('click', () => {
    hintT = 0;
    const next = loose.find((g) => !g.placed);
    if (!next) reset();
    else { place(next); bx.sfx('whoosh', 0.6); }
  });
  paint();

  bx.loop(stage, (dt, t) => {
    const still = env.reducedMotion;
    boost = damp(boost, 0, 1.4, dt); flash = damp(flash, 0, 3, dt); focusT -= dt; hintT += dt;
    drive += dt * (still && !running ? 0 : 0.85 + (running ? 0.35 : 0) + boost);

    /* Kraftfluss: nur lückenlos verbundene Räder drehen */
    let connected = true, angle = drive;
    for (const g of gears) {
      if (g.i) angle = meshAngle(g.i, angle);
      connected = connected && g.placed && !g.landing;
      if (g.i === 0) g.angle = drive;
      else if (connected) g.angle = angle;
      chain[g.i] = angle;
    }

    const next = loose.find((g) => !g.placed);
    for (const g of loose) {
      if (grab?.g === g && grab.moved >= 6) continue;
      let target = g.placed ? [...g.slot, 0] : (g.target && !sameXY(g.target, g.slot) ? [...g.target] : [...g.tray, 0.12]);
      if (!g.placed && !still) {
        target[1] += Math.sin(t * 1.3 + g.i * 2.1) * 0.045;
        g.angle += Math.sin(t * 0.7 + g.i) * dt * 0.12;
        /* Auto-Demo: das nächste Teil zuckt Richtung Ring */
        if (g === next && !grab && hintT > 4) {
          const ph = (hintT - 4) % 4.2;
          if (ph < 1.1) {
            const k = Math.sin((ph / 1.1) * Math.PI) * 0.22;
            target = [lerp(target[0], g.slot[0], k), lerp(target[1], g.slot[1], k), 0.12 + k * 1.4];
          }
        }
      }
      for (let c = 0; c < 3; c++) g.pos[c] = still ? target[c] : damp(g.pos[c], target[c], g.placed ? 11 : 8, dt);
      g.pop = Math.max(0, g.pop - dt * 3);
      if (g.landing && Math.hypot(g.pos[0] - g.slot[0], g.pos[1] - g.slot[1]) < 0.06) {
        g.landing = false; g.pos = [...g.slot, 0]; g.pop = 1;
        bx.sfx('tick', 1.5); bx.sfx('punch', 0.35);
        const [sx, sy] = screenOf([g.slot[0], g.slot[1], 0.15]);
        bx.burst(sx, sy, { color: g.color, count: 16, power: 0.55 });
        if (loose.every((o) => o.placed && !o.landing)) {
          running = true; boost = 4; flash = 1; paint();
          bx.sfx('success'); bx.sfx('bell', 0.6); bx.shake(view, 6);
          setTimeout(() => {
            if (!running) return;
            const [ox, oy] = screenOf([...gears[4].slot, 0.2]);
            bx.burst(ox, oy, { color: '#ff5141', count: 30, power: 1 });
          }, 260);
        }
      }
    }
    view3d.render(t, dt);
  });

  function sameXY(a, b) { return a[0] === b[0] && a[1] === b[1]; }
}

/* ================================================================ Ausprobieren: generatives Gebilde */
function maker(root, bx) {
  const { $, $$, env, clamp, damp, rand } = bx;
  const stage = $('.about-maker', root), view = $('.about-view', stage), cv = $('canvas', view);
  const sliders = $$('input[data-key]', stage), switches = $$('.about-switch', stage), dice = $('.about-dice', stage);
  const PALETTES = [
    [[194, 249, 112], [99, 227, 255], [169, 139, 255]],
    [[255, 192, 77], [255, 81, 65], [169, 139, 255]],
    [[99, 227, 255], [194, 249, 112], [255, 192, 77]],
  ];
  const T = { m: 6, sharp: 0.55, net: 1, twist: 0, chaos: 0 };
  const P = { ...T };
  let pal = 0, yaw = 0.5, pitch = 0.5, spin = 0.3, dragging = false, kick = 0;
  const colors = PALETTES[0].map((c) => [...c]);

  const sync = () => {
    for (const s of sliders) {
      const v = s.dataset.key === 'm' ? T.m : Math.round(T.sharp * 100);
      s.value = v; s.style.setProperty('--fill', `${((v - s.min) / (s.max - s.min)) * 100}%`);
    }
    switches.forEach((b) => b.setAttribute('aria-checked', String(!!T[b.dataset.key])));
  };
  for (const s of sliders) {
    s.addEventListener('input', () => {
      if (s.dataset.key === 'm') T.m = Number(s.value); else T.sharp = Number(s.value) / 100;
      sync(); bx.sfx('tick');
    });
  }
  for (const b of switches) {
    b.addEventListener('click', () => {
      const k = b.dataset.key;
      T[k] = T[k] ? 0 : 1; kick = 1; sync(); bx.sfx('pop');
    });
  }
  dice.addEventListener('click', (e) => {
    let m = T.m; while (Math.abs(m - T.m) < 2) m = 2 + Math.floor(Math.random() * 11);
    Object.assign(T, { m, sharp: rand(0.1, 0.95), net: Math.random() < 0.7 ? 1 : 0, twist: Math.random() < 0.4 ? 1 : 0, chaos: Math.random() < 0.3 ? 1 : 0 });
    pal = (pal + 1) % PALETTES.length; kick = 1; spin = 3.2; sync(); bx.sfx('whoosh');
    const r = view.getBoundingClientRect();
    bx.burst(r.left + r.width / 2, r.top + r.height / 2, { color: `rgb(${PALETTES[pal][0]})`, count: 26, power: 0.8 });
  });
  bx.drag(cv, {
    start() { dragging = true; cv.style.cursor = 'grabbing'; spin = 0; },
    move(s) {
      yaw += s.dx * 0.012; spin = s.dx * 0.5;
      if (s.event.pointerType === 'mouse') pitch = clamp(pitch + s.dy * 0.008, -1.2, 1.2);
    },
    end() { dragging = false; cv.style.cursor = 'grab'; },
  });
  cv.style.cursor = 'grab';
  sync();

  const canvas = bx.fit(cv);
  const NU = env.coarse ? 72 : 96, NV = env.coarse ? 22 : 30;
  const X = new Float32Array((NU + 1) * (NV + 1)), Y = new Float32Array(X.length), Z = new Float32Array(X.length);
  const r1 = new Float32Array(NU + 1), r2 = new Float32Array(NV + 1);
  const formula = (a, m, n1) => {
    const k = (m * a) / 4;
    return Math.pow(Math.pow(Math.abs(Math.cos(k)), 4) + Math.pow(Math.abs(Math.sin(k)), 4), -1 / n1);
  };
  const colorAt = (u, alpha) => {
    const [a, b, k] = u < 0.5 ? [colors[0], colors[1], u * 2] : [colors[1], colors[2], u * 2 - 1];
    return `rgba(${(a[0] + (b[0] - a[0]) * k) | 0},${(a[1] + (b[1] - a[1]) * k) | 0},${(a[2] + (b[2] - a[2]) * k) | 0},${alpha})`;
  };

  bx.loop(stage, (dt, t) => {
    const { ctx, w, h } = canvas;
    if (!w) return;
    for (const k of Object.keys(P)) P[k] = damp(P[k], T[k], 11, dt);
    PALETTES[pal].forEach((c, i) => c.forEach((v, j) => { colors[i][j] = damp(colors[i][j], v, 8, dt); }));
    kick = damp(kick, 0, 4, dt);
    if (!dragging) {
      spin = damp(spin, env.reducedMotion ? 0 : 0.3, 1.6, dt);
      yaw += spin * dt;
    }
    const time = env.reducedMotion ? 0 : t;
    const n1 = (6.2 - P.sharp * 5.3) * (1 + Math.sin(time * 0.7) * 0.14);
    let max1 = 0, max2 = 0;
    for (let i = 0; i <= NU; i++) { r1[i] = formula((i / NU) * TAU - Math.PI, P.m, n1); max1 = Math.max(max1, r1[i]); }
    for (let j = 0; j <= NV; j++) { r2[j] = formula((j / NV - 0.5) * Math.PI, P.m, Math.max(2.4, n1 * 1.6)); max2 = Math.max(max2, r2[j]); }

    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const size = Math.min(w * 0.43, h * 0.4) * (1 + kick * 0.14);
    for (let j = 0; j <= NV; j++) {
      const phi = (j / NV - 0.5) * Math.PI, cf = Math.cos(phi), sf = Math.sin(phi), rb = r2[j] / max2;
      for (let i = 0; i <= NU; i++) {
        const theta = (i / NU) * TAU - Math.PI, ra = r1[i] / max1, idx = j * (NU + 1) + i;
        const a = theta + P.twist * sf * 2.4;
        const noise = 1 + P.chaos * 0.24 * Math.sin(theta * 7 + phi * 5 + time * 3.1) * Math.sin(theta * 3 - phi * 9 - time * 2.2);
        const x = ra * Math.cos(a) * rb * cf * noise, y = rb * sf * noise, z = ra * Math.sin(a) * rb * cf * noise;
        const xr = x * cy - z * sy, zr = x * sy + z * cy;
        const yr = y * cp - zr * sp, depth = y * sp + zr * cp;
        const persp = 3.2 / (3.2 - depth);
        X[idx] = w / 2 + xr * persp * size;
        Y[idx] = h / 2 + 6 - yr * persp * size;
        Z[idx] = depth;
      }
    }

    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = env.reducedMotion ? '#000' : 'rgba(0,0,0,.42)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    if (P.net > 0.03) {
      ctx.lineWidth = 1.15;
      for (let j = 1; j < NV; j++) {
        const row = j * (NU + 1);
        ctx.strokeStyle = colorAt(j / NV, 0.5 * P.net);
        ctx.beginPath(); ctx.moveTo(X[row], Y[row]);
        for (let i = 1; i <= NU; i++) ctx.lineTo(X[row + i], Y[row + i]);
        ctx.stroke();
      }
      ctx.lineWidth = 0.8;
      for (let i = 0; i < NU; i += 4) {
        ctx.strokeStyle = colorAt(i / NU, 0.24 * P.net);
        ctx.beginPath(); ctx.moveTo(X[i], Y[i]);
        for (let j = 1; j <= NV; j++) ctx.lineTo(X[j * (NU + 1) + i], Y[j * (NU + 1) + i]);
        ctx.stroke();
      }
    }
    const points = 1 - P.net;
    for (let j = 1; j < NV; j++) {
      ctx.fillStyle = colorAt(j / NV, 0.3 * P.net + 0.85 * points);
      for (let i = 0; i < NU; i += points > 0.5 ? 1 : 6) {
        const idx = j * (NU + 1) + i, s = Math.max(0.8, (Z[idx] + 1.3) * (points > 0.5 ? 1.35 : 1.1));
        ctx.fillRect(X[idx] - s / 2, Y[idx] - s / 2, s, s);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  });
}

/* ================================================================ Dranbleiben: halten */
function grit(root, bx) {
  const { $, $$, env, clamp, damp, rand } = bx;
  const stage = $('.about-grit', root), view = $('.about-view', stage), frame = $('.about-frame', stage), cv = $('.about-grit-fx', stage);
  const button = $('.about-hold', stage), label = $('.about-hold-label', stage), pct = $('.about-pct b', stage);
  const marks = $$('.about-marks li', stage), live = $('.about-grit-live', stage);
  let level = 0, v = 0, holding = false, done = false, auto = false, step = 0, shown = -1, slack = 0;
  let bits = [];
  const canvas = bx.fit(cv);

  const start = () => {
    if (done) return;
    holding = true; slack = 0; button.classList.add('is-held'); label.textContent = 'Nicht loslassen';
    bx.sfx('pop');
  };
  const release = () => {
    if (!holding) return;
    holding = false; auto = false; button.classList.remove('is-held'); v = Math.min(v, 0.02);
    if (!done) { label.textContent = level > 0.55 ? 'Fast! Noch einmal halten' : 'Gedrückt halten'; if (level > 0.06) bx.sfx('buzz', 0.6); slack = 1; }
  };
  const reset = () => {
    done = false; level = 0; v = 0; step = 0; bits = []; auto = false;
    stage.classList.remove('is-done'); label.textContent = 'Gedrückt halten'; live.textContent = '';
    button.focus({ preventScroll: true });
  };
  const win = () => {
    done = true; holding = false; level = 1; v = 0;
    button.classList.remove('is-held'); stage.classList.add('is-done'); label.textContent = 'Noch einmal';
    live.textContent = 'Durchgezogen. 2026: WKA Profi-Europameister.';
    bx.sfx('bell', 1.2); bx.sfx('success'); bx.shake(stage, 12);
    const r = view.getBoundingClientRect();
    [['#c2f970', 0.5, 0.35, 0], ['#ffc04d', 0.2, 0.55, 130], ['#ff5141', 0.82, 0.45, 260], ['#63e3ff', 0.5, 0.2, 420]].forEach(([color, fx, fy, ms]) => {
      setTimeout(() => bx.burst(r.left + r.width * fx, r.top + r.height * fy, { color, count: 34, power: 1.1 }), ms);
    });
    if (!env.reducedMotion) {
      const cols = ['#c2f970', '#ffc04d', '#ff5141', '#eef3ea'];
      bits = Array.from({ length: 90 }, () => ({ x: rand(0, canvas.w), y: rand(-canvas.h * 0.6, 0), vx: rand(-30, 30), vy: rand(60, 190), r: rand(0, TAU), vr: rand(-7, 7), c: cols[(Math.random() * 4) | 0], confetti: true, life: rand(3, 5) }));
    }
  };

  let fresh = false;
  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (done) { fresh = true; reset(); return; }
    button.setPointerCapture(e.pointerId);
    start();
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(n, release);
  button.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    if (done) reset(); else start();
  });
  button.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(); } });
  button.addEventListener('blur', release);
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  /* Hilfstechnik löst nur "click" aus: dann füllt sich die Anzeige selbst */
  button.addEventListener('click', (e) => {
    if (e.detail !== 0 || fresh) { fresh = false; return; }
    if (done) reset(); else { start(); auto = true; }
  });

  frame.style.setProperty('--lvl', 0);
  bx.loop(stage, (dt, t) => {
    if (!done) {
      if (holding) {
        /* schwer: träger Anlauf, oben immer zäher */
        v = damp(v, (0.36 - 0.24 * level) * (auto ? 1.2 : 1), 3.4, dt);
      } else {
        v = Math.max(-0.75, v - (level > 0 ? 0.85 : 0) * dt);
      }
      level += v * dt;
      if (level <= 0) { level = 0; if (v < -0.2) { v = -v * 0.22; bx.sfx('punch', 0.3); if (!env.reducedMotion) bx.shake(frame, 5); } else v = 0; }
      if (level >= 1) win();
      const s = Math.floor(level * 20);
      if (holding && s > step) bx.sfx('tick', 0.6 + s / 20);
      step = s;
    }
    const idle = !holding && !done && level < 0.001 && !env.reducedMotion;
    const lvl = idle ? 0.055 + Math.sin(t * 1.5) * 0.035 : level;
    frame.style.setProperty('--lvl', lvl.toFixed(4));
    button.style.setProperty('--p', done ? 1 : level.toFixed(4));
    const p = Math.round(level * 100);
    if (p !== shown) {
      shown = p; pct.textContent = p;
      marks.forEach((m) => m.classList.toggle('is-on', p >= Number(m.style.getPropertyValue('--at'))));
    }
    const strain = holding && !env.reducedMotion ? clamp((level - 0.45) / 0.55) : 0;
    frame.style.translate = strain ? `calc(-50% + ${(rand(-1, 1) * strain * 3.4).toFixed(1)}px) ${(rand(-1, 1) * strain * 3).toFixed(1)}px` : '';

    /* Oberfläche, Funken, Konfetti */
    const { ctx, w, h } = canvas;
    if (!w) return;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    if (!done && lvl > 0.004) {
      const y = h * (1 - lvl), amp = env.reducedMotion ? 0 : 2 + Math.abs(v) * 16 + slack * 4;
      slack = damp(slack, 0, 2, dt);
      const wave = (x) => y + Math.sin(x * 0.045 + t * 5) * amp * 0.6 + Math.sin(x * 0.11 - t * 7.3) * amp * 0.4;
      const glow = ctx.createLinearGradient(0, y - 46, 0, y + 6);
      glow.addColorStop(0, 'rgba(255,81,65,0)'); glow.addColorStop(1, 'rgba(255,81,65,.5)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.moveTo(0, y - 46); ctx.lineTo(w, y - 46);
      for (let x = w; x >= 0; x -= 6) ctx.lineTo(x, wave(x));
      ctx.fill();
      ctx.strokeStyle = '#ffd3cd'; ctx.lineWidth = 2; ctx.shadowColor = '#ff5141'; ctx.shadowBlur = 14;
      ctx.beginPath();
      for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, wave(x));
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (holding && !env.reducedMotion && Math.random() < 0.75) bits.push({ x: rand(0, w), y, vx: rand(-20, 20), vy: -rand(30, 110 + level * 120), c: Math.random() < 0.5 ? '#ffc04d' : '#ff8a7d', life: rand(0.5, 1.1) });
    }
    ctx.globalCompositeOperation = 'source-over';
    bits = bits.filter((b) => (b.life -= dt) > 0 && b.y < h + 20);
    for (const b of bits) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      ctx.globalAlpha = Math.min(1, b.life * 2);
      ctx.fillStyle = b.c;
      if (b.confetti) {
        b.r += b.vr * dt;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillRect(-4, -2, 8, 4 * Math.abs(Math.sin(b.r * 1.7)) + 1); ctx.restore();
      } else ctx.fillRect(b.x, b.y, 2.4, 2.4);
    }
    ctx.globalAlpha = 1;
  });
}

/* ================================================================ Zitat: vom Rauschen zur Entscheidung */
function quote(root, bx) {
  const { $, env, clamp, damp, rand } = bx;
  const box = $('.about-quote', root), cv = $('.about-flow', box), range = $('.about-clarity input', box);
  let clarity = 0.2, target = 0.2, idle = 99, auto = 0;
  const canvas = bx.fit(cv);
  const N = env.coarse || innerWidth < 760 ? 30 : 58;
  const lines = Array.from({ length: N }, (_, i) => ({ o: i / (N - 1) - 0.5 + rand(-0.02, 0.02), f: rand(0.5, 2.1), p: rand(0, TAU), s: rand(0.18, 0.7), a: rand(0.05, 0.2), head: Math.random() }));
  const set = (val) => {
    range.value = Math.round(val * 100);
    range.style.setProperty('--fill', `${Math.round(val * 100)}%`);
  };
  range.addEventListener('input', () => { target = range.value / 100; idle = 0; range.style.setProperty('--fill', `${range.value}%`); });
  box.addEventListener('pointermove', (e) => {
    if (e.target === range) return;
    const r = box.getBoundingClientRect();
    target = clamp(((e.clientX - r.left) / r.width - 0.12) / 0.74); idle = 0;
    set(target);
  });
  const smooth = (x) => { const k = clamp((x - 0.04) / 0.82); return k * k * (3 - 2 * k); };

  bx.loop(box, (dt, t) => {
    idle += dt;
    if (idle > 3.5 && !env.reducedMotion) {
      auto += dt;
      target = 0.52 - 0.46 * Math.cos(auto * 0.55);
    }
    clarity = damp(clarity, target, 7, dt);
    if (idle > 3.5) set(clarity);
    box.style.setProperty('--c', clarity.toFixed(3));

    const { ctx, w, h } = canvas;
    if (!w) return;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const goalY = h - (w < 760 ? 156 : 182), endX = w * 0.93, time = env.reducedMotion ? 0 : t;
    const STEPS = 46;
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(99,227,255,.05)'); g.addColorStop(0.45, 'rgba(99,227,255,.24)'); g.addColorStop(1, 'rgba(194,249,112,.42)');
    ctx.strokeStyle = g; ctx.lineWidth = 1.2;
    const yAt = (l, x) => {
      const c = clarity * smooth(x);
      const free = h * 0.5 + l.o * h * 0.86 + (Math.sin(x * TAU * l.f + l.p + time * l.s) + 0.5 * Math.sin(x * TAU * l.f * 2.7 - time * l.s * 1.7 + l.p * 2)) * h * l.a * 0.6;
      return free + (goalY + l.o * 5 - free) * c;
    };
    for (const l of lines) {
      ctx.beginPath();
      for (let i = 0; i <= STEPS; i++) {
        const x = i / STEPS;
        ctx.lineTo(x * endX, yAt(l, x));
      }
      ctx.stroke();
      if (!env.reducedMotion) l.head = (l.head + dt * (0.05 + l.s * 0.1)) % 1;
      ctx.fillStyle = l.head > 0.6 ? 'rgba(194,249,112,.8)' : 'rgba(99,227,255,.65)';
      ctx.fillRect(l.head * endX - 1.5, yAt(l, l.head) - 1.5, 3, 3);
    }
    if (clarity > 0.45) {
      const k = (clarity - 0.45) / 0.55;
      const glow = ctx.createRadialGradient(endX, goalY, 0, endX, goalY, 90);
      glow.addColorStop(0, `rgba(194,249,112,${0.75 * k})`); glow.addColorStop(1, 'rgba(194,249,112,0)');
      ctx.fillStyle = glow; ctx.fillRect(endX - 90, goalY - 90, 180, 180);
      ctx.fillStyle = `rgba(226,255,190,${k})`;
      ctx.beginPath(); ctx.moveTo(endX + 24, goalY); ctx.lineTo(endX - 2, goalY - 13); ctx.lineTo(endX + 4, goalY); ctx.lineTo(endX - 2, goalY + 13); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  });
}

/* ================================================================ Haltung: dicke Drehkarten */
function cards(root, bx) {
  const { $, $$, env, damp } = bx;
  const list = $('.about-cards', root);
  const items = $$('.about-card', list).map((card, n) => {
    const cube = $('.about-cube', card), button = $('.about-flip', card);
    const slabs = document.createDocumentFragment();
    for (let z = -23; z <= 23; z += 2.3) {
      const i = document.createElement('i');
      i.className = 'about-slab'; i.setAttribute('aria-hidden', 'true'); i.style.transform = `translateZ(${z}px)`;
      slabs.append(i);
    }
    cube.prepend(slabs);
    const s = { n, card, cube, a: 0, va: 0, ta: 0, rx: 0, ry: 0, nx: 0, ny: 0, hover: false, drag: false, base: 0, moved: 0, last: 0, vel: 0 };
    const settle = () => {
      const flipped = Math.abs(Math.round(s.ta / 180)) % 2 === 1;
      button.setAttribute('aria-pressed', String(flipped));
    };
    const flip = (dir = 1) => { s.ta += 180 * dir; settle(); bx.sfx('whoosh', 0.55); };

    button.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = card.getBoundingClientRect();
      s.hover = true; s.nx = (e.clientX - r.left) / r.width - 0.5; s.ny = (e.clientY - r.top) / r.height - 0.5;
    });
    button.addEventListener('pointerleave', () => { s.hover = false; s.nx = s.ny = 0; });
    bx.drag(button, {
      start(d) { s.drag = true; s.base = s.a; s.moved = 0; s.vel = 0; s.last = performance.now(); s.startX = d.event.clientX; s.startY = d.event.clientY; },
      move(d) {
        const now = performance.now(), dt = Math.max(8, now - s.last) / 1000;
        s.last = now; s.moved += Math.abs(d.dx) + Math.abs(d.dy);
        const prev = s.a;
        s.a = s.base + (d.event.clientX - s.startX) * 0.75;
        s.vel = (s.a - prev) / dt;
      },
      end(d) {
        s.drag = false;
        if (d.event.type === 'pointercancel') return;
        if (s.moved < 8) {
          const r = card.getBoundingClientRect();
          flip(d.event.clientX - r.left < r.width / 2 ? -1 : 1);
          return;
        }
        const fling = performance.now() - s.last < 90 ? Math.max(-1400, Math.min(1400, s.vel)) : 0;
        s.ta = Math.round((s.a + fling * 0.12) / 180) * 180;
        s.va = fling; settle(); bx.sfx('whoosh', 0.55);
      },
    });
    button.addEventListener('click', (e) => { if (e.detail === 0) flip(); });
    return s;
  });

  bx.loop(list, (dt, t) => {
    for (const s of items) {
      if (env.reducedMotion) { if (!s.drag) s.a = s.ta; }
      else if (!s.drag) {
        s.va += (s.ta - s.a) * 110 * dt; s.va *= Math.exp(-11 * dt); s.a += s.va * dt;
      }
      const sway = env.reducedMotion ? -12 : s.hover ? s.nx * 30 : -15 + Math.sin(t * 0.75 + s.n * 2.1) * 8;
      s.ry = damp(s.ry, s.drag ? 0 : sway, 9, dt);
      s.rx = damp(s.rx, s.hover ? -s.ny * 14 : 0, 10, dt);
      /* Mitten in der Drehung hebt sich die Karte ab */
      const lift = Math.abs(Math.sin((s.a * Math.PI) / 180));
      const floatY = env.reducedMotion ? 0 : Math.sin(t * 1.1 + s.n * 1.7) * 4;
      s.cube.style.transform = `translate3d(0, ${floatY.toFixed(2)}px, ${(lift * 70 + (s.hover ? 18 : 0)).toFixed(1)}px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${(s.a + s.ry).toFixed(2)}deg)`;
    }
  });
}
