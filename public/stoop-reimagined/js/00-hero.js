/* 00 hero: a night-time front step. A floating board assembles above the stoop, lit by the porch light. */
import { S, THREE } from './core.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const root = document.getElementById('hero');
if (root) hero();

function hero() {
  const canvas = root.querySelector('canvas.stage');
  const frameEl = root.querySelector('.h-frame');
  const fallback = root.querySelector('.webgl-fallback');
  const buttons = [...root.querySelectorAll('.h-srv')];
  const alt = root.querySelector('.h-alt');
  const stacked = matchMedia('(max-width: 939px)');
  const still = S.reduce;

  /* what each example server looks like on the step */
  const LOOKS = {
    pixel: { lamp: '#ff8a42', rim: '#5865f2', fly: '#ffc56b', glow: '#ff5b2e',
      cells: { b: 'banner', '1L': 'event', '1R': 'poll', '2L': 'roles', '2R': 'leaderboard', '3L': 'minecraft', '3R': 'announce' },
      says: 'banner, next event, poll, role picker, leaderboard, Minecraft server and announcements' },
    driftwood: { lamp: '#a5e0cc', rim: '#3ba7c9', fly: '#9be8e0', glow: '#3ba7c9',
      cells: { b: 'banner', '1L': 'release', '1R': 'uptime', '2L': 'links', '2R': 'help', '3L': 'roadmap', '3R': 'contributors' },
      says: 'banner, latest release, status, links, help desk, roadmap and contributors' },
    mira: { lamp: '#cfa4ff', rim: '#9b84ec', fly: '#d9c2ff', glow: '#9b84ec',
      cells: { b: 'live', '2L': 'schedule', '2R': 'subgoal', '3L': 'video', '3R': 'suggest' },
      says: 'live stream, weekly schedule, sub goal, latest video and suggestions' },
  };
  const ORDER = ['b', '1L', '1R', '2L', '2R', '3L', '3R'];
  let current = 'pixel';
  let scene3d = null;

  /* ---------- switcher (works with and without WebGL) ---------- */
  function fillFallback(key) {
    const c = LOOKS[key].cells;
    fallback.innerHTML = S.ui.board(key, { types: ORDER.map(k => c[k]).filter(Boolean) });
  }
  fillFallback(current);
  S.ui.wire(fallback);

  function show(key) {
    if (key === current) return;
    current = key;
    const look = LOOKS[key];
    buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.server === key));
    root.dataset.glow = look.glow;
    S.glow(look.glow);
    fillFallback(key);
    alt.textContent = `Now showing the example server ${S.servers[key].name}: ${look.says}.`;
    scene3d?.swap(key);
  }
  buttons.forEach(b => b.addEventListener('click', () => show(b.dataset.server)));

  /* ====================================================================== */
  /*  canvas painting                                                       */
  /* ====================================================================== */
  const TH = {
    dark: { bg: '#1f1f27', border: '#3a3a47', raised: '#31313c', text: '#fbfbfb', muted: '#a2a3b0', ok: '#2ecc71', warn: '#f0b232' },
    light: { bg: '#fdfcfb', border: '#d9d8df', raised: '#ebeaef', text: '#1f1f23', muted: '#5c5e66', ok: '#1f8b4c', warn: '#d08f0c' },
  };
  const AVC = ['#9b84ec', '#e67e22', '#5865f2', '#3ba7c9', '#2e9e7a', '#d25b8a'];

  function canvas2d(W, H) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    return [cv, cv.getContext('2d')];
  }
  function toTexture(cv) {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }

  /** a block card, drawn with the same made-up content as the HTML blocks in core.js */
  function paintCard(type, key, W, H, R) {
    const sv = S.servers[key], c = TH[sv.theme], ac = sv.accent;
    const [cv, g] = canvas2d(W, H);
    const rr = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
    const T = (str, x, y, size, weight, color, { fam = 'Inter', max, right = false, track = 0 } = {}) => {
      max ??= right ? x - 28 : W - x - 28;
      g.font = `${weight} ${size}px ${fam}, system-ui, sans-serif`;
      g.letterSpacing = track + 'px';
      g.fillStyle = color; g.textAlign = right ? 'right' : 'left';
      g.fillText(str, x, y, max);
      const w = Math.min(g.measureText(str).width, max);
      g.textAlign = 'left'; g.letterSpacing = '0px';
      return w;
    };
    const D = 'Figtree';
    const dot = (x, y, r, color) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); };
    const avatar = (x, y, r, i, letter) => { dot(x, y, r, AVC[i % 6]); g.textAlign = 'center'; g.font = `700 ${r}px Inter, sans-serif`; g.fillStyle = '#fff'; g.fillText(letter, x, y + r * .36); g.textAlign = 'left'; };
    const meter = (x, y, w, v, h = 14) => { rr(x, y, w, h, h / 2, c.raised); rr(x, y, w * v, h, h / 2, ac); };
    const button = (str, x, y, primary, h = 52) => {
      g.font = '700 22px Inter, sans-serif';
      const w = g.measureText(str).width + 40;
      rr(x, y, w, h, 11, primary ? ac : c.raised);
      T(str, x + 20, y + h / 2 + 8, 22, 700, primary ? '#fff' : c.text);
      return w;
    };
    const label = str => T(str, 30, 48, 21, 700, c.muted, { track: 1.6 });
    /* evenly spaced row centres between two heights */
    const rows = (n, top, bottom = H - 22) => Array.from({ length: n }, (_, i) => top + (bottom - top) * (i + .5) / n);

    if (type === 'banner') {
      const gr = g.createLinearGradient(0, 0, W, H * 1.6);
      gr.addColorStop(0, mix(ac, '#000000', .48)); gr.addColorStop(.62, ac); gr.addColorStop(1, mix(ac, '#ffffff', .34));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.globalAlpha = .12; dot(W - 120, 30, 190, '#fff'); dot(W - 40, H + 20, 150, '#fff'); g.globalAlpha = 1;
      const hasStats = sv.stats.length > 0;
      T(sv.name, 40, H * (hasStats ? .34 : .44), H * .25, 800, '#fff', { fam: D });
      const words = sv.tagline.split(' '); const lines = [''];
      g.font = `500 ${Math.round(H * .082)}px Inter, sans-serif`;
      for (const w of words) {
        const next = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
        if (g.measureText(next).width > W * (hasStats ? .86 : .72)) lines.push(w); else lines[lines.length - 1] = next;
      }
      lines.forEach((l, i) => T(l, 40, H * (hasStats ? .49 : .64) + i * H * .115, Math.round(H * .082), 500, 'rgba(255,255,255,.9)'));
      let x = 40;
      sv.stats.forEach(([v, l]) => {
        const a = T(v, x, H * .84, H * .16, 800, '#fff', { fam: D });
        const b = T(l, x + a + 10, H * .84, H * .08, 500, 'rgba(255,255,255,.85)');
        x += a + b + 52;
      });
      return toTexture(cv);
    }

    g.fillStyle = c.border; g.fillRect(0, 0, W, H);
    rr(2.5, 2.5, W - 5, H - 5, R - 2.5, c.bg);

    switch (type) {
      case 'event': {
        label('NEXT EVENT');
        const tall = H > 310 ? 16 : 0;
        T('Friday game night', 30, 100 + tall, 42, 800, c.text, { fam: D });
        T('Lethal Company in Squad 1', 30, 138 + tall * 2, 24, 500, c.muted);
        T('STARTS IN 2D 4H', 30, H - 108 - tall, 21, 800, sv.theme === 'dark' ? '#c5caff' : ac, { track: 1 });
        const w = button('Interested · 86', 30, H - 82, true);
        button('Open #lfg', 30 + w + 12, H - 82, false);
        break;
      }
      case 'poll': {
        label('POLL');
        T('Next co-op game?', 30, 94, 36, 800, c.text, { fam: D });
        rows(3, 110, H - 16).forEach((y, i) => {
          const [n, v] = [['Deep Rock Galactic', 54], ['Peak', 31], ['R.E.P.O.', 15]][i];
          T(n, 30, y - 2, 23, 600, c.text);
          T(v + '%', W - 30, y - 2, 23, 600, c.muted, { right: true });
          meter(30, y + 9, W - 60, v / 100, 12);
        });
        break;
      }
      case 'roles': {
        label('YOUR GAMES');
        T('Pick your games', 30, 98, 38, 800, c.text, { fam: D });
        let x = 30, y = H > 310 ? 138 : 126;
        [['Deep Rock Galactic', 1], ['Peak', 1], ['Lethal Company', 0], ['R.E.P.O.', 0]].forEach(([n, on]) => {
          g.font = '700 23px Inter, sans-serif';
          const w = g.measureText(n).width + 40;
          if (x + w > W - 24) { x = 30; y += 62; }
          rr(x, y, w, 50, 25, on ? ac : c.raised);
          T(n, x + 20, y + 33, 23, 700, on ? '#fff' : c.text);
          x += w + 12;
        });
        break;
      }
      case 'leaderboard': {
        label('TOP THIS WEEK');
        const n = H > 310 ? 4 : 3;
        rows(n, 68, H - 14).forEach((y, i) => {
          const [name, xp] = [['Kaia', '18.2k XP'], ['bramble', '15.9k XP'], ['Otto', '12.4k XP'], ['nyx', '11.0k XP']][i];
          avatar(52, y, 22, i, name[0].toUpperCase());
          T(name, 90, y + 10, 28, 700, c.text);
          T(xp, W - 30, y + 9, 24, 600, c.muted, { right: true });
        });
        break;
      }
      case 'minecraft': {
        label('MINECRAFT SERVER');
        dot(42, 98, 11, c.ok);
        const w = T('42 / 100', 66, 118, 60, 800, c.text, { fam: D });
        T('players online', 66 + w + 14, 116, 22, 500, c.muted);
        meter(30, 140, W - 60, .42, 16);
        rr(30, H - 92, W - 60, 62, 12, c.raised);
        T('play.pixelraiders.gg', 50, H - 52, 25, 600, c.text, { fam: 'ui-monospace, Menlo' });
        break;
      }
      case 'announce': {
        label('LATEST IN #ANNOUNCEMENTS');
        rows(3, 70, H - 14).forEach((y, i) => {
          const [a, b] = [['Season 3 tournament signups are open', '2h'], ['New #clips channel, post your best plays', '1d'], ['Minecraft server moved to 1.21', '3d']][i];
          dot(36, y, 6, i ? c.raised : ac);
          T(a, 54, y + 8, 22, i ? 500 : 700, c.text, { max: W - 128 });
          T(b, W - 28, y + 8, 21, 500, c.muted, { right: true });
        });
        break;
      }
      case 'release': {
        label('LATEST RELEASE');
        const w = T('v2.4.0', 30, 114, 62, 800, c.text, { fam: D });
        T('3 days ago', 30 + w + 16, 112, 23, 500, c.muted);
        rows(2, 138, H - 26).forEach((y, i) => {
          dot(36, y, 6, ac);
          T(['Incremental builds, about 4× faster rebuilds', 'RSS feeds for tagged posts'][i], 54, y + 8, 22, 500, c.text);
        });
        break;
      }
      case 'uptime': {
        label('STATUS');
        const w = T('99.98%', 30, 108, 52, 800, c.text, { fam: D });
        T('up, last 30 days', 30 + w + 14, 106, 22, 500, c.muted);
        rows(3, 124, H - 14).forEach((y, i) => {
          const [n, s, col] = [['Docs site', 'Up', c.ok], ['Plugin registry', 'Up', c.ok], ['Playground', 'Slow', c.warn]][i];
          T(n, 30, y + 8, 24, 600, c.text);
          const sw = T(s, W - 30, y + 8, 22, 600, c.muted, { right: true });
          dot(W - 46 - sw, y, 8, col);
        });
        break;
      }
      case 'links': {
        label('START HERE');
        rows(3, 66, H - 14).forEach((y, i) => {
          const [a, b] = [['Docs', 'Guides and API reference'], ['Install', 'brew, go install, Docker'], ['Themes', '48 community themes']][i];
          if (i) { g.fillStyle = c.raised; g.fillRect(30, y - (H - 80) / 6, W - 60, 2); }
          T(a, 30, y + 9, 28, 800, c.text, { fam: D });
          T(b, W - 30, y + 8, 21, 500, c.muted, { right: true, max: W - 180 });
        });
        break;
      }
      case 'help': {
        label('HELP DESK');
        const w = T('12', 30, 118, 70, 800, c.text, { fam: D });
        T('open questions', 30 + w + 14, 116, 25, 600, c.muted);
        T('Median first reply in 18 minutes', 30, 160, 23, 500, c.muted);
        button('Ask a question', 30, H - 82, true);
        break;
      }
      case 'roadmap': {
        label('ROADMAP');
        rows(3, 62, H - 12).forEach((y, i) => {
          const [n, v] = [['Plugin API v2', .7], ['Translations', .45], ['Image pipeline', .2]][i];
          T(n, 30, y - 3, 24, 600, c.text);
          meter(30, y + 9, W - 60, v, 13);
        });
        break;
      }
      case 'contributors': {
        label('CONTRIBUTORS THIS MONTH');
        const at = i => [49 + (i % 10) * 47, 96 + Math.floor(i / 10) * (H > 310 ? 62 : 52)];
        for (let i = 0; i < 18; i++) avatar(...at(i), 21, i, 'ABCDEFGHIJKLMNOPQR'[i]);
        const [mx, my] = at(18);
        dot(mx, my, 21, c.raised);
        T('+4', mx - 14, my + 7, 19, 700, c.muted);
        T('22 people merged 61 pull requests', 30, H - 58, 25, 600, c.text);
        T('in November.', 30, H - 26, 23, 500, c.muted);
        break;
      }
      case 'live': {
        const th = H - 186, tx = 26, ty = 26, tw = W - 52;
        g.save(); g.beginPath(); g.roundRect(tx, ty, tw, th, R * .7); g.clip();
        farm(g, tx, ty, tw, th, ac);
        g.restore();
        rr(tx + 22, ty + 22, 112, 48, 10, '#da373c'); dot(tx + 46, ty + 46, 8, '#fff');
        T('LIVE', tx + 62, ty + 56, 28, 800, '#fff');
        T('Cozy farming sim, day 14', 30, H - 100, 46, 800, c.text, { fam: D, max: W - 330 });
        T('1,912 watching · started 1h 20m ago', 30, H - 52, 29, 500, c.muted, { max: W - 330 });
        g.font = '700 28px Inter, sans-serif';
        rr(W - 290, H - 122, 260, 76, 14, ac);
        T('Watch on Twitch', W - 160 - g.measureText('Watch on Twitch').width / 2, H - 74, 28, 700, '#fff');
        break;
      }
      case 'schedule': {
        label('THIS WEEK');
        rows(3, 66, H - 16).forEach((y, i) => {
          const [a, b] = [['Monday', '7 pm'], ['Wednesday', '7 pm'], ['Friday', '8 pm']][i];
          T(a, 30, y + 10, 30, 700, c.text, { fam: D });
          rr(W - 128, y - 24, 98, 46, 12, i === 2 ? ac : c.raised);
          T(b, W - 79 - 24, y + 7, 23, 700, i === 2 ? '#fff' : c.text);
        });
        break;
      }
      case 'subgoal': {
        label('SUB GOAL');
        const w = T('842 / 1,000', 30, 124, 60, 800, c.text, { fam: D });
        T('subs', 30 + w + 12, 122, 26, 600, c.muted);
        meter(30, 152, W - 60, .842, 28);
        T('At 1,000 subs: a 24 hour stream.', 30, H - 42, 25, 500, c.muted);
        break;
      }
      case 'video': {
        label('LATEST VIDEO');
        const th = H - 172;
        const gr = g.createLinearGradient(30, 66, W - 30, 66 + th);
        gr.addColorStop(0, mix(ac, '#000000', .35)); gr.addColorStop(.6, ac); gr.addColorStop(1, '#ffbba6');
        rr(30, 66, W - 60, th, 14, gr);
        dot(W / 2, 66 + th / 2, 30, 'rgba(255,255,255,.92)');
        g.beginPath(); g.moveTo(W / 2 - 8, 66 + th / 2 - 14); g.lineTo(W / 2 + 16, 66 + th / 2); g.lineTo(W / 2 - 8, 66 + th / 2 + 14); g.fillStyle = ac; g.fill();
        T('I built a farm with only chickens', 30, H - 60, 28, 800, c.text, { fam: D });
        T('2 days ago', 30, H - 26, 22, 500, c.muted);
        break;
      }
      case 'suggest': {
        label('SUGGEST THE NEXT GAME');
        rows(3, 66, H - 14).forEach((y, i) => {
          const [a, v] = [['Stardew co-op with viewers', '148'], ['Outer Wilds blind run', '97'], ['Viewer-designed challenge week', '61']][i];
          rr(30, y - 23, 96, 46, 11, i ? c.raised : ac);
          T('▲ ' + v, 44, y + 8, 22, 800, i ? c.text : '#fff');
          T(a, 142, y + 8, 23, 600, c.text);
        });
        break;
      }
    }
    return toTexture(cv);
  }

  /* a tiny evening farm for the stream thumbnail */
  function farm(g, x, y, w, h, ac) {
    const sky = g.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, mix(ac, '#1b1340', .5)); sky.addColorStop(.5, '#d97ca8'); sky.addColorStop(.75, '#ffbba6');
    g.fillStyle = sky; g.fillRect(x, y, w, h);
    g.fillStyle = '#ffe2b0'; g.beginPath(); g.arc(x + w * .72, y + h * .5, h * .14, 0, 7); g.fill();
    const hill = (base, amp, color, phase) => {
      g.beginPath(); g.moveTo(x, y + h);
      for (let i = 0; i <= 24; i++) g.lineTo(x + w * i / 24, y + h * (base + Math.sin(i * .42 + phase) * amp));
      g.lineTo(x + w, y + h); g.fillStyle = color; g.fill();
    };
    hill(.62, .06, '#5a3f78', 1); hill(.72, .05, '#2f5d55', 3.4);
    g.fillStyle = '#23423a'; g.fillRect(x, y + h * .76, w, h * .24);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 22; i++) {
      const px = x + (i + (r % 2) * .5) * w / 21, py = y + h * (.81 + r * .075);
      g.fillStyle = r % 2 ? '#8fd46a' : '#b7e07a'; g.beginPath(); g.ellipse(px, py, h * .018, h * .03, 0, 0, 7); g.fill();
    }
    /* barn */
    const bx = x + w * .16, by = y + h * .52, bw = w * .15, bh = h * .2;
    g.fillStyle = '#b8423f'; g.fillRect(bx, by, bw, bh);
    g.fillStyle = '#6d2b33'; g.beginPath(); g.moveTo(bx - 10, by); g.lineTo(bx + bw / 2, by - h * .13); g.lineTo(bx + bw + 10, by); g.fill();
    g.fillStyle = '#ffd27a'; g.fillRect(bx + bw * .4, by + bh * .45, bw * .2, bh * .55);
  }

  function mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }

  /** back of a card: the server colour with the Stoop mark */
  function paintBack(key, W, H) {
    const ac = S.servers[key].accent;
    const [cv, g] = canvas2d(W, H);
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, mix(ac, '#000000', .42)); gr.addColorStop(1, ac);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const s = Math.min(W, H) * .62;
    g.translate((W - s) / 2, (H - s) / 2); g.scale(s / 256, s / 256);
    g.translate(30.72, 30.72); g.scale(.76, .76);
    g.fillStyle = '#ffbba6';
    g.fill(new Path2D('M40 172H80A12 12 0 0 1 92 184V200A12 12 0 0 1 80 212H56A28 28 0 0 1 28 184A12 12 0 0 1 40 172Z'));
    g.fillStyle = '#fff';
    g.fill(new Path2D('M64 44H192A36 36 0 0 1 228 80V146A12 12 0 0 1 216 158H40A12 12 0 0 1 28 146V80A36 36 0 0 1 64 44ZM90 86A12 12 0 0 1 114 86V116A12 12 0 0 1 90 116ZM142 86A12 12 0 0 1 166 86V116A12 12 0 0 1 142 116ZM118 172H216A12 12 0 0 1 228 184A28 28 0 0 1 200 212H118A12 12 0 0 1 106 200V184A12 12 0 0 1 118 172Z'), 'evenodd');
    return toTexture(cv);
  }

  /* deterministic noise so the step looks the same on every load */
  let seed = 7;
  const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed - 1) / 2147483646 * (b - a); };

  function stoneTexture() {
    const [cv, g] = canvas2d(512, 512);
    g.fillStyle = '#8d8791'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 70; i++) {
      const x = rnd(0, 512), y = rnd(0, 512), r = rnd(20, 100);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = rnd() > .5 ? '255,240,230' : '30,24,40';
      gr.addColorStop(0, `rgba(${tone},${rnd(.08, .22)})`); gr.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rnd() > .5 ? `rgba(255,250,240,${rnd(.06, .28)})` : `rgba(10,8,20,${rnd(.1, .4)})`;
      const s = rnd(.8, 3); g.fillRect(rnd(0, 512), rnd(0, 512), s, s);
    }
    g.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      let x = rnd(0, 512), y = rnd(0, 512);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += rnd(-8, 26); y += rnd(-14, 14); g.lineTo(x, y); }
      g.strokeStyle = 'rgba(20,14,28,.35)'; g.stroke();
    }
    const t = toTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function brickTexture() {
    const [cv, g] = canvas2d(512, 512);
    g.fillStyle = '#1d1519'; g.fillRect(0, 0, 512, 512);
    const bw = 128, bh = 64;
    for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) {
      const x = i * bw + (r % 2) * bw / 2, y = r * bh;
      const style = `hsl(${rnd(2, 18)} ${rnd(26, 46)}% ${rnd(22, 33)}%)`;
      /* wrap the half brick so the texture tiles */
      for (const ox of x < 0 ? [0, 512] : [0]) {
        g.fillStyle = style; g.beginPath(); g.roundRect(x + ox + 3, y + 3, bw - 6, bh - 6, 5); g.fill();
        g.fillStyle = 'rgba(255,220,190,.14)'; g.fillRect(x + ox + 6, y + 4, bw - 12, 2);
      }
    }
    for (let i = 0; i < 6000; i++) {
      g.fillStyle = rnd() > .5 ? `rgba(255,225,200,${rnd(.04, .16)})` : `rgba(0,0,0,${rnd(.1, .4)})`;
      const s = rnd(1, 3.5); g.fillRect(rnd(0, 512), rnd(0, 512), s, s);
    }
    const t = toTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function radialTexture(stops, size = 256) {
    const [cv, g] = canvas2d(size, size);
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(cv);
  }

  /* ====================================================================== */
  /*  geometry helpers                                                      */
  /* ====================================================================== */
  function roundedShape(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return s;
  }
  /** flat rounded rectangle with 0..1 UVs */
  function roundedPlane(w, h, r) {
    const geo = new THREE.ShapeGeometry(roundedShape(w, h, r), 8);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + .5, pos.getY(i) / h + .5);
    return geo;
  }
  function slabGeometry(w, h, r, depth = .09, bevel = .016) {
    const geo = new THREE.ExtrudeGeometry(roundedShape(w - bevel * 2, h - bevel * 2, Math.max(.02, r - bevel)),
      { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 7 });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  /* ====================================================================== */
  /*  shaders                                                               */
  /* ====================================================================== */
  const SD = `float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return min(max(q.x,q.y),0.) + length(max(q,0.)) - r; }`;
  const VERT = `varying vec2 vUv; varying vec3 vWorld;
    void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

  const FACE_FRAG = `
    uniform sampler2D map; uniform vec3 uLampPos, uLamp, uAccent; uniform vec2 uSize;
    uniform float uHover, uDim, uFlash, uOpacity, uSheen, uLevel, uLight;
    varying vec2 vUv; varying vec3 vWorld;
    ${SD}
    void main(){
      vec4 t = texture2D(map, vUv);
      float d = distance(vWorld, uLampPos);
      float fall = smoothstep(7.5, 1.5, d);
      float base = mix(1.06, .84, uLight);
      vec3 col = t.rgb * base * mix(.74, 1.12, fall) * mix(.5, 1., uLevel);
      col += t.rgb * uLamp * fall * .16 * uLevel;
      col += uLamp * fall * fall * .018 * uLevel;
      float s = vUv.x * .7 + (1. - vUv.y) * .5 - uSheen;
      col += vec3(.035) * exp(-s*s*38.) * (1. - uLight * .5);
      float sd = sdRound((vUv - .5) * uSize, uSize * .5, .115);
      float rim = smoothstep(-.035, -.006, sd);
      float halo = exp(sd * 16.);
      float on = clamp(uHover + uFlash, 0., 1.);
      col = mix(col, mix(uAccent, vec3(1.), .35), rim * on);
      col += uAccent * halo * on * .35;
      col *= 1. + uHover * .07;
      col *= 1. - uDim * .5;
      gl_FragColor = vec4(col, uOpacity);
      #include <colorspace_fragment>
    }`;

  const PANEL_FRAG = `
    uniform vec2 uSize; uniform vec3 uFill, uEdge, uAccent; uniform float uAlpha, uOpacity, uLevel;
    uniform vec4 uSlots[7]; uniform float uSlotA[7];
    varying vec2 vUv; varying vec3 vWorld;
    ${SD}
    void main(){
      vec2 p = (vUv - .5) * uSize;
      float sd = sdRound(p, uSize * .5, .2);
      float aa = fwidth(sd);
      float inside = 1. - smoothstep(-aa, aa, sd);
      float border = inside * smoothstep(-.022 - aa, -.022 + aa, sd);
      vec3 col = uFill * (.85 + .3 * vUv.y);
      col = mix(col, uEdge, border);
      float a = mix(uAlpha, .85, border) * inside;
      for (int i = 0; i < 7; i++) {
        if (uSlotA[i] <= 0.001) continue;
        vec4 s = uSlots[i];
        vec2 q = p - s.xy;
        float e = sdRound(q, s.zw, .11);
        float line = 1. - smoothstep(.008, .008 + aa * 1.5, abs(e));
        float dash = step(.45, fract((q.x + q.y) * 5.5));
        float fill = 1. - smoothstep(-aa, aa, e);
        col = mix(col, uAccent, clamp(line * dash + fill * .12, 0., 1.) * uSlotA[i]);
        a = max(a, line * dash * uSlotA[i]);
      }
      gl_FragColor = vec4(col, a * uOpacity);
      #include <colorspace_fragment>
    }`;

  const DOT_VERT = `
    attribute vec4 aSeed; attribute float aSize; uniform float uTime, uScale, uWander;
    varying float vA;
    void main(){
      vec3 p = position;
      float t = uTime * (.12 + aSeed.x * .22);
      p.x += (sin(t * 1.7 + aSeed.y * 6.28) * .45 + sin(t * .6 + aSeed.z * 9.) * .3) * uWander;
      p.y += (sin(t * 1.3 + aSeed.z * 6.28) * .34 + sin(t * 2.9 + aSeed.w * 5.) * .1) * uWander;
      p.z += cos(t * 1.1 + aSeed.w * 6.28) * .35 * uWander;
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aSize * uScale / -mv.z;
      vA = .25 + .75 * pow(.5 + .5 * sin(uTime * (.7 + aSeed.w * 1.8) + aSeed.x * 20.), 2.);
    }`;
  const DOT_FRAG = `
    uniform vec3 uColor; uniform float uOpacity, uCore; varying float vA;
    void main(){
      float d = length(gl_PointCoord - .5);
      float a = exp(-d * d * 22.) * (1. - smoothstep(.35, .5, d));
      float core = smoothstep(.13, .02, d) * uCore;
      gl_FragColor = vec4(mix(uColor, vec3(1.), core * .7), (a * .75 + core) * vA * uOpacity);
      #include <colorspace_fragment>
    }`;

  /* ====================================================================== */
  /*  scene                                                                 */
  /* ====================================================================== */
  function build(api) {
    const { renderer, scene, camera } = api;
    const narrow = () => stacked.matches;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    /* reduced motion: nothing moves by itself, so a frame is only computed and drawn after something changed */
    let dirty = true, drawnFocus = null;
    const invalidate = () => { dirty = true; };
    if (still) {
      api.render = () => { if (dirty) { dirty = false; renderer.render(scene, camera); } };
      canvas.addEventListener('webglcontextrestored', invalidate);
    }

    const G = .12, W = 4.0, BH = 1.2;
    let RH, TOTAL, isNarrow;
    const setMetrics = () => { isNarrow = narrow(); RH = isNarrow ? 1.27 : 1.04; TOTAL = BH + 3 * RH + 3 * G; };
    setMetrics();

    const look0 = LOOKS[current];
    const col = {
      lamp: new THREE.Color(look0.lamp), rim: new THREE.Color(look0.rim), fly: new THREE.Color(look0.fly),
      lampT: new THREE.Color(look0.lamp), rimT: new THREE.Color(look0.rim), flyT: new THREE.Color(look0.fly),
    };

    /* ---------- lights ---------- */
    const hemi = new THREE.HemisphereLight('#5a62b8', '#1a0e0a', .75);
    const spot = new THREE.SpotLight('#ffffff', 0, 22, .92, .85, 1.6);
    spot.position.set(2.9, 2.6, 4.6);
    spot.target.position.set(-.3, -1.9, -.4);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 1; spot.shadow.camera.far = 18;
    spot.shadow.bias = -.0006; spot.shadow.normalBias = .03; spot.shadow.radius = 5;
    const wallLight = new THREE.PointLight('#ffffff', 0, 11, 1.7);
    const stepLight = new THREE.PointLight('#ffffff', 0, 9, 1.8);
    stepLight.position.set(.6, -1.55, 1.35);
    const rim = new THREE.DirectionalLight('#ffffff', 1.5);
    rim.position.set(-6, 1.5, 1.2);
    scene.add(hemi, spot, spot.target, wallLight, stepLight, rim);

    /* ---------- the front step ---------- */
    const house = new THREE.Group();
    scene.add(house);
    const stoneMap = stoneTexture();
    const stone = color => new THREE.MeshStandardMaterial({ color, map: stoneMap, bumpMap: stoneMap, bumpScale: 1.1, roughness: .9, metalness: .02 });
    const stoneMats = [stone('#8f8793'), stone('#827b89'), stone('#9a8f94')];
    const boxAt = (w, h, d, x, y, z, mat, r = .04, parent = house) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)), mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
      parent.add(m); return m;
    };

    const WALL_Z = -1.5, RISE = .4;
    const stepsGroup = new THREE.Group();
    house.add(stepsGroup);
    function makeSteps() {
      stepsGroup.clear();
      seed = 91;
      const yTop = -TOTAL / 2 - .46;
      [[6.0, .5, 3], [6.8, 1.38, 4], [7.6, 2.26, 3]].forEach(([width, front, n], i) => {
        const y = yTop - RISE * i;
        const cuts = [0];
        for (let k = 1; k < n; k++) cuts.push(k / n + rnd(-.07, .07));
        cuts.push(1);
        for (let k = 0; k < n; k++) {
          const w = (cuts[k + 1] - cuts[k]) * width - .035;
          const x = -width / 2 + (cuts[k] + cuts[k + 1]) / 2 * width;
          const f = front + rnd(-.035, .035);
          const depth = f - WALL_Z;
          boxAt(w, RISE - .1, depth - .09, x, y - .1 - (RISE - .1) / 2, WALL_Z + (depth - .09) / 2, stoneMats[(i + k) % 3], .025, stepsGroup);
          boxAt(w + .012, .11, depth + .03, x, y - .055 + rnd(-.008, .008), WALL_Z + (depth + .03) / 2, stoneMats[(i + k + 1) % 3], .04, stepsGroup);
        }
      });
      ground.position.y = yTop - RISE * 3 + .001;
      doorGroup.position.y = yTop;
      doorGroup.scale.y = isNarrow ? 1.22 : 1;
      plant.position.set(-2.68, yTop, -.3);
      plant.scale.setScalar(.9);
      mat.position.set(.15, yTop + .012, .02);
    }

    /* ground that dissolves into the night */
    const fadeMap = radialTexture([[0, '#fff'], [.45, '#bbb'], [1, '#000']]);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(17, 11), new THREE.MeshStandardMaterial({ color: '#2a2633', map: stoneMap.clone(), alphaMap: fadeMap, transparent: true, roughness: .95, depthWrite: false }));
    ground.material.map.repeat.set(5, 3);
    ground.rotation.x = -Math.PI / 2; ground.position.z = .6; ground.receiveShadow = true; ground.renderOrder = -2;
    house.add(ground);

    /* brownstone wall */
    const brick = brickTexture();
    brick.repeat.set(7, 5.6);
    const wallFade = radialTexture([[0, '#fff'], [.34, '#ddd'], [.72, '#333'], [1, '#000']]);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(15, 12.6), new THREE.MeshStandardMaterial({ map: brick, bumpMap: brick, bumpScale: 2.2, alphaMap: wallFade, transparent: true, roughness: .93, depthWrite: false }));
    wall.position.set(.35, -.55, WALL_Z); wall.receiveShadow = true; wall.renderOrder = -3;
    house.add(wall);

    /* door and stone frame */
    const doorGroup = new THREE.Group();
    house.add(doorGroup);
    const frameMat = stone('#b1a5a2');
    const doorMat = new THREE.MeshStandardMaterial({ color: '#27324d', roughness: .55, metalness: .15 });
    boxAt(.3, 6.3, .3, -2.56, 3.15, WALL_Z + .12, frameMat, .05, doorGroup);
    boxAt(.3, 6.3, .3, 2.56, 3.15, WALL_Z + .12, frameMat, .05, doorGroup);
    boxAt(5.75, .34, .38, 0, 6.3, WALL_Z + .14, frameMat, .06, doorGroup);
    boxAt(4.85, 6.15, .06, 0, 3.07, WALL_Z + .03, doorMat, .02, doorGroup);
    for (const x of [-1.15, 1.15]) for (const [y, h] of [[1.35, 1.9], [4.15, 3.1]]) {
      boxAt(1.75, h, .07, x, y, WALL_Z + .07, doorMat, .035, doorGroup);
      boxAt(1.45, h - .3, .07, x, y, WALL_Z + .11, doorMat, .03, doorGroup);
    }
    const brass = new THREE.MeshStandardMaterial({ color: '#d9a35a', roughness: .28, metalness: .85 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.11, 16, 12), brass);
    knob.position.set(2.17, 2.1, WALL_Z + .2); knob.castShadow = true;
    doorGroup.add(knob);

    /* door mat on the top step */
    const [matCv, mg] = canvas2d(512, 128);
    mg.fillStyle = '#4a2b1f'; mg.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 4000; i++) { mg.fillStyle = rnd() > .5 ? 'rgba(255,190,140,.18)' : 'rgba(0,0,0,.3)'; mg.fillRect(rnd(0, 512), rnd(0, 128), 2, 4); }
    mg.strokeStyle = 'rgba(255,187,166,.38)'; mg.lineWidth = 4; mg.setLineDash([14, 10]); mg.strokeRect(18, 18, 476, 92);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.3, .66), new THREE.MeshStandardMaterial({ map: toTexture(matCv), roughness: 1 }));
    mat.rotation.x = -Math.PI / 2; mat.receiveShadow = true;
    house.add(mat);

    /* a potted plant keeps the step lived in */
    const plant = new THREE.Group();
    house.add(plant);
    const terracotta = new THREE.MeshStandardMaterial({ color: '#b4603f', roughness: .8 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(.34, .24, .56, 20), terracotta);
    pot.position.y = .28;
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .1, 20), terracotta);
    lip.position.y = .58;
    plant.add(pot, lip);
    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3f7a58', roughness: .7, flatShading: true });
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 46);
    const dummy = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    seed = 33;
    for (let i = 0; i < 46; i++) {
      dir.set(rnd(-1, 1), rnd(-.1, 1.5), rnd(-1, 1)).normalize();
      const r = rnd(.18, .56);
      dummy.position.set(dir.x * r, .72 + dir.y * r, dir.z * r);
      dummy.quaternion.setFromUnitVectors(up, dir);
      dummy.scale.set(rnd(.07, .11), rnd(.17, .25), .035);
      dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
    }
    plant.add(leaves);
    plant.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

    /* ---------- porch lantern ---------- */
    const lantern = new THREE.Group();
    house.add(lantern);
    const iron = new THREE.MeshStandardMaterial({ color: '#1b1a22', roughness: .45, metalness: .75 });
    const part = (geo, m, x, y, z, parent = lantern) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
    part(new THREE.ConeGeometry(.36, .26, 6), iron, 0, .43, 0);
    part(new THREE.SphereGeometry(.06, 10, 8), iron, 0, .59, 0);
    part(new THREE.CylinderGeometry(.28, .28, .05, 6), iron, 0, .28, 0);
    part(new THREE.CylinderGeometry(.19, .19, .06, 6), iron, 0, -.3, 0);
    part(new THREE.SphereGeometry(.05, 10, 8), iron, 0, -.37, 0);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const bar = part(new THREE.BoxGeometry(.028, .58, .028), iron, Math.sin(a) * .215, -.01, Math.cos(a) * .215);
      bar.rotation.set(Math.cos(a) * .11, 0, -Math.sin(a) * .11);
    }
    const glassMat = new THREE.MeshBasicMaterial({ color: '#ffb070', transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false });
    part(new THREE.CylinderGeometry(.235, .175, .54, 6, 1, true), glassMat, 0, -.01, 0);
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff1d6', toneMapped: false });
    const bulb = part(new THREE.SphereGeometry(.085, 16, 12), bulbMat, 0, -.02, 0);
    bulb.scale.y = 1.45;
    const bracket = new THREE.Group();
    lantern.add(bracket);
    part(new THREE.BoxGeometry(.07, .07, .36), iron, 0, .34, -.18, bracket);
    part(new THREE.BoxGeometry(.3, .62, .06), iron, 0, .18, -.36, bracket);
    const chain = new THREE.Group();
    lantern.add(chain);
    for (let i = 0; i < 14; i++) {
      const link = part(new THREE.TorusGeometry(.05, .014, 6, 10), iron, 0, .68 + i * .13, 0, chain);
      link.rotation.y = i % 2 ? Math.PI / 2 : 0;
    }
    const glowMap = radialTexture([[0, 'rgba(255,255,255,1)'], [.12, 'rgba(255,255,255,.5)'], [.4, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
    const glowMat = new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.setScalar(3.4); glow.position.z = .12;
    lantern.add(glow);

    /* soft cone of light below the lantern */
    const coneMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: col.lamp }, uOpacity: { value: 0 } },
      vertexShader: `varying float vH; varying vec3 vN, vV;
        void main(){ vH = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vH; varying vec3 vN, vV;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.4); float a = pow(vH, 2.2) * f * uOpacity; gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
        }`,
    });
    const coneGeo = new THREE.ConeGeometry(1.7, 4.6, 40, 1, true);
    coneGeo.translate(0, -2.3, 0);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = -.12; cone.renderOrder = 4;
    lantern.add(cone);

    function placeLantern() {
      if (isNarrow) { lantern.position.set(1.5, TOTAL / 2 + .5, -.35); lantern.scale.setScalar(.82); }
      else { lantern.position.set(3.22, 1.12, -1.02); lantern.scale.setScalar(1); }
      bracket.visible = !isNarrow; chain.visible = isNarrow; cone.visible = !isNarrow;
      wallLight.position.copy(lantern.position).add(new THREE.Vector3(0, 0, .55));
    }

    /* ---------- fireflies, dust, stars ---------- */
    const dotUniforms = [];
    function dots(n, size, place, { color, opacity, core = 1, wander = 1 }) {
      const pos = new Float32Array(n * 3), sd = new Float32Array(n * 4), sz = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        pos.set(place(i), i * 3);
        sd.set([rnd(), rnd(), rnd(), rnd()], i * 4);
        sz[i] = rnd(size[0], size[1]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
      const u = { uTime: { value: 0 }, uScale: { value: 600 }, uColor: { value: color }, uOpacity: { value: opacity }, uCore: { value: core }, uWander: { value: wander } };
      dotUniforms.push(u);
      const p = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      p.frustumCulled = false; p.renderOrder = 6;
      scene.add(p);
      return p;
    }
    seed = 5;
    const clearOfBoard = ([x, y, z]) => (Math.abs(x) < 2.3 && y > -2.4 && z > -.5 ? [x, y, z - 1.9] : [x, y, z]);
    dots(S.mobile ? 34 : 60, [.09, .2], i => clearOfBoard(i % 3 ? [rnd(-4.6, 4.8), rnd(-3.6, 1.2), rnd(-.9, 2.4)] : [(rnd() > .5 ? 1 : -1) * rnd(2.1, 4.4), rnd(-3.4, 2.6), rnd(-.6, 1.6)]), { color: col.fly, opacity: .95 });
    dots(S.mobile ? 150 : 380, [.018, .045], () => clearOfBoard([rnd(-3.6, 4.2), rnd(-3.6, 3.2), rnd(-1.2, 2.2)]), { color: col.lamp, opacity: .7, core: .3, wander: .6 });
    dots(7, [.5, 1.0], () => [(rnd() > .4 ? 1 : -1) * rnd(1.8, 4.2), rnd(-3.4, 2), rnd(4.2, 6.5)], { color: col.fly, opacity: .13, core: 0, wander: .7 });
    const stars = dots(110, [.03, .07], () => [rnd(-14, 14), rnd(1, 11), rnd(-9, -6)], { color: new THREE.Color('#cfd4ff'), opacity: .75, wander: 0 });
    stars.renderOrder = -4;

    /* ---------- the board ---------- */
    const board = new THREE.Group();
    scene.add(board);
    const panelU = {
      uSize: { value: new THREE.Vector2(1, 1) }, uFill: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uAccent: { value: col.rim },
      uAlpha: { value: .8 }, uOpacity: { value: 0 }, uLevel: { value: 1 },
      uSlots: { value: ORDER.map(() => new THREE.Vector4()) }, uSlotA: { value: ORDER.map(() => 0) },
    };
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: panelU, vertexShader: VERT, fragmentShader: PANEL_FRAG, transparent: true, depthWrite: false }));
    panel.position.z = -.17; panel.renderOrder = -1;
    board.add(panel);
    /* an invisible twin throws the board's shadow onto the door and step */
    const shadowPlate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    shadowPlate.position.z = -.19; shadowPlate.castShadow = true;
    board.add(shadowPlate);

    const panelTheme = { dark: [new THREE.Color('#111119'), new THREE.Color('#5b5b74'), .9], light: [new THREE.Color('#d8d5dd'), new THREE.Color('#ffffff'), .92] };
    const panelTo = { fill: new THREE.Color(), edge: new THREE.Color(), alpha: .9 };
    function themePanel(key, instant) {
      const [f, e, a] = panelTheme[S.servers[key].theme];
      panelTo.fill.copy(f); panelTo.edge.copy(e); panelTo.alpha = a;
      if (instant) { panelU.uFill.value.copy(f); panelU.uEdge.value.copy(e); panelU.uAlpha.value = a; }
    }

    const warm = new THREE.Color('#ff8a42'), white = new THREE.Color('#ffffff');
    const faceShared = { uLampPos: { value: new THREE.Vector3(2.6, 2.4, 2.2) }, uLamp: { value: col.lamp }, uSheen: { value: .5 }, uLevel: { value: 1 } };

    function cellRect(key, cell) {
      const top = TOTAL / 2, cw = (W - G) / 2;
      if (cell === 'b') {
        const h = key === 'mira' ? BH + G + RH : BH;
        return { x: 0, y: top - h / 2, w: W, h };
      }
      const r = +cell[0] - 1, side = cell[1] === 'L' ? -1 : 1;
      return { x: side * (cw + G) / 2, y: top - BH - G - r * (RH + G) - RH / 2, w: cw, h: RH };
    }

    const texCache = new Map();
    const cached = (id, make) => { if (!texCache.has(id)) texCache.set(id, make()); return texCache.get(id); };
    const sizePx = r => r.w > 3 ? [1040, Math.round(1040 * r.h / r.w)] : [520, Math.round(520 * r.h / r.w)];
    const backFor = (key, r) => {
      const [w, h] = sizePx(r), k = .5;
      return cached(`back-${key}-${w}x${h}`, () => paintBack(key, Math.round(w * k), Math.round(h * k)));
    };

    function makeCard(key, cell) {
      const r = cellRect(key, cell), type = LOOKS[key].cells[cell], theme = S.servers[key].theme;
      const [pw, ph] = sizePx(r);
      const tex = paintCard(type, key, pw, ph, .115 / r.w * pw);
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: theme === 'light' ? '#cfccd6' : '#4b4a5e', roughness: .38, metalness: .25, transparent: true });
      const body = new THREE.Mesh(slabGeometry(r.w, r.h, .115), bodyMat);
      body.castShadow = true;
      const faceU = {
        map: { value: tex }, uAccent: { value: new THREE.Color(S.servers[key].accent) }, uSize: { value: new THREE.Vector2(r.w, r.h) },
        uHover: { value: 0 }, uDim: { value: 0 }, uFlash: { value: 0 }, uOpacity: { value: 1 }, uLight: { value: theme === 'light' ? 1 : 0 }, ...faceShared,
      };
      const face = new THREE.Mesh(roundedPlane(r.w, r.h, .115), new THREE.ShaderMaterial({ uniforms: faceU, vertexShader: VERT, fragmentShader: FACE_FRAG, transparent: true }));
      face.position.z = .064;
      const back = new THREE.Mesh(roundedPlane(r.w, r.h, .115), new THREE.MeshBasicMaterial({ map: backFor(key, r), transparent: true, toneMapped: false }));
      back.position.z = -.064;
      const wide = r.w > 3;
      back.rotation[wide ? 'x' : 'y'] = Math.PI;
      group.add(body, face, back);
      group.visible = false;
      board.add(group);
      const card = { group, body, face, back, u: faceU, cell, r, wide, anim: null, lift: 0, flash: 0,
        phase: rnd(0, 6.28),
        from: { x: r.x * 1.7 + rnd(-1.6, 1.6), y: r.y * 1.25 + rnd(-.8, 1.8), z: rnd(4.5, 8), rx: rnd(-.9, .9), ry: rnd(-1.3, 1.3), rz: rnd(-.45, .45) },
        drift: { x: r.x * .75 + rnd(-.3, .3), y: r.y * .38 + rnd(-.2, .5), z: rnd(.5, 2.8), rx: rnd(-.45, .45), ry: rnd(-.7, .7), rz: rnd(-.22, .22) } };
      face.userData.card = card;
      return card;
    }

    let sets = {};
    function getSet(key) {
      if (!sets[key]) {
        seed = 1234 + key.length * 17;
        const list = ORDER.filter(c => LOOKS[key].cells[c]).map(c => makeCard(key, c));
        sets[key] = { list, by: Object.fromEntries(list.map(c => [c.cell, c])) };
      }
      return sets[key];
    }

    let shown = current, clock = 0, born = null, built = false, hovered = null, picked = null;

    function layoutBoard() {
      const pw = W + .3, ph = TOTAL + .3;
      panel.scale.set(pw, ph, 1); shadowPlate.scale.set(pw, ph, 1);
      panelU.uSize.value.set(pw, ph);
      makeSteps(); placeLantern();
    }

    function populate(intro) {
      const set = getSet(shown);
      set.list.forEach((c, i) => {
        c.group.visible = !intro;
        c.anim = intro ? { type: 'enter', t0: clock + .65 + i * .14, dur: 1.35 } : null;
      });
    }

    function rebuild() {
      Object.values(sets).forEach(s => s.list.forEach(c => {
        board.remove(c.group);
        [c.body, c.face, c.back].forEach(m => { m.geometry.dispose(); m.material.dispose(); });
      }));
      texCache.forEach(t => t.dispose()); texCache.clear();
      sets = {}; hovered = picked = null;
      setMetrics(); layoutBoard(); populate(false);
    }

    themePanel(shown, true);
    layoutBoard();

    Promise.race([S.fontsReady, new Promise(r => setTimeout(r, 1200))]).then(() => {
      shown = current;
      themePanel(shown, true);
      built = true;
      born = null;
      populate(!still);
      invalidate();
      /* paint the other two servers when idle so the first switch doesn't stutter */
      const idle = window.requestIdleCallback || (f => setTimeout(f, 400));
      setTimeout(() => Object.keys(LOOKS).forEach(k => idle(() => getSet(k))), 2600);
    });

    /* ---------- switching servers ---------- */
    function swap(key) {
      invalidate();
      const L = LOOKS[key];
      col.lampT.set(L.lamp); col.rimT.set(L.rim); col.flyT.set(L.fly);
      themePanel(key, still);
      if (still) { col.lamp.set(L.lamp); col.rim.set(L.rim); col.fly.set(L.fly); }
      if (!built) { shown = key; return; }
      const prev = getSet(shown), next = getSet(key);
      Object.values(sets).forEach(s => { if (s !== prev) s.list.forEach(c => { c.group.visible = false; c.anim = null; }); });
      hovered = picked = null;
      shown = key;
      if (still) {
        prev.list.forEach(c => c.group.visible = false);
        next.list.forEach(c => c.group.visible = true);
        return;
      }
      ORDER.forEach((cell, i) => {
        const a = prev.by[cell], b = next.by[cell], t0 = clock + i * .085;
        if (a) { a.anim = null; a.group.visible = true; }
        if (a && b) {
          a.back.material.map = backFor(key, a.r);
          b.back.material.map = backFor(key, b.r);
          a.anim = { type: 'out', t0, dur: .34, to: b.r };
          b.anim = { type: 'in', t0: t0 + .34, dur: .62 };
        } else if (a) {
          a.anim = { type: 'leave', t0, dur: .5 };
        } else if (b) {
          b.anim = { type: 'enter', t0: t0 + .3, dur: 1.05 };
        }
      });
    }

    /* ---------- pointer ---------- */
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let pointerIn = false;
    const setNdc = e => {
      const r = canvas.getBoundingClientRect();
      ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const overUi = e => !!e.target.closest('a, button, .h-dock');
    const pick = () => {
      if (!built) return null;
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(getSet(shown).list.filter(c => c.group.visible && !c.anim).map(c => c.face), false)[0];
      return hit ? hit.object.userData.card : null;
    };
    const refocus = () => { if (still && (picked || (pointerIn && S.fine ? pick() : null)) !== drawnFocus) invalidate(); };
    root.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; setNdc(e); pointerIn = !overUi(e); refocus(); });
    root.addEventListener('pointerleave', () => { pointerIn = false; refocus(); });
    root.addEventListener('click', e => {
      if (overUi(e)) return;
      setNdc(e);
      const c = pick();
      picked = c && c !== picked ? c : null;
      refocus();
    });

    /* ---------- camera framing ---------- */
    let dist = 14, canvasTop = 0, fade = 1, exit = 0;
    /* where each block lands on the way out: x as a share of the width, y in screen heights from the hero's lower edge.
       They settle on the step and along the seam, above the next chapter's pile of posts. */
    const FALL = {
      wide: { b: [.62, -.2], '1L': [.21, -.08], '1R': [.89, -.18], '2L': [.36, -.05], '2R': [.76, -.22], '3L': [.49, .005], '3R': [.95, .0] },
      phone: { b: [.5, -.27], '1L': [.22, -.21], '1R': [.79, -.23], '2L': [.2, .03], '2R': [.74, .05], '3L': [.5, -.19], '3R': [.5, .11] },
    };
    const fallRay = new THREE.Raycaster(), fallNdc = new THREE.Vector2(), fallHit = new THREE.Vector3();
    const fallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    function landing(cell, hero) {
      const [fx, fy] = FALL[isNarrow ? 'phone' : 'wide'][cell];
      const y = hero.height + fy * S.vh - canvasTop;
      fallNdc.set(fx * 2 - 1, 1 - y / api.height * 2);
      fallRay.setFromCamera(fallNdc, camera);
      fallPlane.constant = -(2.6 + ORDER.indexOf(cell) * .12);
      return fallRay.ray.intersectPlane(fallPlane, fallHit);
    }
    function frameCamera() {
      const Wp = api.width, Hp = api.height;
      if (!Wp || !Hp) return;
      invalidate();
      const cr = canvas.getBoundingClientRect(), fr = frameEl.getBoundingClientRect();
      const H0 = canvas.parentElement.clientHeight || Hp;
      canvasTop = cr.top - root.getBoundingClientRect().top;
      const bw = isNarrow ? 4.42 : 4.5, bh = TOTAL + (isNarrow ? .34 : .4);
      const ppu = Math.min(fr.width / bw, fr.height / bh);
      dist = H0 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * ppu);
      camera.aspect = Wp / H0;
      /* on narrower desktops the pot would peek out from behind the buttons */
      plant.visible = isNarrow || Wp >= 1180;
      const cx = fr.left - cr.left + fr.width / 2, cy = fr.top - cr.top + fr.height / 2;
      camera.setViewOffset(Wp, H0, Wp / 2 - cx, H0 / 2 - cy, Wp, Hp);
      const scale = renderer.getPixelRatio() * H0 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      dotUniforms.forEach(u => u.uScale.value = scale);
    }

    function resize() {
      if (narrow() !== isNarrow) { if (built) rebuild(); else { setMetrics(); layoutBoard(); } }
      frameCamera();
    }

    /* ---------- frame ---------- */
    const easeBack = (x, s = 1.15) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
    const easeOut = x => 1 - (1 - x) ** 3;
    const lampIntro = a => still ? 1 : a < .15 ? 0 : a < .25 ? .75 : a < .36 ? .12 : a < .47 ? 1 : a < .55 ? .45 : Math.min(1, .45 + (a - .55) * 2);
    let yaw = 0, pitch = 0;

    function frame(_, t, dt) {
      if (still && !dirty) return;
      clock = t;
      if (born === null) born = t;
      const age = t - born, time = still ? 3.2 : t;
      const fr = frameEl.getBoundingClientRect();
      const p = still ? 0 : S.clamp((72 - fr.top) / (fr.height * .92));
      /* the fall follows the seam: it starts as the hero's lower edge comes into view */
      const hero = root.getBoundingClientRect();
      const fall = still ? 0 : S.clamp((S.vh * (isNarrow ? .86 : 1) - hero.bottom) / (S.vh * .28));
      const seen = still ? 1 : S.smooth(hero.bottom, S.vh * .06, S.vh * .56);
      if (Math.abs(seen - fade) > .004) { fade = seen; canvas.style.opacity = seen.toFixed(3); }
      if (Math.abs(fall - exit) > .004) { exit = fall; root.style.setProperty('--exit', fall.toFixed(3)); }
      const k = still ? 1 : 1 - Math.exp(-3.2 * dt);

      /* colours follow the server */
      col.lamp.lerp(col.lampT, k); col.rim.lerp(col.rimT, k); col.fly.lerp(col.flyT, k);
      panelU.uFill.value.lerp(panelTo.fill, k); panelU.uEdge.value.lerp(panelTo.edge, k);
      panelU.uAlpha.value = S.lerp(panelU.uAlpha.value, panelTo.alpha, k);
      const level = lampIntro(age) * (still ? 1 : 1 + Math.sin(t * 9) * .012 + Math.sin(t * 2.3) * .025);
      faceShared.uLevel.value = level;
      spot.color.copy(col.lamp); wallLight.color.copy(col.lamp); stepLight.color.copy(col.lamp).lerp(warm, .7);
      rim.color.copy(col.rim);
      spot.intensity = 118 * level; wallLight.intensity = (isNarrow ? 9 : 17) * level; stepLight.intensity = 6.5 * level;
      hemi.intensity = .55 + .25 * level;
      glowMat.color.copy(col.lamp); glowMat.opacity = .85 * level;
      glassMat.color.copy(col.lamp); glassMat.opacity = .6 * level;
      bulbMat.color.copy(col.lamp).lerp(white, .75).multiplyScalar(.25 + .75 * level);
      coneMat.uniforms.uOpacity.value = .16 * level;
      dotUniforms.forEach(u => u.uTime.value = time);

      /* camera: parallax, slow sway, and a dolly back as you leave */
      const sway = still ? 0 : Math.sin(t * .23) * (S.fine ? .018 : .07);
      const yawT = (isNarrow ? -.085 : -.2) + (still ? 0 : S.pointer.nx * (S.fine ? .26 : 0)) + sway;
      const pitchT = (isNarrow ? .1 : .135) + (still || !S.fine ? 0 : S.pointer.ny * .11) + p * .1;
      yaw = still || age < .05 ? yawT : S.damp(yaw, yawT, 5, dt);
      pitch = still || age < .05 ? pitchT : S.damp(pitch, pitchT, 5, dt);
      const push = still ? 1 : 1 + (1 - easeOut(S.clamp(age / 2.6))) * .16;
      const d = dist * push * (1 + p * .3);
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
      camera.lookAt(0, 0, 0);
      faceShared.uSheen.value = still ? .42 : .6 + S.pointer.nx * 1.4 + Math.sin(t * .35) * .5;

      if (!built) return;
      camera.updateMatrixWorld();

      if (pointerIn && S.fine) {
        hovered = pick();
        root.style.cursor = hovered ? 'pointer' : '';
      } else { hovered = null; root.style.cursor = ''; }
      if (fall > .2) picked = null;
      const focus = drawnFocus = picked || hovered;

      panelU.uOpacity.value = (still ? 1 : easeOut(S.clamp((age - .35) / .7))) * (1 - S.smooth(fall, 0, .6));
      shadowPlate.visible = panelU.uOpacity.value > .5;
      const slotA = panelU.uSlotA.value;
      ORDER.forEach((cell, i) => slotA[i] = 0);

      for (const key in sets) for (const c of sets[key].list) {
        const a = c.anim, g = c.group;
        let x = c.r.x, y = c.r.y, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, op = 1, docked = 1;

        if (a) {
          const u = S.clamp((t - a.t0) / a.dur);
          if (a.type === 'enter') {
            const e = easeBack(u, .9), inv = 1 - e, f = c.from;
            x += (f.x - x) * inv; y += (f.y - y) * inv; z += f.z * inv;
            rx = f.rx * inv; ry = f.ry * inv; rz = f.rz * inv;
            op = S.clamp(u * 3.2); docked = S.clamp(u * 1.25);
            g.visible = u > 0;
            if (u >= 1) { c.anim = null; c.flash = 1; }
          } else if (a.type === 'out') {
            const e = u * u, m = S.smooth(u, 0, 1);
            x = S.lerp(c.r.x, a.to.x, m); y = S.lerp(c.r.y, a.to.y, m);
            sx = S.lerp(1, a.to.w / c.r.w, m); sy = S.lerp(1, a.to.h / c.r.h, m);
            if (c.wide) rx = -Math.PI * e; else ry = Math.PI * e;
            z = Math.sin(u * Math.PI / 2) * .7;
            if (u >= 1) { c.anim = null; g.visible = false; continue; }
          } else if (a.type === 'in') {
            if (u <= 0) { g.visible = false; continue; }
            g.visible = true;
            const turn = Math.PI + Math.PI * easeBack(u, c.wide ? .7 : 1.3);
            if (c.wide) rx = -turn; else ry = turn;
            z = (1 - easeOut(u)) * .7;
            if (u >= 1) { c.anim = null; c.flash = .8; }
          } else if (a.type === 'leave') {
            const e = u * u;
            x += c.drift.x * e * 1.4; y += c.drift.y * e; z += e * 3.5; ry = e * 2.2; rz = c.drift.rz * e * 2;
            op = 1 - S.smooth(u, .35, 1); docked = 1 - u;
            if (u >= 1) { c.anim = null; g.visible = false; continue; }
          }
        }
        if (!g.visible) continue;

        /* breathing once docked */
        if (!still && !c.anim) {
          y += Math.sin(t * .9 + c.phase) * .016;
          z += Math.sin(t * 1.15 + c.phase * 1.7) * .035;
          rx += Math.sin(t * .7 + c.phase) * .012;
          ry += Math.cos(t * .8 + c.phase * 1.3) * .016;
        }
        /* tumbling down across the seam on the way out */
        const q = S.smooth(fall, 0, 1);
        const to = q > 0 && key === shown ? landing(c.cell, hero) : null;
        if (to) {
          const dr = c.drift, small = c.wide ? .52 : isNarrow ? .7 : .74;
          /* drop first, then spread: the headline stays clear of passing blocks */
          x = S.lerp(x, to.x, q * q); y = S.lerp(y, to.y, q * (2 - q)); z = S.lerp(z, to.z, q);
          rx += dr.rx * q * .7; ry += dr.ry * q * .7; rz += dr.rz * q * 1.3;
          sx *= S.lerp(1, small, q); sy *= S.lerp(1, small, q);
        }
        /* lifting under the pointer */
        const isFocus = c === focus && !c.anim;
        c.lift = still ? (isFocus ? 1 : 0) : S.damp(c.lift, isFocus ? 1 : 0, 10, dt);
        const big = c === picked && c.r.w < 3;
        if (!still && c.lift > .001) {
          const l = c.lift;
          z += l * (big ? 1.35 : .5);
          const s = 1 + l * (big ? (isNarrow ? .42 : .24) : c.r.w > 3 ? .025 : .07);
          sx *= s; sy *= s;
          if (big) { x = S.lerp(x, x * .35, l); y = S.lerp(y, y * .8, l); }
          if (hovered === c && !big) {
            const n = ray.ray.direction;
            ry += (S.clamp((ndc.x * .5), -.5, .5) - n.x) * .06 * l;
            rx += -S.pointer.ny * .12 * l;
          }
        }
        c.flash = Math.max(0, c.flash - dt * 1.8);

        g.position.set(x, y, z);
        g.rotation.set(rx, ry, rz);
        g.scale.set(sx, sy, 1);
        c.u.uHover.value = c.lift;
        c.u.uDim.value = S.damp(c.u.uDim.value, focus && !isFocus ? (c === picked ? 0 : picked ? .8 : .35) : 0, 9, still ? 1 : dt);
        c.u.uFlash.value = c.flash;
        c.u.uOpacity.value = op;
        c.body.material.opacity = op;
        c.back.material.opacity = op;
        c.body.castShadow = op > .6;

        if (key === shown) {
          const i = ORDER.indexOf(c.cell);
          panelU.uSlots.value[i].set(c.r.x, c.r.y, c.r.w / 2 - .02, c.r.h / 2 - .02);
          slotA[i] = Math.max((1 - docked) * .75 * S.smooth(age, .35, .8), S.smooth(fall, .04, .3) * .5);
        }
      }
    }

    return { frame, resize, swap };
  }

  S.stage(canvas, {
    fov: 30,
    maxDpr: S.mobile ? 1.5 : 1.75,
    init(api) { scene3d = build(api); },
    frame(api, t, dt) { scene3d?.frame(api, t, dt); },
    resize() { scene3d?.resize(); },
  });
}
