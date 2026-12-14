/* 90 · Start: setting up a board = climbing three steps of a front stoop. */
import { S, THREE } from './core.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const root = document.getElementById('start');
if (root) start();

function start() {
  const $ = s => root.querySelector(s);
  const $$ = s => [...root.querySelectorAll(s)];

  /* ---------- the finished board (same in both modes) ---------- */
  const board = $('.st-board');
  board.innerHTML = S.ui.board('pixel', { types: ['banner', 'event', 'poll', 'roles'], theme: 'dark' });
  board.querySelector('.sb-roles').classList.add('wide');
  S.ui.wire(board);

  if (S.reduce || !S.hasWebGL()) {   // CSS default is the illustrated staircase
    // nothing to jump to there, so the step titles are plain text
    $$('.st-jump').forEach(b => { const t = document.createElement('span'); t.className = b.className; t.append(...b.childNodes); b.replaceWith(t); });
    return;
  }

  /* ---------- timeline ---------- */
  const RANGES = [[.09, .31], [.31, .53], [.53, .74]];
  const FINALE = .74;
  const stageOf = p => p < RANGES[0][0] ? 0 : p < RANGES[1][0] ? 1 : p < RANGES[2][0] ? 2 : p < FINALE ? 3 : 4;
  const helloAt = p => S.smooth(p, .73, .752);   // "Come on in."
  const openAt = p => S.smooth(p, .735, .835);    // door
  const appearAt = p => S.smooth(p, .79, .9);     // board

  root.classList.add('is-live');
  root.dataset.stage = '0';

  const pin = $('.st-pin'), canvas = $('canvas.stage');
  const steps = $$('.st-step').map(li => ({ li, label: li.querySelector('.st-label'), holo: li.querySelector('.st-holo'), ats: [...li.querySelectorAll('[data-at]')].map(el => [el, +el.dataset.at]) }));
  const climb = $$('.st-climb button');
  const flood = $('.st-flood'), dusk = $('.st-dusk'), beam = $('.st-beam'), beamPoly = beam.querySelector('polygon'), beamPath = beam.querySelector('path'), beamGrad = beam.querySelector('linearGradient');
  const finale = $('.st-finale'), welcome = $('.st-welcome'), cta = $('.st-cta'), boardWrap = $('.st-boardwrap');

  const jumpTo = p => {
    const span = root.offsetHeight - S.vh;
    scrollTo({ top: root.getBoundingClientRect().top + scrollY + span * p, behavior: 'smooth' });
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-jump]');
    if (b) { const [a, z] = RANGES[+b.dataset.jump]; jumpTo(a + (z - a) * .86); }
  });
  finale.addEventListener('focusin', () => { if (S.progress(root) < .9) jumpTo(.97); });

  /* ---------- DOM state from scroll ---------- */
  let P = 0, lastP = -1, stage = 0;
  const update = p => {
    const k = stageOf(p);
    if (k !== stage || lastP < 0) {
      stage = k; root.dataset.stage = k;
      steps.forEach((s, i) => { s.li.classList.toggle('is-active', k === i + 1); s.li.classList.toggle('is-done', k > i + 1); });
      climb.forEach((b, i) => { b.classList.toggle('lit', k > i + 1); k === i + 1 ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
    }
    steps.forEach((s, i) => {
      const [a, z] = RANGES[i];
      const v = p >= z ? 1.01 : (p - a) / (z - a);
      for (const [el, at] of s.ats) el.classList.toggle('on', v >= at);
    });
  };
  S.onFrame(() => {
    P = S.progress(root);
    if (Math.abs(P - lastP) > 1e-4) { update(P); lastP = P; }
  }, root);
  update(0);

  /* ---------- layout cache (no per-frame layout reads) ---------- */
  const L = { w: 1, h: 1, narrow: false, cardTop: 1, cards: [], boardH: 1, boardCx: 0, boardTop: 0, fit: 1 };
  const offsetIn = el => { let x = 0, y = 0, n = el; while (n && n !== pin) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };
  const measure = () => {
    L.w = pin.clientWidth; L.h = pin.clientHeight; L.narrow = L.w <= 900;
    // the holo / sheet rects without their transforms
    L.cards = steps.map(s => {
      if (L.narrow) { const h = s.li.offsetHeight, w = s.li.offsetWidth; const bottom = parseFloat(getComputedStyle(s.li).bottom) || 12; return { x: (L.w - w) / 2, y: L.h - bottom - h, w, h, holoY: L.h - bottom - s.holo.offsetHeight }; }
      const h = s.holo.offsetHeight, w = s.holo.offsetWidth, x = s.holo.offsetLeft, y = s.holo.offsetTop - h / 2;
      return { x, y, w, h };
    });
    L.cardTop = L.narrow ? Math.min(...L.cards.map(c => c.y)) : L.h;
    // finale: shrink the board if the column does not fit the screen
    const chrome = welcome.offsetHeight + cta.offsetHeight + 2 * 16 + 24;
    const sheet = board.firstElementChild;
    sheet.classList.remove('t1', 't2', 't3');
    if (L.narrow) for (const level of ['t1', 't2', 't3']) { if (board.offsetHeight <= L.h - 64 - chrome) break; sheet.classList.add(level); }
    const bh = board.offsetHeight;
    L.fit = Math.min(1, (L.h - 64 - chrome) / Math.max(1, bh));
    L.boardH = bh;
    boardWrap.style.height = L.fit < 1 ? `${bh * L.fit}px` : '';
    const r = offsetIn(boardWrap);
    L.boardTop = r.y; L.boardCx = r.x + r.w / 2;
  };
  new ResizeObserver(() => measure()).observe(pin);
  new ResizeObserver(() => requestAnimationFrame(measure)).observe(board);   // measure() may resize the board
  S.fontsReady.then(measure);

  build();

  /* =================================================================== 3D */
  // Not S.stage: it builds and compiles everything in one go once the chapter comes near, a long hitch
  // on a slow CPU. Here the scene is put together ahead of time, one small slice at a time.
  function build() {
    let api = null, W = null, started = false;
    const waiting = () => S.near(root, 1);   // the visitor is (almost) here
    let since = 0;   // when the current run of work began
    const slice = () => {
      const near = waiting();
      if (near && performance.now() - since < 6) return Promise.resolve();   // still room in this frame
      return new Promise(done => {
        const go = () => { since = performance.now(); done(); };
        if (near) requestAnimationFrame(() => setTimeout(go, 0));
        else if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 500 });
        else setTimeout(go, 50);
      });
    };

    const make = async () => {
      await S.fontsReady; await slice();
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .1, 200);
      api = { renderer, scene, camera, width: 0, height: 0 };
      const view = await world(api, slice);

      const fit = () => {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        api.width = w; api.height = h;
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, S.mobile ? 1.5 : 1.75));
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
        view.resize(); measure();
      };
      await slice(); fit();
      new ResizeObserver(fit).observe(canvas);

      // warm up, piece by piece: shader programs, textures, then geometry and shadows by drawing
      const parts = scene.children.filter(o => !o.isLight);
      const seen = new Set();
      for (const o of parts) {
        const fresh = [];
        o.traverse(c => { if (c.material && !seen.has(c.material)) { seen.add(c.material); fresh.push(c); } });
        for (const c of fresh) { await slice(); await renderer.compileAsync(c, camera, scene); }
      }
      for (const t of new Set([...seen].flatMap(m => [m.map, m.bumpMap]).filter(Boolean))) { await slice(); renderer.initTexture(t); }
      const shown = parts.map(o => o.visible);
      parts.forEach(o => { o.visible = false; });
      for (let i = 0; i < parts.length; i += 2) {
        await slice();
        for (const o of parts.slice(i, i + 2)) o.visible = true;
        renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
      }
      parts.forEach((o, i) => { o.visible = shown[i]; });
      W = view;
      root.classList.add('is-gl');
    };
    const start = () => {
      if (started) return;
      started = true;
      // no context or a broken scene: back to the illustrated staircase
      make().catch(err => { console.error(err); W = null; root.classList.remove('is-live'); });
    };

    const whenIdle = () => window.requestIdleCallback ? requestIdleCallback(start, { timeout: 2500 }) : setTimeout(start, 1200);
    if (document.readyState === 'complete') whenIdle(); else addEventListener('load', whenIdle, { once: true });

    S.onFrame((t, dt) => {
      if (!W) { if (!started && waiting()) start(); return; }
      if (!S.near(canvas, .05)) return;
      W.frame(api, t, dt);
      api.renderer.render(api.scene, api.camera);
    });
  }

  async function world(api, slice) {
    const { renderer, scene, camera } = api;
    const narrowGL = S.mobile;
    renderer.setClearColor(0x0a0a12, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    scene.fog = new THREE.Fog(0x12111f, 24, 52);

    /* ----- helpers ----- */
    let seed = 7;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const tex = (w, h, draw, { repeat = false, data = false } = {}) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      if (!data) t.colorSpace = THREE.SRGBColorSpace;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    };
    const std = (color, rough = .85, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
    const additive = (extra = {}) => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, ...extra });

    const statics = new Map();   // material -> [{geo, matrix, cast}]
    const dummy = new THREE.Object3D();
    /** queue a static piece; all pieces of one material become a single mesh */
    const put = (geo, mat, x, y, z, { rx = 0, ry = 0, rz = 0, cast = true, sx = 1, sy = 1, sz = 1 } = {}) => {
      dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
      const key = mat.uuid + (cast ? 'c' : '');
      if (!statics.has(key)) statics.set(key, { mat, cast, list: [] });
      statics.get(key).list.push(geo.clone().applyMatrix4(dummy.matrix));
    };
    const bake = async () => {
      for (const { mat, cast, list } of statics.values()) {
        await slice();
        const flat = list.map(g => g.index ? g.toNonIndexed() : g);
        const merged = new THREE.BufferGeometry();
        for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
          const total = flat.reduce((n, g) => n + g.attributes.position.count, 0);
          const arr = new Float32Array(total * size);
          let o = 0;
          for (const g of flat) { arr.set(g.attributes[name].array, o); o += g.attributes.position.count * size; }
          merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
        }
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = cast; m.receiveShadow = true;
        scene.add(m);
      }
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const rbox = (w, h, d, r = .03) => new RoundedBoxGeometry(w, h, d, 2, r);
    const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
    /** plane whose UVs are world units / tile, so textures keep their scale */
    const wallPlane = (w, h, x, y, tile = 2) => {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv, pos = g.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + x) / tile, (pos.getY(i) + y) / tile);
      return g;
    };

    await slice();
    /* ----- textures ----- */
    const brickTex = tex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#2a2028'; g.fillRect(0, 0, w, h);
      const rows = 14, bw = w / 5, bh = h / rows;
      for (let r = 0; r < rows; r++) for (let c = -1; c < 5; c++) {
        const x = c * bw + (r % 2) * bw / 2, y = r * bh;
        g.fillStyle = `hsl(${350 + rnd() * 24}, ${24 + rnd() * 14}%, ${24 + rnd() * 11}%)`;
        const draw = ox => { g.beginPath(); g.roundRect(ox + 4, y + 4, bw - 8, bh - 8, 5); g.fill(); };
        const hue = g.fillStyle; draw(x); if (x + bw > w) { g.fillStyle = hue; draw(x - w); }
      }
      for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,220,200'},${rnd() * .09})`; g.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 6, 2 + rnd() * 4); }
    }, { repeat: true });
    await slice();
    const stoneTex = tex(512, 512, (g, w, h) => {
      g.fillStyle = '#b9b3bd'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = rnd(); g.fillStyle = v < .5 ? `rgba(40,32,52,${rnd() * .28})` : `rgba(255,248,240,${rnd() * .22})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, rnd() * rnd() * 4.5 + .6, 0, 7); g.fill(); }
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(30,24,44,${rnd() * .07})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 20 + rnd() * 60, 0, 7); g.fill(); }
    }, { repeat: true });
    await slice();
    const paveTex = tex(512, 512, (g, w, h) => {
      g.fillStyle = '#0c0b13'; g.fillRect(0, 0, w, h);
      const s = w / 4;
      for (let r = 0; r < 4; r++) for (let c = -1; c < 4; c++) { g.fillStyle = `hsl(248, ${10 + rnd() * 8}%, ${19 + rnd() * 8}%)`; g.beginPath(); g.roundRect(c * s + (r % 2) * s / 2 + 3, r * s + 3, s - 6, s - 6, 8); g.fill(); }
      for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * .06})`; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
    }, { repeat: true });
    paveTex.repeat.set(26, 26);
    await slice();
    const glowTex = tex(256, 256, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,255,255,.55)'); gr.addColorStop(.5, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
    const fadeTex = tex(8, 256, (g, w, h) => {  // opaque at the bottom of the uv space, clear at the top
      const gr = g.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    await slice();
    const spillTex = tex(256, 256, (g, w, h) => {  // soft sided trapezoid of light, bright at the top of the canvas (door side)
      for (let y = 0; y < h; y++) {
        const t = y / h, half = w * (.27 + .2 * t), a = Math.pow(1 - t, 1.1) * .95 + .05;
        const gr = g.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.22, `rgba(255,255,255,${a})`); gr.addColorStop(.78, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(w / 2 - half, y, half * 2, 1);
      }
    });

    await slice();
    /* ----- sky, stars, moon ----- */
    const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          vec3 ink = vec3(.039,.039,.071), mid = vec3(.085,.082,.165), low = vec3(.150,.125,.250);
          vec3 c = mix(low, mid, smoothstep(-.02,.14,d.y));
          c = mix(c, ink, smoothstep(.12,.42,d.y));
          c += vec3(.11,.045,.02) * exp(-pow((d.y-.0)*9.,2.)) * smoothstep(.9,.2,abs(d.x));
          c = mix(c, ink, smoothstep(.02,-.3,d.y));
          gl_FragColor = vec4(c,1.);
        }`,
    }));
    sky.renderOrder = -10; scene.add(sky);

    const uTime = { value: 0 }, uPx = { value: 1 };
    const points = (n, seedFn, vertex, fragment, extra = {}) => {
      const pos = new Float32Array(n * 3), rand = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { pos.set(seedFn(i), i * 3); rand.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aR', new THREE.BufferAttribute(rand, 4));
      const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime, uPx }, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra }));
      p.frustumCulled = false; scene.add(p); return p;
    };
    points(narrowGL ? 420 : 800, () => { const x = (rnd() - .5) * 90, y = .5 + Math.pow(rnd(), 1.3) * 38; return [x, y, -28 - rnd() * 14]; },
      `attribute vec4 aR; uniform float uTime, uPx; varying float vA;
       void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv;
         vA = (.3 + .7*aR.x*aR.x) * (.7 + .3*sin(uTime*(.6+aR.y*2.2) + aR.z*6.28));
         gl_PointSize = (1.2 + aR.w*aR.w*aR.w*3.6) * uPx; }`,
      `varying float vA; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(1.,.95,.9, smoothstep(.5,.1,d)*vA); }`);

    await slice();
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(256, 256, (g) => {
      const gr = g.createRadialGradient(128, 128, 40, 128, 128, 128); gr.addColorStop(0, 'rgba(190,190,255,.28)'); gr.addColorStop(1, 'rgba(190,190,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      const m = document.createElement('canvas'); m.width = m.height = 256; const c = m.getContext('2d');
      c.fillStyle = '#ffeedd'; c.beginPath(); c.arc(128, 128, 46, 0, 7); c.fill();
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(150, 112, 41, 0, 7); c.fill();
      g.drawImage(m, 0, 0);
    }), transparent: true, depthWrite: false, fog: false }));
    moon.position.set(12.4, 11, -20); moon.scale.set(5.2, 5.2, 1); scene.add(moon);

    /* ----- ground ----- */
    put(new THREE.PlaneGeometry(90, 70), std(0xffffff, .95, 0, { map: paveTex }), 0, 0, 0, { rx: -Math.PI / 2, cast: false });

    await slice();
    /* ----- the house ----- */
    const brick = std(0xffffff, .92, 0, { map: brickTex, bumpMap: brickTex, bumpScale: 2.4 });
    const trim = std(0x6d5a74, .7);
    const trimDark = std(0x2b2238, .8);
    const HW = 3.5, HH = 5.9;
    const wall = (x0, x1, y0, y1) => put(wallPlane(x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2), brick, (x0 + x1) / 2, (y0 + y1) / 2, 0, { cast: false });
    wall(-HW, -.74, 0, HH); wall(.74, HW, 0, HH); wall(-.74, .74, 4.45, HH); wall(-.74, .74, 0, 1.2);
    for (const s of [-1, 1]) put(box(.3, HH, .7), brick, s * (HW - .15), HH / 2, -.36, { cast: false });
    // cornice and roof line
    put(box(HW * 2 + .34, .16, .46), trim, 0, HH + .02, .06);
    put(box(HW * 2 + .18, .2, .34), trimDark, 0, HH - .16, .04);
    put(box(HW * 2 + .5, .1, .56), trimDark, 0, HH + .15, .08);
    for (let i = 0; i < 27; i++) put(box(.12, .12, .14), trim, -HW + .18 + i * ((HW * 2 - .36) / 26), HH - .31, .14);
    put(box(.5, .9, .4), brick, -2.3, HH + .6, -.5);
    put(box(.62, .12, .5), trimDark, -2.3, HH + 1.08, -.5);
    // water table
    put(box(HW * 2 - 0, .12, .14), trimDark, 0, .5, .02);

    await slice();
    // door frame
    for (const s of [-1, 1]) {
      put(rbox(.2, 3.24, .16), trim, s * .83, 2.82, .06);
      put(rbox(.3, .26, .22), trim, s * .83, 1.34, .07);
      put(rbox(.3, .18, .22), trim, s * .83, 4.42, .07);
    }
    put(rbox(1.9, .2, .2), trim, 0, 4.55, .08);
    put(rbox(2.12, .1, .3), trim, 0, 4.7, .12);
    put(box(1.46, .1, .14), trim, 0, 3.9, .02);

    // transom over the door
    const transomMat = basic(0xffffff, { map: tex(512, 160, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffd9a2'); gr.addColorStop(1, '#e8773a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#2b2238'; g.lineWidth = 9;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); }
      g.strokeRect(0, 0, w, h);
    }), toneMapped: false, color: 0x777777 });
    const transom = new THREE.Mesh(new THREE.PlaneGeometry(1.44, .48), transomMat);
    transom.position.set(0, 4.2, .005); scene.add(transom);

    await slice();
    // windows
    const frameMat = trim;
    const windowTex = (warm, curtain) => tex(256, 420, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h * .62, 10, w / 2, h * .55, h * .72);
      gr.addColorStop(0, warm[0]); gr.addColorStop(1, warm[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (curtain) {
        g.fillStyle = curtain;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(w * .46, 0); g.quadraticCurveTo(w * .36, h * .45, w * .06, h * .66); g.lineTo(0, h * .68); g.fill();
        g.beginPath(); g.moveTo(w, 0); g.lineTo(w * .54, 0); g.quadraticCurveTo(w * .64, h * .45, w * .94, h * .66); g.lineTo(w, h * .68); g.fill();
      }
      g.fillStyle = 'rgba(30,16,30,.75)'; g.beginPath(); g.arc(w * .7, h - 66, 30, 0, 7); g.fill(); g.fillRect(w * .7 - 22, h - 50, 44, 50);
      g.strokeStyle = '#2b2238'; g.lineWidth = 11; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h * .42); g.lineTo(w, h * .42); g.stroke(); g.lineWidth = 18; g.strokeRect(0, 0, w, h);
    });
    const winWarm = basic(0xbdbdbd, { map: windowTex(['#ffd9a0', '#a8481f'], 'rgba(120,40,30,.62)'), toneMapped: false });
    await slice();
    const winCool = basic(0xaaaaaa, { map: windowTex(['#9aa3ff', '#232a70'], 'rgba(20,20,60,.6)'), toneMapped: false });
    await slice();
    const winDark = std(0x1a1830, .2, .4);
    const addWindow = (x, y, w, h, mat) => {
      put(new THREE.PlaneGeometry(w, h), mat, x, y, .015, { cast: false });
      put(rbox(w + .2, .12, .14), frameMat, x, y + h / 2 + .06, .05);
      put(rbox(w + .32, .1, .24), frameMat, x, y - h / 2 - .05, .1);
      for (const s of [-1, 1]) put(box(.08, h, .1), frameMat, x + s * (w / 2 + .03), y, .04);
    };
    addWindow(-2.22, 2.78, 1.02, 1.55, winWarm);
    addWindow(2.22, 2.78, 1.02, 1.55, winCool);
    addWindow(-2.22, 4.86, .86, .9, winDark);
    addWindow(0, 5.12, .7, .62, winDark);
    addWindow(2.22, 4.86, .86, .9, winWarm);
    await slice();
    // window boxes
    const leaf = std(0x2c5248, .9, 0, { flatShading: true });
    const leaf2 = std(0x3a6a52, .9, 0, { flatShading: true });
    const ico = new THREE.IcosahedronGeometry(1, 0);
    for (const x of [-2.22, 2.22]) {
      put(rbox(1.18, .2, .22), trimDark, x, 1.82, .2);
      for (let i = 0; i < 16; i++) { const r = .06 + rnd() * .07; put(ico, rnd() < .5 ? leaf : leaf2, x - .5 + i / 15, 1.95 + rnd() * .06, .2 + rnd() * .06, { sx: r, sy: r, sz: r, rx: rnd() * 3, ry: rnd() * 3 }); }
    }

    await slice();
    /* ----- the stoop ----- */
    const stoneRiser = std(0x6f6a7c, .9, 0, { map: stoneTex, bumpMap: stoneTex, bumpScale: 1.2 });
    const stoneTread = std(0xa59fac, .82, 0, { map: stoneTex, bumpMap: stoneTex, bumpScale: 1 });
    const STEPS = [
      { top: .4, z0: 2.2, z1: 3.0, w: 3.9 },
      { top: .8, z0: 1.4, z1: 2.2, w: 3.45 },
      { top: 1.2, z0: 0, z1: 1.4, w: 3.05 },
    ];
    STEPS.forEach(s => {
      const d = s.z1 - s.z0, cz = (s.z0 + s.z1) / 2;
      put(box(s.w, s.top - .09, d), stoneRiser, 0, (s.top - .09) / 2, cz);
      put(rbox(s.w + .12, .1, d + .09, .025), stoneTread, 0, s.top - .05, cz + .045);
    });
    // cheek blocks at the foot of the rails
    for (const s of [-1, 1]) {
      put(rbox(.36, .5, .36, .04), stoneRiser, s * 2.2, .25, 2.98);
      put(rbox(.46, .1, .46, .03), stoneTread, s * 2.2, .55, 2.98);
    }

    await slice();
    // step lights (LED under each nosing) and numbers
    const leds = STEPS.map(s => {
      const m = basic(0x000000, { toneMapped: false });
      const bar = new THREE.Mesh(box(s.w - .1, .024, .02), m);
      bar.position.set(0, s.top - .118, s.z1 + .014); scene.add(bar);
      const gm = additive({ map: fadeTex, color: 0xff6a2e, opacity: 0 });
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(s.w - .1, .3), gm);
      wash.position.set(0, s.top - .258, s.z1 + .012); wash.rotation.z = Math.PI; scene.add(wash);
      return { m, gm };
    });
    const numTex = n => tex(128, 128, g => {
      g.font = '800 104px Figtree, Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(n, 64, 70);
    });
    const nums = STEPS.map((s, i) => {
      const m = new THREE.MeshBasicMaterial({ map: numTex(i + 1), transparent: true, depthWrite: false, color: 0x8d86a0, toneMapped: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), m);
      p.position.set(0, s.top - .26, s.z1 + .022); scene.add(p);
      return m;
    });

    await slice();
    // iron railings
    const iron = std(0x2a2636, .34, .85);
    const brass = std(0xe0a864, .28, .9, { emissive: 0x2a1404 });
    const rod = (a, b, r, mat) => {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), dir = vb.clone().sub(va), len = dir.length();
      dummy.position.copy(va).addScaledVector(dir, .5); dummy.scale.set(1, 1, 1);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); dummy.updateMatrix();
      const key = mat.uuid + 'c';
      if (!statics.has(key)) statics.set(key, { mat, cast: true, list: [] });
      statics.get(key).list.push(cyl(r, r, len, 8).applyMatrix4(dummy.matrix));
      dummy.quaternion.identity();
    };
    for (const s of [-1, 1]) {
      const foot = [s * 2.2, 1.35, 2.98], bend = [s * 1.46, 2.12, 1.35], wallEnd = [s * 1.46, 2.12, .02];
      rod([s * 2.2, .5, 2.98], foot, .048, iron);
      rod(foot, bend, .042, iron); rod(bend, wallEnd, .042, iron);
      rod([s * 1.46, 1.2, 1.3], bend, .044, iron);
      rod([s * 2.2, .82, 2.98], [s * 1.46, 1.46, 1.35], .02, iron);
      rod([s * 1.46, 1.46, 1.35], [s * 1.46, 1.46, .02], .02, iron);
      put(new THREE.SphereGeometry(.088, 16, 12), brass, foot[0], foot[1] + .06, foot[2]);
      for (let i = 1; i <= 5; i++) {
        const t = i / 6, x = s * S.lerp(2.2, 1.46, t), z = S.lerp(2.98, 1.35, t), yTop = S.lerp(1.35, 2.12, t), yBot = z > 2.2 ? .4 : z > 1.4 ? .8 : 1.2;
        rod([x, yBot, z], [x, yTop, z], .016, iron);
      }
      for (const z of [.9, .46]) rod([s * 1.46, 1.2, z], [s * 1.46, 2.12, z], .016, iron);
    }

    await slice();
    // welcome mat
    const mat = std(0xffffff, 1, 0, { map: tex(512, 300, (g, w, h) => {
      g.fillStyle = '#4a2a22'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,170,120'},${rnd() * .25})`; g.fillRect(rnd() * w, rnd() * h, 2, 6); }
      g.strokeStyle = '#d98a5a'; g.lineWidth = 8; g.strokeRect(22, 22, w - 44, h - 44);
      g.fillStyle = '#f0b48c'; g.font = '800 112px Figtree, Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STOOP', w / 2, h / 2 + 8);
    }) });
    put(new THREE.PlaneGeometry(1.15, .66), mat, 0, 1.204, .55, { rx: -Math.PI / 2, cast: false });

    await slice();
    // pots and shrubs
    const clay = std(0x7b3f31, .8);
    for (const s of [-1, 1]) {
      const x = s * 1.14, z = .42;
      put(cyl(.2, .14, .36, 14), clay, x, 1.38, z);
      put(cyl(.225, .225, .06, 14), clay, x, 1.56, z);
      for (let i = 0; i < 22; i++) { const r = .07 + rnd() * .08, a = rnd() * 6.28, rr = rnd() * .14, yy = rnd() * .4; put(ico, rnd() < .5 ? leaf : leaf2, x + Math.cos(a) * rr * (1 - yy), 1.66 + yy, z + Math.sin(a) * rr * (1 - yy), { sx: r, sy: r, sz: r, rx: rnd() * 3, ry: rnd() * 3 }); }
    }
    for (const [cx, cz, n, sc] of [[-2.75, .7, 40, 1], [2.85, .75, 40, 1.05], [-3.5, 1.5, 18, .7], [3.55, 1.9, 16, .6]]) {
      for (let i = 0; i < n; i++) { const r = (.13 + rnd() * .2) * sc, a = rnd() * 6.28, rr = rnd() * .55 * sc; put(ico, rnd() < .55 ? leaf : leaf2, cx + Math.cos(a) * rr, r * .55 + rnd() * .35 * sc * (1 - rr), cz + Math.sin(a) * rr * .6, { sx: r, sy: r, sz: r, rx: rnd() * 3, ry: rnd() * 3 }); }
    }
    await slice();
    // a tree beside the house
    const bark = std(0x2a1e28, 1);
    rod([-5.6, 0, -.6], [-5.5, 2.6, -.7], .16, bark); rod([-5.5, 2.3, -.7], [-4.9, 3.4, -.8], .07, bark); rod([-5.5, 2.1, -.7], [-6.3, 3.2, -.6], .08, bark);
    for (let i = 0; i < 170; i++) { const r = .16 + rnd() * .27, a = rnd() * 6.28, b = Math.acos(2 * rnd() - 1), rr = .2 + Math.sqrt(rnd()) * 1.3; put(ico, rnd() < .6 ? leaf : leaf2, -5.55 + Math.sin(b) * Math.cos(a) * rr * 1.1, 3.9 + Math.cos(b) * rr, -.8 + Math.sin(b) * Math.sin(a) * rr * .7, { sx: r, sy: r, sz: r, rx: rnd() * 3, ry: rnd() * 3, cast: false }); }

    await slice();
    // neighbours
    const nb = basic(0x1d1b36), nbRoof = basic(0x17152c), nbWarm = basic(0x9c6440), nbCool = basic(0x474f9c);
    const roofGeo = (w, h) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: .4, bevelEnabled: false }); };
    for (const [x, z, w, h] of [[-9.4, -7, 4.4, 4.2], [8.2, -6, 4, 4.8], [13.2, -9, 4.6, 3.8], [-15, -10, 5, 5], [-5.6, -12, 3.6, 4.4], [5.8, -13, 3.4, 5.2]]) {
      put(box(w, h, .4), nb, x, h / 2, z, { cast: false });
      put(roofGeo(w + .4, 1.5), nbRoof, x, h, z - .2, { cast: false });
      // the two houses on the right stay dark: their windows would sit behind the chapter rail
      for (let cx = 0; cx < 3; cx++) for (let cy = 0; cy < 3; cy++) if (rnd() < .34) {
        const glow = rnd() < .72 ? nbWarm : nbCool;
        if (x !== 8.2 && x !== 13.2) put(new THREE.PlaneGeometry(.3, .44), glow, x - w * .28 + cx * w * .28, 1 + cy * 1.05, z + .22, { cast: false });
      }
    }

    await slice();
    /* ----- porch lamp ----- */
    const LX = 1.3, LY = 3.38, LZ = .34;
    put(box(.16, .32, .05), iron, LX, LY + .16, .03);
    rod([LX, LY + .3, .03], [LX, LY + .36, LZ], .022, iron);
    put(new THREE.ConeGeometry(.2, .16, 4), iron, LX, LY + .27, LZ, { ry: Math.PI / 4 });
    put(new THREE.SphereGeometry(.03, 8, 8), brass, LX, LY + .37, LZ);
    put(box(.18, .04, .18), iron, LX, LY - .2, LZ);
    for (const dx of [-.11, .11]) for (const dz of [-.11, .11]) rod([LX + dx * .7, LY - .19, LZ + dz * .7], [LX + dx, LY + .19, LZ + dz], .012, iron);
    const glassMat = basic(0xffd9a0, { toneMapped: false });
    const glass = new THREE.Mesh(cyl(.13, .09, .38, 4), glassMat);
    glass.position.set(LX, LY, LZ); glass.rotation.y = Math.PI / 4; scene.add(glass);
    const sprite = (color, sx, sy, opacity) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.scale.set(sx, sy, 1); scene.add(s); return s;
    };
    const lampGlow = sprite(0xff9a4a, 2.2, 2.2, .75); lampGlow.position.set(LX, LY, LZ + .16);
    const lampCore = sprite(0xffe2b8, .7, .8, .85); lampCore.position.set(LX, LY, LZ + .18);

    await slice();
    /* ----- the door ----- */
    const paint = std(0x333b8c, .46, .12);
    const paintHi = std(0x414aa6, .42, .12);
    const door = new THREE.Group(); door.position.set(-.72, 1.2, -.03); scene.add(door);
    const part = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; door.add(o); return o; };
    part(rbox(1.44, 2.66, .08, .015), paint, .72, 1.33, 0);
    for (const x of [.4, 1.04]) { part(rbox(.5, .72, .04, .015), paintHi, x, .56, .05); part(rbox(.5, 1.14, .04, .015), paintHi, x, 1.78, .05); }
    part(new THREE.SphereGeometry(.055, 16, 12), brass, 1.29, 1.14, .13);
    part(cyl(.03, .03, .09, 8), brass, 1.29, 1.14, .08).rotation.x = Math.PI / 2;
    part(rbox(.34, .075, .02, .008), brass, .72, 1.06, .06);
    part(new THREE.TorusGeometry(.085, .016, 8, 24), brass, .72, 2.5, .06);

    await slice();
    /* ----- inside: warm room with the finished board ----- */
    const roomTex = tex(512, 640, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h * .42, 20, w / 2, h * .5, h * .7);
      gr.addColorStop(0, '#fff2da'); gr.addColorStop(.4, '#ffbd78'); gr.addColorStop(1, '#b8461a');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(110,30,10,.18)'; for (let x = 20; x < w; x += 58) g.fillRect(x, 0, 10, h);
    });
    const roomMat = basic(0xffffff, { map: roomTex, toneMapped: false });
    const floorMat = basic(0x8a4420, { toneMapped: false });
    put(new THREE.PlaneGeometry(2.4, 3.4), roomMat, 0, 2.8, -1.62, { cast: false });
    for (const s of [-1, 1]) put(new THREE.PlaneGeometry(1.62, 3.4), roomMat, s * 1.15, 2.8, -.82, { ry: -s * Math.PI / 2, cast: false });
    put(new THREE.PlaneGeometry(2.4, 1.62), floorMat, 0, 1.19, -.82, { rx: -Math.PI / 2, cast: false });

    const inner = new THREE.Group(); inner.position.set(0, 2.56, -1.15); scene.add(inner);
    const tiles = [['banner', 0, .46, 1.12, .46], ['event', -.29, -.03, .54, .42], ['poll', .29, -.03, .54, .42], ['roles', 0, -.47, 1.12, .36]];
    const tileMats = [];
    for (const [type, x, y, w, h] of tiles) {
      await slice();
      const m = basic(0xffffff, { map: S.tex(type, { w: Math.round(w * 880), h: Math.round(h * 880) }), transparent: true, toneMapped: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, 0); inner.add(p);
      tileMats.push(m);
    }

    await slice();
    // light that pours out when the door opens
    const spills = [];
    const spill = (w, d, x, y, z, strength) => {
      const m = additive({ map: spillTex, color: 0xff9c55, opacity: 0 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
      p.position.set(x, y, z); p.rotation.x = -Math.PI / 2; scene.add(p); spills.push([m, strength]);
    };
    spill(2.9, 1.45, 0, 1.212, .73, .85);
    spill(3.4, .84, 0, .812, 1.83, .42);
    spill(3.9, .84, 0, .412, 2.63, .26);
    const rays = [];
    const ray = (pts, strength) => {
      const g = new THREE.BufferGeometry();
      const [a, b, c, d] = pts;   // a,b at the door (uv v=0), c,d far away (v=1)
      g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...b, ...d, ...c], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1], 2));
      const m = additive({ map: fadeTex, color: 0xff9a52, opacity: 0, side: THREE.DoubleSide });
      scene.add(new THREE.Mesh(g, m)); rays.push([m, strength]);
    };
    ray([[-.7, 1.22, .06], [-.7, 3.8, .06], [-2.5, 1.22, 3], [-2.1, 3.9, 2.6]], .17);
    ray([[.7, 1.22, .06], [.7, 3.8, .06], [2.5, 1.22, 3], [2.1, 3.9, 2.6]], .17);
    ray([[-.7, 3.8, .06], [.7, 3.8, .06], [-2.1, 4.1, 2.6], [2.1, 4.1, 2.6]], .1);
    const doorGlow = sprite(0xffa45c, 5, 6, 0); doorGlow.position.set(0, 2.6, .2);

    await slice();
    /* ----- holo emitters: a ring and a column of light on the active step ----- */
    const EMIT = STEPS.map((s, i) => new THREE.Vector3(i === 2 ? .95 : 1.25, s.top + .012, s.z1 - .36));
    const emitter = new THREE.Group(); scene.add(emitter);
    const ringMat = additive({ color: 0xffbba6, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(.17, .2, 40), ringMat); ring.rotation.x = -Math.PI / 2; emitter.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(.27, .283, 40), ringMat); ring2.rotation.x = -Math.PI / 2; emitter.add(ring2);
    const coneMat = additive({ map: fadeTex, color: 0x8f86ff, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.36, .18, .72, 32, 1, true), coneMat); cone.position.y = .36; emitter.add(cone);
    const puck = sprite(0xffb08a, .7, .42, .9); emitter.add(puck); puck.position.y = .02;

    await bake();

    await slice();
    /* ----- fireflies ----- */
    points(narrowGL ? 26 : 46, i => {
      const side = i % 2 ? 1 : -1;
      return [side * (1.7 + rnd() * 3.6), .5 + rnd() * 3, .6 + rnd() * 3.6];
    },
      `attribute vec4 aR; uniform float uTime, uPx; varying float vA;
       void main(){ vec3 p = position; float t = uTime*(.18+aR.x*.22);
         p.x += sin(t*1.7+aR.y*6.28)*.55 + sin(t*3.1+aR.z*6.28)*.18;
         p.y += sin(t*2.3+aR.z*6.28)*.34; p.z += cos(t*1.3+aR.w*6.28)*.4;
         vec4 mv = modelViewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mv;
         vA = smoothstep(-.2,.9, sin(uTime*(.7+aR.w*1.6)+aR.y*20.));
         gl_PointSize = (90.+aR.x*60.) * uPx / -mv.z; }`,
      `varying float vA; void main(){ float d = length(gl_PointCoord-.5);
         float a = smoothstep(.5,.0,d); gl_FragColor = vec4(1.,.86,.42, (a*a*.6 + smoothstep(.13,.06,d))*vA); }`);

    await slice();
    /* ----- lights ----- */
    scene.add(new THREE.HemisphereLight(0x6a73c4, 0x1d1420, 1.25));
    const moonLight = new THREE.DirectionalLight(0x93a2ff, .95); moonLight.position.set(-7, 9, 7); scene.add(moonLight);
    const porch = new THREE.SpotLight(0xffa762, 46, 16, 1.16, .85, 1.7);
    porch.position.set(LX - .05, LY, .95); porch.target.position.set(-.1, .4, 2.5); scene.add(porch, porch.target);
    porch.castShadow = true;
    porch.shadow.mapSize.setScalar(narrowGL ? 512 : 1024);
    porch.shadow.bias = -.0006; porch.shadow.normalBias = .02; porch.shadow.radius = 4;
    porch.shadow.camera.near = .2; porch.shadow.camera.far = 14;
    const lampLight = new THREE.PointLight(0xff9448, 7.5, 9, 1.8); lampLight.position.set(LX, LY, LZ + .3); scene.add(lampLight);
    const inside = new THREE.PointLight(0xffb26c, 0, 12, 1.6); inside.position.set(0, 2.9, -.55); scene.add(inside);
    const stepLight = new THREE.PointLight(0xff7a38, 0, 4, 1.8); scene.add(stepLight);
    const fill = new THREE.DirectionalLight(0x5865f2, .38); fill.position.set(8, 3, 5); scene.add(fill);

    /* ----- camera ----- */
    const K = [
      { p: 0, pos: [0, 2.3, 15.6], at: [0, 2.7, 0] },
      { p: .035, pos: [0, 2.3, 15.6], at: [0, 2.7, 0] },
      { p: .15, pos: [-.75, 2.05, 12.4], at: [0, 1.85, 1.2] },
      { p: .27, pos: [-.6, 2.1, 12.1], at: [0, 1.88, 1.2] },
      { p: .37, pos: [.6, 2.65, 11.6], at: [0, 2.15, .9] },
      { p: .49, pos: [.48, 2.7, 11.3], at: [0, 2.18, .9] },
      { p: .59, pos: [-.1, 3.3, 10.9], at: [0, 2.45, .4] },
      { p: .72, pos: [0, 3.35, 10.5], at: [0, 2.48, .4] },
      { p: .9, pos: [0, 2.75, 8.7], at: [0, 2.6, 0] },
      { p: 1, pos: [0, 2.75, 8.45], at: [0, 2.6, 0] },
    ];
    const camPos = new THREE.Vector3(), camAt = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
    let zoomK = 1, offXIntro = 0;
    const pose = p => {
      let i = 0; while (i < K.length - 2 && p > K[i + 1].p) i++;
      const a = K[i], b = K[i + 1], t = S.smooth(p, a.p, b.p);
      camPos.fromArray(a.pos).lerp(vA.fromArray(b.pos), t);
      camAt.fromArray(a.at).lerp(vB.fromArray(b.at), t);
      // the little hop of taking a step
      if (i === 2 + 1 || i === 4 + 1) camPos.y += Math.sin(t * Math.PI) * .2;
      if (zoomK !== 1) camPos.sub(camAt).multiplyScalar(zoomK).add(camAt);
    };

    const toScreen = v => { vA.copy(v).project(camera); return [(vA.x + 1) / 2 * L.w, (1 - vA.y) / 2 * L.h]; };
    const doorC = new THREE.Vector3(0, 2.55, 0), doorT = new THREE.Vector3(0, 3.85, 0), doorB = new THREE.Vector3(0, 1.2, 0);
    const stoopT = new THREE.Vector3(0, 4.45, .05), stoopB = new THREE.Vector3(0, .1, 3);

    const resize = () => {
      const aspect = api.width / api.height;
      const narrow = api.width <= 900;
      if (narrow) { camera.fov = 40; zoomK = S.clamp(.72 / aspect, 1, 1.55); offXIntro = 0; }
      else { camera.fov = 35; zoomK = S.clamp(1.5 / aspect, 1, 1.3); offXIntro = .11; }
      camera.updateProjectionMatrix();
      uPx.value = renderer.getPixelRatio() * S.clamp(api.height / 900, .7, 1.2);
    };

    let sp = -1, lastAngle = -1, warm = 0;
    const lit = [0, 0, 0];
    const emitAt = new THREE.Vector3().copy(EMIT[0]);

    const frame = (api, t, dt) => {
      if (sp < 0 || Math.abs(P - sp) > .5) sp = P; else sp = S.damp(sp, P, 7, dt);
      uTime.value = t;
      const open = openAt(sp), appear = appearAt(sp), k = stageOf(P);

      /* camera */
      pose(sp);
      if (L.narrow) camPos.sub(camAt).multiplyScalar(1 - .15 * (1 - S.smooth(sp, .04, .15))).add(camAt);
      if (S.fine) { camPos.x += S.pointer.nx * .55 * (1 - open * .7); camPos.y -= S.pointer.ny * .3 * (1 - open * .7); }
      camera.position.copy(camPos); camera.lookAt(camAt);
      const narrow = L.narrow;
      const introness = 1 - S.smooth(sp, .04, .15);
      // wide: headline on the left, house to the right of it
      const offX = -offXIntro * introness;
      let offY = 0;
      if (narrow) {
        // fit the stoop into the space between the header and the sheet
        const top = 76, bottom = L.cardTop + 4, framing = (1 - introness) * (1 - open);
        camera.clearViewOffset(); camera.updateMatrixWorld();
        let yT = toScreen(stoopT)[1], yB = toScreen(stoopB)[1];
        const k = 1 + Math.max(0, (yB - yT) / Math.max(1, bottom - top) - 1) * framing;
        if (k > 1.001) {
          camPos.sub(camAt).multiplyScalar(k).add(camAt);
          camera.position.copy(camPos); camera.updateMatrixWorld();
          yT = toScreen(stoopT)[1]; yB = toScreen(stoopB)[1];
        }
        offY = ((yT + yB) / 2 - (top + bottom) / 2) / L.h * framing - .075 * introness;
      }
      camera.setViewOffset(api.width, api.height, offX * api.width, offY * api.height, api.width, api.height);
      camera.updateMatrixWorld();

      /* steps light up */
      let active = -1;
      for (let i = 0; i < 3; i++) {
        const [a, z] = RANGES[i];
        const on = S.smooth(sp, a - .035, a + .035);
        const now = on * (1 - S.smooth(sp, z - .02, z + .04));
        lit[i] = on;
        if (k === i + 1) active = i;
        const flick = 1 + Math.sin(t * 2.2 + i) * .03;
        const power = (on * .55 + now * .45 + open * .2) * flick;
        leds[i].m.color.setRGB(S.lerp(.09, 1, power), S.lerp(.07, .55, power), S.lerp(.11, .28, power), THREE.SRGBColorSpace);
        leds[i].gm.opacity = on * .2 + now * .5;
        nums[i].color.setRGB(S.lerp(.45, 1, on), S.lerp(.42, .82, on), S.lerp(.55, .66, on), THREE.SRGBColorSpace);
        nums[i].opacity = 1 - S.smooth(sp, .75, .8);   // gone before the finale button arrives
      }
      if (active >= 0) {
        if (emitter.userData.i !== active) { emitter.userData.i = active; emitter.userData.born = t; }
        emitAt.copy(EMIT[active]);
      }
      emitter.position.copy(emitAt);
      const eOn = active >= 0 ? S.clamp((t - (emitter.userData.born ?? t)) * 2.5) : 0;
      emitter.visible = eOn > 0;
      ringMat.opacity = eOn * (.75 + Math.sin(t * 3) * .2);
      ring2.scale.setScalar(1 + ((t * .6) % 1) * .45);
      coneMat.opacity = eOn * (.34 + Math.sin(t * 5.3) * .04);
      puck.material.opacity = eOn * .9;
      stepLight.position.set(emitAt.x * .45, emitAt.y + .55, emitAt.z + .35);
      stepLight.intensity = S.damp(stepLight.intensity, active >= 0 ? 4.2 : 0, 5, dt);

      /* lamp */
      const flicker = 1 + Math.sin(t * 11.3) * Math.sin(t * 7.1) * .035;
      porch.intensity = 46 * flicker;
      lampLight.intensity = 7.5 * flicker;
      lampGlow.material.opacity = .72 * flicker;

      /* door */
      const angle = open * 1.84;
      door.rotation.y = angle;
      inside.intensity = open * 26;
      const flood01 = S.smooth(sp, .745, .83) * (1 - S.smooth(sp, .86, .97) * .5);
      doorGlow.material.opacity = open * .34 * (1 - appear * .45);
      for (const [m, s] of spills) m.opacity = open * s;
      for (const [m, s] of rays) m.opacity = open * s * (1 + Math.sin(t * 1.4) * .08);
      transomMat.color.setScalar(.42 + lit[0] * .1 + lit[1] * .1 + lit[2] * .12 + open * .26);
      const tileA = S.smooth(sp, .755, .785) * (1 - S.smooth(sp, .8, .835));
      tileMats.forEach(m => m.opacity = tileA);
      inner.visible = tileA > .001;
      if (warm < 4 || Math.abs(angle - lastAngle) > .004) { renderer.shadowMap.needsUpdate = true; lastAngle = angle; warm++; }

      /* overlay: flood of light and the board growing out of the doorway */
      const [dx, dy] = toScreen(doorC);
      flood.style.opacity = (flood01 * .85).toFixed(3);
      if (flood01 > 0) { flood.style.setProperty('--dx', `${dx.toFixed(0)}px`); flood.style.setProperty('--dy', `${dy.toFixed(0)}px`); }

      const hello = helloAt(sp), inV = S.smooth(appear, .5, 1).toFixed(3);
      welcome.style.setProperty('--in', hello.toFixed(3)); cta.style.setProperty('--in', inV); boardWrap.style.setProperty('--in', inV);
      board.style.opacity = S.smooth(appear, 0, .25).toFixed(3);
      dusk.style.opacity = Math.max(appear, hello * .85).toFixed(3);
      if (sp > .7) {
        const doorH = toScreen(doorB)[1] - toScreen(doorT)[1];
        const fit = L.fit;
        const s0 = Math.min(fit, doorH * .8 / Math.max(1, L.boardH));
        const s = S.lerp(s0, fit, appear);
        const finalCy = L.boardTop + L.boardH * fit / 2;
        const cy = S.lerp(dy, finalCy, appear), cx = S.lerp(dx, L.boardCx, appear);
        board.style.transform = `translate(${(cx - L.boardCx).toFixed(1)}px, ${(cy - L.boardH * s / 2 - L.boardTop).toFixed(1)}px) scale(${s.toFixed(4)})`;
      }

      /* holo beam from the step to its vignette */
      if (active >= 0 && L.cards[active]) {
        const c = L.cards[active];
        const [ex, ey] = toScreen(emitAt);
        const q = narrow
          ? [[ex, ey], [c.x + 22, c.holoY + 2], [c.x + c.w - 22, c.holoY + 2]]
          : [[ex, ey], [c.x + 10, c.y + 14], [c.x + 10, c.y + c.h - 14]];
        const pts = q.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`);
        beamPoly.setAttribute('points', pts.join(' '));
        beamPath.setAttribute('d', `M${pts[1]}L${pts[0]}L${pts[2]}`);
        beamGrad.setAttribute('x1', q[0][0]); beamGrad.setAttribute('y1', q[0][1]);
        beamGrad.setAttribute('x2', (q[1][0] + q[2][0]) / 2); beamGrad.setAttribute('y2', (q[1][1] + q[2][1]) / 2);
      }
    };

    pose(0); camera.position.copy(camPos); camera.lookAt(camAt);   // the warm-up draws from the opening shot

    return { resize, frame };
  }
}
