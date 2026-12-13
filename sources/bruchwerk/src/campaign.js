import {lotCount} from './district.js'
import {sites} from './sites.js'
import {toppled,totalTiles} from './domino.js'

// All objectives read simulation state. A roof that has merely lost contact
// with its columns still has to fall to the target height before it counts.
const percent=(label,goal,measure='mass')=>({label,goal,measure,unit:'%'})
const mass=n=>percent('Abriss',n)
const water=n=>percent('Wasser ablassen',n,'water')
const count=(label,n,measure)=>({label,goal:n,measure,unit:''})
const low=(label,goal,measure,y)=>({...percent(label,goal,measure),y})
const contracts=[]
function job(site,title,text,par,limit,goal,extra={}){
  contracts.push({site,title,text,par,limit,goal,tools:[0,1,2,3,4],...extra})
}
job(10,'Stadtumbau','Triff die unteren Etagen mit der Druckwelle. Ein Block zählt, wenn 70 % der Masse gefallen, verschoben oder zerbrochen sind.',8,16,count('Blöcke geräumt',6,'blocks'))
job(0,'Schichtende','Reiße mindestens 65 % des Kesselhauses ab. Jedes Werkzeug kostet einen Zug.',4,8,mass(65))
job(11,'Kugelregen','Öffne die roten Schieber und sammle 200 Kugeln in den beiden Wannen. Warte, bis sie sich gesetzt haben.',2,5,count('Kugeln gesammelt',200,'grain'),{duration:35,settle:12})
job(5,'Wasser marsch','Lass 45 % des Stausees ins Flussbett strömen. Der Pegel zählt, sobald das Wasser durch die Mauer tritt.',2,5,water(45),{duration:60})
job(12,'Lastprobe','Lass fünf Wagen der unbemannten Testbahn ins Kiesbett fallen. Der erste Eingriff setzt den Zug in Bewegung.',2,6,count('Wagen im Tal',5,'train'),{duration:26,settle:13})
job(13,'Doppelte Flut','Staue zuerst 22 % der Wassermenge im Zwischenbecken. Leite danach mindestens 12 % ins Tal ab.',6,12,percent('Im Tal',12,'cascade'),{checkpoint:22,duration:95,settle:16})
job(1,'Freier Himmel','Bring 80 % des oberen Turmrands unter sieben Meter. Beobachte, wie die Schale kippt.',3,6,low('Turmrand unter 7 m',80,'rim',7))
job(7,'Hakenlos','Setze den roten Container im Stück auf dem Boden ab. Der Ausleger muss stehen bleiben.',1,3,count('Container abgesetzt',1,'cargo'),{guard:'boom',guardLabel:'Ausleger erhalten',tools:[0,3,4]})
job(2,'Neue Durchfahrt','Lass die mittleren acht Meter der Fahrbahn unter vier Meter fallen. Es zählen alle 16 Platten.',2,5,low('Mittelteil unter 4 m',85,'gap',4))
job(3,'Glasbruch','Zerbrich mindestens 45 der 66 Glasfelder. Auch Scheiben, die erst beim Aufprall zerspringen, zählen.',4,8,count('Glasfelder',45,'panes'))
job(4,'Drei auf einen Streich','Bring bei allen drei Silos mindestens die Hälfte des obersten Rings unter sechs Meter.',4,8,count('Silos gefallen',3,'silos'))
job(8,'Räumdienst','Befreie mindestens sechs Autos aus ihren Stellplätzen. Ein Sturz von mindestens einem Meter oder ein Totalschaden zählt.',4,8,count('Autos geräumt',6,'cars'))
job(9,'Dachstuhl','Bring 85 % der roten Dachplatten unter drei Meter. Nutze das Eigengewicht des Dachstuhls.',3,6,low('Dach unter 3 m',85,'roof',3))
job(6,'Getrennte Wege','Löse den mittleren Steg aus den beiden Fördertürmen und bring ihn unter vier Meter.',2,5,low('Steg unter 4 m',100,'span',4))

job(14,'Doppelspur','Kippe mindestens 80 der '+totalTiles+' Platten um. Die rote Startplatte kann beide Ketten gleichzeitig auslösen.',1,4,count('Platten gekippt',80,'tiles'),{duration:35,settle:20})

job(15,'Erster Abguss','Klicke auf beide Kessel, um sie zu kippen. Fülle mindestens 12 m³ Metall in jede Form.',2,6,count('Je Form in m³',12,'mold'),{duration:41,settle:16})

job(16,'Schwallwelle','Klicke auf die roten Kupplungen. Verdränge mit den Felsen mindestens 300 m³ Wasser über die helle Wehrkante.',3,6,count('Überlauf in m³',300,'spill'),{duration:44,settle:16})

job(17,'Freie Fahrt','Die Brücke ist zu niedrig. Öffne eine Durchfahrt für den Kahn. Fünf Container müssen die Zielflaggen erreichen. Der erste Zug startet die Fahrt.',3,7,count('Container im Ziel',5,'freight'),{duration:44,settle:32,guard:'shipment',guardLabel:'Kahn und fünf Container retten'})

export const primary=contracts
export const mastery=[]
function challenge(site,title,text,par,limit,goal,extra={}){
  mastery.push({site,title,text,par,limit,goal,tools:[0,1,2,3,4],master:true,...extra})
}
challenge(10,'Großbaustelle','Räume mindestens 20 Blöcke zu je 70 %. Die Stege im Zentrum können eine Kettenreaktion auslösen.',24,39,count('Blöcke geräumt',20,'blocks'))
challenge(0,'Nur mit Stahl','Erreiche 82 % Abriss allein mit der Abrissbirne.',5,9,mass(82),{tools:[0]})
challenge(11,'Feinsortierung','Sammle mindestens 130 Kugeln pro Wanne. Die schwächere Seite entscheidet.',2,4,count('Pro Wanne',130,'balanced'),{duration:30,settle:12})
challenge(5,'Unter Druck','Lass 75 % des Wassers ab. Mindestens eine der beiden blauen Kabinen muss oben bleiben.',3,6,water(75),{guard:'cabins',guardLabel:'Eine Kabine sichern',duration:65})
challenge(12,'Abgekuppelt','Lass die gelbe Lok das östliche Brückenende erreichen. Mindestens drei Wagen müssen ins Tal fallen.',2,6,count('Wagen im Tal',3,'tail'),{duration:30,settle:16,guard:'loco',guardLabel:'Lok ins Ziel bringen'})
challenge(13,'Flussregler','Bring 25 % des Seewassers ins Tal. Mindestens eine Station mit rotem Dach muss stehen bleiben.',8,14,percent('Im Tal',25,'cascade'),{duration:92,settle:16,guard:'station',guardLabel:'Eine rote Station erhalten'})
challenge(1,'Falllinie','Erreiche 90 % Abriss am Kühlturm. Zur Verfügung stehen nur Trennsäge und Fallgewicht.',3,6,mass(90),{tools:[2,4]})
challenge(7,'Feierabend','Demontiere mindestens 84 % des Turmkrans, einschließlich des schweren Gegengewichts.',3,5,mass(84))
challenge(2,'Brückentage','Bringe mit der Trennsäge mindestens 75 % der Brücke zum Einsturz.',2,5,mass(75),{tools:[4]})
challenge(3,'Schmaler Fuß','Bringe das obere Drittel des Kontors unter fünf Meter. Die Druckwelle ist nicht verfügbar.',4,7,low('Oberbau unter 5 m',86,'penthouse',5),{tools:[0,2,3,4]})
challenge(4,'Schnittgut','Reiße mindestens 90 % des Silowerks mit Magnet und Trennsäge ab.',4,7,mass(90),{tools:[3,4]})
challenge(8,'Bodenhaftung','Bringe alle acht Wagen zu Fall. Du hast nur die Abrissbirne und das Fallgewicht.',5,9,count('Autos geräumt',8,'cars'),{tools:[0,2]})
challenge(9,'Zimmermann','Entferne mindestens 92 % des Speichers, ohne eine Druckwelle einzusetzen.',4,7,mass(92),{tools:[0,2,3,4]})
challenge(6,'Beide Türme','Reiße 90 % der Türme mit Abrissbirne und Trennsäge ab.',5,8,mass(90),{tools:[0,4]})

challenge(14,'Auf einer Spur','Kippe 45 orange Platten und zerbrich mindestens acht Glasfelder am Ende der Bahn. Lass die blaue Reihe stehen.',1,3,count('Orange gekippt',45,'finish'),{tools:[0],guard:'blue',guardLabel:'Blau schützen',duration:34,settle:22})

challenge(15,'Maßarbeit','Gieße pro Form 7 bis 12 m³ Metall. Klicke erneut zum Stoppen und warte, bis der Guss zur Ruhe kommt.',4,7,count('Je Form in m³',7,'mold'),{guard:'fill',guardLabel:'Maximal 12 m³ pro Form',duration:53,settle:23})

challenge(16,'Gleichklang','Erreiche am Wehr einen Spitzenabfluss von 280 m³/s. Plane die Auslösung der drei Kupplungen so, dass sich die Wellen treffen.',3,5,count('Spitze in m³/s',280,'crest'),{duration:31,settle:12,guard:'gantry',guardLabel:'Querträger erhalten'})

challenge(17,'Volle Ladung','Öffne mit der Säge eine Durchfahrt für alle sechs Container. Die beiden Pfeiler auf der linken Seite der Brücke müssen stehen bleiben.',2,5,count('Container im Ziel',6,'freight'),{tools:[4,3],duration:38,settle:31,guard:'shipment',guardLabel:'Westpfeiler und Fracht erhalten'})

export const chapters=[primary,mastery]
export function getJob(chapter,index){
  if(chapter===2){
    const site=sites[index]
    return {site:index,title:site.name,text:'Alle Werkzeuge und unbegrenzte Züge. Baue nach Belieben neu auf oder probiere eine andere Baustelle.',
      goal:site.voyage?count('Container im Ziel',6,'freight'):site.surge?count('Überlauf in m³',Math.round(44*30.8*site.water),'spill'):site.casting?count('Je Form in m³',19,'mold'):site.domino?count('Platten gekippt',totalTiles,'tiles'):site.city?count('Blöcke geräumt',lotCount,'blocks'):site.water?water(100):mass(100),tools:[0,1,2,3,4],free:true,limit:Infinity,par:Infinity}
  }
  return chapters[chapter][index]
}
export function findSite(id){return sites.findIndex(s=>s.id===id)}
export function route(hash){
  const [id,kind]=hash.replace(/^#/,'').split('/')
  const site=findSite(id)
  if(site<0)return [0,0]
  if(kind==='frei')return [2,site]
  const chapter=kind==='profi'?1:0
  const i=chapters[chapter].findIndex(j=>j.site===site)
  return i>=0?[chapter,i]:[2,site]
}
export function pathFor(chapter,index){
  return '#'+sites[getJob(chapter,index).site].id+['','/profi','/frei'][chapter]
}
export function score(job,actions){
  if(job.free||actions>job.limit)return 0
  return actions<=job.par?3:actions<=Math.ceil((job.par+job.limit)/2)?2:1
}
export class Contract {
  constructor(job,sim){
    this.job=job
    this.sim=sim
    this.phase=job.free?'free':'open'
    this.value=0;this.stars=0;this.started=-1
    this.until=0;this.pending=-1;this.reason=''
    this.parts=sim.parts
    this.groups=[]
    const spec=job.goal.measure
    const filter=fn=>this.groups.push(this.parts.filter(fn))
    if(sim.site.domino)filter(p=>p.role==='tile')
    if(spec==='rim')filter(p=>p.arc?.k===10)
    if(spec==='gap')filter(p=>p.role==='deck'&&p.pos.y>8&&Math.abs(p.pos.x)<4.23)
    if(spec==='span')filter(p=>p.role==='deck'&&Math.abs(p.pos.x)<3.15&&p.pos.y>9)
    if(spec==='roof')filter(p=>p.role==='roof')
    if(spec==='penthouse')filter(p=>p.home.y>=12.57&&p.mat!=='glass')
    if(spec==='silos')for(const x of [-6.3,0,6.3])filter(p=>p.arc?.x===x&&p.arc.k===(x===0?7:5))
    this.targets=this.groups.flat()
    this.previous=0
  }
  get remaining(){return Math.max(0,this.job.limit-this.sim.actions)}
  get allowed(){return this.phase==='won'||this.phase==='free'||(this.phase==='open'&&this.remaining>0)}
  get left(){return this.job.duration?Math.max(0,this.job.duration-(this.started<0?0:this.sim.time-this.started)):Infinity}
  start(){
    if(this.started<0)this.started=this.sim.time
    if(this.remaining<=0&&this.phase==='open')this.phase='settling'
  }
  // Recover the mass-weighted height of all descendants of a target block.
  heights(){
    const values=new Map()
    for(const a of this.sim.k.parts)if(a&&!a.gone&&!a.tool){
      const p=a.source||a
      if(p.gone)values.set(p,(values.get(p)||0)+a.mass*a.pos.y/p.mass)
    }
    return p=>p.gone?(values.get(p)??0):p.pos.y
  }
  measure(){
    const s=this.sim,g=this.job.goal,ps=this.parts
    switch(g.measure){
      case 'mold':return Math.min(s.cast.report[1],s.cast.report[2])
      case 'tiles':case 'finish':{
        let left=0,right=0
        for(const p of this.targets)if(toppled(p))p.side<0?left++:right++
        this.tipped=left+right
        this.lines=[left,right]
        this.finish=s.parts.filter(p=>p.role==='finish'&&p.side<0&&p.gone).length
        return g.measure==='tiles'?this.tipped:left
      }
      case 'freight':return s.shipment.measure()
      case 'blocks':return s.lots.filter(l=>l.cleared/l.mass>=.7).length
      case 'mass':return s.progress
      case 'train':case 'tail':return s.train.cars.slice(1).filter(p=>p.pos.y<4.2).length
      case 'cascade':return s.water.escaped
      case 'water':return s.water.percent
      case 'spill':return s.water.report[0]-s.water.report[1]
      case 'crest':return s.water.report[14]
      case 'grain':case 'balanced':{
        let a=0,b=0
        for(const p of s.grains){
          const {x,y,z}=p.pos
          if(Math.abs(Math.abs(x)-10.26)<3.07&&Math.abs(z)<2.92&&y<3.31&&Math.abs(p.body.vel.y)<1.76){
            if(x<0)a++
            else b++
          }
        }
        this.bins=[a,b]
        return g.measure==='grain'?a+b:Math.min(a,b)
      }
      case 'panes':return s.totalGlass
      case 'cargo':{
        const p=ps.find(p=>p.cargo)
        return !p.gone&&p.pos.y<1.53&&p.body?.vel.length()<.89?1:0
      }
      case 'cars':return ps.filter(p=>p.role==='car'&&(p.gone||p.pos.y<p.home.y-1)).length
      case 'silos':{
        const h=this.heights()
        return this.groups.filter(group=>group.filter(p=>h(p)<6).length>=group.length*.5).length
      }
      default:{
        const h=this.heights()
        return 100*this.targets.filter(p=>h(p)<g.y).length/Math.max(1,this.targets.length)
      }
    }
  }
  protected(){
    switch(this.job.guard){
      case 'shipment':{
        const f=this.sim.shipment
        return !f.hull.gone&&f.aboard>=this.job.goal.goal&&(!this.job.master||f.supports.every(p=>p.fixed))
      }
      case 'gantry':return this.parts.every(p=>p.role!=='portal'||p.fixed)
      case 'fill':return Math.max(this.sim.cast.report[1],this.sim.cast.report[2])<=12
      case 'blue':return this.lines[1]===0
      case 'station':return [-1,1].some(sign=>this.parts.filter(p=>p.role==='booth'&&p.wall==='upper'&&p.fixed&&p.home.x*sign>0).length===4)
      case 'loco':return this.sim.train.cars[0].pos.y>=6
      case 'boom':return this.parts.filter(p=>p.role==='boom'&&p.fixed).length>=9&&!this.parts.find(p=>p.cargo).gone
      case 'cabins':return [-1,1].some(sign=>this.parts.filter(p=>p.role==='shed'&&p.fixed&&p.home.x*sign>0).length===2)
      default:return true
    }
  }
  update(){
    const s=this.sim,job=this.job
    if(job.checkpoint&&s.water.middle>=job.checkpoint)this.checkpoint=true
    this.value=Math.floor(this.measure()+.0001)
    if(this.phase==='won'||this.phase==='lost'||job.free||!s.actions)return
    if(!this.protected()){
      this.phase='lost'
      if(job.guard==='shipment'){
        this.reason=s.shipment.hull.gone?'Kahn beschädigt':s.shipment.aboard<job.goal.goal?'Fracht verloren':'Westpfeiler verloren'
        return
      }
      this.reason=job.guard==='gantry'?'Querträger beschädigt':job.guard==='fill'?'Eine Form ist zu voll':job.guard==='blue'?'Blaue Reihe umgestoßen':job.guard==='station'?'Beide Stationen verloren':job.guard==='loco'?'Lok abgestürzt':job.guard==='boom'?'Ausleger oder Ladung beschädigt':'Beide Kabinen verloren'
      return
    }
    if(this.value>=job.goal.goal&&(job.guard!=='fill'||s.cast.settled>.75)&&(job.goal.measure!=='finish'||this.finish>=8)&&(!job.checkpoint||this.checkpoint)&&(job.guard!=='loco'||s.train.cars[0].arrived)){
      if(this.pending<0)this.pending=s.time
      if(s.time-this.pending>=(job.guard?1.18:job.goal.measure==='mass'||job.goal.measure==='water'?0:.41)){
        this.phase='won'
        this.stars=score(job,s.actions)
        this.moves=s.actions
        this.seconds=s.time-this.started
        return
      }
    }else this.pending=-1
    const since=s.time-s.lastAction
    const flowing=s.water&&s.water.report[5]+s.water.report[10]>.22
    if(this.left<=0||(!this.remaining&&since>(job.settle||4.3)&&!flowing&&!s.graph.dirty&&s.time-s.lastBreak>1.47&&this.pending<0)){
      this.phase='lost'
      this.reason=this.left<=0?'Zeit abgelaufen':'Alle Züge verbraucht'
    }
  }
}
