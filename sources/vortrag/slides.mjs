import {loops,phasePath,tag,hall,icon} from './drawings.mjs';
import {series,refs,sources} from './content.mjs';
const types=['start','why','two','focus','method','product','compare','trial','transfer','end'];
const nums=[1,2,4,6,8,10];
const titles=['','Beobachtung','Zwei Kompetenzen','Perspektivwechsel','Design Thinking','Prototyp','Test im Modell','Innovationskompetenz','Transfer','Fazit'];
const clean=s=>s.replace(/<br>/g,' ').replace(/<[^>]+>/g,'').trim();
const pad=i=>String(i).padStart(2,'0');
export function pages(id,notes,stills,povs){
 const d=series[id], legends=loops();
 const title=(k,t,klass='')=>'<div class="overline">'+k+'</div><h2 class="'+klass+'">'+t+'</h2>';
 const line=(k,a)=>title(k,a[0])+'<p class="lead">'+a[1]+'</p>';
 const figures=d.results.map(([a,b],j)=>{
   const vis=id==='opus'?hall(j===1):id==='gemini'?tag(j===1):'<img src="'+povs[j]+'" alt="">';
   return '<figure><div class="fig">'+vis+'</div><figcaption><h3>'+a+'</h3><p>'+b+'</p></figcaption></figure>';
 }).join('');
 const brief=id==='opus'?['Mehr Zeit vor der Vitrine','Ein selbst entdecktes Detail']:id==='gemini'?['7016 Glatt','7016 Glatt 2']:null;
 const body=[
   '<div class="overline">Hochschule Worms &nbsp; / &nbsp; BA3000</div><h1>'+d.title+'</h1><p class="sub">'+d.subtitle+'</p><p class="topic">Design-Thinking-Kompetenz<br>und Innovationskompetenz</p>',
   line(d.label,d.observation)+(id==='gemini'?'<div class="codes"><p>'+brief[0]+'<b>8 083 00</b></p><p>'+brief[1]+'<b>8 097 00</b></p></div>':''),
   title('NextSkills &nbsp; / &nbsp; Profile 10 und 11','Was beide Kompetenzen <em>leisten</em>')+
   '<div class="duo"><article>'+legends[0]+'<h3>Design-Thinking-Kompetenz</h3><p>Mit den Beteiligten das Problem klären und gemeinsam Lösungen entwickeln, ohne das Ergebnis vorwegzunehmen.</p></article><article>'+legends[1]+'<h3>Innovationskompetenz</h3><p>Im Betrieb Experimente ermöglichen, Fehlschläge auswerten und gute Ideen weiterentwickeln.</p></article></div>',
   line('Perspektivwechsel',d.discovery),
   title('Design Thinking &nbsp; / &nbsp; HPI d-school','Ein Test kann die <em>Frage verändern.</em>')+phasePath()+'<p class="process">'+d.process+'</p>',
   line('Design Thinking &nbsp; / &nbsp; Prototyp',d.prototype)+(id==='gemini'?'<p class="swatch">Anthrazitgrau 7016 Glatt <strong>8 083 00</strong></p>':''),
   title('Test im Modell &nbsp; / &nbsp; Überarbeitung',d.test)+ '<div class="results">'+figures+'</div>',
   title('Innovationskompetenz',d.pilot[0])+'<p class="lead">'+d.pilot[1]+'</p><p class="under">'+d.pilot[2]+'</p>',
   title('RENOLIT-Kompetenzmodell &nbsp; / &nbsp; Unsere Zuordnung',d.transfer)+
   '<div class="rows">'+['Interne und externe Kundenorientierung','Veränderungsbereitschaft','Ergebnisorientierung'].map((a,i)=>'<div>'+icon(i)+'<h3>'+a+'</h3><p>'+d.actions[i]+'</p></div>').join('')+'</div>',
   line('Fazit',d.end)
 ];
 return body.map((b,i)=>{
   const n=i+1, j=nums.indexOf(n), model=j>=0;
   const dark=id==='gemini'?[1,10].includes(n):![3,9].includes(n);
   const desc=model?d.alt[j]:'';
   const source=i===2?d.case:i===4?'HPI d-school, Design Thinking':i===8?'Hochschule Worms, BA3000, Folien 49 und 51':id==='gemini'&&[2,6,7].includes(n)?'RENOLIT EXOFOL PX  ·  Schematische Darstellung':i===0?'Future Skills &amp; Tools  ·  WiSe 2026/27':'Fallbeispiel  ·  '+d.name;
   const photo=model?'<div class="visual" role="img" aria-label="'+desc+'"><img class="still" alt="" '+(stills[n]?'src="'+stills[n]+'"':'hidden')+'><div class="veil"></div></div>':'';
   const html='<section class="page '+types[i]+' '+(dark?'dark':'paper')+(model?' scene':' diagram')+'" data-n="'+n+'" aria-label="Folie '+n+' von 10" '+(i?'hidden':'')+'>'+photo+'<div class="matter">'+b+'</div><footer><span>'+source+'</span><span class="slide-no">'+pad(n)+' <i></i> 10</span></footer></section>';
   const refKeys=[...sources[i]];
   if(id==='gemini'&&[1,2,4,6,7,8].includes(n))refKeys.push('exofol');
   return {html,model,topic:titles[i]||'Einstieg',title:clean(b.match(/<h[12][^>]*>(.*?)<\/h[12]>/)[1]),notes:notes[i][id],refs:refKeys.map(k=>refs[k]),cue:n===10?d.cue:null};
 });
}
