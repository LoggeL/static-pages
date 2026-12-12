import {ids,species} from './species.js'
import {camps,biome} from './terrain.js'
import {zoneNames} from './player.js'
import {clamp,fmt,clockText} from './math.js'

import {bounty,ranks} from './progression.js'
import {grade,validReport} from './impact.js'
const original=ids.filter(id=>!species[id].aquatic)
const OLD='urspur.nebeltal.profile.v1',KEY='urspur.nebeltal.profile.v2'
export const version=2
export const defaults={quality:2,fov:66,sensitivity:1,motion:56,invert:false,volume:.61,music:.38,tips:true,hud:true,mode:'hunt',auto:true,cinema:'epic',frights:true}
export const contracts=[
  {id:'first',name:'Die erste Fährte',text:'Untersuche einen Fußabdruck mit E.',goal:1,value:p=>p.traces,bonus:60},
  {id:'closer',name:'Im Fernglas',text:'Beobachte einen Dino mit dem Fernglas (B).',goal:1,value:p=>p.observed.length,bonus:90},
  {id:'begin',name:'Auftakt am See',text:'Schließe eine Jagd ab und sichere den Fund mit E.',goal:1,value:p=>p.total,bonus:180},
  {id:'gear',name:'Erstes Upgrade',text:'Öffne mit U die Werkstatt und kaufe Stufe 2.',goal:1,value:p=>p.level-1,bonus:120},
  {id:'walk',name:'Auf Wanderschaft',text:'Entdecke ein zweites Lager.',goal:2,value:p=>p.unlocked.length,bonus:110},
  {id:'hunter',name:'Auf Augenhöhe',text:'Hol dir eine Trophäe von einem Räuber.',goal:1,value:p=>ids.filter(id=>species[id].temper===1&&p.records[id].count>0).length,bonus:320},
  {id:'heavy',name:'Unter Riesen',text:'Finde und sichere einen Brachiosaurus.',goal:1,value:p=>p.records.brachio.count,bonus:410},
  {id:'careful',name:'Leise Schritte',text:'Sichere drei Trophäen, nachdem du unentdeckt geblieben bist.',goal:3,value:p=>p.quiet,bonus:260},
  {id:'ridge',name:'Der rote Grat',text:'Spüre einen T. rex auf und schließe die Jagd ab.',goal:1,value:p=>p.records.rex.count,bonus:450},
  {id:'explorer',name:'Alle Wege',text:'Schalte alle fünf Lager frei.',goal:5,value:p=>p.unlocked.length,bonus:320},
  {id:'every',name:'An Land',text:'Sichere einen Fund von jeder der acht Landarten.',goal:original.length,value:p=>original.filter(id=>p.records[id].count).length,bonus:800},
  {id:'water',name:'Unter der Oberfläche',text:'Sichere einen Fund von Plesiosaurus und Mosasaurus.',goal:2,value:p=>ids.filter(id=>species[id].aquatic&&p.records[id].count).length,bonus:420},
  {id:'precise',name:'Volltreffer',text:'Sichere eine Trophäe mit der Wertung „Perfekt“.',goal:1,value:p=>Number(p.trophies.some(o=>o.shots&&o.tier===3&&o.lethal)),bonus:260},
  {id:'pale',name:'Das helle Tier',text:'Finde die seltene, helle Variante und sichere ihre Trophäe.',goal:1,value:p=>p.rare,bonus:1200}
]
function fresh(){
  return {version,score:0,walked:0,driven:0,playtime:0,total:0,shots:0,hits:0,quiet:0,rare:0,lethal:0,unlocked:[0],
    level:1,marks:0,featured:null,epic:0,observed:[],traces:0,bears:[],seen:[],rewards:[],saved:false,lastCamp:0,waypoint:null,trophies:[],hour:7.43,downs:0,
    records:Object.fromEntries(ids.map(id=>[id,{count:0,best:0,distance:0,rare:0,largest:0,lethal:0}]))}
}
export const contractFor=p=>contracts.find(o=>!p.rewards.includes(o.id))
export const rank=p=>['Fährtensucher','Spurenleser','Wildhüter','Ranger','Reviermeister','Legende des Nebeltals'][[460,1350,3000,6200,10600].filter(n=>p.score>=n).length]
export function data(){
  let storage=true,world=null
  let setup=fresh(),settings={...defaults}
  if(matchMedia('(pointer:coarse)').matches){settings.quality=1;settings.fov=71}
  // A damaged current entry must not mask a valid pre-workshop collection.
  for(const key of [KEY,OLD]){
    try{
      const old=JSON.parse(localStorage.getItem(key)||'null')
      const p=old?.profile
      if(!p||![1,version].includes(p.version)||!p.records||!Array.isArray(p.trophies))continue
      const records=setup.records
      for(const id of ids)Object.assign(records[id],p.records[id])
      setup={...setup,...p,version,records}
      // Keep the bonus earned in v1. The new contract also requires Hypsilophodon.
      if(p.version===1)setup.rewards=setup.rewards.map(id=>id==='every'?'seven':id)
      setup.level=clamp(Math.trunc(Number(p.level)||1),1,ranks.length)
      setup.unlocked=Array.isArray(p.unlocked)?p.unlocked.filter(i=>camps[i]):[0]
      if(!camps[p.lastCamp])setup.lastCamp=0
      setup.trophies=p.trophies.filter(o=>ids.includes(o.kind)).map((o,i)=>({
        ...o,serial:o.serial??p.total-i,reward:o.reward??bounty(o.kind,o.rare)
      }))
      for(const trophy of setup.trophies){
        if(!validReport(trophy.shots))delete trophy.shots
      }
      // Earlier saves earned trophies before the workshop existed.
      setup.marks=p.version===1?ids.reduce((sum,id)=>sum+bounty(id,false)*(records[id].count+records[id].rare),0):Math.max(0,Math.trunc(p.marks)||0)
      settings=Object.assign(settings,old.settings)
      world=old.world||null
      storage=true
      break
    }catch{
      setup=fresh()
      storage=false
    }
  }
  const a={profile:setup,settings,storage,world}
  a.save=()=>{
    try{
      if(a.capture&&a.profile.saved){
        const shot=a.capture()
        if(shot!==undefined)a.world=shot
      }
      localStorage.setItem(KEY,JSON.stringify({profile:a.profile,settings:a.settings,world:a.world}))
      a.storage=true
    }catch{a.storage=false}
  }
  a.clear=()=>{Object.assign(a.profile,fresh());a.world=null;a.save();try{localStorage.removeItem(OLD)}catch{}}
  a.award=(notify)=>{
    const done=[]
    for(const obj of contracts)if(!setup.rewards.includes(obj.id)&&obj.value(setup)>=obj.goal){
      setup.rewards.push(obj.id);setup.score+=obj.bonus;done.push(obj)
    }
    if(done.length){notify?.(done);a.save()}
    return done
  }
  return a
}
export function collect(p,a,stats,time){
  const s=species[a.kind]
  const lethal=a.state==='fallen',quiet=!stats.alerted
  // An unclaimed find from an older save keeps the earlier award rules.
  const shots=validReport(stats.shots)?stats.shots:null
  const tier=shots?grade(shots,stats.pulses):
    1+Number(quiet||stats.pulses<=Math.ceil(s.resistance/1.16))+Number((quiet&&stats.tracked)||a.rare||stats.range>65)
  const value=shots?[0,.69,1.1,1.65][tier]:1+.1*(tier-1)
  const score=Math.round(s.points*(value+(quiet?.175:0)+(stats.tracked?.2:0)+Math.min(.4,stats.range/357))*(a.rare?2.35:1)*a.size)
  const record=p.records[a.kind]
  const mass=Math.round(s.mass*(a.size**3))
  const item={serial:p.total+1,level:stats.level||p.level,epic:!!stats.epic,reward:bounty(a.kind,a.rare),kind:a.kind,rare:a.rare,lethal,tier,quiet,score,range:stats.range,pulses:stats.pulses,tracked:stats.tracked,
    mass,place:zoneNames[biome(a.x,a.z)],time:clockText(time),newBest:score>record.best}
  if(shots){
    item.shots=shots
    const base=bounty(a.kind,false)
    const change=tier===3?Math.max(1,Math.round(base*.35)):tier===1?-1:0
    item.reward=Math.max(1,base+change)*(a.rare?2:1)
  }
  p.marks+=item.reward;if(item.epic)p.epic++
  p.score+=score;p.total++;p.rare+=a.rare?1:0;p.quiet+=quiet?1:0;p.lethal+=lethal?1:0
  record.count++;record.best=Math.max(record.best,score);record.largest=Math.max(record.largest,mass)
  record.rare+=a.rare?1:0;record.lethal+=lethal?1:0
  record.distance=Math.max(record.distance,stats.range)
  if(!p.seen.includes(a.kind))p.seen.push(a.kind)
  p.trophies.unshift(item)
  return item
}
