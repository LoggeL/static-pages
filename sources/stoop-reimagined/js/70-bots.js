import { S } from './core.js';

const root = document.getElementById('bots');
if (root) init();

function init() {
  const $ = (s, el = root) => el.querySelector(s);
  const $$ = (s, el = root) => [...el.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  /* ================= examples (only "official" is from stoop.gg) ================= */
  const d = p => ({ $data: p });
  const PRESETS = {
    official: {
      title: 'Minecraft server',
      tree: {
        type: 'section',
        children: [
          { type: 'stat', label: 'players online', value: d('/players'), indicator: 'success' },
          { type: 'progress', value: d('/online'), max: 100 },
          { type: 'text', variant: 'caption', muted: true, content: d('/meta') },
        ],
        accessory: { type: 'button', label: 'Copy address', style: 'secondary', action: { type: 'copy', text: d('/address') } },
      },
      data: { players: '42 / 100', online: 42, meta: 'Version 1.21, Survival', address: 'play.pixelraiders.gg' },
    },
    stats: {
      title: 'Tonight',
      tree: {
        type: 'section',
        children: [
          { type: 'stat', label: 'online', value: d('/online'), indicator: 'success' },
          { type: 'stat', label: 'in voice', value: d('/voice') },
          { type: 'stat', label: 'squads', value: d('/squads'), indicator: 'warning' },
          { type: 'text', content: d('/note'), variant: 'caption', muted: true },
        ],
      },
      data: { online: 128, voice: 38, squads: 6, note: 'Friday game night' },
    },
    list: {
      title: 'Top this week',
      tree: { type: 'section', children: [{ type: 'list', items: d('/top') }] },
      data: {
        top: [
          { label: 'Kaia', value: '18.2k XP' },
          { label: 'bramble', value: '15.9k XP' },
          { label: 'Otto', value: '12.4k XP' },
          { label: 'nyx', value: '11.0k XP' },
        ],
      },
    },
    chart: {
      title: 'Players this week',
      tree: {
        type: 'section',
        children: [
          { type: 'chart', variant: 'bar', values: d('/counts'), labels: d('/days') },
          { type: 'text', content: 'Peak on Saturday', variant: 'caption', muted: true },
        ],
      },
      data: { counts: [18, 25, 22, 31, 44, 61, 42], days: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] },
    },
    buttons: {
      title: 'Raid night',
      tree: {
        type: 'section',
        children: [
          { type: 'text', variant: 'title', content: d('/when') },
          { type: 'progress', value: d('/taken'), max: 10, label: d('/spots') },
          { type: 'button', label: 'Join raid', style: 'primary', action: { type: 'callback', id: 'join' } },
          { type: 'button', label: 'Maybe', style: 'secondary', action: { type: 'callback', id: 'maybe' } },
          { type: 'button', label: 'Leave', style: 'danger', action: { type: 'callback', id: 'leave' } },
        ],
      },
      data: { when: 'Saturday, 8 pm', taken: 7, spots: '7 / 10 spots taken' },
    },
    select: {
      title: 'Next map',
      tree: {
        type: 'section',
        children: [
          { type: 'text', content: 'Where do we drop tonight?' },
          { type: 'select', placeholder: 'Pick a map', options: d('/maps') },
          { type: 'button', label: 'Lock it in', style: 'primary', action: { type: 'callback', id: 'vote' } },
        ],
      },
      data: { maps: ['Crystal Caverns', 'Magma Core', 'Glacier Strata'] },
    },
  };

  /* ================= pretty printer: fills lines up to a width ================= */
  const one = v => {
    if (Array.isArray(v)) return '[' + v.map(one).join(', ') + ']';
    if (isObj(v)) return '{ ' + Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${one(x)}`).join(', ') + ' }';
    return JSON.stringify(v);
  };
  function fmt(v, width, ind = 0, lead = 0, depth = 0, force = false) {
    const flat = one(v);
    if (!force && ind + lead + flat.length + 1 <= width) return flat;
    if (!isObj(v) && !Array.isArray(v)) return flat;
    const pad = n => ' '.repeat(n);
    const block = depth < 2 || Array.isArray(v);
    const entries = Array.isArray(v) ? v.map(x => ['', x]) : Object.entries(v).map(([k, x]) => [JSON.stringify(k) + ': ', x]);
    const keys = Array.isArray(v) ? [] : Object.keys(v);
    if (block) {
      const lines = entries.map(([k, x], i) =>
        pad(ind + 2) + k + fmt(x, width, ind + 2, k.length, depth + 1, keys[i] === 'data') + (i < entries.length - 1 ? ',' : ''));
      return (Array.isArray(v) ? '[' : '{') + '\n' + lines.join('\n') + '\n' + pad(ind) + (Array.isArray(v) ? ']' : '}');
    }
    // hugging style: { "type": ..., "label": ...,\n  "value": ... }
    let out = '{ ', col = ind + lead + 2;
    entries.forEach(([k, x], i) => {
      const tail = i < entries.length - 1 ? ',' : ' }';
      const s = k + one(x);
      if (i && col + s.length + tail.length + 1 > width) { out = out.trimEnd() + '\n' + pad(ind + 2); col = ind + 2; }
      else if (i) { col += 0; }
      if (col + s.length + tail.length <= width) { out += s + tail + ' '; col += s.length + tail.length + 1; }
      else { const sub = fmt(x, width, ind + 2, k.length, depth + 1, true); out += k + sub + tail + ' '; col = sub.length - sub.lastIndexOf('\n') + tail.length; }
    });
    return out.trimEnd();
  }

  /* ================= strict JSON locator (same message in every browser) ================= */
  function findError(src) {
    let i = 0;
    const fail = (msg, at = i) => { throw { msg, at }; };
    const ws = () => { while (/[ \t\r\n]/.test(src[i] || '')) i++; };
    const prevEnd = () => { let j = i; while (j > 0 && /\s/.test(src[j - 1])) j--; return Math.max(0, j - 1); };
    const str = () => {
      const re = /"(?:\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})|[^"\\\u0000-\u001f])*"/y; re.lastIndex = i;
      if (!re.test(src)) fail('a string is missing its closing quote');
      i = re.lastIndex;
    };
    const value = depth => {
      if (depth > 40) fail('nested too deep');
      ws();
      const c = src[i];
      if (c === '"') return str();
      if (c === '{' || c === '[') {
        const end = c === '{' ? '}' : ']';
        i++; ws();
        if (src[i] === end) { i++; return; }
        for (;;) {
          if (c === '{') {
            ws();
            if (src[i] === '}') fail('one comma too many', prevEnd());
            if (src[i] !== '"') fail('keys need "quotes"');
            str(); ws();
            if (src[i] !== ':') fail('missing a colon', prevEnd());
            i++;
          } else { ws(); if (src[i] === ']') fail('one comma too many', prevEnd()); }
          value(depth + 1); ws();
          if (src[i] === ',') { i++; continue; }
          if (src[i] === end) { i++; return; }
          fail(i >= src.length ? `missing a ${end}` : `missing a comma or ${end}`, prevEnd());
        }
      }
      const re = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y; re.lastIndex = i;
      if (!re.test(src)) fail('expected a value here', Math.min(i, src.length - 1));
      i = re.lastIndex;
    };
    try { value(0); ws(); if (i < src.length) fail('something extra after the end'); return null; }
    catch (e) { if (!e.msg) throw e; return { msg: e.msg, line: src.slice(0, Math.max(0, e.at)).split('\n').length }; }
  }

  /* ================= syntax highlight ================= */
  function highlight(src) {
    const re = /("(?:\\.|[^"\\\n])*"?)([ \t]*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;
    let out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      const [all, s, colon, num, lit, punct] = m;
      if (s !== undefined) {
        const cls = s === '"$data"' ? 'tk-ref' : colon ? 'tk-key' : /^"\//.test(s) ? 'tk-ptr' : 'tk-str';
        out += `<span class="${cls}">${esc(s)}</span>${colon ? `<span class="tk-p">${colon}</span>` : ''}`;
      } else if (num !== undefined) out += `<span class="tk-num">${num}</span>`;
      else if (lit !== undefined) out += `<span class="tk-lit">${lit}</span>`;
      else out += `<span class="tk-p">${punct}</span>`;
      last = m.index + all.length;
    }
    return out + esc(src.slice(last)) + '\n';
  }

  /* ================= renderer: tree + data -> block HTML (everything escaped) ================= */
  const MISS = Symbol('miss');
  function pointer(data, p) {
    if (p === '') return data;
    if (p[0] !== '/') return { [MISS]: p };
    let cur = data;
    for (const raw of p.slice(1).split('/')) {
      const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
      if (cur === null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, k)) return { [MISS]: p };
      cur = cur[k];
    }
    return cur;
  }
  const val = (v, data) => isObj(v) && typeof v.$data === 'string' ? pointer(data, v.$data) : v;
  const txt = v => {
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return v[MISS] !== undefined ? `<span class="b-miss">${esc(v[MISS].slice(0, 40))} ?</span>` : esc(JSON.stringify(v).slice(0, 80));
    return esc(String(v).slice(0, 240));
  };
  const num = v => Number.isFinite(+v) ? +v : 0;
  const pick = (v, list) => list.includes(v) ? v : list[0];
  const arr = (v, max = 24) => Array.isArray(v) ? v.slice(0, max) : [];

  function node(n, data, depth = 0) {
    if (!isObj(n) || depth > 5) return '';
    switch (n.type) {
      case 'section': {
        const kids = arr(n.children);
        let html = '', i = 0;
        while (i < kids.length) {
          const t = kids[i]?.type;
          if (t === 'stat' || t === 'button') {
            let group = '';
            while (i < kids.length && kids[i]?.type === t) group += node(kids[i++], data, depth + 1);
            html += `<div class="${t === 'stat' ? 'b-stats' : 'b-btns'}">${group}</div>`;
          } else html += node(kids[i++], data, depth + 1);
        }
        const acc = n.accessory ? `<div class="b-acc">${node(n.accessory, data, depth + 1)}</div>` : '';
        return `<div class="b-sec${acc ? ' has-acc' : ''}"><div class="b-main">${html}</div>${acc}</div>`;
      }
      case 'stat': {
        const ind = n.indicator ? `<i class="b-ind ${pick(n.indicator, ['success', 'warning', 'danger'])}"></i>` : '';
        return `<div class="b-stat"><span class="b-stat-v">${ind}<span data-v>${txt(val(n.value, data))}</span></span><span class="b-stat-l">${txt(val(n.label, data))}</span></div>`;
      }
      case 'progress': {
        const v = num(val(n.value, data)), max = num(val(n.max, data)) || 100;
        const pct = S.clamp(v / max * 100, 0, 100).toFixed(1);
        const label = n.label !== undefined ? `<span class="b-caption">${txt(val(n.label, data))}</span>` : '';
        return `<div class="b-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${v}" aria-label="Progress"><span class="sb-meter"><i style="--v:${pct}%" data-pct="${pct}"></i></span>${label}</div>`;
      }
      case 'text': {
        const cls = { title: 'sb-title', body: 'b-text', caption: 'b-caption' }[pick(n.variant || 'body', ['body', 'title', 'caption'])];
        return `<p class="${cls}${n.muted ? ' sb-muted' : ''}">${txt(val(n.content, data))}</p>`;
      }
      case 'button': {
        const a = isObj(n.action) ? n.action : {};
        const style = pick(n.style || 'secondary', ['secondary', 'primary', 'danger']);
        const extra = a.type === 'copy' ? `data-act="copy" data-copy-text="${esc(String(val(a.text, data) ?? '').slice(0, 200))}"` : 'data-act="bot"';
        return `<button type="button" class="sb-btn b-btn-${style}" ${extra}>${txt(val(n.label, data))}</button>`;
      }
      case 'list': {
        const items = arr(val(n.items, data), 8).map(it => {
          if (!isObj(it)) return `<li><span>${txt(val(it, data))}</span></li>`;
          return `<li><span>${txt(val(it.label, data))}</span><span class="sb-muted">${txt(val(it.value, data))}</span></li>`;
        }).join('');
        return `<ul class="sb-list b-list">${items}</ul>`;
      }
      case 'chart': {
        const values = arr(val(n.values, data), 14).map(num), labels = arr(val(n.labels, data), 14);
        if (!values.length) return `<div class="b-unknown">Chart without values</div>`;
        const max = Math.max(1, ...values), top = values.indexOf(Math.max(...values));
        const tip = (v, i) => esc(`${labels[i] !== undefined ? String(labels[i]).slice(0, 12) + ': ' : ''}${v}`);
        const names = labels.length ? `<div class="b-x" aria-hidden="true">${values.map((_, i) => `<span>${txt(labels[i])}</span>`).join('')}</div>` : '';
        const summary = esc('Chart: ' + values.join(', '));
        if (n.variant === 'line') {
          const pts = values.map((v, i) => `${((i + .5) / values.length * 100).toFixed(2)},${(38 - Math.max(0, v) / max * 32).toFixed(2)}`).join(' ');
          return `<div class="b-chart" role="img" aria-label="${summary}"><svg viewBox="0 0 100 40" preserveAspectRatio="none"><polyline points="${pts}"/></svg>${names}</div>`;
        }
        return `<div class="b-chart" role="img" aria-label="${summary}"><div class="b-bars">${values.map((v, i) => `<span title="${tip(v, i)}"><i style="height:${S.clamp(v / max * 100, 2, 100).toFixed(1)}%">${i === top ? `<b>${v}</b>` : ''}</i></span>`).join('')}</div>${names}</div>`;
      }
      case 'select': {
        const ph = String(val(n.placeholder, data) ?? 'Choose').slice(0, 60);
        const opts = arr(val(n.options, data)).map(o => `<option>${txt(isObj(o) ? val(o.label, data) : o)}</option>`).join('');
        return `<select class="b-select" aria-label="${esc(ph)}"><option value="">${esc(ph)}</option>${opts}</select>`;
      }
      default:
        return `<div class="b-unknown">Unknown element: ${esc(String(n.type).slice(0, 24))}</div>`;
    }
  }

  /** render into a container, animating meters and changed numbers from their previous state */
  function paint(el, def, animate = true) {
    const oldPct = $$('[data-pct]', el).map(i => i.dataset.pct), oldVals = $$('[data-v]', el).map(i => i.textContent);
    const html = node(def.tree, def.data) || '<div class="b-unknown">Empty block</div>';
    if (el._html === html) return false;
    // live data repaints the block: keep keyboard focus where it was
    const focusAt = el.contains(document.activeElement) ? $$('button, select', el).indexOf(document.activeElement) : -1;
    el._html = html; el.innerHTML = html;
    if (focusAt >= 0) $$('button, select', el)[focusAt]?.focus({ preventScroll: true });
    if (animate && !S.reduce) {
      $$('[data-pct]', el).forEach((i, k) => { if (oldPct[k] !== undefined && oldPct[k] !== i.dataset.pct) i.animate([{ width: oldPct[k] + '%' }, { width: i.dataset.pct + '%' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
      $$('[data-v]', el).forEach((s, k) => { if (oldVals[k] !== undefined && oldVals[k] !== s.textContent) s.animate([{ color: '#ffbba6', transform: 'translateY(-4px)' }, { color: 'inherit', transform: 'none' }], { duration: 600, easing: 'ease-out' }); });
    }
    return true;
  }

  /* ================= live lab ================= */
  const ta = $('textarea'), code = $('pre code'), pre = $('pre'), gutter = $('.b-gutter > div'), errline = $('.b-errline');
  const status = $('.b-status'), block = $('.b-block'), body = $('.b-body', block), title = $('h4', block), hint = $('.b-hint');
  const LH = 19;
  let presetKey = 'official';
  let def = { ...PRESETS.official };          // what the bot currently has
  let theme = 'dark', lineCount = 0, edited = false;

  const widthFor = () => {
    const area = $('.b-area');
    const probe = document.createElement('span');
    probe.textContent = '0'.repeat(20); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
    area.append(probe);
    const cw = probe.offsetWidth / 20; probe.remove();
    return S.clamp(Math.floor((area.clientWidth - 44) / (cw || 8)), 36, 66);
  };

  function syncEditor() {
    const src = ta.value;
    code.innerHTML = highlight(src);
    const n = src.split('\n').length;
    if (n !== lineCount) { lineCount = n; gutter.innerHTML = Array.from({ length: n }, (_, i) => `<span>${i + 1}</span>`).join(''); }
    codeBox.style.setProperty('--full', `${n * LH + 28}px`);
    updateMore();
    syncScroll();
  }

  /* touch and narrow screens: the textarea is as tall as its content, so a swipe always
     scrolls the page; the box around it is clipped until "Show all" */
  const compact = matchMedia('(max-width: 860px), (pointer: coarse)');
  const editor = $('.b-editor'), codeBox = $('.b-code'), more = $('.b-more');
  function updateMore() {
    const open = editor.classList.contains('open');
    const clipped = compact.matches && $('.b-scale').getBoundingClientRect().height > codeBox.getBoundingClientRect().height + 2;
    editor.classList.toggle('clipped', clipped);
    more.hidden = !compact.matches || !(open || clipped);
  }
  function setExpanded(open) {
    editor.classList.toggle('open', open);
    more.setAttribute('aria-expanded', open);
    more.textContent = open ? 'Show less' : 'Show all';
    updateMore();
  }
  more.addEventListener('click', () => {
    const open = !editor.classList.contains('open');
    setExpanded(open);
    if (!open) editor.scrollIntoView({ block: 'nearest' });
  });
  // typing needs the caret in view
  ta.addEventListener('focus', () => { if (compact.matches) setExpanded(true); });
  compact.addEventListener('change', updateMore);
  function syncScroll() {
    pre.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    gutter.style.transform = errline.style.translate = '';
    gutter.style.transform = `translateY(${-ta.scrollTop}px)`;
    errline.style.translate = `0 ${-ta.scrollTop}px`;
  }
  function setError(msg, line) {
    const bad = !!msg;
    status.textContent = bad ? (line ? `line ${line}: ${msg}` : msg) : 'live';
    root.classList.toggle('b-invalid', bad);
    errline.hidden = !bad || !line;
    if (bad && line) errline.style.top = `${12 + (line - 1) * LH}px`;
    $$('.b-gutter span').forEach((s, i) => s.classList.toggle('bad', bad && i === line - 1));
    hint.textContent = bad ? 'Showing the last good block.' : '';
  }

  let lastSweep = 0;
  function sweep() {
    if (S.reduce || performance.now() - lastSweep < 380) return;
    lastSweep = performance.now();
    const beam = $('.b-beam span'), shine = $('.b-shine'), vertical = getComputedStyle($('.b-lab')).gridTemplateColumns.split(' ').length === 1;
    const axis = vertical ? 'Y' : 'X';
    // stacked layout: the preview sits above the code, so the light travels upwards
    const from = vertical ? 100 : -100;
    beam.animate([{ transform: `translate${axis}(${from}%)`, opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 1, offset: .75 }, { transform: `translate${axis}(${-from}%)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.5,0,.3,1)' });
    shine.animate(vertical
      ? [{ transform: 'translateY(100%)', opacity: 1 }, { transform: 'translateY(-100%)', opacity: 1 }]
      : [{ transform: 'translateX(-100%)', opacity: 1 }, { transform: 'translateX(100%)', opacity: 1 }], { duration: 750, delay: 300, easing: 'ease-out' });
    $('.b-slot').animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.22)', offset: .4 }, { filter: 'brightness(1)' }], { duration: 700, delay: 330 });
  }

  function renderLab(withSweep = true) {
    title.textContent = def.title;
    if (paint(body, def) && withSweep) sweep();
  }

  // the marker waits for a typing pause, so it stays gentle
  let errTimer;
  const fail = (msg, line) => { clearTimeout(errTimer); errTimer = setTimeout(() => setError(msg, line), root.classList.contains('b-invalid') ? 0 : 450); };

  function onInput() {
    syncEditor();
    clearTimeout(errTimer);
    const src = ta.value;
    const err = src.length > 20000 ? { msg: 'that is a very big block', line: 0 } : findError(src);
    if (err) return fail(err.msg, err.line);
    let parsed;
    try { parsed = JSON.parse(src); } catch { return fail('not valid JSON', 0); }
    if (!isObj(parsed) || !isObj(parsed.tree)) return fail('a block needs a "tree"', 0);
    setError('');
    def = { title: PRESETS[presetKey].title, tree: parsed.tree, data: parsed.data ?? {} };
    edited = true;
    renderLab();
    flow.edited();
  }
  ta.addEventListener('input', onInput);
  ta.addEventListener('scroll', syncScroll, { passive: true });

  function load(key, user) {
    presetKey = key; edited = false;
    clearTimeout(errTimer);
    const p = PRESETS[key];
    def = { ...p };
    ta.value = fmt({ tree: p.tree, data: p.data }, widthFor());
    ta.scrollTop = 0; ta.scrollLeft = 0;
    syncEditor(); setError('');
    $$('[data-preset]').forEach(b => b.setAttribute('aria-pressed', b.dataset.preset === key));
    renderLab(user);
    if (user) flow.edited(true);
  }
  $('.b-chips').addEventListener('click', e => { const b = e.target.closest('[data-preset]'); if (b) load(b.dataset.preset, true); });

  let hintTimer;
  block.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    if (b.dataset.act === 'copy') copy(b);
    else {
      hint.textContent = 'A click goes to your bot. Try it below.';
      clearTimeout(hintTimer); hintTimer = setTimeout(() => hint.textContent = '', 2600);
    }
  });
  function copy(b) {
    navigator.clipboard?.writeText(b.dataset.copyText).catch(() => {});
    const label = b.dataset.label || (b.dataset.label = b.textContent);
    b.textContent = 'Copied';
    setTimeout(() => b.textContent = label, 1500);
  }

  $('.b-themes').addEventListener('click', e => {
    const b = e.target.closest('[data-th]'); if (!b) return;
    theme = b.dataset.th;
    $$('[data-th]').forEach(x => x.setAttribute('aria-pressed', x === b));
    $$('.b-block, .b-phone, .b-saved').forEach(el => el.dataset.theme = theme);
    sweep();
  });

  /* ================= flow: Bot <-> Stoop <-> Member ================= */
  const flow = createFlow();

  load('official', false);
  // the column width is only final once fonts are in; reformat while untouched
  S.fontsReady.then(() => { if (!edited) load(presetKey, false); flow.measure(); });
  let lastW = ta.clientWidth;
  new ResizeObserver(() => { const w = ta.clientWidth; if (Math.abs(w - lastW) > 30 && !edited) { lastW = w; load(presetKey, false); } updateMore(); }).observe(codeBox);

  /* subtle tilt of the preview board */
  if (S.fine && !S.reduce) {
    const lab = $('.b-lab'), board = $('.b-board');
    let rx = 0, ry = 0;
    S.onFrame((t, dt) => {
      if (S.mobile) return;
      ry = S.damp(ry, -5 + S.pointer.nx * 7, 5, dt);
      rx = S.damp(rx, 1.5 - S.pointer.ny * 4, 5, dt);
      board.style.transform = `perspective(1400px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
    }, lab);
  }

  function createFlow() {
    const stage = $('.b-stage'), wires = $('.b-wires'), packets = $('.b-packets'), say = $('.b-say');
    const phone = $('.b-phone'), phoneBody = $('.b-phone-body'), tag = $('.b-tag'), toast = $('.b-toast'), mini = $('.b-mini'), ring = $('.b-ring');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = (name, attrs = {}, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };

    drawBot($('.b-art-bot'));
    drawStoop($('.b-art-stoop'));

    /* --- wires --- */
    wires.innerHTML = '<path class="b-cable-glow" data-c="bot"/><path class="b-cable" data-c="bot"/><path class="b-cable-glow" data-c="mem"/><path class="b-cable" data-c="mem"/>';
    const botPaths = $$('[data-c="bot"]', wires), memPaths = $$('[data-c="mem"]', wires);
    const socket = svg('circle', { r: 6, class: 'b-socket' }, wires);
    const plug = svg('g', { class: 'b-plug' }, wires);
    svg('rect', { x: -4, y: -9, width: 16, height: 18, rx: 5 }, plug);
    svg('path', { d: 'M-12,-4.5H-4M-12,4.5H-4' }, plug);
    const spark = svg('path', { class: 'b-spark', d: 'M0,-16V-9M0,9V16M-16,0H-9M9,0H16M-11,-11L-7,-7M7,7L11,11M-11,11L-7,7M7,-7L11,-11' }, wires);

    let vertical = false, ports = null, plugAmt = 0;
    const offset = el => { let x = 0, y = 0; while (el && el !== stage) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return { x, y }; };
    function measure() {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w) return;
      for (const s of [wires, packets]) { s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('width', w); s.setAttribute('height', h); }
      ports = Object.fromEntries($$('[data-port]', stage).map(p => [p.dataset.port, offset(p)]));
      vertical = Math.abs(ports.sin.y - ports.bot.y) > Math.abs(ports.sin.x - ports.bot.x);
      drawCables();
    }
    const curve = (a, b) => vertical
      ? `M${a.x},${a.y} C${a.x},${(a.y + b.y) / 2} ${b.x},${(a.y + b.y) / 2} ${b.x},${b.y}`
      : `M${a.x},${a.y} C${(a.x + b.x) / 2},${a.y} ${(a.x + b.x) / 2},${b.y} ${b.x},${b.y}`;
    function drawCables() {
      if (!ports) return;
      const a = ports.bot, pull = vertical ? { x: -34, y: 20 } : { x: 46, y: 46 };
      const start = { x: a.x + pull.x * plugAmt, y: a.y + pull.y * plugAmt };
      const d1 = curve(start, ports.sin), d2 = curve(ports.sout, ports.mem);
      botPaths.forEach(p => p.setAttribute('d', d1));
      memPaths.forEach(p => p.setAttribute('d', d2));
      socket.setAttribute('cx', a.x); socket.setAttribute('cy', a.y);
      const ang = vertical ? 90 : 0;
      plug.setAttribute('transform', `translate(${start.x + (vertical ? 0 : 8)},${start.y + (vertical ? 8 : 0)}) rotate(${ang + plugAmt * (vertical ? 35 : 25)})`);
      spark.setAttribute('transform', `translate(${a.x},${a.y})`);
    }
    new ResizeObserver(measure).observe(stage);
    new ResizeObserver(measure).observe(phone);

    /* --- state --- */
    const INTERVAL = 4.6;
    const OFFS = [0, 2, 3, 1, -1, -2, 1];
    let open = true, plugged = true, tick = 0, acc = 2.6, busy = false;
    const live = () => !S.reduce && S.near(stage, 0);

    /** the bot's current answer: its JSON, with numbers drifting a little like fresh data would */
    function botContent() {
      const off = OFFS[tick % OFFS.length];
      let data = def.data;
      if (off && isObj(data)) {
        data = structuredClone(data);
        const swaps = [];
        for (const k in data) {
          const v = data[k];
          if (Number.isInteger(v) && v > 0) { data[k] = Math.max(0, v + off); swaps.push([v, data[k]]); }
          else if (Array.isArray(v) && v.length && v.every(Number.isFinite)) data[k] = v.map((x, i) => i === v.length - 1 ? Math.max(0, x + off) : x);
        }
        for (const k in data) if (typeof data[k] === 'string') for (const [a, b] of swaps) if (data[k].startsWith(a + ' /')) data[k] = b + data[k].slice(String(a).length);
      }
      return { title: def.title, tree: def.tree, data };
    }
    let saved = botContent(), shown = saved;

    const hasBotButton = n => isObj(n) && ((n.type === 'button' && n.action?.type !== 'copy') || (Array.isArray(n.children) && n.children.some(hasBotButton)) || hasBotButton(n.accessory));

    function renderSaved(flash) {
      if (!mini.firstChild) mini.innerHTML = '<article class="sb"><h4></h4><div></div></article>';
      $('h4', mini).textContent = saved.title;
      paint($('article > div', mini), saved, false);
      if (flash && !S.reduce) $('.b-saved').animate([{ boxShadow: '0 0 0 0 rgba(255,187,166,.9)' }, { boxShadow: '0 0 0 14px rgba(255,187,166,0)' }], { duration: 700 });
    }
    function renderPhone(flash) {
      phone.classList.toggle('closed', !open);
      if (!open) {
        phoneBody.innerHTML = '<div class="b-closed"><span aria-hidden="true"></span><p>Board closed</p><button type="button" class="chip" data-open>Open board</button></div>';
        return;
      }
      if (!$('.sb', phoneBody)) phoneBody.innerHTML = `<article class="sb"><h4></h4><div class="b-body"></div></article>`;
      $('h4', phoneBody).textContent = shown.title;
      paint($('.b-body', phoneBody), shown);
      let demo = $('.b-demo', phoneBody);
      if (hasBotButton(shown.tree)) demo?.remove();
      else if (!demo) phoneBody.insertAdjacentHTML('beforeend', '<div class="b-demo"><button type="button" class="sb-btn b-btn-primary" data-act="bot">Ping the bot</button><span>demo button</span></div>');
      if (flash && !S.reduce) $('.sb', phoneBody).animate([{ boxShadow: '0 0 0 0 rgba(255,91,46,.95), 0 0 0 0 rgba(255,91,46,.5)' }, { boxShadow: '0 0 0 3px rgba(255,91,46,.7), 0 0 34px 8px rgba(255,91,46,.3)', offset: .35 }, { boxShadow: '0 0 0 0 rgba(255,91,46,0), 0 0 0 0 rgba(255,91,46,0)' }], { duration: 1100, easing: 'ease-out' });
    }
    const setTag = () => { tag.textContent = !open ? '' : plugged ? 'open' : 'last saved'; tag.classList.toggle('warn', !plugged); };

    /* --- packets --- */
    let flying = [], timers = [];
    function send(cable, from, to, { label = '', color = '#ffbba6', dur = .75, done, fail } = {}) {
      if (!live() || !ports) { setTimeout(() => { if (cable === 'bot' && !plugged && to === 0) fail?.(); else done?.(); }, 0); return; }
      const g = svg('g', { class: 'b-packet' }, packets);
      g.style.color = color;
      svg('circle', { r: 15, class: 'halo' }, g);
      svg('circle', { r: 9, class: 'mid' }, g);
      svg('circle', { r: 4.5, class: 'core' }, g);
      const trail = [1, 2, 3].map(i => svg('circle', { r: 5 - i, class: 'trail', opacity: .6 - i * .15 }, packets));
      trail.forEach(c => c.style.color = color);
      const lab = svg('g', { class: 'lab' }, g);
      if (label) {
        const rect = svg('rect', { rx: 11, height: 22 }, lab);
        const t = svg('text', { y: 15 }, lab); t.textContent = label;
        const w = t.getComputedTextLength() + 18;
        rect.setAttribute('width', w); t.setAttribute('x', w / 2);
        lab._w = w;
      }
      flying.push({ cable, from, to, dur, t: 0, g, lab, trail, done, fail });
    }
    function drop(pkt) { pkt.g.remove(); pkt.trail.forEach(c => c.remove()); }
    function fizzle(pkt, x, y) {
      drop(pkt);
      const p = svg('circle', { cx: x, cy: y, r: 6, class: 'b-fizz' }, packets);
      p.animate([{ r: '5px', opacity: 1 }, { r: '26px', opacity: 0 }], { duration: 550, easing: 'ease-out' }).finished.then(() => p.remove(), () => p.remove());
      pkt.fail?.();
    }
    function killCable(cable) { for (const p of flying) if (p.cable === cable) { drop(p); p.dead = true; } flying = flying.filter(p => !p.dead); }
    function stepPackets(dt) {
      if (!flying.length) return;
      const arrived = [], stay = [];
      for (const p of flying) {
        p.t = Math.min(1, p.t + dt / p.dur);
        const e = p.t * p.t * (3 - 2 * p.t);
        const path = (p.cable === 'bot' ? botPaths : memPaths)[1], len = path.getTotalLength();
        const at = S.lerp(p.from, p.to, e), pos = path.getPointAtLength(at * len);
        if (p.cable === 'bot' && !plugged && p.to === 0 && at < .22) { fizzle(p, pos.x, pos.y); continue; }
        p.g.setAttribute('transform', `translate(${pos.x},${pos.y})`);
        p.trail.forEach((c, i) => {
          const q = path.getPointAtLength(S.clamp(at - (p.to - p.from) * .045 * (i + 1)) * len);
          c.setAttribute('cx', q.x); c.setAttribute('cy', q.y);
        });
        if (p.lab._w) {
          const w = p.lab._w;
          const x = vertical ? Math.min(16, stage.clientWidth - pos.x - w - 4) : S.clamp(-w / 2, -pos.x + 4, stage.clientWidth - pos.x - w - 4);
          p.lab.setAttribute('transform', `translate(${x},${vertical ? -11 : -38})`);
        }
        (p.t >= 1 ? arrived : stay).push(p);
      }
      flying = stay;
      for (const p of arrived) { drop(p); p.done?.(); }
    }
    const later = (s, fn) => { if (!live()) return setTimeout(fn, 0); timers.push({ s, fn }); };

    /* --- the three kinds of traffic --- */
    const toMember = (label, color) => {
      if (!open) return;
      send('mem', 0, 1, { label, color, done: () => { if (!open) return; shown = saved; renderPhone(true); } });
    };
    function fetch_() {
      send('bot', 1, 0, {
        label: 'ask', color: '#8f98ff',
        fail: () => nudge(),
        done: () => {
          if (!open) return;
          later(.25, () => {
            if (!open || !plugged) return;
            tick++;
            const answer = botContent();
            send('bot', 0, 1, { label: 'fresh data', color: '#43e08a', done: () => { saved = answer; renderSaved(true); toMember('', '#43e08a'); } });
          });
        },
      });
    }
    function push() {
      if (!plugged) return;
      send('bot', 0, 1, { label: 'push', color: '#ff8a5c', done: () => { saved = botContent(); renderSaved(true); toMember('update', '#ff8a5c'); } });
    }
    const nudge = () => { if (!S.reduce) $('.b-art-bot').animate([{ translate: '0 0' }, { translate: '-5px 0' }, { translate: '5px 0' }, { translate: '0 0' }], { duration: 300 }); };

    let toastTimer;
    function hideToast() { toast.hidden = true; clearTimeout(toastTimer); }
    function showToast(head, msg) {
      toast.innerHTML = `<span class="b-eye" aria-hidden="true"></span><div><b>${esc(head)}</b><p>${esc(msg)}</p></div>`;
      toast.hidden = false;
      clearTimeout(toastTimer);
      if (!S.reduce) {
        toast.animate([{ transform: 'translateY(24px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: 'cubic-bezier(.2,.9,.3,1.3)' });
        toastTimer = setTimeout(() => toast.hidden = true, 5200);
      }
    }

    function press(btn) {
      if (!open || busy) return;
      busy = true; hideToast();
      btn.classList.add('pressed'); setTimeout(() => btn.classList.remove('pressed'), 350);
      say.textContent = 'Your bot gets a signed request with the user ID.';
      const release = () => { busy = false; acc = 0; };
      send('mem', 1, 0, {
        label: 'click', color: '#ffbba6', dur: .65,
        done: () => send('bot', 1, 0, {
          label: 'signed · user ID', color: '#f0b232', dur: 1.15,
          fail: () => { nudge(); say.textContent = 'No bot to answer. The block stays up.'; release(); },
          done: () => later(.35, () => {
            if (!plugged) { say.textContent = 'No bot to answer. The block stays up.'; return release(); }
            tick++;
            const answer = botContent();
            send('bot', 0, 1, {
              label: 'reply', color: '#43e08a', dur: .9,
              fail: release,
              done: () => {
                saved = answer; renderSaved(true);
                const arrive = () => {
                  release();
                  if (!open) return;
                  shown = saved; renderPhone(true);
                  showToast('Only you see this', 'Thanks, Kaia. You’re in.');
                  say.textContent = 'Fresh content, plus a private message for that member.';
                };
                send('mem', 0, 1, { label: 'only you', color: '#c9b6ff', done: arrive });
              },
            });
          }),
        }),
      });
    }

    phoneBody.addEventListener('click', e => {
      if (e.target.closest('[data-open]')) return setOpen(true);
      const b = e.target.closest('button[data-act]'); if (!b) return;
      if (b.dataset.act === 'copy') copy(b); else press(b);
    });

    const openSw = $('[data-sw="open"]'), plugSw = $('[data-sw="unplug"]');
    function setOpen(v) {
      open = v; busy = false; acc = INTERVAL - 1.6;
      openSw.setAttribute('aria-checked', v);
      root.classList.toggle('b-closedboard', !v);
      killCable('mem'); killCable('bot'); timers = []; hideToast();
      if (open) {
        shown = saved; phoneBody.innerHTML = ''; renderPhone(true);   // instantly: last saved content
        send('mem', 0, 1, { label: 'last saved', color: '#ffbba6' });
        say.textContent = plugged ? 'Opens instantly with saved content. Then Stoop asks.' : 'Still opens, with the last saved content.';
      } else {
        renderPhone();
        say.textContent = 'Nobody has it open, so Stoop doesn’t ask.';
      }
      setTag();
    }
    function setPlugged(v) {
      plugged = v;
      plugSw.setAttribute('aria-checked', !v);
      root.classList.toggle('b-unplugged', !v);
      hideToast(); setTag();
      if (!v) {
        killCable('bot'); timers = []; busy = false; acc = 0;
        say.textContent = open ? 'The block still shows its last saved content.' : 'Bot down. Now open the board.';
        if (!S.reduce) {
          spark.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600 });
          later(.45, () => { if (!plugged && open) { send('mem', 0, 1, { label: 'last saved', color: '#ffbba6', done: () => renderPhone(true) }); } });
        }
      } else {
        acc = INTERVAL - 1.4;
        say.textContent = open ? 'Bot’s back. Fresh data flows again.' : 'Bot’s back. It pushes, Stoop saves.';
        push();
      }
      if (S.reduce || !live()) { plugAmt = v ? 0 : 1; drawCables(); }
    }
    openSw.addEventListener('click', () => setOpen(!open));
    plugSw.addEventListener('click', () => setPlugged(!plugged));
    $('.b-push').addEventListener('click', () => {
      if (!plugged) { nudge(); say.textContent = 'Unplugged: your bot can’t push.'; return; }
      tick++; acc = 0;
      say.textContent = open ? 'Your bot pushes. The open board updates.' : 'Your bot pushes. Stoop saves it for later.';
      push();
    });

    S.onFrame((t, dt) => {
      const target = plugged ? 0 : 1;
      if (Math.abs(plugAmt - target) > .001) { plugAmt = S.damp(plugAmt, target, 9, dt); drawCables(); }
      if (S.reduce) return;
      for (let i = timers.length - 1; i >= 0; i--) { const tm = timers[i]; if (!tm) continue; tm.s -= dt; if (tm.s <= 0) { timers.splice(i, 1); tm.fn(); } }
      stepPackets(dt);
      if (open && !busy) { acc += dt; if (acc >= INTERVAL) { acc = 0; fetch_(); } }
      ring.style.strokeDashoffset = (56.55 * (1 - (open ? S.clamp(acc / INTERVAL) : 0))).toFixed(2);
    }, stage);

    renderSaved(); renderPhone(); setTag(); measure();

    let pushTimer;
    return {
      measure,
      /** the lab changed what the bot holds */
      edited(now) {
        tick = 0; acc = 0;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(() => {
          if (!plugged) return;
          if (live()) { push(); return; }
          saved = botContent(); renderSaved(); if (open) { shown = saved; renderPhone(); }
        }, now ? 0 : 550);
      },
    };
  }

  /* ================= isometric art ================= */
  function iso(x, y, z) { return [((x - y) * .866).toFixed(1), ((x + y) * .5 - z).toFixed(1)]; }
  function poly(pts, cls) { return `<polygon class="${cls}" points="${pts.map(p => iso(...p).join(',')).join(' ')}"/>`; }
  function box(x, y, z, w, dp, h, cls) {
    const X = x + w, Y = y + dp, Z = z + h;
    return `<g class="${cls}">${poly([[x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z]], 'l')}${poly([[X, y, Z], [X, Y, Z], [X, Y, z], [X, y, z]], 'r')}${poly([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], 't')}</g>`;
  }
  /** draw flat onto the front-left face (plane y) or front-right face (plane x) */
  function onLeft(x, y, z, inner) { return `<g transform="matrix(.866 .5 0 1 ${iso(x, y, z).join(' ')})">${inner}</g>`; }
  function onRight(x, y, z, inner) { return `<g transform="matrix(.866 -.5 0 1 ${iso(x, y, z).join(' ')})">${inner}</g>`; }

  function drawBot(el) {
    const [ax, ay] = iso(0, 0, 70), [bx, by] = iso(0, 0, 96);
    el.innerHTML = box(-54, -54, -12, 108, 108, 12, 'slab')
      + `<ellipse class="under" cx="0" cy="2" rx="62" ry="34"/>`
      + `<g class="hover">`
      + box(-32, -32, 14, 64, 64, 56, 'body')
      + onLeft(-32, 32, 70, `<rect class="face" x="8" y="9" width="48" height="36" rx="9"/><g class="eyes"><circle cx="22" cy="24" r="5"/><circle cx="42" cy="24" r="5"/></g><g class="xeyes"><path d="M18 20l8 8M26 20l-8 8M38 20l8 8M46 20l-8 8"/></g><path class="mouth" d="M24 36h16"/>`)
      + onRight(32, 32, 70, `<path class="vent" d="M14 18h36M14 28h36M14 38h24"/>`)
      + `<path class="ant" d="M${ax} ${ay}L${bx} ${by}"/><circle class="ant-ball" cx="${bx}" cy="${by - 5}" r="6.5"/></g>`;
  }
  function drawStoop(el) {
    const lamp = iso(27, -36, 86);
    el.innerHTML = `<defs><radialGradient id="bots-lamp"><stop offset="0" stop-color="#ffbba6" stop-opacity=".9"/><stop offset=".35" stop-color="#ff5b2e" stop-opacity=".35"/><stop offset="1" stop-color="#ff5b2e" stop-opacity="0"/></radialGradient><linearGradient id="bots-door" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9c9"/><stop offset="1" stop-color="#ff5b2e"/></linearGradient></defs>`
      + box(-60, -60, -12, 120, 120, 12, 'slab')
      + box(-42, -46, 0, 84, 36, 36, 'step')
      + box(-20, -44, 36, 40, 7, 60, 'frame')
      + onLeft(-20, -37, 96, `<rect fill="url(#bots-door)" x="6" y="7" width="28" height="53" rx="2"/><circle cx="28" cy="35" r="2.2" fill="#7a2606"/>`)
      + box(-42, -10, 0, 84, 22, 24, 'step')
      + box(-42, 12, 0, 84, 22, 12, 'step')
      + `<circle fill="url(#bots-lamp)" cx="${lamp[0]}" cy="${lamp[1]}" r="34"/><circle class="bulb" cx="${lamp[0]}" cy="${lamp[1]}" r="4.5"/>`;
  }
}
