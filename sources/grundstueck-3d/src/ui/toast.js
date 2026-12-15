// Kurzmeldungen, Vollbild-Fehler und der Dauerhinweis bei fehlendem Speicher.

export const $ = (id) => document.getElementById(id);
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let timer = 0;
let introTimer = null;

export function toast(text, ms = 2600, warn = false, action = null) {
  const el = $('toast'), btn = $('toast-act');
  $('toast-text').textContent = text;
  btn.hidden = !action;
  if (action) { btn.textContent = action.label; btn.onclick = () => { el.classList.remove('show'); action.fn(); }; }
  el.classList.toggle('warn', warn);
  el.classList.toggle('act', !!action);
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), ms);
}

function hideToast() { $('toast').classList.remove('show'); }

// Der Starthinweis verschwindet, sobald der Nutzer weiterklickt; jede neuere Meldung bleibt stehen.
export function introToast(text, ms) { toast(text, ms); introTimer = timer; }
export function dismissIntro() { if (introTimer === timer) hideToast(); }

export function showFatal(title, detail) {
  $('fatal-title').textContent = title;
  $('fatal-text').textContent = detail;
  $('fatal').hidden = false;
  $('fatal-reload').onclick = () => location.reload();
}

const storageProblems = new Map();
export function storageProblem(kind, err, text) {
  console.error(`Speicher (${kind}):`, err);
  storageProblems.set(kind, text);
  const el = $('storage-note');
  el.textContent = [...storageProblems.values()].join(' ');
  el.hidden = false;
}
