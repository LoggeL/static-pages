import { flag, h, metres, pct, show, text } from './dom.js';

const CSS = `
.hb-force { position: absolute; left: 50%; top: 11.6em; transform: translateX(-50%); width: max-content; max-width: 46%; padding: .1em .65em; background: rgba(4,6,9,.58); font-size: 1.08em; text-align: center; text-wrap: balance; transition: opacity .4s; }
.hb-force.is-off { opacity: 0; }
.hb-force.is-warn { color: var(--amber); }
.hb-force.is-crit { color: var(--red); }
[data-mode=walk] .hb-force, [data-mode=fighter] .hb-force, .has-damage .hb-force { display: none; }
@media (max-height: 560px), (max-width: 900px) { .hb-force { top: 9.4em; max-width: 60%; } }`;

const NB = '\u00a0', FROM = ['vom Bug', 'vom Heck', 'von Backbord', 'von Steuerbord'], SIDE = ['Bug', 'Heck', 'Backbord', 'Steuerbord'], KEY = ['5', '6', '7', '8'];
const s = (t) => `${Math.max(1, Math.ceil(t))}${NB}s`, from = (R) => (R.side >= 0 ? ` ${FROM[R.side]}` : '');

/** What the bridge says about Hazards.report(ship): force and state to [text, level]. R: { t seconds, k 0..1, side, dist } */
export const REPORT = {
  air: {
    near: (R) => [`Obere Atmosphäre ${metres(Math.max(0, R.dist))} unter dir`],
    in: (R) => [`Atmosphäre, Dichte ${pct(R.k)}: Schilde schwinden, zieh nach oben`, R.k > .3 ? 'crit' : 'warn'],
    sink: () => ['Atmosphäre: Der Antrieb hält das Schiff nicht mehr', 'crit'],
  },
  stream: {
    miss: (R) => [`Felsstrom quert in ${s(R.t)} das Feld`],
    stream: (R) => [`Felsstrom in ${s(R.t)}${from(R)}: ausweichen oder hinter einen großen Felsen`, 'warn'],
    inside: (R) => [`Im Felsstrom${from(R)}: quer zur Strömung hinaus`, 'crit'],
    dust: (R) => [`Ringstaub zehrt am Schild ${SIDE[R.side]}: unter 80${NB}m/s bleiben`, 'warn'],
    limit: () => [`Ringstaub: Ab 80${NB}m/s leiden die Schilde`],
  },
  storm: {
    bolt: (R) => [`Blitz in ${s(R.t)} auf dein Schiff: Energie von den Schilden nehmen`, 'warn'],
    gas: (R) => [`Im Gas: Zielsuche reicht nur ${pct(R.k)} so weit`],
  },
  derelict: {
    hulk: (R) => [`Wrack mit scharfer Munition, ${metres(R.dist)}: Abstand halten`],
    chain: () => ['Wrack brennt und explodiert gleich', 'crit'],
  },
  lava: {
    burstNear: (R) => [`Glutbrocken bricht in ${s(R.t)} auf, ${metres(R.dist)}${from(R)}`],
    burst: (R) => [`Glutbrocken bricht in ${s(R.t)} auf, ${metres(R.dist)}${from(R)}: weg hier`, 'crit'],
    hot: () => ['Glühender Fels heizt Schild und Rumpf auf', 'warn'],
  },
  hole: {
    pull: (R) => [`Schwerkraft ${pct(R.k)} des Schubs, Rückkehr noch möglich`, R.k > .5 ? 'warn' : undefined],
    disc: (R) => [`Glühende Scheibe heizt den Schild auf, Schwerkraft ${pct(R.k)} des Schubs`, 'warn'],
    late: (R) => [`Schwerkraft ${pct(R.k)} des Schubs: sofort abdrehen, sonst keine Rückkehr`, 'crit'],
    lost: () => ['Zu tief gefallen: keine Rückkehr aus eigener Kraft', 'crit'],
  },
  jets: {
    gust: (R) => [`Böe in ${s(R.t)}${from(R)}: starke Schildseite in den Wind`, 'warn'],
    geyser: (R) => [`Geysir bläst in ${s(R.t)}${from(R)}: starke Schildseite in den Wind`, 'warn'],
    blown: (R) => [`Eis und Gas${from(R)}: Schild ${SIDE[R.side]} verstärken (${KEY[R.side]})`, 'warn'],
    hidden: () => ['Dichtes Gas verbirgt dich vor der Zielsuche'],
  },
  flare: {
    warn: (R) => [`Strahlungsausbruch in ${s(R.t)}${from(R)}: in den Schatten oder Seite verstärken (${KEY[R.side]})`, 'warn'],
    safe: (R) => [`Strahlungsausbruch in ${s(R.t)}: Du stehst im Schatten`],
    burn: (R) => [`Strahlung trifft ${SIDE[R.side]}`, 'crit'],
    shade: () => ['Im Schatten, die Strahlung geht vorbei'],
  },
};

/** One calm line about the surroundings, below the one of the stations. */
export class ForceLine {
  constructor(ui) { ui.addStyle('hazards', CSS); this.node = h('p', { class: 'hb-force is-off', role: 'status' }); ui.layer.append(this.node); show(this.node, false); }
  /** R from Hazards.report(), null fades the line out. */
  set(R) { const x = R && REPORT[R.type][R.state](R); flag(this.node, 'is-off', !x); if (!x) return; text(this.node, x[0]); flag(this.node, 'is-warn', x[1] === 'warn'); flag(this.node, 'is-crit', x[1] === 'crit'); show(this.node, true); }
  reset() { this.set(null); show(this.node, false); }
}
