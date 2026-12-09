export const studio = 'https://notebooklm.google.com/?hl=de';
export const live = 'https://loggel.github.io/static-pages/notebooklm-praxisanleitung/';
export const sources = [
  ['§ 6 Abs. 3 PflBG', 'https://www.gesetze-im-internet.de/pflbg/__6.html'],
  ['§ 18 Abs. 1 Nr. 3 PflBG', 'https://www.gesetze-im-internet.de/pflbg/__18.html'],
  ['§ 4 Abs. 1 PflAPrV', 'https://www.gesetze-im-internet.de/pflaprv/__4.html']
];
export const prompts = {
  recherche: 'Wo steht, wie viel Praxisanleitung in einem Pflegeeinsatz vorgeschrieben ist? Finde die aktuellen Originaltexte von § 6 und § 18 PflBG sowie § 4 PflAPrV auf gesetze-im-internet.de. Nenne Absatz und Link.',
  links: sources.map(([,url])=>url).join('\n'),
  frage: 'Wie viele Stunden Praxisanleitung fehlen bei 400 Einsatzstunden und 38 geleisteten Stunden? Belege die Vorgabe mit Paragraf und Absatz. Antworte in zwei Sätzen.',
  podcast: 'Startet direkt mit „Heute läufst du einfach mit.“ Spielt das Gespräch im Frühdienst. Rechnet mit 400 und 38 Stunden. Erklärt in Alltagssprache, was die Vorschriften verlangen und was euer Vorschlag ist. Endet mit einer Frage an die Gruppe. Nur gesprochener Dialog.',
  folien: 'Gestalte vier klare Folien für eine Pflegegruppe. Erst der Konflikt im Frühdienst, dann die Frage zu den 400 Stunden, danach die Rechnung mit Beleg und zum Schluss ein möglicher Gesprächseinstieg. Wenig Text, große Zahlen, Kobaltblau und Orange auf hellem Grund.'
};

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
     more:'open', shot:'anmelden', alt:'Die Anmeldeseite von Gemini Notebook. Unter dem Willkommenstext steht „In Gemini Notebook anmelden“.', action:'Mit Google anmelden',
     hint:'Tippe auf die orange Markierung, um den Ausschnitt zu vergrößern. Zum Üben hier brauchst du kein Google-Konto.'}
  ]},
  {id:'notebook',name:'Dein Notebook',pages:[
    {title:'Lege ein Notebook an',text:'Ein Notebook ist wie eine Projektmappe. Darin sammelst du die Quellen, Fragen und Ergebnisse für eine Folge.',
     shot:'neu',alt:'Auf der Übersichtsseite findest du bei den zuletzt geöffneten Notebooks den blauen Knopf „Neues Notebook“.', action:'Neues Notebook',more:'create'},
    {shot:'titel',alt:'Oben links steht der noch leere Titel des Notebooks.',title:'Gib der Folge einen Namen',text:'Tippe oben auf <strong>Unbenanntes Notebook</strong> und ersetze den Titel. Nimm eine Situation, an die du dich später erinnerst.',
     action:'Titel eintragen',more:'title'},
    {shot:'hinzufuegen',alt:'Im Quellenbereich steht das Plus neben Quellen hinzufügen.',title:'Öffne die Quellen',text:'Wähle im Bereich <strong>Quellen</strong> das Plus bei <strong>Quellen hinzufügen</strong>. Falls sich der Dialog schon beim Anlegen geöffnet hat, bist du hier bereits fertig.',
     action:'Quellen hinzufügen',hint:'Im schmalen Browser heißt der Reiter oben je nach Ansicht „Sources“ oder „Quellen“.'}
  ]},
  {id:'quellen',name:'Material hinzufügen',pages:[
    {shot:'upload',alt:'Die Schaltfläche Dateien hochladen steht unter dem Suchfeld.',title:'Lade dein Material hoch oder arbeite mit dem Übungsfall',text:'Wähle <strong>Dateien hochladen</strong>. Für unser Beispiel brauchst du nur die Textdatei zum Frühdienst. Wie reagierst du, wenn die geplante Anleitung ausfällt?',
     action:'Dateien hochladen',more:'download'},
    {shot:'websites',alt:'Websites steht direkt neben Dateien hochladen.',title:'Ergänze die Originaltexte',text:'Hast du die Links schon? Öffne <strong>Quellen hinzufügen</strong> und wähle <strong>Websites</strong>. Sonst kannst du NotebookLM mit Deep Research nach Quellen suchen lassen.',
     action:'Websites',more:'links'},
    {title:'Füge die drei Links ein',text:'Füge die drei Adressen untereinander in das Feld ein. Scrolle bei Bedarf nach unten und bestätige mit <strong>Einfügen</strong>.',
     shot:'einfuegen',action:'Einfügen',alt:'Drei einzelne Gesetzeslinks im Eingabefeld für Websites. Unten rechts ist der Knopf Einfügen.',more:'paste'},
    {title:'Sind alle vier Quellen da?',text:'Warte, bis die Ladekreise verschwunden sind. Aktiviere die Häkchen neben der Falldatei und den drei Gesetzestexten.',
     shot:'auswahl',action:'Auswahl prüfen',alt:'Neben § 4 PflAPrV, § 6 und § 18 PflBG und Fruehdienst.txt ist je ein Häkchen gesetzt.',
     hint:'Fehlt eine Quelle? Öffne den Link im Browser. Falls der Import scheitert, füge die relevante Passage samt Fundstelle über „Kopierter Text“ hinzu.'}
  ]},
  {id:'pruefen',name:'Antwort überprüfen',pages:[
    {title:'Was fehlt noch?',text:'Der Einsatz dauert 400 Stunden. 38 Stunden Anleitung haben schon stattgefunden. Wie viele Stunden fehlen noch bis zum gesetzlichen Mindestumfang von 10 %?',
     more:'quiz',shot:'frage',action:'Frage im Chat absenden',alt:'Eine Frage zum Mindestumfang mit Bitte um Paragraf und Absatz im Chatfeld. Der Pfeil nach oben sendet die Frage.'},
    {title:'Prüfe den Beleg',text:'In unserem Test nennt der Chat <strong>zwei fehlende Stunden</strong>. Doch worauf stützt er sich? Klicke auf die kleine Zahl hinter der Antwort. Bei uns ist es die <strong>2</strong>.',
     shot:'beleg',action:'Quellenziffer öffnen',alt:'Die Antwort nennt 40 Stunden als Minimum und zwei fehlende Stunden. Quellenziffer 2 verweist auf § 6 PflBG.',
     hint:'Die Ziffern können bei dir anders sortiert sein. Suche den Verweis auf § 6 PflBG.'},
    {title:'Lies im Original nach',text:'Im markierten Absatz steht, dass die praktische Ausbildungszeit <strong>des jeweiligen Einsatzes</strong> die Grundlage für die Berechnung ist.',
     shot:'fundstelle',action:'Fundstelle vergleichen',alt:'Markierter Absatz 3 von § 6 PflBG in der geöffneten Quelle. Er nennt mindestens zehn Prozent je Einsatz.',more:'proof'}
  ]},
  {id:'podcast',name:'Podcast erstellen',pages:[
    {shot:'audio',alt:'Im Studio ist die Audio-Zusammenfassung die erste Schaltfläche.',title:'Ab ins Studio',text:'Wähle im <strong>Studio</strong> die <strong>Audio-Zusammenfassung</strong>. So nennt NotebookLM den KI-Podcast aus deinen Quellen.',
     action:'Audio-Zusammenfassung',hint:'Am PC liegt das Studio rechts. Auf einem schmalen Bildschirm tippst du oben neben „Chat“ auf „Studio“.'},
    {title:'Lass zwei Stimmen sprechen',text:'Wähle <strong>Detaillierte Analyse</strong> für ein Gespräch und stelle die Sprache auf <strong>Deutsch</strong>. Füge unten den Gesprächsauftrag ein. Dann starte mit <strong>Jetzt generieren</strong>.',
     shot:'podcast',action:'Jetzt generieren',more:'podcast',alt:'Detaillierte Analyse auf Deutsch mit vier Quellen, einem ausgefüllten Textfeld und der Schaltfläche Jetzt generieren rechts unten.'}
  ]},
  {id:'hoeren',name:'Podcast anhören',pages:[
    {title:'Hör genau hin',text:'Nach ein paar Minuten erscheint die fertige Folge im Studio. Über das <strong>Play-Symbol</strong> hörst du sie in NotebookLM. Hier kannst du die ersten 19 Sekunden direkt abspielen.',
     shot:'play',action:'Wiedergabe starten',more:'listen',alt:'Das Studio zeigt die fertige Audio-Zusammenfassung zum Frühdienst mit Wiedergabeknopf.'}
  ]},
  {id:'folien',name:'Präsentation erstellen',pages:[
    {shot:'praesentation',alt:'Präsentation steht im Studio rechts neben Audio-Zusammenfassung.',title:'Vom Gespräch zur Folie',text:'Öffne wieder das <strong>Studio</strong> und klicke auf <strong>Präsentation</strong>. Die vier Quellen aus deiner Folge stehen schon bereit.',
     action:'Präsentation',hint:'Lass die Gruppe erst selbst rechnen. Die Lösung kommt eine Folie später.'},
    {title:'Plane die Auflösung',text:'Wähle <strong>Folien für Vortragende</strong>, <strong>Deutsch</strong> und <strong>Kurz</strong>. Füge den Auftrag ein und klicke auf <strong>Jetzt generieren</strong>.',
     shot:'folien',action:'Jetzt generieren',more:'folien',alt:'Einstellungen der Präsentation mit ausgewähltem Format für Vortragende, Deutsch, Länge Kurz und dem Auftrag für vier Folien.'},
    {title:'Findest du den Fehler?',text:'Öffne die fertige Präsentation im Studio. Klicke dich hier durch unsere vier Originalfolien. Auf der letzten hat die KI eine Beschriftung erfunden. Entdeckst du sie?',
     more:'slides',action:'Beispiel ansehen'}
  ]},
  {id:'themen',name:'Eure eigene Folge',pages:[{}]}
];
export const research = {id:'recherche', name:'Deep Research', pages:[
  {title:'Lass NotebookLM Quellen suchen',shot:'recherche',action:'Deep Research auswählen',more:'research',
   text:'Nach dem Upload kannst du selbst nach Quellen suchen. Öffne <strong>Quellen</strong>, wähle <strong>Web</strong> und tippe neben „Schnelle Recherche“ auf den Pfeil. Wähle <strong>Deep Research</strong>.',
   alt:'Im aufgeklappten Menü unter dem Suchfeld steht Deep Research unter Schnelle Recherche.',
   hint:'Fehlt die Option? Öffne NotebookLM im Browser am PC oder füge die Links direkt über „Websites“ hinzu.'},
  {title:'Was willst du belegen?',shot:'auftrag',action:'Recherche starten',more:'auftrag',
   text:'Füge die Frage oben in das <strong>Suchfeld bei den Quellen</strong> ein. Starte die Recherche mit dem Pfeil rechts. Bis die Treffer da sind, kannst du am Notebook weiterarbeiten.',
   alt:'Die Recherchefrage steht im Quellenbereich über Web und Deep Research. Rechts ist der Sendepfeil.'},
  {title:'Welche Treffer passen?',shot:'treffer',action:'Quellen anzeigen',
   text:'Sobald „Deep Research abgeschlossen“ erscheint, öffne über das kleine Symbol rechts oben <strong>Quellen anzeigen</strong>. Bei uns hat die Suche 20 Quellen gefunden. Für den Fall brauchen wir nur drei davon.',
   hint:'Lies zuerst die Trefferliste. „Importieren“ würde an dieser Stelle auch den Bericht und die vorausgewählten Quellen übernehmen.',
   alt:'Auf der Ergebniskarte steht Deep Research abgeschlossen. Das kleine Symbol oben rechts öffnet die Quellenauswahl.'},
  {title:'Prüfe die Originale',shot:'auswahlVorher',action:'Auswahl aufheben',more:'check-sources',
   text:'Hebe die Vorauswahl bei <strong>Alle auswählen</strong> auf. Entferne auch das Häkchen neben dem KI-Bericht. Öffne die einzelnen Treffer über den kleinen Pfeil. Stimmen Herausgeber, Paragraf und Fassung?',
   alt:'Zum Bericht und zu Alle auswählen gibt es separate Häkchen. Bei den Treffern führen Pfeile zum Original.'},
  {title:'Übernimm deine Auswahl',shot:'importieren',action:'Importieren',more:'import',
   text:'Setze die Häkchen bei den geprüften Treffern. Kontrolliere die Anzahl neben <strong>Importieren</strong> und klicke darauf. In unserem Notebook sind jetzt der Übungsfall und drei Gesetzestexte.',
   hint:'Deine Suche kann andere Ergebnisse liefern. Fehlende Originale kannst du jederzeit über „Websites“ ergänzen.',
   alt:'Neben dem blauen Knopf Importieren steht 3 Quellen ausgewählt. Der Bericht ist abgewählt.'},

]};
export const slideLabels=[
  'Zwei Krankmeldungen im Frühdienst. Die geplanten zwei Stunden Anleitung sollen durch Mitlaufen ersetzt werden.',
  'Der Einsatz umfasst 400 Stunden und endet am Freitag. Reicht das bloße Mitlaufen?',
  'Zehn Prozent von 400 Stunden sind 40 Stunden. Nach 38 Stunden fehlen zwei. Geplante und strukturierte Anleitung ist mehr als Mitlaufen.',
  'Die Auszubildende erkennt die Situation an, erinnert an die zwei Stunden und bittet um einen Termin vor Freitag. Die letzte Beschriftung rechts unten ist fehlerhaft.'
];
