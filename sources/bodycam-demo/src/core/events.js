export class Events {
  constructor() { this.map = new Map(); }
  on(name, fn) {
    if (!this.map.has(name)) this.map.set(name, []);
    this.map.get(name).push(fn);
    return () => this.off(name, fn);
  }
  off(name, fn) {
    const list = this.map.get(name);
    if (list) { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); }
  }
  emit(name, payload) {
    const list = this.map.get(name);
    if (!list) return;
    for (const fn of list.slice()) fn(payload);
  }
  clear() { this.map.clear(); }
}
