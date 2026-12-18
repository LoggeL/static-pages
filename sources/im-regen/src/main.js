import {makeStage} from './world/stage.js';
import s1 from './slides/s01.js';
import s2 from './slides/s02.js';
import s3 from './slides/s03.js';
import s4 from './slides/s04.js';
import s5 from './slides/s05.js';
import s6 from './slides/s06.js';
import s7 from './slides/s07.js';
import s8 from './slides/s08.js';
import s9 from './slides/s09.js';
import s10 from './slides/s10.js';
const pages=[s1,s2,s3,s4,s5,s6,s7,s8,s9,s10];
const src={
 kurs:['Hochschule Worms, BA3000 Future Skills & Tools, Kickoff WiSe 2026/27. Folien 16, 18, 20 und 22 zu Lernzielen und Teampräsentation.'],
 dt:['NextSkills, Profil 10. Design-Thinking-Kompetenz','https://nextskills.org/downloads/10-Design-Thinking-Kompetenz.pdf'],
 inno:['NextSkills, Profil 11. Innovationskompetenz','https://nextskills.org/downloads/11-Innovationskompetenz.pdf'],
 hpi:['HPI d-school. Design Thinking in sechs iterativen Phasen','https://hpi.de/d-school/themen/design-thinking/'],
 transfer:['Hochschule Worms, BA3000, Kickoff WiSe 2026/27, Folien 49 und 51. Die Zuordnung zum RENOLIT-Kompetenzmodell ist unser Vorschlag.'],
 fall:['Lea, die Linie W1 und sämtliche Dialoge sind erfunden. Die Sichtprüfung bezieht sich nur auf dieses Modell. Der Versuch ist ein Vorschlag.']
};
const $=id=>document.getElementById(id);
const defaults={guess:null,outside:false,question:null,phase:0,proto:'window',sitting:false,criterion:null,transfer:0,closing:false};
const args=new URLSearchParams(location.search);
const slides=pages.map(fn=>fn(defaults));
const pad=i=>String(i+1).padStart(2,'0');
const fmt=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
const hashIndex=()=>Math.min(9,Math.max(0,(parseInt(location.hash.slice(1),10)||1)-1));
const stills=__STILLS__;
let state={...defaults},page=hashIndex(),current,world,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
const content=$('content'),dialog=$('notepad');
const dots=slides.map((slide,i)=>{
 const b=document.createElement('button');b.title=pad(i)+'  '+slide.title;b.setAttribute('aria-label',b.title);b.onclick=()=>go(i);$('dots').append(b);return b;
});
function fillNotes(){
 const n=current.notes;
 $('n-id').textContent='Folie '+pad(page)+' / 10';
 $('n-title').textContent=current.title;
 $('n-time').textContent=n.role+'   ·   ca. '+fmt(n.time)+' Min.';
 for(const k of ['say','do','handoff'])$('n-'+k).textContent=n[k];
 $('n-bridge').textContent=page===9?'Schlusssatz':'Übergang';
 $('n-sources').replaceChildren(...n.sources.map(k=>{
  const [text,url]=src[k],li=document.createElement('li');
  if(url){const a=document.createElement('a');a.textContent=text;a.href=url;a.target='_blank';a.rel='noopener noreferrer';li.append(a)}
  else li.textContent=text;
  return li;
 }));
 $('n-plan').textContent='Vorschlag für die Gruppe bei rund '+Math.round(slides.reduce((sum,o)=>sum+o.notes.time,0)/60)+' Minuten einschließlich der Übung. Eine Person führt durch das Rätsel (1 bis 3), die nächste durch Gespräch und Entwurf (4 bis 6). Eine weitere Person übernimmt Test und Pilot (7 und 8). Transfer und Abschluss (9 und 10) können Sie gemeinsam moderieren.';
}
function notes(){
 if(dialog.open)return dialog.close();
 fillNotes();dialog.showModal();document.body.classList.add('notes-open');dialog.scrollTop=0;
}
dialog.onclose=()=>document.body.classList.remove('notes-open');
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
$('dismiss').onclick=notes;$('memo').onclick=notes;
const frameKey=()=>[page+1,page===2?+state.outside:page===4?+(state.phase===5):page===5?state.proto:page===6?state.proto+(+state.sitting):page===8?state.transfer:page===9?+state.closing:''].join('-');
function showStill(){
 world=null;$('freeze').hidden=true;$('world').hidden=true;$('still').hidden=false;
 $('still').src=stills[frameKey()]||stills['1-']||'';
 document.body.classList.add('fallback');$('tip').hidden=true;
 $('keys').textContent='Mit den Pfeiltasten, der Leertaste oder den Knöpfen unten blättern. Mit den Ziffern 1 bis 6 eine Option wählen. N öffnet die Notizen, F schaltet ins Vollbild und R startet neu. Die Jury stimmt per Handzeichen ab. Hier sind die gerenderten Ansichten des Modells zu sehen. Für die freie Drehung ist WebGL 2 erforderlich.';
}
function update(full=true,focus=-1){
 current=pages[page](state);const {title,kicker,line,options,scene}=current;
 $('app').dataset.scene=scene;
 $('kicker').textContent=kicker;$('headline').textContent=title;
 if(page===0)$('headline').innerHTML='Warum<br>steht Lea<br><em>im Regen?</em>';
 if(page===8)$('headline').innerHTML=title.replace('orientierung','&shy;orientierung').replace('bereitschaft','&shy;bereitschaft');
 if(page===9&&state.closing)$('headline').innerHTML='Lea wartet <em>im Trockenen</em>';
 $('line').textContent=line;
 if(!page)$('line').innerHTML='Design-Thinking-Kompetenz<br>und Innovationskompetenz';
 $('options').replaceChildren(...options.map(({label,active,patch},i)=>{
   const b=document.createElement('button'),n=document.createElement('span');
   n.textContent=i+1;n.className='index';n.ariaHidden='true';
   b.append(n,document.createTextNode(label));b.classList.toggle('active',active);
   if(page!==9)b.setAttribute('aria-pressed',String(!!active));
   b.onclick=()=>{const keyboard=b.matches(':focus-visible');Object.assign(state,patch);update(false,keyboard?i:-1)};
   return b;
 }));
 if(focus>=0)$('options').children[focus]?.focus({preventScroll:true});
 $('num').textContent=pad(page);$('back').disabled=page===0;
 $('continue').textContent=page===9?(state.closing?'Zum Anfang':'Schlussbild'):page===0?'Einsteigen':'Weiter';
 $('forward').setAttribute('aria-label',page===9?$('continue').textContent:'Nächste Folie');
 $('forward').title=$('continue').textContent+' (→)';
 dots.forEach((b,i)=>{if(page===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');b.classList.toggle('past',i<page)});
 $('tip').hidden=!world||['pov','test','method'].includes(scene);
 if(full){content.classList.remove('enter');void content.offsetWidth;content.classList.add('enter')}
 if(world)world.sync(scene,state);else if($('world').hidden)showStill();
 if(dialog.open)fillNotes();
}
function go(n){
 if(n<0||n>9)return;
 page=n;history.replaceState(null,'','#'+(n+1));update();
}
function advance(){
 if(page!==9)return go(page+1);
 if(!state.closing){state.closing=true;update();return}
 restart();
}
function back(){
 if(page===9&&state.closing){state.closing=false;update();return}
 go(page-1);
}
function restart(){state={...defaults};go(0);world?.reset()}
function pause(){
 world?.pause(paused);
 $('freeze').querySelector('use').setAttribute('href',paused?'#play':'#pause');
 const name=paused?'Bewegung starten':'Bewegung pausieren';
 $('freeze').setAttribute('aria-label',name);$('freeze').title=name+' (P)';
}
$('freeze').onclick=()=>{paused=!paused;pause()};
$('restart').onclick=restart;$('forward').onclick=advance;$('back').onclick=back;
if(!document.fullscreenEnabled)$('expand').hidden=true;
$('expand').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()};
document.onfullscreenchange=()=>$('expand').querySelector('use').setAttribute('href',document.fullscreenElement?'#min':'#max');
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return;
 const key=e.key.toLowerCase();
 if(key==='n'){e.preventDefault();return notes()}
 if(dialog.open)return;
 if(key===' '&&e.target.matches('button:focus-visible'))return;
 const actions={arrowright:advance,pagedown:advance,' ':advance,arrowleft:back,pageup:back,home:()=>go(0),end:()=>go(9),r:restart,f:()=>$('expand').click(),p:()=>$('freeze').click()};
 if(actions[key]){e.preventDefault();actions[key]()}
 if(/^[1-6]$/.test(key))$('options').children[Number(key)-1]?.click();
});
window.addEventListener('hashchange',()=>go(hashIndex()));
update();
Promise.all([document.fonts.load('800 32px Bricolage'),document.fonts.load('700 26px Manrope')]).catch(()=>null).then(()=>{
 try{
  if(args.has('nogl'))return showStill();
  world=makeStage($('world'));pause();update(false);
  $('world').addEventListener('webglcontextlost',showStill,{once:true});
 }catch(e){console.error('Modellansicht',e);showStill()}
});
