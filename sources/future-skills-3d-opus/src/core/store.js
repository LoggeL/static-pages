// Gemeinsamer Zustand der Präsentation (Wahl der Jury, Prototyp, …).
// Persistiert pro Browser in localStorage – darf fehlen (privates Fenster).
const KEY = 'fs3d-opus-v1';

function load() {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function createStore() {
  let data = load();
  const subs = new Map();

  const save = () => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ohne Speicher weiterarbeiten */
    }
  };
  const emit = (key, value) => {
    (subs.get(key) || []).forEach((fn) => {
      try {
        fn(value);
      } catch (e) {
        console.error(e);
      }
    });
    (subs.get('*') || []).forEach((fn) => fn(key, value));
  };

  return {
    get(key, fallback) {
      return data[key] === undefined ? fallback : data[key];
    },
    has(key) {
      return data[key] !== undefined && data[key] !== null;
    },
    set(key, value) {
      data[key] = value;
      save();
      emit(key, value);
    },
    on(key, fn) {
      if (!subs.has(key)) subs.set(key, []);
      subs.get(key).push(fn);
      return () => {
        const list = subs.get(key) || [];
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
      };
    },
    clear() {
      const keys = Object.keys(data);
      data = {};
      save();
      keys.forEach((k) => emit(k, undefined));
    },
    snapshot() {
      return { ...data };
    },
  };
}
