// S07 · 2D-Fallback ohne WebGL: derselbe Saal als Grundriss mit Lichtspuren.
import { HALL, DOOR, EXIT, ST, VITRINES, posOf, standRadius } from './s07-sim.js';

const ACC = '255,225,90';
const WARM = '255,231,163';
const PL = '232,224,208';

export function create2DView(ctx, stage, heat) {
  const canvas = document.createElement('canvas');
  canvas.className = 's07__plan';
  canvas.setAttribute('aria-hidden', 'true');
  stage.appendChild(canvas);
  const g = canvas.getContext('2d');
  const reduced = ctx.reducedMotion;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let S = 40;
  let CX = 0;
  let CY = 0;
  let sc = null;
  let state = 'idle';
  let isA = false;
  let frameFn = null;
  let raf = 0;
  let last = 0;
  let aGlow = 0;
  let crateOpen = 0;
  let lastSim = null;

  function layout() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const land = !window.matchMedia('(max-aspect-ratio: 1/1)').matches;
    const box = land ? [W * 0.36, H * 0.1, W * 0.96, H * 0.9] : [W * 0.04, H * 0.08, W * 0.96, H * 0.96];
    const bw = box[2] - box[0];
    const bh = box[3] - box[1];
    S = Math.min(bw / (HALL.w + 0.8), bh / (HALL.d + 0.8));
    CX = (box[0] + box[2]) / 2;
    CY = (box[1] + box[3]) / 2;
  }
  const ro = new ResizeObserver(() => {
    layout();
    draw(0, performance.now() / 1000, lastSim);
  });
  ro.observe(stage);
  layout();

  const X = (x) => CX + x * S;
  const Y = (z) => CY + z * S;

  function glowAt(x, z, r, rgb, a) {
    const gr = g.createRadialGradient(X(x), Y(z), 0, X(x), Y(z), r * S);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(X(x), Y(z), r * S, 0, Math.PI * 2);
    g.fill();
  }
  function rrect(x, y, w, h, r) {
    g.beginPath();
    g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h);
  }

  function draw(dt, t, sim) {
    if (!sc) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const hw = HALL.w / 2;
    const hd = HALL.d / 2;
    // Boden
    const fl = g.createLinearGradient(0, Y(-hd), 0, Y(hd));
    fl.addColorStop(0, '#111a2e');
    fl.addColorStop(1, '#0b1120');
    g.fillStyle = fl;
    g.fillRect(X(-hw), Y(-hd), HALL.w * S, HALL.d * S);
    g.strokeStyle = 'rgba(244,239,230,0.035)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = -hw + 1; x < hw; x++) {
      g.moveTo(X(x), Y(-hd));
      g.lineTo(X(x), Y(hd));
    }
    for (let z = -hd + 1; z < hd; z++) {
      g.moveTo(X(-hw), Y(z));
      g.lineTo(X(hw), Y(z));
    }
    g.stroke();
    glowAt(DOOR.x + 0.4, DOOR.z, 1.6, WARM, 0.22);
    glowAt(EXIT.x - 0.4, EXIT.z, 1.6, WARM, 0.22);
    // Vitrinen-Licht
    for (const k of VITRINES) glowAt(ST[k].x, ST[k].z, ST[k].big ? 2.2 : 1.5, WARM, 0.07);
    // Lichtspuren
    g.globalCompositeOperation = 'lighter';
    if (heat.dirty) heat.compose();
    g.drawImage(heat.out, X(-hw), Y(-hd), HALL.w * S, HALL.d * S);
    g.globalCompositeOperation = 'source-over';

    // Wände
    g.strokeStyle = `rgba(${PL},0.85)`;
    g.lineWidth = Math.max(3, S * 0.18);
    g.lineCap = 'square';
    g.beginPath();
    g.moveTo(X(-hw), Y(DOOR.z - 0.78));
    g.lineTo(X(-hw), Y(-hd));
    g.lineTo(X(hw), Y(-hd));
    g.lineTo(X(hw), Y(EXIT.z - 0.78));
    g.moveTo(X(-hw), Y(DOOR.z + 0.78));
    g.lineTo(X(-hw), Y(hd));
    g.moveTo(X(hw), Y(EXIT.z + 0.78));
    g.lineTo(X(hw), Y(hd));
    g.stroke();
    g.setLineDash([4, 6]);
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(139,147,167,0.5)';
    g.beginPath();
    g.moveTo(X(-hw), Y(hd));
    g.lineTo(X(hw), Y(hd));
    g.stroke();
    g.setLineDash([]);

    // Vitrinen
    for (const k of VITRINES) {
      const s = ST[k];
      g.fillStyle = '#1a2238';
      rrect(X(s.x - s.w / 2), Y(s.z - s.d / 2), s.w * S, s.d * S, 3);
      g.fill();
      g.strokeStyle = 'rgba(207,227,255,0.6)';
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = `rgba(${PL},0.9)`;
      g.beginPath();
      g.arc(X(s.x), Y(s.z), S * (s.big ? 0.2 : 0.14), 0, Math.PI * 2);
      g.fill();
      if (sc.cards) {
        const lv = sim ? sim.cards[k] : 0;
        const cx = s.x + s.w / 2 + 0.2;
        const cz = s.z + s.d / 2 + 0.15;
        if (lv > 0.05) glowAt(cx, cz, 0.7, ACC, 0.55 * lv);
        g.fillStyle = lv > 0.05 ? `rgba(${ACC},${0.35 + 0.65 * lv})` : `rgba(${PL},0.55)`;
        g.fillRect(X(cx) - S * 0.23, Y(cz) - S * 0.12, S * 0.46, S * 0.24);
      }
    }
    // Bank
    {
      const s = ST.bench;
      g.fillStyle = `rgba(${PL},0.5)`;
      rrect(X(s.x - s.w / 2), Y(s.z - s.d / 2), s.w * S, s.d * S, 3);
      g.fill();
    }
    // Absperrband
    if (sc.band && sim) {
      const s = ST.v0;
      const lv = sim.preLevel;
      g.strokeStyle = `rgba(${PL},${0.8 * lv})`;
      g.setLineDash([6, 4]);
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(X(s.x), Y(s.z), (s.w / 2 + 0.95) * S, (s.d / 2 + 0.95) * S, 0, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
    // Rätselkiste
    if (sc.crate) {
      const s = ST.crate;
      crateOpen += ((sim?.flags.crack ? 1 : 0) - crateOpen) * (reduced ? 1 : Math.min(1, dt * 4));
      if (crateOpen > 0.05) glowAt(s.x, s.z, 1.3, ACC, 0.6 * crateOpen);
      g.fillStyle = '#1c2542';
      g.fillRect(X(s.x - s.w / 2), Y(s.z - s.d / 2), s.w * S, s.d * S);
      g.fillStyle = `rgba(${PL},0.8)`;
      for (const sx of [-0.28, 0.28]) g.fillRect(X(s.x + sx) - S * 0.035, Y(s.z - s.d / 2), S * 0.07, s.d * S);
      if (crateOpen > 0.3) {
        g.fillStyle = `rgba(${ACC},${crateOpen})`;
        g.fillRect(X(s.x - s.w / 2) + 3, Y(s.z - s.d / 2) + 3, s.w * S - 6, s.d * S - 6);
        if (sc.question) {
          g.fillStyle = '#1a1405';
          g.font = `italic ${Math.round(S * 0.62)}px 'Instrument Serif', Georgia, serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('?', X(s.x), Y(s.z) + 1);
        }
      }
      if (sc.lock && crateOpen < 0.5) {
        g.strokeStyle = '#c9ced8';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(X(s.x), Y(s.z + s.d / 2), S * 0.12, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // Lichtpunkte der Aufsicht
    if (sc.dots && sim) {
      sc.dots.forEach((k, i) => {
        const lv = sim.dotLevel(i);
        if (lv <= 0) return;
        const s = ST[k];
        const [, rz] = standRadius(k);
        glowAt(s.x, s.z + rz, 0.6 * lv, ACC, 0.9);
      });
    }

    // Aufsicht (von oben: Schultern, Kopf, Dutt)
    let ag = sim ? sim.aufsicht : 0;
    if (state === 'done' && isA) ag = 1;
    if (state === 'fail' && sc.proto === 'lampe') ag = Math.max(ag, 0.35);
    if (state === 'idle' || !sim) ag = 0;
    aGlow += (ag - aGlow) * (reduced ? 1 : Math.min(1, dt * 3));
    {
      const s = ST.aufsicht;
      if (aGlow > 0.02) glowAt(s.x, s.z, 1.8, ACC, 0.55 * aGlow);
      g.fillStyle = '#1a2238';
      g.fillRect(X(s.x - 0.48), Y(s.z - 0.48), S * 0.96, S * 0.96);
      const ang = Math.atan2(1.2 - s.z, -1 - s.x);
      g.save();
      g.translate(X(s.x), Y(s.z));
      g.rotate(ang);
      const lum = 0.55 + 0.45 * aGlow;
      g.fillStyle = `rgba(${PL},${lum})`;
      g.beginPath();
      g.ellipse(0, 0, S * 0.2, S * 0.42, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(S * 0.05, 0, S * 0.19, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = `rgba(${PL},${lum * 0.85})`;
      g.beginPath();
      g.arc(-S * 0.17, 0, S * 0.09, 0, Math.PI * 2);
      g.fill();
      g.restore();
      if (aGlow > 0.4) {
        g.strokeStyle = `rgba(${ACC},${(aGlow - 0.4) * 1.4})`;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(X(s.x), Y(s.z), S * 1.15, 0, Math.PI * 2);
        g.stroke();
      }
    }

    // Fehlschlag-Ring
    if ((state === 'fail' || state === 'done') && sc.hot) {
      const p = posOf(sc.hot.at);
      const pulse = reduced ? 1 : 1 + Math.sin(t * 2.4) * 0.04;
      g.strokeStyle = `rgba(${ACC},0.95)`;
      g.lineWidth = 2;
      g.setLineDash([8, 6]);
      g.beginPath();
      g.arc(X(p.x), Y(p.z), sc.hot.r * S * pulse, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }

    // Klasse
    if (sim && state !== 'idle') {
      for (const a of sim.agents) {
        if (!a.a) continue;
        if (sc.torches && a.lead && (a.state === 'walk' || a.state === 'dwell')) {
          const ang = Math.atan2(a.hz, a.hx);
          const gr = g.createRadialGradient(X(a.x), Y(a.z), 0, X(a.x), Y(a.z), S * 1.6);
          gr.addColorStop(0, `rgba(${WARM},${0.35 * a.a})`);
          gr.addColorStop(1, `rgba(${WARM},0)`);
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(X(a.x), Y(a.z));
          g.arc(X(a.x), Y(a.z), S * 1.6, ang - 0.32, ang + 0.32);
          g.closePath();
          g.fill();
        }
        glowAt(a.x, a.z, 0.5, WARM, 0.55 * a.a);
        g.fillStyle = `rgba(255,246,220,${a.a})`;
        g.beginPath();
        g.arc(X(a.x), Y(a.z), Math.max(2.5, S * 0.13), 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    frameFn?.(dt, now / 1000);
  }

  return {
    onFrame(fn) {
      frameFn = fn;
    },
    frame(dt, t, sim) {
      lastSim = sim;
      draw(dt, t, sim);
    },
    setScenario(s, st, a) {
      if (st === 'idle') {
        crateOpen = 0;
        lastSim = null;
      }
      sc = s;
      state = st;
      isA = a;
      if (!raf) draw(0, performance.now() / 1000, lastSim);
    },
    project(at, y) {
      const p = posOf(at);
      return { x: X(p.x), y: Y(p.z) - Math.max(14, (y || 2) * S * 0.32), vis: true };
    },
    enter() {
      layout();
      last = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    leave() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
