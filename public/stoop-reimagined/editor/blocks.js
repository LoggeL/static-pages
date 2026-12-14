/* Block catalogue, renderers and settings schema of the concept editor.
   Example content only: Pixel Raiders is a made-up server. */
import { S } from '../js/core.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* S.ui.block writes the server colour inline, so point it at our live variable. */
S.servers.ed = { ...S.servers.pixel, accent: 'var(--ed-accent)' };

/* ---------- own line icons (24 x 24) ---------- */
const P = {
  banner: '<path d="M5 4h14v16l-7-4-7 4z"/>',
  event: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  poll: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
  roles: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 6.2a3 3 0 0 1 0 5.6M17.5 14.4A5 5 0 0 1 20.8 19"/>',
  announce: '<path d="M4 10v4h3l9 4.5v-13L7 10zM19 9.5a4 4 0 0 1 0 5M8 14.5 9.5 20h2"/>',
  boost: '<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>',
  join: '<circle cx="10" cy="8" r="3.5"/><path d="M4 20a6 6 0 0 1 12 0M18 7v6M15 10h6"/>',
  status: '<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 10v4M6 12h4M15.5 11.5h.01M17.5 13.5h.01"/>',
  forum: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  gallery: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="M5 18l5-5 3 3 3-3 4 4"/>',
  links: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  progress: '<path d="M4 7l2 2 3-4M4 16l2 2 3-4M12 8h8M12 17h8"/>',
  schedule: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  suggest: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 3.6 10.8c-.6.5-.9 1.200-1 2.2H9.4c-.1-1-.4-1.700-1-2.2A6 6 0 0 1 12 3z"/>',
  leaderboard: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M10 20l.5-3h3l.5 3"/>',
  minecraft: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  live: '<circle cx="12" cy="12" r="2.500"/><path d="M7.500 7.500a6.400 6.400 0 0 0 0 9M16.500 7.500a6.400 6.400 0 0 1 0 9M4.800 4.800a10.200 10.200 0 0 0 0 14.400M19.200 4.800a10.200 10.200 0 0 1 0 14.400"/>',
  subgoal: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r=".8"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="4"/><path d="M10.500 9.500v5l4.500-2.500z"/>',
  prchart: '<circle cx="6" cy="6" r="2.200"/><circle cx="6" cy="18" r="2.200"/><circle cx="18" cy="18" r="2.200"/><path d="M6 8.500v7M18 15.500V10a3 3 0 0 0-3-3h-4M13 4.500 10.500 7l2.500 2.500"/>',
  contributors: '<circle cx="12" cy="7.500" r="3"/><circle cx="5.500" cy="15" r="2.500"/><circle cx="18.500" cy="15" r="2.500"/><path d="M8 20a4.200 4.200 0 0 1 8 0"/>',
  issues: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="1.600"/>',
  release: '<path d="M4 4h7.500L20 12.500 12.500 20 4 11.500zM8.500 8.500h.01"/>',
  uptime: '<path d="M3 12h4l2.500-6 4 12 2.500-6h5"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/>',
  undo: '<path d="M9 7 4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-2"/>',
  redo: '<path d="m15 7 4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h2"/>',
  monitor: '<rect x="3" y="4.500" width="18" height="12" rx="2.500"/><path d="M8.500 20h7M12 16.500V20"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="3"/><path d="M11 17.500h2"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  pencil: '<path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19zM14.500 6.500l3 3"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>',
  copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2.500"/><path d="M5.500 15.500h-1v-11h11v1"/>',
  grip: '<path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01" stroke-width="2.600"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.500 10 17.500 19 7"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  gear: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
  keys: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>',
  reset: '<path d="M5 9a7.500 7.500 0 1 1-.5 5M5 4v5h5"/>',
  star: '<path d="M12 4l2.400 4.900 5.400.8-3.900 3.800.9 5.400L12 16.400l-4.800 2.500.9-5.400-3.900-3.800 5.400-.8z"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
};
export const icon = (n, size = 18) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

/* ---------- made-up server data ---------- */
export const ROLES = [
  ['mod', 'Moderator', '#e67e22'], ['sup', 'Supporter', '#eb459e'], ['reg', 'Regular', '#2ecc71'], ['ping', 'Event pings', '#5865f2'],
  ['mc', 'Minecraft', '#6fae4f'], ['drg', 'Deep Rock Galactic', '#f0b232'], ['lc', 'Lethal Company', '#da5a5f'], ['peak', 'Peak', '#3ba7c9'], ['repo', 'R.E.P.O.', '#9b84ec'],
];
export const CHANNELS = ['#announcements', '#general', '#lfg'];
const POSTS = {
  '#announcements': [['Season 3 tournament signups are open', '2h'], ['New #clips channel, post your best plays', '1d'], ['Minecraft server moved to 1.21', '3d'], ['Game night is moving to Fridays', '1w'], ['We hit 12,000 members', '2w']],
  '#general': [['Anyone up for a late round?', '5m'], ['Screenshot of the week is in', '1h'], ['Who broke the bot again', '3h'], ['New emoji are live', '1d'], ['Welcome to all the new folks', '2d']],
  '#lfg': [['Need two for Deep Rock tonight', '8m'], ['Peak climb, mics on', '40m'], ['R.E.P.O. lobby open', '2h'], ['Lethal Company at 9', '4h'], ['Looking for a chill farming crew', '1d']],
};
const AVC = ['#9b84ec', '#e67e22', '#5865f2', '#3ba7c9', '#2e9e7a', '#d25b8a'];
const PLAYERS = [['Kaia', '18.2k'], ['bramble', '15.9k'], ['Otto', '12.4k'], ['nyx', '11.0k'], ['Pell', '9.8k'], ['June', '9.1k'], ['Rook', '8.7k'], ['Tamsin', '8.2k'], ['Oli', '7.5k'], ['Ash', '7.1k']];
const av = (n, i) => `<span class="sb-av" style="--c:${AVC[i % 6]}">${esc(n[0].toUpperCase())}</span>`;

/* ---------- settings schema ---------- */
const F = (k, label, type, extra = {}) => ({ k, label, type, ...extra });
const repo = F('repo', 'Public repository', 'text', { placeholder: 'owner/name', required: true });
const q = (el, s) => el.querySelector(s);
const channelLine = (el, text) => { if (!text) return; const p = document.createElement('p'); p.className = 'sb-muted ed-src-line'; p.textContent = text; el.append(p); };

/* name, desc, source, smallest width in twelfths, default title, core = S.ui.block type to reuse */
export const DEFS = {
  banner: { name: 'Banner', desc: 'Name, icon, welcome line and who is online.', src: 'stoop', min: 12, solo: true, title: '', every: 'every 5 minutes',
    opts: () => ({ welcome: '', counts: true }),
    fields: [F('welcome', 'Welcome line', 'textarea', { hint: 'Empty uses the server description.' }), F('counts', 'Show member and online counts', 'toggle')],
    patch(el, b) {
      const name = q(el, '.sb-name'); name.textContent = b.title || S.servers.ed.name;
      const tile = document.createElement('span'); tile.className = 'ed-tile'; tile.textContent = S.servers.ed.initials; el.prepend(tile);
      const p = q(el, 'p'); if (b.o.welcome) p.textContent = b.o.welcome;
      if (!b.o.counts) q(el, '.sb-stats')?.remove();
    } },
  event: { name: 'Next event', desc: 'Your next server event, with a countdown.', src: 'stoop', min: 4, title: 'Next event', every: 'every 2 minutes' },
  poll: { name: 'Poll', desc: 'Live results. Members vote on the board.', src: 'stoop', min: 3, title: 'Poll', every: null,
    opts: () => ({ question: '', options: [{ label: '', votes: 0 }, { label: '', votes: 0 }], closes: '' }),
    fields: [F('question', 'Question', 'textarea', { required: true }), F('options', 'Options', 'options', { required: true }), F('closes', 'Closes at', 'datetime-local')],
    patch(el, b) {
      q(el, '.sb-title').textContent = b.o.question || 'Ask your members something';
      const total = b.o.options.reduce((a, o) => a + o.votes, 0);
      q(el, '[data-poll]').innerHTML = b.o.options.map((o, i) => {
        const v = total ? Math.round(o.votes / total * 100) : 0;
        return `<button type="button" class="sb-opt" data-votes="${o.votes | 0}" aria-pressed="false"><span class="l"><span>${esc(o.label || 'Option ' + (i + 1))}</span><span data-pct>${v}%</span></span><span class="bar"><i style="--v:${v}%"></i></span></button>`;
      }).join('');
      const t = q(el, '[data-total]'); t.textContent = total;
      let close = '';
      if (b.o.closes) { const d = new Date(b.o.closes); if (!isNaN(d)) close = ' · closes ' + d.toLocaleDateString('en-GB', { weekday: 'long' }); }
      t.parentElement.lastChild.textContent = ' votes' + close;
    } },
  roles: { name: 'Role picker', desc: 'Members pick their own roles, like games or pings.', src: 'stoop', min: 3, title: 'Your games', every: null,
    opts: () => ({ intro: '', placeholder: 'Choose roles', multi: true, roles: [] }),
    fields: [F('intro', 'Text above the picker', 'textarea'), F('placeholder', 'Placeholder', 'text'), F('multi', 'Members can pick more than one', 'toggle'), F('roles', 'Roles', 'roles', { required: true })],
    patch(el, b) {
      const p = q(el, 'p'); p.textContent = b.o.intro; p.hidden = !b.o.intro;
      const box = q(el, '.sb-chips'); box.dataset.multi = b.o.multi ? '1' : '0';
      const list = b.o.roles.filter(r => r.role);
      box.innerHTML = list.map(r => `<button type="button" class="sb-chip" data-role aria-pressed="false" title="${esc(r.desc)}">${esc(r.label || ROLES.find(x => x[0] === r.role)?.[1] || 'Role')}</button>`).join('');
      if (!list.length) box.innerHTML = `<span class="ed-empty-pick">${esc(b.o.placeholder || 'Choose roles')} ${icon('chevron', 14)}</span>`;
    } },
  announce: { name: 'Announcements', desc: 'Latest posts from a channel you pick.', src: 'stoop', min: 4, title: 'Announcements', every: 'every 2 minutes',
    opts: () => ({ channel: '', count: 5 }),
    fields: [F('channel', 'Channel', 'select', { options: [['', 'Pick a channel'], ...CHANNELS.map(c => [c, c])], required: true }), F('count', 'Posts to show', 'number', { min: 1, max: 5 })],
    auto: b => b.o.channel ? 'Latest in ' + b.o.channel : 'Announcements',
    patch(el, b) {
      q(el, 'ul').innerHTML = (POSTS[b.o.channel] || POSTS['#announcements']).slice(0, b.o.count || 5).map(([a, t]) => `<li><span>${esc(a)}</span><span class="sb-muted">${t}</span></li>`).join('');
    } },
  boost: { name: 'Boost goal', desc: 'Boosts so far and what the next level needs.', src: 'stoop', min: 3, title: 'Boost goal', every: 'every 5 minutes' },
  join: { name: 'Join server', desc: 'An invite button for visitors.', src: 'stoop', min: 3, title: 'Join server', every: 'every 5 minutes',
    opts: () => ({ invite: '', line: '', label: 'Join server' }),
    fields: [F('invite', 'Invite link', 'text', { placeholder: 'discord.gg/pixelraiders', hint: 'Use an invite that never expires.', required: true }), F('line', 'Line above the button', 'text', { hint: 'Empty shows your member count.' }), F('label', 'Button label', 'text')],
    patch(el, b) { q(el, 'p').textContent = b.o.line || '12,480 members'; q(el, '.sb-btn').textContent = b.o.label || 'Join server'; } },
  status: { name: 'Discord status', desc: 'What you play or listen to. Needs a server shared with the Stoop bot.', src: 'stoop', min: 3, title: 'Discord status', every: 'when something changes' },
  forum: { name: 'Forum posts', desc: 'The newest posts of a forum channel.', src: 'stoop', min: 3, title: 'Forum posts', core: 'help', every: null },
  gallery: { name: 'Gallery', desc: 'Latest images from a channel.', src: 'stoop', min: 3, title: 'Gallery', every: null,
    html: () => `<h4></h4><div class="ed-gallery">${['#ff7a5c', '#5865f2', '#2e9e7a', '#d25b8a', '#f0b232', '#3ba7c9'].map((c, i) => `<i style="--c:${c};--i:${i}"></i>`).join('')}</div>` },
  links: { name: 'Links', desc: 'Buttons to the places new members need.', src: 'stoop', min: 3, title: 'Start here', every: null,
    patch(el) { q(el, 'ul').innerHTML = [['#rules', 'Read me first'], ['#lfg', 'Find a group'], ['#clips', 'Best plays']].map(([a, b]) => `<li><span>${a}</span><span class="sb-muted">${b}</span></li>`).join(''); } },
  progress: { name: 'Progress', desc: 'A checklist or roadmap with progress bars.', src: 'stoop', min: 3, title: 'Progress', core: 'roadmap', every: null,
    patch(el) { const names = ['Tournament bracket', 'Minecraft spawn town', 'Emoji pack']; el.querySelectorAll('p').forEach((p, i) => { p.firstChild.textContent = names[i] || p.firstChild.textContent; }); } },
  schedule: { name: 'Schedule', desc: 'Your week at a glance.', src: 'stoop', min: 3, title: 'This week', every: null },
  suggest: { name: 'Suggestions', desc: 'Members suggest things and vote on them.', src: 'stoop', min: 3, title: 'Suggestions', every: null },
  leaderboard: { name: 'Leaderboard', desc: 'The most active members by XP.', src: 'levels', min: 3, title: 'Top this week', every: 'every 5 minutes, and right away on changes',
    opts: () => ({ period: 'week', members: 10 }),
    fields: [F('period', 'Period', 'seg', { options: [['week', 'Week'], ['month', 'Month'], ['all', 'All']] }), F('members', 'Members to show', 'number', { min: 1, max: 10 })],
    auto: b => ({ week: 'Top this week', month: 'Top this month', all: 'Top of all time' }[b.o.period]),
    patch(el, b) {
      const mult = { week: 1, month: 3.6, all: 21 }[b.o.period] || 1;
      q(el, 'ul').innerHTML = PLAYERS.slice(0, b.o.members || 10).map(([n, x], i) => `<li><span>${av(n, i)}${n}</span><span class="sb-muted">${(parseFloat(x) * mult).toFixed(1)}k XP</span></li>`).join('');
    } },
  minecraft: { name: 'Minecraft server', desc: 'Is it up, who is online, and the address.', src: 'mc', min: 4, title: 'Minecraft server', every: 'every minute',
    opts: () => ({ address: '', who: true }),
    fields: [F('address', 'Server address', 'text', { placeholder: 'play.pixelraiders.gg', required: true }), F('who', 'Show who is online', 'toggle')],
    patch(el, b) {
      q(el, '.sb-code').textContent = b.o.address || 'your.server.address';
      q(el, '[data-copy]').dataset.copy = b.o.address;
      if (b.o.who) { const d = document.createElement('div'); d.className = 'sb-avs ed-who'; d.innerHTML = PLAYERS.slice(0, 7).map(([n], i) => av(n, i)).join('') + '<span class="sb-muted">+35</span>'; el.append(d); }
    } },
  live: { name: 'Live now', desc: 'Your stream while you are live.', src: 'twitch', min: 3, title: 'Live now', every: 'when something changes',
    opts: () => ({ twitch: '' }), fields: [F('twitch', 'Twitch channel', 'text', { required: true })],
    patch(el, b) { channelLine(el, b.o.twitch && 'twitch.tv/' + b.o.twitch); } },
  subgoal: { name: 'Sub goal', desc: 'How close your channel is to its goal.', src: 'twitch', min: 3, title: 'Sub goal', every: 'every 5 minutes',
    opts: () => ({ twitch: '' }), fields: [F('twitch', 'Twitch channel', 'text', { required: true })],
    patch(el, b) { channelLine(el, b.o.twitch && 'twitch.tv/' + b.o.twitch); } },
  video: { name: 'Latest video', desc: 'Your newest upload.', src: 'youtube', min: 3, title: 'Latest video', every: 'every 15 minutes',
    opts: () => ({ youtube: '' }), fields: [F('youtube', 'YouTube channel', 'text', { required: true })],
    patch(el, b) { channelLine(el, b.o.youtube); } },
  prchart: { name: 'Pull request chart', desc: 'Pull requests over the last weeks.', src: 'github', min: 4, title: 'Pull requests', every: null,
    opts: () => ({ repo: '' }), fields: [repo],
    html: () => `<h4></h4><div class="ed-chart" role="img" aria-label="Example bar chart of pull requests per week">${[40, 65, 30, 80, 55, 95, 70, 100].map((v, i) => `<i style="--v:${v}%;--i:${i}"></i>`).join('')}</div><p class="sb-muted">Example data, last 8 weeks</p>`,
    patch(el, b) { channelLine(el, b.o.repo); } },
  contributors: { name: 'Contributors', desc: 'Who has been shipping lately.', src: 'github', min: 3, title: 'Contributors', every: null,
    opts: () => ({ repo: '' }), fields: [repo],
    patch(el, b) { el.querySelector('p').textContent = 'Example contributors'; channelLine(el, b.o.repo); } },
  issues: { name: 'Issues', desc: 'Open issues of a repository.', src: 'github', min: 3, title: 'Issues', every: null,
    opts: () => ({ repo: '' }), fields: [repo],
    html: () => `<h4></h4><ul class="sb-list">${[['Score board flickers', 'bug'], ['Add duo queue', 'idea'], ['Translate the rules', 'help wanted']].map(([a, t]) => `<li><span><span class="sb-dot"></span>${a}</span><span class="sb-muted">${t}</span></li>`).join('')}</ul>`,
    patch(el, b) { channelLine(el, b.o.repo); } },
  release: { name: 'Latest release', desc: 'The newest version and its notes.', src: 'github', min: 3, title: 'Latest release', every: null,
    opts: () => ({ repo: '' }), fields: [repo], patch(el, b) { channelLine(el, b.o.repo); } },
  uptime: { name: 'Status', desc: 'Are your services up?', src: 'uptime', min: 3, title: 'Status', every: null },
};

export const SOURCES = [
  { id: 'stoop', label: 'Stoop', from: 'Stoop' },
  { id: 'levels', label: 'Levels Bot', from: 'Levels Bot' },
  { id: 'mc', label: 'MC Status', from: 'MC Status' },
  { id: 'twitch', label: 'Twitch', from: 'Twitch' },
  { id: 'youtube', label: 'YouTube', from: 'YouTube' },
  { id: 'github', label: 'GitHub', from: 'GitHub', locked: true },
  { id: 'uptime', label: 'Uptime', from: 'Uptime', locked: true },
];
export const sourceOf = type => SOURCES.find(s => s.id === DEFS[type].src);
export const defaultTitle = b => { const d = DEFS[b.type]; return d.auto ? d.auto(b) : d.title; };
export const blockName = b => b.title || defaultTitle(b) || DEFS[b.type].name;

/** the block card as a DOM element; all user text goes in as text or escaped */
export function renderCard(b) {
  const d = DEFS[b.type];
  const tpl = document.createElement('template');
  if (d.html) tpl.innerHTML = `<article class="sb sb-${b.type}" data-type="${b.type}" style="--s-accent:var(--ed-accent)">${d.html(b)}</article>`;
  else tpl.innerHTML = S.ui.block(d.core || b.type, 'ed', d.core ? 'sb-' + b.type : '');
  const el = tpl.content.firstElementChild;
  d.patch?.(el, b);
  const h = el.querySelector('h4');
  if (h) h.textContent = b.title || defaultTitle(b);
  el.classList.toggle('ed-flat', !b.card);
  el.dataset.h = b.height;
  return el;
}
