# Regieanleitung für eine Station

Die Seite ist ein begehbares **Papiertheater** der Villa Falkenstein (Sommerstück „Creepshow“, Kolpingtheater Ramsen). Jede Station ist eine Bühne mit goldenem Rahmen und Samtvorhang, darunter Regieknöpfe und ein Programmzettel. Anspruch: **wunderschön, detailreich, witzig, verspielt** – wie ein liebevoll gebautes Klapptheater, das auf Berührung lebendig wird.

## Deine Dateien (nur diese anfassen)

`src/stations/<ordner>/`

| Datei | Inhalt |
|---|---|
| `meta.json` | Texte für Kopf und Programmzettel |
| `scene.html` | Bühnenbild: genau ein `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">` |
| `regie.html` | Knöpfe unter der Bühne |
| `style.css` | Nur Regeln, die mit `#<id>` beginnen (Keyframes mit Präfix `<id>-`) |
| `script.js` | `CS.station('<id>', { init, enter, leave, demo })` |

Kern (`src/core/*`) und andere Stationen **nicht** ändern. Fehlt dir etwas im Kern, baue es in deiner Station und erwähne es im Bericht.

### meta.json

```json
{
  "id": "s3", "nr": 3, "akt": 1,
  "raum": "Die Eingangshalle",
  "titel": "Ein Unfall unter Kristall",
  "szenen": "Szenen 5 · 6 · 8",
  "farbe": "#f0c04a",
  "anleitung": "Ein Satz, was man tun kann.",
  "teaser": "2–4 Sätze, die die Szene erzählen (erster Buchstabe wird als Initiale gesetzt).",
  "drusilla": "1–2 Sätze Kommentar der Hausgeist-Erzählerin Drusilla: trocken, vornehm, schwarzhumorig.",
  "zitate": [{ "wer": "Wilson", "text": "kurzes Originalzitat" }],
  "technik": [{ "art": "Licht", "text": "Q24" }, { "art": "Ton", "text": "Klingel" }, { "art": "Requisite", "text": "Klemmbrett" }]
}
```
`art` ist `Licht`, `Ton`, `Requisite` oder `Technik`. Nimm die echten Angaben aus dem Regiebuch (6–10 Stück). 2–3 Zitate.

## Bühne

- Koordinaten 1600 × 1000. Auf dem Desktop ist alles sichtbar, auf dem Handy ist die Bühne **quadratisch** und zeigt nur **x 300–1300**.
- **Alle Figuren, wichtigen Objekte, klickbaren Dinge und Schilder zwischen x 320 und 1280.** Außerhalb nur Kulisse (aber auch die schön ausgestalten).
- Oben verdeckt der Volant etwa y 0–70, seitlich der Vorhang je x 0–90, unten die Rampenlichter ein paar Pixel.
- Füße der Figuren etwa bei y 860–940. Erwachsene sind bei `data-s="1"` rund 420 hoch; üblich sind 0.9–1.2.
- Baue in **Ebenen**: Hintergrund (Wand/Himmel, Verläufe, Muster) → Mittelgrund (Möbel, Architektur) → Figuren → Vordergrund (Requisiten, Schatten, Nebel). Warme Lichtquellen als radiale Verläufe, Kerzenflammen mit Klasse `cs-flamme`. Details lohnen sich: Tapetenmuster, Spinnweben, Maus in der Ecke, wackelnde Dinge, kleine Easter Eggs zum Anklicken.
- **Alle SVG-IDs mit Stationspräfix** (`s3-wand`, `s3-glanz`), sonst kollidieren Verläufe.
- Keine teuren SVG-Filter auf bewegten Elementen (Glühen per Verlauf statt `feGaussianBlur`).
- Palette: dunkles Aubergine `#23102f`, Samtrot `#6b1238`, Gold `#d9a94e`/`#f7dc96`, Geistergrün `#9df0c8`, Pergament `#f1e4c6`, dazu deine Stationsfarbe. Nicht zu düster: Figuren müssen klar vor dem Hintergrund stehen.

## Figuren (aus dem Fundus, nicht selbst zeichnen)

```html
<g data-figur="lucy" data-id="lucy" data-x="900" data-y="900" data-s="1.05" data-mood="boese"
   data-kostuem="bad" data-arm-l="0" data-arm-r="120" data-halt-r="faecher" data-flip></g>
```
`<g data-figur>` leer lassen; die Engine zeichnet hinein und setzt `style.transform` – deshalb **kein** `transform`-Attribut auf diesem `<g>` (zum Gruppieren außen ein eigenes `<g>`). Ursprung = zwischen den Füßen.

- Rollen: `drusilla clara mia schniebli adrian bruno karl suzie emil felia fiona viktor wilson jacques graf lucy heideltraut motte iset diener dienerin bote portrait1 portrait2 kuschel` (kuschel = Captain Kuschel, Plüschhase, ca. 230 hoch)
- Kostüme: clara `nacht|aegypten`, mia `nacht`, adrian `zombie`, graf `nacht`, lucy `bad`, iset `mumie`
- Stimmungen: `neutral froh boese wut schreck staunen traurig sorge lieb schlaf schlau ko`
- Armwinkel in Grad: 0 hängt, 90 waagerecht nach außen, 160 hoch. `l`/`r` = links/rechts aus Zuschauersicht (ohne flip).
- In der Hand (`data-halt-l/r`): `degen stock gehstock pfanne messer feder faecher koffer kerze kanuele kaese urkunde zigarre klemmbrett loeffel recorder fackel sack seil hammer karte tablett`
- Figuren liegen/hängen lassen: `ctx.bewege(fig, {rot: 90, ...})` (dreht um die Füße).
- CSS-Klassen auf der Figur: `tanzt`, `zittert`, `geht`.
- Büsten/Porträts: Figur in ein `<g>` mit `<clipPath>` setzen (Kopf liegt etwa bei y −340, Radius 62).

## Engine-API (`ctx`)

```
ctx.root, ctx.stage, ctx.svg, ctx.$(sel), ctx.$$(sel), ctx.ruhig (prefers-reduced-motion), ctx.sichtbar
ctx.el(id)                      // data-id, data-figur oder CSS-Selektor innerhalb der Station
ctx.neueFigur(elternG, 'mia', {x, y, s, mood})   // gibt das <g> zurück
ctx.mood(f, 'froh'); ctx.arm(f, 'r', 140); ctx.halt(f, 'r', 'degen'); ctx.kostuem(f, 'nacht'); ctx.flip(f, true)
ctx.pos(f)                      // {x,y,s,rot}
await ctx.bewege(f, {x, y, s, rot}, ms, kurve)   // Figur ODER beliebiges <g> ohne transform-Attribut (nutzt style.transform)
await ctx.geh(f, x, ms)         // mit Wippschritt
await ctx.say(f, 'Text', {art:'sprechen'|'rufen'|'fluestern'|'denken'|'geist', ms, bleibt, wer})
                                 // f darf auch ein beliebiges SVG-Element sein (dann `wer` angeben)
ctx.hush(); ctx.status('Zeile unter den Knöpfen')
ctx.ton(name)   // donner blitz klingel zap ko boom plopp kling quietsch knarren fanfare spieluhr mhm schnapp
                // katze applaus trommel whoosh kichern gong tropfen klick degen dampf herz
ctx.fx.blitz(farbe?); ctx.fx.beben(px, ms); ctx.fx.funken(x,y,{n,farbe,kraft}); ctx.fx.konfetti(x,y,{n,farben})
ctx.fx.rauch(x,y,{n,farbe,r,dauer}); ctx.fx.steigen(x,y,{n,farbe,r,breite,dauer,zeichen:'♥'})
ctx.fx.wort(x,y,'KABOOM!',{farbe,schrift,groesse,ms})
ctx.licht('normal'|'nacht'|'rot'|'gruen'|'gold'|'dunkel'); ctx.licht('spot', x, y, radius)
ctx.klick('aktion', (ev, el) => {})   // alle [data-aktion="aktion"]; SVG-Elemente werden tastaturbedienbar (data-label setzen)
ctx.halten('aktion', {start, ende})   // Gedrückthalten (Maus, Touch, Tastatur)
ctx.zeiger(ev)                         // Zeigerposition in Bühnenkoordinaten
ctx.wait(ms) / ctx.later(ms, fn) / ctx.every(ms, fn) / ctx.loop((dt, t) => {}) / ctx.zufall(liste)
ctx.neu()       // bricht alle Abläufe, Timer, Schleifen, Blasen ab (wartende await kehren nie zurück)
ctx.vonVorn()
```
**Wichtig:** Immer `ctx.later/wait/every/loop` statt `setTimeout/setInterval/rAF`. Ereignisse auf `ctx.stage`, `window` oder `document` würden bei „Von vorn“ doppelt gebunden – hänge Listener an Elemente aus `scene.html`/`regie.html` (die werden dabei neu erzeugt). `init` läuft bei „Von vorn“ erneut; Zustand deshalb innerhalb von `init` anlegen (z. B. `ctx.z = {...}`). Wer nach `ctx.neu()` neu startet, muss Dauerschleifen neu anlegen (eigene Funktion `leben(ctx)`).

## Interaktion

- Mindestens **eine große Hauptinteraktion** mit mehreren Stufen, die den Kern der Szene spielbar macht, plus kleine Entdeckungen (anklickbare Details).
- Jede wichtige Aktion hat einen Knopf in `regie.html`: `<button type="button" class="cs-knopf cs-knopf--haupt" data-aktion="hebel">Hebel ziehen!</button>` (genau ein Hauptknopf hervorgehoben; Knöpfe dürfen je nach Stufe per `hidden`/`disabled` wechseln; höchstens ~4 gleichzeitig sichtbar).
- Mehrfaches oder wildes Klicken darf nichts zerschießen: laufende Abläufe mit Sperre oder `ctx.neu()` sauber behandeln.
- Ohne Klick passiert etwas Stimmungsvolles (Atmen, Blinzeln gibt es schon; dazu Flammen, Nebel, kleine Bewegungen). Nach `enter` darf eine kurze Einladung als Sprechblase erscheinen.
- `demo(ctx)` springt **sofort bzw. innerhalb von 1,5 s** in den spektakulärsten Zustand (für Screenshots).
- Der Zustand und nächste Schritt sollen auch ohne Ton verständlich sein (`ctx.status`).

## Regeln

- Reines HTML/CSS/SVG/JS. **Keine Bilddateien, kein PNG/JPG/WebP, kein `<image>`, keine externen Ressourcen oder Bibliotheken.** Keine Emojis als Zeichnung.
- **Keine Namen von Darstellerinnen und Darstellern** – nur Rollennamen.
- **Keine Liedtexte**; Titel der Einspieler dürfen genannt werden.
- Deutsch mit korrekten Umlauten und „Anführungszeichen“. Sprechtexte möglichst aus dem Skript (kurz, Tippfehler stillschweigend korrigieren).
- Comic-Grusel: witzig, nie blutig.

## Prüfen

```bash
node <scratchpad>/preview.mjs <ordner> [--klick aktion1,aktion2] [--warte 1800]
```
Erzeugt `shots/<ordner>/` mit `desktop.png`, `demo.png`, `klick-*.png`, `vonvorn.png`, `mobil.png`, `mobil-demo.png`, `ganz.png` und meldet Konsolenfehler. **Sieh dir die Bilder an** (Read) und bessere nach, bis es wirklich schön ist: nichts abgeschnitten, nichts überlappt unschön, Figuren gut lesbar, auch mobil. Zwei bis vier Runden sind normal.
