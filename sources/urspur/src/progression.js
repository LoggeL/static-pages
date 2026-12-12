// All quantities are game values. A mark is a currency reward for recording a
// trophy. The trophy itself stays available in the lodge after every purchase.
export const ranks=[
  {name:'Bernstein',species:['hypsi','raptor'],price:0,force:.49,delay:.72,reach:112,zoom:2,color:'#e6ab55'},
  {name:'Kupfer',species:['para','plesio'],price:3,force:.89,delay:.68,reach:150,zoom:2.5,color:'#ef895d'},
  {name:'Obsidian',species:['tri','stego'],price:7,force:1.16,delay:.62,reach:185,zoom:3,color:'#9ec6e1'},
  {name:'Nordlicht',species:['brachio','spino','mosa'],price:12,force:1.51,delay:.56,reach:224,zoom:3.5,color:'#79e0d4'},
  {name:'Sonnenkern',species:['rex'],price:18,force:1.85,delay:.51,reach:270,zoom:4,color:'#ffca50'}
]
export const rewards={hypsi:1,raptor:2,para:3,tri:3,stego:4,brachio:5,spino:6,rex:10,plesio:3,mosa:6}
export const tierFor=kind=>ranks.findIndex(r=>r.species.includes(kind))+1
export const gearOf=p=>ranks[p.level-1]
export const canHunt=(p,kind)=>p.level>=tierFor(kind)&&tierFor(kind)>0
export const bounty=(id,rare)=>(rewards[id]||1)*(rare?2:1)
export function upgrade(p){
  const next=ranks[p.level]
  if(!next||!Number.isInteger(p.marks)||p.marks<next.price)return false
  p.marks-=next.price
  p.level++
  return true
}
export function crystalPower(p,distance){
  const level=gearOf(p)
  return level.force*(1-Math.max(0,Math.min(1,(distance/level.reach-.55)/.45))*.136)
}
export function highlights(mode,p,animal,record){
  if(mode==='off')return false
  // First hunts, the boss, rare variants, clean shots and long shots get
  // their own camera. Players can choose every final hit in Settings.
  return mode==='all'||record.shots?.at(-1)?.zone==='heart'||p.total===0||animal.rare||animal.kind==='rex'||!p.records[animal.kind].count||
    record.range>=45||record.tracked&&record.pulses===1&&!record.alerted
}
export const markText=n=>n===1?'1 Marke':n+' Marken'
