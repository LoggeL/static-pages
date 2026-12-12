// Die Montage ändert keine Reihenfolge innerhalb der jeweiligen Aufnahme.
// Phase 0 bezeichnet den Bezugspunkt im Paar, alle Bildnummern beginnen bei 0.
const PAIRS=[
 {
  name:'Der Ansatz',a:468,b:1188,lo:-18,hi:45,focus:6,ids:[4,14],
  sync:'In Folge 4 und 14 steht die rechte Gerade bei 15,60 und 39,60 Sekunden vorn. Ab hier läuft der Vergleich mit demselben Bildschritt.',
  phases:[
   [0,'Gerade','Die rechte Faust ist vorn. Die Linke steht beide Male fast am selben Ort. Merk dir den Abstand zwischen linkem Handschuh und Schulter.'],
   [4,'Wechsel','Die Rechte kommt zurück. Bei A löst sich die Linke schon zur Seite. Bei B bleibt der Handschuh noch vor dem Oberarm, während sich das Brustabzeichen bewegt.'],
   [6,'Ansatz','Schau auf den weißen Streifen an der Schulter. Er ist in beiden Bildern fast am selben Platz. Bei A holt die Faust weit seitlich aus. Bei B verdeckt sie noch den Oberarm.'],
   [10,'Bogen','Vier Bilder später erreichen beide Fäuste fast dieselbe Höhe. Die erste hat seitlich Schwung geholt. Die zweite zieht mit der Drehung von Schulter und Rumpf in den Bogen.'],
   [14,'Durchzug','Jetzt sinkt die Faust in A unter den Ellenbogen. In B zieht sie quer vor der Stirn weiter. Das ist bei diesem Paar ein gut sichtbarer Unterschied am Ende. Die Erklärung liegt früher.']
  ]
 },
 {
  name:'Das Timing',a:407,b:1257,lo:-26,hi:37,focus:-6,ids:[3,15],
  sync:'Hier sind die Aufnahmen auf die Passage vor dem Kopf ausgerichtet. In Folge 3 dauert der Wechsel nach der Geraden länger als in Folge 15.',
  phases:[
   [-12,'Gerade','Beobachte die Linke, während die Rechte noch vorn ist. Wie lange bleibt die linke Faust vor dem Oberkörper?'],
   [-8,'Tiefpunkt','Die linke Faust ist in A gerade ganz unten. In B steigt sie schon wieder. Die Hände sind in verschiedenen Phasen, obwohl der spätere Bogen fast gleichzeitig kommt.'],
   [-6,'Ansatz','In A geht der Handschuh deutlich nach außen. In B bleibt er näher am Oberarm und steigt bereits an. Die Bewegung in die Tiefe ist aus diesem Winkel verkürzt.'],
   [-2,'Drehung','Der helle Streifen an der Schulter zieht vor. Bei A ist die Faust weiter außen angelaufen. Bei B steigt sie früher vor dem Körper hoch. Beide Arme laufen jetzt in den Bogen.'],
   [4,'Durchzug','Bei A sinkt der Handschuh. Bei B bleibt der Arm hoch und ein Teil der Faust läuft aus dem Bild. Die Spur setzt dort aus.']
  ]
 },
 {
  name:'Die Gegenprobe',a:333,b:1082,lo:-30,hi:33,focus:-6,ids:[2,12],
  sync:'Folge 2 aus dem frühen und 12 aus dem späteren Block. Die Buchstaben bezeichnen hier die Position im Vergleich. Beide Haken beginnen breit.',
  phases:[
   [-12,'Wechsel','Die Rechte kommt in Folge 2 schon zurück, in Folge 12 steht sie noch weiter vorn. Deshalb folgt der Start der Linken leicht versetzt.'],
   [-9,'Öffnen','In A nähert sich die Linke bereits dem Rand. Bei B liegt sie noch vor dem Körper. Geh drei Bilder weiter.'],
   [-6,'Ansatz','Auch in Folge 12 öffnet sich der Arm deutlich zur Seite. In Folge 2 ist die Faust schon außerhalb des Bilds. Dieser spätere Versuch ähnelt im Ansatz der ersten Variante.'],
   [0,'Bogen','Beide Fäuste kommen von weit außen über den Kopf. Aus der Breite allein lässt sich der Anteil von Arm und Körper an dieser Bewegung nicht ablesen.'],
   [5,'Durchzug','Die Faust sinkt in beiden Bildern, in Folge 2 deutlich tiefer. Ein später hoher Rückweg kann also auch auf einen weiten Ansatz folgen.']
  ]
 },
 {
  name:'Der Wechsel',a:555,b:661,lo:-40,hi:35,focus:-9,ids:[5,6],
  sync:'Zwei unmittelbar aufeinanderfolgende Versuche. Die Montage richtet sie am späten Bogen aus. Die Tiefpunkte zu Beginn liegen im Vergleich acht Bilder auseinander.',
  phases:[
   [-18,'Gerade','In Folge 5 steht die Rechte noch vorn. In Folge 6 ist sie schon näher am Körper. Alex nimmt sich dort für den Übergang mehr Zeit.'],
   [-12,'Wechsel','In A beginnt die linke Faust erst, nach außen zu gehen. In B steigt sie vor der Schulter und der Ellenbogen ist darunter.'],
   [-9,'Ansatz','Folge 5 holt Schwung zur Seite. Folge 6 zeigt den geraderen Beginn. Die Faust bleibt vor dem Arm, während sich Schulter und Brust weiterdrehen.'],
   [-5,'Drehung','Bei A zieht der Arm von außen in den Bogen. Bei B kommt der Ellenbogen mit der Schulter hoch. Achte auf den Ärmel und den Reißverschluss.'],
   [1,'Durchzug','Die Faust zieht in Folge 5 nach unten. In Folge 6 bleibt der sichtbare Unterarm höher. Der rechte Bildrand schneidet den Handschuh ab.']
  ]
 }
]
// Fenster, Gerade, Haken vor dem Kopf, späte Phase, Rückweg, Ansatz und Durchzug.
const EVENTS=[
 [219,291,238,259,264,277,254,261,'Der erste Haken beginnt tief',
  'Nach der rechten Geraden fällt die Linke im Bild auffällig weit ab. Dann öffnet Alex den Arm seitlich und führt ihn im Bogen über die Mitte.',
  'Verfolge die Faust vom Kinn nach unten. Erst nach diesem Absenken wird der Weg zur Seite besonders groß.',
  'Der tiefe Start ist bei dieser Wiederholung ausgeprägt. Vergleiche mit Folge 4, wo die Faust viel höher ansetzt.'],
 [298,369,314,333,341,354,327,335,'Der Arm öffnet früh',
  'Während die Rechte zurückkommt, wandert der linke Handschuh bereits zur Seite. Er verlässt kurz das Bild. Die Schulter dreht mit, der Arm hat schon weit ausgeholt.',
  'Vergleiche bei 10,80 Sekunden den Abstand zwischen der Faust und dem Reißverschluss mit Folge 12 bei 35,83 Sekunden.',
  'Die äußerste Position der Faust fehlt. Der Weg bis zum Bildrand ist eine Untergrenze.'],
 [379,440,393,406,413,424,402,408,'Der Richtungswechsel nach der Geraden',
  'Die Linke bleibt zunächst nah am Oberkörper. Um 13,30 Sekunden erreicht sie ihren Tiefpunkt. Jetzt geht sie deutlich zur Seite und steigt von dort an.',
  'Gehe zwei Bilder vor und zurück. Die Faust geht im Bild nach links, während der Reißverschluss nach rechts läuft.',
  'In Folge 15 steigt die Linke nach der Geraden früher an. Ein Vergleich nach derselben Wartezeit kann den Unterschied verdecken.'],
 [452,511,467,479,485,493,475,482,'Der Arm holt seitlich Schwung',
  'Nach der Geraden bewegt sich die Schulter zur Bildmitte, die Faust gleichzeitig zum linken Rand. Bevor die Faust nach oben dreht, hat Alex den Arm seitlich weit geöffnet.',
  'Halte bei 15,80 Sekunden an und vergleiche mit 39,80 Sekunden. Schau erst auf die Schulterstreifen und danach auf die Handschuhe.',
  'In beiden Bildern liegt der Streifen fast in derselben Bildspalte. Die Faust ist hier etwa 120 Bildpunkte weiter außen.'],
 [522,586,539,554,559,569,546,556,'Der letzte breite Ansatz vor dem Wechsel',
  'Alex nimmt die Rechte zurück. Die Linke schwingt nach außen, bis der Handschuh am Rand angeschnitten wird. Erst dann zieht der Arm von der Seite über den Kopf.',
  'Bei 18,17 Sekunden ist die Faust unten. Zwei Bilder weiter ist sie fast vollständig am Bildrand. Achte in Folge 6 auf diesen Übergang.',
  'Diese Wiederholung liegt bereits im mittleren Videodrittel. Die rechnerische Drittelgrenze trennt die Techniken daher nur ungefähr.'],
 [617,698,636,656,663,674,652,658,'Die Hand bleibt länger vor dem Körper',
  'Die Linke kommt aus der tiefen Position vor dem Oberarm hoch. Der Ellenbogen bleibt zunächst unter ihr. Mit der Drehung kommen Schulter und Oberarm nach vorn und die Faust zieht in den Bogen.',
  'Schau bei 21,70 Sekunden auf die Faust über dem Ellenbogen. Verfolge erst den Ärmel, dann den roten Aufnäher bis 21,94 Sekunden.',
  'Das ist die erste klare Ausführung der zweiten Variante im Clip. Der Übergang dauert länger als in Folge 5.'],
 [700,781,719,739,749,767,735,744,'Der Oberkörper bewegt sich unter der Faust',
  'Die Linke beginnt nahe am Gesicht. Während sich die Vorderseite der Jacke nach rechts im Bild bewegt, steigt die Faust vor dem Oberarm auf. Der Ellenbogen folgt.',
  'Starte bei der Geraden. Beobachte, wie der seitliche Abstand zwischen Handschuh und Körper zustande kommt, obwohl der Handschuh selbst kaum zum linken Rand geht.',
  'Die Pause oben bei 25,00 Sekunden zeigt die Handschuhseite gut. Die entscheidende Bewegung ist zu diesem Zeitpunkt schon vorbei.'],
 [780,844,null,809,819,831,804,812,'Der Haken ohne klare Gerade',
  'Vor diesem Haken gibt es keine klar gestreckte Rechte. Die Linke zieht vor dem Gesicht hoch. Anschließend setzt Alex beide Hände ab.',
  'Beobachte, wie die Schulter den Oberarm mitführt. Vergleiche erst danach mit den Zweierfolgen.',
  'Hier fehlt der Übergang von der Geraden als gemeinsamer Zeitbezug. Beide Einzelhaken bleiben deshalb außerhalb der Messreihe.'],
 [844,917,null,877,888,896,873,881,'Aus der tiefen Ausgangslage',
  'Beide Handschuhe sind kurz am Hosenbund. Alex nimmt die Linke hoch und dreht den Oberkörper. Die Rechte bleibt zunächst unten.',
  'Vergleiche den Start mit dem vorigen Einzelhaken. Die Anfangshöhe und der Weg zurück unterscheiden sich schon aufgrund der Ausgangslage.',
  'Eine tiefe Hand am Ende allein würde diesen Versuch nicht zuverlässig zuordnen.'],

 [918,979,934,948,954,965,945,952,'Enger Start nach der Unterbrechung',
  'Wieder steht zuerst die Rechte vorn. Die Linke hebt sich fast vor dem Körper. Der Reißverschluss zieht dabei im Bild deutlich weiter nach rechts als die Faust.',
  'Halte bei 31,47 Sekunden an. Der Ellenbogen liegt noch unter dem Handschuh. Die Drehung führt die Bewegung weiter, bis der Unterarm vor der Stirn steht.',
  'Dies ist die erste von neun Zweierfolgen ohne weitere Unterbrechung.'],
 [989,1049,1005,1016,1021,1030,1012,1019,'Ein breiter Start im späteren Block',
  'Die Faust geht deutlich nach links und der Oberarm öffnet sich früh. Das ähnelt dem Beginn der ersten Variante. Später kommt die Linke auf Gesichtshöhe zurück.',
  'Wechsle vom Ansatz direkt zum Durchzug. Wenn du nur die Rückkehr gesehen hättest, hättest du das Ausholen erwartet?',
  'Der Film liefert hier zwei verschiedene Hinweise. Die zeitliche Position in der Aufnahme sagt wenig über den einzelnen Ansatz.'],
 [1053,1115,1068,1082,1087,1095,1077,1084,'Ein Test für die Erklärung',
  'Auch hier geht die Faust weit zum Rand. Das geschieht etwas später als in Folge 2, wenn man beide Hände am tiefsten Punkt des Übergangs vergleicht.',
  'Bei 35,83 Sekunden liegt die Faust noch über dem Ellenbogen. Kurz darauf öffnet sich der Arm deutlich. Am Ende läuft die Faust höher zurück als in Folge 2.',
  'Ein einzelnes Bild kann bei dieser Wiederholung täuschen. Vergleiche den Beginn und den weiteren Verlauf.'],
 [1116,1180,1132,1148,1156,1169,1143,1151,'Zurück zum geraderen Beginn',
  'Nach zwei breiteren Ansätzen hebt Alex die Linke wieder vor dem Oberarm an. Die Brust wandert im Bild nach rechts. Über die Schulter geht der Arm in den Bogen.',
  'Vergleiche bei der Ansicht Ansatz direkt die drei Nachbarbilder 11, 12 und 13. Bei 13 bleibt die Linke deutlich weiter im Bild.',
  'Die Rechte steht nach dem ersten Schlag tiefer als in Folge 17. Auch ein ähnlicher linker Haken kann mit unterschiedlicher Gegenhand einhergehen.'],
 [1177,1229,1187,1200,1203,1212,1195,1202,'Gerader vor, dann in den Bogen',
  'Innerhalb der ersten 0,23 Sekunden nach dem Vergleichsstart bleibt die Faust in einem schmalen Bereich des Bildes. Die Jacke bewegt sich schon. Dann zieht der Ellenbogen mit der Schulter nach und die Linke läuft quer.',
  'Schau bei 39,80 Sekunden zuerst auf die Linke, dann auf den weißen Schulterstreifen. Im Vergleich mit Folge 4 steht der Streifen fast gleich. Der Handschuh liegt hier noch vor dem Arm.',
  'Eine fast unveränderte seitliche Position ist mit einem Weg zur Kamera vereinbar. Wie weit die Faust nach vorn geht, bleibt offen.'],
 [1231,1287,1246,1257,1264,1271,1252,1259,'Früher Anstieg der Linken',
  'Die Linke steigt schon kurz nach der Geraden an. Zunächst wandert sie dabei nur wenig nach außen, bevor der Oberarm mit der Schulter hochkommt.',
  'Vergleiche den tiefsten Punkt des Handschuhs mit Folge 3. Hier wird der Weg nach oben sehr früh sichtbar. Bei der Geraden allein sehen die Aufnahmen ähnlicher aus.',
  'Während des Durchzugs fehlt die Hand kurz am rechten Rand. Aus der sichtbaren Handschuhseite lässt sich kein genauer Handflächenwinkel ableiten.'],
 [1289,1342,1303,1316,1321,1326,1311,1319,'Der Ellenbogen folgt der Faust',
  'Die Faust steigt nach einem kleineren seitlichen Weg vor dem Oberarm an. Während sich die Vorderseite der Jacke weiterdreht, zieht der Ellenbogen nach.',
  'Vergleiche mit Folge 11. Die Endposition liegt ähnlich hoch. Zu Beginn reicht die Faust in Folge 11 fast an den Bildrand.',
  'Ab dieser Folge liegen zwischen den vorgestreckten Geraden zweimal genau 60 Bilder.'],
 [1346,1405,1363,1376,1381,1391,1371,1379,'Kleiner seitlicher Auftakt',
  'Die Faust weicht ein Stück nach außen. Der Abstand zum Reißverschluss wächst weniger stark als in Folge 12. Danach führt Alex die Linke hoch vor dem Kopf vorbei.',
  'Schau auf die Rechte unter dem Kinn. Vergleiche mit Folge 7, in der die rechte Hand tiefer steht.',
  'Der geradere Beginn lässt Spielraum für seitliche Bewegung. Er verlangt keine senkrechte Linie auf dem Bildschirm.'],
 [1406,1457,1423,1436,1440,1446,1431,1439,'Letzter Haken vor dem Absetzen',
  'Die Faust nähert sich kurz dem linken Rand. Die gesamte Ausgangslage liegt hier im Bild weiter links als in Folge 14. Der Abstand zur Jacke wächst nur mäßig.',
  'Sieh dir erst die Gerade an und dann den Ansatz. So lässt sich unterscheiden, wo die Faust startet und wie weit sie sich von dort bewegt.',
  'Alex setzt nach dem Haken beide Hände ab. Der letzte Rückweg ist daher für einen Vergleich der Rückkehr ungeeignet.']
].map(([start,end,jab,cross,hold,back,wind,drive,title,look,cue,note],i)=>({id:i+1,start,end,jab,cross,hold,back,wind,drive,title,look,cue,note,third:i<4?0:i<11?1:2}))

// Die Ellenbogen sind aus der Ärmelkontur geschätzt. Die Faustmitten stammen aus TRACES.
const PASSAGES=[
 {anchor:468,id:4,first:480,elbows:[[285,300],[305,323],[324,350]],desc:'Die Faust zieht unter den Ellenbogen.'},
 {anchor:1188,id:14,first:1202,elbows:[[307,307],[321,322],[334,335]],desc:'Der Unterarm zieht auf Stirnhöhe quer.'}
]
const LENSES=[
 {name:'Schulter',title:'Wann nimmt die Schulter den Arm mit?',cue:'Folgen 5 und 6',pics:[547,651],ids:[5,6],
  caption:'Der Ring markiert den Bereich des Ellenbogens am Ärmel.',
  read:'Bei 18,23 Sekunden ist der Arm bereits weit seitlich geöffnet. Bei 21,70 Sekunden liegt der Ellenbogen noch unter der Faust. Schau nun bei beiden ein paar Bilder weiter auf den weißen Schulterstreifen.',
  result:'Im ersten Fall hat Alex Platz für den Bogen geschaffen, indem er mit dem Arm ausgeholt hat. Im zweiten bewegt sich die Faust zunächst gerader nach vorn. Durch das Weiterdrehen von Schulter und Rumpf ändert sich die Richtung des Arms. Die Phasen gehen ineinander über.',
  link:'Den Wechsel vergleichen',pair:4},
 {name:'Ausholen',title:'Wie früh löst sich die Faust vom Körper?',cue:'Folgen 2 und 12',pics:[327,1077],ids:[2,12],
  caption:'Markiert ist jeweils der seitlich geöffnete Arm.',
  read:'Der spätere Haken holt ebenfalls weit aus. Bei Folge 2 hat die Faust den linken Rand bereits verlassen. Bei Folge 12 steht sie kurz davor.',
  result:'Halte das Bild an, sobald die Faust den tiefsten Punkt erreicht. Wechsle dann ein Bild zurück und eins vor. Bei Folge 12 ist der frühe Ausschlag kleiner, zwei Bilder später öffnet sich der Arm ebenfalls weit. Das genaue Vergleichsfenster zählt.',
  link:'Beide Ansätze vergleichen',pair:3},
 {name:'Gegenhand',title:'Wo bleibt die Rechte nach der Geraden?',cue:'Folgen 7 und 17',pics:[750,1381],ids:[7,17],
  caption:'Der Ring markiert die rechte Faust.',
  read:'Bei 25,00 Sekunden liegt die rechte Hand vor der Brust. Bei 46,04 Sekunden steht die Oberkante des Handschuhs näher am Unterkiefer. Beide Male hatte die Linke wenig seitlich ausgeholt.',
  result:'Beobachte die Rechte relativ zum Kinn. Weil der Kopf mitgeht, kann dieselbe Handhöhe im Bild einen anderen Abstand zum Kinn bedeuten. Ob die Hand dicht an der Wange ist, kann nur ein zweiter Blickwinkel klären.',
  link:'Folge 17 abspielen',target:17},
 {name:'Beine & Hüfte',title:'Ähnliche Endpunkte, anderer Verlauf',cue:'Folgen 4 und 14',pics:[483,1203],alt:[468,1188],ids:[4,14],
  caption:'Die Senkrechte markiert die Beinmitte beim ersten Schlag.',
  read:'Ausgehend von der Geraden bewegt sich das im Bild linke Bein bei beiden Versuchen rund 95 Pixel zur Mitte. Nach einer halben Sekunde ist der Unterschied klein. Dazwischen liegt Folge 4 zeitweise weiter rechts.',
  result:'Ein größerer Körpereinsatz muss sich nicht in einem längeren seitlichen Weg des Knies zeigen. Die Aufnahme erfasst hier die Position in einer Bildzeile. Sie zeigt weder Fußdruck noch die Rotation der Hüfte im Raum.',
  link:'Beide im ganzen Bild',pair:1,wide:true},
 {name:'Einzelhaken',title:'Was ändert die Gerade davor?',cue:'Aktionen 8 und 9',pics:[819,885],ids:[8,9],
  caption:'Achte auf die Ausgangshöhe der rechten Hand.',
  read:'Beim ersten Einzelhaken bleibt die rechte Faust vor dem Oberkörper. Vor dem zweiten gehen beide Hände bis zum Bund. Es fehlt jeweils die klar erkennbare rechte Gerade.',
  result:'Bei den Kombinationen kommt die Rechte zurück, während Alex den linken Haken einleitet. Die Einzelhaken haben andere Ausgangsbedingungen. Deshalb bleiben sie in der Messreihe außen vor.',
  link:'Beide Hände beim Start',target:9}
]
const DRILLS=[
 ['Vor dem Bogen anhalten','Zeig jemandem Folge 4 und 14 nur bis 15,80 und 39,80 Sekunden. Lass die Person beschreiben, wo die linke Faust im Verhältnis zum Oberarm steht. Zeig erst danach den ganzen Haken.',4],
 ['Die eigene Erklärung testen','Nimm jetzt Folge 11 und 12 dazu. Wer den späteren Block allein am hohen Rückweg erkennt, soll den Ansatz vorhersagen. Löse dann mit der Zeitlupe auf und besprecht die abweichenden Hinweise.',12],
 ['Mit einer zweiten Kamera prüfen','Filmt dieselben Wiederholungen gleichzeitig frontal und von der Seite. Ein gemeinsames sichtbares Signal vor der Serie hilft beim Abgleich. Bleibt die Faust bei B frontal nah am Oberarm und geht seitlich gesehen bereits vor? Wann dreht die Schulter ein?',14]
]
const QUIZ=[
 {frame:474,id:4,q:'Was hat Alex hier schon gemacht?',choices:['Mit dem linken Arm ausgeholt','Die Faust dicht vor dem Oberarm gehalten'],correct:0,result:'Die Faust ist am linken Rand. Die Schulter dreht währenddessen zur Mitte. So hat der Arm seitlich Schwung geholt.'},
 {frame:1194,id:14,q:'Wie weit geht die Linke nach vorn?',choices:['Sie bewegt sich kaum.','Das bleibt aus dieser Sicht offen.'],correct:1,result:'Die Faust bleibt fast in derselben Bildspalte. Alex beschreibt einen Weg nach vorn. Die Strecke zur Kamera lässt sich dabei nicht ablesen.'},
 {frame:1077,id:12,q:'Was verrät der breite Ansatz über den Rückweg?',choices:['Die Faust muss tief zurückkommen.','Der Rückweg ist noch offen.'],correct:1,result:'Folge 12 beginnt breit und kommt hoch zurück. Eine einzelne Phase genügt für diese Zuordnung nicht.'}
]
