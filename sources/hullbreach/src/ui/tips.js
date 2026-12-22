import { h } from './dom.js';

/** Text with keys in square brackets becomes text with key caps. */
export const rich = (s) => s.split(/(\[[^\]]+\][.,:;]?)/).filter((x) => x !== '').map((x) => {
  const m = /^\[([^\]]+)\](.?)$/.exec(x); if (!m) return x; const k = h('kbd', null, m[1]);
  return m[2] ? h('span', { class: 'hb-nowrap' }, k, m[2]) : k;   // punctuation stays with its key
});

/** Every statement here is checked against the simulation, see tools/shield-test.mjs --tactics. */
export const TIPS = [
  ['Torpedos', 'Torpedos lenken selbst', 'Wähl mit [T] ein Ziel und drück [H]. Zielen musst du nicht. Für 1,8 km braucht ein Torpedo gut sieben Sekunden, die Zeit läuft neben ihm und in der Waffenliste mit.'],
  ['Torpedos', 'Nie allein losschicken', 'Kreuzer und Schlachtschiffe schießen einen einzelnen Torpedo fast immer ab. Drück [G] und sofort danach [H]: Die Raketen sind schneller, beschäftigen die Abwehr und der Torpedo kommt durch.'],
  ['Torpedos', 'Erst der Schild, dann der Torpedo', 'An einem stehenden Schild verpufft der Torpedo. Warte, bis am Ziel „Schild offen“ steht. Dann reißt er das größte Loch von allen Waffen.'],
  ['Raketen', 'Raketen brechen Schilde', '[G] startet eine Salve. Jede Rakete zieht dem Schild fast doppelt so viel ab wie eine schwere Granate. Deine Geschütze geben der Seite danach den Rest.'],
  ['Schilde', 'Vier Seiten, vier Schilde', 'Bug, Heck, Backbord und Steuerbord laden getrennt. Getroffen wird die Seite, aus deren Richtung der Schuss kommt.'],
  ['Schilde', 'Dreh die frische Seite hin', 'Ist eine Schildseite gebrochen, wende mit [A] oder [D] und zeig dem Gegner eine andere. Die offene Seite braucht einige Sekunden, bis sie wieder steht.'],
  ['Schilde', 'Verstärk die bedrohte Seite', '[5] Bug, [6] Heck, [7] Backbord, [8] Steuerbord. Die gewählte Seite lädt bis 140 %, die anderen geben dafür Ladung ab. Noch einmal drücken verteilt wieder gleichmäßig.'],
  ['Energie', 'Sechs Punkte für drei Systeme', '[←] Schilde, [↑] Antrieb, [→] Waffen, [↓] gleichmäßig. Unter Beschuss auf die Schilde, zum Aufschließen auf den Antrieb, bei offenem Gegner auf die Waffen.'],
  ['Energie', 'Waffenenergie schützt auch', 'Mit mehr Energie auf den Waffen feuert auch deine Nahbereichsabwehr schneller. Das hilft, wenn viele Raketen anfliegen.'],
  ['Geschütze', 'Der orange Kreis ist der Vorhalt', 'Granaten brauchen Sekunden bis zum Ziel. Ziel auf den Kreis vor dem Gegner, nicht auf das Schiff. Mit der rechten Maustaste holst du ihn näher heran.'],
  ['Geschütze', 'Nur eine Waffengruppe führst du selbst', 'Mit [1] bis [4] wählst du sie aus. Alle anderen feuern von allein auf dein Ziel, sobald es in Reichweite ist.'],
  ['Geschütze', 'Railguns gehen durch den Schild', 'Ein Teil ihrer Wucht kommt auch bei vollem Schild im Rumpf an. Gegen Schiffe, die sich einigeln, sind sie die beste Wahl.'],
  ['Schaden', 'Feuer erstickt ohne Luft', 'Öffne mit [Tab] die Schadensabwehr und entlüfte den brennenden Raum. Verschließ ihn wieder, bevor der Besatzung die Luft ausgeht.'],
  ['Schaden', 'Abstand von sterbenden Schiffen', 'Meldet ein Gegner „Reaktor kritisch“, bleiben neun Sekunden bis zur Explosion. Dreh ab und gib Energie auf den Antrieb.'],
  ['Flug', 'Treiben und weiterschießen', 'Ohne Flughilfe [X] behält das Schiff seine Fahrt. Du kannst dich drehen und dem Gegner im Vorbeiflug die stärkste Seite zeigen.'],
  ['Jäger', 'Unter dem Schild hindurch', 'Flieg mit [V] selbst einen Jäger. Dicht am Rumpf bist du schon innerhalb des Schilds, und deine Schüsse treffen direkt.'],
];

/** How to fight with each class. */
export const PLANS = {
  corvette: ['Klein und schnell, aber dünnhäutig', ['Energie auf den Antrieb [↑] und in Bewegung bleiben. Einen Schlagabtausch mit Größeren überlebst du nicht.', 'Gegen andere Korvetten genügt ein einzelner Torpedo [H], sobald eine Schildseite offen ist.', 'Gegen Größere: Lass deine Verbündeten den Schild brechen und schieß dann [G] und sofort danach [H].']],
  destroyer: ['Raketenschiff', ['Eröffne mit einer Salve [G]. Mit einem Torpedo [H] gleich danach bricht sie die Schildseite eines Zerstörers.', 'Die Railguns [1] wirken auch durch einen stehenden Schild.', 'Halt gut 1,5 km Abstand und zieh weg [↑], wenn dein Bugschild fällt.']],
  cruiser: ['Kann alles, braucht aber Reihenfolge', ['Hauptbatterie [1] und Geschütze auf eine Schildseite, bis sie bricht.', 'Bei „Schild offen“ sofort [G], dann [H].', 'Danach Energie auf die Schilde [←] und die frische Seite zeigen, bis die Torpedos nachgeladen sind.']],
  carrier: ['Kämpft mit der Staffel', ['Starte mit [J] früh und oft. Die Bomber tragen Torpedos, du selbst hast keine Rohre.', 'Bleib weit weg, bei knapp 3 km, und lass die Begleiter vorn.', 'Kommt jemand durch: Staffel mit [K] auf Geleit und Energie auf die Schilde [←].']],
  battleship: ['Langsam und schwer zu stoppen', ['Eine halbe Drehung dauert fast eine halbe Minute. Verstärk lieber die bedrohte Seite mit [5] bis [8].', 'Zeig die Breitseite, damit alle Türme feuern können.', 'Heb die Torpedos für große Gegner auf und schieß sie nur zusammen mit Raketen: [G], dann [H].']],
};

export function tacticsPanel(kind, ship, onBack) {
  const groups = new Map(); for (const [g, t, d] of TIPS) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push([t, d]); }
  const plan = PLANS[ship];
  return h('section', { class: 'hb-panel hb-tactics', role: 'dialog', 'aria-label': 'Taktik' }, h('h2', null, 'Taktik'),
    h('div', { class: 'hb-tactics-body', tabindex: '0' },
      plan && h('div', { class: 'hb-plan-card' }, h('h3', null, `${kind}: ${plan[0]}`), h('ol', null, plan[1].map((s) => h('li', null, h('span', null, ...rich(s)))))),
      h('div', { class: 'hb-tactics-grid' }, [...groups].map(([g, list]) => h('div', null, h('h3', null, g), list.map(([t, d]) => h('div', { class: 'hb-tip' }, h('strong', null, t), h('p', null, ...rich(d)))))))),
    h('button', { type: 'button', class: 'hb-btn', onclick: onBack }, 'Zurück'));
}
