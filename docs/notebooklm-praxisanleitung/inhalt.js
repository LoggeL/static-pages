export const studio = 'https://notebooklm.google.com/?hl=de';
export const live = 'https://loggel.github.io/static-pages/notebooklm-praxisanleitung/';
export const sources = [
  ['§ 6 Abs. 3 PflBG', 'https://www.gesetze-im-internet.de/pflbg/__6.html'],
  ['§ 18 Abs. 1 Nr. 3 PflBG', 'https://www.gesetze-im-internet.de/pflbg/__18.html'],
  ['§ 4 Abs. 1 PflAPrV', 'https://www.gesetze-im-internet.de/pflaprv/__4.html']
];
export const prompts = {
  links: sources.map(([,url])=>url).join('\n'),
  frage: 'Wie viele Stunden Praxisanleitung fehlen bei 400 Einsatzstunden und 38 geleisteten Stunden? Belege die Vorgabe mit Paragraf und Absatz. Antworte in zwei Sätzen.',
  podcast: 'Startet direkt mit „Heute läufst du einfach mit.“ Spielt das Gespräch im Frühdienst. Rechnet mit 400 und 38 Stunden. Erklärt in Alltagssprache, was die Vorschriften verlangen und was euer Vorschlag ist. Endet mit einer Frage an die Gruppe. Nur gesprochener Dialog.',
  folien: 'Gestalte vier klare Folien für eine Pflegegruppe. Erst der Konflikt im Frühdienst, dann die Frage zu den 400 Stunden, danach die Rechnung mit Beleg und zum Schluss ein möglicher Gesprächseinstieg. Wenig Text, große Zahlen, Kobaltblau und Orange auf hellem Grund.'
};

// Position and size of each target in percent, relative to the original screenshot.
const audioStudio = {file:'studio.webp', rect:[3,14,47,16], alt:'Im Studio steht die Audio-Zusammenfassung oben links neben Präsentation.', mobile:['mobil-studio.jpg',3,14,47,11]};
const slidesStudio = {file:'studio.webp', rect:[50,14,46,16], alt:'Im Studio ist Präsentation die zweite Schaltfläche in der ersten Reihe.', mobile:['mobil-studio.jpg',50,14,47,11]};
const files = {file:'quellen.jpg',alt:'Der Quellendialog bietet Dateien hochladen, Websites und Kopierter Text an.'};
const titleView = {file:'titel.jpg',alt:'Der Titel des Notebooks steht über der Schaltfläche Quellen hinzufügen.'};
export const chapters = [
  {name:'Starten', caption:'Notebook einrichten',start:1},
  {name:'Quellen', caption:'Material prüfen',start:3},
  {name:'Podcast', caption:'Erstellen & anhören',start:5},
  {name:'Folien', caption:'Präsentieren & üben',start:7}
];
export const steps = [
  {id:'start', name:'Startseite'},
  {id:'oeffnen',name:'Anmelden', pages:[
    {title:'Öffne NotebookLM', text:'Tippe <strong>notebooklm.google.com</strong> in die Adresszeile deines Browsers oder nutze den direkten Link.',
     more:'open', file:'anmeldung.jpg', rect:[9.6,82.6,24.8,8.6], alt:'Die Anmeldeseite von Gemini Notebook. Unter dem Willkommenstext steht „In Gemini Notebook anmelden“.', action:'Mit Google anmelden',
     hint:'Zum Üben hier reicht ein Klick auf die orange Markierung im Bild. Dafür brauchst du kein Konto.'}
  ]},
  {id:'notebook',name:'Dein Notebook',pages:[
    {title:'Lege ein Notebook an',text:'Ein Notebook ist wie eine Projektmappe. Darin sammelst du die Quellen, Fragen und Ergebnisse für eine Folge.',
     file:'neu.webp',rect:[77,11,21,14],mobile:['mobil-start.jpg',5,46,44,19],alt:'Auf der Übersichtsseite findest du bei den zuletzt geöffneten Notebooks den blauen Knopf „Neues Notebook“.', action:'Neues Notebook',more:'create'},
    {...titleView,title:'Gib der Folge einen Namen',text:'Tippe oben auf <strong>Unbenanntes Notebook</strong> und ersetze den Titel. Nimm eine Situation, an die du dich später erinnerst.',
     rect:[10,4,58,13],action:'Titel eintragen',more:'title'},
    {...titleView,title:'Öffne die Quellen',text:'Wähle im Bereich <strong>Quellen</strong> das Plus bei <strong>Quellen hinzufügen</strong>. Falls sich der Dialog schon beim Anlegen geöffnet hat, bist du hier bereits fertig.',
     rect:[4,40,45,14],mobile:['mobil-quellen.jpg',3,14,48,10],action:'Quellen hinzufügen',hint:'Im schmalen Browser heißt der Reiter oben je nach Ansicht „Sources“ oder „Quellen“.'}
  ]},
  {id:'quellen',name:'Material hinzufügen',pages:[
    {...files,title:'Lade den Übungsfall hoch',text:'Im Frühdienst fallen zwei Stunden Anleitung aus. Darf die Auszubildende stattdessen einfach mitlaufen? Lade die kleine Textdatei herunter und wähle sie unter <strong>Dateien hochladen</strong> aus.',
     rect:[4.5,44.7,27.5,9],action:'Dateien hochladen',more:'download'},
    {...files,title:'Ergänze die Originaltexte',text:'Öffne noch einmal <strong>Quellen hinzufügen</strong> und wähle diesmal <strong>Websites</strong>. So kann NotebookLM später direkt auf die Vorschriften verweisen.',
     rect:[32,44.7,21.5,9],action:'Websites',more:'links'},
    {title:'Füge die drei Links ein',text:'Füge alle drei Adressen in das große Feld ein, jede in eine eigene Zeile. Bestätige unten mit <strong>Einfügen</strong>.',
     file:'links.jpg',rect:[76,85.8,17.4,8],action:'Einfügen',alt:'Drei einzelne Gesetzeslinks im Eingabefeld für Websites. Unten rechts ist der Knopf Einfügen.',more:'paste'},
    {title:'Sind alle vier Quellen da?',text:'Warte, bis die Ladekreise verschwunden sind. Aktiviere die Häkchen neben der Falldatei und den drei Gesetzestexten.',
     file:'auswahl.jpg',rect:[86,46,8.2,39.5],mobile:['mobil-quellen.jpg',85,48,9,38],action:'Auswahl prüfen',alt:'Neben § 4 PflAPrV, § 6 und § 18 PflBG und Fruehdienst.txt ist je ein Häkchen gesetzt.',
     hint:'Fehlt eine Quelle? Öffne den Link im Browser. Falls der Import scheitert, füge die relevante Passage samt Fundstelle über „Kopierter Text“ hinzu.'}
  ]},
  {id:'pruefen',name:'Antwort überprüfen',pages:[
    {title:'Was fehlt noch?',text:'Der Einsatz dauert 400 Stunden. 38 Stunden Anleitung haben schon stattgefunden. Wie viele Stunden fehlen noch bis zum gesetzlichen Mindestumfang von 10 %?',
     more:'quiz',file:'frage.webp',rect:[88.3,44,6.6,29],action:'Frage im Chat absenden',alt:'Eine Frage zum Mindestumfang mit Bitte um Paragraf und Absatz im Chatfeld. Der Pfeil nach oben sendet die Frage.'},
    {title:'Prüfe den Beleg',text:'In unserem Test nennt der Chat <strong>zwei fehlende Stunden</strong>. Doch worauf stützt er sich? Klicke auf die kleine Zahl hinter der Antwort. Bei uns ist es die <strong>2</strong>.',
     file:'antwort.webp',rect:[79.6,55.3,4.4,8.1],action:'Quellenziffer öffnen',alt:'Die Antwort nennt 40 Stunden als Minimum und zwei fehlende Stunden. Quellenziffer 2 verweist auf § 6 PflBG.',
     hint:'Die Ziffern können bei dir anders sortiert sein. Suche den Verweis auf § 6 PflBG.'},
    {title:'Lies im Original nach',text:'Im markierten Absatz steht, dass die praktische Ausbildungszeit <strong>des jeweiligen Einsatzes</strong> die Grundlage für die Berechnung ist.',
     file:'fundstelle.jpg',rect:[3,56.5,91,19.5],action:'Fundstelle vergleichen',alt:'Markierter Absatz 3 von § 6 PflBG in der geöffneten Quelle. Er nennt mindestens zehn Prozent je Einsatz.',more:'proof'}
  ]},
  {id:'podcast',name:'Podcast erstellen',pages:[
    {...audioStudio,title:'Ab ins Studio',text:'Wähle im <strong>Studio</strong> die <strong>Audio-Zusammenfassung</strong>. So nennt NotebookLM den KI-Podcast aus deinen Quellen.',
     action:'Audio-Zusammenfassung',hint:'Am PC liegt das Studio rechts. Auf einem schmalen Bildschirm tippst du oben neben „Chat“ auf „Studio“.'},
    {title:'Lass zwei Stimmen sprechen',text:'Wähle <strong>Detaillierte Analyse</strong> für ein Gespräch und stelle die Sprache auf <strong>Deutsch</strong>. Füge unten den Gesprächsauftrag ein. Dann starte mit <strong>Jetzt generieren</strong>.',
     file:'podcast.jpg',rect:[81,90.3,16.3,6.8],action:'Jetzt generieren',more:'podcast',alt:'Detaillierte Analyse auf Deutsch mit vier Quellen, einem ausgefüllten Textfeld und der Schaltfläche Jetzt generieren rechts unten.'}
  ]},
  {id:'hoeren',name:'Podcast anhören',pages:[
    {title:'Hör genau hin',text:'Nach ein paar Minuten erscheint die fertige Folge im Studio. Tippe auf das <strong>Play-Symbol</strong>. Die Hörprobe spielt die ersten 19 Sekunden unseres Beispiels.',
     file:'ergebnis.webp',rect:[80.2,38,7.5,19],action:'Wiedergabe starten',more:'listen',alt:'Das Studio zeigt die fertige Audio-Zusammenfassung zum Frühdienst mit Wiedergabeknopf.'}
  ]},
  {id:'folien',name:'Präsentation erstellen',pages:[
    {...slidesStudio,title:'Vom Gespräch zur Folie',text:'Öffne wieder das <strong>Studio</strong> und klicke auf <strong>Präsentation</strong>. Die vier Quellen aus deiner Folge stehen schon bereit.',
     action:'Präsentation',hint:'Lass die Gruppe erst selbst rechnen. Die Lösung kommt eine Folie später.'},
    {title:'Plane die Auflösung',text:'Wähle <strong>Folien für Vortragende</strong>, <strong>Deutsch</strong> und <strong>Kurz</strong>. Füge den Auftrag ein und klicke auf <strong>Jetzt generieren</strong>.',
     file:'folien.jpg',rect:[80.6,89,16.7,7.3],action:'Jetzt generieren',more:'folien',alt:'Einstellungen der Präsentation mit ausgewähltem Format für Vortragende, Deutsch, Länge Kurz und dem Auftrag für vier Folien.'},
    {title:'Findest du den Fehler?',text:'Öffne die fertige Präsentation im Studio. Klicke dich hier durch unsere vier Originalfolien. Auf der letzten hat die KI eine Beschriftung erfunden. Entdeckst du sie?',
     more:'slides',action:'Beispiel ansehen'}
  ]},
  {id:'themen',name:'Eure eigene Folge',pages:[{}]}
];
export const slideLabels=[
  'Zwei Krankmeldungen im Frühdienst. Die geplanten zwei Stunden Anleitung sollen durch Mitlaufen ersetzt werden.',
  'Der Einsatz umfasst 400 Stunden und endet am Freitag. Reicht das bloße Mitlaufen?',
  'Zehn Prozent von 400 Stunden sind 40 Stunden. Nach 38 Stunden fehlen zwei. Geplante und strukturierte Anleitung ist mehr als Mitlaufen.',
  'Die Auszubildende erkennt die Situation an, erinnert an die zwei Stunden und bittet um einen Termin vor Freitag. Die letzte Beschriftung rechts unten ist fehlerhaft.'
];
