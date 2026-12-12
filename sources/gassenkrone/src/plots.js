'use strict';
// Die Bauplätze sind im Uhrzeigersinn nummeriert. Die beiden direkten Nachbarn
// eines Marktes erhalten dessen Bonus, auch über die Grenze von 8 zu 1.
const plotVillage = (() => {
  const sites = [
    [220, 181, 'Waldrand', 'wood'],
    [478, 141, 'Steinkreis', 'mood'],
    [722, 181, 'Felshang', 'iron'],
    [765, 344, 'Bergpass', 'gate'],
    [710, 508, 'Sonnenfeld', 'food'],
    [483, 538, 'Furt', 'gold'],
    [249, 508, 'Wiesenhang', 'housing'],
    [190, 343, 'Flussaue', 'food'],
  ];
  const plans = {
    housing: {
      names: ['Wohnhütten', 'Rundhäuser', 'Langhäuser', 'Wohnhöfe'],
      icon: 'users',
      cost: [20, 24, 0],
      time: 5,
      output: (n) => 1 + n,
    },
    food: {
      names: ['Beerenhain', 'Hirsefeld', 'Kornfeld', 'Gutshof'],
      icon: 'wheat',
      cost: [22, 18, 4],
      time: 6,
      output: (n) => 56 * n,
    },
    wood: {
      names: ['Forsthütte', 'Forsthütte', 'Holzhof', 'Holzhof'],
      icon: 'tree-pine',
      cost: [20, 20, 5],
      time: 6,
      output: (n) => 48 * n,
    },
    iron: {
      names: ['Steinbruch', 'Erzgrube', 'Erzgrube', 'Bergwerk'],
      icon: 'pickaxe',
      cost: [28, 28, 6],
      time: 8,
      output: (n) => 36 * n,
    },
    gold: {
      names: ['Tauschplatz', 'Markt', 'Markt', 'Handelshof'],
      icon: 'coins',
      cost: [30, 24, 8],
      time: 8,
      output: (n) => 30 * n,
    },
    mood: {
      names: ['Kultstätte', 'Heiligtum', 'Tempel', 'Festhalle'],
      icon: 'heart',
      cost: [26, 20, 7],
      time: 7,
      output: (n) => 2 + 2 * n,
    },
    gate: {
      names: ['Wachposten', 'Palisade', 'Wehrturm', 'Bastion'],
      icon: 'shield',
      cost: [35, 30, 12],
      time: 10,
      output: (n) => Math.round(19 * n * [1, 2.3, 5.29, 12.17][s.era]) * 2,
    },
  };
  const types = Object.keys(plans);
  const links = (i) => [(i + 7) % 8, (i + 1) % 8];
  const yields = ['wood', 'iron', 'food'];
  const name = (type) => plans[type].names[s.era];
  const cap = () => s.era + 2;
  const price = (type, lv) =>
    Object.fromEntries(
      ['gold', 'wood', 'iron'].map((key, i) => [key, Math.round(plans[type].cost[i] * 1.65 ** (lv - 1))]),
    );
  const rebate = (lot) => {
    const result = { gold: 0, wood: 0, iron: 0 };
    if (!lot) return result;
    for (let n = 1; n <= lot.lv; n++) for (const [k, v] of Object.entries(price(lot.type, n))) result[k] += v;
    for (const k of Object.keys(result)) result[k] = Math.floor(result[k] / 2);
    return result;
  };
  const time = (type, lv) => plans[type].time + 5 * (lv - 1);
  const level = (lot, type) => (lot?.type === type ? lot.lv + 1 : 1);
  const timeLeft = (job) => Math.ceil(job.left / 1000);
  const indexOfJob = (i) => s.plots.queue.findIndex((j) => j.site === i);
  function blank() {
    return { lots: Array(8).fill(null), queue: [] };
  }
  function valid(value) {
    const lotOK = (lot) =>
      !!lot && types.includes(lot.type) && Number.isInteger(lot.lv) && lot.lv >= 1 && lot.lv <= 5;
    if (
      !value ||
      !Array.isArray(value.lots) ||
      value.lots.length !== 8 ||
      !Array.isArray(value.queue) ||
      value.queue.length > 3
    )
      return false;
    for (const lot of value.lots) if (lot !== null && !lotOK(lot)) return false;
    const occupied = new Set();
    for (const j of value.queue) {
      if (!lotOK(j) || !Number.isInteger(j.site) || j.site < 0 || j.site > 7 || occupied.has(j.site))
        return false;
      if (
        !Number.isFinite(j.left) ||
        j.left <= 0 ||
        j.left > 1000 * time(j.type, j.lv) ||
        level(value.lots[j.site], j.type) !== j.lv
      )
        return false;
      occupied.add(j.site);
    }
    return true;
  }
  function linked(lots, i) {
    return yields.includes(lots[i]?.type) && links(i).some((j) => lots[j]?.type === 'gold');
  }
  function output(lots, i) {
    const lot = lots[i];
    if (!lot) return 0;
    const base = plans[lot.type].output(lot.lv);
    const local = sites[i][3] === lot.type;
    // Wohnplatz- und Stimmungsboni sind bewusst ganzzahlig.
    if (lot.type === 'housing') return base + (local ? 1 : 0);
    return base + (local ? base / 2 : 0) + (linked(lots, i) ? base / 4 : 0);
  }
  function bonus(key, lots = s.plots.lots) {
    let total = 0;
    for (let i = 0; i < lots.length; i++) if (lots[i]?.type === key) total += output(lots, i);
    return total;
  }
  function change(i, type) {
    const lots = s.plots.lots,
      lv = level(lots[i], type);
    const draft = lots.slice();
    draft[i] = { type, lv };
    const delta = {};
    for (const k of types) {
      const diff = bonus(k, draft) - bonus(k, lots);
      if (diff) delta[k] = diff;
    }
    return {
      lv,
      delta,
      net: output(draft, i),
      market: linked(draft, i),
      replace: !!lots[i] && lots[i].type !== type,
    };
  }
  function noSpace(i, type) {
    const houses = s.plots.lots[i];
    return (
      houses?.type === 'housing' && type !== 'housing' && cityCapacity() - output(s.plots.lots, i) < cityPop()
    );
  }
  function order(i, type) {
    const p = s.plots;
    if (
      !Number.isInteger(i) ||
      i < 0 ||
      i > 7 ||
      !types.includes(type) ||
      p.queue.length >= 3 ||
      indexOfJob(i) !== -1
    )
      return false;
    const lv = level(p.lots[i], type);
    if (lv > cap() || noSpace(i, type) || !pay(price(type, lv))) return false;
    p.queue.push({ site: i, type, lv, left: 1000 * time(type, lv) });
    return true;
  }
  function cancel(i) {
    const idx = indexOfJob(i);
    if (idx === -1) return false;
    const [job] = s.plots.queue.splice(idx, 1);
    gain(price(job.type, job.lv));
    return true;
  }
  function tick(ms) {
    const { lots, queue } = s.plots;
    const initial = queue.length;
    while (ms > 0 && queue.length) {
      const j = queue[0],
        step = Math.min(ms, j.left);
      ms -= step;
      j.left -= step;
      if (j.left > 0) break;
      queue.shift();
      if (noSpace(j.site, j.type)) {
        // Während ein Umbau in der Warteschlange stand, kann die Bevölkerung gewachsen sein.
        gain(price(j.type, j.lv));
        const msg = 'Zu wenig Wohnraum. Umbau auf Platz ' + (j.site + 1) + ' abgebrochen, Kosten erstattet.';
        addLog(msg);
        notify(msg, 'scroll');
        continue;
      }
      const old = lots[j.site];
      if (old && old.type !== j.type) gain(rebate(old));
      lots[j.site] = { type: j.type, lv: j.lv };
      const msg = `${name(j.type)} · Stufe ${j.lv} auf Platz ${j.site + 1} fertig.`;
      addLog(msg);
      notify(msg, 'tools');
    }
    return initial !== queue.length;
  }
  const value = (k, n) =>
    `${n < 0 ? '−' : '+'}${Math.abs(n)} ${{ housing: Math.abs(n) === 1 ? 'Wohnplatz' : 'Wohnplätze', mood: 'Stimmung', gate: 'Torleben' }[k] || goods[k] + ' / h'}`;
  const compact = (k, n) =>
    k === 'housing'
      ? `+${n} Plätze`
      : k === 'mood'
        ? `+${n} Stimmung`
        : k === 'gate'
          ? `+${n} Torleben`
          : `+${n} / h`;
  const mark = (key, num = 18) => icon(plans[key].icon, num);
  const siteBonus = (i) => `${name(sites[i][3])} ${sites[i][3] === 'housing' ? '+1 Platz' : '+50 %'}`;
  function selection(id) {
    const [raw, action, t] = String(id).split('.');
    const i = /^[0-7]$/.test(raw)
      ? Number(raw)
      : Math.max(
          0,
          s.plots.lots.findIndex((v, j) => !v && indexOfJob(j) < 0),
        );
    const old = s.plots.lots[i];
    const any = old && ['replace', 'verify'].includes(action);
    const type = types.includes(t) && (!old || any || old.type === t) ? t : old && !any ? old.type : sites[i][3];
    return {
      i,
      type: old?.type === type && any ? types.find((k) => k !== type) : type,
      mode: any ? action : 'build',
    };
  }
  function act(input) {
    const [op, n, k] = String(input).split('.'),
      i = Number(n);
    if (!/^[0-7]$/.test(n)) return;
    const old = s.plots.lots[i],
      selected = selection(detail);
    if (typeof document !== 'undefined' && ['pick', 'verify', 'replace'].includes(op)) {
      // Nach einem Wechsel der Bauart ist auf kleinen Geräten die neue
      // Kostenvorschau andernfalls erst nach manuellem Scrollen sichtbar.
      queueMicrotask(() =>
        document.querySelector('.plots-content .plot-deal')?.scrollIntoView({ block: 'nearest' }),
      );
    }
    if (op === 'focus') {
      detail = n;
      return;
    }
    if (op === 'cancel') {
      if (cancel(i)) notify('Auftrag gestrichen. Alle Kosten erstattet.', 'tools');
      detail = n;
      return;
    }
    if (op === 'replace' && old) {
      detail = n + '.replace';
      return;
    }
    if (!types.includes(k)) return;
    const converting = !!old && old.type !== k;
    if (op === 'pick') {
      detail = n + (converting ? '.replace.' : '.build.') + k;
      return;
    }
    if (op === 'verify' && converting) {
      detail = n + '.verify.' + k;
      return;
    }
    if (
      op === 'build' &&
      selected.i === i &&
      selected.type === k &&
      (!converting || selected.mode === 'verify')
    ) {
      if (order(i, k)) detail = n;
    }
  }

  // Das Tal ist ein einziges Vektorbild. Der feste Startwert hält Bäume und Steine
  // an ihrem Platz, wenn sich der Baustand oder die Auswahl ändert.
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const use = (id, x = 0, y = 0, z = 1, angle = 0) =>
    `<use href="#gkp-${id}" transform="translate(${x} ${y}) scale(${z}) rotate(${angle})"/>`;
  const shadow = (x, y, w, h) =>
    `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="#173329" opacity=".34"/>`;
  const item = (id, body) => `<g id="gkp-${id}">${body}</g>`;
  const fade = (id, a, b, c) =>
    `<linearGradient id="gkp-${id}" x2=".8" y2="1"><stop stop-color="${a}"/><stop offset=".54" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
  function definitions() {
    return `<defs>
   ${fade('land', '#dddb70', '#a5b84f', '#6b912f')}
   ${fade('sand', '#f8da92', '#c69958', '#916032')}
   ${fade('cliff', '#bfb698', '#857c66', '#4b4f48')}
   ${fade('bark', '#d89540', '#834829', '#522d1b')}
   ${fade('stone', '#d5d5bf', '#888c79', '#405055')}
   ${fade('canvas', '#fbe5a0', '#daa353', '#9a4e27')}
   ${fade('wood', '#c5803e', '#914d2d', '#612b18')}
   ${fade('slate', '#72b2b6', '#316c83', '#102f4a')}
   ${fade('red', '#ffbd5b', '#cc5136', '#711e23')}
   ${fade('water', '#1b98b7', '#36b6bc', '#206e9d')}
   ${fade('grass', '#e2db77', '#a6b658', '#748a2c')}
   <radialGradient id="gkp-glow"><stop stop-color="#ffe882" stop-opacity=".85"/><stop offset="1" stop-color="#ffbb22" stop-opacity="0"/></radialGradient>
   <pattern id="gkp-meadow" width="87" height="73" patternUnits="userSpaceOnUse">
    <path d="M12 12l18 11 20-9-15-9zM50 54l21 8 22-13-19-3z" fill="#46621f" opacity=".15"/>
    <path d="M0 52l9-4 14 6 14-13 22-3 17 10-17 1-19 9-21 7z" fill="#ffffa6" opacity=".18"/>
    <path d="M15 31l-6-8 9 10 5-11-3 10m45-17 5 6 5-10-2 12" stroke="#698a2f" stroke-width="2.4" fill="none"/>
    <path d="M30 15l7 3M41 62l11-2M70 56l10 3" stroke="#e9f793" stroke-width="2.8" opacity=".6"/>
   </pattern>
   ${item(
     'pine',
     shadow(11, 1, 29, 11) +
       `<path fill="#55391d" d="M-5-49h9L7 3H-4z"/>
    <path fill="#124838" d="M0-110l18 43-7-2 14 29-8-4 16 24-11 0-19 9-16-3-18-8 14-20-10 4 17-31-8 3z"/>
    <path fill="#2a6e3c" d="M-1-110l10 39 15 27-9-4 8 20-22 8-24-5 15-20-9 4 12-33-10 6z"/>
    <path fill="#589145" d="M0-110l-2 41-6 7 6-1-4 18 5-2-9 10 5 4-20 8 14-19-11 2 14-29-8 3z"/>
    <path fill="#9bb64b" d="M0-110l-3 19-9 16 3 3-10 25 12-7-10 20 17-13-12 5 9-20 5-1-5-9 3-20z"/>
    <path fill="#103b35" d="M-2-68l7-1 6-6 4 10-16 6m-2 16 9 2 13-9 5 9-16 6z"/>`,
   )}
   ${item('brush', shadow(3, 0, 20, 7) + `<path fill="#3c702c" d="M-26-8l7-9 10-1 7-12 15 2 7 9 8 14-17 6-18-4-10 1z"/><path fill="#7fa438" d="M-25-10l11-11 6 5 5-14 14-1 10 11-2 8-9 1-16 6z"/><path fill="#c4ce4a" d="M-18-15l-7 5 4-9 9-4 4 6 3-11 11-5 7 3-10 4-5 10z"/>`)}
   ${item('rock', shadow(6, 0, 21, 7) + `<path d="M-21-5l7-19 21-4 11 9 5 14-19 8z" fill="#4a554e"/><path fill="#a3a18a" d="M-21-5l7-19 21-4 11 9-10 4-10 10-7 4z"/><path fill="#d2c896" d="M-18-12l4-12 21-4 5 6-15 2z"/><path d="M-10-3L6-16l-2 15z" fill="#697169"/>`)}
   ${item('flowers', `<path stroke="#496f27" stroke-width="2" d="M0 1l-9-11M0 0l1-10M0 1l8-6"/><path fill="#feea88" d="M-10-14h7v7h-7zM0-12h6v6H0zM5-5h7v6H5z"/>`)}
   ${item('log', `<path d="M-26 0l42-26q12-3 11 12L-17 12Z" stroke="#472815" stroke-width="2" fill="url(#gkp-bark)"/><path d="M-22 1l40-24" stroke="#f9b851" stroke-width="3"/><ellipse cx="-21" cy="6" rx="6" ry="7" fill="#f3c477" stroke="#6b391c" stroke-width="2"/>`)}
   ${item('crate', shadow(2, 2, 20, 6) + `<path d="M-18-8v-20L0-35l18 8v20L0 1Z" fill="#f1bc72" stroke="#5d3216" stroke-width="2"/><path fill="#9a5723" d="M-18-27L0-19V0l-18-8z"/><path fill="#67301a" d="M0-19l18-8v20L0 1z"/><path fill="none" stroke="#dda153" stroke-width="3" d="M-15-24L-3-4m-12-5 12-11m7 16 12-20m-1 15L4-20"/>`)}
   ${item('flame', `<circle cy="-10" r="52" fill="url(#gkp-glow)"/><g class="plot-fire"><path d="M-11-2q-14-10-6-25l8 6q12-24 6-30 20 12 13 30l8-4Q20 4 0 1z" fill="#ff7622"/><path d="M-8-3q-7-16 7-32 3 13 10 17L9-6Z" fill="#fff271"/></g>`)}
   ${item('banner', `<path d="M0 2v-74" stroke="#51341e" stroke-width="6"/><path d="M-1 0v-72" stroke="#dba641" stroke-width="2"/><path d="M1-69l30 7-12 9 12 11-30-6z" fill="url(#gkp-red)" stroke="#702921" stroke-width="2"/><path fill="#ffe17f" d="M12-63l5 8-6 3-6-7z"/><path fill="#ffc34c" d="M-5-72l5-8 5 8-5 5z"/>`)}
   ${item('person', shadow(4, 1, 9, 3) + `<path stroke="#413329" stroke-width="5" d="M-3-8l-1 8m7-8 1 8"/><path fill="currentColor" d="M-7-19l6-3 9 4 2 12H-9z" stroke="#553716" stroke-width="1"/><circle cy="-24" r="7" fill="#d98d51"/><path fill="#412617" d="M-7-21l-1-7 9-5 6 3 2 8-13-3z"/>`)}
   ${item('torch', `<path d="M-4 0l-1-31H4L3 0Z" fill="#522916"/>${use('flame', 0, -28, 0.48)}`)}
  </defs>`;
  }
  let staticScene = '';
  function landscape() {
    if (staticScene) return staticScene;
    let seed = 931;
    const rand = (n = 1) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * n;
    const pick = (a) => a[Math.floor(rand(a.length))];
    const wild = (n, ax, ay, w, h, objs = ['pine', 'brush', 'pine', 'rock'], size = 0.7) => {
      return Array.from({ length: n }, () => ({
        x: Math.round(ax + rand(w)),
        y: Math.round(ay + rand(h)),
        z: +((0.55 + rand()) * size).toFixed(2),
        name: pick(objs),
      }))
        .sort((a, b) => a.y - b.y)
        .map((it) => use(it.name, it.x, it.y, it.z))
        .join('');
    };
    const path = 'M82-71C148 133-58 182 40 315Q91 417 41 526C-12 665 358 607 479 644S805 751 1027 591';
    const road =
      'M-14 330Q218 301 486 339T1000 359M471 724Q450 542 483 332T452 -115M223 166Q478 308 710 515M712 170Q429 358 247 500M234 186Q496 71 721 182Q816 349 715 510Q491 583 240 506Q134 362 234 186Z';
    staticScene = `<rect width="960" height="672" fill="url(#gkp-land)"/>
   <path d="M0 166Q200 14 326 130T598 74L698 18H0ZM993 706L489 608Q717 487 809 299L1011 114Z" fill="#537b35" opacity=".48"/>
   <rect width="960" height="672" fill="url(#gkp-meadow)"/>
   ${wild(64, 0, 0, 960, 672, ['brush', 'flowers', 'rock', 'flowers'], 0.47)}
   <path d="M1040 440L913 375l-3-102-82-63-4-86-115-38L550 42l-173 36L172 83l-45-83 900-42Z" fill="#3c573f"/>
   <path d="M1040 429L919 356l-7-94-80-60-6-90-112-39L550 32l-173 31L172 81l-45-81 900-42Z" fill="url(#gkp-cliff)"/>
   <path d="M794 88l75 33-16 73 43 23-5 26-61-34-6-98zm92 84-10-62 55 21-21 68 13 66zM743 56l-27-48 103 24-20 22 2 16zm-421 2 71-71 6 35-27 44z" fill="#b9af7c"/>
   <path d="M955 319l-14-180-34 125 11 90 44 31zm-85-174-7 52-28-89zM611 48l19-30 31 50-28-4zM201 82l67-60 14 52z" fill="#565650"/>
   ${wild(47, 30, 4, 773, 58)}
   ${wild(14, 762, 20, 210, 91)}
   <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${road}" stroke="#998041" stroke-width="36"/>
    <path d="${road}" stroke="#d3a664" stroke-width="28"/>
    <path d="${road}" stroke="#f5cc84" stroke-width="22"/>
    <path d="${road}" stroke="#b37e48" stroke-width="2.5" stroke-dasharray="11 17 6 14"/>
    <path d="${path}" stroke="#4c5f32" stroke-width="107"/>
    <path d="${path}" stroke="#84653f" stroke-width="100"/>
    <path d="${path}" stroke="#e0c987" stroke-width="92"/>
    <path d="${path}" stroke="#8fe3d4" stroke-width="79"/>
    <path d="${path}" stroke="url(#gkp-water)" stroke-width="67"/>
    <path class="plot-flow" d="${path}" stroke="#92e2da" stroke-width="3" stroke-dasharray="32 65 15 77"/>
    <path d="${path}" stroke="#a9fbf4" stroke-width="4" stroke-dasharray="13 111 42 100" transform="translate(-12 17)"/>
   </g>
   ${wild(25, 1, 10, 46, 183, ['pine', 'pine', 'brush'])}
   ${wild(9, 124, 3, 111, 118, ['pine', 'rock', 'brush'], 0.66)}
   ${wild(24, 62, 132, 88, 103)}
   ${wild(16, 832, 170, 77, 107, ['pine', 'rock', 'brush'])}
   ${wild(23, 859, 309, 134, 283)}
   ${wild(19, 80, 386, 94, 152)}
   ${wild(21, 745, 553, 188, 104)}
   ${wild(14, 536, 609, 121, 33, ['rock', 'brush', 'flowers'], 0.8)}
   ${wild(19, 248, 563, 150, 46)}
   ${wild(12, 86, 524, 172, 46, ['brush', 'rock', 'pine'])}
   ${wild(22, -12, 596, 304, 139, ['pine', 'pine', 'rock'], 1.1)}
   ${wild(21, 747, 649, 242, 80, ['pine', 'pine', 'brush'], 1.18)}
   ${wild(12, 317, 166, 63, 69, ['brush', 'pine', 'pine', 'rock'], 0.6)}
   ${wild(11, 615, 158, 46, 47, ['pine', 'rock', 'brush'], 0.68)}
   <g transform="translate(459 635) rotate(7)">${repeat(12, (i) => `<path d="M-31 ${i * 11 - 66}h62v11h-62z" fill="${i % 2 ? '#b3703a' : '#d39247'}" stroke="#6a421d" stroke-width="2"/>`)}
   ${[-27, 27].map((x) => repeat(4, (i) => `<path d="M${x} ${i * 42 - 68}v-21" stroke="#71411a" stroke-width="7"/>`) + `<path d="M${x} -84v130" stroke="#613817" stroke-width="4"/>`).join('')}</g>
   ${repeat(12, (i) => `<path d="M${i * 11 - 9} 314v41h12v-41z" fill="${i % 2 ? '#d59041' : '#bc7938'}" stroke="#6b421e" stroke-width="2"/>`)}
   ${wild(23, 830, 500, 164, 215)}
   ${wild(14, 858, 392, 105, 107, ['pine', 'brush', 'rock'])}
   ${wild(16, 87, 540, 95, 58)}
   ${wild(8, 347, 421, 47, 51, ['brush', 'pine', 'flowers'], 0.61)}
   ${wild(9, 585, 395, 52, 61, ['brush', 'rock', 'pine'], 0.56)}
   ${use('person', 335, 314, 0.95)}<g color="#9d3031">${use('person', 565, 154, 0.91)}</g>
   <g color="#285e84">${use('person', 520, 535, 0.86)}${use('person', 675, 345, 0.9)}</g>
   <g color="#be4c2b">${use('person', 324, 464, 0.8)}${use('person', 750, 271, 0.82)}</g>
   <path fill="#43541d" opacity=".45" d="M320 341l21-43 113-35 104 3 68 51 9 57-95 54-116 5-83-33Z"/>
   <ellipse cx="474" cy="338" rx="136" ry="77" fill="#966333"/>
   <ellipse cx="474" cy="331" rx="133" ry="77" fill="#e1ae6d"/>
   <ellipse cx="474" cy="328" rx="123" ry="70" fill="none" stroke="#ffdf94" stroke-width="9" stroke-dasharray="10 3"/>
   ${use('log', 414, 307, 0.94, 0)}${use('log', 557, 345, 0.95, -10)}${use('log', 413, 369, 0.98, 65)}
   ${use('crate', 379, 334, 0.9)}${use('crate', 405, 334, 0.62)}${use('banner', 555, 308, 0.97)}
   <g color="#0b6884">${use('person', 445, 292, 1.12)}${use('person', 522, 387, 1.16)}</g>
   <g color="#bf5126">${use('person', 438, 378, 1.1)}${use('person', 531, 331, 1.05)}</g>
   <ellipse cx="475" cy="335" rx="50" ry="25" fill="#462e1c"/>
   ${repeat(12, (i) => use('rock', Math.round(475 + 51 * Math.cos(i * 0.524)), Math.round(337 + 26 * Math.sin(i * 0.524)), 0.55))}
   ${use('log', 469, 343, 0.81)}${use('log', 482, 341, 0.77, 62)}${use('flame', 475, 331, 1.5)}
   <g class="plot-smoke" opacity=".5" fill="#ffefd3"><ellipse cx="476" cy="256" rx="12" ry="9"/><ellipse cx="486" cy="244" rx="17" ry="11"/><ellipse cx="480" cy="225" rx="21" ry="10"/></g>`;
    return staticScene;
  }

  function hut(x, y, z, roof = 'canvas') {
    const skin = s.era === 0,
      round = s.era <= 1;
    const wall = s.era === 3 ? '#e4c384' : '#ba7c37';
    return `<g transform="translate(${x} ${y}) scale(${z})">
   ${shadow(9, 1, 69, 30)}
   ${
     round
       ? `<ellipse rx="55" ry="20" cy="1" fill="#573821"/>
   <path d="M-51-25H51V0Q1 39-51 0Z" fill="url(#gkp-wood)" stroke="#623a1e" stroke-width="2"/>
   <path d="M-49-25h53v42Q-28 15-49 0z" fill="#ce9152"/>
   <path d="M-69 -20L-9-83l18-6 63 69Q18 20-69-20Z" fill="url(#gkp-${roof})" stroke="#69371d" stroke-width="3"/>
   <path fill="#fff2b0" opacity=".48" d="M-65-20l60-65-20 76Z"/>
   <path fill="#4a200b" opacity=".32" d="M2-84L36-6l34-12-36-44Z"/>
   <g stroke="#643318" fill="none" stroke-width="3"><path d="M-47-10L10-97M45-12L-11-97M-57-32Q0-3 55-32M-53-19Q-20-4 36-9"/></g>
   ${skin ? '<path d="M-29-28l8-10 8 13 10-10 9 10 8-13 9 10 6-16" fill="none" stroke="#9e3b1a" stroke-width="5"/>' : ''}
   <path d="M-14 16l2-19 20-1 7 22Z" fill="#361e11" stroke="#ebbf76" stroke-width="3"/>
  `
       : `<path fill="${wall}" d="M-54-43l38-43 31 39v67l-69-20Z" stroke="#5b311b" stroke-width="4"/>
   <path fill="#8d5734" d="M14-47l56-21v63l-56 26Z" stroke="#532b17" stroke-width="4"/>
   <path d="M-62-42l45-48 54-19 40 47L14-39l-34-43-32 44Z" fill="url(#gkp-${roof})" stroke="#603919" stroke-width="4"/>
   <path d="M-17-88l55-19m-91 63 36-44 32 46" fill="none" stroke="#ffce76" stroke-width="5"/>
   <path d="M-52-43l66 21 55-26m-88-35v89m60-58V7M-48-36l27 40M-9-30L10 6" fill="none" stroke="#60371c" stroke-width="4"/>
   <path d="M-30 6v-32l16 5v32Z" fill="#432617"/>
   <path d="M23-20l11-5v12L23-8zm29-14 10-3v11l-10 4Z" fill="#ffdd78"/>`
   }
   </g>`;
  }
  function shrine() {
    const stones = [
      [-56, 6, 0.83],
      [-31, -8, 1.1],
      [2, -16, 1.3],
      [32, -8, 1.1],
      [58, 6, 0.84],
    ];
    return (
      shadow(2, 8, 72, 31) +
      stones
        .map(
          ([x, y, z]) => `<g transform="translate(${x} ${y})scale(${z})">
   <path d="M-13 3l2-58 11-7 12 4 3 57Z" fill="url(#gkp-stone)" stroke="#393e34" stroke-width="3"/>
   <path fill="#dacea2" d="M-10-52L2-60-6 0h-5z"/>
   <path d="M0-51l6 10-6 11-6-10Z" fill="#34797b" stroke="#ffe590" stroke-width="2"/></g>`,
        )
        .join('') +
      (s.era > 0
        ? ' <path d="M-70-55l70-44 70 44z" fill="url(#gkp-slate)" stroke="#54412d" stroke-width="4"/><path d="M-70-51h141" stroke="#dd9736" stroke-width="7"/>'
        : '') +
      '<path d="M-31 13L0 0l38 14v10L0 37l-31-13Z" fill="url(#gkp-stone)" stroke="#574222" stroke-width="3"/>' +
      use('flame', 0, 13, 1.12) +
      use('flowers', -44, 22) +
      use('flowers', 46, 21)
    );
  }
  function structure(type, lv) {
    const advanced = s.era >= 2;
    const roof = advanced ? 'slate' : 'canvas';
    let shape = '';
    switch (type) {
      case 'housing':
        shape =
          (lv >= 3 ? hut(47, -12, 0.57, 'red') : '') +
          hut(-13, 6, 0.98, roof) +
          hut(48, 22, 0.55, 'red') +
          use('crate', -50, 29, 0.7);
        break;
      case 'wood':
        shape =
          use('pine', -42, -8, 1.03) +
          use('pine', -64, 1, 0.75) +
          hut(29, -5, 0.81, roof) +
          repeat(3, (n) => use('log', -42 + n * 13, 8 + n * 6, 0.81, 5)) +
          use('log', -39, 4, 0.86) +
          use('log', -25, 10, 0.86) +
          use('crate', 28, 29, 0.76);
        break;
      case 'iron':
        shape =
          shadow(11, 2, 68, 31) +
          use('rock', 5, -20, 2.4) +
          use('rock', -32, 3, 2.2) +
          use('rock', 37, 0, 1.86) +
          '<path d="M-32 12l8-47 34-7 13 13 4 45z" fill="#2b231a"/><path d="M-30 15l4-54 42-4 9 55M-38-38l66-5" fill="none" stroke="#5c3419" stroke-width="11"/><path d="M-31 10l4-51M-38-42l66-5" fill="none" stroke="#da9c48" stroke-width="4"/>' +
          use('torch', -45, 17, 0.83) +
          use('rock', 41, 20, 0.89) +
          use('crate', 28, 32, 0.74);
        break;
      case 'food':
        shape =
          '<path d="M-83 0L12-39 84 1 4 45z" fill="#6d4626" stroke="#bb8736" stroke-width="3"/>' +
          repeat(6, (n) =>
            repeat(7, (m) => {
              const x = -67 + n * 13 + m * 11,
                y = -5 + n * 6 - m * 5;
              return s.era === 0
                ? use('brush', x, y, 0.39) + `<circle cx="${x + 2}" cy="${y - 6}" r="3" fill="#bb361b"/>`
                : `<path d="M${x} ${y}v-18m0 12-4-7m4 7 4-9" stroke="#f8c243" stroke-width="4" fill="none"/><circle cx="${x}" cy="${y - 18}" r="3" fill="#fff780"/>`;
            }),
          ) +
          hut(23, -2, 0.7, 'canvas') +
          use('crate', 4, 31, 0.7);
        break;
      case 'gold':
        shape =
          shadow(5, 2, 68, 26) +
          '<path d="M-48 1v-66M42 8v-67m-32 85v-58" fill="none" stroke="#5e3515" stroke-width="7"/><path d="M-53-63l47-33 53 24 11 26-49 23-68-22z" fill="url(#gkp-red)" stroke="#623716" stroke-width="3"/><path fill="#ffecac" d="M-53-63l47-33-19 45-16-5L-28-80zm47-33 16 7 22 42-11 13-27-62 7 64-15-6z"/><path fill="none" d="M-60-43L8-21l54-24" stroke="#ffca55" stroke-width="5"/>' +
          use('crate', -27, 19, 0.78) +
          use('crate', 1, 32, 0.86) +
          use('crate', 40, 24, 0.81) +
          use('flowers', 37, -4, 0.8);
        break;
      case 'gate':
        shape =
          shadow(2, 10, 76, 23) +
          repeat(
            13,
            (n) =>
              `<g transform="translate(${n * 12 - 74} ${18 - Math.abs(6 - n) * 4})"><path d="M-7 0v-44l6-10 7 10V0z" fill="url(#gkp-${advanced ? 'stone' : 'bark'})" stroke="#5b3b22" stroke-width="2"/></g>`,
          ) +
          `<path d="M-24 13v-75l45 2v69Z" fill="url(#gkp-${advanced ? 'stone' : 'wood'})" stroke="#563720" stroke-width="4"/>
      <path d="M-36-49v-23h72v23L0-39Z" fill="#6b3b20" stroke="#e8a951" stroke-width="4"/>
      <path d="M-46-70L0-102l46 32L0-54Z" fill="url(#gkp-${roof})" stroke="#58301c" stroke-width="3"/>
      <path d="M-13 14v-33Q0-40 12-20Z" fill="#321d12"/>` +
          use('banner', 23, -80, 0.52) +
          use('torch', -29, 23, 0.81) +
          use('torch', 33, 20, 0.81);
        break;
      case 'mood':
        shape = shrine();
        break;
    }
    return `<g transform="scale(${0.93 + (lv - 1) * 0.025})">${lv >= 2 ? use('banner', -59, -6, 0.83) : ''}${shape}${lv >= 4 ? use('torch', 58, 14, 0.91) : ''}</g>`;
  }
  function plotMap(active, selectedType) {
    const { lots, queue } = s.plots;
    const svg = `<svg viewBox="0 0 960 672" aria-hidden="true">${definitions()}${landscape()}
  ${sites
    .map(([x, y, key, fav], i) => {
      const selected = i === active,
        lot = lots[i],
        job = queue[indexOfJob(i)];
      const art = job
        ? '<path stroke="#60391f" stroke-width="7" fill="none" d="M-48 4v-51M45 3v-50M0 22v-52m-51-13L0-24l48-21M-46-39L0 17l45-59"/>' +
          use('log', -31, 10, 0.78) +
          use('crate', 18, 20, 0.93) +
          use('banner', -48, -51, 0.62)
        : lot
          ? structure(lot.type, lot.lv)
          : '';
      return `<g transform="translate(${x} ${y})" class="plot-lot">
     ${shadow(4, 11, 101, 57)}
     <path d="M-107-2l105-57L105-2V9L0 66-107 8Z" fill="#86562c" stroke="#6b4c29" stroke-width="2"/>
     <path d="M-107-2l107-57L106-2 0 55Z" fill="${lot ? 'url(#gkp-sand)' : selected ? '#c5bf5e' : 'url(#gkp-grass)'}" stroke="${selected ? '#fff589' : '#eec37f'}" stroke-width="${selected ? 7 : 4}"/>
     <path d="M-96-1l96-50L95-1 0 49Z" fill="url(#gkp-meadow)" stroke="${selected ? '#fffaaf' : '#675129'}" stroke-width="2.8" stroke-dasharray="8 5"/>
     ${use('brush', -76, 2, 0.56)}${use('flowers', 60, 15, 0.9)}${use('rock', 67, -4, 0.48)}
     ${selected ? '<ellipse cy="-7" rx="112" ry="94" fill="url(#gkp-glow)" opacity=".73"/>' : ''}
     ${art || use('crate', -58, -6, 0.6) + use('log', 63, 2, 0.47)}
    </g>`;
    })
    .join('')}</svg>`;
    const controls = sites
      .map(([x, y, title, fav], i) => {
        const lot = lots[i],
          j = indexOfJob(i),
          job = queue[j];
        const label = job
          ? icon('hammer', 14) +
            '<span data-plot-eta="' +
            i +
            '">' +
            (j ? '#' + (j + 1) : timeLeft(job) + 's') +
            '</span>'
          : lot
            ? mark(lot.type, 14) + lot.lv
            : mark(fav, 17) + icon('plus', 14);
        const desc = `${title} · ${job ? 'Im Bau · ' + name(job.type) : lot ? name(lot.type) + ' · ' + value(lot.type, output(lots, i)) : siteBonus(i)}`;
        const route =
          links(active).includes(i) &&
          (selectedType === 'gold' || (yields.includes(selectedType) && lot?.type === 'gold'));
        return cmd(
          'plot:focus.' + i,
          '<span>' + label + '</span>',
          'plot-target' +
            (i === active ? ' chosen' : '') +
            (job ? ' pending' : lot ? ' occupied' : '') +
            (route ? ' linked' : ''),
          desc,
          false,
          `style="left:${x / 9.6}%;top:${y / 6.72}%" aria-pressed="${i === active}"`,
        );
      })
      .join('');
    return `<div class="plot-map">${svg}${controls}</div>`;
  }

  const constraints = (i, k) => {
    if (noSpace(i, k)) return 'Es fehlt Wohnraum für die Bewohner. Baue zuerst an anderer Stelle Wohnplätze.';
    if (s.plots.queue.length >= 3) return 'Alle drei Bauaufträge sind vergeben.';
    return '';
  };
  const clock = (job) => `<span data-plot-eta="${job.site}">${timeLeft(job)}s</span>`;
  function queueBar() {
    const q = s.plots.queue;
    if (!q.length)
      return `<div class="plot-hint">${icon('hammer', 18)}<span>${plotsCount() === 8 ? 'Wähle eine Anlage für den Ausbau oder einen Wechsel der Bauart.' : 'Wähle einen Platz und eine Bauart. Du kannst drei Aufträge einreihen.'}</span></div>`;
    return `<div class="plot-orders">${q.map((j, n) => cmd('plot:focus.' + j.site, mark(j.type, 17) + '<span>' + name(j.type) + '</span>' + (n === 0 ? clock(j) : '<small>#' + (n + 1) + '</small>'), 'plot-order', sites[j.site][2] + ' · ' + name(j.type) + ' · ' + (n === 0 ? 'im Bau' : 'wartet'))).join('')}</div>`;
  }
  const buildingIcon = (type, lv) =>
    `<svg viewBox="-101 -121 202 175" aria-hidden="true">${structure(type, lv)}</svg>`;
  function construction(i, j) {
    const job = s.plots.queue[j];
    const { lv, type } = job;
    const total = time(type, lv) * 1000;
    const cost = price(type, lv);
    return `<div class="plot-building">
   <div>${buildingIcon(type, lv)}<div><div class="kicker">${j ? 'Wartet · Auftrag ' + (j + 1) : 'Im Bau · ' + clock(job)}</div>
   <strong>${name(type)} · Stufe ${lv}</strong></div></div>
   ${j ? '' : meter(total - job.left, total, 'plot-clock')}
   <p>${j ? 'Die Bauleute beginnen mit diesem Auftrag in <b data-plot-wait="' + j + '">' + Math.ceil(s.plots.queue.slice(0, j).reduce((a, v) => a + v.left, 0) / 1000) + 's</b>.' : 'Deine Bauleute arbeiten unabhängig vom Ausbau der Hauptgebäude.'}</p>
   <div>Erstattung bei Abbruch</div>${bundle(cost)}
   ${line(btn('plot:cancel.' + i, 'Auftrag abbrechen'))}</div>`;
  }
  function choice(i, type, mode) {
    return `<div class="plot-choice">${types
      .filter((k) => mode !== 'replace' || k !== s.plots.lots[i].type)
      .map((k) => {
        const selected = k === type;
        const preview = change(i, k);
        const className =
          'plot-choice-item' + (selected ? ' selected' : '') + (k === sites[i][3] ? ' suited' : '');
        return cmd(
          'plot:pick.' + i + '.' + k,
          mark(k, 20) + `<span>${name(k)}<small>${compact(k, preview.net)}</small></span>`,
          className,
          '',
          false,
          `aria-pressed="${selected}"`,
        );
      })
      .join('')}
  ${mode === 'replace' ? btn('plot:focus.' + i, 'Zurück', 'subtle') : cmd('open:city', icon('users', 18) + ' Einwohner', 'plot-census')}
  </div>`;
  }
  function summary(i, planned) {
    const lot = s.plots.lots[i];
    const neighbors = links(i).map((n) => sites[n][2]);
    const tip =
      planned === 'gold'
        ? `${neighbors[0]} und ${neighbors[1]} profitieren vom Handel. Sie liefern 25 % mehr Holz, ${goods.iron} oder Nahrung. Der Bonus gilt einmal je Platz.`
        : planned === 'housing'
          ? `${cityPop()} von ${cityCapacity()} Wohnplätzen sind belegt. Freie Plätze ermöglichen Zuzug.`
          : planned === 'gate'
            ? 'Das Tor hält in jeder Schlacht mehr Schaden aus.'
            : planned === 'mood'
              ? 'Gute Stimmung beschleunigt das Wachstum deiner Stadt.'
              : `Handel mit einem Nachbarplatz erhöht den Ertrag um 25 %.`;
    return `<div class="plot-building">
   <div>${buildingIcon(lot.type, lot.lv)}<div><div class="kicker">Stufe ${lot.lv} / ${cap()}</div>
    <strong>${name(lot.type)}</strong>
    <div>${value(lot.type, output(s.plots.lots, i))}</div></div></div>
    <p>${tip}</p></div>`;
  }
  function purchase(i, type, mode) {
    const lot = s.plots.lots[i];
    const { lv, delta, net, market, replace } = change(i, type);
    const old = lot && !replace;
    const atMax = lv > cap();
    const choiceMade = mode === 'verify';
    const cost = price(type, lv);
    const reason = constraints(i, type);
    const can = canPay(cost);
    const target = replace && !choiceMade ? 'verify' : 'build';
    const label = replace ? (choiceMade ? 'Umbau bestätigen' : 'Umbau prüfen') : old ? 'Ausbauen' : 'Bauen';
    const confirm = choiceMade
      ? `<div class="plot-replacement">
    <strong>${name(lot.type)} (Stufe ${lot.lv}) ersetzen?</strong><p>${name(type)} beginnt bei Stufe 1. Nach dem Umbau bekommst du die Hälfte der alten Baukosten zurück.</p>
    ${bundle(rebate(lot))}</div>`
      : '';
    const gainLabel = old ? 'Stufe ' + lv + ' · ' + value(type, net) : value(type, net);
    const details =
      type === 'gold' && !old
        ? `+25 % für ${goods.iron}, Holz oder Nahrung auf den beiden blau markierten Plätzen. Gilt einmal je Platz.`
        : market
          ? 'Enthält +25 % durch den Handel nebenan.'
          : '';
    const extra = Object.entries(delta)
      .filter(([k]) => k !== type)
      .map(([k, v]) => `<b class="${v < 0 ? 'danger' : ''}">${value(k, v)}</b>`)
      .join('');
    return `${confirm}<div class="plot-deal" data-plot-buy="${type}" data-plot-lv="${lv}" data-plot-affordable="${can}">
   ${
     atMax
       ? `<span class="plot-limit">${s.era === 3 ? 'Vollständig ausgebaut.' : 'Nächste Stufe ab ' + eras[s.era + 1].name + '.'}</span>`
       : `
    <span class="plot-delta">${old ? '' : '<span class="plot-preview">' + buildingIcon(type, lv) + '</span>'}<strong>${old ? '' : '<span class="plot-label">' + name(type) + '</span>'}${gainLabel}</strong>
    <span>${icon('timer', 15)} ${time(type, lv)}s</span></span>
    ${extra ? '<small class="plot-side-effects">' + extra + '</small>' : ''}
    ${details ? '<small>' + details + '</small>' : ''}
    <div class="plot-cost">${bundle(cost, true)}${primary('plot:' + target + '.' + i + '.' + type, label, !!reason || !can)}</div>
    ${reason || !can ? ' <small class="plot-warning">' + (reason || 'Dir fehlen Rohstoffe.') + '</small>' : ''}`
   }
   </div>
   ${choiceMade ? line(btn('plot:focus.' + i, 'Alte Anlage behalten')) : old ? line(btn('plot:replace.' + i, 'Bauart wechseln', 'subtle') + btn('open:city', 'Einwohner')) : ''}`;
  }
  function sidebar(i, type, mode) {
    const slot = sites[i],
      j = indexOfJob(i),
      old = s.plots.lots[i];
    const header = `<div class="plot-location"><div><div class="kicker">Platz ${i + 1} von 8</div><strong>${slot[2]}</strong></div>
   <span>${mark(slot[3])} ${siteBonus(i)}</span></div>`;
    if (j !== -1) return header + construction(i, j);
    const overview =
      !old || mode === 'replace' ? choice(i, type, mode) : mode === 'verify' ? '' : summary(i, type);
    return header + overview + purchase(i, type, mode);
  }
  function panel(id = '') {
    const { i, type, mode } = selection(id);
    const stats = types
      .filter((k) => bonus(k) > 0)
      .map((k) => `<span data-tip="${value(k, bonus(k))}">${mark(k, 16)} +${bonus(k)}</span>`)
      .join('');
    return [
      'Bauviertel',
      'tools',
      `<div class="plots-content">
   <div class="plot-stage">
    <div class="plot-meta"><strong>${plotsSummary()}</strong><div>${bundle({ gold: s.res.gold, wood: s.res.wood, iron: s.res.iron })}</div></div>
    ${plotMap(i, s.plots.queue[indexOfJob(i)]?.type || type)}${queueBar()}
   </div>
   <div class="plot-sidebar">${sidebar(i, type, mode)}</div>
   ${stats ? `<div class="plot-stats"><span>Viertelbonus</span>${stats}<small>Vor Forschung und Berufen</small></div>` : ''}
   </div>`,
      'plot-dialog',
    ];
  }
  function live() {
    const board = document.querySelector('.plots-content');
    if (!board) return;
    const cur = s.plots.queue[0];
    const currentMarker = board.querySelector('.plot-order [data-plot-eta]');
    if ((cur && String(cur.site) !== currentMarker?.dataset.plotEta) || (!cur && currentMarker)) {
      renderDialog();
      return;
    }
    if (cur) {
      board.querySelectorAll('[data-plot-eta="' + cur.site + '"]').forEach((el) => {
        el.textContent = timeLeft(cur) + 's';
      });
      const wait = board.querySelector('[data-plot-wait]');
      if (wait)
        wait.textContent =
          Math.ceil(
            s.plots.queue.slice(0, Number(wait.dataset.plotWait)).reduce((a, v) => a + v.left, 0) / 1000,
          ) + 's';
      const bar = board.querySelector('.plot-clock i');
      if (bar) bar.style.width = 100 * (1 - cur.left / (time(cur.type, cur.lv) * 1000)) + '%';
    }
    const offer = board.querySelector('[data-plot-buy]');
    if (
      offer &&
      String(canPay(price(offer.dataset.plotBuy, Number(offer.dataset.plotLv)))) !== offer.dataset.plotAffordable
    ) {
      renderDialog();
      return;
    }
    const res = bundle({ gold: s.res.gold, wood: s.res.wood, iron: s.res.iron });
    if (board.dataset.stock !== res) {
      board.dataset.stock = res;
      board.querySelector('.plot-meta>div').innerHTML = res;
    }
  }
  return { blank, valid, tick, bonus, act, panel, live };
})();
function plotsBlank() {
  return plotVillage.blank();
}
function plotsValid(data) {
  return plotVillage.valid(data);
}
function plotsNextMs() {
  return s.plots.queue[0]?.left ?? Infinity;
}
function plotsTick(ms) {
  return plotVillage.tick(ms);
}
function plotsCount() {
  return s.plots.lots.filter(Boolean).length;
}
function plotsSummary() {
  return plotsCount() + ' / 8 belegt';
}
function plotsPanel(id = '') {
  return plotVillage.panel(id);
}
function plotsAct(k) {
  return plotVillage.act(k);
}
function plotsRefresh() {
  plotVillage.live();
}
function cityPlotBonus(key) {
  return plotVillage.bonus(key);
}
