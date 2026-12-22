import { h, text, style, flag, show, pct, clock } from './dom.js';

const CSS = `
.hb-mission { position: absolute; left: var(--edge); top: 13.4em; width: 21em; }
.hb-task { position: relative; isolation: isolate; }
.hb-task::before { content: ""; position: absolute; inset: -1.2em -3em -1.4em -2em; z-index: -1; background: radial-gradient(ellipse 74% 72% at 34% 46%, rgba(4,6,9,.62), rgba(4,6,9,.46) 55%, transparent); }
.hb-task h2 { margin-bottom: .3em; }
.hb-task h2 > span { margin-left: auto; }
.hb-task li { position: relative; display: flex; align-items: baseline; gap: .65em; padding: .1em 0 .16em; line-height: 1.35; }
.hb-task li > i { flex: 0 0 .62em; height: .62em; border: 1px solid rgba(236,231,220,.85); position: relative; top: .02em; }
.hb-task li b { margin-left: auto; white-space: nowrap; }
.hb-task li.is-extra { color: var(--soft); } .hb-task li.is-extra > i { border-color: rgba(236,231,220,.5); }
.hb-task li.is-done > i { background: var(--ink); } .hb-task li.is-done { color: var(--soft); }
.hb-task li.is-failed { color: var(--red); } .hb-task li.is-failed > i { border-color: var(--red); background: linear-gradient(45deg, transparent 42%, var(--red) 42% 58%, transparent 58%); }
.hb-task-bar { position: absolute; left: 1.27em; right: 0; bottom: 0; height: 2px; background: rgba(236,231,220,.24); }
.hb-task-bar i { position: absolute; inset: 0; background: var(--ink); transform-origin: 0 50%; }
.hb-task li.has-bar { padding-bottom: .3em; margin-bottom: .12em; }
.hb-task li.is-warn > b { color: var(--amber); } .hb-task li.is-warn { color: inherit; } .hb-task li.is-warn .hb-task-bar i { background: var(--amber); }
.hb-task li.is-red > b { color: var(--red); } .hb-task li.is-red .hb-task-bar i { background: var(--red); }
.hb-task-time { display: flex; justify-content: space-between; padding: .1em 0 .1em 1.27em; line-height: 1.4; }
.hb-task-alert { display: flex; justify-content: space-between; gap: 1em; margin: .35em -.55em 0; padding: .12em .55em; background: rgba(4,6,9,.5); color: var(--red); }
.hb-task-alert.is-own { color: var(--ink); }
.hb-task-soon { display: none; }
.hb-radio { margin: .5em -.55em 0; padding: .3em .55em .4em; background: rgba(4,6,9,.6); line-height: 1.38; text-wrap: pretty; }
.hb-radio strong { display: block; color: var(--amber); }
@media (max-width: 1100px), (max-height: 640px) { .hb-mission { width: 19em; } }
@media (max-width: 900px), (max-height: 470px) {
  .hb-mission { position: static; }
  .hb-task { position: absolute; left: var(--edge); top: 11.7em; width: 17em; } .hb-task li.is-extra { display: none; } .hb-task li { padding: 0 0 .08em; } .hb-task li.has-bar { padding-bottom: .16em; } .hb-task-time { padding-block: 0; }
  .hb-task-time.is-next, .has-next .hb-task h2 span:not(.hb-task-soon) { display: none; } .has-next .hb-task-soon { display: inline; }
  /* the right side belongs to the boarding panel: the radio speaks from under the compass, a jump is announced in the heading */
  .hb-talk { position: absolute; left: 50%; transform: translateX(-50%); top: 6.4em; width: max-content; max-width: 34em; text-align: center; } .hb-talk .hb-task-alert { display: none; }
  .hb-radio { margin: 0; padding: .1em .55em .15em; line-height: 1.3; text-wrap: balance; } .hb-radio strong { display: inline; } .hb-radio strong::after { content: ': '; }
  .hb-task .hb-task-soon { font-size: .88em; white-space: nowrap; } .hb-task-soon.is-alert { color: var(--red); } .hb-task-soon.is-own { color: var(--ink); }
}
`;

/** Compact block with objectives, timers and the radio. Runs at 5 Hz. */
export class MissionHud {
  constructor(ui) {
    this.ui = ui; ui.addStyle('missions', CSS); this.m = null; this.t = 0; this.rows = []; this.said = null;
    this.title = h('strong'); this.wave = h('span'); this.list = h('ul'); this.time = this.line(); this.next = this.line(); this.next.node.classList.add('is-next'); this.soon = h('span', { class: 'hb-task-soon' });
    this.alertText = h('span'); this.alertTime = h('b'); this.alert = h('p', { class: 'hb-task-alert', role: 'status' }, this.alertText, this.alertTime);
    this.who = h('strong'); this.what = h('span'); this.radio = h('p', { class: 'hb-radio', 'aria-live': 'polite' }, this.who, this.what);
    // two blocks: on small screens the radio moves to the other side
    const task = h('div', { class: 'hb-task' }, h('h2', null, this.title, this.wave, this.soon), this.list, this.time.node, this.next.node), comms = h('div', { class: 'hb-talk' }, this.alert, this.radio);
    this.node = h('section', { class: 'hb-mission', 'aria-label': 'Auftrag' }, task, comms); show(this.node, false); ui.layer.append(this.node); ui.panels.push(task, comms);
  }
  line() { const label = h('span'), value = h('b'), node = h('p', { class: 'hb-task-time' }, label, value); return { node, set(l, v) { show(node, v !== null); if (v !== null) { text(label, l); text(value, v); } } }; }

  reset(m, record = null) {
    this.m = m; this.record = record; this.t = 0; this.said = null; show(this.node, !!m); this.ui.dirty = true; if (!m) return; text(this.title, m.title); show(this.radio, false); show(this.alert, false);
    this.rows = m.objectives.map((o) => {
      const value = h('b'), fill = h('i'), bar = h('span', { class: 'hb-task-bar' }, fill), node = h('li', null, h('i'), h('span', null, o.text), value, bar); show(bar, false); flag(node, 'is-extra', !!o.optional); return { node, value, fill, bar, state: '' };
    }); this.list.replaceChildren(...this.rows.map((r) => r.node));
  }

  update(m, dt) {
    if ((this.t -= dt) > 0) return; this.t = .2; const D = m.def, over = !!m.result; let shape = 0, used = null;
    m.objectives.forEach((o, i) => {
      const r = this.rows[i]; if (r.state !== o.state) { r.state = o.state; show(r.node, o.state !== 'hidden'); flag(r.node, 'is-done', o.state === 'done'); flag(r.node, 'is-failed', o.state === 'failed'); }
      if (o.state === 'hidden') return; shape++; const live = o.state === 'new', group = m.all(o.kill || o.keep), one = live && group.length === 1 && group[0].fixed ? group[0] : null; let v = '', q = null, good = false;
      if (o.timer) { const t = m.timers.get(o.timer); used = t; if (live && t) v = clock(t.left + .9); }
      else if (one) { q = one.dead ? 0 : one.health(); v = pct(q); good = !!o.keep; }
      else if (o.value !== null && (o.max > 1 || (o.waves && !o.max))) v = o.max ? `${o.value}/${o.max}` : String(o.value);
      if (o.through && live) q = D.progress?.(m) ?? null;
      text(r.value, v); show(r.bar, q !== null); flag(r.node, 'has-bar', q !== null); if (q !== null) style(r.fill, 'transform', `scaleX(${q.toFixed(3)})`);
      flag(r.node, 'is-red', good && q < .35); flag(r.node, 'is-warn', good && q >= .35 && q < .65);
    });
    const w = D.waves, W = m.waveN ? `Welle ${m.waveN}` : ''; text(this.wave, D.endless ? [W, this.record ? `Bestwert ${this.record.n}` : ''].filter(Boolean).join(', ') : w && !w.due && W ? `${W} von ${w.count}` : '');
    let t = null; for (const x of m.timers.values()) if (!x.done && x.label && x !== used && (!t || x.left < t.left)) t = x;
    this.time.set(t?.label, t && !over ? clock(t.left + .9) : null); this.next.set('Nächste Welle in', !over && m.nextIn > 0 && m.nextIn < 100 ? clock(m.nextIn + .9) : null);
    const al = m.alerts[0], wait = !over && m.nextIn > 0 && m.nextIn < 100; flag(this.node, 'has-next', !!al || wait); flag(this.soon, 'is-alert', !!al); flag(this.soon, 'is-own', !!al && !al.side);
    text(this.soon, al ? `Sprung ${al.deg}°, ${Math.max(0, Math.ceil(al.at - m.time))}\u00a0s` : wait ? `Welle ${m.waveN + 1} in ${clock(m.nextIn + .9)}` : ''); show(this.alert, !!al); if (al) { text(this.alertText, al.text); text(this.alertTime, al.at > m.time ? `${Math.ceil(al.at - m.time)}\u00a0s` : 'jetzt'); flag(this.alert, 'is-own', !al.side); }
    const say = m.radio[0]; show(this.radio, !!say); if (say) { text(this.who, say.who); text(this.what, say.text); if (say !== this.said) { this.said = say; this.ui.dirty = true; } }
    shape += (al ? 20 : 0) + (say ? 40 : 0) + (t ? 80 : 0) + (m.nextIn > 0 ? 160 : 0); if (shape !== this.shape) { this.shape = shape; this.ui.dirty = true; }
  }
}
