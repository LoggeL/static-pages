/* 10 · The mess: a cloud of buried posts is pulled into one point and comes back as one board.
   Everything is scrubbed by the pin progress p:
   0 – .36 pile-up · .37 – .59 gravity · .59 flash · .59 – .87 blocks land · then the board updates live. */
import { S, THREE } from './core.js';

const root = document.getElementById('chaos');
if (root) build(root);

function build(root) {
  const { clamp, lerp, smooth, damp } = S;
  const $ = s => root.querySelector(s);
  const pin = $('.pin'), cloud = $('.cloud'), headA = $('.head-a'), headB = $('.head-b'), device = $('.device'),
    frameEl = $('.frame'), slot = $('.slot'), flashEl = $('.flash'), canvas = $('canvas.stage'), unreadEl = $('[data-unread]'), sayEl = $('[data-say]'),
    shade = $('.shade'), halo = $('.halo'), ghost = $('.ghost');

  /* ---------- the board ---------- */
  const ORIGIN = { event: 'was pinned', poll: 'was /poll', roles: 'was #roles', announce: 'was pinned', minecraft: 'was a pin', leaderboard: 'was /rank' };
  let blocks = [], narrow = null, short = false;
  // phones get fewer blocks, short phones one fewer still, so the text stays readable
  const isShort = () => S.mobile && !S.reduce && pin.clientHeight > 0 && pin.clientHeight < 720;
  const fill = () => {
    narrow = S.mobile; short = isShort();
    device.classList.toggle('short', short);
    const types = !narrow ? ['banner', 'event', 'poll', 'roles', 'announce', 'minecraft', 'leaderboard']
      : short ? ['banner', 'event', 'poll', 'roles'] : ['banner', 'event', 'poll', 'roles', 'announce'];
    slot.innerHTML = S.ui.board('pixel', { types, className: 'cboard' });
    blocks = [...slot.querySelectorAll('.sb')].map((el, i) => {
      const type = el.dataset.type;
      if (ORIGIN[type]) el.insertAdjacentHTML('beforeend', `<span class="from">${ORIGIN[type]}</span>`);
      return { el, type, i, dx: 0, dy: 0, rot: (i % 2 ? 1 : -1) * (24 + i * 9), done: false };
    });
  };
  fill();
  S.ui.wire(slot);
  slot.addEventListener('click', e => {
    if (e.target.closest('.sb-opt')) sayEl.textContent = `Vote updated, ${slot.querySelector('[data-total]').textContent} votes`;
  });

  if (S.reduce) {
    root.classList.add('is-static');
    unreadEl.textContent = '99+';
    addEventListener('resize', () => { if (S.mobile !== narrow) fill(); }, { passive: true });
    return;
  }
  root.classList.add('is-live');
  device.inert = true; // nothing to click until the blocks have landed

  /* ---------- state ---------- */
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const PALETTE = [[1, .36, .18], [1, .73, .65], [.35, .4, .95], [.94, .7, .2], [.96, .94, .92]];
  const cards = [...cloud.querySelectorAll('.m')].map((el, i) => ({
    el, i, inner: el.firstElementChild, badge: el.querySelector('.bdg'), n: 0,
    d: el.dataset.d?.split(',').map(Number), m: el.dataset.m?.split(',').map(Number),
    ph: rnd() * 6.28, f1: .25 + rnd() * .35, f2: .22 + rnd() * .35,
    delay: rnd() * .03, swirl: 1.7 + rnd() * 1.1,
    at: i < 11 ? -1 + i * .025 : .015 + (i - 11) * .045, h: 0,
    color: PALETTE[i % 4], vis: false,
  }));
  let W = 0, H = 0, k = 1, sx = 0, sy = 0, u = 1;
  let sp = null, ready = false, headOn = false;

  const layout = () => {
    W = pin.clientWidth; H = pin.clientHeight;
    if (!W || !H) return;
    if (S.mobile !== narrow || isShort() !== short) fill();
    u = narrow ? clamp(W / 390, .85, 1.3) * .69 : clamp(Math.min(W / 1440, H / 860), .66, 1.2);
    const bw = narrow ? Math.min(W - 20, 440) : Math.min(940, W - 128);
    device.style.width = bw + 'px';
    const headH = headB.offsetHeight, gap = narrow ? 24 : 36, top0 = 64;
    let natH = 0;
    for (let pass = 0, tap = 40; pass < 8; pass++) {
      device.style.setProperty('--tap', tap + 'px');
      natH = device.offsetHeight;
      k = Math.min(narrow ? 1.04 : 1.08, (H - top0 - headH - gap - 28) / natH);
      const need = Math.ceil(40 / Math.min(1, k));
      if (need <= tap) break;
      tap = need;
    }
    const top = top0 + Math.max(2, (H - top0 - headH - gap - natH * k) * .46);
    headB.style.top = top + 'px';
    device.style.top = (top + headH + gap) + 'px';
    // glow and silhouette sit exactly where the board lands
    for (const el of [halo.firstElementChild, ghost]) Object.assign(el.style, { left: (W - bw * k) / 2 + 'px', top: (top + headH + gap) + 'px', width: bw * k + 'px', height: natH * k + 'px' });
    sx = W / 2; sy = top + headH + gap + natH * k / 2;
    pin.style.setProperty('--sx', sx + 'px'); pin.style.setProperty('--sy', sy + 'px');
    const board = slot.firstElementChild;
    for (const b of blocks) {
      b.dx = bw / 2 - (board.offsetLeft + b.el.offsetLeft + b.el.offsetWidth / 2);
      b.dy = natH / 2 - (board.offsetTop + b.el.offsetTop + b.el.offsetHeight / 2);
      b.done = false;
    }
    const pc = (v, of) => (v / of * 100).toFixed(2) + '%';
    ghost.innerHTML = blocks.map(({ el }) => `<i style="left:${pc(board.offsetLeft + el.offsetLeft, bw)};top:${pc(board.offsetTop + el.offsetTop, natH)};width:${pc(el.offsetWidth, bw)};height:${pc(el.offsetHeight, natH)}"></i>`).join('');
    for (const c of cards) {
      const pos = narrow ? c.m : c.d;
      c.el.style.zIndex = !pos ? 0 : pos[2] > -.02 ? 30 + Math.round(pos[2] * 30) : 10 + Math.round((pos[2] + 1) * 12);
      if (!pos) c.el.style.visibility = 'hidden';
      c.h = c.el.offsetHeight;
    }
  };
  const ro = new ResizeObserver(() => layout());
  ro.observe(pin); ro.observe(device); ro.observe(headB);
  S.fontsReady.then(layout);

  /* ---------- unread badges ---------- */
  const order = [0, 4, 2, 1, 5, 3, 7, 10, 6, 12, 9, 13, 8, 11, 15, 14, 16];
  let popped = 0, nextPop = 0, unread = -1;
  const pop = (shake = true) => {
    const c = cards[order[popped % order.length]]; popped++;
    c.n = Math.min(99, c.n + 1 + Math.floor(rnd() * 3));
    c.badge.textContent = c.n; c.badge.classList.add('on');
    if (shake) { c.inner.classList.remove('shake'); void c.inner.offsetWidth; c.inner.classList.add('shake'); }
  };
  for (let i = 0; i < 6; i++) pop(false);

  /* ---------- light: dust, streaks, singularity (buffers filled here, drawn by the stage) ---------- */
  const DUST = S.mobile ? 260 : 520, TRAIL = 9, CAP = DUST + cards.length * TRAIL;
  const seg = new Float32Array(CAP * 4), col = new Float32Array(CAP * 4), wid = new Float32Array(CAP);
  const fx = { n: 0, core: 0, flash: 0, ring: 0, ringA: 0 };
  const dust = Array.from({ length: DUST }, () => ({
    x: rnd(), y: rnd(), s: rnd(), a: rnd() * 6.283, w: 2 + rnd() * rnd() * 3, c: PALETTE[Math.floor(rnd() * rnd() * 5)],
  }));
  const push = (ax, ay, bx, by, w, c, a) => {
    if (a < .006 || fx.n >= CAP) return;
    const j = fx.n++, o = j * 4;
    seg[o] = ax; seg[o + 1] = ay; seg[o + 2] = bx; seg[o + 3] = by;
    col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; col[o + 3] = a;
    wid[j] = w;
  };
  /** point (x, y) after falling a share g of the way into the singularity */
  const out = [0, 0];
  const fall = (x, y, g, swirl) => {
    const e = g <= 0 ? 0 : Math.pow(g, 2.3), dx = x - sx, dy = y - sy, c = Math.cos(swirl * e), s = Math.sin(swirl * e);
    out[0] = sx + (dx * c - dy * s) * (1 - e); out[1] = sy + (dx * s + dy * c) * (1 - e);
    return out;
  };

  const drawDust = (t, p) => {
    const R = Math.hypot(W, H) * .62;
    for (const d of dust) {
      const hx = d.x * W + Math.sin(t * .17 + d.a) * 14, hy = d.y * H + Math.cos(t * .13 + d.a * 2) * 14;
      if (p < .592) {
        const g = clamp((p - .345 - d.s * .085) / .16);
        if (g >= 1) continue;
        const [tx, ty] = fall(hx, hy, g - .13, 2.6 + d.s * 2);
        const [bx, by] = fall(hx, hy, g, 2.6 + d.s * 2);
        push(tx, ty, bx, by, d.w, d.c, (.2 + .75 * smooth(g, 0, .35)) * (1 - smooth(g, .93, 1)));
      } else if (p < .79) {
        const b = clamp((p - .59 - d.s * .012) / (.11 + d.s * .075));
        if (b >= 1 || b <= 0) continue;
        const reach = R * (.18 + d.s * d.s * .95), r1 = (1 - Math.pow(1 - b, 3)) * reach, r0 = (1 - Math.pow(1 - Math.max(0, b - .16), 3)) * reach;
        const a1 = d.a + b * .5, a0 = d.a + Math.max(0, b - .16) * .5;
        push(sx + Math.cos(a0) * r0, sy + Math.sin(a0) * r0, sx + Math.cos(a1) * r1, sy + Math.sin(a1) * r1, d.w * 1.25, d.c, Math.pow(1 - b, 1.4));
      } else if (d.s < .4) {
        push(hx, hy, hx + .1, hy, d.w, d.c, .22 * smooth(p, .79, .9));
      }
    }
  };

  /* ---------- live updates once the board has landed ---------- */
  const NAMES = ['nyx', 'Otto', 'Pell', 'bramble', 'Kaia'];
  let beat = 0, nextBeat = 0;
  const bump = el => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };
  const toast = (block, text) => {
    const el = document.createElement('span');
    el.className = 'toast'; el.textContent = text; el.setAttribute('aria-hidden', 'true');
    block.append(el);
    setTimeout(() => el.remove(), 1800);
  };
  const tick = () => {
    const kind = ['vote', 'online', 'vote', 'going'][beat % 4], who = NAMES[beat % NAMES.length]; beat++;
    if (kind === 'vote') {
      const poll = slot.querySelector('[data-poll]');
      if (!poll) return;
      const opts = [...poll.querySelectorAll('.sb-opt')], o = opts[[1, 0, 1, 2, 0, 1][beat % 6]];
      o.dataset.votes = +o.dataset.votes + 1;
      const total = opts.reduce((a, x) => a + +x.dataset.votes, 0);
      for (const x of opts) {
        const v = Math.round(x.dataset.votes / total * 100);
        x.querySelector('[data-pct]').textContent = v + '%';
        x.querySelector('.bar i').style.setProperty('--v', v + '%');
      }
      const tot = poll.parentElement.querySelector('[data-total]');
      tot.textContent = total; bump(tot);
      toast(poll.closest('.sb'), `${who} voted`);
    } else if (kind === 'online') {
      const el = slot.querySelector('.sb-stats div:nth-child(2) b');
      if (!el) return;
      const step = 1 + (beat % 3);
      el.textContent = (+el.textContent.replace(/\D/g, '') + step).toLocaleString('en-US');
      bump(el); toast(el.closest('.sb'), `+${step} online`);
    } else {
      const btn = slot.querySelector('[data-interested]');
      if (!btn) return;
      btn.dataset.interested = +btn.dataset.interested + 1;
      btn.textContent = `Interested · ${+btn.dataset.interested + (btn.getAttribute('aria-pressed') === 'true' ? 1 : 0)}`;
      toast(btn.closest('.sb'), `${who} is in`);
    }
  };

  /* ---------- frame ---------- */
  const easeBack = x => 1 + 2.1 * Math.pow(x - 1, 3) + 1.1 * Math.pow(x - 1, 2);
  S.onFrame((t, dt) => {
    if (!W) return layout();
    const r = root.getBoundingClientRect();
    const span = r.height - S.vh, raw = span > 0 ? clamp(-r.top / span) : 0, enter = clamp((S.vh - r.top) / S.vh);
    sp = sp === null ? raw : damp(sp, raw, 11, dt);
    if (Math.abs(sp - raw) < .0004) sp = raw;
    const p = sp, q = p <= .002 && enter < 1 ? enter - 1 : p;
    const px = S.fine ? S.pointer.nx : 0, py = S.fine ? S.pointer.ny : 0;
    fx.n = 0;

    /* mess */
    const piling = p < .36 && enter > .5;
    if (piling && t > nextPop && popped < 60) { nextPop = t + .5; pop(); }
    const count = 9 + popped * 3 + Math.round(smooth(p, 0, .36) * 210);
    if (count !== unread) { unread = count; unreadEl.textContent = count; }

    const top = 64, cy = top + (H - top) / 2, hh = (H - top) / 2;
    const antic = smooth(p, .31, .37) * (1 - smooth(p, .37, .43));
    for (const c of cards) {
      const pos = narrow ? c.m : c.d;
      if (!pos) continue;
      const g = clamp((p - .372 - c.delay) / .185);
      const appear = smooth(q, c.at, c.at + .085);
      const vis = appear > .01 && g < .995;
      if (vis !== c.vis || (!vis && c.el.style.visibility !== 'hidden')) { c.vis = vis; c.el.style.visibility = vis ? 'visible' : 'hidden'; }
      if (!vis) continue;
      const [nx, ny, z, tilt] = pos;
      const depth = 1 + z * .42, par = z + 1.15;
      const jit = Math.sin(t * 1.7 + c.ph * 3) > .965 ? Math.sin(t * 55) * 3.5 : 0;
      let x = W / 2 + nx * W / 2 + Math.sin(t * c.f1 + c.ph) * 13 * depth - px * 52 * par + jit;
      let y = cy + ny * hh + Math.cos(t * c.f2 + c.ph * 1.7) * 15 * depth - py * 38 * par;
      // crowding in as you scroll, then a short recoil before the pull
      const crowd = 1.035 - .085 * smooth(p, 0, .33) + .1 * antic;
      x = sx + (x - sx) * crowd; y = sy + (y - sy) * crowd;
      const s = u * depth * (1 + .5 * (1 - appear));
      // on the way in from the hero the cloud rides higher, so the seam is never bare
      if (enter < 1) y = Math.max(c.h * s / 2 + 28, y - (1 - enter) * H * .24);
      const rz = tilt + Math.sin(t * .45 + c.ph) * 1.8 + g * g * c.swirl * 70;
      const rx = Math.sin(t * .33 + c.ph) * 7 - py * 12, ry = -nx * 17 + Math.sin(t * .27 + c.ph * 2) * 8 + px * 16;
      let stretch = '', shrink = 1;
      if (g > 0) {
        const [ax, ay] = fall(x, y, g - .045, c.swirl);
        const [gx, gy] = fall(x, y, g, c.swirl);
        const st = 1 + Math.min(1.5, Math.hypot(gx - ax, gy - ay) / 70), ang = Math.atan2(gy - ay, gx - ax);
        stretch = ` rotate(${ang.toFixed(3)}rad) scale(${st.toFixed(3)},${(1 / Math.pow(st, .7)).toFixed(3)}) rotate(${(-ang).toFixed(3)}rad)`;
        shrink = 1 - .94 * Math.pow(g, 1.9);
        // light trail along the path just taken
        const fade = smooth(g, .08, .4) * (1 - smooth(g, .9, 1)) * appear;
        if (fade > 0) {
          let lx = gx, ly = gy;
          for (let n = 1; n <= TRAIL; n++) {
            const [tx, ty] = fall(x, y, g - n * .024, c.swirl);
            push(tx, ty, lx, ly, lerp(17, 2, n / TRAIL) * u, c.color, .5 * fade * (1 - (n - 1) / TRAIL));
            lx = tx; ly = ty;
          }
        }
        x = gx; y = gy;
      }
      const dim = z > -.2 ? 1 : lerp(1, .5, clamp((-.2 - z) / .65));
      c.el.style.opacity = (lerp(dim, 1, smooth(g, 0, .4)) * appear * (1 - smooth(g, .84, 1))).toFixed(3);
      c.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)${stretch} perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotate(${rz.toFixed(2)}deg) scale(${(s * shrink).toFixed(4)})`;
    }

    /* first headline falls in last */
    const ga = clamp((p - .41) / .16), ea = Math.pow(ga, 2.4);
    headA.style.visibility = ga >= 1 ? 'hidden' : '';
    headA.style.transform = `translate3d(0,${((sy - cy) * ea).toFixed(1)}px,0) rotate(${(-14 * ea).toFixed(2)}deg) scale(${((1 + .05 * antic) * (1 - .95 * ea)).toFixed(4)},${((1 + .05 * antic) * (1 - .95 * ea) * (1 + .7 * Math.sin(Math.PI * ga) * ga)).toFixed(4)})`;
    headA.style.opacity = shade.style.opacity = (1 - smooth(ga, .6, 1)).toFixed(3);

    /* light */
    fx.core = smooth(p, .39, .575) * (1 - smooth(p, .595, .67));
    fx.flash = Math.pow(smooth(p, .545, .59), 2) * (1 - smooth(p, .592, .675));
    const ring = clamp((p - .588) / .17);
    fx.ring = (1 - Math.pow(1 - ring, 2.4)) * Math.max(W, H) * .72;
    fx.ringA = ring > 0 ? Math.pow(1 - ring, 1.3) : 0;
    flashEl.style.opacity = fx.flash.toFixed(3);
    const silhouette = smooth(p, .548, .582) * (1 - smooth(p, .6, .655));
    ghost.style.opacity = silhouette.toFixed(3);
    if (silhouette) ghost.style.transform = `scale(${(.86 + .14 * smooth(p, .548, .62)).toFixed(4)})`;
    drawDust(t, p);

    /* the board */
    let all = true;
    for (const b of blocks) {
      const l = clamp((p - (.592 + b.i * (narrow ? .026 : .02))) / .15);
      if (l >= 1) {
        if (!b.done) { b.done = true; b.el.style.transform = ''; b.el.style.opacity = 1; b.el.classList.add('lit'); }
        continue;
      }
      all = false;
      if (b.done) { b.done = false; b.el.classList.remove('lit'); }
      const e = easeBack(l), rest = 1 - e, a = rest * 1.25, ca = Math.cos(a), sa = Math.sin(a);
      const ox = (b.dx * ca - b.dy * sa) * rest, oy = (b.dx * sa + b.dy * ca) * rest;
      b.el.style.opacity = clamp(l * 3.2).toFixed(3);
      b.el.style.transform = `translate3d(${ox.toFixed(1)}px,${oy.toFixed(1)}px,0) rotate(${(b.rot * rest).toFixed(2)}deg) scale(${Math.max(.04, lerp(.04, 1, e)).toFixed(4)})`;
    }
    const fo = smooth(p, .625, .71);
    frameEl.style.opacity = halo.style.opacity = fo.toFixed(3);
    frameEl.style.transform = fo < 1 ? `scale(${(.72 + .28 * fo).toFixed(4)})` : '';
    const tiltX = all && S.fine ? -py * 5 : 0, tiltY = all && S.fine ? px * 6 : 0;
    device.style.transform = `translateX(-50%) perspective(1600px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${k.toFixed(4)})`;

    const on = p > .628;
    if (on !== headOn) { headOn = on; headB.classList.toggle('on', on); }
    if (all !== ready) { ready = all; device.inert = !all; device.classList.toggle('ready', all); nextBeat = t + .5; }
    if (all && t > nextBeat) { nextBeat = t + 1.35; tick(); }
  }, root);

  /* ---------- WebGL: two draw calls, drawn over the cards as additive light ---------- */
  S.stage(canvas, {
    maxDpr: S.mobile ? 1.5 : 1.75,
    init(api) {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -.5, 0, 1, -.5, 0, 1, .5, 0, 0, .5, 0], 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      const attr = (name, arr, n) => { const a = new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
      const attrs = [attr('aSeg', seg, 4), attr('aCol', col, 4), attr('aW', wid, 1)];
      const common = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
      const res = { value: new THREE.Vector2(1, 1) };
      const streaks = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        ...common, uniforms: { uRes: res },
        vertexShader: `attribute vec4 aSeg; attribute vec4 aCol; attribute float aW; uniform vec2 uRes; varying vec4 vC; varying vec2 vP; varying float vL;
          void main(){
            vec2 a = aSeg.xy, b = aSeg.zw, d = b - a; float len = length(d);
            vec2 dir = len > .001 ? d / len : vec2(1.,0.), n = vec2(-dir.y, dir.x);
            vec2 p = a - dir * aW * .5 + dir * position.x * (len + aW) + n * position.y * aW;
            vC = aCol; vP = vec2(position.x, position.y * 2.); vL = len / (len + aW);
            gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.);
          }`,
        fragmentShader: `varying vec4 vC; varying vec2 vP; varying float vL;
          void main(){
            float across = 1. - vP.y * vP.y;
            float cap = smoothstep(0., .12, vP.x) * smoothstep(1., .88, vP.x);
            float tail = mix(1., .12 + .88 * vP.x, clamp(vL * 1.3, 0., 1.));
            gl_FragColor = vec4(vC.rgb, vC.a * across * cap * tail);
          }`,
      }));
      const uni = { uRes: res, uC: { value: new THREE.Vector2() }, uCore: { value: 0 }, uFlash: { value: 0 }, uR: { value: 0 }, uRA: { value: 0 }, uT: { value: 0 } };
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        ...common, uniforms: uni,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: `uniform vec2 uRes, uC; uniform float uCore, uFlash, uR, uRA, uT; varying vec2 vUv;
          void main(){
            vec2 d = vec2(vUv.x, 1. - vUv.y) * uRes - uC; float r = length(d), m = min(uRes.x, uRes.y), ang = atan(d.y, d.x);
            float core = uCore * (1.5 * exp(-r / (10. + 30. * uCore)) + .28 * exp(-r / (m * .22)));
            float disc = uCore * exp(-pow((r - (96. - 70. * uCore)) / 3., 2.)) * (.35 + .65 * pow(.5 + .5 * sin(ang * 3. - uT * 9.), 3.));
            float flash = uFlash * (.9 * exp(-r * r / (m * m * .07)) + .3 * exp(-r / (m * .55)));
            float ana = (uFlash + uCore * .35) * exp(-abs(d.y) / 3.5) * exp(-abs(d.x) / (uRes.x * .3));
            float rays = (uCore * .45 + uFlash) * pow(abs(sin(ang * 7. + uT * 1.4) * sin(ang * 4. - uT * .9)), 6.) * exp(-r / (m * .42));
            float w = 5. + uR * .035;
            float ring = uRA * exp(-pow((r - uR) / w, 2.));
            float halo = uRA * exp(-pow((r - uR * .74) / (w * 2.5), 2.));
            vec3 c = vec3(1., .36, .18) * (core + ring + disc) + vec3(1., .86, .76) * (flash + ana + core * core * .5 + ring * ring * .7)
                   + vec3(.35, .4, .95) * halo * .45 + vec3(1., .66, .45) * rays;
            float a = max(c.r, max(c.g, c.b));
            gl_FragColor = vec4(c / max(a, .0001), min(a, 1.));
          }`,
      }));
      streaks.frustumCulled = glow.frustumCulled = false;
      api.scene.add(glow, streaks);
      api.fx = { geo, attrs, res, uni, glow };
    },
    frame(api, t) {
      const { geo, attrs, res, uni, glow } = api.fx;
      res.value.set(api.width, api.height);
      geo.instanceCount = fx.n;
      for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, fx.n) * a.itemSize); a.needsUpdate = true; }
      uni.uC.value.set(sx, sy);
      uni.uCore.value = fx.core; uni.uFlash.value = fx.flash; uni.uR.value = fx.ring; uni.uRA.value = fx.ringA; uni.uT.value = t;
      glow.visible = fx.core + fx.flash + fx.ringA > .002;
    },
  });
}
