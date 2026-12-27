import type { Zone } from '../sandbox/parts';
import type { FreeRow, SandboxView } from '../sandbox/ui';
import { fill, h, setAttr, setText } from './dom';
import { symbol, type GarageIcon } from './sandboxIcons';

export const ZONES: Record<Zone, [string, GarageIcon]> = {
  body: ['Karosserie', 'front'],
  cabin: ['Innenraum', 'cabin'],
  wheels: ['Räder & Bremsen', 'wheel'],
  engine: ['Motorraum', 'engine'],
  timing: ['Zahnriementrieb', 'timing'],
  bottom: ['Unterboden', 'lift'],
  workshop: ['Werkstatt', 'tools'],
};

export const inTray = (row: FreeRow): boolean =>
  row.removed && !row.hinge && row.kind !== 'control' && row.kind !== 'tool' && row.kind !== 'check';

export function actionLabel(row: FreeRow): string {
  const count = row.before.length;
  return count ? `${row.action} mit ${count === 1 ? 'einem weiteren Teil' : count + ' weiteren Teilen'}` : row.action;
}

export function actionIcon(row: FreeRow): GarageIcon {
  if (row.before.length) return 'parts';
  if (row.hinge) return row.removed ? 'chevronDown' : 'chevronUp';
  if (row.kind === 'bolt' || row.kind === 'nut') return 'tools';
  return row.removed ? 'install' : 'remove';
}

export function partIcon(row: FreeRow): GarageIcon {
  if (row.id === 'car.hood') return 'hood';
  if (row.id.startsWith('car.door')) return 'doors';
  if (row.kind === 'bolt' || row.kind === 'nut') return 'bolt';
  return ZONES[row.zone][1];
}

const folded = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').replace(/([aou])e/g, '$1')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ' ');

interface BrowserActions {
  find(id: string): void;
  act(id: string): void;
  parts(): void;
}

/** One persistent list per drawer. Selection, camera moves and animations leave scroll and search intact. */
export class PartBrowser {
  readonly el = h('div', { class: 'sb-browser' });
  private readonly search = h('input', {
    type: 'search', 'aria-label': 'Bauteil suchen', placeholder: 'Suchen', autocomplete: 'off',
    spellcheck: 'false', autocapitalize: 'off', enterkeyhint: 'search',
  });
  private readonly zone = h('select', { 'aria-label': 'Bereich' });
  private readonly choices = new Map<string, HTMLOptionElement>();
  private readonly list = h('div', { class: 'sb-list' });
  private readonly blank = h('div', { class: 'sb-blank' });
  private readonly count = h('span', { class: 'sb-count', 'aria-live': 'polite' });
  private readonly header = h('div', { class: 'sb-filters' },
    h('label', { class: 'sb-search' }, symbol('search'), this.search),
    h('div', { class: 'sb-filterRow' }, h('label', {}, this.zone, symbol('chevronDown')), this.count),
  );
  private readonly groups = new Map<Zone, { el: HTMLElement; count: HTMLElement }>();
  private readonly items = new Map<string, ReturnType<PartBrowser['item']>>();
  private state: SandboxView | null = null;
  private firstMatch: string | null = null;
  private previous = '';

  constructor(private readonly tray: boolean, private readonly actions: BrowserActions) {
    this.el.append(this.header, this.list, this.blank);
    this.zone.append(h('option', { value: '' }, 'Bereiche'));
    this.search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && this.firstMatch && !this.state?.busy) {
        event.preventDefault();
        this.search.blur();
        this.actions.find(this.firstMatch);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if (this.search.value) {
          this.search.value = '';
          this.filter();
        } else this.search.blur();
      }
    });
    this.search.addEventListener('input', () => this.filter());
    this.zone.addEventListener('change', () => this.filter());
    for (const zone of Object.keys(ZONES) as Zone[]) {
      const [title] = ZONES[zone];
      const option = h('option', { value: zone }, title);
      this.zone.append(option);
      this.choices.set(zone, option);
      const count = h('span', {});
      const el = h('section', { class: 'sb-group', 'aria-label': title }, h('h3', {}, title, count));
      this.list.append(el);
      this.groups.set(zone, { el, count });
    }
  }

  focusSearch(): void {
    this.search.focus({ preventScroll: true });
    this.search.select();
  }

  private filter(): void {
    this.list.scrollTop = 0;
    this.previous = '';
    if (this.state) this.render(this.state);
  }

  private item(row: FreeRow) {
    const id = row.id;
    const find = h('button', {
      class: 'sb-partLink', 'data-sb-find': id, title: `${row.label} anzeigen`, onclick: () => this.actions.find(id),
    }, symbol(partIcon(row)), h('span', {}, row.label));
    const direct = h('button', {
      class: 'sb-direct', 'data-sb-act': id, onclick: () => this.actions.act(id),
    });
    const el = h('div', { class: 'sb-part' }, find, direct);
    const terms = folded(row.label + ' ' + ZONES[row.zone][0]);
    this.groups.get(row.zone)!.el.append(el);
    return { el, find, direct, terms };
  }

  render(view: SandboxView): void {
    this.state = view;
    // Hover, camera motion or workshop lights can change without altering a single list entry.
    const key = view.selected + '|' + view.busy + '|' + view.rows.map((r) =>
      `${Number(r.removed)}-${r.before.length}`).join(',');
    if (this.previous === key) return;
    this.previous = key;
    this.firstMatch = null;
    const words = folded(this.search.value).split(/\s+/).filter(Boolean);
    let total = 0;
    let visible = 0;
    const available = new Set<Zone>();
    const matches = new Map<Zone, number>();
    for (const row of view.rows) {
      const stored = inTray(row);
      const item = this.items.get(row.id);
      if (this.tray && !stored) {
        if (item) item.el.hidden = true;
        continue;
      }
      available.add(row.zone);
      total++;
      const entry = item ?? this.item(row);
      if (!item) this.items.set(row.id, entry);
      const { el, find, direct, terms } = entry;
      const match = (!this.zone.value || row.zone === this.zone.value) && words.every((word) => terms.includes(word));
      el.hidden = !match;
      if (!match) continue;

      matches.set(row.zone, (matches.get(row.zone) ?? 0) + 1);
      visible++;
      setAttr(find, 'aria-current', view.selected === row.id ? 'true' : null);
      el.classList.toggle('is-changed', row.removed && !this.tray);
      el.classList.toggle('is-current', view.selected === row.id);
      const label = row.label + ' · ' + actionLabel(row);
      if (direct.title !== label) {
        direct.title = label;
        direct.setAttribute('aria-label', label);
        fill(direct, symbol(actionIcon(row)), row.before.length ? h('small', {}, '+' + row.before.length) : null);
      }
      find.disabled = direct.disabled = view.busy;
    }
    for (const [zone, group] of this.groups) {
      const n = matches.get(zone) ?? 0;
      group.el.hidden = n === 0;
      setText(group.count, String(n));
      this.choices.get(zone)!.disabled = !available.has(zone);
    }
    this.firstMatch = this.list.querySelector<HTMLElement>('.sb-part:not([hidden]) [data-sb-find]')?.dataset.sbFind ?? null;
    setText(this.count, visible === total ? total + (total === 1 ? ' Teil' : ' Teile') : visible + ' von ' + total);
    this.list.hidden = visible === 0;
    this.blank.hidden = visible > 0;
    this.header.hidden = total === 0;
    if (visible) return;
    if (!total) {
      fill(this.blank, symbol('tray'), h('strong', {}, 'Die Ablage ist leer'),
        h('p', {}, 'Sobald du ein Teil ausbaust, kannst du es hier ansehen oder wieder einbauen.'),
        h('button', { class: 'sb-btn', onclick: () => this.actions.parts() }, symbol('parts'), 'Alle Teile'));
    } else {
      fill(this.blank, symbol('search'), h('strong', {}, 'Kein Treffer'),
        h('button', { class: 'sb-btn', onclick: () => {
          this.zone.value = '';
          this.search.value = '';
          this.filter();
        } }, 'Filter löschen'));
    }
  }
}
