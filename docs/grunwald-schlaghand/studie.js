// Alle Marken sind nullbasierte Bildnummern des ungespiegelten Exports der gespiegelten Kameraaufnahme.
// Die Vergleichsfilme sind synchron montiert. Schritt 0 ist jeweils der visuelle Bezugspunkt.
const PAIRS = [
 {
  name:'Die Endhöhe', a:468, b:1188, lo:-18, hi:45, focus:17, ids:[4,14],
  sync:'Beide Geraden stehen bei 15,60 und 39,60 Sekunden vorn. Danach laufen beide Seiten mit demselben Bildabstand.',
  phases:[
   [0,'Gerade','Deine Führhand steht beide Male vorn. Achte auf den anderen Handschuh links im Bild. Er steht im Bild noch neben deiner Wange.'],
   [7,'Ansatz','Früh wandert der Handschuh fast ganz aus dem linken Bildrand. Später steigt er schon näher am Kopf an.'],
   [10,'Scheitel','Beide Handschuhe ziehen über den Kopf. In der Höhe des Bogens liegen diese zwei Versuche erstaunlich nah beieinander.'],
   [17,'Endhöhe','17 Bilder nach der Geraden liegt die Schlaghand bei A vor der Brust. Bei B hat sie auf Gesichtshöhe schon umgedreht.'],
   [25,'Rückweg','In A kommt die Faust von unten zurück. In B führt der Rückweg vor der Stirn entlang zur Schläfe.']
  ]
 },
 {
  name:'Der Rückweg', a:407, b:1257, lo:-26, hi:37, focus:10, ids:[3,15],
  sync:'Die Bögen passieren ungefähr gleichzeitig die Gesichtsmitte. Der erste Schlag setzt deshalb leicht versetzt ein.',
  phases:[
   [-12,'Gerade','Beide Male geht die vordere Hand zur Kamera. Die Schulter der Schlaghand beginnt bereits mitzudrehen.'],
   [-6,'Ansatz','In A öffnet sich der Arm deutlich zur Seite. In B steigt der Ellenbogen auf, während der Handschuh näher am Gesicht bleibt.'],
   [0,'Bogen','Die Schlaghand zieht vor dem Kopf vorbei. Ab hier vergleichst du den Rückweg bei gleichem Zeitabstand.'],
   [10,'Umkehr','Zehn Bilder später ist die Faust in A weit unter dem Kinn. In B siehst du sie rechts oben wieder ins Bild kommen.'],
   [17,'Rückweg','A kommt quer von unten zurück. B ist bereits über der Stirn. Die andere Hand bleibt in beiden Bildern ein eigener Prüfpunkt.']
  ]
 },
 {
  name:'Das Ausholen', a:333, b:1082, lo:-30, hi:33, focus:-6, ids:[2,12],
  sync:'Die Schlaghände passieren etwa gleichzeitig die Kopflinie. Die Geraden davor beginnen in unterschiedlichem Abstand.',
  phases:[
   [-12,'Wechsel','Die Führhand ist in A schon auf dem Rückweg. In B ist sie noch weit vorn. Achte jetzt auf den Handschuh links im Bild.'],
   [-6,'Ausholen','Auch spät holst du noch weit aus. In A verlässt die Faust den linken Rand, in B nähert sie sich ihm deutlich.'],
   [0,'Bogen','Beide Hände kommen über einen hohen Bogen. Der späte Versuch beginnt also keineswegs immer eng.'],
   [8,'Endhöhe','Trotz des weiten Ansatzes bleibt der Unterarm in B am Kopf. In A steht die Faust schon vor dem Rumpf.'],
   [16,'Rückweg','Der Unterschied bleibt beim Zurückdrehen sichtbar. In A steigt die Hand von unten auf, in B kommt sie über die Augenlinie zurück.']
  ]
 },
 {
  name:'Der Wechsel', a:555, b:661, lo:-40, hi:35, focus:10, ids:[5,6],
  sync:'Hier stehen zwei direkt aufeinanderfolgende Versuche nebeneinander. Abgestimmt ist die Phase kurz nach dem höchsten Punkt.',
  phases:[
   [-18,'Gerade','In A siehst du noch die Gerade, in B ist sie schon fast zurück. Beim sechsten Versuch nimmst du dir mehr Zeit für den Wechsel.'],
   [-9,'Ansatz','A holt weit nach außen aus. B steigt schon in Kopfnähe hoch. Beide Szenen liegen im mittleren Drittel der Datei.'],
   [0,'Bogen','In B verdeckt der Arm einen Teil des Gesichts. Die Handschuhmitte liegt rechts außerhalb des Bilds, deshalb setzt die Spur dort aus.'],
   [4,'Endhöhe','Beim fünften Versuch liegt die Hand unter dem Kinn. Beim sechsten bleibt der sichtbare Unterarm deutlich höher.'],
   [10,'Rückweg','In A steigt die Schlaghand von unten zum Kinn. In B taucht sie oben am Bildrand auf und zieht vor der Stirn zurück.']
  ]
 }
]
// Filmfenster [erster Frame, letzter Frame], erste Gerade, Bogen vor dem Kopf, Standbild, Rückkehr.
// Im Fall von Einzelbewegungen steht anstelle der Geraden ein leerer Wert.
const EVENTS = [
 [219,291,238,259,264,277,'Der erste weite Bogen',
 'Nach dem Einrichten schickst du die Führhand gerade vor. Die Schlaghand öffnet sich seitlich, zieht über die Mitte und landet tief vor dem Rumpf.',
 'Folge dem Handschuh nach der Kopfpassage. Er muss von deutlich unterhalb des Kinns wieder steigen.',
 'Die erste Gerade steht tiefer im Bild als einige der nächsten.'],
 [298,369,314,333,341,354,'Die Faust verlässt den Bildrand',
 'Beim Ausholen öffnest du den Ellenbogen so weit, dass der Handschuh links kurz verschwindet. Danach zieht er in einer großen Schleife vor der Brust vorbei.',
 'Die Schulter dreht mit. Schau auf den Reißverschluss und dann auf die Höhe der Faust beim Zurückdrehen.',
 'Der äußerste Punkt der Schleife ist nicht zu sehen.'],
 [379,440,393,406,413,424,'Von der Brust zurück',
 'Der Bogen steigt über Kopfhöhe. Kurz darauf liegt der Handschuh schon unter dem Kinn, während der Oberkörper weit zur Seite gedreht ist.',
 'Spule bis 14,00 Sekunden. Erst beim Zurückdrehen steigt die Faust von unten in die Ausgangshöhe.',
 'Im Vergleich mit Folge 15 ist dieser Umweg besonders klar.'],
 [452,511,467,479,485,493,'Die tiefe Endlage',
 'Oben steht die Führhand fast genauso wie in Folge 14. Beim zweiten Schlag weicht die Hand weit zur Seite aus, fährt über den Kopf und sinkt tiefer als der Ellenbogen.',
 'Halte am Ende des Bogens an. Nimm dein Kinn als Bezugspunkt und schau, wo der dicke Teil des Handschuhs liegt.',
 'Die beiden Geraden in Folge 4 und 14 eignen sich besonders gut zum zeitgleichen Start.'],
 [522,586,539,554,559,569,'Noch einmal wie am Anfang',
 'Die Drittelmarke ist gerade vorbei. Du öffnest die Schlaghand wieder weit nach außen und schwingst tief quer durch. Der Unterarm steht etwas höher als beim ersten Versuch.',
 'Verfolge die Hand bis zur Rückkehr. Diese Wiederholung gehört vom Bewegungsbild noch zu den ersten vier.',
 'Du richtest dich neu aus. Zwischen der fünften und der sechsten vorgestreckten Geraden liegen 3,23 Sekunden.'],
 [617,698,636,656,663,674,'Die erste hohe Rückkehr',
 'Die Schlaghand steigt enger am Kopf auf. Dein Oberkörper neigt sich nach rechts im Bild. Der Unterarm liegt vor den Augen, die andere Hand sinkt zur Brust.',
 'Ein paar Bilder weiter kommt die Faust oben ins Bild zurück. Daran erkennst du den Wechsel am sichersten.',
 'Am weitesten Punkt fehlt der Handschuh rechts im Bild. Die genaue Endhöhe der Faust bleibt dort offen.'],
 [700,781,719,739,749,767,'Oben kurz gehalten',
 'Du bleibst ungefähr von 24,90 bis 25,20 Sekunden in der hohen Endlage. Der Schlagarm steht über der Stirn, die freie Hand deutlich unter dem Kinn.',
 'Friere die Szene ein und prüfe beide Hände getrennt. Die hohe Schlaghand allein sagt wenig über die Deckung auf der anderen Seite.',
 'Hier lässt du dir für die Rückkehr Zeit. Höhe und Tempo sind zwei getrennte Merkmale.'],
 [780,844,null,809,819,831,'Ein Bogen für sich',
 'Die vordere Hand sinkt etwas ab. Eine neue, klar gestreckte Gerade ist davor nicht zu erkennen. Der andere Arm läuft allein hoch über den Kopf.',
 'Beobachte den fast waagerechten Unterarm und die Rücknahme vor der Stirn. Danach setzt du beide Hände ab.',
 'Der Handschuh ist am rechten Rand nur zum Teil sichtbar. Diese Bewegung zählt als Einzelbogen.'],
 [844,917,null,877,888,896,'Aus der tiefen Position',
 'Beide Handschuhe stehen kurz am Hosenbund. Aus dieser Position führst du nur einen nach oben. Die freie Hand bleibt zunächst unten.',
 'Die Rücknahme läuft jetzt eher auf Mund- bis Kinnhöhe. Vergleiche das mit dem hohen Weg im Einzelbogen davor.',
 'Eine andere Ausgangslage. Diesen Versuch bewerte ich getrennt von den regulären Zweierfolgen.'],
 [918,979,934,948,954,965,'Wieder als Zweierfolge',
 'Nach der kurzen Unterbrechung folgt auf die Gerade wieder der Bogen. Die Schlaghand steigt nah am Kopf auf und bleibt am Ende hoch.',
 'Schau auf die Hand vor der Stirn. Sie kehrt direkt zur Schläfe zurück, ohne vor die Brust zu fallen.',
 'Hier beginnt der zusammenhängende Schlussblock aus neun Zweierfolgen.'],
 [989,1049,1005,1016,1021,1030,'Breit raus, hoch zurück',
 'Die Schlaghand öffnet sich wieder weit zum linken Bildrand. Am anderen Ende bleibt der Unterarm ungefähr auf Gesichtshöhe.',
 'Vergleiche das Ausholen mit Folge 2 und die Rücknahme mit Folge 10. Das sind zwei verschiedene Teile der Bewegung.',
 'Die obere Rückkehr bleibt erhalten, obwohl der Ansatz breiter ist.'],
 [1053,1115,1068,1082,1087,1095,'Die Gegenprobe',
 'Wie am Anfang holst du sichtbar zur Seite aus. Anschließend bleibt der Arm höher vor dem Kopf und der Handschuh kommt über die Augenlinie zurück.',
 'Achte erst auf den linken Bildrand und danach auf deine Stirn. Trotz des großen Ansatzes fällt die Faust beim Zurückdrehen nicht vor die Brust.',
 'Das Ausholen allein trennt die beiden Varianten nicht zuverlässig.'],
 [1116,1180,1132,1148,1156,1169,'Die freie Hand sinkt',
 'Nach der Geraden steigt die Schlaghand auf. Der Oberkörper neigt sich, der Unterarm liegt vor den Augen. Gegenüber steht der freie Handschuh unter dem Kinn.',
 'Vergleiche die freie Hand mit Folge 17. Du kannst dieselbe hohe Rücknahme mit einer anderen Position der Gegenhand verbinden.',
 'Zwischen der Geraden und der Kopfpassage liegen hier rund 0,53 Sekunden. In der nächsten Folge sind es etwa 0,43 Sekunden.'],
 [1177,1229,1187,1200,1203,1212,'Die hohe Umkehr',
 'Dieser Bogen beginnt enger als in Folge 4. Die Faust bleibt vollständig im Bild und kehrt auf Gesichtshöhe um. Die Schulter dreht auch hier mit.',
 'Vergleiche mit 16,10 Sekunden. Das Knie links im Bild wandert in beiden Versuchen zur Mitte, während die Handschuhe unterschiedlich hoch enden.',
 'Bei 40,17 Sekunden ist die Hand schon wieder auf dem Weg nach oben.'],
 [1231,1287,1246,1257,1264,1271,'Über die Stirn zurück',
 'Die zweite Hand zieht über den Kopf und kurz rechts aus dem Bild. Beim Zurückdrehen taucht sie oben wieder auf.',
 'Bei 42,37 Sekunden zieht der Handschuh vor der Stirn vorbei. In Folge 3 führt der Weg erst von unten zurück.',
 'Die seitliche Neigung ist gut zu sehen. Wo ein Ziel im Raum wäre, zeigt das Video nicht.'],
 [1289,1342,1303,1316,1321,1326,'Hoch und zügig zurück',
 'Beim zweiten Schlag bleibt der Unterarm vor der Augenlinie. Die freie Hand kommt nahe ans Kinn, die Schlaghand dreht oben um.',
 'Vergleiche den Moment nach dem höchsten Punkt mit Folge 4. Die Hand zieht von der Seite oberhalb der Augen zurück.',
 'Ab hier liegen zwischen den vorgestreckten Geraden zweimal genau 60 Bilder.'],
 [1346,1405,1363,1376,1381,1391,'Die Gegenhand näher am Kinn',
 'Der Bogen kehrt hoch um. Diesmal steht die andere Hand näher am Unterkiefer als bei 38,54 Sekunden. Beide Handschuhe kommen wieder vors Gesicht.',
 'Das ist mein Vergleichsbild für die nächste Serie. Beobachte die ruhige Hand, während der andere Arm arbeitet.',
 'Die Frontansicht zeigt die Höhe, aber nicht den Abstand der Faust zur Wange.'],
 [1406,1457,1423,1436,1440,1446,'Die letzte Wiederholung',
 'Wie in den vorherigen Folgen kommt der zweite Arm hoch vor den Kopf. Direkt darauf lässt du beide Hände sinken und beendest die Übung.',
 'Trenne das Zurückdrehen vom anschließenden Absetzen. Die hohe Umkehr ist sichtbar, eine vollständige Rückkehr in die Ausgangsstellung fehlt.',
 'Aus dem Absetzen am Schluss lässt sich keine Ermüdung ablesen.']
].map(([start,end,jab,cross,hold,back,title,look,cue,note],i)=>({id:i+1,start,end,jab,cross,hold,back,title,look,cue,note,third:i<4?0:i<11?1:2}))

// Ein Klick auf eine Zeitmarke führt in den Film mit diesem Bild.
const LENSES=[
 {name:'Gegenhand', title:'Die freie Hand ist die nächste Baustelle.', cue:'Deckung', pics:[750,1381], ids:[7,17],
  caption:'Der Ring zeigt die freie Führhand.',
  read:'Bei 25,00 Sekunden steht dein Schlagarm hoch, die andere Faust aber vor der Brust. Bei 46,04 Sekunden liegt deren Oberkante näher am Unterkiefer. Der Unterschied ist klein, im Standbild aber gut zu sehen.',
  result:'Die hohe Rückkehr der Schlaghand gefällt mir. Die freie Hand sinkt dabei manchmal mit dem Oberkörper. Beurteile sie relativ zu deinem Kinn, auch wenn du dich zur Seite neigst.',
  link:'Folge 17 abspielen', target:17},
 {name:'Ausholen',title:'Auch später geht der Arm weit raus.',cue:'Ansatz',pics:[327,1077],ids:[2,12],
  caption:'Markiert ist der seitlich offene Schlagarm.',
  read:'In der zweiten Folge ziehst du den Arm so weit nach außen, dass der Handschuh aus dem Bild läuft. Bei 35,89 Sekunden holst du wieder deutlich zur Seite aus. Trotzdem kehrt die Hand hier oben zurück.',
  result:'Du veränderst den Beginn des Bogens weniger einheitlich als das Ende. Wenn du beide Varianten unterscheiden willst, verfolge den Handschuh bis nach der Kopflinie.',
  link:'Beide Bögen vergleichen', pair:3},
 {name:'Kopf & Schulter',title:'Die Schulter dreht beide Male mit.',cue:'Oberkörper',pics:[413,1267],ids:[3,15],
  caption:'Die Markierung folgt hier der Schulter des Schlagarms.',
  read:'Früh dreht der Rumpf so weit, dass ein Teil des Rückenlogos zu sehen ist. Der Arm läuft dann unter dem Kinn vorbei. Später neigst du den Kopf zur Bildrechten und der Oberarm bleibt länger neben dem Gesicht.',
  result:'Der Reißverschluss und die Streifen am Ärmel zeigen die Drehung schon im ersten Drittel. Was sich stärker ändert, ist die Lage des Arms zum Kopf. Ob dein Blick hinter dem Arm frei bleibt, zeigt diese Kamera nicht.',
  link:'Den Rückweg vergleichen', pair:2},
 {name:'Beine & Hüfte',title:'Das Knie wandert in beiden Versuchen mit.',cue:'Bewegung im Bild',pics:[483,1203],alt:[468,1188],ids:[4,14],
  caption:'Die gestrichelte Linie zeigt den Ausgangspunkt auf Kniehöhe.',
  read:'Vom ersten zum zweiten Schlag wandert das im Bild linke Bein jeweils rund ein Sechstel der Bildbreite zur Mitte. Auch der seitliche Schlitz der Shorts dreht sich nach vorn. Wechsle zwischen den beiden Phasen, um das zu sehen.',
  result:'Die untere Körperhälfte bewegt sich schon im ersten Drittel mit. Verglichen ist die Beinmitte in einer festen Bildzeile, 15 Bilder auseinander. Wo der Fuß steht und wie viel Last darauf liegt, bleibt offen.',
  link:'Bewegung im ganzen Bild',pair:1,wide:true},
 {name:'Einzelbögen',title:'Die beiden Einzelversuche haben einen anderen Start.',cue:'Unterbrechung',pics:[819,885],ids:[8,9],
  caption:'Achte auf die Höhe der unbeteiligten Hand.',
  read:'Bei 27,29 Sekunden liegt der Unterarm vor den Augen. Dann nimmst du beide Hände bis an den Bund. Beim einzelnen Bogen aus dieser tiefen Position bleibt die freie Hand zunächst unten.',
  result:'Beim zweiten Einzelversuch zieht die Hand eher auf Mund- bis Kinnhöhe zurück. Für den Vergleich der Zweierfolgen lasse ich diese beiden Bögen außen vor.',
  link:'Vom Absetzen an ansehen',target:9}
]
const DRILLS=[
 ['Vier langsame Wiederholungen','Zeig dieselbe Gerade viermal. Lass den zweiten Handschuh auf Höhe deiner Schläfe umkehren. Halte die Endlage jeweils kurz und vergleiche sie mit Folge 14.',14],
 ['Vier mit Blick auf die freie Hand','Behalte die Bewegung bei. Prüfe, wie hoch die freie Hand im Verhältnis zum Kinn bleibt, auch wenn sich dein Kopf zur Seite neigt. Nimm Folge 17 als Bildvorlage.',17],
 ['Vier im eigenen Rhythmus','Lass die Pause in der Endlage weg. Filme die ganze Serie mit beiden Füßen im Bild. Schau danach nur auf den ersten und letzten Rückweg. Bleibt die Höhe gleich?',16]
]
const QUIZ=[
 {frame:341,id:2,q:'Wo ist die Schlaghand nach dem Bogen?',choices:['Unter dem Kinn','Über der Stirn'],correct:0,result:'Die Faust liegt vor der Brust. Beim Zurückdrehen steigt sie wieder auf.'},
 {frame:1077,id:12,q:'Was verrät der breite Ansatz über den Rückweg?',choices:['Die Faust muss tief enden.','Das ist hier noch offen.'],correct:1,result:'Trotz des breiten Ansatzes kommt die Faust in dieser Folge über die Stirn zurück.'},
 {frame:750,id:7,q:'Was würdest du hier als Nächstes prüfen?',choices:['Wie fest der Schlag war','Die Höhe der freien Hand'],correct:1,result:'Die freie Faust steht unter dem Kinn. Die Kraft lässt sich aus diesem Standbild nicht beurteilen.'}
]
