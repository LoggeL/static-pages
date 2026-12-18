# Warum steht Lea im Regen?

Eine Gruppenübung zu Design-Thinking-Kompetenz und Innovationskompetenz. Lea, der Werksbus und die Dialoge sind erfunden. Die Sichtprüfung vergleicht zwei feste Augenhöhen im Modell. Ob der Umbau im Alltag hilft, bleibt eine Frage für den Pilotversuch.

Die [Vortragsfolien](../vortrag/) haben eine eigene Referentenansicht.

## Vorführen

Öffne [die Gruppenübung](https://loggel.github.io/static-pages/im-regen/uebung.html) oder die einzelne Datei `public/im-regen/uebung.html` lokal im Browser. Die Schriftarten, Modelle und Ersatzansichten sind eingebettet. Internet ist nur für die externen Quellenlinks nötig.

- Blättere mit den Pfeiltasten oder der Leertaste. Die Punkte unten springen zu einzelnen Folien.
- Mit den Ziffern 1 bis 6 oder den Schaltflächen triffst du die Wahl der Gruppe. Die Jury stimmt per Handzeichen ab.
- Ziehe das Modell, um die Außenansicht zu drehen. Ein Doppelklick stellt den Blickwinkel zurück.
- Mit N öffnest du Sprechtext, Regie, Quellen und einen Vorschlag für die Rollenverteilung. F schaltet ins Vollbild, P pausiert die Bewegung, R beginnt von vorn.
- Auf Folie 3 beide Standorte vergleichen. Auf Folie 7 erst das Sichtfenster stehend und sitzend testen, dann den Fahrplan versetzen. Auf Folie 10 nach der Partnerübung den Bus ankommen lassen.

## Bauen

Im Ordner `sources/im-regen` zuerst `npm ci` ausführen und dann `npm run build`. Der Build erzeugt zwei identische Dateien in `public/im-regen` und `docs/im-regen`. Die Anwendungen laufen ohne Webserver. Der Quelltext in `src/slides` enthält die zehn Folien und die Moderation. Die Modelle und Blickwinkel liegen in `src/world`.

Bei fehlendem WebGL 2 zeigt die Präsentation für jede Auswahl eine vorgerenderte Modellansicht. Die Ansichten in `stills/` folgen den Schlüsseln in `frameKey()`. Diese Variante lässt sich mit `?nogl` prüfen. Der Raum ist dann nicht frei drehbar. Die interaktiven Entscheidungen, die Perspektivwechsel und die Notizen bleiben erhalten.
