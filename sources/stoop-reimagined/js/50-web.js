/* Chapter 50: the Discord window turns into a browser window while the world visits. */
import { S, THREE } from './core.js';

const root = document.getElementById('web');
if (root) start();

function start() {
  const $ = s => root.querySelector(s);
  const $$ = s => [...root.querySelectorAll(s)];
  const track = $('.web-track'), pin = $('.web-pin'), win = $('.web-win'), call = $('.web-call');
  const body = $('.web-body'), side = $('.web-side'), page = $('.web-page');
  const faceDc = $('.web-face-dc'), faceBr = $('.web-face-br');
  const url = $('.web-url'), pre = $('.web-url-pre'), input = $('.web-slug'), indexBadge = $('.web-index');
  const serp = $('.web-serp'), live = $('.web-live');
  const signinTop = $('.web-signin'), modTab = $('[data-tab="mod"]'), homeTab = $('[data-tab="home"]');
  const panes = { board: $('.web-pane-board'), wall: $('.web-pane-wall'), land: $('.web-pane-land'), hidden: $('.web-pane-hidden') };

  root.classList.add('is-ready');
  if (!S.reduce) root.classList.add('is-live', 'is-motion');

  const state = { web: true, search: false, hide: false, signed: false, tab: 'home' };
  let m = S.reduce ? 1 : 0, shownM = -1, p = S.reduce ? 1 : 0;

  /* ---------- board inside the window ---------- */
  const VIEWS = {
    home: ['banner', 'event', 'poll', 'minecraft', 'roles', 'announce', 'boost'],
    mod: ['banner', 'status', 'leaderboard', 'announce'],
  };
  const drawBoard = () => { panes.board.innerHTML = S.ui.board('pixel', { types: VIEWS[state.tab], theme: 'dark', className: `is-${state.tab}` }); };
  drawBoard();
  const landBlocks = $('.web-land-blocks');
  landBlocks.innerHTML = S.ui.board('pixel', { types: ['event', 'announce'], theme: 'dark' });

  // anonymous web visitors can look; voting and roles need the Discord sign-in
  for (const el of [panes.board, landBlocks]) {
    el.addEventListener('click', e => {
      if (!win.classList.contains('is-anon') || !e.target.closest('.sb-opt, [data-role], [data-interested]')) return;
      e.stopPropagation();
      signinTop.classList.remove('nudge'); void signinTop.offsetWidth; signinTop.classList.add('nudge');
      say('Sign in with Discord to take part.');
    }, true);
    S.ui.wire(el);
  }

  function say(text) { live.textContent = text; }
  // Join server replays the visitor's walk up the steps
  $('.web-join').addEventListener('click', () => {
    panes.land.getAnimations({ subtree: true }).forEach(a => { if (a.animationName?.startsWith('web-')) a.currentTime = 1900; });
    say('Demo: a visitor joins the server and walks in.');
  });

  /* ---------- state to picture ---------- */
  function render() {
    const inWeb = m >= .5;
    const pane = !inWeb ? (state.hide ? 'hidden' : 'board')
      : !state.web && !state.signed ? 'wall'
      : state.hide && state.web ? 'land' : 'board';
    win.dataset.pane = pane;
    win.classList.toggle('is-anon', inWeb && !state.signed);
    win.classList.toggle('is-hide', inWeb && state.hide && state.web);
    for (const [k, el] of Object.entries(panes)) el.inert = k !== pane;
    $$('.web-sw').forEach(b => b.setAttribute('aria-checked', state[b.dataset.sw]));
    serp.classList.toggle('on', state.search && inWeb);
    serp.classList.toggle('empty', !state.web);
    serp.inert = !(state.search && inWeb);
    indexBadge.classList.toggle('on', state.search && state.web);
    signinTop.classList.toggle('is-in', state.signed);
    signinTop.querySelector('.long').textContent = state.signed ? 'Kaia · signed in' : 'Sign in with Discord';
    signinTop.querySelector('.short').textContent = state.signed ? 'Kaia' : 'Sign in';
    signinTop.setAttribute('aria-label', state.signed ? 'Signed in as Kaia. Sign out' : 'Sign in with Discord (demo)');
    signinTop.style.visibility = pane === 'wall' ? 'hidden' : '';
    modTab.hidden = !(state.signed && inWeb);
    if (modTab.hidden && state.tab === 'mod') setTab('home');
  }

  function setTab(tab) {
    state.tab = tab;
    homeTab.setAttribute('aria-pressed', tab === 'home');
    modTab.setAttribute('aria-pressed', tab === 'mod');
    drawBoard();
  }
  homeTab.addEventListener('click', () => setTab('home'));
  modTab.addEventListener('click', () => setTab('mod'));

  $$('[data-signin]').forEach(b => b.addEventListener('click', () => {
    state.signed = b === signinTop ? !state.signed : true;
    render();
    if (state.signed) { say('Signed in as a member. You can vote and see the views your roles allow.'); if (b !== signinTop) signinTop.focus({ preventScroll: true }); }
    else say('Signed out.');
  }));

  /** if the window is still the Discord one, ride the scroll to the web state so the change is visible */
  function goToWeb() {
    if (S.reduce || p > .6) return;
    const y = track.getBoundingClientRect().top + scrollY + (track.offsetHeight - innerHeight) * .82;
    scrollTo({ top: y, behavior: 'smooth' });
  }

  $$('.web-sw').forEach(b => b.addEventListener('click', () => {
    const key = b.dataset.sw, on = !state[key];
    state[key] = on;
    if (key === 'web' && !on) { state.signed = false; }
    if (key === 'hide' && on) state.web = true;
    goToWeb();
    render();
    say({
      web: on ? 'Anyone with the link can see the board.' : 'The browser shows a Discord sign-in wall.',
      search: on ? (state.web ? 'A search result for the board appears, channel posts included.' : 'Nothing to list: the board is behind sign-in.') : 'Search engines are asked to leave the board out.',
      hide: on ? 'The view is now a public landing page with a Join server button.' : 'The view shows in Discord again.',
    }[key]);
  }));

  /* ---------- address bar: scroll types it, then it is yours to edit ---------- */
  const PRE = 'stoop.gg/s/';
  let slug = 'your-server', typed = -1;
  const setSlugWidth = () => { input.style.width = `${Math.max(1, input.value.length)}ch`; };
  function type(n) {
    if (n === typed || document.activeElement === input) return;
    typed = n;
    pre.textContent = PRE.slice(0, n);
    input.value = slug.slice(0, Math.max(0, n - PRE.length));
    url.classList.toggle('is-typing', n < PRE.length + slug.length);
    setSlugWidth();
  }
  const publishSlug = () => $$('[data-slug]').forEach(el => { el.textContent = slug; });
  input.addEventListener('focus', () => { pre.textContent = PRE; input.value = slug; url.classList.remove('is-typing'); typed = -1; setSlugWidth(); requestAnimationFrame(() => input.select()); });
  input.addEventListener('input', () => {
    input.value = input.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    slug = input.value || 'your-server';
    setSlugWidth(); publishSlug();
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') input.blur(); });
  input.addEventListener('blur', () => { if (!input.value) { input.value = slug = 'your-server'; publishSlug(); } typed = -1; setSlugWidth(); });

  /* ---------- the morph ---------- */
  let W = 0, H = 0, SW = 0;
  const measure = () => { W = body.clientWidth; H = body.clientHeight; SW = side.offsetWidth; shownM = -1; };
  new ResizeObserver(() => { measure(); apply(); }).observe(body);

  function apply() {
    if (!W || Math.abs(m - shownM) < .0005) return;
    const crossed = shownM < 0 || (m >= .5) !== (shownM >= .5);
    shownM = m;
    const done = m > .999;
    const lift = Math.sin(Math.PI * m);
    const k = (W - SW - 10) / W;
    const scale = 1 - (1 - k) * (1 - m);
    page.style.transform = done ? 'none' : `translate3d(${(SW + 4) * (1 - m)}px, ${10 * (1 - m)}px, 0) scale(${scale})`;
    // the call around the Activity drops away as the board takes the whole window
    call.style.visibility = done ? 'hidden' : '';
    const room = Math.max(0, H * (1 - k) - 28);
    call.style.height = `${room}px`;
    call.classList.toggle('is-slim', room < 125);
    call.style.transform = `translateY(${m * 420}px)`;
    call.style.opacity = 1 - S.smooth(m, 0, .32);
    side.style.visibility = done ? 'hidden' : '';
    side.style.transform = `translateX(${-24 * m}px) rotateY(${-96 * m}deg)`;
    side.style.opacity = 1 - S.smooth(m, .6, .96);
    // the title bar flips: Discord header out, browser bar in
    const f = S.smooth(m, .18, .82);
    faceDc.style.visibility = f < .5 ? '' : 'hidden';
    faceDc.style.transform = f <= 0 || f >= .5 ? '' : `rotateX(${f * 180}deg)`;
    faceBr.style.visibility = f >= .5 ? '' : 'hidden';
    faceBr.style.transform = f >= 1 || f < .5 ? '' : `rotateX(${(f - 1) * 180}deg)`;
    win.style.transform = done ? 'none' : `perspective(1700px) rotateY(${(1 - m) * 7 - 19 * lift}deg) rotateX(${8 * lift}deg) scale(${1 - .08 * lift})`;
    pin.style.setProperty('--m', m.toFixed(3));
    faceBr.inert = m < .5; faceDc.inert = m >= .5;
    signinTop.inert = m < .5;
    if (crossed) render();
  }

  let shownC = -1;
  const step = (t, dt) => {
    p = S.reduce ? 1 : S.progress(track);
    const target = S.reduce ? 1 : S.smooth(p, .1, .56);
    m = S.damp(m, target, 16, dt || .016);
    if (Math.abs(m - target) < .002) m = target;
    apply();
    const c = S.reduce ? 1 : S.smooth(p, .46, .66);
    if (Math.abs(c - shownC) > .004) { shownC = c; pin.style.setProperty('--c', c.toFixed(3)); }
    type(Math.round(S.smooth(p, .4, .68) * (PRE.length + slug.length)));
  };
  measure(); step(0, 1); render();
  if (!S.reduce) S.onFrame(step, track);
  else type(PRE.length + slug.length);

  globe(root, pin, win, () => ({ p, ...state }));
}

/* ====================================================================== */
/* dotted globe with visitors flying into the page: one canvas, 5 draw calls */
function globe(root, pin, win, read) {
  const canvas = root.querySelector('.web-globe');
  const uni = {
    uTime: { value: 0 }, uPx: { value: 1 }, uArcs: { value: 0 }, uBlock: { value: 0 }, uWarm: { value: 0 }, uSearch: { value: 0 },
  };
  let holder, spin, rings, arcHeads, arcLines, box = null, key = '';

  // small value noise for made-up continents
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y, z) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const f = v => v * v * (3 - 2 * v);
    const fx = f(x - ix), fy = f(y - iy), fz = f(z - iz), l = THREE.MathUtils.lerp;
    const c = (a, b, d) => hash(ix + a, iy + b, iz + d);
    return l(l(l(c(0, 0, 0), c(1, 0, 0), fx), l(c(0, 1, 0), c(1, 1, 0), fx), fy), l(l(c(0, 0, 1), c(1, 0, 1), fx), l(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
  };

  const mat = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ uniforms: uni, vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });

  const soft = `varying vec3 vCol; varying float vA;
    void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .25, d) * vA; if (a < .004) discard; gl_FragColor = vec4(vCol, a); }`;

  function buildGlobe(scene) {
    holder = new THREE.Group(); scene.add(holder);
    const tilt = new THREE.Group(); tilt.rotation.set(.42, 0, -.22); holder.add(tilt);
    spin = new THREE.Group(); tilt.add(spin);

    const N = S.mobile ? 5200 : 11000, pos = [], land = [], rnd = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * ga;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const n = noise(x * 2.1 + 5, y * 2.1 + 9, z * 2.1 + 2) * .68 + noise(x * 5.3, y * 5.3 + 3, z * 5.3) * .32;
      const isLand = n > .53;
      if (!isLand && i % 4) continue;
      pos.push(x, y, z); land.push(isLand ? 1 : 0); rnd.push(hash(i, 3, 7));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLand', new THREE.Float32BufferAttribute(land, 1));
    g.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 1));
    const dots = new THREE.Points(g, mat(`
      attribute float aLand; attribute float aRand;
      uniform float uPx, uTime, uWarm, uSearch;
      varying vec3 vCol; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        vec3 n = normalize(mat3(modelViewMatrix) * position);
        float face = dot(n, normalize(-mv.xyz));
        float city = step(.955, aRand) * aLand;
        float tw = .7 + .3 * sin(uTime * (1. + aRand * 2.) + aRand * 40.);
        vec3 base = mix(vec3(.35,.40,.95), vec3(.28,.76,.90), smoothstep(-.6, .7, position.y));
        vCol = mix(base, vec3(1.,.66,.48), city);
        // search engines: a warm scan line sweeps the planet
        float scan = uSearch * smoothstep(.09, 0., abs(position.y - (fract(uTime * .16) * 2.4 - 1.2)));
        vCol = mix(vCol, vec3(1.,.86,.72), scan);
        vA = (aLand > .5 ? .86 : .26) * (.1 + .9 * smoothstep(-.05, .6, face)) * mix(1., tw * 1.25, city) + scan * .5;
        gl_PointSize = (aLand > .5 ? 3.4 : 2.) * (1. + city * .9 + scan) * uPx;
        gl_Position = projectionMatrix * mv;
      }`, soft));
    spin.add(dots);

    // atmosphere: thin lit rim and a faint inner haze
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), mat(`
      varying vec2 vUv; void main(){ vUv = (uv - .5) * 2.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, `
      varying vec2 vUv; uniform float uWarm;
      void main(){
        float r = length(vUv), d = r - 1.02;
        float rim = exp(-d * d * (d < 0. ? 90. : 180.)) * .42;
        float outer = exp(-max(d, 0.) * 6.) * step(1.02, r) * .2;
        float inner = smoothstep(.2, 1., r) * step(r, 1.02) * .13;
        float lit = .35 + .65 * smoothstep(-.9, .9, dot(vUv / max(r, .001), vec2(.55, .83)));
        vec3 col = mix(mix(vec3(.34,.4,.95), vec3(.23,.66,.79), lit), vec3(1.,.36,.18), uWarm * .55);
        float a = (rim + outer + inner) * lit * smoothstep(1.4, 1.15, r);
        gl_FragColor = vec4(col, a);
      }`));
    halo.renderOrder = -1; holder.add(halo);

    // one orbit ring
    const ringPts = [];
    for (let i = 0; i <= 160; i++) { const a = i / 160 * Math.PI * 2; ringPts.push(new THREE.Vector3(Math.cos(a) * 1.19, 0, Math.sin(a) * 1.19)); }
    rings = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), new THREE.LineBasicMaterial({ color: 0x3ba7c9, transparent: true, opacity: .22, depthTest: false }));
    rings.rotation.set(.36, 0, .34); holder.add(rings);
  }

  /* arcs: GPU comets along cubic beziers that end on the window's edge */
  const BEZ = `
    attribute vec3 p0, p1, p2, p3; attribute float aK, aOff, aSpeed;
    uniform float uPx, uTime, uArcs, uBlock, uWarm;
    varying vec3 vCol; varying float vA;
    vec3 bez(float t){ float u = 1. - t; return u*u*u*p0 + 3.*u*u*t*p1 + 3.*u*t*t*p2 + t*t*t*p3; }`;

  function buildArcs(scene, list) {
    for (const o of [arcHeads, arcLines]) if (o) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    const TRAIL = 34;
    const head = { p0: [], p1: [], p2: [], p3: [], aK: [], aOff: [], aSpeed: [] };
    const line = { p0: [], p1: [], p2: [], p3: [], aK: [], aOff: [], aSpeed: [] };
    const push = (t, a, k) => { for (const n of ['p0', 'p1', 'p2', 'p3']) t[n].push(...a[n]); t.aK.push(k); t.aOff.push(a.off); t.aSpeed.push(a.speed); };
    for (const a of list) {
      for (let i = 0; i < TRAIL; i++) push(head, a, i / (TRAIL - 1));
      push(head, a, -1); // arrival flash
      push(head, a, -2); // departure dot
      for (let i = 0; i < 40; i++) { push(line, a, i / 40); push(line, a, (i + 1) / 40); }
    }
    const geo = o => {
      const g = new THREE.BufferGeometry();
      for (const n in o) g.setAttribute(n, new THREE.Float32BufferAttribute(o[n], n[0] === 'p' ? 3 : 1));
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p0, 3));
      return g;
    };
    arcHeads = new THREE.Points(geo(head), mat(`${BEZ}
      void main(){
        float h = fract(uTime * aSpeed + aOff) * 1.45;
        vec3 warm = mix(vec3(1.,.82,.72), vec3(1.,.36,.18), max(aK, 0.));
        vec3 pos; float size; vCol = warm;
        if (aK < -1.5) { pos = p0; size = 13.; vA = smoothstep(.45, .05, h) * uArcs; }
        else if (aK < -.5) {
          float f = clamp(1. - abs(h - 1.1) / .16, 0., 1.);
          pos = p3; size = 12. + 34. * f; vA = f * .8 * uArcs * (1. - uBlock);
        } else {
          float t = h - aK * .34;
          // no web view: visitors bounce off at the door
          float b = .8; float bt = t > b ? mix(t, b - (t - b) * .8, uBlock) : t;
          pos = bez(clamp(bt, 0., 1.));
          size = mix(aK < .02 ? 13. : 7.6, 1.6, pow(aK, .6));
          vA = step(0., t) * step(t, 1.) * pow(1. - aK, 1.3) * uArcs * mix(1., smoothstep(1.3, .9, h), uBlock);
          vCol = mix(warm, vec3(.62,.64,.72), uBlock);
        }
        gl_PointSize = size * uPx * (1. + uWarm * .25);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.);
      }`, soft));
    arcLines = new THREE.LineSegments(geo(line), mat(`${BEZ}
      void main(){
        vec3 p = bez(aK);
        vCol = mix(mix(vec3(.3,.7,.9), vec3(1.,.5,.32), uWarm * .7), vec3(.5,.5,.6), uBlock);
        vA = uArcs * .4 * sin(aK * 3.14159) * mix(1., step(aK, .8) * .7, uBlock) + uArcs * .07;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`, `varying vec3 vCol; varying float vA; void main(){ gl_FragColor = vec4(vCol, vA); }`));
    arcHeads.frustumCulled = arcLines.frustumCulled = false;
    scene.add(arcLines, arcHeads);
  }

  /** place the globe and the arcs from the window's layout box (ignores the morph transforms) */
  function layout(api) {
    let x = 0, y = 0, e = win;
    while (e && e !== pin) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    const w = win.offsetWidth, h = win.offsetHeight, CW = api.width, CH = api.height;
    if (!w || !CW) return;
    box = { x, y, w, h };
    key = [x, y, w, h, CW, CH].join();
    const stacked = innerWidth < 980;
    const dist = api.camera.position.z;
    const unit = 2 * dist * Math.tan(THREE.MathUtils.degToRad(api.camera.fov / 2)) / CH;
    const world = (px, py, z = 0) => { const s = (dist - z) / dist; return [(px - CW / 2) * unit * s, (CH / 2 - py) * unit * s, z]; };
    const R = stacked ? Math.min(CW * .58, 340) : Math.min(h * .6, CW * .3);
    const cx = stacked ? CW * .74 : Math.min(x + w + 10, CW - R * .34);
    const cy = stacked ? y + 20 : y + h * .46;
    const [gx, gy] = world(cx, cy);
    holder.position.set(gx, gy, 0); holder.scale.setScalar(R * unit);
    uni.uPx.value = api.renderer.getPixelRatio();

    // [start on the globe (as fraction of R from centre), end on a window edge]
    const rand = i => hash(i, 11, 5);
    const spec = stacked ? [
      [-.95, -.15, 'top', .18], [.05, -.78, 'top', .62], [.34, -.5, 'top', .9], [-.55, -.62, 'top', .34], [-1.6, .1, 'top', .06],
      [-.3, -.86, 'top', .76], [.3, .6, 'right', .3], [-1.9, .5, 'left', .12], [.32, .9, 'right', .62], [-.8, -.4, 'top', .5],
    ] : [
      [.78, -.5, 'right', .12], [.86, .02, 'right', .3], [.66, .62, 'right', .55], [.3, .9, 'right', .86], [.52, -.8, 'top', .93],
      [-.1, -.93, 'top', .7], [-.62, -.78, 'top', .5], [.92, -.24, 'right', .2], [.76, .34, 'right', .42], [.2, -.98, 'top', .82],
      [.95, .2, 'right', .68], [.58, .78, 'right', .76], [-.42, -.9, 'top', .28], [.4, -.9, 'right', .06], [-1.45, -.55, 'top', .12], [.1, 1.02, 'bottom', .9],
      [-2.35, 1.0, 'bottom', .12], [-1.9, .86, 'left', .9], [-.9, 1.06, 'bottom', .48],
    ];
    const list = spec.map(([sx, sy, edge, at], i) => {
      const ex = edge === 'right' ? x + w - 3 : edge === 'left' ? x + 3 : x + w * at;
      const ey = edge === 'top' ? y + 3 : edge === 'bottom' ? y + h - 3 : y + h * at;
      const nx = edge === 'right' ? 1 : edge === 'left' ? -1 : 0, ny = edge === 'top' ? -1 : edge === 'bottom' ? 1 : 0;
      const lift = 46 + rand(i) * (stacked ? 40 : 90);
      const onScreen = v => Math.min(CW - 28 - rand(i + 7) * 70, Math.max(20, v));
      const sxp = onScreen(cx + sx * R), syp = cy + sy * R;
      const s = world(sxp, syp, Math.sqrt(Math.max(.05, 1 - sx * sx - sy * sy)) * R * unit * .6);
      return {
        p0: s,
        p1: world(onScreen(sxp + sx * lift * .7 + nx * 20), syp + sy * lift - 30, 1.4),
        p2: world(nx > 0 ? onScreen(ex + lift * 1.2) : ex + nx * lift * 1.2, ey + ny * lift * 1.2, .9),
        p3: world(ex, ey, 0),
        off: (i * .618) % 1, speed: .12 + rand(i + 40) * .07,
      };
    });
    buildArcs(api.scene, list);
  }

  let blocked = 0, warm = 0, search = 0, check = 0;
  S.stage(canvas, {
    fov: 24, z: 16, maxDpr: S.mobile ? 1.5 : 1.75,
    init(api) { buildGlobe(api.scene); },
    resize(api) { layout(api); },
    frame(api, t, dt) {
      // the window's box can move without the canvas resizing (late fonts)
      if ((check += dt) > .5 || !box) {
        check = 0;
        let x = 0, y = 0, e = win;
        while (e && e !== pin) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
        if (!box || [x, y, win.offsetWidth, win.offsetHeight, api.width, api.height].join() !== key) layout(api);
      }
      const st = read(), still = S.reduce;
      blocked = still ? +!st.web : S.damp(blocked, +!st.web, 5, dt);
      warm = still ? +(st.hide && st.web) : S.damp(warm, +(st.hide && st.web), 4, dt);
      search = still ? 0 : S.damp(search, +(st.search && st.web), 4, dt);
      uni.uBlock.value = blocked; uni.uWarm.value = warm; uni.uSearch.value = search;
      uni.uTime.value = still ? 5.2 : t;
      uni.uArcs.value = still ? 1 : S.smooth(st.p, .28, .7);
      spin.rotation.y = still ? 1.2 : t * .055 + st.p * 2.6;
      holder.rotation.y = still ? 0 : S.pointer.nx * .22;
      holder.rotation.x = still ? 0 : S.pointer.ny * .16;
    },
  });
}
