// Alle Bildnummern beginnen bei 0. Die gespiegelte Kameraansicht bleibt erhalten.
// Bei jedem Vergleich ist Schritt 0 der jeweils beschriebene Bezugspunkt.
const PAIRS = [
 {
  name:'Der Durchzug', a:468, b:1188, lo:-18, hi:45, focus:14, ids:[4,14],
  sync:'In Folge 4 und 14 steht die rechte Gerade bei 15,60 und 39,60 Sekunden vorn. Von diesen beiden Bildern aus laufen die Filme im gleichen Takt.',
  phases:[
   [0,'Gerade','Die Rechte steht vorn. Dein linker Handschuh ist in beiden Bildern fast an derselben Stelle neben dem Gesicht.'],
   [7,'Ansatz','Bei A öffnest du den linken Arm zur Seite. Die Faust erreicht den Bildrand. Bei B steigt sie näher am Kopf über dem Ellenbogen an.'],
   [10,'Bogen','Beide Fäuste kommen im Bogen über den Kopf. Die höchste Stelle liegt in diesen zwei Versuchen fast auf derselben Höhe.'],
   [14,'Durchzug','Bei A ist die Faust schon unter dem linken Ellenbogen. Bei B zieht der Unterarm fast waagerecht vor der Stirn vorbei. Achte auch auf die Drehung des Handschuhs.'],
   [25,'Rückweg','Bei A steigt der Handschuh von unten wieder an. Bei B kommt er vor der Stirn zurück. Die unterschiedlichen Bahnen siehst du schon beim Durchziehen.']
  ]
 },
 {
  name:'Die Faust', a:407, b:1257, lo:-26, hi:37, focus:1, ids:[3,15],
  sync:'Die Aufnahmen sind am Bogen vor dem Kopf ausgerichtet. Deshalb siehst du die rechte Gerade in Folge 3 und 15 leicht versetzt.',
  phases:[
   [-12,'Gerade','Beide Male geht die Rechte zur Kamera. Die linke Schulter beginnt sich mitzudrehen.'],
   [-6,'Ansatz','Bei A öffnest du den Arm deutlich zur Seite. Bei B steigt der Ellenbogen auf und der Handschuh bleibt näher am Gesicht.'],
   [1,'Drehung','Bei A sieht man den hellen Aufdruck und das Zeichen auf der Manschette. Bei B zeigt die glatte dunkle Polsterfläche zur Kamera. Geh ein Bild vor und zurück.'],
   [4,'Verlauf','Bei A zieht die Faust schräg unter den Ellenbogen. Bei B bleibt der Unterarm oben. Rechts verlässt die Faust das Bild, dort endet die Spur vorübergehend.'],
   [17,'Rückweg','Bei A kommt die Faust von unten zurück. Bei B ist sie bereits über der Stirn. Wie sich die Fäuste drehen, siehst du früher im Bogen besser.']
  ]
 },
 {
  name:'Das Ausholen', a:333, b:1082, lo:-30, hi:33, focus:-6, ids:[2,12],
  sync:'In Folge 2 und 12 laufen die Handschuhe ungefähr gleichzeitig über den Kopf. Der Abstand zur Geraden ist verschieden.',
  phases:[
   [-12,'Wechsel','Die Rechte ist bei A schon auf dem Rückweg. Bei B steht sie noch weit vorn. Behalte ab jetzt den linken Handschuh im Blick.'],
   [-6,'Ansatz','Bei beiden Varianten holst du weit aus. Bei A ragt die Faust aus dem Bild, bei B kommt sie dem linken Rand nahe.'],
   [0,'Bogen','Die linke Faust geht beide Male über den Kopf. Geh jetzt zwei Bilder weiter und schau auf die Linie vom Ellenbogen zur Faust.'],
   [2,'Durchzug','Bei A ist die Faust schon unter dem Ellenbogen. Bei B sinkt sie auch, zieht dabei aber weiter quer vor dem Gesicht entlang.'],
   [16,'Rückweg','Bei A steigt die Hand von unten auf. Bei B kommt sie über die Augenlinie zurück. Der weite Ansatz kam in beiden Varianten vor.']
  ]
 },
 {
  name:'Der Wechsel', a:555, b:661, lo:-40, hi:35, focus:-3, ids:[5,6],
  sync:'Folge 5 und 6 kommen direkt nacheinander. Hier sind die beiden Haken kurz nach dem höchsten Punkt aufeinander abgestimmt.',
  phases:[
   [-18,'Gerade','Bei A siehst du noch die Gerade, bei B ist sie schon fast zurück. Beim sechsten Versuch nimmst du dir mehr Zeit für den Wechsel.'],
   [-9,'Ansatz','Bei A geht die linke Faust weit nach außen. Bei B steigt sie schon in Kopfnähe hoch. Beide Szenen liegen im mittleren Drittel des Videos.'],
   [-3,'Bogen','Bei A steht der Ellenbogen schon weit seitlich. Bei B kommt er von unten mit der Schulter hoch. Die Faust liegt hier noch über dem Ellenbogen.'],
   [1,'Durchzug','In Folge 5 zieht die Faust am noch hohen Ellenbogen nach unten vorbei. In Folge 6 bleibt der Unterarm vor der Stirn. Ein Teil des Handschuhs liegt außerhalb des Bilds.'],
   [10,'Rückweg','In Folge 5 steigt die Linke von unten zum Kinn. In Folge 6 taucht sie oben am Bildrand auf und zieht vor der Stirn zurück.']
  ]
 }
]
// Fenster, Gerade, Haken vor dem Kopf, späte Phase, Rückweg, Ansatz und Durchzug.
// Bei den Einzelhaken gibt es keine vorausgehende, klar gestreckte Gerade.
const EVENTS = [
 [219,291,238,259,264,277,254,261,'Der erste linke Haken',
 'Auf die rechte Gerade folgt der erste linke Haken. Du öffnest den Arm seitlich. Die Faust zieht vor deinem Gesicht vorbei und sinkt früh unter den Ellenbogen.',
 'Geh vom Haken zwei Bilder weiter. Die Faust ist schon auf dem Weg nach unten, die linke Schulter dreht noch vor.',
 'Die erste Gerade steht tiefer im Bild als einige der nächsten.'],
 [298,369,314,333,341,354,327,335,'Weit zur Seite geöffnet',
 'Beim Ausholen reicht die linke Faust kurz über den Bildrand. Bei 11,17 Sekunden ist sie bereits unter dem Ellenbogen. Die Linie zwischen beiden kippt nach unten.',
 'Öffne den Vergleich mit Folge 12. Auch dort holst du weit aus. Erst beim Durchziehen sieht man klarer, welche Variante du zeigst.',
 'Wie weit du links außerhalb des Bildes ausholst, bleibt offen.'],
 [379,440,393,406,413,424,402,408,'Der Aufdruck dreht ins Bild',
 'Du führst die Faust in einem hohen Bogen über den Kopf. Während sie nach rechts im Bild zieht, sieht man kurz den hellen Aufdruck und das Zeichen an der Manschette.',
 'Schalte bei 13,57 Sekunden ein Bild weiter. Die Faust zieht jetzt unter den Ellenbogen. In Folge 15 zeigt eine andere Fläche des Handschuhs zur Kamera.',
 'Bei dieser Geschwindigkeit ist der Schriftzug verwischt. Die Richtung der Handfläche lässt sich daraus nur grob abschätzen.'],
 [452,511,467,479,485,493,475,482,'Die Faust zieht abwärts',
 'Am Anfang steht die Rechte fast genauso wie in Folge 14. Bei 16,00 Sekunden erreicht die Linke die rechte Seite des Bildes. Etwa zwei Bilder später liegt sie deutlich unter dem Ellenbogen.',
 'Vergleiche 16,00 mit 16,07 Sekunden. Die Faust bewegt sich dabei noch ein Stück nach rechts. Schon hier unterscheiden sich die Haken.',
 'Für den direkten Vergleich ist die vorgestreckte Rechte der gemeinsame Startpunkt.'],
 [522,586,539,554,559,569,546,556,'Noch ein Haken wie in Folge 4',
 'Das erste Videodrittel ist vorbei. Du öffnest den Oberarm noch einmal weit zur Seite. Bei 18,50 Sekunden kommt die Faust am hohen Ellenbogen vorbei und zieht schräg nach unten.',
 'Spule ab 18,47 Sekunden drei Bilder weiter. Achte auf das helle Zeichen am Handschuh und dann auf die Höhe der Faust.',
 'Die nächste rechte Gerade folgt nach rund 3,23 Sekunden.'],
 [617,698,636,656,663,674,652,658,'Der Wechsel zur zweiten Variante',
 'Die Faust steigt näher am Kopf hoch. Der Ellenbogen kommt unter ihr mit der Schulter nach vorn. Du neigst dich nach rechts im Bild und ziehst den Unterarm hoch vor der Stirn entlang.',
 'Halte bei 21,94 Sekunden an. Der Ellenbogen steigt noch an, während der Handschuh bereits zur rechten Bildkante zieht.',
 'Die Handschuhmitte gerät gleich darauf aus dem Bild. Der sichtbare Arm und die Bilder davor zeigen den Verlauf.'],
 [700,781,719,739,749,767,735,744,'Zeit für einen Blick auf die Faust',
 'Du hältst den linken Arm von etwa 24,90 bis 25,20 Sekunden oben. Unter der großen dunklen Fläche des Handschuhs erkennst du das hell abgesetzte Daumenpolster.',
 'Schau erst auf den linken Handschuh, dann auf die rechte Faust. Sie steht hier deutlich unter dem Kinn.',
 'Der längere Halt macht die Handschuhseite gut sichtbar. Für den Winkel der Handfläche fehlt die Seitenansicht.'],
 [780,844,null,809,819,831,804,812,'Ein Haken für sich',
 'Die Rechte sinkt etwas ab. Eine neue, deutlich gestreckte Gerade ist vor diesem linken Haken nicht zu erkennen. Der linke Arm zieht hoch vor dem Gesicht vorbei.',
 'Beobachte den fast waagerechten Unterarm und die Rücknahme vor der Stirn. Danach setzt du beide Hände ab.',
 'Der Handschuh ist am rechten Rand nur zum Teil sichtbar.'],
 [844,917,null,877,888,896,873,881,'Aus der tiefen Position',
 'Beide Handschuhe stehen kurz am Hosenbund. Aus dieser Position führst du die Linke nach oben. Die Rechte bleibt zunächst unten.',
 'Die Linke kommt auf Mund- bis Kinnhöhe zurück. Vergleiche das mit dem hohen Weg im Einzelhaken davor.',
 'Für den Vergleich der Zweierfolgen zähle ich beide Einzelhaken gesondert.'],
 [918,979,934,948,954,965,945,952,'Die beiden Schläge wieder zusammen',
 'Auf die Gerade folgt wieder der linke Haken. Die Faust steigt dicht am Kopf an. Beim Durchziehen zeigt die dunkle Seite nach vorn, unten ist die helle Kante am Daumen zu erkennen.',
 'Geh von 31,70 Sekunden drei Bilder weiter. Achte darauf, wie lange die Faust über dem Ellenbogen bleibt.',
 'Hier beginnt der zusammenhängende Schlussblock aus neun Zweierfolgen.'],
 [989,1049,1005,1016,1021,1030,1012,1019,'Ein breiterer Ansatz',
 'Du holst wieder weit zum linken Bildrand aus. Auf der anderen Seite bleibt der Unterarm ungefähr auf Gesichtshöhe.',
 'Vergleiche das Ausholen mit Folge 2 und den Verlauf vor dem Gesicht mit Folge 10.',
 'Auch innerhalb der zweiten Variante änderst du die Breite des Ansatzes.'],
 [1053,1115,1068,1082,1087,1095,1077,1084,'Die Gegenprobe zu Folge 2',
 'Du öffnest den Arm deutlich zur Seite. Dann sinkt die Faust auch hier. Bei 36,14 Sekunden läuft der Unterarm noch quer vor dem Gesicht entlang.',
 'Vergleiche mit 11,17 Sekunden. Dort hat die Faust den Ellenbogen schon nach unten passiert. Hier bleibt sie länger in seiner Nähe.',
 'Die Breite des Ausholens allein reicht zur Unterscheidung der Varianten nicht aus.'],
 [1116,1180,1132,1148,1156,1169,1143,1151,'Die Rechte vor der Brust',
 'Nach der Geraden steigt die Linke auf. Du neigst den Oberkörper und ziehst den Unterarm vor den Augen entlang. Die rechte Faust steht unter dem Kinn.',
 'Vergleiche die Rechte mit Folge 17. Du führst den linken Haken ähnlich und hältst die andere Hand unterschiedlich hoch.',
 'Zwischen der Geraden und dem Haken vor dem Kopf liegen rund 0,53 Sekunden. In der nächsten Folge sind es etwa 0,43 Sekunden.'],
 [1177,1229,1187,1200,1203,1212,1195,1202,'Quer vor der Stirn',
 'Du holst enger aus als in Folge 4. Der linke Ellenbogen steigt mit der Schulter. Zwischen 40,07 und 40,14 Sekunden bleibt die Handschuhmitte fast auf einer Höhe.',
 'Achte auf das kleine helle Daumenpolster unter der dunklen Fläche. Bei 16,00 Sekunden zeigt der Handschuh eine andere Seite zur Kamera.',
 'Diese beiden Haken eignen sich besonders für den Vergleich, weil die Faust im entscheidenden Abschnitt im Bild bleibt.'],
 [1231,1287,1246,1257,1264,1271,1252,1259,'Die glatte Seite zur Kamera',
 'Die Faust zieht über den Kopf. Bei 41,97 Sekunden sieht man die glatte Seite des Handschuhs und unten das helle Daumenpolster. Kurz darauf verlässt die Faust das Bild.',
 'Öffne den Vergleich mit Folge 3. Behalte das Zeichen an der Manschette im Blick und wechsle zwischen den Bildern.',
 'Bei 42,37 Sekunden kommt der Handschuh vor der Stirn zurück.'],
 [1289,1342,1303,1316,1321,1326,1311,1319,'Die Rechte kommt ans Kinn',
 'Der linke Unterarm läuft vor den Augen vorbei. Die rechte Hand kommt nahe ans Kinn, während der linke Handschuh zur Seite zieht.',
 'Vergleiche die beiden Fäuste mit Folge 13. Schau zuerst auf die Linke und dann auf den Abstand der Rechten zum Kinn im Bild.',
 'Ab hier liegen zwischen den vorgestreckten Geraden zweimal genau 60 Bilder.'],
 [1346,1405,1363,1376,1381,1391,1371,1379,'Die Gegenhand näher am Kinn',
 'Der linke Haken zieht auf Kopfhöhe durch. Die andere Hand steht näher am Unterkiefer als bei 38,54 Sekunden. Beide Handschuhe kommen wieder vors Gesicht.',
 'Halte an und vergleiche mit Folge 7. Wo ist die rechte Faust im Verhältnis zum Kinn, während du den linken Haken ausführst?',
 'Die Frontansicht zeigt die Höhe. Wie weit die Faust vor der Wange steht, bleibt offen.'],
 [1406,1457,1423,1436,1440,1446,1431,1439,'Der letzte linke Haken',
 'Wie in den vorherigen Folgen kommt der linke Arm hoch vor den Kopf. Kurz darauf lässt du beide Hände sinken und beendest die Übung.',
 'Trenne das Zurückdrehen vom anschließenden Absetzen. Der Unterarm bleibt beim Durchziehen hoch.',
 'Die Hände gehen am Schluss nicht ganz in die Ausgangsstellung zurück. Warum du sie absetzt, zeigt die Aufnahme nicht.']
].map(([start,end,jab,cross,hold,back,wind,drive,title,look,cue,note],i)=>({id:i+1,start,end,jab,cross,hold,back,wind,drive,title,look,cue,note,third:i<4?0:i<11?1:2}))

// Die Ellenbogen sind aus der Ärmelkontur geschätzt. Die Faustmitten stammen aus TRACES.
const PASSAGES=[
 {anchor:468,id:4,first:480,elbows:[[285,300],[305,323],[324,350]],desc:'Die Faust zieht unter den Ellenbogen.'},
 {anchor:1188,id:14,first:1202,elbows:[[307,307],[321,322],[334,335]],desc:'Der Unterarm zieht auf Stirnhöhe quer.'}
]

const LENSES=[
 {name:'Gegenhand', title:'Wo steht die Rechte beim linken Haken?', cue:'Gegenhand', pics:[750,1381], ids:[7,17],
  caption:'Der Ring markiert jeweils die rechte Faust.',
  read:'Bei 25,00 Sekunden ist der linke Arm oben, die Rechte steht vor der Brust. Bei 46,04 Sekunden liegt die Oberkante des rechten Handschuhs näher am Unterkiefer.',
  result:'Du zeigst beide Male die zweite Variante. Die Position der Rechten ändert sich trotzdem. Nimm das Kinn als Bezugspunkt, weil du auch den Kopf zur Seite neigst.',
  link:'Folge 17 abspielen', target:17},
 {name:'Ausholen',title:'Beide Haken können weit anfangen.',cue:'Ansatz',pics:[327,1077],ids:[2,12],
  caption:'Markiert ist jeweils der seitlich geöffnete Arm.',
  read:'In Folge 2 geht die Faust kurz über den Bildrand. Bei 35,89 Sekunden holst du in Folge 12 ebenfalls deutlich zur Seite aus.',
  result:'Lass beide Haken bis zum Durchzug laufen. In Folge 2 sinkt die Faust schneller unter den Ellenbogen. In Folge 12 zieht sie länger quer. Die Breite am Anfang allein wäre hier irreführend.',
  link:'Beide Haken vergleichen',pair:3},
 {name:'Kopf & Schulter',title:'Die linke Schulter dreht beide Male vor.',cue:'Oberkörper',pics:[413,1267],ids:[3,15],
  caption:'Der Ring liegt auf der linken Schulter.',
  read:'Bei A drehst du so weit ein, dass ein Teil des Rückenlogos zu sehen ist. Der Arm zieht unter dem Kinn vorbei. Bei B neigst du den Kopf nach rechts im Bild und der Oberarm bleibt länger neben dem Gesicht.',
  result:'Am Reißverschluss und an den Streifen des Ärmels erkennst du die Drehung bei beiden Haken. Beobachte dann, wie hoch du den Ellenbogen im Verhältnis zum Kopf führst.',
  link:'Die Drehung vergleichen',pair:2},
 {name:'Beine & Hüfte',title:'Das Knie bewegt sich bei beiden Varianten mit.',cue:'Bewegung im Bild',pics:[483,1203],alt:[468,1188],ids:[4,14],
  caption:'Die gestrichelte Linie zeigt den Ausgangspunkt auf Kniehöhe.',
  read:'Von der Geraden bis zum linken Haken wandert das im Bild linke Bein jeweils rund ein Sechstel der Bildbreite zur Mitte. Auch der seitliche Schlitz der Shorts dreht sich nach vorn. Wechsle zwischen den beiden Phasen.',
  result:'Der Unterschied in der Armführung ist hier deutlicher als die Verschiebung des Beins. Verglichen ist die Beinmitte in einer festen Bildzeile, 15 Bilder auseinander. Die Füße sind abgeschnitten.',
  link:'Bewegung im ganzen Bild',pair:1,wide:true},
 {name:'Einzelhaken',title:'Zwei Haken mit anderem Start.',cue:'Unterbrechung',pics:[819,885],ids:[8,9],
  caption:'Achte auf die Höhe der rechten Hand.',
  read:'Bei 27,29 Sekunden liegt der linke Unterarm vor den Augen. Dann nimmst du beide Hände bis an den Bund. Beim einzelnen Haken aus dieser tiefen Position bleibt die Rechte zunächst unten.',
  result:'Im zweiten Einzelversuch zieht die Linke eher auf Mund- bis Kinnhöhe zurück. Beide Haken beginnen ohne klare rechte Gerade. In der Übersicht sind sie deshalb separat markiert.',
  link:'Vom Absetzen an ansehen',target:9}
]
const DRILLS=[
 ['Vier linke Haken im Wechsel','Zeig nach derselben rechten Geraden je zweimal A und B, abwechselnd und in Ruhe. Filme dich frontal. Sag vorher an, welche Variante du zeigst.',4],
 ['Den Durchzug vergleichen','Schau die vier Haken ohne Ton an. Halte an, während die Faust noch nach rechts durchs Bild läuft. Erkennst du A und B schon am Unterarm und an der sichtbaren Handschuhseite? Prüfe dann deine Ansagen.',14],
 ['Die Seite wechseln','Stell die Kamera für eine zweite Aufnahme seitlich auf Schulterhöhe. Zeig beide Varianten noch einmal. Vergleiche, wie die Faust vor dem Kopf vorbeizieht und wann du sie jeweils zurückholst.',12]
]
const QUIZ=[
 {frame:341,id:2,q:'Wo ist die linke Faust hier?',choices:['Unter dem Kinn','Über der Stirn'],correct:0,result:'Die Faust liegt vor der Brust. Spring im Film zu 11,17 Sekunden. Schon dort zieht sie unter dem Ellenbogen vorbei.'},
 {frame:1077,id:12,q:'Was verrät der breite Ansatz?',choices:['Das muss A sein.','Beides ist möglich.'],correct:1,result:'Hier folgt B. In Folge 2 öffnet Alex ähnlich weit und zeigt A. Den Unterschied siehst du beim Durchziehen.'},
 {frame:750,id:7,q:'Was lässt sich hier erkennen?',choices:['Wie fest der Schlag war','Welche Handschuhseite zu sehen ist'],correct:1,result:'Die dunkle Polsterfläche zeigt zur Kamera. Unten siehst du die helle Kante am Daumenpolster. Die Kraft lässt sich aus dem Standbild nicht beurteilen.'}
]
