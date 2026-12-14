/* 95 · Questions: porch chat + porch light finale */
import { S } from './core.js';

const root = document.getElementById('faq');
if (root) {
  try { initChat(); } catch (err) { console.error(err); root.classList.remove('fq-on'); }
  try { initFinale(); } catch (err) { console.error(err); root.querySelector('.fq-end')?.classList.remove('is-off'); }
}

/* ================= chat ================= */
function initChat() {
  const chat = root.querySelector('.fq-chat');
  const flow = root.querySelector('.fq-flow');
  const chips = root.querySelector('.fq-chips');
  const announce = root.querySelector('.fq-announce');
  const count = root.querySelector('.fq-count');
  const house = root.querySelector('.fq-house');
  const items = [...root.querySelectorAll('.fq-qa')].map(el => ({
    key: el.dataset.k,
    chip: el.dataset.chip,
    q: el.querySelector('dt').textContent,
    a: el.querySelector('dd > p').textContent,
    vis: el.querySelector('.fq-vis'),
  }));
  const asked = new Set();
  const lamps = { lit: asked, now: null, total: items.length };
  let job = null, touched = false;

  count.innerHTML = items.map(() => '<i></i>').join('');

  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip fq-chip';
    b.innerHTML = `<svg aria-hidden="true"><use href="#faq-i-${it.key}"/></svg>${it.chip}<span class="sr"> ${it.q}</span>`;
    b.addEventListener('click', () => { touched = true; ask(it); });
    chips.append(b); it.btn = b;
    it.win = house.querySelector(`.fq-win[data-k="${it.key}"]`);
    it.win?.addEventListener('click', () => { touched = true; ask(it); });
    it.vis.setAttribute('inert', ''); // the answer text in the list is enough for screen readers
  }
  try { initHouse(root.querySelector('.fq-house3d'), lamps, key => { touched = true; ask(items.find(o => o.key === key)); }); }
  catch (err) { console.error(err); }

  const message = (bot) => {
    const m = document.createElement('div');
    m.className = 'fq-msg new' + (bot ? ' bot' : '');
    m.innerHTML = bot
      ? '<span class="fq-av" aria-hidden="true">?</span><div class="fq-body-col"><span class="fq-name" aria-hidden="true">FAQ</span><p class="fq-text" aria-hidden="true"><span class="on"></span><span class="off"></span></p></div>'
      : '<span class="fq-av">Y</span><div class="fq-body-col"><span class="fq-name">You</span><p class="fq-text"></p></div>';
    if (!bot) m.setAttribute('aria-hidden', 'true');
    return m;
  };
  /* append and let the older messages glide up */
  const push = (...nodes) => {
    const before = flow.offsetHeight;
    flow.append(...nodes);
    while (flow.children.length > 4) flow.firstElementChild.remove();
    const d = flow.offsetHeight - before;
    if (!S.reduce && d > 0 && flow.animate) flow.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };

  const hello = message(true);
  hello.classList.remove('new');
  hello.querySelector('.on').textContent = 'Pull up a step.';
  flow.append(hello);

  function ask(it, instant = S.reduce) {
    if (job) finish(true);
    const you = message(false);
    you.querySelector('.fq-text').textContent = it.q;
    const bot = message(true);
    if (!instant) bot.style.animationDelay = '.2s';
    const on = bot.querySelector('.on'), off = bot.querySelector('.off'), text = bot.querySelector('.fq-text');
    off.textContent = it.a;
    const embed = document.createElement('div');
    embed.className = 'fq-embed';
    const holder = document.createElement('div');
    const vis = it.vis.cloneNode(true);
    vis.removeAttribute('inert');
    announce.textContent = '';
    flow.querySelectorAll('.fq-embed button').forEach(b => b.tabIndex = -1); // older ones may be clipped away
    vis.querySelectorAll('button').forEach(b => b.disabled = false);
    holder.append(vis); embed.append(holder);
    embed.inert = true;
    bot.querySelector('.fq-body-col').append(embed);

    let dots = null;
    if (!instant) {
      dots = document.createElement('span'); dots.className = 'fq-dots';
      dots.innerHTML = '<i></i><i></i><i></i>';
      text.before(dots);
    }
    push(you, bot);
    items.forEach(o => { o.btn.removeAttribute('aria-current'); o.win?.classList.remove('now'); });
    it.btn.setAttribute('aria-current', 'true');
    lamps.now = null;
    job = { it, on, off, text, embed, vis, dots, t: 0, n: -1 };
    if (instant) finish(true);
  }

  function finish(instant = false) {
    const j = job; if (!j) return;
    job = null;
    j.dots?.remove();
    j.on.textContent = j.it.a; j.off.textContent = '';
    j.text.classList.remove('typing');
    const before = flow.offsetHeight;
    j.embed.inert = false;
    if (instant) j.embed.style.transition = 'none';
    j.embed.classList.add('open');
    wireVisual(j.vis, j.it.key);
    asked.add(j.it.key);
    lamps.now = j.it.key;
    j.it.btn.classList.add('asked');
    j.it.win?.classList.add('lit', 'now');
    [...count.children].forEach((c, i) => c.classList.toggle('lit', i < asked.size));
    house.classList.toggle('all', asked.size === items.length);
    if (touched) announce.textContent = j.it.a;
  }

  S.onFrame((t, dt) => {
    const j = job; if (!j) return;
    j.t += dt;
    const typingAt = .7;
    if (j.t < typingAt) return;
    if (j.dots) { j.dots.remove(); j.dots = null; j.text.classList.add('typing'); }
    const n = Math.floor((j.t - typingAt) * 75);
    if (n !== j.n) {
      j.n = n;
      j.on.textContent = j.it.a.slice(0, n); j.off.textContent = j.it.a.slice(n);
      if (n >= j.it.a.length) finish();
    }
  }, chat);

  root.classList.add('fq-on');

  ask(items[0], true); // the panel is already in conversation when you arrive
}

/* ---------- the tiny visuals ---------- */
function wireVisual(vis, key) {
  const press = (el, on) => el.setAttribute('aria-pressed', String(on));
  const isOn = el => el.getAttribute('aria-pressed') === 'true';

  if (key === 'outside') {
    vis.addEventListener('click', e => {
      const row = e.target.closest('button.fq-view'); if (!row) return;
      const on = !isOn(row); press(row, on);
      const s = row.querySelector('span'); s.textContent = on ? s.dataset.on : s.dataset.off;
    });
  }
  if (key === 'google') {
    const t = vis.querySelector('.fq-toggle');
    t.addEventListener('click', () => { const on = !isOn(t); press(t, on); vis.classList.toggle('listed', on); });
  }
  if (key === 'staff') {
    const seg = [...vis.querySelectorAll('[data-mode]')], roles = [...vis.querySelectorAll('.fq-role')], sees = vis.querySelector('.fq-sees');
    let some = true;
    const paint = () => {
      seg.forEach(b => press(b, (b.dataset.mode === 'some') === some));
      vis.classList.toggle('locked', some);
      roles.forEach(r => r.disabled = !some);
      const picked = roles.filter(isOn).map(r => r.textContent);
      sees.textContent = !some ? 'All members can see it' : picked.length ? `${picked.join(' + ')} can see it` : 'Only Manage Server sees it';
    };
    vis.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]'), r = e.target.closest('.fq-role');
      if (m) some = m.dataset.mode === 'some';
      if (r) press(r, !isOn(r));
      if (m || r) paint();
    });
    if (S.reduce) paint(); else { paint(); vis.classList.remove('locked'); setTimeout(() => vis.classList.toggle('locked', some), 550); }
  }
  if (key === 'theme') {
    const board = vis.querySelector('.sboard'), sw = [...vis.querySelectorAll('[data-set]')];
    const set = name => { board.dataset.theme = name; sw.forEach(b => press(b, b.dataset.set === name)); };
    const timers = [];
    vis.addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (!b) return; timers.forEach(clearTimeout); set(b.dataset.set); });
    if (!S.reduce) ['light', 'ash', 'onyx', 'dark'].forEach((n, i) => timers.push(setTimeout(() => set(n), 600 + i * 750)));
  }
  if (key === 'bot') {
    const plug = vis.querySelector('.fq-plugger'), label = vis.querySelector('.fq-pluglabel'), state = vis.querySelector('.fq-state');
    plug.addEventListener('click', () => {
      const on = !isOn(plug); press(plug, on);
      label.textContent = on ? 'Unplug it' : 'Plug it in';
      vis.querySelector('.fq-cable').setAttribute('d', on ? 'M58 46c24 0 22 24 49 24' : 'M58 46c14 0 12 24 30 24'); // attribute, not CSS d: Safari
      state.textContent = on ? state.dataset.on : state.dataset.off;
      state.classList.toggle('fresh', on);
    });
  }
}

/* ================= the house: one window per question ================= */
const ICONS = {
  where: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c3.4 3.2 3.4 14.8 0 18M12 3c-3.4 3.2-3.4 14.8 0 18',
  outside: 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0-5.6',
  google: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5 21 21',
  edit: 'M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 7l3 3',
  staff: 'M7.5 10.5h9a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-9a2.5 2.5 0 0 1-2.5-2.5v-5a2.5 2.5 0 0 1 2.5-2.5zM8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2',
  theme: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18',
  bot: 'M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4',
};

function initHouse(canvas, state, pick) {
  const windows = [];
  let home, door, pool, sides;

  S.stage(canvas, {
    fov: 26,
    init(api) {
      const { THREE, scene, camera } = api;
      home = new THREE.Group(); scene.add(home);
      const std = color => new THREE.MeshStandardMaterial({ color, roughness: .82, metalness: .05 });
      const wall = std(0x3b3a62), trim = std(0x6a6696), roof = std(0x544a80), stone = std(0x5a5677);
      const add = (geo, mat, x = 0, y = 0, z = 0, parent = home) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
      const box = (w, h, d, mat, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
      const paint = (w, h, draw) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
      };
      const radial = (inner, outer) => paint(128, 128, g => {
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, inner); r.addColorStop(1, outer);
        g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      });
      const glowTex = radial('rgba(255,150,70,.9)', 'rgba(255,90,40,0)');
      const glow = (size, x, y, z, opacity) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity }));
        sp.scale.set(size, size, 1); sp.position.set(x, y, z); home.add(sp); return sp;
      };
      const pane = (key, on) => paint(128, 140, g => {
        const gr = g.createLinearGradient(0, 0, 0, 140);
        gr.addColorStop(0, on ? '#fff3dc' : '#232342'); gr.addColorStop(1, on ? '#ffa65c' : '#0d0d1a');
        g.fillStyle = gr; g.beginPath(); g.roundRect(0, 0, 128, 140, [40, 40, 8, 8]); g.fill();
        if (!key) return;
        g.translate(28, 36); g.scale(3, 3); g.lineWidth = 1.8; g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = g.fillStyle = on ? '#4a1a06' : 'rgba(246,241,234,.55)';
        g.stroke(new Path2D(ICONS[key]));
        if (key === 'theme') g.fill(new Path2D('M12 3a9 9 0 0 1 0 18z'));
      });
      const basic = map => new THREE.MeshBasicMaterial({ map, transparent: true });

      /* walls, attic, roof, chimney */
      box(3.2, 2.9, 2, wall, 0, 1.45, 0);
      const tri = new THREE.Shape(); tri.moveTo(-1.6, 0); tri.lineTo(1.6, 0); tri.lineTo(0, 1.2); tri.closePath();
      add(new THREE.ExtrudeGeometry(tri, { depth: 2, bevelEnabled: false }), wall, 0, 2.9, -1);
      const slope = Math.atan2(1.2, 1.6), len = 2.32;
      for (const side of [-1, 1]) box(len, .13, 2.42, roof, side * Math.cos(slope) * len / 2, 4.17 - Math.sin(slope) * len / 2, 0).rotation.z = -side * slope;
      box(.32, .8, .32, stone, .95, 3.72, -.3); box(.42, .1, .42, trim, .95, 4.15, -.3);
      box(3.28, .07, 2.08, trim, 0, 2.9, 0);

      /* seven windows */
      const places = { where: [-1.02, 2.38], outside: [0, 2.38], google: [1.02, 2.38], edit: [-1.02, 1.5], staff: [0, 1.5], theme: [1.02, 1.5], bot: [1.02, .58] };
      for (const [key, [x, y]] of Object.entries(places)) {
        box(.68, .74, .1, trim, x, y, 1);
        const off = pane(key, false), on = pane(key, true);
        const glass = add(new THREE.PlaneGeometry(.58, .64), basic(off), x, y, 1.056);
        glass.userData.key = key;
        box(.8, .07, .2, stone, x, y - .4, 1.07);
        windows.push({ key, glass, off, on, glow: glow(1.55, x, y, 1.2, 0) });
      }
      /* side wall: two quiet windows that sell the depth */
      sides = { off: pane(null, false), on: pane(null, true), mats: [] };
      for (const [z, y] of [[-.38, 2.2], [.42, 1.2]]) {
        box(.08, .66, .52, trim, 1.6, y, z);
        const m = add(new THREE.PlaneGeometry(.42, .56), basic(sides.off), 1.646, y, z); m.rotation.y = Math.PI / 2; sides.mats.push(m.material);
      }

      /* front door: opens when every window is lit */
      const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI); s.closePath(); return s; };
      const DX = -.52;
      add(new THREE.ShapeGeometry(arch(.84, .92)), new THREE.MeshBasicMaterial({ color: 0x6a6696 }), DX, .27, 1.004);
      add(new THREE.ShapeGeometry(arch(.7, .85)), new THREE.MeshBasicMaterial({ color: 0xffc58f }), DX, .27, 1.008);
      door = new THREE.Group(); door.position.set(DX - .35, .27, 1.02); home.add(door);
      add(new THREE.ExtrudeGeometry(arch(.7, .85), { depth: .06, bevelEnabled: false }), std(0xc4470f), .35, 0, 0, door);
      add(new THREE.SphereGeometry(.035, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe3c4 }), .57, .4, .09, door);

      /* stoop and porch light */
      box(.98, .27, .24, stone, DX, .135, 1.12); box(1.18, .18, .24, stone, DX, .09, 1.36); box(1.38, .09, .24, stone, DX, .045, 1.6);
      box(.18, .05, .16, trim, .1, 1.02, 1.08);
      add(new THREE.SphereGeometry(.075, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe2b8 }), .1, .94, 1.09);
      glow(.8, .1, .94, 1.22, .7);
      const porch = new THREE.PointLight(0xffa766, 2.2, 3.6, 2); porch.position.set(.05, .95, 1.55); home.add(porch);

      /* ground */
      const flat = (w, h, map, z, extra) => { const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...extra }), 0, 0, z); m.rotation.x = -Math.PI / 2; return m; };
      flat(4.8, 3.6, radial('rgba(34,32,62,1)', 'rgba(20,20,38,0)'), .2).position.y = -.01;
      pool = flat(3, 1.9, glowTex, 1.5, { blending: THREE.AdditiveBlending, opacity: .15 });
      pool.position.x = -.4; pool.position.y = .005;

      scene.add(new THREE.HemisphereLight(0xb6bcff, 0x1a1430, 1.5));
      const moon = new THREE.DirectionalLight(0x8f97ff, 1.5); moon.position.set(-4, 5, 4); scene.add(moon);
      const street = new THREE.DirectionalLight(0xff9a66, .5); street.position.set(5, 2, 2); scene.add(street);
      home.position.x = -.2;
      home.rotation.y = -.5;

      /* windows are clickable */
      const ray = new THREE.Raycaster(), at = new THREE.Vector2();
      const hit = e => {
        const r = canvas.getBoundingClientRect();
        at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
        ray.setFromCamera(at, camera);
        return ray.intersectObjects(windows.map(w => w.glass))[0]?.object.userData.key;
      };
      canvas.addEventListener('click', e => { const key = hit(e); if (key) pick(key); });
      canvas.addEventListener('pointermove', e => { canvas.style.cursor = hit(e) ? 'pointer' : ''; }, { passive: true });
    },
    resize({ camera }) {
      const tan = Math.tan(camera.fov * Math.PI / 360);
      const d = Math.max(2.66 / tan, 2.6 / (tan * camera.aspect));
      camera.position.set(0, 1.9 + d * .14, d);
      camera.lookAt(0, 1.86, 0);
    },
    frame(api, t, dt) {
      const k = S.reduce ? 1 : 1 - Math.exp(-6 * dt);
      const turn = -.5 + (S.reduce ? 0 : S.pointer.nx * .5 + Math.sin(t * .45) * .05);
      home.rotation.y = S.lerp(home.rotation.y, turn, k);
      for (const w of windows) {
        const lit = state.lit.has(w.key), now = state.now === w.key;
        const map = lit ? w.on : w.off;
        if (w.glass.material.map !== map) w.glass.material.map = map;
        w.glow.material.opacity = S.lerp(w.glow.material.opacity, lit ? (now ? .8 : .42) : 0, k);
      }
      const all = state.lit.size === state.total;
      sides.mats.forEach(m => { m.map = all ? sides.on : sides.off; });
      door.rotation.y = S.lerp(door.rotation.y, all ? -1.9 : 0, k * .6);
      pool.material.opacity = S.lerp(pool.material.opacity, .15 + .35 * state.lit.size / state.total, k);
    },
  });
}

/* ================= finale ================= */
function initFinale() {
  const end = root.querySelector('.fq-end');
  const lamp = end.querySelector('.fq-lamp');
  const hang = end.querySelector('.fq-hang');
  const beam = end.querySelector('.fq-beam');
  const stoop = end.querySelector('.fq-stoop');
  const word = end.querySelector('.fq-word');
  const letters = [...word.children];
  const mascot = end.querySelector('.fq-mascot');
  const body = mascot.querySelector(':scope > svg');
  const eyes = mascot.querySelector('.fq-eyes');
  const moths = [...end.querySelectorAll('.fq-moths i')];
  let lit = true, userLamp = false;

  /* ---------- light switch ---------- */
  const setLight = on => {
    lit = on;
    end.classList.toggle('is-off', !on);
    lamp.setAttribute('aria-pressed', String(on));
  };
  /* bulb warming up: two quick flickers */
  let flickers = [];
  const flicker = () => {
    flickers.forEach(clearTimeout);
    flickers = [[0, true], [90, false], [210, true], [280, false], [460, true]].map(([ms, on]) => setTimeout(() => setLight(on), ms));
  };
  lamp.addEventListener('click', () => {
    userLamp = true;
    lamp.classList.add('tug'); setTimeout(() => lamp.classList.remove('tug'), 160);
    flickers.forEach(clearTimeout);
    if (lit || S.reduce) setLight(!lit); else flicker();
  });
  if (!S.reduce) {
    setLight(false);
    S.whenVisible(end, () => setTimeout(() => { if (!userLamp) flicker(); }, 650), .55);
  }

  /* ---------- mascot sits on the letters ---------- */
  let spots = [], at = 3, hop = null, pos = null, mw = 0, mh = 0;
  const REST = 3;
  const measure = () => {
    const cs = getComputedStyle(word), size = parseFloat(cs.fontSize);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `900 ${size}px Figtree, Inter, system-ui, sans-serif`;
    const lh = parseFloat(cs.lineHeight) || size * 1.1;
    mw = mascot.offsetWidth; mh = mascot.offsetHeight;
    if (!mw) return;
    const s = letters.map(el => {
      const m = ctx.measureText(el.textContent);
      const base = (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
      return { x: el.offsetLeft + el.offsetWidth / 2 - mw / 2, y: el.offsetTop + base - m.actualBoundingBoxAscent - mh + size * .022, el };
    });
    spots = [s[0], s[1], s[2], { x: (s[2].x + s[3].x) / 2, y: (s[2].y + s[3].y) / 2 + size * .012, el: s[2].el, el2: s[3].el }, s[3], s[4]];
    hop = null;
    pos = { x: spots[at].x, y: spots[at].y };
    mascot.classList.add('placed');
    place();
  };
  const place = (sx = 1, sy = 1) => {
    mascot.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
    body.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  };
  S.fontsReady.then(() => { measure(); new ResizeObserver(measure).observe(stoop); });

  const step = el => { if (!el) return; el.classList.remove('step'); void el.offsetWidth; el.classList.add('step'); };
  const jump = to => {
    if (!spots.length) return;
    hop = { from: { x: pos.x, y: pos.y }, to, t: 0 };
    at = to;
  };

  /* ---------- pointer / touch ---------- */
  const aim = { x: 0, y: 0, until: 0 };
  let now = 0, idleAt = 3, idleLook = { x: 0, y: 0 };
  const point = e => { aim.x = e.clientX; aim.y = e.clientY; aim.until = now + (e.pointerType === 'mouse' ? 3.5 : 2.2); };
  end.addEventListener('pointermove', point, { passive: true });
  end.addEventListener('pointerdown', point, { passive: true });
  end.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') aim.until = 0; });

  let winkTimer = 0;
  mascot.addEventListener('click', () => {
    if (S.reduce) return;
    mascot.classList.add('wink'); clearTimeout(winkTimer); winkTimer = setTimeout(() => mascot.classList.remove('wink'), 420);
    jump(at);
  });

  if (S.reduce) return;

  /* ---------- frame ---------- */
  let nextBlink = 0, wasLit = false, swing = 0, eyeX = 0, eyeY = 0, squash = 1;
  S.onFrame((t, dt) => {
    now = t;
    const r = stoop.getBoundingClientRect();
    const active = t < aim.until;

    if (lit && !wasLit) nextBlink = Math.max(nextBlink, t + 1.1); // wake up with open eyes
    wasLit = lit;
    if (lit && t > nextBlink) {
      mascot.classList.add('blink'); setTimeout(() => mascot.classList.remove('blink'), 130);
      nextBlink = t + 1.6 + Math.random() * 3.2;
    }

    /* idle life: look around, wander now and then */
    if (!active && t > idleAt) {
      idleAt = t + 1.8 + Math.random() * 2;
      idleLook = { x: (Math.random() - .5) * 2, y: Math.random() * 1.2 - .4 };
      if (lit && !hop && Math.random() < .45) jump(S.clamp(at + (Math.random() < .5 ? -1 : 1), 0, spots.length - 1));
      else if (lit && !hop && at !== REST && Math.random() < .5) jump(at + Math.sign(REST - at));
    }

    if (spots.length) {
      if (lit && active && !hop) {
        const mx = aim.x - r.left - mw / 2;
        let best = 0;
        spots.forEach((s, i) => { if (Math.abs(s.x - mx) < Math.abs(spots[best].x - mx)) best = i; });
        if (best !== at) jump(at + Math.sign(best - at));
      }
      if (hop) {
        hop.t = Math.min(1, hop.t + dt / .36);
        const to = spots[hop.to], k = hop.t;
        const h = mh * .18 + Math.abs(to.x - hop.from.x) * .08;
        pos.x = S.lerp(hop.from.x, to.x, k);
        pos.y = S.lerp(hop.from.y, to.y, k) - Math.sin(Math.PI * k) * h;
        const air = Math.sin(Math.PI * k);
        place(1 - air * .06, 1 + air * .1);
        if (k >= 1) { hop = null; squash = 0; step(to.el); step(to.el2); }
      } else if (squash < 1) {
        squash = Math.min(1, squash + dt / .28);
        const q = Math.sin(Math.PI * squash) * .16;
        place(1 + q, 1 - q);
      }
    }

    /* eyes */
    let lx = idleLook.x, ly = idleLook.y;
    if (active && pos) {
      const cx = r.left + pos.x + mw / 2, cy = r.top + pos.y + mh / 2;
      lx = S.clamp((aim.x - cx) / 220, -1, 1); ly = S.clamp((aim.y - cy) / 160, -1, 1);
    }
    eyeX = S.damp(eyeX, lit ? lx : 0, 12, dt); eyeY = S.damp(eyeY, lit ? ly : 0, 12, dt);
    eyes.setAttribute('transform', `translate(${(eyeX * 15).toFixed(2)} ${(eyeY * 11).toFixed(2)})`);

    /* the lamp sways, the light follows */
    const lean = active ? S.clamp((aim.x / S.vw - .5) * -7, -4, 4) : 0;
    swing = S.damp(swing, lean + Math.sin(t * 1.1) * 1.1, 2.4, dt);
    hang.style.transform = `rotate(${swing.toFixed(2)}deg)`;
    beam.style.transform = `rotate(${(swing * 1.25).toFixed(2)}deg)`;

    if (lit) moths.forEach((m, i) => {
      const a = t * (1.1 + i * .37) * (i % 2 ? -1 : 1) + i * 1.9;
      const x = Math.cos(a) * (46 + i * 15) + Math.sin(t * 3.1 + i) * 9;
      const y = Math.sin(a * 1.6) * (22 + i * 7) + Math.cos(t * 4.3 + i * 2) * 6;
      m.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(Math.sin(a) * 30).toFixed(0)}deg)`;
    });
  }, end);
}
