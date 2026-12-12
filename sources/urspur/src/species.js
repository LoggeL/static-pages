import {hypsi} from './dino/hypsi-spec.js'
import {plesio} from './dino/plesio-spec.js'
import {mosa} from './dino/mosa-spec.js'
// Rings run along +Z from the tail tip to the base of the skull.
// Each section gives z, centre height, width radius and height radius.
export const species={
  hypsi,
  tri:{
    core:[0,1.86,.627,.332,.26,.293],
    name:"Triceratops",short:"Triceratops",type:"Pflanzenfresser",range:"Seeufer und Wiesen",tip:"Achte auf den breiten Nackenschild im Gras. In der Nähe seiner Herde geht der Dreihornträger zum Gegenangriff über.",
    mass:7400, speed:6.4, walk:.62, sense:1, temper:.5, resistance:1, points:260, size:1, view:2.1, radius:1.04,
    palette:[0x638278,0x243b3d,0xc2b887,0xd78f49,0x131f25],
    tail:-1.22, neck:1.05, head:[2.15,2.14], jaw:[2.26,2.4], crest:1,
    body:[[-4.7,1.3,.008,.01],[-4.36,1.36,.1,.11],[-3.4,1.52,.23,.27],[-2.4,1.75,.39,.45],[-1.65,2.02,.57,.62],[-1.1,2.11,.86,.89],[-.35,2.03,1.04,1.07],[.48,2,1.03,1.02],[1.18,2.04,.84,.83],[1.75,2.21,.69,.65],[2.25,2.22,.55,.49],[2.54,2.2,.26,.3]],
    hind:[-.94,2.15,.66,.47,.135],front:[1.21,1.94,.64,.417,.086],
  },
  para:{
    core:[0,1.991,.649,.247,.24,.254],
    name:"Parasaurolophus",short:"Parasaurolophus",type:"Pflanzenfresser",range:"Schilf und Auen",tip:"Sein tiefer Ruf trägt weit über das Wasser. Die ganze Gruppe flieht, sobald ein Tier die Pirsch bemerkt.",
    mass:2600, speed:9, walk:1.05,sense:1.16,temper:0,resistance:.83,points:220,size:1,view:2.34,radius:.86,
    palette:[0xc78b45,0x723931,0xf0cd88,0xe65a32,0x402834],
    tail:-1.22, neck:1.12, head:[2.49,3.46], jaw:[2.67,3.38],crest:1,
    body:[[-5.7,1.12,.01,.015],[-5,1.36,.09,.16],[-4,1.65,.21,.33],[-2.8,1.95,.32,.55],[-1.45,2.33,.52,.76],[-.9,2.4,.74,.92],[0,2.18,.81,1.03],[.82,2.06,.68,.88],[1.42,2.19,.47,.62],[1.84,2.68,.37,.45],[2.1,3.19,.314,.344],[2.52,3.5,.27,.25],[2.76,3.48,.21,.22]],
    hind:[-.79,2.34,.53,.45,.32],front:[1.16,1.85,.44,.2,.13]
  },
  stego:{
    core:[0,1.761,.669,.307,.268,.324],
    name:"Stegosaurus",short:"Stegosaurus",type:"Pflanzenfresser",range:"Farnwald und Felshänge",tip:"Zwischen den Farnen sind die roten Rückenplatten gut zu erkennen. Weiche seinem stacheligen Schwanz aus.",
    mass:4750,speed:5.7,walk:.52,sense:.9,temper:.36,resistance:1.4,points:360,size:1,view:1.94,radius:1,
    palette:[0x66886a,0x314733,0xdac989,0xd35233,0x202c2b],
    tail:-1.52,neck:1.44,head:[2.94,1.28],jaw:[3.03,1.18],
    body:[[-5.61,1.73,.014,.02],[-5.12,1.69,.13,.14],[-4.46,1.65,.26,.24],[-3.3,1.82,.38,.4],[-2.1,2.06,.58,.67],[-1.34,2.16,.85,.97],[-.62,2.16,1.03,1.18],[.19,1.98,.97,1.09],[1,1.81,.73,.81],[1.63,1.64,.52,.54],[2.22,1.47,.35,.37],[2.91,1.33,.21,.27],[3.13,1.23,.16,.14]],
    hind:[-1.08,2.28,.6,.51,.19],front:[1.36,1.65,.5,.32,.11]
  },
  raptor:{
    core:[0,1.727,.588,.135,.123,.18],
    name:"Deinonychus",short:"Deinonychus",type:"Räuber",range:"Flussbett und Unterholz",tip:"Ein leises Keckern verrät das Rudel. Die kleinen Jäger wechseln schnell die Richtung und umkreisen dich.",
    mass:82,speed:11.5,walk:1.28,sense:1.22,temper:1,resistance:.65,points:290,size:.54,view:1.02,radius:.49,
    palette:[0x397778,0x182940,0xc6ceab,0xff8844,0x152330],
    tail:-.83,neck:.94,head:[1.93,2.44],jaw:[2.11,2.42],
    body:[[-4.42,1.8,.005,.01],[-3.96,1.79,.06,.076],[-3.18,1.77,.12,.12],[-2.03,1.79,.18,.18],[-1.11,1.81,.29,.29],[-.49,1.83,.438,.46],[.07,1.8,.48,.55],[.62,1.77,.43,.48],[1.13,1.85,.31,.36],[1.48,2.21,.239,.28],[1.71,2.48,.22,.21],[2.05,2.51,.19,.16],[2.3,2.53,.1,.1]],
    hind:[-.37,1.85,.38,.33,.41]
  },
  rex:{
    core:[0,2.705,.843,.314,.29,.261],
    name:"Tyrannosaurus rex",short:"T. rex",type:"Großräuber",range:"Roter Grat und Hochland",tip:"Er wacht über den Roten Grat. Sein Brüllen kündigt den Angriff an. Ein Biss genügt, um dich zurück ins Lager zu schicken.",
    mass:8650,speed:10,walk:1.19,sense:1.28,temper:1,resistance:5.72,points:730,size:1,view:3.26,radius:1.15,
    palette:[0xaa5e36,0x452a29,0xe0b580,0xefac39,0x281e27],
    tail:-1.75,neck:1.43,head:[3.05,3.91],jaw:[3.57,3.77],
    body:[[-7.17,2.33,.012,.02],[-6.58,2.23,.111,.135],[-5.37,2.14,.242,.287],[-4.16,2.23,.337,.46],[-2.91,2.6,.51,.722],[-1.65,2.94,.737,.958],[-.82,3,.914,1.09],[.13,2.87,.975,1.19],[1.1,2.82,.874,1.02],[1.87,2.99,.679,.801],[2.45,3.52,.571,.71],[2.9,3.92,.54,.617],[3.52,3.99,.458,.5],[3.8,3.98,.38,.36]],
    hind:[-.72,3.06,.762,.667,.43]
  },
  brachio:{
    core:[0,4.044,1.177,.541,.508,.538],
    name:"Brachiosaurus",short:"Brachiosaurus",type:"Pflanzenfresser",range:"Nebelbucht und Waldlichtungen",tip:"Über den Wipfeln ragt sein Kopf aus dem Nebel. Du erkennst sie zwischen den Bäumen oft zuerst am langen Hals.",
    mass:42000,speed:4,walk:.57,sense:.93,temper:0,resistance:2.65,points:620,size:1,view:4.42,radius:1.85,
    palette:[0x677d8d,0x35485e,0xd4bf90,0xe0a766,0x202c36],
    tail:-2.89,neck:2.6,head:[6.49,11.31],jaw:[6.68,11.22],
    body:[[-11.55,1.12,.01,.016],[-10.6,1.35,.124,.135],[-8.23,1.88,.26,.309],[-5.68,2.44,.507,.649],[-3.56,3.52,.814,1.03],[-2.29,4.01,1.234,1.41],[-.87,4,1.685,1.84],[.83,4.2,1.797,1.964],[2.58,4.75,1.38,1.658],[3.52,5.25,.931,1.19],[4.32,6.53,.698,.882],[4.96,8.35,.546,.611],[5.49,10.06,.398,.47],[5.97,11.04,.31,.359],[6.58,11.36,.315,.29],[6.93,11.35,.19,.2]],
    hind:[-1.86,3.96,1.05,.72,.112],front:[2.35,4.5,1.08,.693,.048]
  },
  spino:{
    core:[0,2.303,1.223,.279,.28,.364],
    name:"Spinosaurus",short:"Spinosaurus",type:"Großräuber",range:"Sumpf und Nordufer",tip:"Das hohe Segel ragt auch im Schilf weit hervor. Am Wasser nähert sich der Räuber besonders schnell.",
    mass:7900,speed:8.1,walk:1.04,sense:1.16,temper:1,resistance:1.9,points:560,size:1,view:2.54,radius:1.12,
    palette:[0x557578,0x253545,0xd5c598,0xde6635,0x172b32],
    tail:-1.53,neck:1.88,head:[3.48,3.41],jaw:[3.68,3.41],
    body:[[-7.9,1.52,.015,.029],[-7.36,1.61,.12,.33],[-6.32,1.73,.21,.54],[-5.04,1.81,.29,.651],[-3.79,1.86,.42,.71],[-2.25,2.24,.61,.794],[-1.08,2.48,.792,.98],[.15,2.42,.911,1.13],[1.29,2.42,.824,.98],[2.12,2.54,.59,.63],[2.7,2.86,.459,.55],[3.2,3.35,.379,.46],[3.69,3.51,.39,.35],[4.06,3.4,.24,.21]],
    hind:[-.876,2.4,.662,.52,.34]
  },
  plesio,mosa
}
export const ids=Object.keys(species)
