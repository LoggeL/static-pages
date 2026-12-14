/* Chapter 60: integrations as a constellation around the Stoop mark, docking onto a live board. */
import { S, THREE } from './core.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const root = document.getElementById('integrations');
if (root) run();

function run() {
  const $ = s => root.querySelector(s);
  const main = $('.in-main'), orbitEl = $('.in-orbit'), canvas = $('canvas.stage');
  const board = $('.in-board'), view = $('.in-view'), info = $('.in-info'), panel = $('.in-panel');
  const keys = [...root.querySelectorAll('.in-key')];

  /* ang: resting angle on the orbit in degrees (135 = front left) */
  const ITEMS = [
    { key: 'github', name: 'GitHub', letter: 'G', color: '#565a7c', orbit: 0, ang: 135, what: 'Stars, issues, latest releases', tag: 'Works in any server', blocks: [['release', 'driftwood'], ['contributors', 'driftwood', 'demo']] },
    { key: 'steam', name: 'Steam', letter: 'S', color: '#2b8fb3', orbit: 0, ang: 225, what: 'Price, players, announcements', tag: 'Works in any server', blocks: [['steam']] },
    { key: 'twitch', name: 'Twitch', letter: 'T', color: '#8a6fe8', orbit: 0, ang: 315, what: 'Live status, stream, viewers', tag: 'Works in any server', blocks: [['live', 'mira'], ['subgoal', 'mira', 'demo']] },
    { key: 'weather', name: 'Weather', letter: 'W', color: '#d9981a', orbit: 0, ang: 45, what: 'Now and next days, Open-Meteo', tag: 'Works in any server', blocks: [['weather']] },
    { key: 'levels', name: 'Levels', letter: 'L', color: '#5865f2', orbit: 1, ang: 90, what: 'Leaderboard', tag: 'Example bot block', blocks: [['leaderboard', 'pixel']] },
    { key: 'mc', name: 'MC status', letter: 'M', color: '#22a85c', orbit: 1, ang: 180, what: 'Minecraft server', tag: 'Example bot block', blocks: [['minecraft', 'pixel']] },
    { key: 'youtube', name: 'YouTube', letter: 'Y', color: '#e5534b', orbit: 1, ang: 270, what: 'Latest video', tag: 'Editor demo example', blocks: [['video', 'mira']] },
    { key: 'uptime', name: 'Uptime', letter: 'U', color: '#c9705a', orbit: 1, ang: 0, what: 'Service status', tag: 'Editor demo example', blocks: [['uptime', 'driftwood']] },
  ];
  const BY = Object.fromEntries(ITEMS.map(i => [i.key, i]));
  const TOUR = ['github', 'twitch', 'steam', 'weather', 'levels', 'mc', 'youtube', 'uptime'];

  /* ---------- the board ---------- */
  const sun = '<circle cx="23" cy="22" r="11" fill="#f0b232"/>';
  const cloud = '<path d="M20 48h26a10 10 0 0 0 1-20 14 14 0 0 0-27-3A11.5 11.5 0 0 0 20 48Z" fill="#c9cbd6"/>';
  const wx = body => `<svg viewBox="0 0 60 60" aria-hidden="true">${body}</svg>`;
  const rain = '<path d="M24 52l-3 6M35 52l-3 6M46 52l-3 6" stroke="#5aa9e6" stroke-width="3" stroke-linecap="round"/>';
  const OWN = {
    steam: () => `<article class="sb" data-type="steam" style="--s-accent:#2b8fb3"><h4>Game on Steam</h4><p class="sb-title">Lantern Deep</p><div class="in-nums"><div><b>$14.99</b><span>price</span></div><div><b><span class="sb-dot"></span> <em data-players style="font-style:normal">3,208</em></b><span>playing now</span></div></div><p class="in-news">Announcement: patch 1.3 is out</p></article>`,
    weather: () => `<article class="sb" data-type="weather" style="--s-accent:#d9981a"><h4>Weather · your city</h4><div class="in-wx">${wx(sun + cloud + rain)}<b>7°</b><p class="sb-muted">Light rain</p></div><div class="in-days"><div>Tue${wx(sun.replace('cx="23" cy="22" r="11"', 'cx="30" cy="30" r="15"'))}<b>9°</b></div><div>Wed${wx(cloud + rain)}<b>6°</b></div><div>Thu${wx(sun + cloud)}<b>8°</b></div></div></article>`,
  };
  function makeBlocks(item) {
    return item.blocks.map(([type, server, demo]) => {
      const t = document.createElement('template');
      t.innerHTML = OWN[type] ? OWN[type]() : S.ui.block(type, server);
      const el = t.content.firstElementChild;
      el.dataset.from = item.key;
      el.style.setProperty('--c', item.color);
      if (demo) el.insertAdjacentHTML('beforeend', '<p class="in-demo">Editor demo example</p>');
      el.insertAdjacentHTML('beforeend', `<span class="in-src" style="--c:${item.color}" title="${item.name}" aria-hidden="true">${item.letter}</span>`);
      return el;
    });
  }
  // the built-in block that is on the board before anything else docks
  board.innerHTML = S.ui.block('poll', 'pixel');
  board.firstElementChild.insertAdjacentHTML('beforeend', '<img class="in-src" src="assets/stoop-mark.svg" alt="">');
  board.firstElementChild.dataset.from = 'stoop';
  S.ui.wire(board);

  const clearGhosts = () => {
    root.querySelectorAll('.in-ghost').forEach(g => g.remove());
    [...board.children].forEach(el => { el.style.visibility = ''; });
  };

  function dock(item, animate, reveal) {
    clearGhosts();
    const before = new Map([...board.children].map(el => [el, el.getBoundingClientRect().top]));
    [...board.children].forEach(el => { if (el.dataset.from === item.key) el.remove(); });
    const olds = [...board.children];
    const fresh = makeBlocks(item);
    board.prepend(...fresh);
    while (board.children.length > 4) board.lastElementChild.remove();
    view.scrollTop = 0;
    if (reveal) bringIntoView(fresh, animate);
    if (!animate) return;
    for (const el of olds) {
      if (!el.isConnected) continue;
      const d = before.get(el) - el.getBoundingClientRect().top;
      el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    const from = corePoint(), base = root.getBoundingClientRect();
    const rects = fresh.map(el => el.getBoundingClientRect());
    fresh.forEach((el, i) => {
      const r = rects[i];
      const ghost = el.cloneNode(true);
      ghost.classList.add('in-ghost'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
      Object.assign(ghost.style, { left: `${r.left - base.left}px`, top: `${r.top - base.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      root.append(ghost);
      el.style.visibility = 'hidden';
      const dx = from.x - (r.left + r.width / 2), dy = from.y - (r.top + r.height / 2);
      const a = ghost.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(.1) rotate(-10deg)`, opacity: 0 },
        { opacity: 1, offset: .18 },
        { transform: `translate(${dx * .42}px, ${dy * .5 - 70}px) scale(.62) rotate(-4deg)`, offset: .5 },
        { transform: 'none', opacity: 1 },
      ], { duration: 850, delay: i * 160, easing: 'cubic-bezier(.35,.65,.25,1)', fill: 'both' });
      a.onfinish = () => { ghost.remove(); el.style.visibility = ''; el.classList.add('in-landed'); };
    });
  }

  /* on small screens the board sits under the dock: scroll just far enough to show what landed */
  function bringIntoView(fresh, smooth) {
    const vh = window.innerHeight, dockTop = $('.in-dock').getBoundingClientRect().top;
    if (dockTop > vh) return; // the visitor has moved elsewhere
    const bottom = fresh[0].getBoundingClientRect().bottom;
    const by = Math.min(bottom + 16 - vh, dockTop - 72); // never push the dock under the header
    if (by > 1) window.scrollBy({ top: by, behavior: smooth ? 'smooth' : 'instant' });
  }

  /* ---------- selection ---------- */
  const st = { sel: null, aligned: false, burst: 10, hit: true, punch: 0, wave: 10, hover: null, drag: false };
  let pending = 0;
  // with reduced motion the 3D view is drawn only after a change (two passes: names follow the updated camera)
  let ready = false, dirty = 2;
  const invalidate = () => { dirty = 2; };

  function select(key, { animate = !S.reduce, reveal = false } = {}) {
    const item = BY[key];
    st.sel = key; st.aligned = true; st.burst = 0; st.hit = false;
    invalidate();
    keys.forEach(b => b.setAttribute('aria-pressed', b.dataset.key === key));
    info.style.setProperty('--c', item.color);
    const tile = document.createElement('i');
    tile.className = 'in-tile'; tile.textContent = item.letter; tile.setAttribute('aria-hidden', 'true');
    info.querySelector('.in-tile').replaceWith(tile);
    info.querySelector('.in-name').textContent = item.name;
    info.querySelector('.in-what').textContent = item.what;
    info.querySelector('.in-tag').textContent = item.tag;
    clearTimeout(pending);
    clearGhosts();
    if (animate) pending = setTimeout(() => dock(item, true, reveal), 620);
    else dock(item, false, reveal);
  }

  /* a slow tour until the visitor takes over */
  let touring = !S.reduce, started = false, clock = 0, next = .9, step = 0, resting = false;
  const takeOver = () => { touring = false; info.setAttribute('aria-live', 'polite'); }; // announce only the visitor's own picks
  main.addEventListener('pointerdown', takeOver);
  main.addEventListener('focusin', takeOver);
  panel.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') resting = true; });
  panel.addEventListener('pointerleave', () => { resting = false; });
  keys.forEach(b => b.addEventListener('click', () => { takeOver(); select(b.dataset.key, { reveal: true }); }));
  if (S.reduce) select('github', { animate: false });
  else {
    S.whenVisible(orbitEl, () => { started = true; }, .35);
    S.onFrame((t, dt) => {
      if (!started || !touring || resting) return;
      clock += dt;
      if (clock < next) return;
      select(TOUR[step++ % TOUR.length]);
      next = clock + 5.6;
    }, main);
    // the players number breathes a little, like a live block
    let beat = 0;
    S.onFrame((t, dt) => {
      beat += dt; if (beat < 2.2) return; beat = 0;
      const n = board.querySelector('[data-players]');
      if (n) n.textContent = (3190 + Math.round(Math.random() * 40)).toLocaleString('en-US');
    }, main);
  }

  /* ---------- "List your bot" pipeline ---------- */
  const pipe = $('.in-pipe'), steps = [...pipe.children];
  if (!S.reduce) {
    const ARRIVE = [0, 1.9, 3.8, 5.7];
    let pt = 0;
    const on = steps.map(() => true), fill = [-1, -1, -1];
    S.onFrame((t, dt) => {
      pt = (pt + dt) % 9;
      steps.forEach((li, i) => {
        const now = pt >= ARRIVE[i];
        if (now !== on[i]) { on[i] = now; li.classList.toggle('on', now); }
        if (i < 3) {
          const f = Math.round(S.smooth(pt, ARRIVE[i] + .6, ARRIVE[i + 1]) * 200) / 200;
          if (f !== fill[i]) { fill[i] = f; li.style.setProperty('--f', f); }
        }
      });
    }, pipe);
  }

  /* ---------- the constellation ---------- */
  let gl = null; // { api, sats }
  const ease = (cur, to, lambda, dt) => S.reduce ? to : S.damp(cur, to, lambda, dt);
  const tmp = new THREE.Vector3();

  function corePoint() {
    if (gl) {
      const r = canvas.getBoundingClientRect();
      tmp.set(0, 0, 0).project(gl.api.camera);
      return { x: r.left + (tmp.x + 1) / 2 * r.width, y: r.top + (1 - tmp.y) / 2 * r.height };
    }
    const r = orbitEl.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  const FOV = 32, TAN = Math.tan(FOV / 2 * Math.PI / 180);
  // where the chosen satellite parks, per orbit (narrow screens pull the outer one further in)
  const focusAngle = o => THREE.MathUtils.degToRad(o ? (compact ? 126 : 146) : 135);
  const TILT = [-.085, .075];
  const IDLE = [.11, -.065];
  const spin = [0, 0], vel = [...IDLE];
  let radii = [3.1, 4.6], baseD = 11, nearD = 10, camD = 14, az = 0, compact = false;
  const look = new THREE.Vector3(), target = new THREE.Vector3();

  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return tex;
  };
  const glowTex = () => canvasTex(128, 128, g => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(.6, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const rand = (a, b) => a + Math.random() * (b - a);

  /* S.stage builds a whole scene inside the first frame it is near, which stalls that frame.
     So this one is put together ahead of time, in small idle slices after the page has loaded. */
  const slice = () => new Promise(done => {
    const soon = S.near(canvas, .8); // (nearly) on screen already: do not dawdle
    if (window.requestIdleCallback) requestIdleCallback(() => done(), { timeout: soon ? 50 : 600 });
    else setTimeout(done, soon ? 0 : 40);
  });

  async function build() {
    await slice();
    if (!S.hasWebGL()) { canvas.parentElement.classList.add('no-webgl'); return; }
    await slice();
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, .1, 200);
    const api = { canvas, renderer, scene, camera, width: 0, height: 0 };
    await slice();
    // environment light: compile the filter's and the room's shaders without blocking, then run the pass
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    const probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const precompile = async objects => {
      renderer.setRenderTarget(probe); // the filter renders off screen
      const jobs = objects.map(o => renderer.compileAsync(o, camera));
      renderer.setRenderTarget(null);
      await Promise.all(jobs);
    };
    try { // the filter's shaders are only reachable through internals; if those change, the pass compiles them itself
      pmrem._setSize(128); pmrem._allocateTargets().dispose();
      await precompile([pmrem._ggxMaterial, pmrem._blurMaterial].map(m => new THREE.Mesh(new THREE.PlaneGeometry(), m)));
    } catch (err) { console.info('environment prewarm skipped:', err.message); }
    await slice();
    await precompile([room]);
    probe.dispose();
    await slice();
    scene.environment = pmrem.fromScene(room, .04, .1, 100, { size: 128 }).texture;
    scene.environmentIntensity = .55;
    pmrem.dispose();
    await slice();
    scene.add(new THREE.AmbientLight(0xffffff, .2));
    const warm = new THREE.DirectionalLight(0xffe6da, 1.35); warm.position.set(-4, 5, 6); scene.add(warm);
    const rim = new THREE.DirectionalLight(0x6f7bff, 2.4); rim.position.set(6, 1.5, -3); scene.add(rim);
    const porch = new THREE.PointLight(0xff6a30, 5, 7, 1.6); porch.position.set(0, -1.4, 1); scene.add(porch);

    const glow = glowTex();
    const sprite = (color, opacity, size) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.set(size, size, 1); return s;
    };

    /* core: the Stoop mark, extruded, sitting on three steps */
    const core = new THREE.Group(); scene.add(core);
    const halo = sprite(0xff5b2e, .55, 5.2); halo.position.z = -.6; scene.add(halo);
    const mat = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: .28, metalness: 0, clearcoat: 1, clearcoatRoughness: .12, ...extra });
    const mark = new THREE.Group(); core.add(mark);
    const MARK = 1.6;
    const data = await new SVGLoader().loadAsync('assets/stoop-mark.svg').catch(() => null);
    if (data) {
      // the mark keeps its brand colours: mostly self-lit, with only a thin glossy coat
      const flat = (color, lit) => mat('#000000', { emissive: color, emissiveIntensity: lit, color: new THREE.Color(color).multiplyScalar(.22), roughness: .5, clearcoat: .5, envMapIntensity: .3, specularIntensity: .25 });
      const mats = [flat('#ff5b2e', .74), flat('#ffbba6', .8), flat('#ffffff', .82)];
      for (const [i, path] of data.paths.entries()) {
        await slice();
        const slab = i === 0;
        const geo = new THREE.ExtrudeGeometry(path.toShapes(), {
          depth: slab ? 40 : 14, bevelEnabled: true, bevelThickness: slab ? 10 : 6,
          bevelSize: slab ? 8 : 3, bevelOffset: slab ? -8 : -1.5, bevelSegments: 5, curveSegments: 20,
        });
        geo.translate(-128, -128, slab ? -20 : 30);
        mark.add(new THREE.Mesh(geo, mats[Math.min(i, 2)]));
      }
      const k = MARK / 256;
      mark.scale.set(k, -k, k);
    } else mark.add(new THREE.Mesh(new RoundedBoxGeometry(MARK, MARK, .6, 5, .3), mat('#ff5b2e')));
    await slice();

    const steps3d = new THREE.Group(); scene.add(steps3d);
    [[1.66, .65], [2.04, .9], [2.42, 1.15]].forEach(([w, d], i) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, .1, d, 3, .045), mat(['#3a3550', '#2c2940', '#211f32'][i], { roughness: .4 }));
      m.position.set(0, -1.02 - i * .12, -.08 + i * .07);
      steps3d.add(m);
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: glow, color: 0xff5b2e, opacity: .2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = -1.42; scene.add(pool);

    const wave = new THREE.Mesh(new THREE.TorusGeometry(.98, .022, 8, 90), new THREE.MeshBasicMaterial({ color: 0xffbba6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(wave);

    await slice();

    /* orbits and the dust that rides them */
    const orbits = [0, 1].map(o => {
      const g = new THREE.Group(); g.rotation.z = TILT[o]; scene.add(g);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, o ? .0022 : .0032, 5, 240), new THREE.MeshBasicMaterial({ color: o ? 0x8f97f8 : 0xffbba6, transparent: true, opacity: o ? .34 : .3, depthWrite: false }));
      ring.rotation.x = Math.PI / 2; g.add(ring);
      const N = o ? 170 : 120, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const a = Math.random() * Math.PI * 2, r = 1 + rand(-.045, .045) * Math.random();
        pos.set([Math.cos(a) * r, rand(-.025, .025), Math.sin(a) * r], i * 3);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: glow, color: o ? 0xaab0ff : 0xffd2c2, size: .09, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.add(dust);
      return { g, ring, dust };
    });
    const starPos = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) starPos.set([rand(-17, 17), rand(-9, 10), rand(-16, -5)], i * 3);
    const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ map: glow, color: 0xf6f1ea, size: .11, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(stars);

    /* satellites */
    const mainGeo = new RoundedBoxGeometry(.98, .98, .44, 5, .21), botGeo = new RoundedBoxGeometry(.64, .64, .64, 4, .17);
    const mainFace = new THREE.PlaneGeometry(.83, .83), botFace = new THREE.PlaneGeometry(.54, .54);
    await S.fontsReady;
    const sats = [];
    for (const [i, item] of ITEMS.entries()) {
      if (i % 2 === 0) await slice();
      const bot = item.orbit === 1;
      const group = new THREE.Group(); scene.add(group);
      const box = new THREE.Group(); group.add(box);
      const m = mat(item.color, { emissive: item.color, emissiveIntensity: .16, roughness: .3, clearcoatRoughness: .24 }); // soft reflections, no mirror squares behind the letter
      box.add(new THREE.Mesh(bot ? botGeo : mainGeo, m));
      const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
      const face = new THREE.Mesh(bot ? botFace : mainFace, faceMat);
      face.position.z = (bot ? .32 : .22) + .006; box.add(face);
      if (!bot) { const back = face.clone(); back.position.z *= -1; back.rotation.y = Math.PI; box.add(back); }
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
      label.renderOrder = 3; scene.add(label);
      const aura = sprite(item.color, 0, bot ? 2.2 : 3.2); group.add(aura); aura.renderOrder = -1;
      faceMat.map = canvasTex(256, 256, g => {
        g.font = '800 178px Figtree, Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        const box2 = g.measureText(item.letter);
        const y = 128 + (box2.actualBoundingBoxAscent - box2.actualBoundingBoxDescent) / 2;
        g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 14; g.shadowOffsetY = 7; g.fillStyle = '#fff'; g.fillText(item.letter, 128, y);
      });
      label.material.map = canvasTex(512, 96, g => {
        g.font = '650 50px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const w = g.measureText(item.name).width + 52;
        label.userData.pill = w / 96; // visible width per unit of label height
        g.beginPath(); g.roundRect(256 - w / 2, 8, w, 80, 40); g.fillStyle = 'rgba(14,14,24,.82)'; g.fill();
        g.lineWidth = 2; g.strokeStyle = 'rgba(246,241,234,.2)'; g.stroke();
        g.fillStyle = '#f6f1ea'; g.fillText(item.name, 256, 51);
      });
      sats.push({ item, i, group, box, mat: m, label, aura, base: THREE.MathUtils.degToRad(item.ang), size: bot ? .64 : .98, k: 1 });
    }
    await slice();

    /* energy: a burst and a steady trickle from the chosen satellite into the core */
    const stream = (n, size) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(999), 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glow, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.frustumCulled = false; scene.add(pts);
      const seed = Array.from({ length: n }, (_, i) => ({ d: i / n, j: [rand(-.4, .4), rand(-.4, .4), rand(-.4, .4)] }));
      return { pts, seed, n };
    };
    const burst = stream(90, .34), trickle = stream(28, .2);
    const white = new THREE.Color('#ffffff');

    const A = new THREE.Vector3(), C = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, .5);
    const bez = (s, u, jit, out) => {
      const v = 1 - u, f = Math.sin(u * Math.PI);
      out[0] = v * v * A.x + 2 * v * u * C.x + u * u * Z.x + jit[0] * f * s;
      out[1] = v * v * A.y + 2 * v * u * C.y + u * u * Z.y + jit[1] * f * s;
      out[2] = v * v * A.z + 2 * v * u * C.z + u * u * Z.z + jit[2] * f * s;
    };
    const out = [0, 0, 0];

    let since = performance.now();
    const breathe = async () => { if (performance.now() - since > 5) { await slice(); since = performance.now(); } };
    const textures = new Set();
    scene.traverse(o => { if (o.material?.map) textures.add(o.material.map); });
    for (const tex of textures) { renderer.initTexture(tex); await breathe(); }
    for (const child of [...scene.children]) { renderer.compile(child, camera, scene); await breathe(); }
    await renderer.compileAsync(scene, camera);
    await slice();

    gl = { api, sats, core, halo, wave, orbits, stars, burst, trickle, white, A, C, bez, out };
    fit();
    if (st.aligned && st.sel) spin[BY[st.sel].orbit] = focusAngle(BY[st.sel].orbit) - THREE.MathUtils.degToRad(BY[st.sel].ang);
    // first draw off screen, a few objects more each time, so the buffers go up in portions too
    const things = scene.children.filter(o => !o.isLight);
    things.forEach(o => { o.userData.shown = o.visible; o.visible = false; });
    frame(api, 0, 0);
    for (let i = 0; i < things.length; i += 6) {
      things.slice(i, i + 6).forEach(o => { o.visible = o.userData.shown; });
      await slice();
      renderer.render(scene, camera);
    }
    ready = true;
    new ResizeObserver(fit).observe(canvas);
    canvas.addEventListener('webglcontextrestored', invalidate);
    wireCanvas();
    invalidate();
  }

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!gl || !w || !h) return;
    const { api } = gl;
    api.width = w; api.height = h;
    api.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, S.mobile ? 1.5 : 2));
    api.renderer.setSize(w, h, false);
    api.camera.aspect = w / h; api.camera.updateProjectionMatrix();
    resize(api);
    // resizing wipes the canvas: repaint in the same frame
    if (ready) { if (S.reduce) frame(api, 0, 0); frame(api, performance.now() / 1000, 0); api.renderer.render(api.scene, api.camera); }
  }

  function resize(api) {
    const aspect = api.width / api.height;
    compact = api.width < 560;
    radii = compact ? [2.4, 3.15] : [3.1, 4.5];
    const halfW = radii[1] + (compact ? .55 : .9), halfH = compact ? 2.65 : 3.05;
    baseD = Math.max(halfW / (TAN * aspect), halfH / TAN);
    nearD = Math.max(baseD * (compact ? .95 : .86), halfW * .99 / (TAN * aspect)); // zoom in only as far as the width allows
    camD = baseD * 1.12;
  }

  function frame(api, t, dt) {
    const { sats, core, halo, wave, orbits, stars, burst, trickle, white, A, C, bez, out } = gl;
    const still = S.reduce, T = still ? 0 : t;
    const chosen = st.sel ? sats.find(s => s.item.key === st.sel) : null;
    const focused = st.aligned ? chosen : null;

    for (let o = 0; o < 2; o++) {
      if (focused && focused.item.orbit === o) {
        let to = focusAngle(o) - focused.base;
        to += Math.round((spin[o] - to) / (Math.PI * 2)) * Math.PI * 2;
        spin[o] = still ? to : S.damp(spin[o], to, 3.6, dt); vel[o] = 0;
      } else if (!st.drag) {
        vel[o] = ease(vel[o], IDLE[o], 1.6, dt); if (still) vel[o] = 0;
        spin[o] += vel[o] * dt;
      }
      orbits[o].ring.scale.setScalar(radii[o]);
      orbits[o].dust.scale.set(radii[o], 1, radii[o]);
      orbits[o].dust.rotation.y = -spin[o];
    }

    st.burst += dt; st.wave += dt;
    if (!st.hit && st.burst > .72 && !still) { st.hit = true; st.punch = 1; st.wave = 0; }
    st.punch = S.damp(st.punch, 0, 4.5, dt);

    for (const s of sats) {
      const o = s.item.orbit, a = s.base + spin[o], R = radii[o];
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      s.group.position.set(x * Math.cos(TILT[o]), x * Math.sin(TILT[o]) + Math.sin(T * 1.1 + s.i * 1.7) * .09, z);
      const on = s === chosen, hov = st.hover === s;
      s.k = still ? (on ? 1.12 : 1) : S.damp(s.k, (on ? 1.12 : chosen && st.aligned ? .92 : 1) * (hov ? 1.12 : 1) * (compact ? 1.08 : 1), 6, dt);
      s.group.scale.setScalar(s.k);
      s.box.quaternion.copy(api.camera.quaternion);
      s.box.rotateY(Math.sin(T * .7 + s.i * 2.1) * (on ? .2 : .4) + .24);
      s.box.rotateX(Math.sin(T * .5 + s.i) * .16);
      s.mat.emissiveIntensity = ease(s.mat.emissiveIntensity, on ? .5 : .16, 5, dt);
      s.aura.material.opacity = ease(s.aura.material.opacity, on ? .55 : hov ? .3 : 0, 5, dt);
      // names keep the same size on screen at any depth
      const lh = (compact ? 22 : 26) * 2 * TAN * api.camera.position.distanceTo(s.group.position) / api.height;
      s.label.scale.set(lh * 512 / 96, lh, 1);
      s.label.position.copy(s.group.position);
      s.label.position.y -= s.size * s.k * .64 + lh * .6;
      if (!on) clearOfCore(api, s.label.position, (compact ? 22 : 26) * (s.label.userData.pill || 2) / 2, compact ? 11 : 13);
      s.label.visible = !!s.label.material.map && (!compact || on);
      s.label.material.opacity = on ? 1 : .42 + .5 * S.smooth(z, -R, R * .6);
    }

    /* camera: overview, or swoop towards the chosen one */
    // lean towards the chosen one (little sideways, so the far side stays in frame)
    if (focused) { const p = focused.group.position; target.set(p.x * (compact ? .08 : .16), p.y * .34, p.z * .34); }
    else target.set(0, 0, 0);
    target.y -= compact ? .08 : .66;
    if (still) look.copy(target); else look.lerp(target, 1 - Math.exp(-3 * dt));
    const wantD = focused ? nearD : baseD;
    camD = still ? wantD : S.damp(camD, wantD, 2.6, dt);
    const par = S.fine && !still;
    const swing = focused && !still ? Math.sin(Math.min(1, st.burst / 1.5) * Math.PI) * -.17 : 0;
    az = ease(az, (focused ? -.1 : 0) + (par ? S.pointer.nx * .2 : 0), 3, dt);
    const el = (compact ? .56 : .48) + (par ? S.pointer.ny * .1 : 0), h = az + swing;
    api.camera.position.set(look.x + Math.sin(h) * Math.cos(el) * camD, look.y + Math.sin(el) * camD, look.z + Math.cos(h) * Math.cos(el) * camD);
    api.camera.lookAt(look);

    /* core */
    core.quaternion.copy(api.camera.quaternion);
    core.rotateY(Math.sin(T * .55) * .3 + .08);
    core.rotateX(Math.sin(T * .4) * .06);
    core.position.y = Math.sin(T * .9) * .05;
    core.scale.setScalar((compact ? 1.08 : 1) * (1 + st.punch * .14));
    halo.material.opacity = .5 + Math.sin(T * 1.3) * .06 + st.punch * .45;
    const w = Math.min(1, st.wave / 1);
    wave.quaternion.copy(api.camera.quaternion);
    wave.scale.setScalar(1 + w * 1.1);
    wave.material.opacity = st.wave < 1 ? (1 - w) * .9 : 0;
    stars.rotation.z = Math.sin(T * .03) * .05;

    /* energy */
    if (chosen) {
      A.copy(chosen.group.position);
      C.copy(A).multiplyScalar(.5); C.y += 1.8;
      burst.pts.material.color.set(chosen.item.color).lerp(white, .38);
      trickle.pts.material.color.copy(burst.pts.material.color);
    }
    const fill = (str, at) => {
      const arr = str.pts.geometry.attributes.position.array;
      for (let i = 0; i < str.n; i++) {
        const u = at(str.seed[i]);
        if (u < 0 || u > 1) { arr[i * 3 + 1] = 999; continue; }
        bez(1, u, str.seed[i].j, out); arr.set(out, i * 3);
      }
      str.pts.geometry.attributes.position.needsUpdate = true;
    };
    const live = chosen && !still;
    fill(burst, p => live ? (st.burst - .08 - p.d * .55) / .62 : -1);
    fill(trickle, p => live && st.burst > .9 ? (t * .42 + p.d) % 1 : -1);
  }

  /* a name that would sit behind the mark slides out beside it (sizes in screen px) */
  const at = new THREE.Vector3(), mid = new THREE.Vector3();
  function clearOfCore(api, pos, halfW, halfH) {
    const cam = api.camera, depth = cam.position.distanceTo(pos), coreDepth = cam.position.length();
    if (depth <= coreDepth) return;
    const half = .84 / (coreDepth * TAN) * api.height / 2;
    at.copy(pos).project(cam); mid.set(0, 0, 0).project(cam);
    const dx = (at.x - mid.x) * api.width / 2, dy = Math.abs(at.y - mid.y) * api.height / 2;
    const need = half + halfW;
    if (Math.abs(dx) >= need || dy >= half + halfH) return;
    const push = (Math.sign(dx) || -1) * need - dx;
    pos.addScaledVector(mid.set(1, 0, 0).applyQuaternion(cam.quaternion), push * 2 * depth * TAN / api.height);
  }

  /* ---------- pointer: drag to spin, tap a satellite ---------- */
  function pick(cx, cy) {
    if (!gl) return null;
    const r = canvas.getBoundingClientRect(), { camera } = gl.api;
    const x = cx - r.left, y = cy - r.top;
    let best = null, bestD = Infinity;
    for (const s of gl.sats) {
      const dist = tmp.copy(s.group.position).distanceTo(camera.position);
      tmp.copy(s.group.position).project(camera);
      const sx = (tmp.x + 1) / 2 * r.width, sy = (1 - tmp.y) / 2 * r.height;
      const rad = Math.max(24, s.size * s.k * r.height / (2 * dist * TAN) * .8);
      if (Math.hypot(sx - x, sy - y) < rad && dist < bestD) { best = s; bestD = dist; }
    }
    return best;
  }
  function wireCanvas() {
    let down = null;
    canvas.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, lt: e.timeStamp, v: 0 };
    });
    canvas.addEventListener('pointermove', e => {
      if (!down) {
        if (e.pointerType !== 'mouse') return;
        const over = pick(e.clientX, e.clientY);
        if (over !== st.hover) { st.hover = over; invalidate(); }
        canvas.classList.toggle('is-over', !!st.hover);
        return;
      }
      const ax = Math.abs(e.clientX - down.x), ay = Math.abs(e.clientY - down.y);
      if (!st.drag && ax > 7 && ax > ay) {
        st.drag = true; st.aligned = false;
        canvas.classList.add('is-drag');
        try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      }
      if (!st.drag) return;
      const d = (e.clientX - down.lx) * -.0065;
      spin[0] += d; spin[1] += d * .7;
      invalidate();
      down.v = d / Math.max(.008, (e.timeStamp - down.lt) / 1000);
      down.lx = e.clientX; down.lt = e.timeStamp;
    });
    const end = e => {
      if (!down) return;
      if (st.drag) {
        const v = S.reduce ? 0 : S.clamp(down.v, -4, 4);
        vel[0] = v; vel[1] = v * .7;
      } else if (e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) {
        const s = pick(e.clientX, e.clientY);
        if (s) select(s.item.key, { reveal: true });
        else st.punch = S.reduce ? 0 : .6;
      }
      down = null; st.drag = false; canvas.classList.remove('is-drag');
      invalidate();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => { st.hover = null; canvas.classList.remove('is-over'); invalidate(); });
  }

  S.onFrame((t, dt) => {
    if (!ready || !S.near(canvas, .05)) return;
    if (S.reduce) { if (!dirty) return; dirty--; } // still picture: idle until something changes
    const { api } = gl;
    frame(api, t, dt);
    if (!S.reduce || !dirty) api.renderer.render(api.scene, api.camera);
  }, canvas);

  let building = false;
  const start = () => {
    if (building) return;
    building = true;
    build().catch(err => { console.error(err); gl = null; canvas.parentElement.classList.add('no-webgl'); });
  };
  const afterLoad = () => setTimeout(start, 400);
  if (document.readyState === 'complete') afterLoad(); else addEventListener('load', afterLoad, { once: true });
  S.onFrame(start, orbitEl); // jumped straight here: begin at once
}
