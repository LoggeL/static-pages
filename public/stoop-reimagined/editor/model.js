/* Board data: default server, storage, sanitising, and row/width operations.
   A view has tabs, a tab has rows, a row has 1..4 blocks whose spans add up to 12. */
import { DEFS, ROLES, CHANNELS } from './blocks.js';

export const KEY = 'stoop-reimagined-editor';
export const MAX_VIEWS = 20, MAX_TABS = 12;
export const HEIGHTS = [['auto', 'Auto'], ['short', 'Short'], ['medium', 'Medium'], ['tall', 'Tall'], ['none', 'No limit']];
export const SPANS = [3, 4, 6, 8, 9];
export const SPAN_LABEL = { 3: '1/4', 4: '1/3', 6: '1/2', 8: '2/3', 9: '3/4', 12: 'Full' };
export const COLORS = [['#5865f2', 'Blurple'], ['#eb459e', 'Pink'], ['#3ba7c9', 'Teal'], ['#23a55a', 'Green'], ['#f0b232', 'Amber'], ['#e67e22', 'Orange'], ['#da373c', 'Red'], ['#9b84ec', 'Violet']];

export const uid = (p = 'b') => p + Math.random().toString(36).slice(2, 8);
export const clone = o => JSON.parse(JSON.stringify(o));
const optsFor = type => DEFS[type].opts ? DEFS[type].opts() : {};

export function makeBlock(type, extra = {}, o = {}) {
  return { id: uid(), type, span: 12, title: '', card: true, hl: false, height: 'auto', more: 'expand', o: { ...optsFor(type), ...o }, ...extra };
}
export const makeView = (name, extra = {}) => ({ id: uid('v'), name, who: 'all', roles: [], web: false, hide: false, tabbed: false, tabs: [{ id: uid('t'), name, rows: [] }], ...extra });

export function defaults() {
  const b = (id, type, span, o, extra = {}) => ({ ...makeBlock(type, extra, o), id, span });
  const opt = (label, votes) => ({ label, votes });
  return {
    color: '#5865f2',
    views: [
      makeView('Home', { id: 'v-home', web: true, tabs: [{ id: 't-home', name: 'Home', rows: [
        [b('h1', 'banner', 12)],
        [b('h2', 'event', 6), b('h3', 'minecraft', 6, { address: 'play.pixelraiders.gg', who: false })],
        [b('h4', 'leaderboard', 4), b('h5', 'poll', 4, { question: 'Next co-op game?', closes: '2026-12-20T21:00', options: [opt('Deep Rock Galactic', 115), opt('Peak', 66), opt('R.E.P.O.', 31)] }),
          b('h6', 'roles', 4, { intro: 'Pick your games to see their channels.', placeholder: 'Choose games', roles: ['mc', 'drg', 'lc', 'peak', 'repo'].map(role => ({ role, label: '', desc: '' })) })],
        [b('h7', 'announce', 8, { channel: '#announcements' }), b('h8', 'boost', 4)],
      ] }] }),
      makeView('Staff', { id: 'v-staff', who: 'roles', roles: ['mod'], tabs: [{ id: 't-staff', name: 'Staff', rows: [
        [b('s1', 'poll', 12, { question: 'When should we meet this week?', options: [opt('Thursday 8pm', 3), opt('Saturday 4pm', 2)] }, { title: 'Mod meeting' })],
      ] }] }),
    ],
  };
}

/* ---------- stored data is untrusted: rebuild it field by field ---------- */
const str = (v, max = 300) => typeof v === 'string' ? v.slice(0, max) : '';
const int = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.round(+v))) : d;
function cleanOpts(type, o = {}) {
  const base = optsFor(type);
  for (const k of Object.keys(base)) {
    const d = base[k], v = o[k];
    if (v === undefined) continue;
    if (k === 'options' && Array.isArray(v)) base[k] = v.slice(0, 10).map(x => ({ label: str(x?.label, 80), votes: int(x?.votes, 0, 1e6, 0) }));
    else if (k === 'roles' && Array.isArray(v)) base[k] = v.slice(0, 25).map(x => ({ role: ROLES.some(r => r[0] === x?.role) ? x.role : '', label: str(x?.label, 80), desc: str(x?.desc, 100) }));
    else if (k === 'channel') base[k] = CHANNELS.includes(v) ? v : '';
    else if (k === 'period') base[k] = ['week', 'month', 'all'].includes(v) ? v : 'week';
    else if (typeof d === 'boolean') base[k] = !!v;
    else if (typeof d === 'number') base[k] = int(v, 1, 10, d);
    else if (typeof d === 'string') base[k] = str(v);
  }
  return base;
}
export function sanitize(data) {
  if (!data || !Array.isArray(data.views) || !data.views.length) return null;
  const seen = new Set();
  const id = (v, p) => { let x = /^[\w-]{1,24}$/.test(v) ? v : uid(p); while (seen.has(x)) x = uid(p); seen.add(x); return x; };
  return {
    color: /^#[0-9a-f]{6}$/i.test(data.color) ? data.color : '#5865f2',
    views: data.views.slice(0, MAX_VIEWS).map(v => {
      const tabs = (Array.isArray(v.tabs) && v.tabs.length ? v.tabs : [{}]).slice(0, MAX_TABS).map(t => ({
        id: id(t.id, 't'), name: str(t.name, 40),
        rows: (Array.isArray(t.rows) ? t.rows : []).map(row => (Array.isArray(row) ? row : []).filter(b => b && Object.hasOwn(DEFS, b.type)).slice(0, 4).map(b => ({
          id: id(b.id, 'b'), type: b.type, span: int(b.span, 3, 12, 12), title: str(b.title, 80), card: b.card !== false, hl: !!b.hl,
          height: HEIGHTS.some(h => h[0] === b.height) ? b.height : 'auto', more: b.more === 'popup' ? 'popup' : 'expand', o: cleanOpts(b.type, b.o),
        }))).filter(r => r.length).map(fitRow),
      }));
      return { id: id(v.id, 'v'), name: str(v.name, 40), who: v.who === 'roles' ? 'roles' : 'all', roles: (Array.isArray(v.roles) ? v.roles : []).filter(r => ROLES.some(x => x[0] === r)), web: !!v.web, hide: !!v.hide, tabbed: !!v.tabbed || tabs.length > 1, tabs };
    }),
  };
}
export function load() {
  try { const raw = localStorage.getItem(KEY); return raw ? sanitize(JSON.parse(raw)) : null; } catch { return null; }
}
export function persist(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
export function forget() { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } }

/* ---------- rows ---------- */
const minOf = b => DEFS[b.type].min;
const isSolo = b => !!DEFS[b.type].solo;

export function equalise(row) { row.forEach(b => { b.span = 12 / row.length; }); return row; }
export function fitRow(row) {
  if (row.length === 1) row[0].span = 12;
  else if (row.reduce((a, b) => a + b.span, 0) !== 12 || row.some(b => b.span < minOf(b) || b.span < 3)) equalise(row);
  return row;
}
export function locate(rows, id) {
  for (let ri = 0; ri < rows.length; ri++) {
    const ci = rows[ri].findIndex(b => b.id === id);
    if (ci >= 0) return { ri, ci, row: rows[ri], b: rows[ri][ci] };
  }
  return null;
}
export function canJoin(row, block) {
  if (!row || isSolo(block) || row.some(isSolo)) return false;
  const others = row.filter(b => b.id !== block.id);
  const n = others.length + 1;
  return n <= 4 && [block, ...others].every(b => 12 / n >= minOf(b));
}
export function remove(rows, id) {
  const at = locate(rows, id);
  if (!at) return null;
  at.row.splice(at.ci, 1);
  if (!at.row.length) rows.splice(at.ri, 1); else equalise(at.row);
  return at.b;
}
/** target: { row: index } makes a new row there, { join: rowIndex, col } shares a row */
export function insert(rows, target, block) {
  if (target.join !== undefined && canJoin(rows[target.join], block)) {
    rows[target.join].splice(target.col ?? rows[target.join].length, 0, block);
    equalise(rows[target.join]);
  } else {
    const at = target.row ?? (target.join !== undefined ? target.join + 1 : rows.length);
    block.span = 12;
    rows.splice(at, 0, [block]);
  }
  return rows;
}
/** arrow keys on a wide board */
export function move(rows, id, dir) {
  const at = locate(rows, id);
  if (!at) return false;
  const { ri, ci, row, b } = at;
  if (dir === 'up' || dir === 'down') {
    const d = dir === 'up' ? -1 : 1;
    if (row.length > 1) { row.splice(ci, 1); equalise(row); b.span = 12; rows.splice(d < 0 ? ri : ri + 1, 0, [b]); return true; }
    if (!rows[ri + d]) return false;
    [rows[ri], rows[ri + d]] = [rows[ri + d], rows[ri]];
    return true;
  }
  const d = dir === 'left' ? -1 : 1;
  if (row[ci + d]) { [row[ci], row[ci + d]] = [row[ci + d], row[ci]]; return true; }
  const next = rows[ri + d];
  if (!next || !canJoin(next, b)) return false;
  row.splice(ci, 1);
  if (d < 0) next.push(b); else next.unshift(b);
  equalise(next);
  if (!row.length) rows.splice(ri, 1); else equalise(row);
  return true;
}
/** one step earlier or later in reading order, for stacked (phone) layouts */
export function moveLinear(rows, id, dir) {
  const flat = rows.flat(), i = flat.findIndex(b => b.id === id), j = i + (dir === 'up' ? -1 : 1);
  if (i < 0 || j < 0 || j >= flat.length) return false;
  const a = locate(rows, id), z = locate(rows, flat[j].id);
  if (a.ri === z.ri) { [a.row[a.ci], a.row[z.ci]] = [a.row[z.ci], a.row[a.ci]]; return true; }
  if (isSolo(a.b) || isSolo(z.b) || (a.row.length === 1 && z.row.length === 1)) { [rows[a.ri], rows[z.ri]] = [rows[z.ri], rows[a.ri]]; return true; }
  const sa = a.b.span, sz = z.b.span;
  a.row[a.ci] = z.b; z.row[z.ci] = a.b; z.b.span = sa; a.b.span = sz;
  fitRow(a.row); fitRow(z.row);
  return true;
}
export function allowedSpans(row, block) {
  if (!row || row.length < 2) return [];
  const rest = row.filter(b => b.id !== block.id).reduce((a, b) => a + Math.max(3, minOf(b)), 0);
  return SPANS.filter(s => s >= minOf(block) && 12 - s >= rest);
}
export function setSpan(row, block, span) {
  if (!allowedSpans(row, block).includes(span)) return false;
  const others = row.filter(b => b.id !== block.id);
  const want = new Map(others.map(b => [b, b.span]));
  others.forEach(b => { b.span = Math.max(3, minOf(b)); });
  let left = 12 - span - others.reduce((a, b) => a + b.span, 0);
  while (left-- > 0) others.reduce((best, b) => (want.get(b) - b.span > want.get(best) - best.span ? b : best)).span++;
  block.span = span;
  return true;
}

/* ---------- validation before saving ---------- */
export function problems(block) {
  const def = DEFS[block.type];
  return (def.fields || []).filter(f => {
    if (!f.required) return false;
    const v = block.o[f.k];
    if (f.type === 'options') return v.filter(o => o.label.trim()).length < 2;
    if (f.type === 'roles') return !v.some(r => r.role);
    return !String(v ?? '').trim();
  });
}
export function validate(state) {
  const out = [];
  for (const v of state.views) v.tabs.forEach((t, ti) => t.rows.flat().forEach(b => { if (problems(b).length) out.push({ view: v.id, tab: ti, id: b.id, field: problems(b)[0].k }); }));
  return out;
}
