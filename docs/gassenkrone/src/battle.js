'use strict';
let live3d = false;
function startBattle(id) {
  b = battleState(id);
  field.hidden = false;
  $('#game').inert = true;
  field.innerHTML = `<div class="war-top"><div><div class="kicker">Schlacht um</div><h2>${places[id].name}</h2></div>
 <div class="war-clock"><span id="ageName"></span><b id="time"></b></div>
 <div class="battle-tools">${btn('battle:speed', '1×', 'speed')}${cmd('battle:pause', icon('pause', 18), 'tool', 'Pausieren')}${cmd('battle:leave', icon('log-out', 18), 'tool', 'Schlacht verlassen')}</div></div>
 <div class="battle-view"><div class="battle-image"><canvas width="2240" height="934" aria-label="Dein Heer links gegen die feindliche Burg rechts"></canvas></div>
 <div class="forts">${b.gates.map((g, i) => `<div><strong>${esc(i ? places[id].foe : s.town)}<small>${eras[i ? b.foeAge : b.age].name}</small></strong>${meter(g.hp, g.max, i ? 'red' : 'blue', ' ')}</div>`).join('')}</div>
 <div id="ready">Schicke deine erste Einheit ins Feld.</div></div>
 <div class="war-bottom"><div class="morale"><span>${icon('zap', 17)} Mut</span>${meter(68, 100, 'blue', ' ')}<small>+6 / s</small></div>
 <div class="orders">${soldiers.map((m, i) => cmd('battle:' + i, unitFace(i) + `<span><strong>${m.short} <em></em></strong><small>${icon('zap', 14)} ${m.cost} Mut</small></span><kbd>${i + 1}</kbd>`, 'order')).join('')}
 ${cmd('battle:cast', pic('gem') + '<span><strong>Runensturm</strong><small></small></span><kbd>R</kbd>', 'order spell', 'Schadet allen Gegnern im Feld')}
 ${cmd('battle:rush', pic('flag') + '<span><strong>Ansturm</strong><small></small></span><kbd>E</kbd>', 'order epoch', '8 Sekunden lang 40 % höheres Tempo und 35 % mehr Schaden')}</div></div>
 <div id="paused" hidden></div>`;
  ctx = field.querySelector('canvas').getContext('2d');
  ctx.scale(2, 2);
  live3d = Miniatures.assemble($('.battle-image'), b);
  if (!live3d) for (const era of new Set([b.age, b.foeAge])) prepareSheet(era);
  paint();
  elapsedFrame = performance.now();
  acc = 0;
  updateBattleHud();
  chime('start');
  raf = requestAnimationFrame(frame);
}
function displayMeter(node, n, max) {
  const v = Math.max(0, Math.floor(n));
  if (node.dataset.v === String(v)) return;
  node.dataset.v = v;
  node.querySelector('i').style.width = (100 * v) / max + '%';
  node.querySelector('b').textContent = v + ' / ' + max;
}
function updateBattleHud() {
  const addText = (el, v) => {
    if (el.textContent !== v) el.textContent = v;
  };
  $$('.forts .meter').forEach((el, i) => displayMeter(el, b.gates[i].hp, b.gates[i].max));
  displayMeter($('.morale .meter'), b.mut, 100);
  addText($('.morale small'), '+' + Math.floor(moraleRate()) + ' / s');
  addText($('#ageName'), 'Verbleibend');
  const seconds = Math.max(0, Math.ceil(150 - b.time));
  addText($('#time'), Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
  $('#time').classList.toggle('urgent', seconds <= 20);
  $('#ready').hidden = b.started;
  $$('.order').forEach((el, i) => {
    const sub = el.querySelector('small');
    if (i < 3) {
      el.disabled = !canDeploy(i);
      addText(el.querySelector('em'), '× ' + available(i));
      if (!s.army[i]) addText(sub, 'Ausbilden');
    } else if (i === 3) {
      el.disabled = !canCast();
      addText(sub, b.cast > 0 ? Math.ceil(b.cast) + ' s' : el.disabled ? 'Kein Ziel' : 'Bereit');
    } else {
      el.disabled = !canRush();
      addText(
        sub,
        b.rush > 0 ? Math.ceil(b.rush) + ' s' : Math.floor(b.renown) + ' / ' + rushNeed() + ' Ruhm',
      );
    }
  });
}
function pauseBattle() {
  if (!b || b.done || b.paused) return;
  battleAction('pause');
}
function battleAction(k) {
  if (!b || b.done) return;
  if (k === 'retreat') {
    endBattle(true);
    return;
  }
  if (k === 'pause' || k === 'leave') {
    b.paused = k === 'leave' || !b.paused;
    const pause = $('#paused');
    pause.hidden = !b.paused;
    if (b.paused)
      pause.innerHTML = `<div class="panel"><div class="centerpiece">${pic('swords')}<h2>${k === 'leave' ? 'Schlacht verlassen?' : 'Pause'}</h2><p>Deine Truppen bleiben dir beim Rückzug erhalten.</p>${line(btn('battle:retreat', 'Rückzug') + primary('battle:pause', 'Weiterspielen'))}</div></div>`;
  } else if (!b.paused) {
    if (k === 'speed') {
      b.speed = 3 - b.speed;
      $('.speed').textContent = b.speed + '×';
    } else if (k === 'cast') cast();
    else if (k === 'rush') rush();
    else if (validInt(+k, 0, 2) && deploy(+k)) chime();
  }
  updateBattleHud();
}
function endBattle(retreat = false) {
  cancelAnimationFrame(raf);
  const { id, gates } = b;
  Miniatures.stopBattle();
  b = null;
  ctx = null;
  field.hidden = true;
  field.innerHTML = '';
  $('#game').inert = false;
  advance();
  if (!retreat && gates[1].hp <= 0 && gates[0].hp > 0) {
    const own = s.owned.includes(id),
      reward = spoils(id);
    if (!own) s.owned.push(id);
    gain(reward);
    chime('reward');
    const msg = own
      ? 'Übungsschlacht in ' + places[id].name + ' gewonnen.'
      : places[id].name + ' gehört jetzt zu deiner Siedlung.';
    addLog(msg);
    showResult(
      !own && s.owned.length === 7 ? 'Die Gassenkrone gehört dir!' : 'Sieg in ' + places[id].name,
      msg,
      reward,
      'open:world',
      'Zur Weltkarte',
    );
  } else if (!retreat) {
    addLog('Schlacht um ' + places[id].name + ' verloren.');
    chime('error');
    showResult(
      gates[0].hp <= 0 ? 'Dein Tor ist gefallen' : 'Die Zeit ist um',
      'Dein Heer ist zurück. ' + difficulty(id).hint,
      {},
      'place:' + id,
      'Neuer Versuch',
      false,
    );
  }
  refresh();
}
function frame(t) {
  if (!b) return;
  acc += Math.max(0, Math.min(0.25, (t - elapsedFrame) / 1000)) * b.speed;
  elapsedFrame = t;
  while (acc >= 1 / 60) {
    simulate(1 / 60);
    acc -= 1 / 60;
  }
  if (b.done) {
    endBattle();
    return;
  }
  if (!b.paused && b.started) {
    paint();
    updateBattleHud();
  }
  raf = requestAnimationFrame(frame);
}

// Effekte und Lebenspunkte liegen über dem 3D-Schlachtfeld.
function polygon(points, fill, edge = '#261b17', lw = 1.35) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  points.slice(1).forEach((p) => ctx.lineTo(...p));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}
function lineTo(x, y, X, Y, color, w) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(X, Y);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.stroke();
}
function oval(x, y, rx, ry, c, edge) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = c;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

const sheets = [];
function prepareSheet(era) {
  if (sheets[era]) return;
  const image = (sheets[era] = new Image());
  image.onload = () => {
    if (b && !live3d) paint();
  };
  image.src = window.packed?.['sheet' + era] || 'art/sheet' + era + '.webp';
}
function sprite(era, col, row, team, x, y, size, ratio) {
  const img = sheets[era];
  if (!img?.naturalWidth) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(team ? -1 : 1, ratio);
  oval(0, 0, size * 0.22, size * 0.045, '#301d1659');
  ctx.drawImage(img, col * 176, row * 176, 176, 176, -size / 2, -0.91 * size, size, size);
  ctx.restore();
}
function drawUnit(u, ratio) {
  if (!live3d) {
    const col =
      u.swing > 0
        ? 5 + Math.min(2, Math.floor((0.41 - u.swing) * 7.31))
        : u.moving
          ? Math.floor((u.step * 0.8) / (Math.PI * 0.4)) % 5
          : 0;
    sprite(u.era, col, u.team * 3 + u.type, u.team, u.x, u.y, u.type === 2 ? 100 : 90, ratio);
  }
  const y = u.y - (u.type === 2 ? 87 : 78) * ratio;
  const w = 34;
  ctx.fillStyle = '#211816de';
  ctx.fillRect(u.x - w / 2 - 1, y - 1, w + 2, 5);
  ctx.fillStyle = u.team ? '#ff785f' : b.rush ? '#ffdc6b' : '#6fdbff';
  ctx.fillRect(u.x - w / 2, y, w * Math.max(0, u.hp / u.max), 3);
}
window.addEventListener('resize', () => {
  if (b)
    requestAnimationFrame(() => {
      if (b) paint();
    });
});
function paint() {
  ctx.clearRect(0, 0, BW, BH);
  const ratio = ((ctx.canvas.clientWidth / Math.max(ctx.canvas.clientHeight, 1)) * BH) / BW;
  if (live3d) Miniatures.draw();
  else b.gates.forEach((g, i) => sprite(i ? b.foeAge : b.age, i, 6, i, i ? 1092 : 28, 383, 214, ratio));
  for (const gate of b.gates) {
    if (gate.flash <= 0) continue;
    const g = ctx.createRadialGradient(gate.x, 330, 5, gate.x, 330, 100);
    g.addColorStop(0, '#ffb94697');
    g.addColorStop(1, '#ff870000');
    ctx.fillStyle = g;
    ctx.fillRect(gate.x - 100, 230, 200, 200);
  }
  [...b.units].sort((a, c) => a.y - c.y).forEach((u) => drawUnit(u, ratio));
  for (const m of b.missiles) {
    const t = 1 - m.left / m.d,
      dx = m.target.x - m.x,
      dy = m.target.y - 35 - m.y;
    ctx.save();
    ctx.translate(m.x + t * dx, m.y + t * dy - 120 * t * (1 - t));
    ctx.rotate(Math.atan2(dy - 120 * (1 - 2 * t), dx));
    if ((m.target.team ? b.age : b.foeAge) === 0) oval(0, 0, 4.7, 3.8, '#d7c6a9', '#432e24');
    else {
      lineTo(-11, 0, 4, 0, '#49321c', 2.4);
      lineTo(-10, -0.5, 4, -0.5, '#ffdf84', 1.1);
      polygon(
        [
          [7, 0],
          [1, -2],
          [1, 2],
        ],
        '#e4edf0',
        '#463929',
        1,
      );
    }
    ctx.restore();
  }
  for (const f of b.fx) {
    const t = f.life - f.left;
    ctx.globalAlpha = Math.min(1, f.left * 3);
    if (f.bolt) {
      ctx.save();
      ctx.shadowColor = '#ad65ff';
      ctx.shadowBlur = 23;
      let x = f.x,
        y = f.y - 21;
      for (let i = 1; i <= 9; i++) {
        const dx = f.x + Math.sin(i * 8 + f.x) * 17 + i * 6,
          dy = y - 42;
        lineTo(x, y, dx, dy, '#a049f7', 8);
        lineTo(x, y, dx, dy, '#fff1ff', 2.5);
        x = dx;
        y = dy;
      }
      ctx.restore();
    } else if (f.text) {
      ctx.font = f.life > 1 ? '700 32px Cinzel' : '700 17px Source';
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.strokeStyle = '#170f12';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y - 49 * t);
      ctx.fillText(f.text, f.x, f.y - 49 * t);
    } else oval(f.x + f.dx * t, f.y + f.dy * t + 205 * t * t, 2, 2, f.color);
  }
  ctx.globalAlpha = 1;
}
